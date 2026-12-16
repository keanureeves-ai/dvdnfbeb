import * as THREE from 'three';
import { NOISE, damp } from './glsl.js';
import { FxParticles } from './particles.js';
import { drawEmblemMask } from '../textures/postcard.js';

// The wishing-star emblem: a chrome ring, a gold four-point star and orbit lines.
export function starShape(R = 1, r = 0.26) {
  const s = new THREE.Shape();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 2;
    const b = a + Math.PI / 4;
    const a2 = a + Math.PI / 2;
    if (k === 0) s.moveTo(Math.cos(a) * R, Math.sin(a) * R);
    s.quadraticCurveTo(Math.cos(b) * r, Math.sin(b) * r, Math.cos(a2) * R, Math.sin(a2) * R);
  }
  return s;
}

export class Emblem {
  constructor({ envMap, pixelRatio, particles = true }) {
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.group.add(this.inner);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.075, 48, 256),
      new THREE.MeshPhysicalMaterial({
        color: '#e6e9ff', metalness: 1, roughness: 0.12, iridescence: 0.9, iridescenceIOR: 1.8,
        emissive: '#6b74ff', emissiveIntensity: 0.08, envMap, envMapIntensity: 1.6,
      }),
    );
    const geo = new THREE.ExtrudeGeometry(starShape(1.15, 0.24), {
      depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 5, curveSegments: 32,
    });
    geo.center();
    const star = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: '#f7d98b', metalness: 1, roughness: 0.18, clearcoat: 1, emissive: '#f7c86b',
        emissiveIntensity: 0.32, envMap, envMapIntensity: 1.2,
      }),
    );
    const orbitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f7d98b').multiplyScalar(2.2) });
    const orbitA = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.01, 8, 256), orbitMat);
    const orbitB = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.006, 8, 256), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7eb6').multiplyScalar(1.8) }));
    orbitA.rotation.set(1.2, 0.3, 0);
    orbitB.rotation.set(-1.0, -0.5, 0.4);

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.ShaderMaterial({
        uniforms: { uAmount: { value: 1 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uAmount, uTime; varying vec2 vUv;
          void main(){
            float d = length(vUv - 0.5);
            float a = pow(smoothstep(0.5, 0.0, d), 3.0) * uAmount;
            vec3 c = mix(vec3(1.0, 0.55, 0.8), vec3(0.45, 0.5, 1.0), smoothstep(0.0, 0.4, d + sin(uTime * 0.4) * 0.05));
            gl_FragColor = vec4(c * a * 0.35, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.z = -0.6;

    this.ring = ring;
    this.star = star;
    this.orbitA = orbitA;
    this.orbitB = orbitB;
    this.halo = halo;
    this.inner.add(halo, ring, star, orbitA, orbitB);
    this.solids = [ring, star, orbitA, orbitB];
    this.solids.forEach((m) => { m.material.transparent = true; });

    if (particles) {
      this.fx = new FxParticles('pixie', ['#f7d98b', '#ffffff', '#ff7eb6', '#74e6d8'], {
        box: [3.6, 3.2, 2.2], pixelRatio, burstMin: 0.3,
      });
      this.group.add(this.fx.points);
    }
    this.appear = 0;
    this.appearTarget = 0;
    this.rot = new THREE.Vector2();
  }

  update(time, dt, mouse) {
    this.appear = damp(this.appear, this.appearTarget, 2.2, dt);
    const a = this.appear;
    const s = 0.55 + 0.45 * (1 - Math.pow(1 - a, 3));
    this.inner.scale.setScalar(s);
    this.solids.forEach((m) => { m.material.opacity = a; });
    this.halo.material.uniforms.uAmount.value = a * (0.85 + 0.15 * Math.sin(time * 1.3));
    this.halo.material.uniforms.uTime.value = time;
    this.rot.x = damp(this.rot.x, mouse.y * 0.35, 3, dt);
    this.rot.y = damp(this.rot.y, mouse.x * 0.5, 3, dt);
    this.inner.rotation.set(-this.rot.x, this.rot.y, 0);
    this.star.rotation.y = time * 0.6;
    this.star.rotation.z = Math.sin(time * 0.5) * 0.1;
    this.ring.rotation.x = Math.sin(time * 0.3) * 0.15;
    this.ring.rotation.y = Math.cos(time * 0.25) * 0.2;
    this.orbitA.rotation.z = time * 0.35;
    this.orbitB.rotation.z = -time * 0.25;
    if (this.fx) this.fx.update(time, a, dt, 1.5);
  }
}

// The loading swarm: particles drift in from the dark and settle into the
// emblem's outline, then burst when the visitor enters.
export class IntroSwarm {
  constructor({ count = 4200, pixelRatio }) {
    const mask = drawEmblemMask(512);
    const pts = [];
    for (let y = 0; y < 512; y += 2) {
      for (let x = 0; x < 512; x += 2) {
        if (mask.data[(y * 512 + x) * 4 + 3] > 120) pts.push([x, y]);
      }
    }
    const scale = 2.3 / (512 * 0.42);
    const pos = new Float32Array(count * 3);
    const start = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [px, py] = pts[Math.floor(Math.random() * pts.length)];
      pos.set([(px - 256) * scale + (Math.random() - 0.5) * 0.03, (256 - py) * scale + (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.25], i * 3);
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(Math.random() * 2 - 1);
      const r = 7 + Math.random() * 12;
      start.set([Math.sin(v) * Math.cos(u) * r, Math.sin(v) * Math.sin(u) * r * 0.7, Math.cos(v) * r - 4], i * 3);
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.uniforms = { uForm: { value: 0 }, uBurst: { value: 0 }, uTime: { value: 0 }, uPR: { value: pixelRatio } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aStart; attribute vec4 aSeed;
        uniform float uForm, uBurst, uTime, uPR;
        varying float vA; varying vec3 vC;
        ${NOISE}
        void main(){
          float delay = aSeed.x * 0.45;
          float k = clamp((uForm - delay) / 0.55, 0.0, 1.0);
          k = k * k * (3.0 - 2.0 * k);
          vec3 drift = vec3(vnoise(aStart * 0.3 + uTime * 0.2), vnoise(aStart * 0.3 + 10.0 + uTime * 0.2), vnoise(aStart * 0.3 + 20.0)) - 0.5;
          vec3 p = mix(aStart + drift * 3.0, position, k);
          p += (vec3(vnoise(position * 2.0 + uTime * 0.6), vnoise(position * 2.0 + 7.0 + uTime * 0.6), 0.0) - 0.5) * 0.06;
          vec3 dir = normalize(position + (aSeed.yzw - 0.5) * 1.6 + vec3(0.0, 0.0, 0.8));
          float b = uBurst;
          p += dir * b * (4.0 + aSeed.w * 14.0) + vec3(0.0, 0.0, b * b * 6.0 * aSeed.z);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.2 + aSeed.y * 2.4) * uPR * (12.0 / -mv.z) * (1.0 + b * 2.0);
          float tw = 0.6 + 0.4 * sin(uTime * 3.0 + aSeed.x * 60.0);
          vA = (0.25 + 0.75 * k) * tw * (1.0 - smoothstep(0.35, 1.0, b));
          vC = aSeed.z < 0.6 ? vec3(1.0, 0.86, 0.55) : aSeed.z < 0.85 ? vec3(1.0, 0.95, 0.9) : vec3(1.0, 0.5, 0.75);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = pow(smoothstep(0.5, 0.0, d), 1.6) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC * 2.2, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.form = 0;
    this.formTarget = 0;
    this.burst = 0;
    this.bursting = false;
  }

  update(time, dt) {
    this.form = damp(this.form, this.formTarget, 1.6, dt);
    if (this.bursting) this.burst = Math.min(1, this.burst + dt / 2.2);
    this.uniforms.uForm.value = this.form;
    this.uniforms.uBurst.value = this.burst;
    this.uniforms.uTime.value = time;
    this.points.visible = this.burst < 1;
  }
}
