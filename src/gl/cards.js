import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NOISE, clamp, damp, lerp, smooth, easeInOut } from './glsl.js';
import { FxParticles } from './particles.js';
import { drawPostcardBack, drawFallbackPoster } from '../textures/postcard.js';

export const CARD_W = 1.8;
export const CARD_H = 2.7;
export const SPACING = 3.4;
export const Z0 = -10;
export const cardZ = (i) => Z0 - i * SPACING;

const posterVert = /* glsl */ `
uniform float uTime, uBend, uHover;
uniform vec2 uMouse;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main(){
  vUv = uv;
  vec3 p = position;
  float cx = uv.x - 0.5;
  p.z += cx * cx * uBend * 1.6;
  float d = distance(uv, uMouse);
  p.z += sin(d * 22.0 - uTime * 5.0) * 0.014 * uHover * smoothstep(0.5, 0.0, d);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vView = normalize(cameraPosition - wp.xyz);
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const posterFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uImgAspect, uPlaneAspect;
uniform float uTime, uFocus, uReveal, uGlitch, uHover, uDim, uFade, uSheen, uGain;
uniform vec3 uTint, uFog;
uniform vec2 uMouse;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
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

  // Holographic sheen, strongest at grazing angles and under the pointer
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.0);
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
  constructor({ films, posters, manager, envMap, pixelRatio, mobile }) {
    this.group = new THREE.Group();
    this.films = films;
    this.mobile = mobile;
    this.cards = [];
    this.hits = [];
    this.fog = new THREE.Color('#0b0c2a');
    this.detail = { index: -1, t: 0, open: false, rotY: Math.PI, rotYTarget: Math.PI, rotX: 0, rotXTarget: 0 };

    const loader = new THREE.TextureLoader(manager);
    loader.setCrossOrigin('anonymous');
    const frameGeo = new RoundedBoxGeometry(CARD_W + 0.12, CARD_H + 0.12, 0.05, 3, 0.05);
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
      };
      const frontU = {
        ...shared,
        uMap: { value: null },
        uImgAspect: { value: 2 / 3 },
        uBend: { value: 0 },
        uSheen: { value: 1 },
        uGain: { value: 0.92 },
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
      };
      const frontMat = new THREE.ShaderMaterial({ uniforms: frontU, vertexShader: posterVert, fragmentShader: posterFrag });
      const backMat = new THREE.ShaderMaterial({ uniforms: backU, vertexShader: posterVert, fragmentShader: posterFrag });

      const poster = posters[film.id];
      const setFallback = () => {
        const tex = new THREE.CanvasTexture(drawFallbackPoster(film));
        tex.colorSpace = THREE.SRGBColorSpace;
        frontU.uMap.value = tex;
        frontU.uImgAspect.value = 600 / 900;
      };
      const onPoster = (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        frontU.uMap.value = tex;
        frontU.uImgAspect.value = tex.image.width / tex.image.height;
      };
      if (poster) {
        // Show painted fallback art right away if the image fails, then try once more.
        loader.load(poster.src, onPoster, undefined, () => {
          setFallback();
          setTimeout(() => new THREE.TextureLoader().setCrossOrigin('anonymous').load(poster.src, onPoster), 2500 + i * 150);
        });
      } else setFallback();

      const front = new THREE.Mesh(planeGeo, frontMat);
      front.position.z = 0.027;
      const back = new THREE.Mesh(backGeo, backMat);
      back.rotation.y = Math.PI;
      back.position.z = -0.027;

      const frameMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#141a4a').lerp(tint.clone(), 0.12),
        metalness: 0.35,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 1,
        iridescenceIOR: 1.5,
        iridescenceThicknessRange: [180, 720],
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
      };
      front.userData.card = card;
      back.userData.card = card;
      this.hits.push(front, back);
      this.cards.push(card);
    });
  }

  // Postcard backs need the fonts, so they are drawn after fonts load.
  drawBacks() {
    for (const c of this.cards) {
      const tex = new THREE.CanvasTexture(drawPostcardBack(c.film));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      c.backU.uMap.value = tex;
      c.backReady = true;
    }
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

  update({ p, time, dt, camera, mouse, velocity, layout }) {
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
        const target = new THREE.Vector3(camera.position.x, camera.position.y + layout.detailY, camera.position.z - layout.detailDist);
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
      c.frame.material.opacity = isDetail ? 0.96 : c.reveal * 0.96 * (1 - dt01 * 0.75);
      c.haloU.uAmount.value = (0.2 + 0.4 * f + 0.3 * c.hover) * c.reveal * (isDetail ? 0.5 : 1 - dt01 * 0.9);
      c.holder.visible = c.reveal > 0.01 || isDetail;
      c.back.visible = c.backReady;

      const fxTarget = (f > 0.55 ? 1 : 0) * (1 - dt01 * (isDetail ? 0.4 : 1));
      c.fx.update(time, fxTarget * c.reveal, dt);
    }
  }
}
