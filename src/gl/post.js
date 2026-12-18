import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// ---------- Depth of field ----------
// Renders the scene with a depth texture, then blurs what is out of focus.
// Solid things (cards, the stage, the emblem) are blurred by their distance
// from the focus plane; the sky, stars and glows do not write depth and stay
// crisp, but a blurred card softly spills over the sky behind it.
// The blur is a half-resolution gather where each sample counts only if its
// own blur disc reaches the pixel, so sharp edges never bleed onto a blur.
const DOF_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COC = /* glsl */ `
  #include <packing>
  uniform float uNear, uFar, uFocus, uK;
  float coc(float d){
    float z = -perspectiveDepthToViewZ(d, uNear, uFar);
    return clamp(abs(1.0 / uFocus - 1.0 / z) * uK, 0.0, 1.0);
  }`;

const PrepassShader = {
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() },
    uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 6 }, uK: { value: 5.5 },
  },
  vertexShader: DOF_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor, tDepth; uniform vec2 uTexel; varying vec2 vUv;
    ${COC}
    void main(){
      vec3 col = texture2D(tColor, vUv).rgb; // a bilinear tap: the average of 2x2 pixels
      float d0 = texture2D(tDepth, vUv + vec2(-0.5, -0.5) * uTexel).x;
      float d1 = texture2D(tDepth, vUv + vec2(0.5, -0.5) * uTexel).x;
      float d2 = texture2D(tDepth, vUv + vec2(-0.5, 0.5) * uTexel).x;
      float d3 = texture2D(tDepth, vUv + vec2(0.5, 0.5) * uTexel).x;
      float d = min(min(d0, d1), min(d2, d3));
      // alpha: the blur amount of a solid pixel, or -1 for sky
      gl_FragColor = d < 0.99999 ? vec4(col, coc(d)) : vec4(0.0, 0.0, 0.0, -1.0);
    }`,
};

const makeGatherShader = (taps) => ({
  uniforms: { tPre: { value: null }, uTexel: { value: new THREE.Vector2() }, uR: { value: 8 } },
  vertexShader: DOF_VERT,
  fragmentShader: /* glsl */ `
    #define TAPS ${taps}
    uniform sampler2D tPre; uniform vec2 uTexel; uniform float uR; varying vec2 vUv;
    void main(){
      vec4 c0 = texture2D(tPre, vUv);
      vec4 acc = vec4(0.0);
      float cs = 0.0;
      if (c0.a >= 0.0) { acc = vec4(c0.rgb, 1.0); cs = c0.a; }
      float rot = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < TAPS; i++) {
        float fi = float(i) + 0.5;
        float r = sqrt(fi / float(TAPS)) * uR;
        float a = fi * 2.39996323 + rot;
        vec4 s = texture2D(tPre, vUv + vec2(cos(a), sin(a)) * r * uTexel);
        if (s.a < 0.0) continue;
        float w = clamp(s.a * uR - r + 1.0, 0.0, 1.0);
        acc += vec4(s.rgb, 1.0) * w;
        cs += s.a * w;
      }
      float n = acc.a;
      float cAvg = n > 0.0 ? cs / n : 0.0;
      float cover = clamp(n / max(float(TAPS) * cAvg * cAvg + 1.0, 1.0), 0.0, 1.0);
      vec3 col = n > 0.0 ? acc.rgb / n : vec3(0.0);
      gl_FragColor = vec4(col * cover, cover); // premultiplied, so upsampling has no dark fringe
    }`,
});

const CompositeShader = {
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, tBlur: { value: null },
    uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 6 }, uK: { value: 5.5 },
  },
  vertexShader: DOF_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor, tDepth, tBlur; varying vec2 vUv;
    ${COC}
    void main(){
      vec4 sharp = texture2D(tColor, vUv);
      float d = texture2D(tDepth, vUv).x;
      vec4 b = texture2D(tBlur, vUv);
      vec3 col;
      if (d < 0.99999) {
        float m = smoothstep(0.08, 0.42, coc(d)) * smoothstep(0.02, 0.2, b.a);
        col = mix(sharp.rgb, b.rgb / max(b.a, 1e-4), m);
      } else {
        col = sharp.rgb * (1.0 - b.a) + b.rgb;
      }
      gl_FragColor = vec4(col, sharp.a);
    }`,
};

