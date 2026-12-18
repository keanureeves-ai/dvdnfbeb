import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource/homemade-apple';
import './style.css';

import * as THREE from 'three';
import { FILMS, ERAS } from './data/films.js';
import posters from './data/posters.json';
import { PITCH } from './config.js';
import { Deck, cardZ } from './gl/cards.js';
import { Emblem, IntroSwarm } from './gl/emblem.js';
import { Nebula, Starfield, NearDust } from './gl/sky.js';
import { Stage } from './gl/stage.js';
import { Post } from './gl/post.js';
import { FilmEnvironment } from './gl/env.js';
import { Scenery, landscapeFor } from './gl/scenery.js';
import { HeroOrbit } from './gl/orbit.js';
import { PosterWall } from './gl/wall.js';
import { clamp, lerp, easeInOut, easeOut, damp } from './gl/glsl.js';
import { composePostcard } from './textures/postcard.js';
import { Scroll } from './ui/scroll.js';
import { Sound } from './ui/audio.js';
import { Cursor } from './ui/cursor.js';
import { store } from './ui/store.js';
import { toast } from './ui/toast.js';
import { renderStory, renderPrograms } from './ui/pages.js';
import { initTilt } from './ui/tilt.js';
import { STORY } from './data/story.js';

const N = FILMS.length;
const MAX = N + 1; // 0 hero, 1..N films, N+1 stage
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;
const isMobile = () => window.innerWidth <= 760;
const STUDIO_SHORT = { disney: 'Disney Animation', pixar: 'Pixar' };
const ERA_NAME = Object.fromEntries(ERAS.map((e) => [e.id, e.name]));
const BASE_TITLE = document.title;

// ---------- Hash routes: #/film/<id>, #/index, #/passport, #/proposal, #/story, #/programs, #/menu, #/tour, #/wishes ----------
function parseHash(h) {
  const m = /^#\/(film|index|passport|proposal|story|programs|menu|tour|wishes)(?:\/([\w-]+))?\/?$/.exec(h || '');
  if (!m) return { kind: null };
  if (m[1] === 'film') {
    const film = FILMS.findIndex((f) => f.id === m[2]);
    return film >= 0 ? { kind: 'film', film } : { kind: null };
  }
  return { kind: m[1] };
}
const startRoute = parseHash(location.hash);

// ---------- WebGL setup ----------
const canvas = $('#gl');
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
// Reflections take the colours of the film in focus (re-baked when the view settles).
const env = new FilmEnvironment(renderer);
const envMap = env.texture;
const BRAND_PALETTE = ['#5b4bff', '#ff7eb6', '#ffd27a'];
const FINALE_PALETTE = ['#b266ff', '#ff7eb6', '#ffd27a'];
scene.add(new THREE.AmbientLight('#6670b0', 0.7));
const keyLight = new THREE.PointLight('#ffffff', 26, 16, 2);
scene.add(keyLight);

const manager = new THREE.LoadingManager();
const nebula = new Nebula();
const stars = new Starfield({ zFrom: 30, zTo: cardZ(N - 1) - 70, count: mobile ? 5000 : 9500, pixelRatio: PR });
const gl = renderer.getContext();
const nearDust = new NearDust({ count: mobile ? 36 : 60, pixelRatio: PR, maxSize: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64 });
const emblem = new Emblem({ envMap, pixelRatio: PR });
const swarm = new IntroSwarm({ count: mobile ? 2800 : 4400, pixelRatio: PR });
const deck = new Deck({ films: FILMS, posters, manager, envMap, pixelRatio: PR, mobile, light: keyLight });
const STAGE_Z = cardZ(N - 1) - 18;
const stage = new Stage({ z: STAGE_Z, envMap, pixelRatio: PR, mobile });
const scenery = new Scenery({ mobile });
// Every poster on a curved wall behind the finale stage
const wall = new PosterWall({ films: FILMS, posters, deck, mobile });
stage.group.add(wall.group);
// Film cards riding the hero star's orbit
const ORBIT_FILMS = ['snow-white', 'cinderella', 'jungle-book', 'little-mermaid', 'lion-king', 'toy-story', 'frozen', 'coco'];
const orbit = new HeroOrbit({ deck, indices: ORBIT_FILMS.map((id) => FILMS.findIndex((f) => f.id === id)).filter((i) => i >= 0) });
scene.add(nebula.mesh, scenery.group, stars.mesh, nearDust.points, emblem.group, orbit.group, swarm.points, deck.group, stage.group);
env.track(scene);
// Depth of field is on for desktops; ?quality=low turns it off, ?quality=high
// forces it on (phones included). It also turns itself off on slow machines.
const QUALITY = new URLSearchParams(location.search).get('quality');
const post = new Post(renderer, scene, camera, { mobile, dof: QUALITY === 'high' || (QUALITY !== 'low' && !mobile) });
post.setSize(window.innerWidth, window.innerHeight);
stars.setSize(renderer);

// The intro waits for the first posters (and a linked film's) only; the rest stream in.
const startFilm = startRoute.kind === 'film' ? startRoute.film : 0;
scenery.warm(landscapeFor(FILMS[startFilm])); // painted while the loader shows
for (const i of new Set([0, 1, 2, startFilm - 1, startFilm, startFilm + 1])) {
  if (i >= 0 && i < N) deck.loadPoster(i, true);
}
FILMS.forEach((f) => {
  const c = store.card(f.id);
  if (c) deck.custom[f.id] = c;
});

