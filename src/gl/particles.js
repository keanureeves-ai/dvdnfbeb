import * as THREE from 'three';

// Themed particle clouds. Each film picks one effect; the cloud blooms out of the
// card when it comes into focus (uFocus 0 -> 1) and collapses when it leaves.

// motion: 0 orbit, 1 fall, 2 rise, 3 drift
// shape: 0 glow, 1 sparkle, 2 snowflake, 3 bubble, 4 petal, 5 lantern, 6 balloon, 7 confetti, 8 leaf, 9 butterfly
const FX = {
  sparkle: { motion: 0, shape: 1, size: 0.22, count: 200, additive: true },
  stars: { motion: 0, shape: 1, size: 0.3, count: 160, additive: true },
  pixie: { motion: 2, shape: 0, size: 0.12, count: 320, additive: true },
  confetti: { motion: 1, shape: 7, size: 0.16, count: 220, additive: false },
  leaves: { motion: 1, shape: 8, size: 0.24, count: 140, additive: false },
  bubbles: { motion: 2, shape: 3, size: 0.24, count: 170, additive: true },
  petals: { motion: 1, shape: 4, size: 0.2, count: 170, additive: false },
  sand: { motion: 3, shape: 0, size: 0.07, count: 520, additive: true },
  embers: { motion: 2, shape: 0, size: 0.1, count: 380, additive: true },
  snow: { motion: 1, shape: 2, size: 0.22, count: 260, additive: true },
  balloons: { motion: 2, shape: 6, size: 0.38, count: 70, additive: false },
  lanterns: { motion: 2, shape: 5, size: 0.3, count: 90, additive: true },
  orbs: { motion: 3, shape: 0, size: 0.34, count: 110, additive: true },
  butterflies: { motion: 2, shape: 9, size: 0.26, count: 90, additive: false },
};

const vert = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uFocus, uSize, uPR, uMotion, uNumColors, uBurstMin;
uniform vec3 uBox;
uniform vec3 uC0, uC1, uC2, uC3, uC4;
varying vec4 vSeed;
varying float vAlpha;
varying vec3 vColor;

vec3 pickColor(float r){
  float k = floor(r * uNumColors);
  return k < 1.0 ? uC0 : k < 2.0 ? uC1 : k < 3.0 ? uC2 : k < 4.0 ? uC3 : uC4;
}

