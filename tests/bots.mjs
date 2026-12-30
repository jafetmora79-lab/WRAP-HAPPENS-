// Simulated elves. Each has one pair of hands and human-ish delays; used for balancing and for the soak test.
import { Shift } from '../src/sim/shift.js';
import { UPGRADES, UPGRADE, upgradeCost } from '../src/config/upgrades.js';
import { dist } from '../src/core/util.js';
import { STATIONS } from '../src/config/layout.js';

export const SKILL = {
  beginner: { think: 0.55, tool: 1.35, place: 1.0, fold: 0.75, tape: 1.0, bow: 1.0, ship: 0.95, miss: 0.22 },
  average: { think: 0.3, tool: 0.95, place: 0.7, fold: 0.5, tape: 0.65, bow: 0.65, ship: 0.6, miss: 0.1 },
  expert: { think: 0.14, tool: 0.65, place: 0.45, fold: 0.33, tape: 0.45, bow: 0.42, ship: 0.4, miss: 0.03 },
};

export class Bot {
  constructor(shift, skill, rng = shift.rng) { this.s = shift; this.k = SKILL[skill]; this.rng = rng; this.wait = 1; this.job = null; }
  choose() {
    const s = this.s, k = this.k;
    const auto = (st, what) => (s.level('wrapper') && st.i === 0) || s.level(what);
    for (const st of s.stations) if (s.stage(st) === 'done' && s.jam <= 0) return [k.ship, () => s.dispatch(st)];
    for (const st of s.stations) {
      const g = st.gift; if (!g || g.tween) continue;
      if (!g.secured) { const a = this.calm(g); if (a) return a; continue; }
      const stage = s.stage(st);
      if (stage === 'bow' && !st.bowing && !auto(st, 'bow')) return [k.bow, () => s.applyBow(st)];
      if (stage === 'tape' && !st.taping && !auto(st, 'taper')) return s.tape.holder ? [0.7, () => s.tap(s.tape.holder)] : [k.tape, () => s.applyTape(st)];
      if ((stage === 'sides' || stage === 'ends') && !(s.level('wrapper') && st.i === 0)) return [k.fold, () => s.fold(st, stage === 'sides' ? 'L' : 'F')];
    }
    const free = s.freeStation();
    const calm = s.gifts.find((g) => g.state === 'SECURED');
    if (free && calm) return [k.place, () => s.place(calm, s.freeStation())];
    const loose = s.gifts.filter((g) => g.state === 'ACTIVE' && !g.tween).sort((a, b) => (s.tape.holder === b) - (s.tape.holder === a) || b.age - a.age);
    for (const g of loose) { const a = this.calm(g); if (a) return a; }
    if (s.level('brake') && loose.length > 1 && s.brakeCd <= 0) return [0.3, () => s.brake()];
    return null;
  }
  calm(g) {
    const s = this.s, k = this.k;
    if (g.state === 'NEUTRALIZING') return null;
    if (g.thaw) return [0.25, () => s.tap(g)];
    if (g.method === 'latch' || g.method === 'switch') return g.b.phase === 'warn' ? null : [k.tool * 0.6, () => s.tap(g)];
    if (g.id === 'umbrella' && g.b.phase === 'big') return [k.tool * 0.5, () => s.tap(g)];
    if (g.b.phase === 'big' || g.b.spook > 0) return null;
    return [k.tool, () => { if (this.rng() > k.miss) s.useTool(g.method, g); }];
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
export function playShift(opts, skill, hook) {
  const s = new Shift(opts); hook?.(s);
  const bot = new Bot(s, skill);
  const dt = 1 / 30;
  while (!s.over) { s.update(dt); bot.update(dt); }
  return s;
}
export const BUILDS = {
  smart: ['nimble', 'nimble', 'bonus', 'restraints', 'double', 'station', 'taper', 'bow', 'wrapper', 'bonus', 'snacks', 'quality', 'holding', 'tape', 'restraints', 'nimble', 'bonus', 'overtime', 'paper'],
  cheap: null,
  random: null,
};
export function shop(save, build, night, rng) {
  const open = () => UPGRADES.filter((u) => (save.up[u.id] || 0) < u.max && (u.night || 1) <= night);
  const price = (id) => upgradeCost(id, save.up[id] || 0);
  const buy = (id) => { save.coins -= price(id); save.up[id] = (save.up[id] || 0) + 1; };
  if (build === 'smart') {
    const bought = { ...save.up };
    for (const id of BUILDS.smart) {
      if (bought[id] > 0) { bought[id]--; continue; }
      if ((UPGRADE[id].night || 1) > night) continue;
      if (price(id) > save.coins) break;
      buy(id);
    }
    return;
  }
  for (;;) {
    const can = open().filter((u) => price(u.id) <= save.coins);
    if (!can.length) return;
    buy(build === 'cheap' ? can.sort((a, b) => price(a.id) - price(b.id))[0].id : rng.pick(can).id);
  }
}
