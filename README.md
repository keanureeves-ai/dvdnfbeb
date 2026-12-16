# Once Upon a Frame

An unofficial, fan-made 3D gallery of 26 Disney and Pixar films, from *Snow White and the Seven Dwarfs* (1937) to *Encanto* (2021). You fly through the films in release order. Each one is a glass postcard showing the film's poster, and every postcard turns over.

> Unofficial fan project. Not affiliated with, endorsed by or sponsored by The Walt Disney Company or Pixar. Film titles, posters and characters belong to their owners. Poster images are loaded from Wikipedia at runtime and are not stored in this repository. Notes and descriptions are fan-written.

## What's in it

- **Intro:** pixie-dust particles gather into a wishing-star emblem while the posters load, then burst when you enter.
- **Hero:** a 3D chrome ring and gold star with bloom. Scrolling flies the camera through the ring.
- **The collection:** one card per film. The card in focus swings to the centre and dissolves in with a glowing edge, glitches on arrival, and sets off its own particles: snow for *Frozen*, lanterns for *Tangled*, balloons for *Up*, bubbles for *The Little Mermaid* and so on.
- **Postcards:** click the card (or "Turn the postcard") to fly it forward and flip it. Each back is drawn live: airmail border in the film's colours, a stamp with a period-appropriate value, a postmark, and a handwritten note "from" a place in the film. Drag to turn it.
- **The stage:** a mirrored floor, columns of light and fireworks wherever you click.
- **Navigation:** scroll, swipe, arrow keys, an era menu, a clickable year timeline and a Films/About pill. There's also a custom cursor with a stardust trail, optional synthesized sound (no audio files), and layouts for both desktop and phone.

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev). Post-processing is bloom plus a lens pass (chromatic aberration and warp that grow with scroll speed, grain and vignette).

## Run it

```bash
npm install
npm run dev       # local dev server
npm run build     # static build in dist/
```

## Poster data

`src/data/posters.json` holds the Wikipedia image URL for each film. To refresh it:

```bash
NODE_USE_ENV_PROXY=1 npm run posters   # the env var is only needed behind a proxy
```

If a poster fails to load, the card shows painted fallback art in the film's colours and retries once.

## Deploy on Render

Create a **Static Site** with:

- Build command: `npm ci && npm run build`
- Publish directory: `dist`
