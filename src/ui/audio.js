// Synthesized sound: a soft ambient pad, chimes when a new film comes into focus,
// and a pop for fireworks. No audio files are loaded.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = false;
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // Echo for sparkle
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.38;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(wet).connect(this.master);

    // Pad: a Dmaj9 voicing through a slowly breathing low-pass filter
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt).connect(filter.frequency);
    lfo.start();
    const pad = ctx.createGain();
    pad.gain.value = 0.05;
    filter.connect(pad).connect(this.master);
    pad.connect(this.delay);
    [146.83, 220, 277.18, 329.63, 369.99].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 12;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.22;
      o.connect(g).connect(filter);
      o.start();
    });
  }

  setOn(on) {
    this.on = on;
    if (on) this.start();
    if (!this.ctx) return;
    if (on && this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, t, 0.4);
  }

  chime(index = 0) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const base = 587.33; // D5
    [0, 1].forEach((k) => {
      const semis = PENTA[(index + k * 2) % PENTA.length];
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * Math.pow(2, semis / 12) * (k ? 2 : 1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + k * 0.07);
      g.gain.linearRampToValueAtTime(k ? 0.03 : 0.06, t + k * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.07 + 1.6);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.delay);
      o.start(t + k * 0.07);
      o.stop(t + 2);
    });
  }

  whoosh() {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = 1.2;
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + len * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  pop() {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    this.chime(Math.floor(Math.random() * 8));
  }
}