export class DofPass extends Pass {
  constructor(scene, camera, { taps = 32 } = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.focus = 6;
    this.strength = 5.5; // how quickly things blur away from the focus plane
    this.maxBlur = 0.012; // the largest blur radius, as a fraction of the screen height
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.preRT = new THREE.WebGLRenderTarget(1, 1, { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.blurRT = new THREE.WebGLRenderTarget(1, 1, half);
    this.pre = new THREE.ShaderMaterial(PrepassShader);
    this.gather = new THREE.ShaderMaterial(makeGatherShader(taps));
    this.composite = new THREE.ShaderMaterial(CompositeShader);
    for (const m of [this.pre, this.gather, this.composite]) m.depthTest = m.depthWrite = false;
    this.quad = new FullScreenQuad(null);
  }

  setSize(w, h) {
    this.sceneRT.setSize(w, h);
    const hw = Math.max(1, Math.round(w / 2));
    const hh = Math.max(1, Math.round(h / 2));
    this.preRT.setSize(hw, hh);
    this.blurRT.setSize(hw, hh);
    this.pre.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.gather.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    this.gather.uniforms.uR.value = this.maxBlur * hh;
  }

  render(renderer, writeBuffer, readBuffer) {
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(this.scene, this.camera);

    for (const m of [this.pre, this.composite]) {
      const u = m.uniforms;
      u.uNear.value = this.camera.near;
      u.uFar.value = this.camera.far;
      u.uFocus.value = Math.max(this.focus, 0.3);
      u.uK.value = this.strength;
      u.tColor.value = this.sceneRT.texture;
      u.tDepth.value = this.sceneRT.depthTexture;
    }
    this.quad.material = this.pre;
    renderer.setRenderTarget(this.preRT);
    this.quad.render(renderer);

    this.gather.uniforms.tPre.value = this.preRT.texture;
    this.quad.material = this.gather;
    renderer.setRenderTarget(this.blurRT);
    this.quad.render(renderer);

    this.composite.uniforms.tBlur.value = this.blurRT.texture;
    this.quad.material = this.composite;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.quad.render(renderer);
    renderer.autoClear = oldAutoClear;
  }

  dispose() {
    this.sceneRT.dispose();
    this.sceneRT.depthTexture.dispose();
    this.preRT.dispose();
    this.blurRT.dispose();
    this.pre.dispose();
    this.gather.dispose();
    this.composite.dispose();
    this.quad.dispose();
  }
}

// Bloom, then a lens pass: chromatic aberration and barrel warp that grow with
// scroll speed, a white flash for big moments, vignette and film grain.
const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uFlash: { value: 0 },
    uAspect: { value: 1 },
    uGrain: { value: 0.045 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uSpeed, uFlash, uAspect, uGrain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
      vec2 uv = 0.5 + c * (1.0 - uSpeed * 0.05 * r2);
      float ca = (0.0005 + uSpeed * 0.0045) * (0.3 + r2 * 2.0);
      vec2 dir = normalize(c + 1e-5) * ca;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir).b;
      col += vec3(1.0, 0.96, 0.9) * uFlash * 2.5;
      float vig = smoothstep(1.25, 0.35, length(c * vec2(uAspect, 1.0)) * 1.3);
      col *= mix(0.55, 1.0, vig);
      col += (h(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, { mobile, dof = false }) {
    this.composer = new EffectComposer(renderer);
    this.scenePass = new RenderPass(scene, camera);
    this.dof = new DofPass(scene, camera, { taps: mobile ? 20 : 32 });
    this.composer.addPass(this.scenePass);
    this.composer.addPass(this.dof);
    this.setDof(dof);
    const size = renderer.getSize(new THREE.Vector2());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.8, 0.55, 0.9);
    this.composer.addPass(this.bloom);
    this.lens = new ShaderPass(LensShader);
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.baseBloom = mobile ? 0.7 : 0.8;
  }

  // Depth of field is the costliest effect, so it can be switched off.
  setDof(on) {
    this.dof.enabled = !!on;
    this.scenePass.enabled = !on;
  }

  get dofOn() {
    return this.dof.enabled;
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.lens.uniforms.uAspect.value = w / h;
  }

  render(time, speed, flash, focus) {
    if (focus) this.dof.focus = focus;
    const u = this.lens.uniforms;
    u.uTime.value = time;
    u.uSpeed.value += (Math.min(Math.abs(speed), 2.5) - u.uSpeed.value) * 0.12;
    u.uFlash.value = flash;
    this.bloom.strength = this.baseBloom + flash * 1.8;
    this.composer.render();
  }
}