void main(){
  vSeed = aSeed;
  float t = uTime * (0.55 + aSeed.w * 0.7) + aSeed.x * 40.0;
  vec3 B = uBox;
  vec3 p = position * B;
  float life = 1.0;
  int m = int(uMotion + 0.5);
  if (m == 0) {
    float dir = aSeed.y > 0.5 ? 1.0 : -1.0;
    float a = aSeed.x * 6.2831 + t * 0.22 * dir;
    float r = mix(0.6, 1.0, aSeed.z);
    p = vec3(cos(a) * r * B.x, position.y * B.y + sin(t + aSeed.x * 10.0) * 0.15, sin(a) * r * B.z);
  } else if (m == 1) {
    float h = 2.0 * B.y;
    float y = mod(p.y + B.y - t * 0.32 * (0.6 + aSeed.z), h) - B.y;
    p = vec3(p.x + sin(t * 1.3 + aSeed.x * 20.0) * 0.28, y, p.z + cos(t * 0.9 + aSeed.y * 20.0) * 0.22);
    life = smoothstep(B.y, B.y * 0.65, y) * smoothstep(-B.y, -B.y * 0.65, y);
  } else if (m == 2) {
    float h = 2.0 * B.y;
    float y = mod(p.y + B.y + t * 0.36 * (0.5 + aSeed.z), h) - B.y;
    p = vec3(p.x + sin(t * 1.7 + aSeed.x * 30.0) * 0.14, y, p.z + cos(t * 1.3 + aSeed.y * 30.0) * 0.14);
    life = smoothstep(B.y, B.y * 0.6, y) * smoothstep(-B.y, -B.y * 0.75, y);
  } else {
    float w = 2.0 * B.x;
    float x = mod(p.x + B.x + t * 0.28 * (0.4 + aSeed.z), w) - B.x;
    p = vec3(x, p.y + sin(t + aSeed.x * 12.0) * 0.22, p.z + cos(t * 0.7 + aSeed.y * 9.0) * 0.2);
    life = smoothstep(B.x, B.x * 0.7, x) * smoothstep(-B.x, -B.x * 0.7, x);
  }
  float e = 1.0 - pow(1.0 - clamp(uFocus, 0.0, 1.0), 3.0);
  p *= mix(uBurstMin, 1.0, e);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * mix(0.55, 1.35, aSeed.y) * uPR * (320.0 / -mv.z);
  vAlpha = life * smoothstep(0.0, 0.35, uFocus);
  vColor = pickColor(aSeed.w);
}
`;

const frag = /* glsl */ `
uniform float uShape, uTime, uGain;
varying vec4 vSeed;
varying float vAlpha;
varying vec3 vColor;

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main(){
  vec2 uv = gl_PointCoord * 2.0 - 1.0; uv.y = -uv.y;
  int s = int(uShape + 0.5);
  float spin = vSeed.x * 6.2831 + uTime * (vSeed.y - 0.5) * 1.6;
  vec3 col = vColor;
  float a = 0.0;
  float r = length(uv);
  if (s == 0) {
    a = pow(smoothstep(1.0, 0.0, r), 2.2);
    col *= 1.0 + 2.0 * smoothstep(0.35, 0.0, r);
  } else if (s == 1) {
    vec2 q = abs(rot(spin * 0.25) * uv);
    float rays = max(smoothstep(0.1, 0.0, q.y) * smoothstep(1.0, 0.0, q.x), smoothstep(0.1, 0.0, q.x) * smoothstep(1.0, 0.0, q.y));
    float core = pow(smoothstep(0.55, 0.0, r), 2.0);
    a = max(core, rays);
    col *= 1.0 + 2.5 * core;
    a *= 0.75 + 0.25 * sin(uTime * 4.0 + vSeed.z * 30.0);
  } else if (s == 2) {
    float ang = atan(uv.y, uv.x) + spin * 0.2;
    float arms = smoothstep(0.09, 0.0, abs(sin(3.0 * ang)) * r) * smoothstep(1.0, 0.7, r);
    float core = smoothstep(0.3, 0.0, r);
    a = max(arms, core) * 0.9;
    col = mix(col, vec3(1.0), 0.5) * 1.4;
  } else if (s == 3) {
    float ring = smoothstep(0.12, 0.0, abs(r - 0.78));
    float fill = 0.12 * step(r, 0.8);
    float hi = smoothstep(0.28, 0.0, length(uv - vec2(-0.32, 0.34)));
    a = (ring * 0.85 + fill + hi) * step(r, 1.0);
    col = mix(col, vec3(1.0), hi * 0.8) * 1.3;
  } else if (s == 4) {
    vec2 q = rot(spin) * uv;
    float d = length(q / vec2(0.42, 0.88));
    a = smoothstep(1.0, 0.86, d);
    col *= 0.72 + 0.4 * (q.y + 0.6);
  } else if (s == 5) {
    vec2 q = uv;
    vec2 b = abs(q) - vec2(0.36, 0.5);
    float box = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.12;
    float body = smoothstep(0.03, -0.03, box);
    float glow = smoothstep(0.55, -0.1, box);
    a = max(body, glow * 0.45);
    col *= mix(1.0, 2.6, smoothstep(0.4, 0.0, length(q * vec2(1.0, 0.8))));
  } else if (s == 6) {
    vec2 q = uv - vec2(0.0, 0.18);
    float d = length(q * vec2(1.0, 0.86));
    float body = smoothstep(0.66, 0.6, d);
    float hi = smoothstep(0.22, 0.0, length(q - vec2(-0.22, 0.24)));
    float knot = smoothstep(0.08, 0.0, length(uv - vec2(0.0, -0.52)));
    float str = smoothstep(0.03, 0.0, abs(uv.x + sin(uv.y * 6.0) * 0.04)) * step(uv.y, -0.55);
    a = max(max(body, knot), str * 0.6);
    col = mix(col * (0.75 + 0.4 * (q.y + 0.5)), vec3(1.0), hi * 0.7);
  } else if (s == 7) {
    float flip = uTime * 3.0 + vSeed.z * 20.0;
    vec2 q = rot(spin * 1.5) * uv;
    float wdt = 0.62 * abs(cos(flip));
    a = step(abs(q.x), wdt) * step(abs(q.y), 0.26);
    col *= 0.6 + 0.5 * abs(cos(flip));
  } else if (s == 8) {
    vec2 q = rot(spin) * uv;
    float edge = abs(q.x) - 0.42 * (1.0 - q.y * q.y);
    a = smoothstep(0.04, -0.02, edge) * step(abs(q.y), 1.0);
    float vein = smoothstep(0.04, 0.0, abs(q.x));
    col *= (0.78 + 0.35 * q.y) * (1.0 - vein * 0.35);
  } else {
    float flap = abs(sin(uTime * 9.0 + vSeed.x * 20.0));
    vec2 q = rot(sin(spin) * 0.3) * uv;
    q.x /= mix(0.2, 1.0, flap);
    vec2 aq = vec2(abs(q.x), q.y);
    float w1 = smoothstep(0.46, 0.4, length(aq - vec2(0.42, 0.22)));
    float w2 = smoothstep(0.32, 0.26, length(aq - vec2(0.32, -0.36)));
    float body = step(abs(uv.x), 0.05) * step(abs(uv.y), 0.55);
    a = max(max(w1, w2), body);
    col *= 0.8 + 0.4 * (1.0 - length(aq));
  }
  if (a * vAlpha < 0.01) discard;
  gl_FragColor = vec4(col * uGain, a * vAlpha);
}
`;

export class FxParticles {
  constructor(type, palette, { box = [2.1, 2.0, 1.4], scale = 1, pixelRatio = 1, burstMin = 0.12 } = {}) {
    const cfg = FX[type] || FX.sparkle;
    const count = Math.round(cfg.count * scale);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Keep particles mostly out of the card's face: bias toward the edges.
      let x = Math.random() * 2 - 1;
      let y = Math.random() * 2 - 1;
      const z = Math.random() * 2 - 1;
      if (Math.abs(x) < 0.45 && Math.abs(z) < 0.35) x = Math.sign(x || 1) * (0.45 + Math.random() * 0.55);
      pos.set([x, y, z], i * 3);
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

    const cols = palette.map((h) => new THREE.Color(h));
    while (cols.length < 5) cols.push(cols[cols.length % palette.length].clone());
    this.uniforms = {
      uTime: { value: 0 },
      uFocus: { value: 0 },
      uSize: { value: cfg.size },
      uPR: { value: pixelRatio },
      uMotion: { value: cfg.motion },
      uShape: { value: cfg.shape },
      uBox: { value: new THREE.Vector3(...box) },
      uNumColors: { value: Math.min(palette.length, 5) },
      uBurstMin: { value: burstMin },
      uGain: { value: cfg.additive ? 1.6 : 1.0 },
      uC0: { value: cols[0] }, uC1: { value: cols[1] }, uC2: { value: cols[2] }, uC3: { value: cols[3] }, uC4: { value: cols[4] },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.focus = 0;
  }

  update(time, focusTarget, dt, rate = 2.4) {
    this.focus += (focusTarget - this.focus) * (1 - Math.exp(-rate * dt));
    this.uniforms.uTime.value = time;
    this.uniforms.uFocus.value = this.focus;
    this.points.visible = this.focus > 0.004;
  }
}
