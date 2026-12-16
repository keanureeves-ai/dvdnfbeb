import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource/homemade-apple';
import './style.css';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FILMS, ERAS } from './data/films.js';
import posters from './data/posters.json';
import { Deck, cardZ } from './gl/cards.js';
import { Emblem, IntroSwarm } from './gl/emblem.js';
import { Nebula, Starfield } from './gl/sky.js';
import { Stage } from './gl/stage.js';
import { Post } from './gl/post.js';
import { clamp, lerp, easeInOut, easeOut, damp } from './gl/glsl.js';
import { Scroll } from './ui/scroll.js';
import { Sound } from './ui/audio.js';
import { Cursor } from './ui/cursor.js';

const N = FILMS.length;
const MAX = N + 1; // 0 hero, 1..N films, N+1 stage
const $ = (s) => document.querySelector(s);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => window.innerWidth <= 760;

// ---------- WebGL setup ----------
let canvas = $('#gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  document.body.innerHTML = '<p class="noscript">This gallery needs WebGL. Try a recent version of Chrome, Safari, Firefox or Edge.</p>';
  throw err;
}
const mobile = isMobile();
const PR = Math.min(window.devicePixelRatio, mobile ? 1.5 : 1.75);
renderer.setPixelRatio(PR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 400);
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.AmbientLight('#6670b0', 0.7));
const keyLight = new THREE.PointLight('#ffffff', 26, 16, 2);
scene.add(keyLight);

const manager = new THREE.LoadingManager();
const nebula = new Nebula();
const stars = new Starfield({ zFrom: 30, zTo: cardZ(N - 1) - 70, count: mobile ? 2400 : 4400, pixelRatio: PR });
const emblem = new Emblem({ envMap, pixelRatio: PR });
const swarm = new IntroSwarm({ count: mobile ? 2800 : 4400, pixelRatio: PR });
const deck = new Deck({ films: FILMS, posters, manager, envMap, pixelRatio: PR, mobile });
const STAGE_Z = cardZ(N - 1) - 18;
const stage = new Stage({ z: STAGE_Z, envMap, pixelRatio: PR, mobile });
scene.add(nebula.mesh, stars.points, emblem.group, swarm.points, deck.group, stage.group);
const post = new Post(renderer, scene, camera, { mobile });
post.setSize(window.innerWidth, window.innerHeight);

const scroll = new Scroll(MAX);
const sound = new Sound();
const cursor = new Cursor();
stage.fireworks.onBurst = () => sound.pop();

// ---------- Layout ----------
let layout;
function computeLayout() {
  const m = isMobile();
  const aspect = window.innerWidth / window.innerHeight;
  const dist = m ? 8.4 : 5.6;
  const halfH = dist * Math.tan(THREE.MathUtils.degToRad(20));
  const halfW = halfH * aspect;
  const heroZ = m ? 15 : 11;
  const heroHalfW = heroZ * Math.tan(THREE.MathUtils.degToRad(20)) * aspect;
  layout = {
    mobile: m,
    dist,
    focusX: m ? 0 : clamp(halfW * 0.16, 0.4, 1.3),
    focusY: m ? halfH * 0.33 : 0,
    sideX: m ? 2.4 : Math.max(2.8, halfW * 0.92),
    detailDist: m ? 7.6 : 4.4,
    detailY: m ? 0.8 : 0,
    detailScale: 1,
    heroZ,
    heroX: m ? 0 : -heroHalfW * 0.36,
    heroY: m ? -1.9 : 0,
    stageX: m ? 0 : 2.3,
    finaleY: m ? 1.9 : 0.9,
    finaleTilt: m ? 0.15 : 0.55,
  };
  stage.group.position.x = layout.stageX;
  emblem.group.scale.setScalar(m ? 0.72 : 1);
  swarm.points.scale.setScalar(m ? 0.72 : 1);
}
computeLayout();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  computeLayout();
});

