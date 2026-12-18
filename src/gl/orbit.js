import * as THREE from 'three';
import { damp } from './glsl.js';

// A few film cards riding the hero star's gold orbit. They use the gallery's
// own poster textures, face the viewer, pass in front of and behind the star,
// and step aside (fade) wherever they would cross the hero text.
const CARD_W = 0.46;
const CARD_H = 0.69;
const BORDER = 0.022;
const ORBIT_R = 2.85; // the radius of the emblem's gold orbit line
const ORBIT_TILT = new THREE.Euler(1.2, 0.3, 0);

const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const frag = /* glsl */ `
  uniform sampler2D uMap; uniform float uImgAspect, uOpacity; uniform vec3 uEdge;
  varying vec2 vUv;
  void main(){
    vec2 half_ = vec2(${(CARD_W / 2).toFixed(3)}, ${(CARD_H / 2).toFixed(3)});
    vec2 p = (vUv - 0.5) * half_ * 2.0;
    float r = 0.03;
    float d = length(max(abs(p) - half_ + r, 0.0)) - r;
    if (d > 0.0) discard;
    vec2 inner = (p / (half_ - ${BORDER.toFixed(3)})) * 0.5 + 0.5;
    float planeAspect = ${(CARD_W / CARD_H).toFixed(4)};
    vec2 s = vec2(1.0);
    if (uImgAspect > planeAspect) s.x = planeAspect / uImgAspect; else s.y = uImgAspect / planeAspect;
    vec3 col = texture2D(uMap, (inner - 0.5) * s + 0.5).rgb;
    float edge = smoothstep(-${BORDER.toFixed(3)} - 0.004, -${BORDER.toFixed(3)}, d);
    col = mix(col * 0.95, uEdge, edge);
    gl_FragColor = vec4(col, uOpacity);
  }`;

export class HeroOrbit {
  constructor({ deck, indices }) {
    this.deck = deck;
    this.group = new THREE.Group();
    this.tilt = new THREE.Matrix4().makeRotationFromEuler(ORBIT_TILT);
    this.textRect = null; // the hero text, in normalized device coordinates
    const geo = new THREE.PlaneGeometry(CARD_W, CARD_H);
    this.items = indices.map((i, k) => {
      const card = deck.cards[i];
      const u = {
        uMap: { value: null },
        uImgAspect: { value: 2 / 3 },
        uOpacity: { value: 0 },
        uEdge: { value: new THREE.Color(card.film.palette[0]).lerp(new THREE.Color('#fff4d6'), 0.65).multiplyScalar(1.4) },
      };
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true }));
      mesh.userData.card = card;
      mesh.visible = false;
      this.group.add(mesh);
      return { i, card, mesh, u, phase: (k / indices.length) * Math.PI * 2, fade: 0, spin: (k % 2 ? 1 : -1) * 0.12 };
    });
    this.group.visible = false;
    this.local = new THREE.Vector3();
    this.ndc = new THREE.Vector3();
  }

  // Start fetching the posters (after the intro has what it needs).
  load() {
    for (const it of this.items) this.deck.loadPoster(it.i);
  }

  // rect: the hero text's box in pixels, or null
  setTextRect(rect) {
    if (!rect) { this.textRect = null; return; }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 28;
    this.textRect = {
      x0: ((rect.left - pad) / w) * 2 - 1,
      x1: ((rect.right + pad) / w) * 2 - 1,
      y0: 1 - ((rect.bottom + pad) / h) * 2,
      y1: 1 - ((rect.top - pad) / h) * 2,
    };
  }

  hits() {
    return this.group.visible ? this.items.filter((it) => it.mesh.visible && it.u.uOpacity.value > 0.5).map((it) => it.mesh) : [];
  }

  // amount: 0..1, how present the orbit is (it leaves as the flight starts)
  update({ time, dt, emblem, camera, amount }) {
    this.group.visible = amount > 0.01;
    if (!this.group.visible) return;
    emblem.inner.updateWorldMatrix(true, false);
    const world = emblem.inner.matrixWorld;
    const scale = emblem.group.scale.x * emblem.inner.scale.x;
    const t = this.textRect;
    for (const it of this.items) {
      const tex = it.card.frontU.uMap.value;
      const a = time * 0.16 + it.phase;
      this.local.set(Math.cos(a) * ORBIT_R, Math.sin(a) * ORBIT_R, 0).applyMatrix4(this.tilt).applyMatrix4(world);
      const m = it.mesh;
      m.position.copy(this.local);
      m.quaternion.copy(camera.quaternion);
      m.rotateZ(Math.sin(time * 0.7 + it.phase) * 0.12 + it.spin);
      m.scale.setScalar(scale);
      // Step aside where the hero text is.
      this.ndc.copy(this.local).project(camera);
      const overText = t && this.ndc.x > t.x0 && this.ndc.x < t.x1 && this.ndc.y > t.y0 && this.ndc.y < t.y1;
      it.fade = damp(it.fade, tex && !overText ? 1 : 0, 4, dt);
      const o = it.fade * amount;
      it.u.uOpacity.value = o;
      m.visible = o > 0.01;
      if (tex) {
        it.u.uMap.value = tex;
        it.u.uImgAspect.value = it.card.frontU.uImgAspect.value;
      }
    }
  }
}
