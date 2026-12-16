// A ring-and-dot cursor with a stardust trail. Only on fine pointers.
export class Cursor {
  constructor() {
    this.enabled = window.matchMedia('(pointer: fine)').matches;
    if (!this.enabled) return;
    document.documentElement.classList.add('has-cursor');
    this.dot = Object.assign(document.createElement('div'), { className: 'cursor-dot' });
    this.ring = Object.assign(document.createElement('div'), { className: 'cursor-ring' });
    this.label = Object.assign(document.createElement('span'), { className: 'cursor-label' });
    this.ring.appendChild(this.label);
    this.canvas = Object.assign(document.createElement('canvas'), { className: 'cursor-trail' });
    document.body.append(this.canvas, this.ring, this.dot);
    this.ctx = this.canvas.getContext('2d');
    this.x = this.y = this.rx = this.ry = -100;
    this.sparks = [];
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => {
      const dx = e.clientX - this.x;
      const dy = e.clientY - this.y;
      this.x = e.clientX;
      this.y = e.clientY;
      const sp = Math.hypot(dx, dy);
      if (!this.reduced && sp > 2 && this.sparks.length < 160) {
        const n = Math.min(3, Math.floor(sp / 12) + 1);
        for (let i = 0; i < n; i++) {
          this.sparks.push({
            x: this.x, y: this.y,
            vx: (Math.random() - 0.5) * 0.6 - dx * 0.02, vy: (Math.random() - 0.5) * 0.6 + 0.3,
            life: 1, size: 2 + Math.random() * 4, hue: Math.random(),
          });
        }
      }
    });
    document.addEventListener('pointerover', (e) => {
      if (e.target.closest('button, a')) this.ring.classList.add('is-link');
    });
    document.addEventListener('pointerout', (e) => {
      if (e.target.closest('button, a')) this.ring.classList.remove('is-link');
    });
    window.addEventListener('pointerdown', () => this.ring.classList.add('is-down'));
    window.addEventListener('pointerup', () => this.ring.classList.remove('is-down'));
  }

  resize() {
    const pr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = window.innerWidth * pr;
    this.canvas.height = window.innerHeight * pr;
    this.ctx.setTransform(pr, 0, 0, pr, 0, 0);
  }

  setLabel(text) {
    if (!this.enabled) return;
    this.label.textContent = text || '';
    this.ring.classList.toggle('has-label', !!text);
  }

  update() {
    if (!this.enabled) return;
    this.rx += (this.x - this.rx) * 0.18;
    this.ry += (this.y - this.ry) * 0.18;
    this.dot.style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
    this.ring.style.transform = `translate3d(${this.rx}px, ${this.ry}px, 0)`;
    const c = this.ctx;
    c.clearRect(0, 0, window.innerWidth, window.innerHeight);
    c.globalCompositeOperation = 'lighter';
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx; s.y += s.vy; s.life -= 0.022;
      if (s.life <= 0) { this.sparks.splice(i, 1); continue; }
      const r = s.size * s.life;
      c.fillStyle = s.hue < 0.6 ? `rgba(247,217,139,${s.life})` : s.hue < 0.85 ? `rgba(255,255,255,${s.life})` : `rgba(255,126,182,${s.life})`;
      c.beginPath();
      c.moveTo(s.x, s.y - r);
      c.quadraticCurveTo(s.x, s.y, s.x + r, s.y);
      c.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
      c.quadraticCurveTo(s.x, s.y, s.x - r, s.y);
      c.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
      c.fill();
    }
  }
}