// ---------- DOM ----------
const ui = {
  hero: $('#hero'),
  collection: $('#collection'),
  detail: $('#detail'),
  finale: $('#finale'),
  title: $('#film-title'),
  num: $('#film-num'),
  meta: $('#film-meta'),
  logline: $('#film-logline'),
  wiki: $('#wiki'),
  timeline: $('#timeline'),
  eras: $('#era-list'),
  place: $('#detail-place'),
  detailFilm: $('#detail-film'),
  flip: $('#flip'),
  live: $('#live'),
  sound: $('#sound'),
  pill: $('.pill'),
  pct: $('#loader-pct'),
};
const pillButtons = [...ui.pill.querySelectorAll('[data-go]')];
const filmColors = FILMS.map((f) => new THREE.Color(f.palette[0]));
$('#film-total').textContent = N;
if (window.matchMedia('(pointer: coarse)').matches) $('#detail .hint').textContent = 'Drag to turn the card.';

const starSvg = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0 Q6.8 5.2 12 6 Q6.8 6.8 6 12 Q5.2 6.8 0 6 Q5.2 5.2 6 0Z"/></svg>';
ERAS.forEach((era) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.dataset.era = era.id;
  b.innerHTML = `${starSvg}<span>${era.name}</span><small>${era.range}</small>`;
  b.addEventListener('click', () => {
    const first = FILMS.findIndex((f) => f.era === era.id);
    scroll.goTo(first + 1);
  });
  li.appendChild(b);
  ui.eras.appendChild(li);
});
FILMS.forEach((f, i) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.setAttribute('aria-label', `${f.title}, ${f.year}`);
  b.innerHTML = `<span class="yr">${f.year}</span><span class="tick"></span>`;
  b.addEventListener('click', () => scroll.goTo(i + 1));
  li.appendChild(b);
  ui.timeline.appendChild(li);
});
const tlButtons = [...ui.timeline.querySelectorAll('button')];
const eraButtons = [...ui.eras.querySelectorAll('button')];

const GLYPHS = '✦✧⋆+*·°abcdefghijklmnopqrstuvwxyz';
function scramble(el, text, dur = 650) {
  cancelAnimationFrame(el._raf);
  if (reduced) { el.textContent = text; return; }
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const at = (i / text.length) * 0.65;
      if (text[i] === ' ' || t >= at + 0.35) out += text[i];
      else if (t >= at) out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (t < 1) el._raf = requestAnimationFrame(tick);
  };
  el._raf = requestAnimationFrame(tick);
}

