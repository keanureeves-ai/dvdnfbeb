import { FILMS } from '../data/films.js';

// Favourites, passport stamps and written postcards, kept on this device only.
const KEY = 'once-upon-a-frame:v1';
const ids = new Set(FILMS.map((f) => f.id));
const clean = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => ids.has(id)))] : []);

let mem = { fav: [], stamps: [], cards: {} };
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (raw && typeof raw === 'object') {
    mem.fav = clean(raw.fav);
    mem.stamps = clean(raw.stamps);
    if (raw.cards && typeof raw.cards === 'object') {
      for (const [id, c] of Object.entries(raw.cards)) {
        if (!ids.has(id) || !c || typeof c !== 'object') continue;
        mem.cards[id] = { to: String(c.to || '').slice(0, 40), note: String(c.note || '').slice(0, 200), from: String(c.from || '').slice(0, 40) };
      }
    }
  }
} catch {
  // Storage can be unavailable (private browsing); everything still works for the visit.
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* see above */ }
}

export const store = {
  isFav: (id) => mem.fav.includes(id),
  favCount: () => mem.fav.length,
  toggleFav(id) {
    const on = !mem.fav.includes(id);
    mem.fav = on ? [...mem.fav, id] : mem.fav.filter((x) => x !== id);
    save();
    return on;
  },
  hasStamp: (id) => mem.stamps.includes(id),
  stampCount: () => mem.stamps.length,
  addStamp(id) {
    if (mem.stamps.includes(id)) return false;
    mem.stamps = [...mem.stamps, id];
    save();
    return true;
  },
  resetStamps() {
    mem.stamps = [];
    save();
  },
  card: (id) => mem.cards[id] || null,
  setCard(id, card) {
    if (card) mem.cards[id] = card;
    else delete mem.cards[id];
    save();
  },
};