const scroll = new Scroll(MAX);
const sound = new Sound();
const cursor = new Cursor();
initTilt();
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
    detailDist: m ? 8.6 : 5.0,
    detailY: m ? 1.3 : -0.06,
    detailScale: 1,
    heroZ,
    heroX: m ? 0 : -heroHalfW * 0.36,
    heroY: m ? -1.9 : 0,
    stageX: m ? 0 : 2.3,
    finaleY: m ? 1.9 : 0.9,
    finaleTilt: m ? 0.15 : 0.55,
  };
  layout.detailY0 = layout.detailY;
  layout.detailDist0 = layout.detailDist;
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
  stars.setSize(renderer);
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
  era: $('#film-era'),
  stamp: $('#film-stamp'),
  meta: $('#film-meta'),
  logline: $('#film-logline'),
  wiki: $('#wiki'),
  fav: $('#fav'),
  timeline: $('#timeline'),
  eras: $('#era-list'),
  read: $('#detail-read'),
  place: $('#detail-place'),
  detailFilm: $('#detail-film'),
  flip: $('#flip'),
  write: $('#write'),
  writer: $('#writer'),
  writerFilm: $('#writer-film'),
  wTo: $('#w-to'),
  wNote: $('#w-note'),
  wFrom: $('#w-from'),
  wCount: $('#w-count'),
  live: $('#live'),
  sound: $('#sound'),
  pill: $('.pill'),
  pct: $('#loader-pct'),
  passportBtn: $('#open-passport'),
  passportCount: $('#passport-count'),
  tourbar: $('#tourbar'),
};
const pillButtons = [...ui.pill.querySelectorAll('[data-go]')];
const filmColors = FILMS.map((f) => new THREE.Color(f.palette[0]));
const filmStyle = (f) => `--c0:${f.palette[0]};--c1:${f.palette[1]};--c2:${f.palette[2] || f.palette[0]}`;
if (window.matchMedia('(pointer: coarse)').matches) $('#detail .hint').textContent = 'Drag to turn the card.';

// Numbers on the page come from the data, so they stay right as films are added.
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function words(n) {
  const w = n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  return w.charAt(0).toUpperCase() + w.slice(1);
}
const filmName = (f) => f.short || f.title;
const STATS = {
  films: N,
  eras: ERAS.length,
  years: FILMS[N - 1].year - FILMS[0].year,
  words: words(N),
  first: `${filmName(FILMS[0])} (${FILMS[0].year})`,
  last: `${filmName(FILMS[N - 1])} (${FILMS[N - 1].year})`,
};
$$('[data-stat]').forEach((el) => {
  if (STATS[el.dataset.stat] != null) el.textContent = STATS[el.dataset.stat];
});
$('#film-total').textContent = N;

// Era list, with a random pick at the end
ERAS.forEach((era) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.dataset.era = era.id;
  b.innerHTML = `<svg aria-hidden="true"><use href="#i-star"/></svg><span>${era.name}</span><small>${era.range}</small>`;
  b.addEventListener('click', () => scroll.goTo(FILMS.findIndex((f) => f.era === era.id) + 1));
  li.appendChild(b);
  ui.eras.appendChild(li);
});
{
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.className = 'era-extra era-all';
  b.innerHTML = `<svg aria-hidden="true"><use href="#i-grid"/></svg><span>All ${N} films</span>`;
  b.addEventListener('click', () => openSheet('index', b));
  li.appendChild(b);
  ui.eras.appendChild(li);
}
{
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.className = 'era-extra era-surprise';
  b.innerHTML = '<svg aria-hidden="true"><use href="#i-dice"/></svg><span>Surprise me</span>';
  b.addEventListener('click', () => surprise());
  li.appendChild(b);
  ui.eras.appendChild(li);
}

