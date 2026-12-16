import { clamp } from '../gl/glsl.js';

// Overlays (index, passport, proposal) scroll natively.
const inSheet = (el) => !!(el && el.closest && el.closest('.sheet'));

// Virtual scroll measured in "stops": 0 is the hero, 1..N are the films, N+1 is
// the stage. Wheel, touch and keys move a target; the view eases toward it and
// settles on the nearest stop when input pauses.
export class Scroll {
  constructor(max) {
    this.max = max;
    this.target = 0;
    this.current = 0;
    this.velocity = 0;
    this.enabled = false;
    this.lastInput = 0;
    this.touchY = null;
    this.touchX = null;
    this.listeners = new Set();

    window.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: true });
    window.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    window.addEventListener('touchend', () => this.onTouchEnd());
  }

  onWheel(e) {
    if (e.ctrlKey || inSheet(e.target)) return;
    e.preventDefault();
    if (!this.enabled) return;
    let d = e.deltaY || e.deltaX;
    if (e.deltaMode === 1) d *= 32;
    if (e.deltaMode === 2) d *= window.innerHeight;
    d = clamp(d, -120, 120);
    this.target = clamp(this.target + d * 0.0042, 0, this.max);
    this.lastInput = performance.now();
  }

  onTouchStart(e) {
    if (e.target.closest('button, a, input, textarea, label') || inSheet(e.target)) return;
    this.touchY = e.touches[0].clientY;
    this.touchX = e.touches[0].clientX;
  }

  onTouchMove(e) {
    if (this.touchY == null) return;
    e.preventDefault();
    if (!this.enabled) return;
    const y = e.touches[0].clientY;
    const x = e.touches[0].clientX;
    const dy = this.touchY - y;
    const dx = this.touchX - x;
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    this.target = clamp(this.target + d * 0.009, 0, this.max);
    this.touchY = y;
    this.touchX = x;
    this.lastInput = performance.now();
  }

  onTouchEnd() {
    this.touchY = null;
    this.touchX = null;
  }

  goTo(stop) {
    this.target = clamp(Math.round(stop), 0, this.max);
    this.lastInput = 0;
  }

  step(dir) {
    this.goTo(Math.round(this.target) + dir);
  }

  update(dt) {
    const idle = performance.now() - this.lastInput > 180;
    if (idle) {
      const snap = Math.round(this.target);
      this.target += (snap - this.target) * (1 - Math.exp(-8 * dt));
      if (Math.abs(snap - this.target) < 0.001) this.target = snap;
    }
    const prev = this.current;
    const dist = Math.abs(this.target - this.current);
    const rate = dist > 3 ? 2.2 : 3.6; // long jumps travel a little slower
    this.current += (this.target - this.current) * (1 - Math.exp(-rate * dt));
    if (Math.abs(this.target - this.current) < 0.0004) this.current = this.target;
    this.velocity = dt > 0 ? (this.current - prev) / dt : 0;
    return this.current;
  }
}
