// One-off lookup: asks the Wikipedia API for each film's lead image (the poster)
// and writes the URLs to src/data/posters.json. The images themselves are not
// stored in this repo; the site loads them from Wikimedia at runtime.
// Run with: node scripts/fetch-posters.mjs
import { writeFile } from 'node:fs/promises';
import { FILMS } from '../src/data/films.js';

const params = new URLSearchParams({
  action: 'query',
  prop: 'pageimages',
  piprop: 'thumbnail|original',
  pithumbsize: '600',
  pilicense: 'any',
  redirects: '1',
  format: 'json',
  formatversion: '2',
  titles: FILMS.map((f) => f.wiki).join('|'),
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
const data = await res.json();

const norm = new Map((data.query.normalized || []).map((n) => [n.from, n.to]));
const redir = new Map((data.query.redirects || []).map((r) => [r.from, r.to]));
const pages = new Map(data.query.pages.map((p) => [p.title, p]));

const out = {};
for (const f of FILMS) {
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
await writeFile(new URL('../src/data/posters.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`\n${Object.keys(out).length}/${FILMS.length} posters written to src/data/posters.json`);
