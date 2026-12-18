import * as THREE from 'three';
import { NOISE, damp } from './glsl.js';

// The finale's wall of posters: every film on a curved wall behind the stage.
// The posters share one atlas painted in the browser (nothing is stored in the
// site): first the film's colours and title, then the real poster as it
// arrives. Hover lifts a poster; a click flies back to that film.
// A low panorama far behind the stage: 24 posters across, 4 rows up.
const COLS = 24;
const ROWS = 4;
const POSTER_W = 0.9;
const POSTER_H = 1.35;
const RADIUS = 19;
const PITCH_X = 1.04;
const PITCH_Y = 1.5;
const BOTTOM = -1.02; // centre of the lowest row (the floor is at -1.9)
const MAX_INFLIGHT = 3;

const vert = /* glsl */ `
  attribute vec2 aCell;
  attribute float aIndex;
  uniform vec2 uCellSize;
  uniform float uHover, uHoverAmt, uTime;
  uniform mat4 uScreenVP; // the main camera's view-projection
  varying vec2 vUv, vLocal;
  varying float vIndex, vHov;
  varying vec4 vClip; // where this point sits in the main view
  void main(){
    vLocal = uv;
    vUv = aCell + uv * uCellSize;
    vIndex = aIndex;
    float hov = (1.0 - step(0.5, abs(aIndex - uHover))) * uHoverAmt;
    vHov = hov;
    vec3 p = position * (1.0 + 0.12 * hov);
    p.z += 0.45 * hov + sin(uTime * 0.7 + aIndex * 0.61) * 0.035;
    vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vClip = uScreenVP * world;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const frag = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uReveal, uDim;
  uniform vec4 uQuiet; // the page text's box in the main view (NDC): x0, y0, x1, y1
  uniform vec2 uQuietSoft; // and its soft edge
  varying vec2 vUv, vLocal;
  varying float vIndex, vHov;
  varying vec4 vClip;
  ${NOISE}
  void main(){
    // Posters materialize one after another, as the cards do.
    float r = clamp(uReveal * 1.7 - vIndex / ${COLS * ROWS}.0 * 0.7, 0.0, 1.0);
    if (r < 0.999) {
      float n = fbm(vec3(vLocal * 4.0, vIndex * 1.3));
      if (n > mix(-0.05, 1.0, r)) discard;
    }
    vec3 col = texture2D(uAtlas, vUv).rgb;
    vec2 q = abs(vLocal - 0.5);
    float edge = smoothstep(0.47, 0.5, max(q.x, q.y * 1.0));
    col = mix(col, vec3(1.0, 0.93, 0.78), edge * 0.6);
    // Posters behind the page text sit back, so the words stay readable. The
    // box is measured in the main view, so the floor's reflection matches.
    vec2 s = vClip.xy / vClip.w;
    vec2 a = smoothstep(uQuiet.xy - uQuietSoft, uQuiet.xy, s);
    vec2 b = 1.0 - smoothstep(uQuiet.zw, uQuiet.zw + uQuietSoft, s);
    col *= mix(uDim * mix(1.0, 0.4, a.x * a.y * b.x * b.y), 1.25, vHov);
    gl_FragColor = vec4(col, 1.0);
  }`;

export class PosterWall {
  constructor({ films, posters, deck, mobile }) {
    this.films = films;
    this.mobile = mobile;
    this.posters = posters;
    this.deck = deck;
    this.count = Math.min(films.length, COLS * ROWS);
    this.cw = mobile ? 64 : 128;
    this.ch = mobile ? 96 : 192;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.prepared = false;
    this.state = new Array(this.count).fill('idle'); // idle | loading | done | failed
    this.inflight = 0;
    this.dirty = false;
    this.uploadedAt = 0;
    this.hover = -1;
    this.reveal = 0;
    this.tmpM = new THREE.Matrix4();
    this.tmpV = new THREE.Vector3();
  }

