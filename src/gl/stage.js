import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Emblem } from './emblem.js';
import { FxParticles } from './particles.js';

const FLOOR_Y = -1.9;

// The finale: a mirrored stage with beams of light, the emblem and fireworks.
export class Stage {
  constructor({ z, envMap, pixelRatio, mobile }) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0, z);
    this.z = z;

    const res = mobile ? 0.35 : 0.5;
    this.mirror = new Reflector(new THREE.CircleGeometry(30, 96), {
      clipBias: 0.003,
      textureWidth: window.innerWidth * res * Math.min(window.devicePixelRatio, 1.5),
      textureHeight: window.innerHeight * res * Math.min(window.devicePixelRatio, 1.5),
      color: 0x8a8fb8,
    });
    this.mirror.rotation.x = -Math.PI / 2;
    this.mirror.position.y = FLOOR_Y;

    // Darkens the mirror toward the edges and draws glowing rings on it.
    this.floorU = { uTime: { value: 0 }, uPulse: { value: 0 } };
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 96),
      new THREE.ShaderMaterial({
        uniforms: this.floorU,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uPulse; varying vec2 vP;
          void main(){
            float r = length(vP);
            float rings = 0.0;
            for (int i = 1; i < 6; i++) {
              float R = float(i) * 2.2;
              rings += smoothstep(0.035, 0.0, abs(r - R)) * (0.35 + 0.25 * sin(uTime * 1.4 - float(i)));
            }
            float wave = smoothstep(0.25, 0.0, abs(r - mod(uTime * 3.0, 24.0))) * uPulse;
            float ang = atan(vP.y, vP.x);
            float spokes = smoothstep(0.015, 0.0, abs(sin(ang * 12.0)) * r * 0.08) * smoothstep(12.0, 3.0, r) * 0.25;
            vec3 glow = vec3(0.96, 0.82, 0.55) * (rings + spokes) + vec3(1.0, 0.5, 0.8) * wave * 2.0;
            float dark = smoothstep(4.0, 22.0, r);
            gl_FragColor = vec4(glow * 1.6 * (1.0 - dark), max(dark * 0.97, 0.0));
          }`,
        transparent: true,
        depthWrite: false,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y + 0.005;

    // Columns of light around the stage
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.floorU.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv;
        void main(){
          float a = pow(1.0 - vUv.y, 1.6) * (0.75 + 0.25 * sin(uTime * 2.0 + vUv.y * 10.0));
          gl_FragColor = vec4(vec3(0.75, 0.8, 1.0) * a * 2.4, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const beams = new THREE.Group();
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.08 + (i / (n - 1)) * 0.84); // back half only, never between camera and emblem
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 9, 8, 1, true), beamMat);
      b.position.set(Math.cos(a) * 7.5, FLOOR_Y + 4.5, Math.sin(a) * 7.5 - 1);
      beams.add(b);
    }
    // Soft cone of light from above onto the emblem
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 9, 64, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          void main(){
            float a = pow(1.0 - vUv.y, 2.0) * 0.18 * smoothstep(0.0, 0.15, vUv.y);
            gl_FragColor = vec4(vec3(1.0, 0.9, 0.75) * a, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }),
    );
    cone.position.set(0, FLOOR_Y + 4.5, 0);

    this.emblem = new Emblem({ envMap, pixelRatio, particles: false });
    this.emblem.group.position.set(0, 0.7, 0);
    this.emblem.group.scale.setScalar(0.72);
    this.emblem.appearTarget = 1;

    this.dust = new FxParticles('pixie', ['#f7d98b', '#ff7eb6', '#74e6d8', '#ffffff'], {
      box: [9, 3.5, 6], pixelRatio, scale: mobile ? 1 : 2, burstMin: 0.5,
    });
    this.dust.points.position.y = 1;

    this.fireworks = new Fireworks({ pixelRatio, max: mobile ? 2400 : 5000 });

    this.group.add(this.mirror, floor, beams, cone, this.emblem.group, this.dust.points, this.fireworks.points);
    this.active = 0;
  }

  launch(x, y) {
    this.fireworks.launch(new THREE.Vector3(x, y, -1 - Math.random() * 2), FLOOR_Y);
    this.floorU.uPulse.value = 1;
  }

  update(time, dt, mouse, active) {
    this.active = active;
    this.group.visible = active > 0.001;
    this.mirror.visible = active > 0.05;
    if (!this.group.visible) return;
    this.floorU.uTime.value = time;
    this.floorU.uPulse.value *= Math.exp(-dt * 0.6);
    this.emblem.update(time, dt, mouse);
    this.dust.update(time, active, dt);
    this.fireworks.update(dt, time);
  }
}

// A CPU-driven pool of firework sparks.
const PALETTES = [
  ['#f7d98b', '#ffffff', '#ffb347'],
  ['#ff7eb6', '#ffd1e8', '#b266ff'],
  ['#74e6d8', '#9fe6ff', '#ffffff'],
  ['#ff5d73', '#ffd23f', '#3ec1f3'],
  ['#b57bff', '#ff9a2e', '#fff1c1'],
];

class Fireworks {
  constructor({ pixelRatio, max }) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.size = new Float32Array(max);
    this.kind = new Uint8Array(max); // 0 spark, 1 rocket
    this.cursor = 0;
    this.pending = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uPR: { value: pixelRatio } },
        vertexShader: /* glsl */ `
          attribute float aAlpha; attribute float aSize; attribute vec3 color;
          uniform float uPR; varying float vA; varying vec3 vC;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aSize * uPR * (300.0 / -mv.z);
            vA = aAlpha; vC = color;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA; varying vec3 vC;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = pow(smoothstep(0.5, 0.0, d), 2.0) * vA;
            if (a < 0.01) discard;
            gl_FragColor = vec4(vC * 3.0, a);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.onBurst = null;
  }

  spawn(p, v, c, life, size, kind = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.life[i] = life;
    this.age[i] = 0;
    this.size[i] = size;
    this.kind[i] = kind;
    return i;
  }

  launch(target, floorY) {
    const from = new THREE.Vector3(target.x + (Math.random() - 0.5) * 0.6, floorY, target.z);
    const t = 0.9;
    const v = new THREE.Vector3((target.x - from.x) / t, (target.y - from.y) / t + 0.5 * 2.2 * t, 0);
    const i = this.spawn(from, v, new THREE.Color('#fff1c1'), t, 0.12, 1);
    this.pending.push({ i, target: target.clone(), palette: PALETTES[Math.floor(Math.random() * PALETTES.length)] });
  }

  burst(p, palette) {
    const cols = palette.map((h) => new THREE.Color(h));
    const n = 220 + Math.floor(Math.random() * 120);
    const speed = 2.2 + Math.random() * 1.4;
    const ring = Math.random() < 0.3;
    const v = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      if (ring) {
        const a = (k / n) * Math.PI * 2;
        v.set(Math.cos(a), Math.sin(a), (Math.random() - 0.5) * 0.2).multiplyScalar(speed);
      } else {
        v.randomDirection().multiplyScalar(speed * (0.75 + Math.random() * 0.25));
      }
      this.spawn(p, v, cols[k % cols.length], 1.4 + Math.random() * 1.1, 0.07 + Math.random() * 0.06, 0);
    }
    if (this.onBurst) this.onBurst();
  }

  update(dt, time) {
    const g = -2.2;
    for (let k = this.pending.length - 1; k >= 0; k--) {
      const r = this.pending[k];
      if (this.age[r.i] >= this.life[r.i] - 0.02) {
        this.burst(r.target, r.palette);
        this.pending.splice(k, 1);
      }
    }
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) { this.alpha[i] = 0; continue; }
      this.age[i] += dt;
      const j = i * 3;
      const drag = this.kind[i] === 1 ? 1 : Math.exp(-1.6 * dt);
      this.vel[j] *= drag; this.vel[j + 1] = this.vel[j + 1] * drag + g * dt; this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const t = Math.min(1, this.age[i] / this.life[i]); // >1 would make pow() return NaN
      const twinkle = t > 0.6 ? 0.5 + 0.5 * Math.sin(time * 40 + i) : 1;
      this.alpha[i] = this.kind[i] === 1 ? 1 : Math.pow(1 - t, 1.4) * twinkle;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }
}
