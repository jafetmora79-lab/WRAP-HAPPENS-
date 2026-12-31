// Every sound is synthesised here; no samples. If public/assets/audio/workshop.ogg exists it replaces the built-in band.
export class AudioManager {
  constructor(settings) { this.s = settings; this.last = {}; this.ctx = null; this.belt = 0; this.m = { heat: 0, night: 1, progress: 0 }; }
  /** heat: 0 menus, 0.5 the lesson, 1 a shift, 2 the last thirty seconds, 3 the last ten. */
  mood(m) { Object.assign(this.m, m); }
  /** How fast the band plays right now, against the carol's own speed. */
  get pace() { const { heat, night, progress } = this.m; return heat >= 3 ? 1.62 : heat >= 2 ? 1.46 : heat >= 1 ? 1.06 + Math.min(6, night) * 0.022 + progress * 0.1 : heat ? 0.94 : 0.8; }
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
  hiss(f, { to = f, q = 1, dur = 0.2, vol = 0.2, at = 0, type = 'bandpass', attack = 0.01, out = this.fx } = {}) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  play(name, arg = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = GAP[name] ?? 0.04; if (now - (this.last[name] ?? -9) < gap) return; this.last[name] = now;
    SOUNDS[name]?.(this, arg);
  }
  motor() { const c = this.ctx, o = c.createOscillator(), n = c.createBufferSource(), f = c.createBiquadFilter(); this.beltGain = c.createGain(); this.beltGain.gain.value = 0; o.type = 'sawtooth'; o.frequency.value = 46; n.buffer = this.noise; n.loop = true; f.type = 'lowpass'; f.frequency.value = 230; const ng = c.createGain(); ng.gain.value = 0.5; n.connect(ng).connect(f); o.connect(f); f.connect(this.beltGain).connect(this.fx); o.start(); n.start(); }
  setBelt(on) { if (this.ctx && on !== this.belt) { this.belt = on; this.beltGain.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.12); } }
  /** Our own arrangements of old carols everybody knows, all long in the public domain. Sleigh bells, glockenspiel, plucked
   *  strings, a warm pad and an upright bass, played live by the browser; the tunes take turns. */
  async music() {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}assets/audio/workshop.ogg`), type = r.headers.get('content-type') || '';
      if (r.ok && !type.includes('html')) { const b = await this.ctx.decodeAudioData(await r.arrayBuffer()), s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.mus); s.start(); return; }
    } catch { /* no recording: the band plays */ }
    const c = this.ctx, hall = c.createConvolver(), wet = c.createGain(), n = c.sampleRate * 1.6, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } hall.buffer = ir; wet.gain.value = 0.22; this.band = c.createGain(); this.band.connect(this.mus); this.band.connect(hall); hall.connect(wet).connect(this.mus);
    let song = 0, bar = 0, next = c.currentTime + 0.25, S = SONGS[0];
    const tick = () => { while (next < c.currentTime + 0.45) { const V = { ...S, bpm: S.bpm * this.pace }; this.bar(V, bar, next - c.currentTime, this.m.heat, this.m); next += (S.beats * 60) / V.bpm; if (++bar >= S.bars.length * 2) { bar = 0; S = SONGS[++song % SONGS.length]; if (this.m.heat < 1) next += 0.5; } } };
    tick(); setInterval(() => { if (c.state !== 'running') return; if (next < c.currentTime) next = c.currentTime + 0.1; tick(); }, 120);
  }
  /** One bar of a song: [chord, 'note:beats ...']. The second time round the tune goes up to the bells and the strings answer. */
  bar(S, i, at, heat = 0, mood = {}) {
    const [chord, line] = S.bars[i % S.bars.length], beat = 60 / S.bpm, again = i >= S.bars.length, o = this.band, key = heat >= 3 ? 3 : heat >= 2 ? 2 : 0, hz = (m) => 440 * 2 ** ((m + key - 69) / 12), root = CHORDS[chord][0], tri = CHORDS[chord].slice(1);
    const pluck = (m, t, v, d = 0.5) => { this.tone(hz(m), { type: 'triangle', dur: d, vol: v, at: at + t, out: o }); this.tone(hz(m) * 2, { dur: d * 0.4, vol: v * 0.3, at: at + t, out: o }); };
    const bell = (m, t, v) => { this.tone(hz(m), { dur: 1.3, vol: v, at: at + t, attack: 0.002, out: o }); this.tone(hz(m) * 2.76, { dur: 0.35, vol: v * 0.22, at: at + t, attack: 0.002, out: o }); this.tone(hz(m) * 4.07, { dur: 0.16, vol: v * 0.12, at: at + t, attack: 0.002, out: o }); };
    let t = 0; for (const w of line.split(' ')) { const [p, len] = w.split(':'), L = +len; if (p !== '-') { const m = NOTE(p); bell(m + 12, t * beat, again ? 0.15 : 0.11); if (!again) pluck(m, t * beat, 0.13, Math.min(1.2, L * beat * 1.1)); else if (L >= 1) pluck(m - 3 - (tri.includes((m - 4) % 12) ? 1 : 0), t * beat, 0.05, L * beat); } t += L; }
    for (let b = 0; b < S.beats; b++) {
      const strong = b === 0 || (S.beats === 4 && b === 2); if (strong) { const m = 36 + ((root + (b ? 7 : 0)) % 12); this.tone(hz(m), { type: 'triangle', dur: beat * 1.5, vol: 0.24, at: at + b * beat, out: o }); this.tone(hz(m) * 2, { dur: beat * 0.8, vol: 0.07, at: at + b * beat, out: o }); } else for (const q of tri) pluck(60 + q, b * beat, 0.035, 0.22);
      // sleigh bells: a bright shake on the beat, a lighter one between
      for (const [d, v] of [[0, strong ? 0.05 : 0.036], [0.5, 0.02]]) { this.hiss(8200, { dur: 0.09, vol: v, at: at + (b + d) * beat, type: 'highpass', q: 0.8, out: o }); this.tone(5200 + (b % 2) * 340, { dur: 0.07, vol: v * 0.16, at: at + (b + d) * beat, out: o }); }
    }
    for (const q of tri) this.tone(hz(60 + q), { dur: S.beats * beat * 1.05, vol: 0.022, at, attack: 0.25, out: o });
    if (heat >= 1) this.drive(S, i, at, beat, root, tri, hz, heat, mood);
  }
}
/** What turns a carol into a rush job: stamping boots, a galloping bass, sawing fiddles, brass stabs; then a clock, a siren and a drum roll. */
AudioManager.prototype.drive = function (S, i, at, beat, root, tri, hz, heat, { night = 1, progress = 0 }) {
  const o = this.band, n = S.beats, rush = heat >= 2, k = Math.min(1, 0.45 + night * 0.07 + progress * 0.25) * (rush ? 1.15 : 1), low = 36 + (root % 12);
  const kick = (t, v) => { this.tone(150, { to: 44, dur: 0.13, vol: v, at: at + t, attack: 0.002, out: o }); this.hiss(1800, { dur: 0.012, vol: v * 0.3, at: at + t, attack: 0.001, out: o }); };
  const snare = (t, v) => { this.hiss(2300, { dur: 0.1, vol: v, at: at + t, q: 0.7, attack: 0.001, out: o }); this.tone(210, { to: 150, dur: 0.06, vol: v * 0.5, at: at + t, out: o }); };
  for (let b = 0; b < n; b++) {
    const t = b * beat; kick(t, 0.3 * k); if (rush) kick(t + beat / 2, 0.2 * k); if (n === 4 ? b % 2 : b) snare(t, 0.13 * k); if (night > 2 || rush) snare(t + beat * 0.75, 0.05 * k);
    // bass gallops in eighths, octave on the way up
    for (const h of [0, 0.5]) this.tone(hz(low + (h ? 12 : 0)), { type: 'sawtooth', dur: beat * 0.34, vol: 0.055 * k, at: at + t + h * beat, attack: 0.004, out: o });
    // fiddles saw through the chord in sixteenths, climbing as the bell comes nearer
    if (night > 1 || progress > 0.3 || rush) for (let q = 0; q < 4; q++) { const m = 60 + tri[(q + b * 4 + (i % 2)) % 3] + (rush && q % 2 ? 12 : 0); this.tone(hz(m), { type: 'sawtooth', dur: beat * 0.17, vol: (q ? 0.016 : 0.026) * k, at: at + t + (q / 4) * beat, attack: 0.006, out: o }); }
    if (rush) { // woodblock clock on every eighth
      for (const h of [0, 0.5]) { this.tone(h ? 1500 : 2050, { dur: 0.035, vol: 0.1, at: at + t + h * beat, attack: 0.001, out: o }); this.hiss(h ? 2600 : 3400, { dur: 0.02, vol: 0.09, at: at + t + h * beat, q: 5, attack: 0.001, out: o }); }
    }
  }
  // brass: short stabs that push into the next bar
  const stabs = rush ? [0, 1.5, 3] : i % 2 ? [n - 1, n - 0.5] : [0]; for (const s of stabs) if (s < n) for (const q of tri) this.tone(hz(60 + q), { type: 'sawtooth', dur: 0.12, vol: 0.024 * k, at: at + s * beat, attack: 0.008, out: o });
  if (rush) { // factory siren sliding between two sour notes, and a roll into every other bar
    const L = (n * beat) / 2; for (const h of [0, 1]) this.tone(hz(h ? 76 : 70), { to: hz(h ? 70 : 76), type: 'triangle', dur: L, vol: heat >= 3 ? 0.055 : 0.032, at: at + h * L, attack: 0.03, out: o });
    const roll = heat >= 3 ? n * 4 : i % 2 ? 6 : 0; for (let r = 0; r < roll; r++) this.hiss(1900, { dur: 0.045, vol: 0.03 + (r / roll) * 0.06, at: at + n * beat - (roll - r) * (beat / 4), q: 0.8, attack: 0.001, out: o });
  }
};
const NOTE = (p) => { const m = /^([A-G])(#|b)?(\d)$/.exec(p); return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] ? -1 : 0); };
const CHORDS = { G: [7, 7, 11, 14], C: [0, 4, 7, 12], D: [2, 6, 9, 14], D7: [2, 6, 9, 12], A: [9, 4, 9, 13], Em: [4, 4, 7, 11], Am: [9, 4, 9, 12], B: [11, 6, 11, 15], F: [5, 5, 9, 12], G7: [7, 7, 11, 17] };
const SONGS = [
  { bpm: 176, beats: 4, bars: [   // Jingle Bells (J. Pierpont, 1857), verse and chorus
    ['G', 'D4:1 B4:1 A4:1 G4:1'], ['G', 'D4:3 D4:.5 D4:.5'], ['G', 'D4:1 B4:1 A4:1 G4:1'], ['C', 'E4:4'], ['C', 'E4:1 C5:1 B4:1 A4:1'], ['D7', 'F#4:4'], ['D7', 'D5:1 D5:1 C5:1 A4:1'], ['G', 'B4:4'],
    ['G', 'D4:1 B4:1 A4:1 G4:1'], ['G', 'D4:4'], ['G', 'D4:1 B4:1 A4:1 G4:1'], ['C', 'E4:3 E4:1'], ['C', 'E4:1 C5:1 B4:1 A4:1'], ['D7', 'D5:1 D5:1 D5:1 D5:1'], ['D7', 'E5:1 D5:1 C5:1 A4:1'], ['G', 'G4:2 D5:2'],
    ['G', 'B4:1 B4:1 B4:2'], ['G', 'B4:1 B4:1 B4:2'], ['G', 'B4:1 D5:1 G4:1.5 A4:.5'], ['G', 'B4:4'], ['C', 'C5:1 C5:1 C5:1.5 C5:.5'], ['G', 'C5:1 B4:1 B4:1 B4:.5 B4:.5'], ['A', 'B4:1 A4:1 A4:1 B4:1'], ['D', 'A4:2 D5:2'],
    ['G', 'B4:1 B4:1 B4:2'], ['G', 'B4:1 B4:1 B4:2'], ['G', 'B4:1 D5:1 G4:1.5 A4:.5'], ['G', 'B4:4'], ['C', 'C5:1 C5:1 C5:1.5 C5:.5'], ['G', 'C5:1 B4:1 B4:1 B4:.5 B4:.5'], ['D7', 'D5:1 D5:1 C5:1 A4:1'], ['G', 'G4:4']] },
  { bpm: 162, beats: 3, bars: [   // We Wish You a Merry Christmas (English, traditional); the upbeat sits at the end of the bar before
    ['G', '-:2 D4:1'], ['G', 'G4:1 G4:.5 A4:.5 G4:.5 F#4:.5'], ['C', 'E4:1 E4:1 E4:1'], ['A', 'A4:1 A4:.5 B4:.5 A4:.5 G4:.5'], ['D', 'F#4:1 D4:1 D4:1'], ['B', 'B4:1 B4:.5 C5:.5 B4:.5 A4:.5'], ['Em', 'G4:1 E4:1 D4:.5 D4:.5'], ['C', 'E4:1 A4:1 F#4:1'], ['G', 'G4:2 D4:1'],
    ['G', 'G4:1 G4:1 G4:1'], ['D', 'F#4:2 F#4:1'], ['A', 'G4:1 F#4:1 E4:1'], ['D', 'D4:2 A4:1'], ['B', 'B4:1 A4:1 G4:1'], ['D', 'D5:1 D4:1 D4:.5 D4:.5'], ['C', 'E4:1 A4:1 F#4:1'], ['G', 'G4:3']] },
  { bpm: 168, beats: 4, bars: [   // Deck the Halls (Welsh, 16th century)
    ['C', 'G5:1.5 F5:.5 E5:1 D5:1'], ['C', 'C5:1 D5:1 E5:1 C5:1'], ['G', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5'], ['C', 'C5:1 B4:1 C5:2'], ['C', 'G5:1.5 F5:.5 E5:1 D5:1'], ['C', 'C5:1 D5:1 E5:1 C5:1'], ['G', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5'], ['C', 'C5:1 B4:1 C5:2'],
    ['G7', 'D5:1.5 E5:.5 F5:1 D5:1'], ['C', 'E5:1.5 F5:.5 G5:1 D5:1'], ['C', 'E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1'], ['G', 'B5:1 A5:1 G5:2'], ['C', 'G5:1.5 F5:.5 E5:1 D5:1'], ['C', 'C5:1 D5:1 E5:1 C5:1'], ['F', 'A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5'], ['C', 'E5:1 D5:1 C5:2']] },
];
/** Paper is a crowd of tiny crackles, not one hiss: n of them, scattered over dur, sliding from f to g. */
const crinkle = (a, n, dur, f, g, vol) => { for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n; a.hiss((f + (g - f) * u) * (0.7 + Math.random() * 0.7), { dur: 0.012 + Math.random() * 0.026, vol: vol * (0.35 + Math.random() * 0.65) * (1 - u * 0.3), at: u * dur, q: 1.4 + Math.random() * 3, attack: 0.001 }); } };
const GAP = { thud: 0.12, scratch: 0.12, card: 0.06, rustle: 0.05, tape: 0.05, stick: 0.05, hover: 0.05, slide: 0.06, bounce: 0.16, warn: 0.3, coin: 0.03, chatter: 0.3, tick: 0.2, fold: 0.05 };
const SOUNDS = {
  slide: (a) => { a.hiss(2100, { to: 3300, dur: 0.09, vol: 0.075, q: 0.7, attack: 0.025 }); a.hiss(5200, { dur: 0.03, vol: 0.02, at: 0.05 }); }, tap: (a) => { a.tone(240, { to: 120, type: 'triangle', dur: 0.06, vol: 0.24 }); a.hiss(1500, { dur: 0.025, vol: 0.14, q: 1.2 }); a.hiss(3800, { to: 2600, dur: 0.05, vol: 0.04, at: 0.03 }); },
  hover: (a) => a.tone(900, { to: 1000, dur: 0.04, vol: 0.03 }), click: (a) => { a.tone(520, { to: 300, type: 'triangle', dur: 0.07, vol: 0.16 }); a.hiss(2600, { dur: 0.03, vol: 0.06 }); },
  bell: (a) => [0, 0.13].forEach((at) => { a.tone(1568, { dur: 0.6, vol: 0.1, at }); a.tone(3951, { dur: 0.3, vol: 0.04, at }); }),
  grab: (a) => a.hiss(700, { to: 1200, dur: 0.08, vol: 0.12 }), drop: (a) => { a.tone(150, { to: 70, dur: 0.11, vol: 0.28 }); a.hiss(500, { dur: 0.05, vol: 0.08 }); },
  tool: (a) => { a.tone(420, { to: 620, type: 'triangle', dur: 0.08, vol: 0.12 }); }, place: (a) => { a.tone(130, { to: 60, dur: 0.14, vol: 0.32 }); crinkle(a, 10, 0.18, 3000, 1500, 0.14); },
  // a sheet swept over, creased with a thumb and patted flat; each fold of a parcel a step higher than the last
  fold: (a, i) => { a.hiss(1300 + i * 220, { to: 3600, dur: 0.2, vol: 0.13, q: 0.6, attack: 0.05 }); crinkle(a, 12, 0.2, 2400, 5200, 0.42); a.hiss(3400, { to: 6400, dur: 0.12, vol: 0.13, q: 1.6, at: 0.19, attack: 0.03 }); a.tone(210 + i * 18, { to: 95, dur: 0.09, vol: 0.22, at: 0.3 }); a.tone(784 * [1, 1.125, 1.25, 1.5][i % 4], { dur: 0.28, vol: 0.045, at: 0.3 }); },
  rustle: (a) => { crinkle(a, 9, 0.14, 2200, 4600, 0.42); a.hiss(1500, { to: 2300, dur: 0.12, vol: 0.13, q: 0.6, attack: 0.04 }); },
  tear: (a) => { for (let i = 0; i < 7; i++) a.hiss(900 + i * 420, { dur: 0.05, vol: 0.2, at: i * 0.028, q: 0.6 }); a.tone(220, { to: 90, type: 'sawtooth', dur: 0.2, vol: 0.06 }); },
  held: (a) => { a.tone(190, { to: 150, type: 'square', dur: 0.09, vol: 0.09 }); a.tone(1250, { dur: 0.12, vol: 0.06, at: 0.03 }); },
  // peeling off the roll: a fast ratchet of sticky little snaps, rising as it comes
  tape: (a) => { const f = 1500 + Math.random() * 500; for (let i = 0; i < 9; i++) a.hiss(f + i * 190, { dur: 0.018, vol: 0.5, at: i * 0.013, q: 2.2, attack: 0.001 }); a.hiss(f * 1.3, { to: f * 2.2, dur: 0.13, vol: 0.22, q: 1.4 }); },
  stick: (a) => { a.tone(320, { to: 150, dur: 0.07, vol: 0.24 }); a.hiss(2600, { to: 1200, dur: 0.05, vol: 0.16, attack: 0.002 }); a.tone(1175, { dur: 0.16, vol: 0.05, at: 0.02 }); },
  cut: (a) => { a.hiss(5200, { dur: 0.03, vol: 0.3, type: 'highpass', attack: 0.001 }); a.hiss(3000, { to: 7000, dur: 0.06, vol: 0.14, at: 0.02 }); a.tone(260, { to: 120, dur: 0.08, vol: 0.2, at: 0.05 }); [1047, 1568].forEach((f, i) => a.tone(f, { dur: 0.3, vol: 0.05, at: 0.07 + i * 0.05 })); },
  // satin drawn over paper, then the knot pulled tight
  slice: (a) => { a.hiss(1800, { to: 5200, dur: 0.24, vol: 0.34, q: 0.9, attack: 0.02 }); for (let i = 0; i < 7; i++) a.hiss(3600 + i * 260, { dur: 0.014, vol: 0.2, at: i * 0.028, q: 2 }); a.tone(420, { to: 210, dur: 0.06, vol: 0.12, at: 0.22 }); },
  cinch: (a) => { a.hiss(2400, { to: 900, dur: 0.09, vol: 0.24, q: 1.6 }); a.tone(240, { to: 130, dur: 0.1, vol: 0.18, at: 0.05 }); a.tone(1319, { dur: 0.22, vol: 0.045, at: 0.08 }); },
  ribbon: (a) => { a.hiss(900, { to: 4200, dur: 0.32, vol: 0.3, q: 1.1, attack: 0.08 }); a.hiss(5200, { to: 2600, dur: 0.2, vol: 0.2, q: 3, at: 0.2, attack: 0.05 }); },
  bow: (a) => { a.hiss(1400, { to: 3800, dur: 0.1, vol: 0.14, q: 1.4 }); a.tone(300, { to: 620, dur: 0.1, vol: 0.18, at: 0.06 }); a.tone(180, { to: 90, dur: 0.1, vol: 0.2, at: 0.13 }); [1047, 1319, 1568, 2093].forEach((f, i) => { a.tone(f, { dur: 0.55, vol: 0.06, at: 0.15 + i * 0.055, attack: 0.002 }); a.tone(f * 2.76, { dur: 0.14, vol: 0.014, at: 0.15 + i * 0.055, attack: 0.002 }); }); },
  swoosh: (a) => a.hiss(500, { to: 2200, dur: 0.32, vol: 0.18, q: 0.8 }), coin: (a, i) => { a.tone(988 + i * 45, { type: 'square', dur: 0.06, vol: 0.05 }); a.tone(1319 + i * 60, { type: 'square', dur: 0.24, vol: 0.05, at: 0.055 }); },
  perfect: (a) => [0, 4, 7, 12].forEach((n, i) => a.tone(784 * 2 ** (n / 12), { dur: 0.35, vol: 0.08, at: i * 0.055 })), combo: (a, i) => [0, 5, 9].forEach((n, k) => a.tone(523 * 2 ** ((n + i * 2) / 12), { type: 'triangle', dur: 0.2, vol: 0.13, at: k * 0.06 })),
  comboLost: (a) => { a.tone(392, { to: 196, type: 'triangle', dur: 0.35, vol: 0.13 }); a.tone(311, { to: 150, type: 'triangle', dur: 0.4, vol: 0.1, at: 0.12 }); },
  buy: (a) => { a.hiss(5000, { dur: 0.06, vol: 0.12 }); [0, 7, 12].forEach((n, i) => a.tone(659 * 2 ** (n / 12), { dur: 0.3, vol: 0.12, at: 0.05 + i * 0.07 })); a.tone(110, { to: 80, dur: 0.18, vol: 0.2 }); }, deny: (a) => { a.tone(180, { type: 'square', dur: 0.08, vol: 0.07 }); a.tone(150, { type: 'square', dur: 0.12, vol: 0.07, at: 0.09 }); },
  secure: (a) => { a.hiss(3000, { dur: 0.05, vol: 0.2 }); a.tone(330, { to: 660, type: 'triangle', dur: 0.12, vol: 0.18, at: 0.02 }); }, wrong: (a) => a.tone(240, { to: 160, type: 'triangle', dur: 0.18, vol: 0.18 }), warn: (a) => a.tone(700, { to: 900, type: 'triangle', dur: 0.09, vol: 0.07 }),
  quota: (a) => [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => { a.tone(523 * 2 ** (n / 12), { type: 'triangle', dur: 0.35, vol: 0.15, at: i * 0.1 }); a.tone(1046 * 2 ** (n / 12), { dur: 0.5, vol: 0.05, at: i * 0.1 }); }), shiftEnd: (a) => [0, 0.5, 1].forEach((at) => { a.tone(392, { dur: 1.2, vol: 0.2, at }); a.tone(787, { dur: 0.8, vol: 0.08, at }); a.tone(1181, { dur: 0.6, vol: 0.05, at }); }),
  fail: (a) => [0, -2, -4, -7].forEach((n, i) => a.tone(330 * 2 ** (n / 12), { type: 'triangle', dur: 0.4, vol: 0.14, at: i * 0.2 })), hurry: (a) => { [0, 0.16, 0.32, 0.48, 0.64, 0.8].forEach((at, i) => { a.tone(i % 2 ? 1180 : 940, { type: 'square', dur: 0.12, vol: 0.07, at }); a.tone(i % 2 ? 2360 : 1880, { dur: 0.1, vol: 0.05, at }); }); a.tone(90, { to: 40, dur: 0.5, vol: 0.35 }); }, tock: (a) => { a.tone(1250, { dur: 0.05, vol: 0.14 }); a.tone(70, { to: 45, dur: 0.16, vol: 0.3 }); },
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
  topple: (a) => { a.tone(120, { to: 45, dur: 0.22, vol: 0.4 }); [0, 0.06, 0.13, 0.22].forEach((at, i) => { a.tone(900 - i * 130, { to: 500, type: 'square', dur: 0.05, vol: 0.05, at }); a.hiss(2400, { dur: 0.05, vol: 0.14, at, q: 5 }); }); },
  unplug: (a) => { a.hiss(3000, { dur: 0.03, vol: 0.25, q: 4 }); [0.03, 0.12].forEach((at) => a.tone(520, { to: 1300, type: 'triangle', dur: 0.08, vol: 0.18, at })); a.tone(700, { to: 60, type: 'sawtooth', dur: 0.7, vol: 0.09, at: 0.16 }); },
  buckle: (a) => { a.hiss(700, { to: 1600, dur: 0.16, vol: 0.16, q: 2 }); [0.17, 0.23].forEach((at, i) => { a.hiss(4200, { dur: 0.025, vol: 0.3, at, q: 6 }); a.tone(1500 + i * 500, { type: 'square', dur: 0.03, vol: 0.05, at }); }); },
  snap: (a) => { [0, 0.08, 0.16].forEach((at, i) => { a.tone(260 + i * 60, { to: 120, type: 'triangle', dur: 0.13, vol: 0.22, at }); a.hiss(2600, { dur: 0.03, vol: 0.25, at, q: 3 }); }); },
  punch: (a) => { a.hiss(1900, { dur: 0.03, vol: 0.3, q: 2 }); a.tone(300, { to: 130, dur: 0.06, vol: 0.2 }); }, stamp: (a) => { a.tone(130, { to: 48, dur: 0.16, vol: 0.5 }); a.hiss(500, { dur: 0.09, vol: 0.35, q: 1 }); a.hiss(2600, { dur: 0.04, vol: 0.12, at: 0.1 }); },
  chatter: (a) => { for (let i = 0; i < 6; i++) a.hiss(2800, { dur: 0.016, vol: 0.2, at: i * 0.05, q: 4 }); }, chitter: (a) => { for (let i = 0; i < 5; i++) a.tone(900 + Math.random() * 500, { to: 700, type: 'triangle', dur: 0.05, vol: 0.08, at: i * 0.06 }); }, munch: (a) => [0, 0.12, 0.24].forEach((at) => a.hiss(1100, { dur: 0.06, vol: 0.18, at, q: 1.5 })),
};
