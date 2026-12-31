// Every sound is synthesised here; no samples. If public/assets/audio/workshop.ogg exists it replaces the built-in music box.
export class AudioManager {
  constructor(settings) { this.s = settings; this.last = {}; this.ctx = null; this.belt = 0; }
  /** Browsers only allow sound after a gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.held) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createGain(); this.fx = c.createGain(); this.mus = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; this.fx.connect(this.master); this.mus.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
    const n = c.sampleRate * 1.5; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.apply(); this.motor(); this.music();
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.s.mute ? 0 : this.s.master, t, 0.03); this.fx.gain.setTargetAtTime(this.s.sfx, t, 0.03); this.mus.gain.setTargetAtTime(this.s.music * 0.5, t, 0.1); }
  hold(on) { this.held = on; if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  tone(f, { to = f, type = 'sine', dur = 0.15, vol = 0.2, at = 0, attack = 0.005, out = this.fx } = {}) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(f, { to = f, q = 1, dur = 0.2, vol = 0.2, at = 0, type = 'bandpass', attack = 0.01 } = {}) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(this.fx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  play(name, arg = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = GAP[name] ?? 0.04; if (now - (this.last[name] ?? -9) < gap) return; this.last[name] = now;
    SOUNDS[name]?.(this, arg);
  }
  motor() { const c = this.ctx, o = c.createOscillator(), n = c.createBufferSource(), f = c.createBiquadFilter(); this.beltGain = c.createGain(); this.beltGain.gain.value = 0; o.type = 'sawtooth'; o.frequency.value = 46; n.buffer = this.noise; n.loop = true; f.type = 'lowpass'; f.frequency.value = 230; const ng = c.createGain(); ng.gain.value = 0.5; n.connect(ng).connect(f); o.connect(f); f.connect(this.beltGain).connect(this.fx); o.start(); n.start(); }
  setBelt(on) { if (this.ctx && on !== this.belt) { this.belt = on; this.beltGain.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.12); } }
  async music() {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}assets/audio/workshop.ogg`), type = r.headers.get('content-type') || '';
      if (r.ok && !type.includes('html')) { const b = await this.ctx.decodeAudioData(await r.arrayBuffer()), s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.mus); s.start(); return; }
    } catch { /* fall through to the music box */ }
    // an original little waltz for music box and bass, varied a bit every time round
    const chords = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14], [0, 4, 7], [4, 7, 11], [5, 9, 14], [7, 11, 17]], beat = 0.36, hz = (n) => 261.63 * 2 ** (n / 12); let bar = 0, next = this.ctx.currentTime + 0.2;
    const tick = () => {
      while (next < this.ctx.currentTime + 0.9) {
        const ch = chords[bar % 8], at = next - this.ctx.currentTime, bell = (n, t, v) => { this.tone(hz(n + 12), { dur: 1.1, vol: v, at: at + t, out: this.mus }); this.tone(hz(n + 24) * 1.003, { dur: 0.5, vol: v * 0.35, at: at + t, out: this.mus }); };
        this.tone(hz(ch[0] - 24), { type: 'triangle', dur: 0.7, vol: 0.2, at, out: this.mus }); for (const k of [1, 2]) for (const n of [ch[1], ch[2]]) this.tone(hz(n - 12), { type: 'triangle', dur: 0.22, vol: 0.05, at: at + beat * k, out: this.mus });
        const v = Math.floor(bar / 8) % 3, line = [[2, 1, 2], [2, 0, 1], [1, 2, 0]][(bar + v) % 3]; if (bar % 16 !== 15) line.forEach((i, k) => { if (Math.random() < (k ? 0.75 : 1)) bell(ch[i] + (v === 2 && k === 2 ? 12 : 0), beat * k, 0.12); if (Math.random() < 0.22) bell(ch[(i + 1) % 3], beat * (k + 0.5), 0.07); });
        next += beat * 3; bar++;
      }
    };
    tick(); setInterval(() => this.ctx.state === 'running' && tick(), 300);
  }
}
const GAP = { thud: 0.12, scratch: 0.12, card: 0.06, rustle: 0.05, tape: 0.09, hover: 0.05, bounce: 0.16, warn: 0.3, coin: 0.03, chatter: 0.3, tick: 0.2, fold: 0.05 };
const SOUNDS = {
  hover: (a) => a.tone(900, { to: 1000, dur: 0.04, vol: 0.03 }), click: (a) => { a.tone(520, { to: 300, type: 'triangle', dur: 0.07, vol: 0.16 }); a.hiss(2600, { dur: 0.03, vol: 0.06 }); },
  bell: (a) => [0, 0.13].forEach((at) => { a.tone(1568, { dur: 0.6, vol: 0.1, at }); a.tone(3951, { dur: 0.3, vol: 0.04, at }); }),
  grab: (a) => a.hiss(700, { to: 1200, dur: 0.08, vol: 0.12 }), drop: (a) => { a.tone(150, { to: 70, dur: 0.11, vol: 0.28 }); a.hiss(500, { dur: 0.05, vol: 0.08 }); },
  tool: (a) => { a.tone(420, { to: 620, type: 'triangle', dur: 0.08, vol: 0.12 }); }, place: (a) => { a.tone(130, { to: 60, dur: 0.14, vol: 0.32 }); a.hiss(2400, { to: 1200, dur: 0.18, vol: 0.12 }); },
  fold: (a, i) => { a.hiss(1700 + i * 350, { to: 4200, dur: 0.17, vol: 0.2, q: 0.7 }); a.hiss(5200, { dur: 0.05, vol: 0.1, at: 0.13 }); }, rustle: (a) => { for (let i = 0; i < 3; i++) a.hiss(2500 + Math.random() * 2500, { dur: 0.05, vol: 0.07, at: i * 0.045 }); },
  tear: (a) => { for (let i = 0; i < 7; i++) a.hiss(900 + i * 420, { dur: 0.05, vol: 0.2, at: i * 0.028, q: 0.6 }); a.tone(220, { to: 90, type: 'sawtooth', dur: 0.2, vol: 0.06 }); },
  held: (a) => { a.tone(190, { to: 150, type: 'square', dur: 0.09, vol: 0.09 }); a.tone(1250, { dur: 0.12, vol: 0.06, at: 0.03 }); },
  tape: (a) => a.hiss(2100, { to: 3600, dur: 0.34, vol: 0.2, q: 3 }), cut: (a) => { a.hiss(6200, { dur: 0.045, vol: 0.26, type: 'highpass' }); a.tone(1500, { to: 500, type: 'square', dur: 0.04, vol: 0.05 }); },
  ribbon: (a) => a.hiss(1200, { to: 5000, dur: 0.25, vol: 0.1, q: 2 }), bow: (a) => { a.tone(420, { to: 980, dur: 0.13, vol: 0.2 }); a.tone(1320, { dur: 0.3, vol: 0.08, at: 0.09 }); },
  swoosh: (a) => a.hiss(500, { to: 2200, dur: 0.32, vol: 0.18, q: 0.8 }), coin: (a, i) => { a.tone(988 + i * 45, { type: 'square', dur: 0.06, vol: 0.05 }); a.tone(1319 + i * 60, { type: 'square', dur: 0.24, vol: 0.05, at: 0.055 }); },
  perfect: (a) => [0, 4, 7, 12].forEach((n, i) => a.tone(784 * 2 ** (n / 12), { dur: 0.35, vol: 0.08, at: i * 0.055 })), combo: (a, i) => [0, 5, 9].forEach((n, k) => a.tone(523 * 2 ** ((n + i * 2) / 12), { type: 'triangle', dur: 0.2, vol: 0.13, at: k * 0.06 })),
  comboLost: (a) => { a.tone(392, { to: 196, type: 'triangle', dur: 0.35, vol: 0.13 }); a.tone(311, { to: 150, type: 'triangle', dur: 0.4, vol: 0.1, at: 0.12 }); },
  buy: (a) => { a.hiss(5000, { dur: 0.06, vol: 0.12 }); [0, 7, 12].forEach((n, i) => a.tone(659 * 2 ** (n / 12), { dur: 0.3, vol: 0.12, at: 0.05 + i * 0.07 })); a.tone(110, { to: 80, dur: 0.18, vol: 0.2 }); }, deny: (a) => { a.tone(180, { type: 'square', dur: 0.08, vol: 0.07 }); a.tone(150, { type: 'square', dur: 0.12, vol: 0.07, at: 0.09 }); },
  secure: (a) => { a.hiss(3000, { dur: 0.05, vol: 0.2 }); a.tone(330, { to: 660, type: 'triangle', dur: 0.12, vol: 0.18, at: 0.02 }); }, wrong: (a) => a.tone(240, { to: 160, type: 'triangle', dur: 0.18, vol: 0.18 }), warn: (a) => a.tone(700, { to: 900, type: 'triangle', dur: 0.09, vol: 0.07 }),
  quota: (a) => [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => { a.tone(523 * 2 ** (n / 12), { type: 'triangle', dur: 0.35, vol: 0.15, at: i * 0.1 }); a.tone(1046 * 2 ** (n / 12), { dur: 0.5, vol: 0.05, at: i * 0.1 }); }), shiftEnd: (a) => [0, 0.5, 1].forEach((at) => { a.tone(392, { dur: 1.2, vol: 0.2, at }); a.tone(787, { dur: 0.8, vol: 0.08, at }); a.tone(1181, { dur: 0.6, vol: 0.05, at }); }),
  fail: (a) => [0, -2, -4, -7].forEach((n, i) => a.tone(330 * 2 ** (n / 12), { type: 'triangle', dur: 0.4, vol: 0.14, at: i * 0.2 })), hurry: (a) => [0, 0.2, 0.4].forEach((at) => a.tone(880, { type: 'square', dur: 0.09, vol: 0.06, at })), tock: (a) => a.tone(1100, { dur: 0.03, vol: 0.06 }),
  machine: (a) => { a.tone(90, { to: 60, type: 'square', dur: 0.07, vol: 0.07 }); a.hiss(1500, { dur: 0.05, vol: 0.07, at: 0.05 }); }, brake: (a) => { a.hiss(3200, { to: 1200, dur: 0.6, vol: 0.2, q: 9 }); a.tone(1400, { to: 700, type: 'sawtooth', dur: 0.5, vol: 0.04 }); }, thwump: (a) => { a.tone(140, { to: 50, dur: 0.18, vol: 0.35 }); a.hiss(800, { dur: 0.1, vol: 0.12 }); }, crack: (a) => { a.hiss(4800, { dur: 0.07, vol: 0.24 }); a.tone(2300, { to: 1400, dur: 0.08, vol: 0.08 }); }, event: (a) => [0, 3, 7].forEach((n, i) => a.tone(440 * 2 ** (n / 12), { type: 'triangle', dur: 0.25, vol: 0.12, at: i * 0.08 })), burst: (a) => { a.tone(120, { to: 420, type: 'sawtooth', dur: 0.16, vol: 0.12 }); a.hiss(900, { to: 4000, dur: 0.3, vol: 0.26 }); },
  thud: (a, f = 1) => { a.tone(120, { to: 55, dur: 0.1, vol: Math.min(0.26, 0.1 + f * 0.05) }); a.hiss(420, { dur: 0.04, vol: 0.06 }); }, ow: (a) => a.tone(620, { to: 340, type: 'triangle', dur: 0.16, vol: 0.13, at: 0.04 }),
  card: (a) => { a.hiss(620, { to: 1100, dur: 0.1, vol: 0.16, q: 1.2 }); a.tone(170, { to: 120, dur: 0.06, vol: 0.09 }); }, cardShut: (a) => { a.tone(150, { to: 82, dur: 0.11, vol: 0.24 }); a.hiss(900, { to: 500, dur: 0.09, vol: 0.18 }); },
  cardTear: (a) => { for (let i = 0; i < 9; i++) a.hiss(420 + Math.random() * 700, { dur: 0.06, vol: 0.26, at: i * 0.034, q: 0.9 }); a.tone(130, { to: 60, type: 'sawtooth', dur: 0.28, vol: 0.07 }); }, scratch: (a) => { for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) a.hiss(1500 + i * 380, { to: 900, dur: 0.045, vol: 0.13, at: k * 0.2 + i * 0.026, q: 2.4 }); },
  // cast
  hiss: (a) => { a.hiss(3600, { to: 5200, dur: 0.55, vol: 0.2, type: 'highpass', attack: 0.06 }); a.tone(420, { to: 640, type: 'sawtooth', dur: 0.35, vol: 0.035 }); }, purr: (a) => { for (let i = 0; i < 9; i++) a.tone(62, { to: 50, type: 'sawtooth', dur: 0.05, vol: 0.09, at: i * 0.06 }); a.tone(560, { to: 740, type: 'triangle', dur: 0.25, vol: 0.05 }); },
  honk: (a) => [0, 0.17].forEach((at) => { a.tone(330, { to: 250, type: 'sawtooth', dur: 0.15, vol: 0.13, at }); a.tone(495, { to: 370, type: 'square', dur: 0.13, vol: 0.05, at }); }), ribbit: (a) => { for (let i = 0; i < 5; i++) a.tone(170 + i * 22, { type: 'square', dur: 0.03, vol: 0.08, at: i * 0.036 }); },
  bounce: (a) => a.tone(170, { to: 75, dur: 0.12, vol: 0.24 }), tick: (a) => { a.tone(1900, { type: 'square', dur: 0.015, vol: 0.04 }); a.tone(1500, { type: 'square', dur: 0.015, vol: 0.04, at: 0.09 }); }, prick: (a) => a.tone(1400, { to: 2100, dur: 0.05, vol: 0.09 }),
  snip: (a) => [0, 0.09].forEach((at) => { a.hiss(4200, { dur: 0.03, vol: 0.2, at }); a.tone(900, { to: 500, type: 'square', dur: 0.03, vol: 0.05, at }); }), squeak: (a) => a.tone(1700, { to: 2600, dur: 0.11, vol: 0.09 }), puff: (a) => { a.hiss(400, { to: 1300, dur: 0.24, vol: 0.2 }); a.tone(180, { to: 420, dur: 0.22, vol: 0.12 }); },
  boing: (a) => { for (let i = 0; i < 6; i++) a.tone(260 + (i % 2) * 170, { to: 420 - (i % 2) * 150, type: 'triangle', dur: 0.075, vol: 0.15 - i * 0.02, at: i * 0.065 }); }, whoosh: (a) => a.hiss(300, { to: 1900, dur: 0.24, vol: 0.28, q: 0.6 }), whirr: (a) => a.tone(120, { to: 210, type: 'sawtooth', dur: 0.3, vol: 0.05 }), hum: (a) => { a.tone(74, { to: 98, type: 'sawtooth', dur: 0.5, vol: 0.09 }); a.tone(148, { to: 200, dur: 0.5, vol: 0.09 }); },
  chatter: (a) => { for (let i = 0; i < 6; i++) a.hiss(2800, { dur: 0.016, vol: 0.2, at: i * 0.05, q: 4 }); }, chitter: (a) => { for (let i = 0; i < 5; i++) a.tone(900 + Math.random() * 500, { to: 700, type: 'triangle', dur: 0.05, vol: 0.08, at: i * 0.06 }); }, munch: (a) => [0, 0.12, 0.24].forEach((at) => a.hiss(1100, { dur: 0.06, vol: 0.18, at, q: 1.5 })),
};
