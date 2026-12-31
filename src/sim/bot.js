// Simulated elf with one pair of hands and human-ish delays. Runs the title screen's demo shift, the balance runs and the soak test.
import { BY_HAND } from '../config/gifts.js';

// Seconds per physical action, travel included: see `npm run test:pace` for how long real pointer gestures take.
export const SKILL = {
  beginner: { think: 0.4, tool: 1.5, place: 1.35, fold: 0.95, tape: 1.15, paper: 2.6, ribbon: 1.3, neat: 0.8, bow: 1.3, ship: 1.2, miss: 0.2 },
  average: { think: 0.22, tool: 1.05, place: 0.95, fold: 0.68, tape: 0.85, paper: 1.8, ribbon: 0.95, neat: 0.9, bow: 0.9, ship: 0.85, miss: 0.1 },
  expert: { think: 0.1, tool: 0.75, place: 0.65, fold: 0.48, tape: 0.65, paper: 1.25, ribbon: 0.7, neat: 0.98, bow: 0.6, ship: 0.55, miss: 0.03 },
};

export class Bot {
  constructor(shift, skill, rng = shift.rng) { this.s = shift; this.k = SKILL[skill]; this.rng = rng; this.wait = 1; this.job = null; }
  choose() {
    const s = this.s, k = this.k;
    const auto = (st, what) => (s.level('wrapper') && st.i === 0) || s.level(what);
    for (const st of s.stations) if (s.stage(st) === 'done' && s.jam <= 0) return [k.ship, () => s.dispatch(st)];
    for (const st of s.stations) {
      const g = st.gift; if (!g || g.tween) continue;
      if (g.state === 'NEUTRALIZING') continue;
      if (!g.secured) { const a = this.calm(g); if (a) return a; continue; }
      const stage = s.stage(st), next = s.open(st)[0], torn = Object.keys(st.torn).find((k) => st.torn[k]);
      if (torn) return [k.tape, () => s.patch(st, torn)];
      if (stage === 'bow' && !st.bowing && !auto(st, 'bow')) return [k.bow, () => s.applyBow(st, this.neat())];
      if (stage === 'paper') { if (!auto(st, 'cutter')) return [k.paper, () => s.cutPaper(st, 1 + (1 - k.neat) * this.rng.range(-0.3, 1.6))]; continue; }
      if (stage === 'ribbon') { if (!auto(st, 'ribbon') && !st.ribboning) return [k.ribbon, () => s.applyRibbon(st, 0, this.neat())]; continue; }
      if (stage === 'tape' && !st.taping && !auto(st, 'taper')) return s.tape.holder ? [0.7, () => { if (s.tape.holder) s.tap(s.tape.holder); }] : [k.tape, () => s.applyTape(st, 0, this.neat())];
      if (next && !(s.level('wrapper') && st.i === 0) && !(stage === 'ends' && s.level('corner'))) return [k.fold, () => s.fold(st, next, 0, this.neat())];
    }
    const free = s.freeStation();
    const calm = s.gifts.find((g) => g.state === 'SECURED');
    if (free && calm) return [k.place, () => s.place(calm, s.freeStation())];
    const loose = s.gifts.filter((g) => g.state === 'ACTIVE' && !g.tween).sort((a, b) => (s.tape.holder === b) - (s.tape.holder === a) || b.age - a.age);
    for (const g of loose) { const a = this.calm(g); if (a) return a; }
    if (s.level('brake') && loose.length > 1 && s.brakeCd <= 0) return [0.3, () => s.brake()];
    return null;
  }
  /** Hands are never quite as steady as they think. */
  neat() { return Math.min(1, this.k.neat + this.rng.range(-0.12, 0.12)); }
  calm(g) {
    const s = this.s, k = this.k;
    if (g.state === 'NEUTRALIZING') return null;
    if (g.thaw) return [0.25, () => s.tap(g)];
    if (BY_HAND.includes(g.method)) return g.b.phase === 'warn' ? null : [k.tool * 0.6, () => s.tap(g)];
    if (g.id === 'umbrella' && g.b.phase === 'big') return [k.tool * 0.5, () => s.tap(g)];
    if (g.b.phase === 'big' || g.b.spook > 0 || g.def.tame) return null;
    return [k.tool * (g.uses ? 0.7 : 1), () => { if (this.rng() > k.miss) s.useTool(g.method, g); }];
  }
  update(dt) {
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.job) { this.job(); this.job = null; this.wait = this.k.think; return; }
    const c = this.choose();
    if (!c) { this.wait = 0.1; return; }
    this.wait = c[0]; this.job = c[1];
  }
}
