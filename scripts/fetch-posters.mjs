// One-off lookup: asks the Wikipedia API for each film's lead image (the poster)
// and writes the URLs to src/data/posters.json. The images themselves are not
// stored in this repo; the site loads them from Wikimedia at runtime.
// Run with: node scripts/fetch-posters.mjs
// Films that already have an entry are kept as they are; only new films are looked up.
import { readFile, writeFile } from 'node:fs/promises';
import { FILMS } from '../src/data/films.js';

const OUT = new URL('../src/data/posters.json', import.meta.url);
const existing = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const todo = FILMS.filter((f) => !existing[f.id]);
const BATCH = 50; // the API's limit on titles per request

async function lookup(films) {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'pageimages',
    piprop: 'thumbnail|original',
    pithumbsize: '600',
    pilicense: 'any',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    titles: films.map((f) => f.wiki).join('|'),
  });
  // Wikimedia rate-limits anonymous API traffic; back off and retry on 429.
  let res;
  for (let attempt = 0; attempt < 6; attempt++) {
    res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': 'OnceUponAFrameBuildScript/1.0 (static fan gallery; one-off build lookup)' },
    });
    if (res.status !== 429) break;
    const wait = 15000 * (attempt + 1);
    console.warn(`Rate limited, retrying in ${wait / 1000}s`);
    await new Promise((r) => setTimeout(r, wait));
  }
  if (!res.ok) throw new Error(`Wikipedia API answered ${res.status}`);
  return (await res.json()).query;
}

const out = { ...existing };
for (let i = 0; i < todo.length; i += BATCH) {
  const films = todo.slice(i, i + BATCH);
  const q = await lookup(films);
  const norm = new Map((q.normalized || []).map((n) => [n.from, n.to]));
  const redir = new Map((q.redirects || []).map((r) => [r.from, r.to]));
  const pages = new Map(q.pages.map((p) => [p.title, p]));
  for (const f of films) {
    let t = norm.get(f.wiki) || f.wiki;
    t = redir.get(t) || t;
    const p = pages.get(t);
    // Drop tracking params and use the long-standing upload host for thumbnails.
    const raw = p?.thumbnail?.source || p?.original?.source;
    const src = raw && raw.split('?')[0].replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
    if (!src) {
      console.warn(`No poster found for ${f.title} (${t})`);
      continue;
    }
    out[f.id] = {
      src,
      width: p.thumbnail?.width || p.original?.width,
      height: p.thumbnail?.height || p.original?.height,
      page: `https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`,
    };
    console.log(`${f.title.padEnd(34)} ${out[f.id].width}x${out[f.id].height}  ${src.split('/').pop()}`);
  }
}

// Keep the file in release order.
const ordered = Object.fromEntries(FILMS.filter((f) => out[f.id]).map((f) => [f.id, out[f.id]]));
await writeFile(OUT, JSON.stringify(ordered, null, 2) + '\n');
console.log(`\n${Object.keys(ordered).length}/${FILMS.length} films have posters (${todo.length} looked up)`);