// Timeline: one tick per film, longer at each new decade
ui.timeline.style.setProperty('--n', N);
FILMS.forEach((f, i) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.setAttribute('aria-label', `${f.title}, ${f.year}`);
  b.tabIndex = -1;
  if (i === 0 || Math.floor(f.year / 10) !== Math.floor(FILMS[i - 1].year / 10)) b.classList.add('decade');
  b.innerHTML = `<span class="yr">${f.year}</span><span class="tick"></span>`;
  b.addEventListener('click', () => scroll.goTo(i + 1));
  li.appendChild(b);
  ui.timeline.appendChild(li);
});
const tlButtons = [...ui.timeline.querySelectorAll('button')];
const eraButtons = [...ui.eras.querySelectorAll('button[data-era]')];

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
let lastChime = 0;
function setActive(i) {
  if (i === active) return;
  const prev = active;
  active = i;
  const f = FILMS[i];
  ui.num.textContent = i + 1;
  ui.era.textContent = ERA_NAME[f.era];
  ui.title.setAttribute('aria-label', f.title);
  scramble(ui.title, f.title);
  ui.title.classList.remove('is-glitch');
  void ui.title.offsetWidth;
  ui.title.classList.add('is-glitch');
  ui.meta.textContent = `${f.year} · ${STUDIO_SHORT[f.studio]} · Directed by ${f.directors}`;
  ui.logline.textContent = f.logline;
  const p = posters[f.id];
  ui.wiki.href = p ? p.page : `https://en.wikipedia.org/wiki/${encodeURIComponent(f.wiki.replace(/ /g, '_'))}`;
  tlButtons.forEach((b, k) => {
    const on = k === i;
    b.classList.toggle('is-current', on);
    b.tabIndex = on ? 0 : -1;
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  eraButtons.forEach((b) => b.classList.toggle('is-current', b.dataset.era === f.era));
  updateFav();
  ui.stamp.hidden = !store.hasStamp(f.id);
  document.documentElement.style.setProperty('--accent', f.palette[0]);
  nebula.tint(f.palette[0], f.palette[2] || f.palette[1]);
  ui.live.textContent = `${f.title}, ${f.year}`;
  document.title = `${f.title} · Once Upon a Frame`;
  if (prev !== -1) {
    deck.glitch(i);
    // Long flights pass many films; chime only for the ones you stop near.
    const now = performance.now();
    if (Math.abs(scroll.velocity) < 3 || now - lastChime > 260) {
      lastChime = now;
      sound.chime(i);
    }
  }
}

function setPanel(el, on) {
  el.classList.toggle('is-on', on);
  el.toggleAttribute('inert', !on || !!sheet);
}

// ---------- Favourites & sharing ----------
function updateFav() {
  if (active < 0) return;
  const on = store.isFav(FILMS[active].id);
  ui.fav.setAttribute('aria-pressed', String(on));
  ui.fav.setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites');
}
ui.fav.addEventListener('click', () => {
  if (active < 0) return;
  const on = store.toggleFav(FILMS[active].id);
  updateFav();
  if (on) sound.chime(active + 2);
  toast(on ? `${FILMS[active].title} added to your favourites` : 'Removed from your favourites');
});

const filmUrl = (f) => `${location.origin}${location.pathname}#/film/${f.id}`;
async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied');
  } catch {
    toast(url, 6000);
  }
}
async function shareFilm(i) {
  const f = FILMS[i];
  const url = filmUrl(f);
  if (navigator.share) {
    try {
      await navigator.share({ title: `${f.title} · Once Upon a Frame`, text: `Turn the ${f.title} (${f.year}) poster into a postcard.`, url });
    } catch (err) {
      if (err.name !== 'AbortError') copyLink(url);
    }
  } else copyLink(url);
}
$('#share').addEventListener('click', () => active >= 0 && shareFilm(active));

function surprise() {
  let i;
  do i = Math.floor(Math.random() * N); while (N > 1 && i === active);
  scroll.goTo(i + 1);
}

// ---------- Detail (postcard) ----------
function openDetail(i) {
  if (deck.detail.open || i < 0) return;
  const f = FILMS[i];
  ui.place.textContent = f.place.charAt(0).toUpperCase() + f.place.slice(1);
  ui.detailFilm.textContent = `${f.title}, ${f.year}`;
  ui.flip.textContent = 'Show the poster';
  setWriting(false);
  deck.ensureBack(i);
  deck.openDetail(i);
  scroll.enabled = false;
  sound.whoosh();
  setTimeout(() => ui.flip.focus({ preventScroll: true }), 50);
}
function closeDetail() {
  if (!deck.detail.open) return;
  setWriting(false);
  deck.closeDetail();
  scroll.enabled = entered && !sheet;
  sound.whoosh();
  setTimeout(() => { if (!deck.detail.open && !sheet && !tour.on) $('#turn').focus({ preventScroll: true }); }, 450);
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

// ---------- Write your own postcard ----------
let writing = false;
let writeTimer = 0;
function readWriter() {
  const c = { to: ui.wTo.value.trim(), note: ui.wNote.value.trim(), from: ui.wFrom.value.trim() };
  return c.to || c.note || c.from ? c : null;
}
function setWriting(on) {
  writing = on;
  ui.writer.hidden = !on;
  ui.read.hidden = on;
  ui.detail.classList.toggle('is-writing', on);
  if (!on) return;
  const i = deck.detail.index;
  const f = FILMS[i];
  const c = store.card(f.id) || {};
  ui.wTo.value = c.to || '';
  ui.wNote.value = c.note || '';
  ui.wFrom.value = c.from || '';
  ui.wNote.placeholder = f.note;
  ui.wCount.textContent = `${ui.wNote.value.length} / ${ui.wNote.maxLength}`;
  ui.writerFilm.textContent = `${f.title}, ${f.year}`;
  if (!deck.showingBack()) flipDetail();
  if (finePointer) setTimeout(() => ui.wTo.focus({ preventScroll: true }), 60);
}
function saveWriter() {
  const i = deck.detail.index;
  if (i < 0) return;
  const c = readWriter();
  store.setCard(FILMS[i].id, c);
  deck.setCustom(i, c);
}
ui.writer.addEventListener('input', () => {
  ui.wCount.textContent = `${ui.wNote.value.length} / ${ui.wNote.maxLength}`;
  clearTimeout(writeTimer);
  writeTimer = setTimeout(saveWriter, 160);
  if (!deck.showingBack()) flipDetail();
});
ui.writer.addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(writeTimer);
  saveWriter();
  setWriting(false);
  ui.write.focus({ preventScroll: true });
});
$('#w-reset').addEventListener('click', () => {
  ui.wTo.value = ui.wNote.value = ui.wFrom.value = '';
  ui.wCount.textContent = `0 / ${ui.wNote.maxLength}`;
  saveWriter();
});
ui.write.addEventListener('click', () => setWriting(true));

