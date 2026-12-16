import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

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
  constructor(renderer, scene, camera, { mobile }) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    const size = renderer.getSize(new THREE.Vector2());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.8, 0.55, 0.9);
    this.composer.addPass(this.bloom);
    this.lens = new ShaderPass(LensShader);
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.baseBloom = mobile ? 0.7 : 0.8;
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.lens.uniforms.uAspect.value = w / h;
  }

  render(time, speed, flash) {
    const u = this.lens.uniforms;
    u.uTime.value = time;
    u.uSpeed.value += (Math.min(Math.abs(speed), 2.5) - u.uSpeed.value) * 0.12;
    u.uFlash.value = flash;
    this.bloom.strength = this.baseBloom + flash * 1.8;
    this.composer.render();
  }
}