  // Build the atlas and the wall the first time the finale comes near.
  prepare() {
    if (this.prepared) return;
    this.prepared = true;
    const canvas = document.createElement('canvas');
    canvas.width = COLS * this.cw;
    canvas.height = ROWS * this.ch;
    this.ctx = canvas.getContext('2d');
    for (let i = 0; i < this.count; i++) this.paintPlaceholder(i);
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const geo = new THREE.PlaneGeometry(POSTER_W, POSTER_H);
    const cell = new Float32Array(this.count * 2);
    const index = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const [cx, cy] = this.cellOf(i);
      // canvas rows run down; texture v runs up
      cell.set([cx / COLS, 1 - (cy + 1) / ROWS], i * 2);
      index[i] = i;
    }
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
    geo.setAttribute('aIndex', new THREE.InstancedBufferAttribute(index, 1));
    this.uniforms = {
      uAtlas: { value: this.texture },
      uCellSize: { value: new THREE.Vector2(1 / COLS, 1 / ROWS) },
      uHover: { value: -1 },
      uHoverAmt: { value: 0 },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uDim: { value: 0.5 },
      uQuiet: { value: new THREE.Vector4(9, 9, 9, 9) }, // off screen until the text is measured
      uQuietSoft: { value: new THREE.Vector2(0.1, 0.1) },
      uScreenVP: { value: new THREE.Matrix4() },
    };
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vert, fragmentShader: frag }), this.count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.count; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const theta = -Math.PI / 2 + ((col - (COLS - 1) / 2) * PITCH_X) / RADIUS;
      const y = BOTTOM + (ROWS - 1 - row) * PITCH_Y;
      q.setFromAxisAngle(up, Math.atan2(-Math.cos(theta), -Math.sin(theta)));
      m.compose(new THREE.Vector3(Math.cos(theta) * RADIUS, y, Math.sin(theta) * RADIUS), q, new THREE.Vector3(1, 1, 1));
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.group.add(this.mesh);
  }

  cellOf(i) {
    return [i % COLS, Math.floor(i / COLS)];
  }

  paintPlaceholder(i) {
    const f = this.films[i];
    const [cx, cy] = this.cellOf(i);
    const x = cx * this.cw;
    const y = cy * this.ch;
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(x, y, x + this.cw, y + this.ch);
    g.addColorStop(0, f.palette[2] || f.palette[0]);
    g.addColorStop(0.55, f.palette[1] || f.palette[0]);
    g.addColorStop(1, '#0b0c2a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, this.cw, this.ch);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    const size = Math.round(this.cw * 0.13);
    ctx.font = `${size}px "IM Fell English", serif`;
    const words = (f.short || f.title).split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > this.cw * 0.84 && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
    lines.slice(0, 4).forEach((l, k) => ctx.fillText(l, x + this.cw / 2, y + this.ch * 0.62 + k * size * 1.15));
  }

  paintPoster(i, img) {
    const [cx, cy] = this.cellOf(i);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    // cover-crop into the cell
    const cellAspect = this.cw / this.ch;
    let sw = iw;
    let sh = ih;
    if (iw / ih > cellAspect) sw = ih * cellAspect; else sh = iw / cellAspect;
    this.ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, cx * this.cw, cy * this.ch, this.cw, this.ch);
    this.dirty = true;
  }

  // Fetch posters a few at a time: the gallery's own first, then the rest.
  stream() {
    for (let i = 0; i < this.count && this.inflight < MAX_INFLIGHT; i++) {
      if (this.state[i] !== 'idle') continue;
      const card = this.deck.cards[i];
      if (card && card.posterImage) {
        this.paintPoster(i, card.posterImage);
        this.state[i] = 'done';
        continue;
      }
      const p = this.posters[this.films[i].id];
      if (!p) { this.state[i] = 'failed'; continue; }
      this.state[i] = 'loading';
      this.inflight++;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => { this.inflight--; this.state[i] = 'done'; this.paintPoster(i, img); };
      img.onerror = () => { this.inflight--; this.state[i] = 'failed'; };
      img.src = p.src;
    }
  }

  pick(raycaster) {
    if (!this.group.visible || !this.mesh || this.reveal < 0.8) return -1;
    const hit = raycaster.intersectObject(this.mesh, false)[0];
    return hit && hit.instanceId != null ? hit.instanceId : -1;
  }

  setHover(i) {
    if (i === this.hover) return;
    this.hover = i;
    if (i >= 0) this.uniforms.uHover.value = i;
  }

  // The box around the finale text, in CSS pixels (or null): the posters
  // behind it are dimmed.
  setTextRect(rect) {
    if (!this.uniforms) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 16;
    const q = this.uniforms.uQuiet.value;
    if (!rect) q.set(9, 9, 9, 9);
    else q.set(((rect.left - pad) / w) * 2 - 1, 1 - ((rect.bottom + pad) / h) * 2, ((rect.right + pad) / w) * 2 - 1, 1 - ((rect.top - pad) / h) * 2);
    this.uniforms.uQuietSoft.value.set(96 / w, 96 / h); // 48 px
  }

  // Distance from a point (world) to the wall's centre poster, for focus pulls.
  distanceFrom(p) {
    if (!this.mesh) return 20;
    this.mesh.getMatrixAt(Math.max(this.hover, 0), this.tmpM);
    return this.tmpV.setFromMatrixPosition(this.tmpM).applyMatrix4(this.group.matrixWorld).distanceTo(p);
  }

  // near: the finale is coming (start fetching); amount: 0..1 shown
  update({ time, dt, near, amount, camera }) {
    if (near) {
      this.prepare();
      this.stream();
    }
    if (!this.prepared) return;
    this.reveal = damp(this.reveal, amount > 0.5 ? 1 : 0, amount > 0.5 ? 0.9 : 3, dt);
    this.group.visible = this.reveal > 0.01;
    const u = this.uniforms;
    u.uTime.value = time;
    u.uReveal.value = this.reveal;
    u.uHoverAmt.value = damp(u.uHoverAmt.value, this.hover >= 0 ? 1 : 0, 8, dt);
    if (this.group.visible) {
      camera.updateMatrixWorld();
      u.uScreenVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    }
    if (this.dirty && time - this.uploadedAt > 0.6) {
      this.texture.needsUpdate = true;
      this.dirty = false;
      this.uploadedAt = time;
    }
  }
}