async function postcardFile(i) {
  await fontsDone;
  deck.fontsReady = true;
  clearTimeout(writeTimer);
  if (writing) saveWriter();
  const f = FILMS[i];
  const out = composePostcard(f, deck.posterFor(i), deck.backFor(i));
  const blob = await new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
  return new File([blob], `once-upon-a-frame-${f.id}.png`, { type: 'image/png' });
}
function saveFile(file) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function downloadPostcard(i) {
  try {
    saveFile(await postcardFile(i));
    toast('Postcard saved');
  } catch (err) {
    console.error(err);
    toast('Sorry, this browser could not save the postcard.');
  }
}
async function sharePostcard(i) {
  try {
    const file = await postcardFile(i);
    const f = FILMS[i];
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `A postcard from ${f.place}`, text: `${f.title} (${f.year}) · Once Upon a Frame` });
      } catch (err) {
        if (err.name !== 'AbortError') { saveFile(file); toast('Postcard saved'); }
      }
    } else {
      saveFile(file);
      toast('This browser cannot share images, so the postcard was saved instead.', 4200);
    }
  } catch (err) {
    console.error(err);
    toast('Sorry, this browser could not make the postcard.');
  }
}
$('#save').addEventListener('click', () => downloadPostcard(deck.detail.index));
$('#w-download').addEventListener('click', () => downloadPostcard(deck.detail.index));
$('#w-share').addEventListener('click', () => sharePostcard(deck.detail.index));

// ---------- Sheets: index, passport, proposal, story, programs, menu ----------
const sheets = {
  index: $('#index'),
  passport: $('#passport'),
  proposal: $('#proposal'),
  story: $('#story'),
  programs: $('#programs'),
  menu: $('#menu'),
};
const rendered = new Set();
function renderOnce(name) {
  if (rendered.has(name)) return;
  rendered.add(name);
  if (name === 'story') {
    $('#story-lede').textContent = STORY.lede;
    renderStory($('#story-body'), FILMS);
  }
  if (name === 'programs') renderPrograms($('#programs-body'));
}
const backdrop = [canvas, $('#loader'), $('.topbar'), ui.tourbar];
let sheet = null;
let sheetName = '';
let sheetOpener = null;

function openSheet(name, opener) {
  const el = sheets[name];
  if (!el || !entered) return;
  if (sheet === el) return;
  // Moving from one sheet to another (say, the menu to the story) sends focus back to the first opener.
  const from = opener && opener.closest && opener.closest('.sheet') ? sheetOpener : opener || document.activeElement;
  if (sheet) closeSheet(false);
  if (deck.detail.open) closeDetail();
  stopTour();
  if (name === 'index') renderIndex();
  if (name === 'passport') renderPassport();
  if (name === 'proposal') fillProposal();
  renderOnce(name);
  sheet = el;
  sheetName = name;
  sheetOpener = from;
  el.hidden = false;
  el.scrollTop = 0;
  requestAnimationFrame(() => el.classList.add('is-open'));
  backdrop.forEach((n) => { n.inert = true; });
  [ui.hero, ui.collection, ui.detail, ui.finale].forEach((p) => { p.inert = true; });
  scroll.enabled = false;
  setHash(`#/${name}`);
  sound.whoosh();
  const focusEl = name === 'index' && finePointer ? $('#index-q') : el.querySelector('.sheet-close');
  setTimeout(() => focusEl.focus({ preventScroll: true }), 60);
}
function closeSheet(restoreFocus = true) {
  if (!sheet) return;
  const el = sheet;
  sheet = null;
  sheetName = '';
  el.classList.remove('is-open');
  setTimeout(() => { if (sheet !== el) el.hidden = true; }, 450);
  backdrop.forEach((n) => { n.inert = false; });
  scroll.enabled = entered && !deck.detail.open;
  hashNow = null; // let the loop write the film's address again
  if (restoreFocus && sheetOpener && document.contains(sheetOpener) && !sheetOpener.closest('.sheet')) sheetOpener.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-sheet]');
  if (opener) { openSheet(opener.dataset.sheet, opener); return; }
  if (e.target.closest('[data-close]')) { closeSheet(); return; }
  const go = e.target.closest('[data-go]');
  if (go) {
    closeSheet(false);
    if (deck.detail.open) closeDetail();
    scroll.goTo(go.dataset.go === 'about' ? MAX : 1);
    return;
  }
  const film = e.target.closest('[data-film]');
  if (film) {
    const i = FILMS.findIndex((f) => f.id === film.dataset.film);
    if (i >= 0) flyTo(i);
    return;
  }
  const act = e.target.closest('[data-act]');
  if (act && act.dataset.act === 'tour') startTour();
  if (act && act.dataset.act === 'write') writeFromAnywhere();
});
function flyTo(i) {
  closeSheet();
  stopTour();
  if (deck.detail.open) closeDetail();
  scroll.goTo(i + 1);
}
let pendingWrite = -1;
function writeFromAnywhere() {
  closeSheet(false);
  const i = active >= 0 ? active : 0;
  pendingWrite = i;
  scroll.goTo(i + 1);
}

