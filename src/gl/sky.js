import * as THREE from 'three';
import { NOISE } from './glsl.js';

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

// Stars spread along the whole flight path, for depth and speed.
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
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = { uTime: { value: 0 }, uPR: { value: pixelRatio }, uSpeed: { value: 0 } };
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uTime, uPR, uSpeed; varying float vA; varying vec3 vC;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (0.5 + aSeed * 1.4) * uPR * (1.0 + uSpeed * 0.8) * (34.0 / -mv.z);
            gl_PointSize = clamp(gl_PointSize, 1.0, 6.0 * uPR);
            vA = (0.45 + 0.55 * sin(uTime * (0.6 + aSeed * 2.0) + aSeed * 90.0)) * smoothstep(-2.0, -8.0, mv.z);
            vC = aSeed < 0.7 ? vec3(0.9, 0.92, 1.0) : aSeed < 0.88 ? vec3(1.0, 0.85, 0.6) : vec3(1.0, 0.6, 0.8);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA; varying vec3 vC;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d) * vA;
            if (a < 0.01) discard;
            gl_FragColor = vec4(vC * 1.8, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
  }

  update(time, speed) {
    this.uniforms.uTime.value = time;
    this.uniforms.uSpeed.value += (Math.min(Math.abs(speed), 3) - this.uniforms.uSpeed.value) * 0.1;
  }
}