let active = -1;
function setActive(i) {
  if (i === active) return;
  const prev = active;
  active = i;
  const f = FILMS[i];
  ui.num.textContent = i + 1;
  ui.title.setAttribute('aria-label', f.title);
  scramble(ui.title, f.title);
  ui.title.classList.remove('is-glitch');
  void ui.title.offsetWidth;
  ui.title.classList.add('is-glitch');
  ui.meta.textContent = `${f.year}, directed by ${f.directors}`;
  ui.logline.textContent = f.logline;
  const p = posters[f.id];
  ui.wiki.href = p ? p.page : `https://en.wikipedia.org/wiki/${encodeURIComponent(f.wiki.replace(/ /g, '_'))}`;
  tlButtons.forEach((b, k) => {
    b.classList.toggle('is-current', k === i);
    if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  eraButtons.forEach((b) => b.classList.toggle('is-current', b.dataset.era === f.era));
  document.documentElement.style.setProperty('--accent', f.palette[0]);
  nebula.tint(f.palette[0], f.palette[2] || f.palette[1]);
  ui.live.textContent = `${f.title}, ${f.year}`;
  if (prev !== -1) {
    deck.glitch(i);
    sound.chime(i);
  }
}

function setPanel(el, on) {
  el.classList.toggle('is-on', on);
  el.toggleAttribute('inert', !on);
}

// ---------- Detail (postcard) ----------
function openDetail(i) {
  if (deck.detail.open) return;
  const f = FILMS[i];
  ui.place.textContent = f.place.charAt(0).toUpperCase() + f.place.slice(1);
  ui.detailFilm.textContent = `${f.title}, ${f.year}`;
  ui.flip.textContent = 'Show the poster';
  deck.openDetail(i);
  scroll.enabled = false;
  sound.whoosh();
  setTimeout(() => ui.flip.focus({ preventScroll: true }), 50);
}
function closeDetail() {
  if (!deck.detail.open) return;
  deck.closeDetail();
  scroll.enabled = true;
  sound.whoosh();
  $('#turn').focus({ preventScroll: true });
}
function flipDetail() {
  deck.flip();
  ui.flip.textContent = deck.showingBack() ? 'Show the poster' : 'Show the postcard';
  sound.chime(active + 3);
}
$('#turn').addEventListener('click', () => openDetail(active));
ui.flip.addEventListener('click', flipDetail);
$('#close').addEventListener('click', closeDetail);
$('#restart').addEventListener('click', () => scroll.goTo(0));
$('#brand').addEventListener('click', (e) => { e.preventDefault(); if (deck.detail.open) closeDetail(); scroll.goTo(0); });
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
  if (deck.detail.open) closeDetail();
  scroll.goTo(b.dataset.go === 'about' ? MAX : 1);
}));

// ---------- Sound toggle ----------
function setSound(on) {
  sound.setOn(on);
  ui.sound.setAttribute('aria-pressed', String(on));
  ui.sound.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
}
ui.sound.addEventListener('click', () => setSound(!sound.on));

// ---------- Loading & entering ----------
let loadedFrac = 0;
let shownPct = 0;
let ready = false;
let entered = false;
manager.onProgress = (_url, loaded, total) => { loadedFrac = loaded / total; };
const texturesDone = new Promise((res) => { manager.onLoad = res; });
const fontsDone = Promise.all([
  document.fonts.load('48px "IM Fell English"'),
  document.fonts.load('italic 48px "IM Fell English"'),
  document.fonts.load('40px "Homemade Apple"'),
  document.fonts.load('600 20px "Instrument Sans Variable"'),
]).catch(() => {});
const timeout = new Promise((res) => setTimeout(res, 12000));

fontsDone.then(() => deck.drawBacks());
Promise.race([Promise.all([texturesDone, fontsDone]), timeout]).then(() => {
  ready = true;
  loadedFrac = 1;
});

function enter(withSound) {
  if (entered) return;
  entered = true;
  setSound(withSound);
  document.body.classList.add('is-entered');
  swarm.bursting = true;
  emblem.appearTarget = 1;
  flashEnter = reduced ? 0.2 : 0.8;
  sound.whoosh();
  setTimeout(() => { scroll.enabled = true; }, 600);
}
$('#enter').addEventListener('click', () => enter(true));
$('#enter-quiet').addEventListener('click', () => enter(false));

// ---------- Pointer ----------
const mouse = new THREE.Vector2();
const mouseSmooth = new THREE.Vector2();
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hoverCard = null;
let drag = null;

window.addEventListener('pointermove', (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ndc.copy(mouse);
  if (drag) {
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    deck.drag(dx, dy);
  }
});

function pick() {
  raycaster.setFromCamera(ndc, camera);
  const targets = deck.hits.filter((m) => m.userData.card.holder.visible && (m.userData.card.reveal > 0.6 || deck.detail.index === m.userData.card.i));
  const hit = raycaster.intersectObjects(targets, false)[0];
  return hit || null;
}

// Taps act on pointer-up, so a swipe that starts on a card scrolls instead of opening it.
let press = null;
const setNdc = (e) => ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);