// Index
const indexState = { show: 'all', era: 'all', q: '' };
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'");
const haystacks = FILMS.map((f) => norm([f.title, f.short, f.year, f.directors, f.place, ERA_NAME[f.era], STUDIO_SHORT[f.studio]].filter(Boolean).join(' ')));
const grid = $('#index-grid');
const tiles = FILMS.map((f, i) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.className = 'tile';
  b.style.cssText = filmStyle(f);
  const p = posters[f.id];
  b.innerHTML = `
    <span class="tile-art">${p ? `<img src="${p.src}" width="${p.width}" height="${p.height}" alt="" loading="lazy" decoding="async" crossorigin="anonymous" />` : ''}<span class="tile-fallback">${f.title}</span></span>
    <span class="tile-flags"><svg class="fl-fav" aria-hidden="true"><use href="#i-heart"/></svg><svg class="fl-stamp" aria-hidden="true"><use href="#i-stamp"/></svg></span>
    <span class="tile-title">${f.title}</span>
    <span class="tile-year">${f.year} · ${STUDIO_SHORT[f.studio]}</span>`;
  const img = b.querySelector('img');
  if (img) img.addEventListener('error', () => b.classList.add('no-img'));
  else b.classList.add('no-img');
  b.addEventListener('click', () => flyTo(i));
  li.appendChild(b);
  grid.appendChild(li);
  return { li, b, f };
});
const eraChips = $('#index-eras');
[{ id: 'all', name: 'All eras' }, ...ERAS].forEach((era) => {
  const b = document.createElement('button');
  b.className = 'chip';
  b.dataset.era = era.id;
  b.textContent = era.name;
  b.setAttribute('aria-pressed', String(era.id === 'all'));
  eraChips.appendChild(b);
});
function renderIndex() {
  const q = norm(indexState.q.trim()).split(/\s+/).filter(Boolean);
  let shown = 0;
  tiles.forEach(({ li, b, f }, i) => {
    const fav = store.isFav(f.id);
    const got = store.hasStamp(f.id);
    b.classList.toggle('is-fav', fav);
    b.classList.toggle('is-stamped', got);
    b.classList.toggle('is-current', i === active);
    b.setAttribute('aria-label', `${f.title}, ${f.year}${fav ? ', favourite' : ''}${got ? ', stamp collected' : ''}`);
    const s = indexState.show;
    const ok = (s === 'all' || (s === 'fav' && fav) || (s === 'stamped' && got) || s === f.studio)
      && (indexState.era === 'all' || indexState.era === f.era)
      && q.every((w) => haystacks[i].includes(w));
    li.hidden = !ok;
    if (ok) shown++;
  });
  $('#index-count').textContent = shown === N ? `${N} films` : `Showing ${shown} of ${N} films`;
  $('#index-empty').hidden = shown > 0;
  if (!shown && indexState.show === 'fav' && !store.favCount()) $('#index-empty').textContent = 'No favourites yet. Tap the heart on any film to keep it here.';
  else $('#index-empty').textContent = 'Nothing matches yet. Try another word or filter.';
}
$('#index-q').addEventListener('input', (e) => { indexState.q = e.target.value; renderIndex(); });
$$('#index [data-show]').forEach((b) => b.addEventListener('click', () => {
  indexState.show = b.dataset.show;
  $$('#index [data-show]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderIndex();
}));
eraChips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-era]');
  if (!b) return;
  indexState.era = b.dataset.era;
  [...eraChips.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderIndex();
});
$('#surprise-index').addEventListener('click', () => { closeSheet(); stopTour(); surprise(); });

// Passport
function updatePassportBadge() {
  const n = store.stampCount();
  ui.passportCount.textContent = n;
  ui.passportBtn.setAttribute('aria-label', `Passport, ${n} of ${N} stamps collected`);
}
updatePassportBadge();
function renderPassport() {
  const n = store.stampCount();
  $('#passport-n').textContent = n;
  $('#passport-bar').style.width = `${(n / N) * 100}%`;
  const wrap = $('#passport-eras');
  wrap.textContent = '';
  ERAS.forEach((era) => {
    const films = FILMS.map((f, i) => ({ f, i })).filter(({ f }) => f.era === era.id);
    const got = films.filter(({ f }) => store.hasStamp(f.id)).length;
    const sec = document.createElement('section');
    sec.className = 'passport-era';
    sec.innerHTML = `<h3>${era.name} <small>${era.range}</small><span class="era-tally${got === films.length ? ' is-done' : ''}">${got === films.length ? 'Complete' : `${got} of ${films.length}`}</span></h3>`;
    const ul = document.createElement('ul');
    ul.className = 'stamps';
    films.forEach(({ f, i }) => {
      const has = store.hasStamp(f.id);
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = `stamp${has ? ' is-got' : ''}`;
      b.style.cssText = filmStyle(f);
      b.setAttribute('aria-label', `${f.title}, ${f.year}, ${has ? 'stamp collected' : 'not collected yet, visit to collect'}`);
      b.innerHTML = `<span class="stamp-face"><svg aria-hidden="true"><use href="#i-star"/></svg><span class="stamp-name">${filmName(f)}</span><span class="stamp-yr">${f.year}</span></span>`;
      b.addEventListener('click', () => flyTo(i));
      li.appendChild(b);
      ul.appendChild(li);
    });
    sec.appendChild(ul);
    wrap.appendChild(sec);
  });
}
let resetArmed = 0;
$('#passport-reset').addEventListener('click', (e) => {
  const b = e.currentTarget;
  if (Date.now() - resetArmed > 4000) {
    resetArmed = Date.now();
    b.textContent = 'Press again to clear every stamp';
    setTimeout(() => { b.textContent = 'Start a new passport'; }, 4000);
    return;
  }
  resetArmed = 0;
  store.resetStamps();
  b.textContent = 'Start a new passport';
  renderPassport();
  updatePassportBadge();
  if (active >= 0) ui.stamp.hidden = true;
  toast('New passport started');
});
function onStamp(f) {
  const n = store.stampCount();
  updatePassportBadge();
  ui.passportBtn.classList.remove('is-bump');
  void ui.passportBtn.offsetWidth;
  ui.passportBtn.classList.add('is-bump');
  ui.stamp.hidden = false;
  const eraFilms = FILMS.filter((x) => x.era === f.era);
  if (n === N) toast('Every stamp collected. You have seen them all ✦', 5000);
  else if (eraFilms.every((x) => store.hasStamp(x.id))) toast(`${ERA_NAME[f.era]} complete: all ${eraFilms.length} stamps`, 3600);
  else if (n === 1) toast('First stamp collected. Your passport is in the top bar.', 3600);
  else if ([10, 25, 50].includes(n)) toast(`${n} stamps collected`);
}

