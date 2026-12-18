import * as THREE from 'three';
import { NOISE, clamp, damp } from './glsl.js';

// Landscapes on the horizon, one set per era, in three layers at different
// depths so they slide past each other as you fly. Everything is drawn in code
// as plain silhouettes (hills, towers, rooftops, forests, acacias, planets,
// peaks): no film artwork. The red channel marks things that glow: lit
// windows, snow, a sunset, a planet's rim.
const W = 1024;
const H = 256;
const TAN20 = Math.tan(THREE.MathUtils.degToRad(20));
const TAN33 = Math.tan(THREE.MathUtils.degToRad(33));
const SOLID = '#000';
const GLOW = '#f00';

// far, mid, near: distance from the camera, tile scale, how far they slide per film, pointer parallax
const LAYERS = [
  { d: 62, k: 1.05, drift: 0.012, mouse: 0.004, haze: 0.2, rim: 0.55 },
  { d: 40, k: 1.0, drift: 0.026, mouse: 0.008, haze: 0.1, rim: 0.85 },
  { d: 26, k: 0.95, drift: 0.05, mouse: 0.014, haze: 0.035, rim: 1.1 },
];

// Pixar films share the landscape of the Disney films around them, so the view
// does not flicker between two lands while flying through the same years.
export function landscapeFor(film) {
  if (film.era !== 'pixar') return film.era;
  return film.year <= 1999 ? 'renaissance' : film.year <= 2008 ? 'experimental' : 'revival';
}