canvas.addEventListener('pointerdown', (e) => {
  if (!entered) return;
  press = { x: e.clientX, y: e.clientY };
  setNdc(e);
  if (deck.detail.open) {
    const hit = pick();
    if (hit && hit.object.userData.card.i === deck.detail.index) {
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    }
  }
});

function tap() {
  if (deck.detail.open) { closeDetail(); return; } // tapped beside the card
  const s = scroll.current;
  if (s > N + 0.5) {
    // Launch a firework toward the tapped point on a plane in the stage.
    raycaster.setFromCamera(ndc, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(STAGE_Z - 1.5));
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) stage.launch(clamp(pt.x - stage.group.position.x, -7, 7), clamp(pt.y, 0.2, 3.8));
    return;
  }
  const hit = pick();
  if (!hit) return;
  const card = hit.object.userData.card;
  if (card.i === active && s > 0.5) openDetail(card.i);
  else scroll.goTo(card.i + 1);
}

window.addEventListener('pointerup', (e) => {
  if (drag) {
    if (drag.moved < 6) flipDetail();
    else {
      deck.release();
      ui.flip.textContent = deck.showingBack() ? 'Show the poster' : 'Show the postcard';
    }
    drag = null;
    press = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    return;
  }
  if (!press) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  press = null;
  if (moved > 8 || e.target !== canvas) return;
  setNdc(e);
  tap();
});
window.addEventListener('pointercancel', () => { press = null; if (drag) { deck.release(); drag = null; } });

// ---------- Keyboard ----------
window.addEventListener('keydown', (e) => {
  if (!entered) return;
  if (deck.detail.open) {
    if (e.key === 'Escape') closeDetail();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') flipDetail();
    return;
  }
  const onControl = e.target.closest && e.target.closest('button, a');
  if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !onControl)) { e.preventDefault(); scroll.step(1); }
  else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); scroll.step(-1); }
  else if (e.key === 'Home') scroll.goTo(0);
  else if (e.key === 'End') scroll.goTo(MAX);
});

// ---------- Loop ----------
const clock = new THREE.Clock();
let flashEnter = 0;
let heroShift = 0;
const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
let finaleCue = false;
let autoFireworkAt = 0;

function cameraFor(S) {
  const L = layout;
  const collZ = cardZ(0) + L.dist;
  if (S <= 1) {
    const zt = easeInOut(clamp(S, 0, 1));
    const xt = easeOut(clamp(S * 1.7, 0, 1));
    const hx = lerp(0, L.heroX, heroShift);
    const hy = lerp(L.mobile ? -0.4 : -0.9, L.heroY, heroShift);
    camPos.set(lerp(hx, 0, xt), lerp(hy, 0, xt), lerp(L.heroZ, collZ, zt));
  } else if (S <= N) {
    camPos.set(0, 0, cardZ(S - 1) + L.dist);
  } else {
    const t = easeInOut(clamp(S - N, 0, 1));
    camPos.set(0, lerp(0, L.finaleY, t), lerp(cardZ(N - 1) + L.dist, STAGE_Z + (L.mobile ? 13 : 10), t));
  }
  lookAt.set(camPos.x, camPos.y - (S > N ? (S - N) * L.finaleTilt : 0), camPos.z - 10);
}