// Proposal
let proposalFilled = false;
function fillProposal() {
  if (proposalFilled) return;
  proposalFilled = true;
  const track = $('#marquee-track');
  const picks = FILMS.filter((f, i) => i % 3 === 0 && posters[f.id]);
  for (let k = 0; k < 2; k++) {
    picks.forEach((f) => {
      const p = posters[f.id];
      const img = Object.assign(document.createElement('img'), { src: p.src, alt: '', loading: 'lazy', decoding: 'async', width: p.width, height: p.height });
      img.crossOrigin = 'anonymous';
      img.style.cssText = filmStyle(f);
      img.addEventListener('error', () => {
        const span = Object.assign(document.createElement('span'), { className: 'marquee-fallback', textContent: f.title });
        span.style.cssText = filmStyle(f);
        img.replaceWith(span);
      });
      track.appendChild(img);
    });
  }
}
if (PITCH.creator) {
  const by = $('#pp-by');
  by.textContent = `Concept and build by ${PITCH.creator}`;
  by.hidden = false;
}
if (PITCH.email) {
  const a = $('#pp-contact');
  a.href = `mailto:${PITCH.email}?subject=${encodeURIComponent('Once Upon a Frame: walkthrough request')}`;
  a.hidden = false;
}

// ---------- Tour mode (for demos, kiosks and screens) ----------
const TOUR_STAY = 5.5;
const tour = { on: false, t: 0, n: 0 };
function startTour() {
  if (!entered) return;
  closeSheet(false);
  if (deck.detail.open) closeDetail();
  tour.on = true;
  tour.t = 0;
  tour.n = 0;
  ui.tourbar.hidden = false;
  if (scroll.target < 1 || scroll.target > N) scroll.goTo(1);
  toast('Tour mode: the gallery plays by itself. Press any key or tap to stop.', 4200);
}
function stopTour() {
  if (!tour.on) return;
  tour.on = false;
  ui.tourbar.hidden = true;
  if (deck.detail.open) closeDetail();
}
['wheel', 'keydown', 'pointerdown', 'touchstart'].forEach((type) => window.addEventListener(type, (e) => {
  if (tour.on && e.isTrusted && !(e.target.closest && e.target.closest('[data-act="tour"]'))) stopTour();
}, { capture: true, passive: true }));
$('#tour-stop').addEventListener('click', stopTour);

function updateTour(dt, settled) {
  if (!tour.on || sheet) return;
  if (settled) tour.t += dt;
  if (deck.detail.open) {
    if (tour.t > 5) { closeDetail(); tour.t = TOUR_STAY - 1.6; }
    return;
  }
  if (tour.t < TOUR_STAY) return;
  tour.t = 0;
  tour.n++;
  if (tour.n % 5 === 0 && active >= 0) openDetail(active);
  else scroll.goTo(active >= N - 1 ? 1 : active + 2);
}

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

fontsDone.then(() => { deck.fontsReady = true; });
Promise.race([Promise.all([texturesDone, fontsDone]), timeout]).then(() => {
  ready = true;
  loadedFrac = 1;
  orbit.load();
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
  setTimeout(() => {
    scroll.enabled = !sheet && !deck.detail.open;
    route(startRoute);
    routed = true;
  }, 600);
}
$('#enter').addEventListener('click', () => enter(true));
$('#enter-quiet').addEventListener('click', () => enter(false));

let hashNow = location.hash;
let routed = false; // keep a linked address until the view has gone there
function setHash(h) {
  if (h === hashNow) return;
  hashNow = h;
  history.replaceState(null, '', h || location.pathname + location.search);
}
function route(r) {
  if (!r.kind) return;
  if (r.kind === 'film') flyTo(r.film);
  else if (r.kind === 'wishes') { closeSheet(false); scroll.goTo(MAX); }
  else if (r.kind === 'tour') startTour();
  else openSheet(r.kind);
}
window.addEventListener('hashchange', () => {
  hashNow = location.hash;
  if (entered) route(parseHash(location.hash));
});

// ---------- Pointer ----------
const mouse = new THREE.Vector2();
const mouseSmooth = new THREE.Vector2();
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hoverCard = null;
let drag = null;
let overCanvas = true;

window.addEventListener('pointermove', (e) => {
  overCanvas = e.target === canvas;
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
  if (scroll.current < 0.6) {
    const o = raycaster.intersectObjects(orbit.hits(), false)[0];
    if (o) return o;
  }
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
  if (deck.detail.open) {
    // Tapping beside the card closes it, unless a message is being written.
    if (writing) document.activeElement?.blur?.();
    else closeDetail();
    return;
  }
  const s = scroll.current;
  if (s > N + 0.5) {
    raycaster.setFromCamera(ndc, camera);
    const wi = wall.pick(raycaster);
    if (wi >= 0) { wall.setHover(-1); scroll.goTo(wi + 1); return; }
    // Launch a firework toward the tapped point on a plane in the stage.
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
  if (sheet) {
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
    return;
  }
  const typing = e.target.matches && e.target.matches('input, textarea, select');
  if (deck.detail.open) {
    if (e.key === 'Escape') {
      if (writing) { setWriting(false); ui.write.focus({ preventScroll: true }); } else closeDetail();
      return;
    }
    if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) flipDetail();
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const onControl = e.target.closest && e.target.closest('button, a');
  if (e.key === '/') { e.preventDefault(); openSheet('index'); }
  else if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !onControl)) { e.preventDefault(); scroll.step(1); }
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
const anchor = new THREE.Vector3(); // where the camera would be without the dolly zoom
const TAN20 = Math.tan(THREE.MathUtils.degToRad(20));
let fovKick = 0;
let wallFocus = 0;
let finaleCue = false;
let envWant = null;
let envSince = 0;
let envBakedAt = -10;
let warmedAt = 0;
let textRectAt = -1;
let autoFireworkAt = 0;
let dwell = 0;
let dwellFilm = -1;
let writeT = 0;

// The box around some of a panel's text, in CSS pixels (null if not laid out)
function textBox(panel, selectors) {
  const rects = selectors.map((q) => panel.querySelector(q)?.getBoundingClientRect()).filter((r) => r && r.width);
  return rects.length ? {
    left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)),
    top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)),
  } : null;
}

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

