import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NOISE, clamp, damp, lerp, smooth, easeInOut } from './glsl.js';
import { FxParticles } from './particles.js';
import { drawPostcardBack, drawFallbackPoster } from '../textures/postcard.js';

const MAX_INFLIGHT = 4;
const BACK_KEEP = 3; // postcard backs further than this from the active film are freed

export const CARD_W = 1.8;
export const CARD_H = 2.7;
export const SPACING = 3.4;
export const Z0 = -10;
export const cardZ = (i) => Z0 - i * SPACING;
const GLASS = 0.12; // thickness of the glass frame

const posterVert = /* glsl */ `
uniform float uTime, uBend, uHover;
uniform vec2 uMouse, uSize;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
void main(){
  vUv = uv;
  vec3 p = position;
  float cx = uv.x - 0.5;
  p.z += cx * cx * uBend * 1.6;
  vec2 dm = uv - uMouse;
  float d = length(dm);
  float t = clamp(1.0 - 2.0 * d, 0.0, 1.0);
  float s = t * t * (3.0 - 2.0 * t);
  float w = d * 22.0 - uTime * 5.0;
  float amp = 0.014 * uHover;
  p.z += sin(w) * amp * s;
  // The surface's slope, so light follows the curl and the hover ripple.
  float dRipple = amp * (22.0 * cos(w) * s - sin(w) * 12.0 * t * (1.0 - t));
  vec2 slope = (vec2(2.0 * cx * uBend * 1.6, 0.0) + dRipple * dm / max(d, 1e-4)) / uSize;
  vec3 n = normalize(vec3(-slope, 1.0));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vView = normalize(cameraPosition - wp.xyz);
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const posterFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uImgAspect, uPlaneAspect;
uniform float uTime, uFocus, uReveal, uGlitch, uHover, uDim, uFade, uSheen, uGain, uLit, uSpec;
uniform vec3 uTint, uFog, uLightPos, uLightColor;
uniform vec2 uMouse;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
${NOISE}
vec2 cover(vec2 uv){
  vec2 s = vec2(1.0);
  if (uImgAspect > uPlaneAspect) s.x = uPlaneAspect / uImgAspect; else s.y = uImgAspect / uPlaneAspect;
  return (uv - 0.5) * s + 0.5;
}
void main(){
  // Materialize: noise threshold with a hot edge
  float n = fbm(vec3(vUv * 4.0, 1.7));
  float th = mix(-0.05, 1.0, uReveal);
  if (n > th) discard;
  float rim = smoothstep(th - 0.07, th, n) * (1.0 - step(0.999, uReveal));

  vec2 uv = vUv;
  float g = uGlitch;
  float row = floor(uv.y * 28.0);
  float jump = step(0.55, hash12(vec2(row * 3.1, floor(uTime * 16.0))));
  uv.x += (hash12(vec2(row, floor(uTime * 22.0))) - 0.5) * 0.14 * g * jump;
  vec2 cuv = cover(uv);
  float ca = 0.0015 + g * 0.025;
  vec3 col;
  col.r = texture2D(uMap, cuv + vec2(ca, 0.0)).r;
  col.g = texture2D(uMap, cuv).g;
  col.b = texture2D(uMap, cuv - vec2(ca, 0.0)).b;
  col += g * jump * 0.15 * uTint;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 asleep = mix(vec3(lum), col, 0.4) * 0.42;
  col = mix(asleep, col, 0.25 + 0.75 * uFocus);

  // Key light: a soft wrap-around diffuse and a glossy highlight that slides
  // across the card as it turns, curls or ripples.
  vec3 N = normalize(vN);
  vec3 V = normalize(vView);
  vec3 L = normalize(uLightPos - vWorld);
  float wrap = clamp((dot(N, L) + 0.55) / 1.55, 0.0, 1.0);
  col *= mix(1.0, mix(0.58, 1.12, wrap), uLit);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 140.0);
  col += mix(vec3(1.0, 0.97, 0.92), uLightColor, 0.35) * spec * uSpec * (0.3 + 0.7 * uFocus);

  // Holographic sheen, strongest at grazing angles and under the pointer
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  float band = sin((vUv.x * 0.7 + vUv.y) * 5.0 + uMouse.x * 3.0 - uTime * 0.5);
  vec3 irid = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + band * 0.25 + fres));
  col += irid * (0.03 + fres * 0.4) * (0.35 + uHover * 0.65) * uFocus * uSheen;
  col += uTint * smoothstep(0.5, 0.0, distance(vUv, uMouse)) * 0.22 * uHover;

  col *= uGain;
  col += uTint * rim * 5.0;
  col *= 1.0 - uDim * 0.82;
  col = mix(uFog, col, uFade);
  gl_FragColor = vec4(col, 1.0);
}
`;