// ---------- Drawing helpers (all seamless left to right) ----------
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const wrapD = (a, b) => {
  const d = Math.abs(a - b) % W;
  return Math.min(d, W - d);
};
// Draw at x, and again one tile over when the shape crosses the seam.
function tiled(x, half, fn) {
  fn(x);
  if (x - half < 0) fn(x + W);
  if (x + half > W) fn(x - W);
}
function waves(r, list) {
  const ph = list.map(() => r() * Math.PI * 2);
  return (x) => {
    let y = 0;
    for (let i = 0; i < list.length; i++) y += Math.sin((x / W) * Math.PI * 2 * list[i][0] + ph[i]) * list[i][1];
    return y;
  };
}
function profile(ctx, yAt, step = 4) {
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += step) ctx.lineTo(x, yAt(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}
function hills(r, base, amp, list = [[1, 1], [2, 0.55], [5, 0.18]]) {
  const f = waves(r, list);
  return (x) => base - f(x) * amp;
}
function peaks(r, base, count, hMin, hMax, slope) {
  const ps = Array.from({ length: count }, () => ({ x: r() * W, h: hMin + r() * (hMax - hMin), s: slope * (0.7 + r() * 0.6) }));
  const jag = waves(r, [[17, 1], [31, 0.6], [53, 0.35]]);
  return (x) => {
    let m = 0;
    for (const p of ps) m = Math.max(m, p.h - wrapD(x, p.x) * p.s);
    return base - m - jag(x) * 2.2;
  };
}
function disc(ctx, x, y, rad) {
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
}
function tri(ctx, ax, ay, bx, by, cx, cy) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
}
function pine(ctx, x, y, h) {
  const w = h * 0.44;
  for (let t = 0; t < 3; t++) {
    const top = y - h + t * h * 0.26;
    const bw = w * (0.55 + t * 0.24);
    tri(ctx, x, top, x + bw / 2, top + h * 0.42, x - bw / 2, top + h * 0.42);
  }
  ctx.fillRect(x - h * 0.035, y - h * 0.2, h * 0.07, h * 0.24);
}
function roundTree(ctx, x, y, h) {
  ctx.fillRect(x - h * 0.045, y - h * 0.55, h * 0.09, h * 0.58);
  disc(ctx, x, y - h * 0.72, h * 0.3);
  disc(ctx, x - h * 0.2, y - h * 0.58, h * 0.22);
  disc(ctx, x + h * 0.21, y - h * 0.6, h * 0.24);
}
function acacia(ctx, x, y, h) {
  ctx.beginPath();
  ctx.moveTo(x - h * 0.035, y + 2);
  ctx.lineTo(x + h * 0.035, y + 2);
  ctx.lineTo(x + h * 0.07, y - h * 0.62);
  ctx.lineTo(x + h * 0.01, y - h * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + h * 0.03, y - h * 0.5);
  ctx.lineTo(x - h * 0.3, y - h * 0.74);
  ctx.lineTo(x - h * 0.26, y - h * 0.76);
  ctx.lineTo(x + h * 0.06, y - h * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + h * 0.04, y - h * 0.78, h * 0.6, h * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - h * 0.26, y - h * 0.8, h * 0.3, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
}
function grass(ctx, r, yAt, count, hMin, hMax) {
  for (let i = 0; i < count; i++) {
    const x = r() * W;
    const h = hMin + r() * (hMax - hMin);
    const lean = (r() - 0.5) * h * 0.6;
    const y = yAt(x) + 3;
    tiled(x, h, (xx) => {
      ctx.beginPath();
      ctx.moveTo(xx - 2.4, y);
      ctx.quadraticCurveTo(xx + lean * 0.3, y - h * 0.6, xx + lean, y - h);
      ctx.quadraticCurveTo(xx + lean * 0.3 + 1.2, y - h * 0.5, xx + 2.4, y);
      ctx.closePath();
      ctx.fill();
    });
  }
}
function cloud(ctx, x, y, s) {
  disc(ctx, x, y, s * 0.5);
  disc(ctx, x - s * 0.55, y + s * 0.15, s * 0.36);
  disc(ctx, x + s * 0.6, y + s * 0.12, s * 0.4);
  disc(ctx, x + s * 0.2, y - s * 0.22, s * 0.38);
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.3, s * 1.05, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}
function windowsIn(ctx, r, x, y, w, h, chance = 0.35) {
  ctx.fillStyle = GLOW;
  for (let wy = y + 6; wy < y + h - 8; wy += 11) {
    for (let wx = x + 5; wx < x + w - 6; wx += 9) if (r() < chance) ctx.fillRect(wx, wy, 3.5, 5);
  }
  ctx.fillStyle = SOLID;
}
function tower(ctx, x, y, w, h, roof) {
  ctx.fillRect(x - w / 2, y - h, w, h + 2);
  tri(ctx, x - w * 0.64, y - h + 1, x, y - h - roof, x + w * 0.64, y - h + 1);
  ctx.fillRect(x - 0.7, y - h - roof - 9, 1.4, 10);
}
function houses(ctx, r, yAt, hMin, hMax, glow) {
  let x = 0;
  while (x < W) {
    const w = 28 + r() * 58;
    const h = hMin + r() * (hMax - hMin);
    const kind = r();
    const chim = r();
    const cx = r();
    const seed = r() * 1e9;
    const draw = (xx) => {
      const y = yAt(xx + w / 2);
      ctx.fillRect(xx, y - h, w + 1, h + 6);
      if (kind < 0.55) tri(ctx, xx - 2, y - h + 1, xx + w / 2, y - h - w * 0.36, xx + w + 2, y - h + 1);
      else if (kind < 0.85) {
        ctx.beginPath();
        ctx.moveTo(xx - 1, y - h + 1);
        ctx.lineTo(xx + w * 0.18, y - h - 13);
        ctx.lineTo(xx + w * 0.82, y - h - 13);
        ctx.lineTo(xx + w + 1, y - h + 1);
        ctx.closePath();
        ctx.fill();
      }
      if (chim < 0.75) ctx.fillRect(xx + w * (0.15 + cx * 0.6), y - h - w * 0.32 - 8, 6, 20);
      if (glow) windowsIn(ctx, rng(seed), xx, y - h, w, h, 0.22);
    };
    draw(x);
    if (x + w > W) draw(x - W);
    x += w + (r() < 0.2 ? 6 + r() * 14 : 0);
  }
}

// ---------- Lands ----------
// Each draws one layer (0 far, 1 mid, 2 near) onto a W x H canvas.
const LANDS = {
  // Fairy-tale country: towers on the far hills, orchards, a meadow
  golden: {
    glow: '#ffcf7a',
    draw: [
      (ctx, r) => {
        const yAt = hills(r, 205, 26);
        profile(ctx, yAt);
        for (let k = 0; k < 2; k++) {
          const cx = (k + 0.15 + r() * 0.5) * (W / 2);
          const y = yAt(cx) + 6;
          const seed = r() * 1e9;
          tiled(cx, 120, (x) => {
            ctx.fillRect(x - 74, y - 30, 148, 34);
            for (let i = 0; i < 9; i++) ctx.fillRect(x - 74 + i * 17, y - 36, 9, 7);
            const set = [[-64, 13, 58, 26], [-38, 18, 92, 36], [-6, 24, 124, 46], [26, 17, 84, 34], [56, 12, 56, 24]];
            for (const [dx, w, h, roof] of set) tower(ctx, x + dx * (0.85 + k * 0.2), y, w, h * (0.8 + k * 0.25), roof);
            windowsIn(ctx, rng(seed), x - 12, y - 110, 26, 80, 0.3);
          });
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 214, 20, [[2, 1], [3, 0.6], [7, 0.2]]);
        profile(ctx, yAt);
        for (let i = 0; i < 16; i++) {
          const x = r() * W;
          const h = 40 + r() * 34;
          tiled(x, 40, (xx) => roundTree(ctx, xx, yAt(x) + 4, h));
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 236, 7, [[3, 1], [7, 0.4]]);
        profile(ctx, yAt);
        grass(ctx, r, yAt, 220, 10, 30);
        for (let i = 0; i < 26; i++) {
          const x = r() * W;
          const h = 18 + r() * 16;
          tiled(x, 8, (xx) => { ctx.fillRect(xx - 0.8, yAt(x) - h, 1.6, h); disc(ctx, xx, yAt(x) - h, 3.2); });
        }
      },
    ],
  },
  // Farmland: soft hills under big clouds, a barn and a windmill
  wartime: {
    glow: '#ffd9a0',
    draw: [
      (ctx, r) => {
        for (let i = 0; i < 4; i++) {
          const x = r() * W;
          const y = 70 + r() * 50;
          const size = 46 + r() * 30;
          tiled(x, 110, (xx) => cloud(ctx, xx, y, size));
        }
        profile(ctx, hills(r, 210, 22, [[1, 1], [2, 0.7], [3, 0.3]]));
      },
      (ctx, r) => {
        const yAt = hills(r, 215, 18, [[1, 1], [3, 0.5]]);
        profile(ctx, yAt);
        const bx = r() * W;
        tiled(bx, 70, (x) => {
          const y = yAt(bx) + 4;
          ctx.fillRect(x - 40, y - 46, 80, 50);
          tri(ctx, x - 46, y - 45, x, y - 84, x + 46, y - 45);
          ctx.fillStyle = GLOW;
          ctx.fillRect(x - 6, y - 64, 12, 10);
          ctx.fillStyle = SOLID;
        });
        const wx = (bx + W * 0.45) % W;
        tiled(wx, 60, (x) => {
          const y = yAt(wx) + 4;
          ctx.beginPath();
          ctx.moveTo(x - 12, y);
          ctx.lineTo(x - 6, y - 96);
          ctx.lineTo(x + 6, y - 96);
          ctx.lineTo(x + 12, y);
          ctx.closePath();
          ctx.fill();
          for (let b = 0; b < 4; b++) {
            ctx.save();
            ctx.translate(x, y - 96);
            ctx.rotate(b * (Math.PI / 2) + 0.4);
            ctx.fillRect(-3, 0, 6, 54);
            ctx.fillRect(-9, 18, 18, 34);
            ctx.restore();
          }
        });
        for (let x = 0; x < W; x += 22) ctx.fillRect(x, yAt(x) - 16, 3, 18);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 4) ctx.lineTo(x, yAt(x) - 11);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      },
      (ctx, r) => {
        const yAt = hills(r, 238, 6, [[2, 1], [5, 0.4]]);
        profile(ctx, yAt);
        grass(ctx, r, yAt, 260, 12, 34);
      },
    ],
  },
  // A city of rooftops and chimneys, a clock tower, lit windows
  silver: {
    glow: '#ffd27a',
    draw: [
      (ctx, r) => {
        const yAt = () => 214;
        houses(ctx, r, yAt, 30, 80, true);
        const x0 = r() * W;
        tiled(x0, 40, (x) => {
          ctx.fillRect(x - 15, 214 - 150, 30, 152);
          tri(ctx, x - 19, 214 - 149, x, 214 - 206, x + 19, 214 - 149);
          ctx.fillStyle = GLOW;
          disc(ctx, x, 214 - 128, 9);
          ctx.fillStyle = SOLID;
        });
      },
      (ctx, r) => houses(ctx, r, hills(r, 222, 5, [[2, 1]]), 22, 56, true),
      (ctx, r) => {
        const yAt = () => 240;
        ctx.fillRect(0, 232, W, H);
        for (let i = 0; i < 9; i++) {
          const x = r() * W;
          const h = 20 + r() * 26;
          tiled(x, 20, (xx) => {
            ctx.fillRect(xx - 11, yAt() - h, 22, h);
            ctx.fillRect(xx - 14, yAt() - h - 4, 28, 6);
            for (let p = 0; p < 3; p++) ctx.fillRect(xx - 9 + p * 7, yAt() - h - 12, 4, 9);
          });
        }
        const lamp = r() * W;
        tiled(lamp, 10, (x) => {
          ctx.fillRect(x - 1.5, 140, 3, 100);
          ctx.fillRect(x - 6, 132, 12, 10);
          ctx.fillStyle = GLOW;
          ctx.fillRect(x - 4, 134, 8, 7);
          ctx.fillStyle = SOLID;
        });
      },
    ],
  },
  // Deep woods: misty ridges of pines, then ferns
  bronze: {
    glow: '#bfe3a0',
    draw: [
      (ctx, r) => {
        const yAt = hills(r, 200, 28, [[1, 1], [2, 0.6], [4, 0.25]]);
        profile(ctx, yAt);
        for (let x = 0; x < W; x += 7 + r() * 6) {
          const xx = x;
          const h = 18 + r() * 16;
          tiled(xx, 10, (q) => pine(ctx, q, yAt(xx) + 6, h));
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 222, 14, [[2, 1], [5, 0.4]]);
        profile(ctx, yAt);
        for (let i = 0; i < 70; i++) {
          const x = r() * W;
          const h = 40 + r() * 70;
          tiled(x, h * 0.3, (q) => pine(ctx, q, yAt(x) + 8, h));
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 240, 6, [[3, 1], [8, 0.4]]);
        profile(ctx, yAt);
        grass(ctx, r, yAt, 180, 14, 40);
        for (let i = 0; i < 14; i++) {
          const x = r() * W;
          tiled(x, 30, (q) => {
            for (let f = -3; f <= 3; f++) {
              ctx.save();
              ctx.translate(q, yAt(x) + 2);
              ctx.rotate(f * 0.32);
              ctx.beginPath();
              ctx.ellipse(0, -18, 3.4, 20, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          });
        }
      },
    ],
  },
  // Savanna: a low sun, flat-topped hills, acacias, tall grass
  renaissance: {
    glow: '#ffb35c',
    draw: [
      (ctx, r) => {
        const sx = r() * W;
        ctx.fillStyle = GLOW;
        tiled(sx, 70, (x) => disc(ctx, x, 170, 64));
        ctx.fillStyle = SOLID;
        const base = hills(r, 214, 10, [[1, 1], [3, 0.5]]);
        const mesas = Array.from({ length: 4 }, () => ({ x: r() * W, w: 60 + r() * 120, h: 34 + r() * 40 }));
        profile(ctx, (x) => {
          let y = base(x);
          for (const m of mesas) {
            const d = wrapD(x, m.x);
            if (d < m.w / 2) y = Math.min(y, 214 - m.h);
            else if (d < m.w / 2 + 22) y = Math.min(y, 214 - m.h * (1 - (d - m.w / 2) / 22));
          }
          return y;
        });
      },
      (ctx, r) => {
        const yAt = hills(r, 224, 8, [[2, 1], [5, 0.4]]);
        profile(ctx, yAt);
        for (let i = 0; i < 7; i++) {
          const x = r() * W;
          const h = 70 + r() * 60;
          tiled(x, h * 0.7, (q) => acacia(ctx, q, yAt(x) + 3, h));
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 238, 5, [[3, 1], [7, 0.4]]);
        profile(ctx, yAt);
        grass(ctx, r, yAt, 320, 16, 52);
      },
    ],
  },
  // Another world: a ringed planet over mesas, stone spires, boulders
  experimental: {
    glow: '#9fd8ff',
    draw: [
      (ctx, r) => {
        const px = r() * W;
        tiled(px, 110, (x) => {
          ctx.save();
          ctx.translate(x, 92);
          ctx.rotate(-0.22);
          ctx.lineWidth = 7;
          ctx.strokeStyle = SOLID;
          ctx.beginPath();
          ctx.ellipse(0, 0, 104, 22, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
          disc(ctx, 0, 0, 56);
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, 56, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = GLOW;
          disc(ctx, -12, -10, 56);
          ctx.fillStyle = SOLID;
          disc(ctx, 6, 6, 56);
          ctx.restore();
          ctx.beginPath();
          ctx.ellipse(0, 0, 104, 22, 0, 0, Math.PI);
          ctx.stroke();
          ctx.restore();
        });
        const base = hills(r, 216, 8);
        const mesas = Array.from({ length: 5 }, () => ({ x: r() * W, w: 40 + r() * 90, h: 30 + r() * 50 }));
        profile(ctx, (x) => {
          let y = base(x);
          for (const m of mesas) {
            const d = wrapD(x, m.x);
            if (d < m.w / 2) y = Math.min(y, 214 - m.h);
            else if (d < m.w / 2 + 12) y = Math.min(y, 214 - m.h * (1 - (d - m.w / 2) / 12));
          }
          return y;
        });
      },
      (ctx, r) => {
        const yAt = hills(r, 226, 10, [[2, 1], [5, 0.3]]);
        profile(ctx, yAt);
        for (let i = 0; i < 11; i++) {
          const x = r() * W;
          const h = 50 + r() * 110;
          const w = 10 + r() * 16;
          tiled(x, w, (q) => {
            const y = yAt(x) + 4;
            ctx.beginPath();
            ctx.moveTo(q - w, y);
            ctx.quadraticCurveTo(q - w * 0.4, y - h * 0.6, q - w * 0.3, y - h);
            ctx.arc(q, y - h, w * 0.3, Math.PI, 0);
            ctx.quadraticCurveTo(q + w * 0.4, y - h * 0.6, q + w, y);
            ctx.closePath();
            ctx.fill();
          });
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 240, 5, [[3, 1], [9, 0.3]]);
        profile(ctx, yAt);
        for (let i = 0; i < 18; i++) {
          const x = r() * W;
          const s = 8 + r() * 22;
          const tilt = (r() - 0.5) * 0.4;
          tiled(x, s * 1.4, (q) => {
            ctx.beginPath();
            ctx.ellipse(q, yAt(x) - s * 0.3, s * 1.3, s * 0.8, tilt, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        grass(ctx, r, yAt, 60, 6, 16);
      },
    ],
  },
  // High mountains: snowy peaks, forested slopes, drifts
  revival: {
    glow: '#dfeaff',
    draw: [
      (ctx, r) => {
        const yAt = peaks(r, 222, 7, 70, 160, 1.05);
        profile(ctx, yAt, 2);
        // Snow on the upper slopes
        const snowline = 222 - 92;
        const jag = waves(r, [[23, 1], [41, 0.5]]);
        ctx.fillStyle = GLOW;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 2) ctx.lineTo(x, yAt(x));
        for (let x = W; x >= 0; x -= 2) {
          const y = yAt(x);
          ctx.lineTo(x, y < snowline ? y + (snowline - y) * 0.55 + 4 + jag(x) * 4 : y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = SOLID;
      },
      (ctx, r) => {
        const yAt = peaks(r, 226, 5, 30, 70, 0.6);
        profile(ctx, yAt, 3);
        for (let i = 0; i < 90; i++) {
          const x = r() * W;
          const h = 18 + r() * 30;
          const sink = 6 + r() * 26;
          tiled(x, h * 0.3, (q) => pine(ctx, q, yAt(x) + sink, h));
        }
      },
      (ctx, r) => {
        const yAt = hills(r, 234, 9, [[2, 1], [5, 0.35]]);
        profile(ctx, yAt);
        ctx.fillStyle = GLOW;
        ctx.beginPath();
        ctx.moveTo(0, yAt(0));
        for (let x = 0; x <= W; x += 4) ctx.lineTo(x, yAt(x));
        for (let x = W; x >= 0; x -= 4) ctx.lineTo(x, yAt(x) + 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = SOLID;
        for (let i = 0; i < 12; i++) {
          const x = r() * W;
          const h = 30 + r() * 40;
          tiled(x, h * 0.3, (q) => pine(ctx, q, yAt(x) + 6, h));
        }
      },
    ],
  },
};

const SEEDS = { golden: 11, wartime: 23, silver: 37, bronze: 41, renaissance: 53, experimental: 67, revival: 79 };

function paint(land, layer, scale) {
  const c = document.createElement('canvas');
  c.width = W * scale;
  c.height = H * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = SOLID;
  ctx.strokeStyle = SOLID;
  LANDS[land].draw[layer](ctx, rng(SEEDS[land] * 7 + layer * 1013));
  // Soften the edges a little (down and up again): the shader cuts the shapes
  // out at half coverage and dissolves one land into the next through it.
  const small = document.createElement('canvas');
  small.width = (W * scale) / 2;
  small.height = (H * scale) / 2;
  small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
  const out = c.getContext('2d');
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.clearRect(0, 0, c.width, c.height);
  out.imageSmoothingEnabled = true;
  out.drawImage(small, 0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const frag = /* glsl */ `
  uniform sampler2D uA, uB;
  uniform float uMix, uV0, uRepeat, uOffset, uOpacity, uHaze, uRim;
  uniform vec3 uTint, uDark, uGlowA, uGlowB;
  varying vec2 vUv;
  ${NOISE}
  void main(){
    float v = (vUv.y - uV0) / (1.0 - uV0);
    vec2 tuv = vec2(vUv.x * uRepeat + uOffset, clamp(v, 0.002, 0.998));
    vec4 ta = texture2D(uA, tuv);
    vec4 tb = texture2D(uB, tuv);
    if (v < 0.0) { ta = vec4(0.0, 0.0, 0.0, 1.0); tb = ta; }
    // One land dissolves into the next with a noisy front.
    float m = 1.0;
    if (uMix < 1.0) {
      float n = vnoise(vec3(tuv * vec2(22.0, 5.5), 3.0));
      m = smoothstep(n - 0.12, n + 0.12, uMix * 1.24 - 0.12);
    }
    float a = mix(ta.a, tb.a, m);
    if (a < 0.5) discard;
    float h = clamp(v, 0.0, 1.0);
    vec3 col = mix(uDark, uTint * 0.6 + vec3(0.01, 0.012, 0.03), uHaze * (0.4 + 0.6 * h));
    col += uTint * (1.0 - smoothstep(0.5, 0.78, a)) * uRim;
    col = mix(col, mix(uGlowA, uGlowB, m), clamp(mix(ta.r, tb.r, m), 0.0, 1.0));
    gl_FragColor = vec4(col, smoothstep(0.5, 0.62, a) * uOpacity);
  }`;

export class Scenery {
  constructor({ mobile }) {
    this.scale = mobile ? 0.5 : 1;
    this.group = new THREE.Group();
    this.cache = new Map(); // land -> [far, mid, near] textures
    this.shown = null; // land fully shown, or fading out
    this.target = null; // land fading in
    this.mix = 1;
    this.opacity = 0;
    this.tint = new THREE.Color('#5b4bff');
    const geo = new THREE.PlaneGeometry(1, 1);
    this.layers = LAYERS.map((cfg, i) => {
      const uniforms = {
        uA: { value: null }, uB: { value: null }, uMix: { value: 1 },
        uV0: { value: 0.3 }, uRepeat: { value: 1 }, uOffset: { value: i * 0.37 },
        uOpacity: { value: 0 }, uHaze: { value: cfg.haze }, uRim: { value: cfg.rim },
        uTint: { value: this.tint }, uDark: { value: new THREE.Color('#03041a') },
        uGlowA: { value: new THREE.Color('#ffffff') }, uGlowB: { value: new THREE.Color('#ffffff') },
      };
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true }));
      mesh.renderOrder = -5; // after the sky, before stars and cards, so stars in front stay visible
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { cfg, mesh, u: uniforms };
    });
    this.group.visible = false;
  }

  textures(land) {
    let t = this.cache.get(land);
    if (!t) {
      t = [0, 1, 2].map((layer) => paint(land, layer, this.scale));
      this.cache.set(land, t);
    }
    // Keep at most three lands' worth of textures.
    this.cache.delete(land);
    this.cache.set(land, t);
    while (this.cache.size > 3) {
      const [old, texs] = this.cache.entries().next().value;
      if (old === this.shown || old === this.target) break;
      texs.forEach((x) => x.dispose());
      this.cache.delete(old);
    }
    return t;
  }

  // Paint a land ahead of time (for an idle moment).
  warm(land) {
    if (land && !this.cache.has(land)) this.textures(land);
  }

  setLand(land) {
    if (!land || land === this.target) return;
    if (!this.target) {
      this.shown = this.target = land;
      this.mix = 1;
    } else {
      this.shown = this.mix >= 0.5 ? this.target : this.shown;
      this.target = land;
      this.mix = 0;
    }
    const a = this.textures(this.shown);
    const b = this.textures(this.target);
    const glowA = new THREE.Color(LANDS[this.shown].glow);
    const glowB = new THREE.Color(LANDS[this.target].glow);
    this.layers.forEach((l, i) => {
      l.u.uA.value = a[i];
      l.u.uB.value = b[i];
      l.u.uGlowA.value.copy(glowA).multiplyScalar(1.6);
      l.u.uGlowB.value.copy(glowB).multiplyScalar(1.6);
    });
  }

  // origin: the camera's resting position; amount: 0 hidden .. 1 shown
  update({ origin, aspect, progress, amount, mouse, tint, dt }) {
    this.opacity = damp(this.opacity, amount, 3, dt);
    this.mix = Math.min(1, this.mix + dt * 0.9);
    if (tint) this.tint.lerp(tint, 1 - Math.exp(-2 * dt));
    this.group.visible = this.opacity > 0.01 && !!this.target;
    if (!this.group.visible) return;
    for (const { cfg, mesh, u } of this.layers) {
      const tileW = cfg.d * cfg.k * 1.1;
      const tileH = tileW / 4;
      const texBottom = origin.y - cfg.d * TAN20 * 0.98;
      const bottom = origin.y - cfg.d * TAN33;
      const height = texBottom + tileH - bottom;
      const width = 2 * cfg.d * TAN33 * Math.max(aspect, 0.4) * 1.05;
      mesh.scale.set(width, height, 1);
      mesh.position.set(origin.x, bottom + height / 2, origin.z - cfg.d);
      u.uV0.value = (texBottom - bottom) / height;
      u.uRepeat.value = width / tileW;
      u.uOffset.value = progress * cfg.drift + mouse.x * cfg.mouse + cfg.d * 0.013;
      u.uMix.value = this.mix;
      u.uOpacity.value = clamp(this.opacity, 0, 1);
      // Hills only hide the stars behind them once they are fully there.
      mesh.material.depthWrite = this.opacity > 0.97;
    }
  }
}