// A couple of seconds after entering, measure the frame time once; if the
// machine is struggling, drop the depth of field.
const perf = { samples: [], from: 0, done: QUALITY === 'high' || !post.dofOn };
function watchPerf(rawDt, time) {
  if (perf.done || !entered || document.hidden) return;
  if (!perf.from) { perf.from = time + 2; return; }
  if (time < perf.from) return;
  perf.samples.push(rawDt);
  if (perf.samples.length >= 150 || (time - perf.from > 4 && perf.samples.length >= 20)) {
    const sorted = perf.samples.slice().sort((a, b) => a - b);
    if (sorted[sorted.length >> 1] > 1 / 45) post.setDof(false);
    perf.done = true;
  }
}

// What the lens is focused on: the emblem, the card in front, the open
// postcard, or the stage.
function focusDistance(S, push) {
  const L = layout;
  let f;
  if (S < 1) f = lerp(Math.max(camera.position.z, 1), L.dist, easeInOut(clamp(S, 0, 1)));
  else if (S <= N) f = L.dist;
  else f = lerp(L.dist, camera.position.z - STAGE_Z, easeInOut(clamp(S - N, 0, 1)));
  if (wallFocus > 0.001) f = lerp(f, wall.distanceFrom(camera.position), easeInOut(wallFocus));
  return lerp(f, L.detailDist - push, easeInOut(clamp(deck.detail.t, 0, 1)));
}

