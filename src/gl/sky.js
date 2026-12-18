import * as THREE from 'three';
import { NOISE } from './glsl.js';

const WHITE = new THREE.Color('#ffffff');

// A nebula sky dome that follows the camera, tinted by the film in focus.
export class Nebula {
  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uA: { value: new THREE.Color('#5b4bff') },
      uB: { value: new THREE.Color('#ff7eb6') },
      uDim: { value: 0 },
    };
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(300, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uDim; uniform vec3 uA, uB; varying vec3 vDir;
          ${NOISE}
          void main(){
            vec3 d = normalize(vDir);
            vec3 base = mix(vec3(0.004, 0.005, 0.03), vec3(0.018, 0.02, 0.085), smoothstep(-0.7, 0.9, d.y));
            float n = fbm(d * 2.4 + vec3(0.0, 0.0, uTime * 0.012));
            float n2 = fbm(d * 5.5 - vec3(uTime * 0.01));
            float cloud = pow(smoothstep(0.38, 0.92, n), 2.2);
            vec3 neb = mix(uA, uB, smoothstep(0.3, 0.7, n2)) * cloud * 0.5;
            float dust = smoothstep(0.62, 0.9, fbm(d * 12.0)) * 0.06;
            gl_FragColor = vec4(base + (neb + dust * uA) * (1.0 - uDim * 0.75), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.a = new THREE.Color('#5b4bff');
    this.b = new THREE.Color('#ff7eb6');
  }

  update(time, camera, dt, dim) {
    this.mesh.position.copy(camera.position);
    const k = 1 - Math.exp(-1.6 * dt);
    this.uniforms.uA.value.lerp(this.a, k);
    this.uniforms.uB.value.lerp(this.b, k);
    this.uniforms.uTime.value = time;
    this.uniforms.uDim.value = dim;
  }

  tint(a, b) {
    this.a.set(a);
    this.b.set(b);
  }
}

// Stars spread along the whole flight path, for depth and speed. Each star is
// a small screen-space quad: a round dot at rest that stretches into a streak
// pointing at the vanishing point while the camera flies.
export class Starfield {
  constructor({ zFrom = 30, zTo = -160, count = 4000, pixelRatio }) {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      let x = (Math.random() - 0.5) * 70;
      let y = (Math.random() - 0.5) * 44;
      if (Math.abs(x) < 4.5 && Math.abs(y) < 3) x += Math.sign(x || 1) * 4.5;
      pos.set([x, y, zFrom + Math.random() * (zTo - zFrom)], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.InstancedBufferGeometry();
    // x: 0 at the head, 1 at the tail; y: across the streak
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.instanceCount = count;
    this.uniforms = {
      uTime: { value: 0 },
      uPR: { value: pixelRatio },
      uStreak: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aPos; attribute float aSeed;
          uniform float uTime, uPR, uStreak; uniform vec2 uRes;
          varying float vA, vLen, vR, vScale; varying vec3 vC; varying vec2 vLocal;
          void main(){
            vec4 mvH = modelViewMatrix * vec4(aPos, 1.0);
            if (mvH.z > -1.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
            vec4 mvT = modelViewMatrix * vec4(aPos + vec3(0.0, 0.0, -uStreak), 1.0);
            if (mvT.z > -1.0) mvT = mix(mvH, mvT, (-1.0 - mvH.z) / (mvT.z - mvH.z));
            vec4 cH = projectionMatrix * mvH;
            vec4 cT = projectionMatrix * mvT;
            vec2 half_ = 0.5 * uRes;
            vec2 pH = cH.xy / cH.w * half_;
            vec2 dir = cT.xy / cT.w * half_ - pH;
            float len = length(dir);
            vec2 ax = len > 0.001 ? dir / len : vec2(1.0, 0.0);
            len = min(len, 0.55 * uRes.y);
            float w = clamp((0.5 + aSeed * 1.4) * uPR * (34.0 / -mvH.z), 1.0, 6.0 * uPR);
            // Draw at least 2px wide so tiny stars still cover a pixel; dim to match.
            float wq = max(w, 2.0);
            float r = wq * 0.5;
            float along = mix(-r, len + r, position.x);
            vec2 px = pH + ax * along + vec2(-ax.y, ax.x) * r * position.y;
            gl_Position = vec4(px / half_, cH.z / cH.w, 1.0);
            vLocal = vec2(along, r * position.y);
            vLen = len; vR = r; vScale = w / wq;
            vA = (0.45 + 0.55 * sin(uTime * (0.6 + aSeed * 2.0) + aSeed * 90.0)) * smoothstep(-2.0, -8.0, mvH.z);
            vC = aSeed < 0.7 ? vec3(0.9, 0.92, 1.0) : aSeed < 0.88 ? vec3(1.0, 0.85, 0.6) : vec3(1.0, 0.6, 0.8);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA, vLen, vR, vScale; varying vec3 vC; varying vec2 vLocal;
          void main(){
            float t = clamp(vLocal.x, 0.0, vLen);
            float d = length(vec2(vLocal.x - t, vLocal.y)) / vR;
            // The head stays a bright dot; a long trail spreads the same light thinner.
            float head = 1.0 - smoothstep(0.0, 2.0 * vR, t);
            float trail = (1.0 - pow(t / max(vLen, 0.001), 0.8)) * inversesqrt(1.0 + vLen / (5.0 * vR));
            float a = smoothstep(1.0, 0.0, d) * max(head, trail) * vA * vScale;
            if (a < 0.01) discard;
            gl_FragColor = vec4(vC * 1.8, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  setSize(renderer) {
    renderer.getDrawingBufferSize(this.uniforms.uRes.value);
  }

  // velocity: stops per second, positive when flying deeper. Streaks are the
  // trail the camera would leave over a short exposure.
  update(time, dt, velocity) {
    this.uniforms.uTime.value = time;
    const v = Math.abs(velocity);
    const len = Math.sign(velocity) * Math.min(Math.max(v - 0.4, 0) * 0.42, 14);
    const u = this.uniforms.uStreak;
    u.value += (len - u.value) * (1 - Math.exp(-10 * dt));
  }
}

// A few soft, out-of-focus motes right in front of the lens. They sit in the
// world (not on the screen), so they slide past as the camera flies and shift
// strongly with the pointer, which sells the depth of everything behind them.
export class NearDust {
  constructor({ count = 60, pixelRatio = 1, maxSize = 256, near = 0.5, depth = 9 }) {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([(Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 4.6, Math.random()], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = {
      uOrigin: { value: new THREE.Vector3() },
      uNear: { value: near },
      uDepth: { value: depth },
      uTime: { value: 0 },
      uPR: { value: pixelRatio },
      uMax: { value: maxSize },
      uAlpha: { value: 0 },
      uColor: { value: new THREE.Color('#ffe9c9') },
    };
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform vec3 uOrigin; uniform float uNear, uDepth, uTime, uPR, uMax, uAlpha;
          varying float vA;
          void main(){
            float depth = uNear + mod(uOrigin.z - position.z * uDepth, uDepth);
            vec3 w = vec3(
              uOrigin.x + position.x + sin(uTime * 0.21 + aSeed * 40.0) * 0.12,
              uOrigin.y + position.y + cos(uTime * 0.17 + aSeed * 23.0) * 0.1,
              uOrigin.z - depth);
            vec4 mv = viewMatrix * vec4(w, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min((40.0 + 70.0 * aSeed) * uPR / max(-mv.z, 0.05), uMax);
            vA = smoothstep(uNear + uDepth, uNear + uDepth * 0.65, depth)
               * smoothstep(uNear, uNear + 0.7, depth)
               * (0.35 + 0.65 * aSeed) * uAlpha;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; varying float vA;
          void main(){
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float disc = smoothstep(1.0, 0.84, d);
            float ring = smoothstep(0.62, 0.94, d) * disc;
            float a = (disc * 0.5 + ring * 0.5) * vA;
            if (a < 0.002) discard;
            gl_FragColor = vec4(uColor, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.tint = new THREE.Color('#ffe9c9');
  }

  // origin: the camera's resting position (without the pointer offset)
  update(time, dt, origin, alpha, tint) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uOrigin.value.copy(origin);
    u.uAlpha.value = alpha;
    if (tint) this.tint.copy(tint).lerp(WHITE, 0.55);
    u.uColor.value.lerp(this.tint, 1 - Math.exp(-2 * dt));
    this.points.visible = alpha > 0.002;
  }
}
