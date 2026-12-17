// Renders the two reading pages, "The Disney story" and "Programs", from their data files.
// Built on first open so they cost nothing at start-up.
import { STORY } from '../data/story.js';
import { PROGRAM_GROUPS } from '../data/programs.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ext = (label, url, cls = 'ext') =>
  `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}<svg aria-hidden="true"><use href="#i-out"/></svg><span class="sr-only"> (opens in a new tab)</span></a>`;
const img = (im, cls = '') =>
  `<img class="${cls}" src="${esc(im.src)}" alt="${esc(im.alt)}" width="${im.w}" height="${im.h}" loading="lazy" decoding="async" />`;

export function renderStory(root, films) {
  const byId = Object.fromEntries(films.map((f) => [f.id, f]));
  const w = STORY.walt;
  const numbers = STORY.numbers.concat({ n: String(films.length), label: 'films in this gallery' });
  root.innerHTML = `
    <ul class="pp-stats st-numbers">${numbers.map((x) => `<li><b>${esc(x.n)}</b><span>${esc(x.label)}</span></li>`).join('')}</ul>

    <section class="st-bio" aria-labelledby="st-walt">
      <figure class="st-portrait">
        ${img(w.image)}
        <figcaption>Walt Disney in 1946</figcaption>
      </figure>
      <div class="st-bio-text">
        <p class="pp-num">01 · The founder</p>
        <h3 id="st-walt">${esc(w.name)} <small>${esc(w.dates)}</small></h3>
        ${w.paragraphs.map((p, i) => `<p${i === 0 ? ' class="st-first"' : ''}>${esc(p)}</p>`).join('')}
      </div>
    </section>

    <blockquote class="st-quote"><p>“${esc(w.quote.text)}”</p><footer>${esc(w.quote.by)}</footer></blockquote>

    <section class="st-roy" aria-labelledby="st-roy">
      <p class="pp-num">02 · The brother</p>
      <div>
        <h3 id="st-roy">Roy O. Disney</h3>
        <p>${esc(STORY.roy)}</p>
      </div>
    </section>

    <section class="st-moments" aria-labelledby="st-moments">
      <p class="pp-num">03 · A hundred years</p>
      <h3 id="st-moments">A century in moments</h3>
      <ol class="st-timeline">
        ${STORY.timeline.map((m) => {
          const f = m.film && byId[m.film];
          return `<li${m.image ? ' class="has-img"' : ''}${f ? ` style="--c0:${f.palette[0]}"` : ''}>
            <p class="st-year">${m.year}</p>
            <div>
              <h4>${esc(m.title)}</h4>
              <p>${esc(m.text)}</p>
              ${f ? `<button class="st-film" data-film="${f.id}"><svg aria-hidden="true"><use href="#i-star"/></svg>See the postcard</button>` : ''}
            </div>
            ${m.image ? `<figure>${img(m.image)}</figure>` : ''}
          </li>`;
        }).join('')}
      </ol>
    </section>

    <figure class="st-wide">
      <img src="/story/sleeping-beauty-castle.jpg" alt="Sleeping Beauty Castle at Disneyland on a sunny day, with visitors walking in front of it." width="960" height="813" loading="lazy" decoding="async" />
      <figcaption>Sleeping Beauty Castle at Disneyland, the first Disney park, opened in 1955.</figcaption>
    </figure>

    <section class="st-studios" aria-labelledby="st-studios">
      <p class="pp-num">04 · Today</p>
      <h3 id="st-studios">The family of studios</h3>
      <ul class="pp-cards">
        ${STORY.studios.map((s) => `<li><span class="st-since">${esc(s.since)}</span><h4>${esc(s.name)}</h4><p>${esc(s.text)}</p></li>`).join('')}
      </ul>
    </section>

    <div class="film-actions st-next">
      <button class="btn btn-primary" data-sheet="programs">See what Disney runs today</button>
      <button class="btn btn-ghost" data-go="films">Fly through the films</button>
    </div>

    <footer class="pp-disclaimer">
      <p>Photos: ${STORY.credits.map(esc).join(' ')}</p>
      <p>This history is written by fans for an unofficial site. It is not affiliated with, endorsed by or sponsored by The Walt Disney Company. For the company’s own history, visit ${ext('d23.com', 'https://d23.com/', 'ext ext-inline')}.</p>
    </footer>`;
}

export function renderPrograms(root) {
  const count = PROGRAM_GROUPS.reduce((n, g) => n + g.items.length, 0);
  root.innerHTML = `
    <aside class="notice" aria-label="About this page">
      <svg aria-hidden="true"><use href="#i-info"/></svg>
      <div>
        <p><b>This is an unofficial fan site.</b> It isn’t run by Disney and can’t sign you up for anything. To apply, book, join or donate, use Disney’s official websites, linked on each card below.</p>
        ${ext('Go to disney.com', 'https://www.disney.com/', 'btn btn-ghost ext')}
      </div>
    </aside>

    <figure class="st-wide pg-banner">
      <img src="/story/sleeping-beauty-castle.jpg" alt="" width="960" height="813" loading="lazy" decoding="async" />
      <figcaption>${count} programs in ${PROGRAM_GROUPS.length} groups. Sleeping Beauty Castle, Disneyland (photo: Parksfan1955, CC0).</figcaption>
    </figure>

    <nav class="chips pg-jump" aria-label="Jump to">
      ${PROGRAM_GROUPS.map((g) => `<button class="chip" data-jump="pg-${g.id}">${esc(g.name)}</button>`).join('')}
    </nav>

    ${PROGRAM_GROUPS.map((g, gi) => `
      <section class="pg-group" id="pg-${g.id}" aria-labelledby="pg-${g.id}-h">
        <p class="pp-num">${String(gi + 1).padStart(2, '0')}</p>
        <div>
          <h3 id="pg-${g.id}-h">${esc(g.name)}</h3>
          <ul class="pg-cards">
            ${g.items.map((p) => `
              <li class="pg-card${p.wide ? ' is-wide' : ''}">
                ${p.since ? `<span class="st-since">Since ${p.since}</span>` : ''}
                <h4>${esc(p.name)}</h4>
                <p>${esc(p.text)}</p>
                <p class="pg-who"><span>For</span> ${esc(p.who)}</p>
                <ul class="pg-links">${p.links.map((l) => `<li>${ext(l.label, l.url)}</li>`).join('')}</ul>
              </li>`).join('')}
          </ul>
        </div>
      </section>`).join('')}

    <footer class="pp-disclaimer">
      <p>Descriptions are written by fans and may be out of date. Program details, dates and eligibility are set by Disney and its partners: always check the official website before you plan anything. Once Upon a Frame is not affiliated with, endorsed by or sponsored by The Walt Disney Company.</p>
    </footer>`;
  root.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    const target = root.querySelector(`#${b.dataset.jump}`);
    if (target) target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }));
}