function frame() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 1 / 20);
  const time = clock.elapsedTime;
  const S = scroll.update(dt);
  const v = scroll.velocity;
  const L = layout;
  const detailT = deck.detail.t;
  const settled = Math.abs(scroll.target - S) < 0.02;

  mouseSmooth.x = damp(mouseSmooth.x, mouse.x, 3, dt);
  mouseSmooth.y = damp(mouseSmooth.y, mouse.y, 3, dt);

  heroShift = damp(heroShift, entered ? 1 : 0, 1.4, dt);
  cameraFor(S);
  const par = reduced ? 0 : 1 - detailT;
  camera.position.set(camPos.x + mouseSmooth.x * 0.3 * par, camPos.y + mouseSmooth.y * 0.18 * par, camPos.z);
  anchor.copy(camera.position);
  // Dolly zoom: as a postcard opens, the lens widens while the camera moves in,
  // so the card keeps its size and the world behind it falls away.
  const dolly = reduced ? 0 : easeInOut(clamp(detailT, 0, 1));
  const fovD = 40 + 20 * dolly;
  const push = L.detailDist * (1 - TAN20 / Math.tan(THREE.MathUtils.degToRad(fovD / 2)));
  // ...and the lens kicks a little wider at speed.
  fovKick = damp(fovKick, reduced ? 0 : clamp((Math.abs(v) - 0.6) * 1.2, 0, 4.5), 5, dt);
  const fov = fovD + fovKick * (1 - dolly);
  if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.position.z -= push;
  camera.lookAt(lookAt.x + mouseSmooth.x * 0.12 * par, lookAt.y + mouseSmooth.y * 0.08 * par, lookAt.z - push);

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
  if ((S < 0.5 || S > N - 0.2) && time - textRectAt > 0.5) {
    // Where the page text is, so the orbiting cards can step around it and
    // the poster wall can sit back behind it
    textRectAt = time;
    if (S < 0.5) orbit.setTextRect(textBox(ui.hero, ['.hero-title', '.hero-copy', '.hero-actions']));
    else wall.setTextRect(textBox(ui.finale, ['.finale-title', '.finale-text', '.film-actions']));
  }
  orbit.update({ time: reduced ? 0 : time, dt, emblem, camera, amount: emblem.group.visible ? emblem.appear * (1 - clamp(S / 0.35, 0, 1)) : 0 });
  swarm.update(time, dt);
  stars.update(time, dt, reduced ? 0 : v);
  deck.streamPosters(scroll.target - 1, S - 1, v);
  // On phones the card moves up and shrinks while a message is being written.
  writeT = damp(writeT, writing && L.mobile ? 1 : 0, 5, dt);
  L.detailY = lerp(L.detailY0, 2.35, writeT);
  L.detailDist = lerp(L.detailDist0, 13, writeT);
  deck.group.visible = S > 0.15 && S < N + 0.95;
  if (deck.group.visible) {
    deck.update({ p: S - 1, time, dt, camera, anchor, mouse: mouseSmooth, velocity: v, layout: L });
  }
  const stageAmt = clamp((S - (N - 0.6)) / 1.2, 0, 1);
  stage.update(time, dt, mouseSmooth, stageAmt);
  wall.update({ time, dt, near: S > N - 6 || scroll.target > N - 6, amount: stageAmt, camera });
  wallFocus = damp(wallFocus, wall.hover >= 0 ? 1 : 0, 2.5, dt);
  nebula.update(time, camera, dt, detailT);

  // Key light rides along with the focused card
  const fi = clamp(Math.round(S - 1), 0, N - 1);
  keyLight.position.set(L.focusX + 2, 1.6, cardZ(clamp(S - 1, 0, N - 1)) + 2.4);
  keyLight.color.lerp(filmColors[fi], 0.05);

  // Panels
  const inCollection = S > 0.55 && S < N + 0.45;
  const dustAlpha = reduced ? 0 : heroShift * (L.mobile ? 0.13 : 0.16) * (1 - detailT * 0.85) / (1 + Math.max(Math.abs(v) - 2, 0) * 0.35);
  nearDust.update(time, dt, camPos, dustAlpha, inCollection ? filmColors[fi] : null);

  // Era landscapes on the horizon. The land only changes once the flight slows,
  // so a long jump does not paint every era on the way.
  if (inCollection && Math.abs(v) < 1.2) scenery.setLand(landscapeFor(FILMS[fi]));
  scenery.update({
    origin: camPos, aspect: camera.aspect, progress: S, mouse: mouseSmooth, tint: filmColors[fi], dt,
    amount: clamp((S - 0.45) / 0.5, 0, 1) * (1 - clamp((S - (N - 0.3)) / 0.6, 0, 1)),
  });
  if (settled && Math.abs(v) < 0.05 && time - warmedAt > 1 && inCollection) {
    // While idle, paint the lands a few films either side, one at a time.
    warmedAt = time;
    const near = [landscapeFor(FILMS[Math.min(N - 1, fi + 5)]), landscapeFor(FILMS[Math.max(0, fi - 5)])];
    scenery.warm(near.find((l) => !scenery.cache.has(l)));
  }

  // Re-colour the reflections once the view has settled on something new.
  const envKey = inCollection && active >= 0 ? FILMS[active].id : S > N + 0.5 ? 'finale' : 'brand';
  if (envKey !== envWant) { envWant = envKey; envSince = time; }
  if (envKey !== env.key && time - envSince > 0.35 && Math.abs(v) < 0.3 && time - envBakedAt > (L.mobile ? 1.2 : 0.4)) {
    env.bake(envKey === 'brand' ? BRAND_PALETTE : envKey === 'finale' ? FINALE_PALETTE : FILMS[active].palette, envKey);
    envBakedAt = time;
  }
  if (entered && inCollection) setActive(fi);
  deck.streamBacks(active, settled && Math.abs(v) < 0.3);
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

  if (entered && settled) {
    // Address bar follows the view, so any moment can be shared.
    if (!sheet && routed) {
      if (S < 0.5) { setHash(''); document.title = BASE_TITLE; }
      else if (inCollection && active >= 0) setHash(`#/film/${FILMS[active].id}`);
      else if (S > N + 0.5) { setHash('#/wishes'); document.title = BASE_TITLE; }
    }
    // Passport: a stamp for each film you stay with
    if (inCollection && active >= 0 && !sheet) {
      if (dwellFilm !== active) { dwellFilm = active; dwell = 0; }
      dwell += dt;
      if (dwell > 1.4 && store.addStamp(FILMS[active].id)) onStamp(FILMS[active]);
    }
    if (pendingWrite >= 0 && active === pendingWrite && !deck.detail.open) {
      openDetail(pendingWrite);
      setWriting(true);
      pendingWrite = -1;
    }
  } else dwell = 0;
  updateTour(dt, settled);

  // Hover
  if (entered && !drag && cursor.enabled) {
    let hit = S < N + 0.5 && !sheet && overCanvas ? pick() : null;
    if (hit && deck.detail.open && hit.object.userData.card.i !== deck.detail.index) hit = null;
    const card = hit ? hit.object.userData.card : null;
    if (hoverCard && hoverCard !== card) hoverCard.hoverTarget = 0;
    hoverCard = card;
    if (card) {
      card.hoverTarget = 1;
      card.mouse.copy(hit.uv);
      cursor.setLabel(deck.detail.open ? 'Turn' : card.i === active ? 'Open' : 'Visit');
    } else if (S > N + 0.5 && !deck.detail.open && !sheet && overCanvas) {
      raycaster.setFromCamera(ndc, camera);
      const wi = wall.pick(raycaster);
      wall.setHover(wi);
      cursor.setLabel(wi >= 0 ? filmName(FILMS[wi]) : 'Wish');
    } else {
      wall.setHover(-1);
      cursor.setLabel('');
    }
  }
  cursor.update();

  // Flashes: entering, and flying through the ring
  flashEnter *= Math.exp(-dt * 2.2);
  const ring = S > 0.1 && S < 0.98 ? Math.exp(-Math.pow(camera.position.z / 0.9, 2)) * 0.5 : 0;
  const flash = reduced ? Math.min(flashEnter, 0.2) : Math.max(flashEnter, ring);
  watchPerf(rawDt, time);
  post.render(time, reduced ? 0 : v, flash, focusDistance(S, push));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