const haloFrag = /* glsl */ `
uniform vec3 uTint;
uniform float uAmount;
varying vec2 vUv;
void main(){
  vec2 q = (vUv - 0.5) * vec2(1.0, 1.25);
  float d = length(q);
  float a = pow(smoothstep(0.5, 0.0, d), 2.2) * uAmount;
  gl_FragColor = vec4(uTint * a * 1.4, a);
}
`;
const haloVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class Deck {
  constructor({ films, posters, manager, envMap, pixelRatio, mobile, light }) {
    this.group = new THREE.Group();
    this.films = films;
    this.mobile = mobile;
    this.cards = [];
    this.hits = [];
    this.fog = new THREE.Color('#0b0c2a');
    this.detail = { index: -1, t: 0, open: false, rotY: Math.PI, rotYTarget: Math.PI, rotX: 0, rotXTarget: 0 };
    this.posters = posters;
    this.custom = {};
    this.fontsReady = false;
    this.inflight = 0;
    // Posters stream in near the current film; the first few go through the
    // loading manager so the intro waits for them.
    this.loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
    this.managedLoader = new THREE.TextureLoader(manager).setCrossOrigin('anonymous');
    // A slab of glass: thick enough for its edges to catch the light when a card turns.
    const frameGeo = new RoundedBoxGeometry(CARD_W + 0.12, CARD_H + 0.12, GLASS, 4, 0.05);
    const planeGeo = new THREE.PlaneGeometry(CARD_W, CARD_H, 24, 36);
    const backGeo = new THREE.PlaneGeometry(CARD_W, CARD_H, 1, 1);
    const haloGeo = new THREE.PlaneGeometry(CARD_W * 2.4, CARD_H * 1.9);

    films.forEach((film, i) => {
      const tint = new THREE.Color(film.palette[0]);
      const shared = {
        uTime: { value: 0 },
        uFocus: { value: 0 },
        uReveal: { value: 0 },
        uGlitch: { value: 0 },
        uHover: { value: 0 },
        uDim: { value: 0 },
        uFade: { value: 1 },
        uTint: { value: tint },
        uFog: { value: this.fog },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uPlaneAspect: { value: CARD_W / CARD_H },
        uSize: { value: new THREE.Vector2(CARD_W, CARD_H) },
        uLightPos: { value: light ? light.position : new THREE.Vector3(2, 2, 4) },
        uLightColor: { value: light ? light.color : new THREE.Color('#ffffff') },
      };
      const frontU = {
        ...shared,
        uMap: { value: null },
        uImgAspect: { value: 2 / 3 },
        uBend: { value: 0 },
        uSheen: { value: 1 },
        uGain: { value: 0.92 },
        uLit: { value: 1 },
        uSpec: { value: 0.32 },
      };
      const backU = {
        ...shared,
        uMap: { value: null },
        uImgAspect: { value: CARD_W / CARD_H },
        uBend: { value: 0 },
        uHover: { value: 0 },
        uGlitch: { value: 0 },
        uSheen: { value: 0.35 },
        uGain: { value: 0.74 },
        uLit: { value: 0.8 },
        uSpec: { value: 0.1 },
      };
      const frontMat = new THREE.ShaderMaterial({ uniforms: frontU, vertexShader: posterVert, fragmentShader: posterFrag });
      const backMat = new THREE.ShaderMaterial({ uniforms: backU, vertexShader: posterVert, fragmentShader: posterFrag });

      const front = new THREE.Mesh(planeGeo, frontMat);
      front.position.z = GLASS / 2 + 0.004;
      const back = new THREE.Mesh(backGeo, backMat);
      back.rotation.y = Math.PI;
      back.position.z = -GLASS / 2 - 0.004;

      const frameMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#141a4a').lerp(tint.clone(), 0.12),
        metalness: 0.35,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 1,
        iridescenceIOR: 1.5,
        iridescenceThicknessRange: [180, 720],
        sheen: 1,
        sheenRoughness: 0.32,
        sheenColor: tint.clone().lerp(new THREE.Color('#ffffff'), 0.35),
        envMap,
        envMapIntensity: 1.3,
        transparent: true,
      });
      const frame = new THREE.Mesh(frameGeo, frameMat);

      const haloU = { uTint: { value: tint }, uAmount: { value: 0 } };
      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.ShaderMaterial({
          uniforms: haloU, vertexShader: haloVert, fragmentShader: haloFrag,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }),
      );
      halo.position.z = -0.25;

      const fx = new FxParticles(film.fx, film.palette, { pixelRatio, scale: mobile ? 0.55 : 1 });

      const pivot = new THREE.Group();
      pivot.add(halo, frame, front, back);
      const holder = new THREE.Group();
      holder.add(pivot, fx.points);
      this.group.add(holder);

      const side = i % 2 === 0 ? 1 : -1;
      const card = {
        film, i, side, holder, pivot, front, back, frame, halo, fx, frontU, backU, shared, haloU,
        baseY: (Math.sin(i * 12.9898) * 0.5 + 0.5) * 1.4 - 0.7,
        roll: (Math.cos(i * 4.1414) * 0.5 + 0.5) * 0.12 - 0.06,
        reveal: 0, focus: 0, hover: 0, hoverTarget: 0, glitch: 0, backReady: false,
        mouse: new THREE.Vector2(0.5, 0.5),
        posterState: 'idle', posterImage: null, fallback: null, backTex: null, backKey: null,
      };
      front.userData.card = card;
      back.userData.card = card;
      this.hits.push(front, back);
      this.cards.push(card);
    });
  }

  // ---- Posters ----
  setFallback(c) {
    if (c.fallback) return;
    const tex = new THREE.CanvasTexture(drawFallbackPoster(c.film));
    tex.colorSpace = THREE.SRGBColorSpace;
    c.fallback = tex;
    c.frontU.uMap.value = tex;
    c.frontU.uImgAspect.value = 600 / 900;
  }

  applyPoster(c, tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    c.frontU.uMap.value = tex;
    c.frontU.uImgAspect.value = tex.image.width / tex.image.height;
    c.posterImage = tex.image;
    c.posterState = 'ready';
    if (c.fallback) { c.fallback.dispose(); c.fallback = null; }
  }

  loadPoster(i, managed = false) {
    const c = this.cards[i];
    if (!c || c.posterState !== 'idle') return;
    const p = this.posters[c.film.id];
    if (!p) { this.setFallback(c); c.posterState = 'failed'; return; }
    c.posterState = 'loading';
    this.inflight++;
    // A slow image should not leave a hole in the gallery: paint the fallback
    // art after a while and swap the poster in if it arrives.
    const slow = setTimeout(() => this.setFallback(c), 9000);
    const settle = () => { this.inflight--; clearTimeout(slow); };
    (managed ? this.managedLoader : this.loader).load(
      p.src,
      (tex) => { settle(); this.applyPoster(c, tex); },
      undefined,
      () => {
        settle();
        this.setFallback(c);
        c.posterState = 'retrying';
        setTimeout(() => this.loader.load(p.src, (tex) => this.applyPoster(c, tex), undefined, () => { c.posterState = 'failed'; }), 3000);
      },
    );
  }

  // Request posters around where the view is heading, nearest first.
  streamPosters(target, current, speed) {
    const order = [0, 1, -1, 2, 3, -2, 4, 5];
    const want = (center, ks) => {
      for (const k of ks) {
        if (this.inflight >= MAX_INFLIGHT) return;
        const i = Math.round(center) + k;
        if (i >= 0 && i < this.cards.length) this.loadPoster(i);
      }
    };
    want(target, order);
    if (Math.abs(speed) < 2) want(current, order.slice(0, 4));
  }

  posterFor(i) {
    const c = this.cards[i];
    if (c.posterImage) return c.posterImage;
    return drawFallbackPoster(c.film);
  }

  // ---- Postcard backs ----
  // Backs are 1024x1536 canvases, so only the ones near the active film are kept.
  drawBack(c) {
    const custom = this.custom[c.film.id] || null;
    const key = JSON.stringify(custom);
    if (c.backTex && c.backKey === key) return;
    const canvas = drawPostcardBack(c.film, custom, c.backTex ? c.backTex.image : undefined);
    if (c.backTex) c.backTex.needsUpdate = true;
    else {
      c.backTex = new THREE.CanvasTexture(canvas);
      c.backTex.colorSpace = THREE.SRGBColorSpace;
      c.backTex.anisotropy = 4;
    }
    c.backKey = key;
    c.backU.uMap.value = c.backTex;
    c.backReady = true;
  }

  freeBack(c) {
    if (!c.backTex) return;
    c.backTex.dispose();
    c.backTex = null;
    c.backKey = null;
    c.backU.uMap.value = null;
    c.backReady = false;
  }

  ensureBack(i) {
    if (this.fontsReady && this.cards[i]) this.drawBack(this.cards[i]);
  }

  backFor(i) {
    this.ensureBack(i);
    return this.cards[i].backTex.image;
  }

  // Call every frame; draws at most one back per call, and only when settled.
  streamBacks(active, settled) {
    if (!this.fontsReady || active < 0) return;
    for (const c of this.cards) {
      if (c.backTex && Math.abs(c.i - active) > BACK_KEEP && c.i !== this.detail.index) this.freeBack(c);
    }
    if (!settled) return;
    for (const k of [0, 1, -1]) {
      const c = this.cards[active + k];
      if (!c) continue;
      const key = JSON.stringify(this.custom[c.film.id] || null);
      if (!c.backTex || c.backKey !== key) { this.drawBack(c); return; }
    }
  }

  setCustom(i, custom) {
    const c = this.cards[i];
    if (custom) this.custom[c.film.id] = custom;
    else delete this.custom[c.film.id];
    if (this.fontsReady) this.drawBack(c);
  }

  glitch(i) {
    const c = this.cards[i];
    if (c) c.glitch = 1;
  }

  openDetail(i) {
    const d = this.detail;
    d.index = i;
    d.open = true;
    d.rotY = 0;
    d.rotYTarget = Math.PI;
    d.rotX = 0;
    d.rotXTarget = 0;
  }

  closeDetail() {
    this.detail.open = false;
  }

  flip() {
    const d = this.detail;
    d.rotYTarget = Math.round(d.rotYTarget / Math.PI) * Math.PI + Math.PI;
  }

  drag(dx, dy) {
    const d = this.detail;
    d.rotYTarget += dx * 0.009;
    d.rotXTarget = clamp(d.rotXTarget + dy * 0.006, -0.6, 0.6);
  }

  release() {
    const d = this.detail;
    d.rotYTarget = Math.round(d.rotYTarget / Math.PI) * Math.PI;
    d.rotXTarget = 0;
  }

  showingBack() {
    const k = Math.round(this.detail.rotYTarget / Math.PI);
    return Math.abs(k) % 2 === 1;
  }

  // anchor: where the camera would be without the dolly zoom; the open card is
  // placed relative to it so it holds still while the lens changes.
  update({ p, time, dt, camera, anchor = camera.position, mouse, velocity, layout }) {
    const d = this.detail;
    d.t = damp(d.t, d.open ? 1 : 0, 4.2, dt);
    if (!d.open && d.t < 0.002) d.index = -1;
    d.rotY = damp(d.rotY, d.rotYTarget, 6, dt);
    d.rotX = damp(d.rotX, d.rotXTarget, 6, dt);
    const dt01 = easeInOut(clamp(d.t, 0, 1));
    const bend = clamp(velocity * 0.09, -0.3, 0.3);

    for (const c of this.cards) {
      const di = c.i - p;
      const ad = Math.abs(di);
      const f = 1 - smooth(clamp(ad, 0, 1));
      c.focus = f;

      // Upcoming cards materialize as they approach; passed cards dissolve.
      let revealTarget = di >= 0 ? clamp(1.35 - (di - 1) * 0.42, 0, 1) : clamp(1 + (di + 0.7) * 2.2, 0, 1);
      if (!c.frontU.uMap.value) revealTarget = 0;
      c.reveal = damp(c.reveal, revealTarget, 3.2, dt);

      const fx = lerp(c.side * layout.sideX, layout.focusX, f);
      const fy = lerp(c.baseY, layout.focusY, f);
      const fz = cardZ(c.i) - (1 - f) * 0.8;
      c.holder.position.set(fx, fy, fz);

      const pv = c.pivot;
      let ry = lerp(-c.side * 0.62, 0, f) + mouse.x * 0.16 * f;
      let rx = -mouse.y * 0.1 * f;
      let rz = lerp(c.roll, 0, f);
      let s = lerp(0.92, 1, f);
      pv.position.set(0, Math.sin(time * 0.8 + c.i) * 0.05 * (1 - dt01), 0);

      const isDetail = d.index === c.i;
      if (isDetail) {
        // Fly the card in front of the camera and turn it over.
        const target = new THREE.Vector3(anchor.x, anchor.y + layout.detailY, anchor.z - layout.detailDist);
        target.sub(c.holder.position); // the deck group sits at the origin, unrotated
        pv.position.lerp(target, dt01);
        ry = lerp(ry, d.rotY, dt01);
        rx = lerp(rx, d.rotX, dt01);
        rz = lerp(rz, 0, dt01);
        s = lerp(s, layout.detailScale, dt01);
      }
      pv.rotation.set(rx, ry, rz);
      pv.scale.setScalar(s);

      c.hover = damp(c.hover, c.hoverTarget, 6, dt);
      c.glitch *= Math.exp(-dt * 3.2);
      const dist = camera.position.z - (fz + pv.position.z);
      const fade = clamp(1 - (dist - 7) / 24, 0.08, 1);
      const sh = c.shared;
      sh.uTime.value = time;
      sh.uFocus.value = Math.max(f, isDetail ? dt01 : 0);
      sh.uReveal.value = isDetail ? 1 : c.reveal;
      sh.uHover.value = c.hover;
      sh.uMouse.value.lerp(c.mouse, 0.2);
      sh.uDim.value = isDetail ? 0 : dt01;
      sh.uFade.value = isDetail ? 1 : fade;
      c.frontU.uGlitch.value = c.glitch * (0.5 + 0.5 * Math.sin(time * 60));
      c.frontU.uBend.value = isDetail ? 0 : bend * f;
      c.frame.material.opacity = isDetail ? 0.96 : c.reveal * 0.96 * (1 - dt01 * 0.75) * (0.25 + 0.75 * fade);
      c.frame.material.envMapIntensity = 1.3 * (isDetail ? 1 : fade);
      c.haloU.uAmount.value = (0.2 + 0.4 * f + 0.3 * c.hover) * c.reveal * (isDetail ? 0.5 : 1 - dt01 * 0.9);
      c.holder.visible = c.reveal > 0.01 || isDetail;
      c.back.visible = c.backReady;

      const fxTarget = (f > 0.55 ? 1 : 0) * (1 - dt01 * (isDetail ? 0.4 : 1));
      c.fx.update(time, fxTarget * c.reveal, dt);
    }
  }
}
