# Once Upon a Frame

An unofficial concept for an interactive gallery of 96 Disney and Pixar films, from *Snow White and the Seven Dwarfs* (1937) to *Hexed* (2026). You fly through the films in release order. Each one is a glass postcard showing the film's poster, and every postcard turns over, takes a message and can be downloaded.

Around the gallery sits a small brand site: a history of Walt Disney and the company (`#/story`), a guide to the programs Disney runs with links to their official websites (`#/programs`), a full-screen menu (`#/menu`), and a proposal page (`#/proposal`) that pitches the idea to The Walt Disney Company.

The site stays clearly unofficial. It uses no Disney logos, has no forms, and can't sign anyone up, sell anything or take bookings: the programs page sends visitors to Disney's own websites for that.

> Unofficial concept. Not affiliated with, endorsed by or sponsored by The Walt Disney Company or Pixar. Film titles, posters and characters belong to their owners. Poster images are loaded from Wikipedia at runtime and are not stored in this repository. Notes, descriptions and the history are fan-written.
>
> The three photos in `public/story/` come from Wikimedia Commons: Walt Disney in 1946 (public domain), the 1928 *Steamboat Willie* poster (public domain) and Sleeping Beauty Castle in 2024 by Parksfan1955 (CC0). Credits are shown on the pages.

## What's in it

- **Intro:** pixie-dust particles gather into a wishing-star emblem while the first posters load, then burst when you enter.
- **Hero:** a 3D chrome ring and gold star with bloom. Scrolling flies the camera through the ring.
- **The collection:** one card per film. The card in focus swings to the centre and dissolves in with a glowing edge, glitches on arrival, and sets off its own particles: snow for *Frozen*, lanterns for *Tangled*, balloons for *Up*, bubbles for *The Little Mermaid* and so on.
- **Postcards:** click the card (or "Turn the postcard") to fly it forward and flip it. Each back is drawn live: airmail border in the film's colours, a stamp with a period-appropriate value, a postmark, and a handwritten note "from" a place in the film. Drag to turn it.
- **Write your own:** add a To, a message and a From to any postcard. The 3D card redraws as you type, and Download / Share produce a PNG of the poster and the back side by side.
- **The Disney story:** Walt's life from Chicago to Disneyland, Roy and Walt Disney World, 26 moments from 1923 to 2026 (several fly you to the film's postcard), and the family of studios.
- **Programs:** parks and resorts, Disney+, Disney Cruise Line, D23, the College Program, Disney Institute, Make-A-Wish, the Conservation Fund, the Archives and more, each with a short description and a link to its official website.
- **Menu:** a full-screen menu with every page and feature.
- **Index:** every film as a poster grid, with search (title, year, director, place), studio and era filters, favourites, stamped films and "Surprise me". Press `/` to open it.
- **Passport:** stay on a film for a moment to collect its stamp. Stamps are grouped by era, with milestones along the way.
- **Favourites and sharing:** a heart on each film, and a share button that uses the system share sheet or copies a link.
- **Tour mode:** the gallery plays by itself, opening a postcard every few films. Any key or tap stops it. Made for demos, kiosks and screens.
- **Links:** the address follows the view, so any film can be shared: `#/film/<id>`, `#/index`, `#/passport`, `#/story`, `#/programs`, `#/menu`, `#/proposal`, `#/tour`, `#/wishes`.
- **The stage:** a mirrored floor, columns of light and fireworks wherever you click.
- **Navigation:** scroll, swipe, arrow keys, an era menu, a year timeline with decade marks, and a top bar with Films / Wishes, Story, Programs, Passport, Menu and sound. There's also a custom cursor with a stardust trail, optional synthesized sound (no audio files), and layouts for both desktop and phone.

Favourites, stamps and written postcards are kept in the visitor's own browser (`localStorage`). Nothing is sent anywhere.

Posters stream in as you approach them, and only the postcard backs near the current film are kept in memory, so the gallery stays light as it grows.

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev). Post-processing is bloom plus a lens pass (chromatic aberration and warp that grow with scroll speed, grain and vignette).

## Run it

```bash
npm install
npm run dev       # local dev server
npm run build     # static build in dist/
```

## Adding a film

1. Add an entry to `FILMS` in `src/data/films.js`, in release order.
2. Run `npm run posters` to look up its poster on Wikipedia (only films without a poster are looked up):

```bash
NODE_USE_ENV_PROXY=1 npm run posters   # the env var is only needed behind a proxy
```

The page's counts (films, eras, years) come from the data, so they update on their own. If a poster fails to load, the card shows painted fallback art in the film's colours and retries once.

## Editing the story and programs

The history lives in `src/data/story.js` and the programs in `src/data/programs.js`. Each is a plain list, so a new milestone or program is one entry. A milestone with a `film` id gets a "See the postcard" button.

## The proposal page

Edit `src/config.js` to put your name on the proposal and add a contact button:

```js
export const PITCH = {
  creator: 'Your Studio',
  email: 'hello@yourstudio.com',
};
```

With `email` empty, the "Request a walkthrough" button stays hidden.

## Deploy on Render

Create a **Static Site** with:

- Build command: `npm ci && npm run build`
- Publish directory: `dist`
