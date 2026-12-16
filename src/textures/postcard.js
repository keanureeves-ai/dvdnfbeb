import { stampValue } from '../data/films.js';

// Draws the back of a postcard for a film onto a canvas (portrait, 2:3).
// Airmail-style border in the film's colors, a stamp with a postmark, a
// handwritten note and an address block.

const W = 1024;
const H = 1536;
const INK = '#1f2b6b';

function rand(seed) {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function star(ctx, cx, cy, R, r) {
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 - Math.PI / 2;
    const b = a + Math.PI / 4;
    const a2 = a + Math.PI / 2;
    if (k === 0) ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.quadraticCurveTo(cx + Math.cos(b) * r, cy + Math.sin(b) * r, cx + Math.cos(a2) * R, cy + Math.sin(a2) * R);
  }
  ctx.closePath();
}

// The paper grain is the slow part (a pass over every pixel), so it is made once
// and shared; each card only adds its own stains on top.
let grain = null;
function paperGrain() {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = W;
  grain.height = H;
  const ctx = grain.getContext('2d');
  ctx.fillStyle = '#f3ead6';
  ctx.fillRect(0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9;
  }
  ctx.putImageData(img, 0, 0);
  return grain;
}

function paper(ctx, rnd) {
  ctx.drawImage(paperGrain(), 0, 0);
  // Age stains
  for (let i = 0; i < 7; i++) {
    const x = rnd() * W, y = rnd() * H, r = 120 + rnd() * 380;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(190,150,90,${0.05 + rnd() * 0.07})`);
    g.addColorStop(1, 'rgba(190,150,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

function airmailBorder(ctx, palette) {
  const b = 34;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(b, b, W - b * 2, H - b * 2);
  ctx.clip('evenodd');
  const stripe = 46;
  for (let i = -H; i < W + H; i += stripe) {
    ctx.fillStyle = (i / stripe) % 2 === 0 ? palette[0] : palette[1] === palette[0] ? '#ffffff' : palette[1];
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripe * 0.5, 0);
    ctx.lineTo(i + stripe * 0.5 + H, H);
    ctx.lineTo(i + H, H);
    ctx.closePath();
    ctx.globalAlpha = 0.85;
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function stamp(ctx, film, x, y, w, h) {
  const [c0, c1, c2 = c0] = film.palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.04);
  // Perforated edge: white paper with scalloped holes
  ctx.fillStyle = '#fbf6ea';
  ctx.shadowColor = 'rgba(60,40,10,0.25)';
  ctx.shadowBlur = 10;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f3ead6';
  const hole = 9;
  for (let px = hole; px < w; px += hole * 2.2) {
    ctx.beginPath(); ctx.arc(px, 0, hole * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px, h, hole * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  for (let py = hole; py < h; py += hole * 2.2) {
    ctx.beginPath(); ctx.arc(0, py, hole * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w, py, hole * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  // Art
  const m = 16;
  const g = ctx.createLinearGradient(0, m, 0, h - m);
  g.addColorStop(0, c2);
  g.addColorStop(0.6, c0);
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.fillRect(m, m, w - m * 2, h - m * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 3;
  ctx.strokeRect(m + 8, m + 8, w - m * 2 - 16, h - m * 2 - 16);
  // Star emblem
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  star(ctx, w / 2, h * 0.43, w * 0.2, w * 0.05);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.43, w * 0.27, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 34px "Instrument Sans Variable", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(stampValue(film.year), m + 16, h - m - 18);
  ctx.textAlign = 'right';
  ctx.font = '26px "IM Fell English", serif';
  ctx.fillText(String(film.year), w - m - 16, h - m - 20);
  ctx.restore();
}

function postmark(ctx, film, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(30,35,80,0.62)';
  ctx.fillStyle = 'rgba(30,35,80,0.62)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 64, 0, Math.PI * 2); ctx.stroke();
  // Text around the ring
  const label = film.place.replace(/^the /i, '').toUpperCase();
  ctx.font = '600 19px "Instrument Sans Variable", sans-serif';
  const chars = [...label];
  const span = Math.min(Math.PI * 1.5, chars.length * 0.16);
  chars.forEach((ch, i) => {
    const a = -Math.PI / 2 - span / 2 + (i + 0.5) * (span / chars.length);
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText(ch, 0, -70);
    ctx.restore();
  });
  ctx.textAlign = 'center';
  ctx.font = '30px "IM Fell English", serif';
  ctx.fillText(String(film.year), 0, 10);
  ctx.font = '600 14px "Instrument Sans Variable", sans-serif';
  ctx.fillText('FAN POST', 0, 36);
  // Wavy cancellation lines
  ctx.lineWidth = 4;
  for (let k = 0; k < 5; k++) {
    ctx.beginPath();
    for (let x = 100; x < 420; x += 6) {
      const y = -46 + k * 23 + Math.sin(x * 0.05) * 7;
      if (x === 100) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// `custom` is an optional { to, note, from } written by the visitor; empty
// fields fall back to the card's own words.
export function drawPostcardBack(film, custom = null, canvas = document.createElement('canvas')) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rnd = rand(film.id);
  const to = custom?.to?.trim() || '';
  const from = custom?.from?.trim() || '';
  const note = custom?.note?.trim() || film.note;

  paper(ctx, rnd);
  airmailBorder(ctx, film.palette);

  // Header
  ctx.fillStyle = '#3b3326';
  ctx.textAlign = 'left';
  ctx.font = '62px "IM Fell English", serif';
  ctx.fillText('Post Card', 96, 150);
  ctx.font = 'italic 30px "IM Fell English", serif';
  ctx.fillStyle = 'rgba(59,51,38,0.75)';
  const caption = `${film.title}, ${film.year}`;
  wrap(ctx, caption, 560).forEach((l, i) => ctx.fillText(l, 98, 200 + i * 36));

  stamp(ctx, film, W - 96 - 220, 92, 220, 270);
  postmark(ctx, film, W - 330, 330);

  // Message: shrink the handwriting until it fits above the divider.
  ctx.save();
  ctx.translate(96, 470);
  ctx.rotate(-0.025);
  ctx.fillStyle = INK;
  ctx.font = '40px "Homemade Apple", cursive';
  ctx.fillText(to ? `Dear ${to},` : `Greetings from ${film.place}!`, 0, 0);
  const room = 540;
  let size = 33;
  let lines;
  let lh;
  for (;;) {
    ctx.font = `${size}px "Homemade Apple", cursive`;
    lh = size * 2;
    lines = wrap(ctx, note, W - 230);
    const tail = from ? 2 : 1;
    if (88 + (lines.length - 1 + tail) * lh + 40 <= room || size <= 22) break;
    size -= 2;
  }
  lines.forEach((l, i) => ctx.fillText(l, 0, 88 + i * lh));
  ctx.font = `${Math.min(34, size + 1)}px "Homemade Apple", cursive`;
  const signY = 88 + lines.length * lh + 30;
  ctx.fillText('Wish you were here ✦', 220, signY);
  if (from) ctx.fillText(`— ${from}`, 300, signY + lh);
  ctx.restore();

  // Divider
  ctx.strokeStyle = 'rgba(59,51,38,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(96, 1040);
  ctx.lineTo(W - 96, 1040);
  ctx.stroke();

  // Address block
  ctx.strokeStyle = 'rgba(59,51,38,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(300, 1160 + i * 78);
    ctx.lineTo(W - 96, 1160 + i * 78);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.font = '34px "Homemade Apple", cursive';
  ctx.fillText(to || 'Dreamers everywhere', 320, 1146);
  ctx.fillText('Second star to the right', 320, 1224);
  ctx.fillText('Once Upon a Frame', 320, 1302);

  ctx.fillStyle = 'rgba(59,51,38,0.6)';
  ctx.font = '600 20px "Instrument Sans Variable", sans-serif';
  ctx.fillText('Unofficial fan-made postcard', 96, H - 70);
  ctx.textAlign = 'right';
  ctx.fillText(`Directed by ${film.directors}`.slice(0, 64), W - 96, H - 70);
  return canvas;
}

// Front and back side by side on a night sky, for downloading or sharing.
export function composePostcard(film, front, back) {
  const pw = 900;
  const ph = 1350;
  const m = 90;
  const gap = 70;
  const canvas = document.createElement('canvas');
  canvas.width = m * 2 + pw * 2 + gap;
  canvas.height = m + ph + 160;
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#141850');
  bg.addColorStop(1, '#0b0c2a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const rnd = rand(`${film.id}-sky`);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(255,250,235,${0.15 + rnd() * 0.6})`;
    ctx.beginPath();
    ctx.arc(rnd() * canvas.width, rnd() * canvas.height, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const panel = (img, x, rot) => {
    ctx.save();
    ctx.translate(x + pw / 2, m + ph / 2);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = '#000';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.shadowColor = 'transparent';
    // Cover-fit the image into the 2:3 panel
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const s = Math.max(pw / iw, ph / ih);
    const sw = pw / s;
    const sh = ph / s;
    ctx.beginPath();
    ctx.rect(-pw / 2, -ph / 2, pw, ph);
    ctx.clip();
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  };
  panel(front, m, -0.012);
  panel(back, m + pw + gap, 0.01);

  ctx.fillStyle = '#f7d98b';
  ctx.textAlign = 'left';
  ctx.font = '52px "IM Fell English", serif';
  ctx.fillText('Once Upon a Frame', m, canvas.height - 58);
  ctx.fillStyle = 'rgba(244,239,224,0.7)';
  ctx.textAlign = 'right';
  ctx.font = '500 24px "Instrument Sans Variable", sans-serif';
  ctx.fillText(`${film.title} (${film.year}) · Unofficial fan-made postcard`, canvas.width - m, canvas.height - 64);
  return canvas;
}

// Used when a poster image cannot be loaded.
export function drawFallbackPoster(film) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  const [c0, c1, c2 = c0] = film.palette;
  const g = ctx.createLinearGradient(0, 0, 600, 900);
  g.addColorStop(0, c2);
  g.addColorStop(0.55, c1);
  g.addColorStop(1, '#0b0c2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 600, 900);
  const glow = ctx.createRadialGradient(300, 330, 0, 300, 330, 300);
  glow.addColorStop(0, 'rgba(255,255,255,0.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 600, 900);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  star(ctx, 300, 330, 120, 30);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '64px "IM Fell English", serif';
  wrap(ctx, film.title, 520).forEach((l, i, arr) => ctx.fillText(l, 300, 640 - (arr.length - 1) * 34 + i * 70));
  ctx.font = 'italic 34px "IM Fell English", serif';
  ctx.fillText(String(film.year), 300, 820);
  return canvas;
}

export function drawEmblemMask(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = size * 0.022;
  ctx.beginPath(); ctx.arc(c, c, size * 0.42, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = size * 0.006;
  ctx.beginPath(); ctx.ellipse(c, c, size * 0.48, size * 0.15, -0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  star(ctx, c, c, size * 0.2, size * 0.05);
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}
