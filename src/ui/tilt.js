// Cards in the sheets lean toward the pointer, with a soft glare that follows
// it: poster tiles, passport stamps, programme and studio cards. Mouse and pen
// only, and never with reduced motion. CSS does the drawing (see "3D tilt").
const HOSTS = '.tile, .stamp, .pg-card, .st-studios .pp-cards li';
const MAX = { tile: 11, stamp: 13, card: 4 };

export function initTilt() {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = null;
  let pending = null;
  let raf = 0;

  const release = () => {
    if (!current) return;
    current.classList.remove('is-tilting');
    current.style.removeProperty('--rx');
    current.style.removeProperty('--ry');
    current = null;
  };

  const apply = () => {
    raf = 0;
    const e = pending;
    if (!e || !current) return;
    const r = current.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    const py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    const max = current.classList.contains('tile-art') ? MAX.tile : current.classList.contains('stamp') ? MAX.stamp : MAX.card;
    current.style.setProperty('--ry', `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
    current.style.setProperty('--rx', `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
    current.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    current.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    current.classList.add('is-tilting');
  };

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || motion.matches) { release(); return; }
    const host = e.target.closest ? e.target.closest(HOSTS) : null;
    const el = host && host.classList.contains('tile') ? host.querySelector('.tile-art') : host;
    if (el !== current) { release(); current = el; }
    if (!el) return;
    pending = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) release(); });
  // Opening another sheet or scrolling the page away leaves nothing tilted.
  document.addEventListener('scroll', release, { capture: true, passive: true });
}