function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  const time = clock.elapsedTime;
  const S = scroll.update(dt);
  const v = scroll.velocity;
  const L = layout;
  const detailT = deck.detail.t;

  mouseSmooth.x = damp(mouseSmooth.x, mouse.x, 3, dt);
  mouseSmooth.y = damp(mouseSmooth.y, mouse.y, 3, dt);

  heroShift = damp(heroShift, entered ? 1 : 0, 1.4, dt);
  cameraFor(S);
  const par = reduced ? 0 : 1 - detailT;
  camera.position.set(camPos.x + mouseSmooth.x * 0.3 * par, camPos.y + mouseSmooth.y * 0.18 * par, camPos.z);
  camera.lookAt(lookAt.x + mouseSmooth.x * 0.12 * par, lookAt.y + mouseSmooth.y * 0.08 * par, lookAt.z);

  // Loading progress drives the swarm
  shownPct = damp(shownPct, ready ? 1 : loadedFrac * 0.92, 3, dt);
  ui.pct.textContent = Math.round(shownPct * 100);
  swarm.formTarget = shownPct;
  if (ready && shownPct > 0.97 && !document.body.classList.contains('is-loaded')) {
    document.body.classList.add('is-loaded');
    $('#enter').disabled = false;
    $('#enter-quiet').disabled = false;
    $('#enter').focus({ preventScroll: true });
  }

  // Scene pieces
  emblem.group.visible = S < 1.15;
  if (emblem.group.visible) emblem.update(time, dt, mouseSmooth);
  swarm.update(time, dt);
  stars.update(time, v);
  deck.group.visible = S > 0.15 && S < N + 0.95;
  if (deck.group.visible) {
    deck.update({ p: S - 1, time, dt, camera, mouse: mouseSmooth, velocity: v, layout: L });
  }
  const stageAmt = clamp((S - (N - 0.6)) / 1.2, 0, 1);
  stage.update(time, dt, mouseSmooth, stageAmt);
  nebula.update(time, camera, dt, detailT);

  // Key light rides along with the focused card
  const fi = clamp(Math.round(S - 1), 0, N - 1);
  keyLight.position.set(L.focusX + 2, 1.6, cardZ(clamp(S - 1, 0, N - 1)) + 2.4);
  keyLight.color.lerp(filmColors[fi], 0.05);

  // Panels
  const inCollection = S > 0.55 && S < N + 0.45;
  if (entered && inCollection) setActive(fi);
  setPanel(ui.hero, entered && S < 0.4);
  setPanel(ui.collection, entered && inCollection && detailT < 0.5 && !deck.detail.open);
  setPanel(ui.detail, deck.detail.open);
  setPanel(ui.finale, entered && S > N + 0.6 && !deck.detail.open);
  ui.pill.style.setProperty('--pill', S > N + 0.5 ? 1 : 0);
  pillButtons.forEach((b) => b.classList.toggle('is-current', b.dataset.go === 'about' ? S > N + 0.5 : inCollection));

  if (!inCollection && S < 0.5 && active !== -1) {
    nebula.tint('#5b4bff', '#ff7eb6');
  }
  if (S > N + 0.5) {
    nebula.tint('#b266ff', '#ff7eb6');
    if (!finaleCue) { finaleCue = true; sound.whoosh(); }
    if (time > autoFireworkAt && S > N + 0.9) {
      autoFireworkAt = time + 2.2 + Math.random() * 2.5;
      stage.launch((Math.random() - 0.5) * 8 + (layout.mobile ? 0 : 1), 1.4 + Math.random() * 2.2);
    }
  } else finaleCue = false;

  // Hover
  if (entered && !drag && cursor.enabled) {
    const hit = S < N + 0.5 ? pick() : null;
    const card = hit ? hit.object.userData.card : null;
    if (hoverCard && hoverCard !== card) hoverCard.hoverTarget = 0;
    hoverCard = card;
    if (card) {
      card.hoverTarget = 1;
      card.mouse.copy(hit.uv);
      cursor.setLabel(deck.detail.open ? 'Turn' : card.i === active ? 'Open' : 'Visit');
    } else cursor.setLabel(S > N + 0.5 && !deck.detail.open ? 'Wish' : '');
  }
  cursor.update();

  // Flashes: entering, and flying through the ring
  flashEnter *= Math.exp(-dt * 2.2);
  const ring = S > 0.1 && S < 0.98 ? Math.exp(-Math.pow(camera.position.z / 0.9, 2)) * 0.5 : 0;
  const flash = reduced ? Math.min(flashEnter, 0.2) : Math.max(flashEnter, ring);
  post.render(time, reduced ? 0 : v, flash);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
