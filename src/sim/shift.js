// One working night, with no knowledge of rendering, input or sound. Everything the player can do is a method here;
// everything that happens is an event. The balance bots, the unit tests and the real game all drive this same class.
import { Emitter, makeRng, clamp, dist } from '../core/util.js';
import { GIFTS, GIFT_IDS } from '../config/gifts.js';
import { MODIFIERS, compatible, modAllowed } from '../config/modifiers.js';
import { ECONOMY, TIMING, comboMultiplier } from '../config/economy.js';
import { NIGHTS, ENDLESS, PACE, RUSH } from '../config/nights.js';
import { BELT, SLOTS, BASE_SLOTS, HOLDING_SLOTS, STATIONS, ROAM } from '../config/layout.js';
import { planOf, paperFor, PAPER, OPPOSITE, flapsOf, isCard } from '../config/handling.js';
import { Table, contact } from './physics.js';
import { KIDS, ORDERS } from '../config/orders.js';
import { Gift, S } from './gift.js';
import { judge, freshMarks } from './quality.js';
import { CONTROLLERS, faceStep, flee } from './behaviors.js';

const STILL = { x: 0, z: 0 }, HOLD_Y = 0.5;

export class Shift extends Emitter {
  constructor({ night = 1, upgrades = {}, seed = Date.now(), tutorial = false, endless = false, retries = 0 } = {}) {
    super();
    this.night = night;
    this.cfg = endless ? ENDLESS : NIGHTS[night - 1];
    this.up = upgrades;
    this.rng = makeRng(seed);
    this.endless = endless;
    this.tutorial = tutorial;
    this.timeLeft = this.cfg.time + this.level('overtime') * 15;
    this.totalTime = this.timeLeft;
    this.clock = 0;
    // each retry of the same night quietly trims the quota, so nobody gets walled
    this.quota = Math.ceil(this.cfg.quota * Math.max(0.7, 1 - 0.08 * retries));
    this.gifts = [];
    this.rolls = [night % 6, (night + 2) % 6];       // which paper each dispenser has at the front
    this.stations = STATIONS.slice(0, 1 + this.level('station')).map((_, i) => this.freshStation(i));
    this.tape = { holder: null, held: false };     // held: the player has it in hand
    this.offer = null;                              // {tool, x, z}: food being waved about
    this.table = new Table(upgrades, (type, d) => this.emit(type, d));
    this.cursor = { x: 0, z: 3, speed: 0 };
    this.combo = 0; this.comboT = 0;
    this.insurance = this.level('insurance');
    this.stats = { delivered: 0, perfect: 0, coins: 0, maxCombo: 0, escapes: 0, tears: 0, discovered: [], wrapped: {}, escaped: {}, mods: {} };
    this.spawnT = 0.2; this.recent = []; this.spawned = 0;
    this.pool = GIFT_IDS.filter((id) => GIFTS[id].night <= night);
    this.intro = tutorial ? ['teddy', 'cat', 'cactus', 'basketball'] : this.shuffle([...this.cfg.unlocks]);
    this.brakeT = 0; this.brakeCd = 0; this.snackCd = 2;
    this.jam = 0;
    this.event = null; this.eventCd = this.rng.range(38, 55);
    this.over = false; this.quotaMet = false; this.warned = false;
    this.calmTime = TIMING.calm;
  }
  level(id) { return this.up[id] || 0; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  freshStation(i, g = null, sheet = null) {
    const wrap = g ? g.h.wrap : 'box', flaps = Object.fromEntries((g ? flapsOf(wrap) : []).map((s) => [s, { t: 0, on: false }]));
    return { i, gift: g, wrap, flaps, sheet, ribboned: false, ribboning: false, ribbonT: 0, top: null, torn: {}, rage: 0, wind: 0, carried: false, tapes: 0, tapeT: 0, taping: false, autoTape: false, queueTape: false, bowT: 0, bowing: false, bowed: false, hp: 0, block: 0, auto: 0, time: 0, pattern: this.rolls[i], wait: 0 };
  }

  // ------------------------------------------------------------------ queries
  /** The step of its profile a present is waiting for, or null when the paper is done with. */
  step(st) { const g = st.gift; return g ? g.plan.find((q) => (q.name === 'lid' ? !g.contained : q.name === 'tape' ? st.tapes < q.tapes : q.ids.some((s) => !st.flaps[s].on))) ?? null : null; }
  /** empty, (lid,) paper, then the profile's own stages (sides, ends, gather, roll, twist, neck) with tape in between, ribbon, bow, done. */
  stage(st) {
    if (!st.gift) return 'empty'; const s = this.step(st); if (s?.name === 'lid') return 'lid'; if (!this.papered(st)) return 'paper';
    return s ? s.name : st.bowed ? 'done' : st.ribboned ? 'bow' : 'ribbon';
  }
  /** How much paper the present on (or on its way to) this mat should get. */
  paperGoal(st) { const g = st.gift ?? this.gifts.find((q) => q.state === S.HELD) ?? this.gifts.find((q) => q.state === S.SECURED); return g ? paperFor(g.h, g.scale) : 2.7; }
  /** The sheet on the mat, as a share of the ideal length. */
  sheetRatio(st) { return st.sheet ? st.sheet.len / this.paperGoal(st) : 0; }
  papered(st) { return !!st.sheet && (!st.gift || this.sheetRatio(st) >= PAPER.short); }
  canPull(st) { return !this.papered(st) && !st.gift?.tween && st.block <= 0 && !Object.entries(st.flaps).some(([k, f]) => !isCard(k) && f.on); }
  /** The flaps that can be folded right now. */
  open(st) { const s = this.step(st); return s && (s.name === 'lid' || this.papered(st)) ? s.ids.filter((k) => !st.flaps[k].on) : []; }
  slotPos(g) { return SLOTS[g.slot] ?? SLOTS[0]; }
  get benchCap() { return Math.min(BASE_SLOTS + HOLDING_SLOTS, this.cfg.bench + this.level('holding')); }
  get benchCount() { return this.gifts.filter((g) => g.onBench).length; }
  freeStation() { return this.stations.find((s) => !s.gift); }
  get bodies() { return this.gifts.filter((g) => g.body || (g.kin && g.tween)); }
  /** Occupied stations are obstacles too, a little wider than the parcel. */
  get solids() { return this.stations.filter((s) => s.gift && !s.carried).map((s) => { const p = STATIONS[s.i], f = s.gift.h.fit, k = s.gift.scale; return { name: 'station', owner: s.gift, gentle: true, x: p.x, z: p.z, hx: f[0] * k + 0.12, hz: f[2] * k + 0.1, top: 1.3, c: 1, s: 0 }; }); }
  /** Would this present be touching something if it stood at (x, z)? */
  blocked(g, x, z) {
    const r = g.r * 0.9, at = { x, z };
    if (!this.table.spaces.some((a) => x >= a.x0 + r && x <= a.x1 - r && z >= a.z0 + r && z <= a.z1 - r)) return true;
    return this.table.solids.some((f) => f.owner !== g && contact(at, f, r)) || this.gifts.some((o) => o !== g && o.body && Math.hypot(o.x - x, o.z - z) < o.r + r && Math.hypot(o.x - x, o.z - z) < dist(o, g));
  }
  /** Is the straight walk there free? */
  clear(g, x, z) { const d = Math.hypot(x - g.x, z - g.z), n = Math.ceil(d / 0.14); for (let i = 1; i < n; i++) if (this.blocked(g, g.x + ((x - g.x) * i) / n, g.z + ((z - g.z) * i) / n)) return false; return true; }
  /** First corner of the shortest way round everything (flood fill from the goal over a coarse grid), or null. */
  route(g, x, z) {
    const C = 0.16, NX = 61, NZ = 20, X0 = -5.6, Z0 = -0.9, id = (px, pz) => Math.round((px - X0) / C) + Math.round((pz - Z0) / C) * NX, at = (i) => ({ x: X0 + (i % NX) * C, z: Z0 + Math.floor(i / NX) * C }), from = id(g.x, g.z), free = new Int8Array(NX * NZ), seen = new Int16Array(NX * NZ).fill(-1), q = [id(x, z)]; seen[q[0]] = q[0];
    const open = (i) => { if (!free[i]) { const p = at(i); free[i] = i === from || !this.blocked(g, p.x, p.z) ? 1 : 2; } return free[i] === 1; };
    for (let h = 0; h < q.length && seen[from] < 0; h++) { const i = q[h], cx = i % NX, cz = Math.floor(i / NX); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = cx + dx, b = cz + dz, n = a + b * NX; if (a < 0 || b < 0 || a >= NX || b >= NZ || seen[n] >= 0 || !open(n)) continue; if (dx && dz && !(open(cx + b * NX) && open(a + cz * NX))) continue; seen[n] = i; q.push(n); } }
    if (seen[from] < 0) return null; let i = from, best = at(seen[from]); for (let n = 0; n < 40 && seen[i] !== i; n++) { i = seen[i]; const p = at(i); if (n > 1 && !this.clear(g, p.x, p.z)) break; best = p; } return best;
  }
  /** Somewhere free to go, between near and far away. */
  landing(g, near, far) { for (let i = 0; i < 14; i++) { const a = this.rng.range(0, Math.PI * 2), d = this.rng.range(near, far), x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d; if (x > ROAM.x0 && x < ROAM.x1 && !this.blocked(g, x, z)) return { x, z }; } return null; }
  farFrom(g, c) { let best = null, s = -1; for (let i = 0; i < 10; i++) { const p = this.landing(g, 0.7, 2.8), d = p ? dist(p, c) + this.rng() * 0.6 : -1; if (d > s) { s = d; best = p; } } return best; }
  /** The nearest place to stand right next to a station. */
  beside(st, g) {
    const p = STATIONS[st.i], f = st.gift.h.fit, k = st.gift.scale, x = f[0] * k + 0.24 + g.r, z = f[2] * k + 0.24 + g.r, all = [[-x, 0.1], [x, 0.1], [0.2, -z], [-0.2, z]].map(([a, b]) => ({ x: p.x + a, z: clamp(p.z + b, -0.85 + g.r, 1.58 - g.r) }));
    return (all.filter((q) => dist(q, g) < 0.3 || !this.blocked(g, q.x, q.z)).sort((a, b) => dist(a, g) - dist(b, g))[0]) || all[0];
  }
  /** How hard a fan at g blows on (x, z): falls off with distance and stops behind obstacles. */
  wind(g, x, z, fx, fz, skip) {
    const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), along = dx * fx + dz * fz; if (d > 3.2 || d < 0.01 || along / d < 0.8) return 0;
    const hides = (o, r) => { const t = (o.x - g.x) * fx + (o.z - g.z) * fz; return t > 0.2 && t < along - 0.3 && Math.abs((o.x - g.x) * fz - (o.z - g.z) * fx) < r * 0.8; };
    const cover = this.gifts.some((o) => o !== g && o.body && !(o.x === x && o.z === z) && hides(o, o.r)) || this.stations.some((s) => s !== skip && s.gift && hides(STATIONS[s.i], 0.6));
    return (1 - d / 3.2) * (cover ? 0.1 : 1);
  }
  /** A station whose paper can still be got at. */
  exposedStation(by) {
    if (this.tutorial) return null;
    const open = this.stations.filter((s) => s.gift && s.gift !== by && (s.gift.secured || s.gift.h.regions) && s.block <= 0 && this.open(s).length && this.stage(s) !== 'lid');
    return open.find((s) => Object.keys(s.flaps).some((k) => !isCard(k) && s.flaps[k].on)) || open[0] || null;
  }
  foldTime() { return TIMING.fold * (1 - 0.11 * this.level('nimble')); }

  // ------------------------------------------------------------------ player actions
  useTool(tool, g, region) {
    const onStation = (g.state === S.ON_STATION || g.state === S.FOLDING) && !g.secured && !g.tween;
    if (!(g.state === S.ACTIVE || onStation)) return 'no';
    if (g.thaw) return 'frozen';
    const c = CONTROLLERS[g.def.behavior];
    if (g.method !== tool) { g.mistakes++; this.emit('wrongTool', { gift: g, tool }); return 'wrong'; }
    if (c.canApply && !c.canApply(g)) { this.emit('badTiming', { gift: g, tool }); return 'timing'; }
    if (g.h.regions) { region ??= g.bare[0]; if (!g.bare.includes(region)) return 'covered'; g.b.region = region; }
    if (this.tape.holder === g) this.returnTape();
    const quick = tool === 'pad' || tool === 'band' || tool === 'shield' ? 0 : this.level('restraints') * 0.25;
    g.want = null; g.vx = g.vz = 0;
    g.to(S.NEUTRALIZING); g.anim = ['fish', 'bread', 'cookie'].includes(tool) ? 'eat' : 'held';
    g.b.tool = tool; g.b.warn = 0; g.pose.alert = 0; g.b.dur = TIMING.neutralize * (g.h.regions ? 0.3 : g.usesNeeded > 1 ? 0.6 : 1) * (1 - quick);
    this.emit('neutralizing', { gift: g, tool, dur: g.b.dur, region });
    return 'ok';
  }
  tap(g) {
    if (g.thaw && g.state === S.ACTIVE) {
      g.thaw--; this.emit('crack', { gift: g, left: g.thaw });
      return true;
    }
    if (g.state !== S.ACTIVE && !((g.state === S.ON_STATION || g.state === S.FOLDING) && !g.secured)) return false;
    return CONTROLLERS[g.def.behavior].tap?.(g, this) || false;
  }
  secure(g) {
    if (g.secured) return;
    g.secured = true; g.want = null; g.hitN = null;
    CONTROLLERS[g.def.behavior].secured?.(g, this);
    g.pose.moving = 0; g.pose.alert = 0; g.pose.spikes = 0; g.drag = 9; g.bounce = 0; if (g.anim !== 'calm') g.anim = 'held';
    if (g.station) g.to(S.ON_STATION); else g.to(S.SECURED);
    this.emit('secured', { gift: g });
  }

  /** Picks a present up. `at` says where the hand is, in units of the present's own box; some places bite back. */
  grab(g, at) {
    // folded paper holds a settled present; one with bare spikes can always be lifted back out of it
    if (g.station && (g.contained || g.station.tapes || g.station.taping || (Object.values(g.station.flaps).some((f) => f.on) && (g.secured || !g.h.regions)))) return false;
    if (![S.ACTIVE, S.SECURED, S.ON_STATION, S.FOLDING].includes(g.state) || (g.tween && g.station)) return false;
    if (this.tape.holder === g) return false;
    if (g.misses(at)) return false; const ouch = g.hurts(at); if (ouch) { this.emit('ouch', { gift: g, kind: ouch, at }); return false; }
    g.from = g.station ? null : { x: g.x, z: g.z };
    if (g.station) { const st = g.station; if (Object.values(st.flaps).some((f) => f.on) || Object.values(st.torn).some(Boolean)) this.emit('unwrapped', { station: st.i, gift: g }); Object.assign(st, this.freshStation(st.i, null, Object.values(st.torn).some(Boolean) ? null : st.sheet)); g.station = null; g.marks = freshMarks(); if (g.slot < 0) g.slot = this.takeSlot(g); }
    g.tween = null; g.kin = false; g.want = null; g.vx = g.vz = g.vy = 0; g.b.grip = 0; g.b.squirm = false; g.to(S.HELD); g.anim = g.secured ? 'held' : 'struggle'; this.emit('grab', { gift: g });
    return true;
  }
  drag(g, x, z) { if (g.state === S.HELD) { g.x = x; g.z = z; } }
  /** Lets go: onto a free mat if one is under it, else down on the nearest clear bit of bench. */
  drop(g, vx = 0, vz = 0) {
    if (g.state !== S.HELD) return;
    const st = this.stations.filter((s) => !s.gift).sort((a, b) => dist(g, STATIONS[a.i]) - dist(g, STATIONS[b.i]))[0];
    if (st && dist(g, STATIONS[st.i]) < 0.95) return this.place(g, st);
    this.release(g); const p = this.table.free(g.x, g.z, g.r * 0.96, this.bodies, g) || g.from || this.slotPos(g); g.x = p.x; g.z = p.z;
    if (g.bounce) { g.vx = clamp(vx, -4, 4); g.vz = clamp(vz, -4, 4); }
    this.emit('drop', { gift: g });
  }
  release(g) { g.to(g.secured ? S.SECURED : S.ACTIVE); g.b.mode = null; g.b.goal = null; }
  /** It wriggles out of your hands. */
  slip(g) {
    this.release(g); const p = this.table.free(g.x, g.z, g.r, this.bodies, g) || this.slotPos(g); g.x = p.x; g.z = p.z;
    const to = this.farFrom(g, g); if (to) g.leap(to.x * 0.5 + g.x * 0.5, to.z * 0.5 + g.z * 0.5, 2.4); flee(g, this); this.emit('slipped', { gift: g });
  }
  /** Puts a present on a station by itself. */
  place(g, st = this.freeStation()) {
    if (!st || st.gift || ![S.HELD, S.SECURED, S.ACTIVE].includes(g.state)) return false;
    Object.assign(st, this.freshStation(st.i, g, st.sheet)); g.station = st; g.slot = -1; st.hp = this.level('paper'); g.marks = freshMarks(); if (st.sheet) { st.pattern = st.sheet.pattern; if (this.sheetRatio(st) < PAPER.short) this.emit('paperShort', { station: st.i, gift: g }); else g.marks.paper = this.sheetRatio(st); }
    g.kin = false; g.want = null; g.vx = g.vy = g.vz = 0; g.anim = g.secured ? 'held' : 'look'; g.to(S.ON_STATION);
    this.emit('placing', { gift: g, station: st.i });
    const p = STATIONS[st.i], far = dist(g, p);
    g.moveTo(p.x, p.z, far > 1 ? 0.5 : 0.1, far > 1 ? 0.34 : 0.16, () => this.emit('placed', { gift: g, station: st.i }));
    return true;
  }
  /** Folds exactly the flap that was asked for, or nothing. `from` is the progress a drag already made. */
  /** Puts another roll at the front of the dispenser. */
  pickRoll(st, pattern) { if (!this.canPull(st)) return false; this.rolls[st.i] = pattern; st.pattern = pattern; this.emit('roll', { station: st.i, pattern }); return true; }
  /** Cuts a sheet of `r` times the ideal length. Too short for the present on the mat: it stays where it is until a new one is pulled. */
  cutPaper(st, r = 1, auto = false) {
    if (!this.canPull(st) || r < 0.2) return false; r = Math.min(r, PAPER.max); const [a, b] = PAPER.snap; if (r >= a && r <= b) r = 1;
    st.sheet = { len: r * this.paperGoal(st), pattern: st.pattern }; st.auto = 0; const g = st.gift, ok = this.papered(st); if (g) g.marks.paper = auto ? null : r;
    this.emit('cut', { station: st.i, gift: g, r, ok, auto }); if (!ok) this.emit('paperShort', { station: st.i, gift: g }); return ok;
  }
  fold(st, side, from = 0, mark = 1) {
    const g = st.gift;
    if (!g || st.block > 0 || g.tween || g.state === S.NEUTRALIZING || st.torn[side] || !this.open(st).includes(side)) return false;
    if (!isCard(side) && !g.secured) {
      const bare = g.bare.find((r) => g.h.regions[r].flap === side);
      if (bare) { this.puncture(st, side, bare); return false; }
      if (g.def.id === 'pufferfish') { if (g.b.phase === 'big') { this.stretch(st, g); return false; } }
      else if (!g.h.regions) { this.burst(st); return false; }
    }
    const go = (s) => { const f = st.flaps[s]; f.on = true; st.top = s; f.t = Math.max(f.t, from); if (!isCard(s) && mark !== null) g.marks.folds[s] = mark; this.emit('fold', { station: st.i, side: s, gift: g }); };
    go(side);
    const pair = OPPOSITE[side]; if (this.level('double') && this.open(st).includes(pair) && !st.torn[pair] && !g.bare.some((r) => g.h.regions[r].flap === pair)) go(pair);
    g.to(S.FOLDING);
    return true;
  }
  /** Paper that can still be opened again: the folds made last, until the first strip of tape. */
  undoable(st) {
    const g = st.gift; if (!g || g.tween || st.block > 0 || st.taping || st.queueTape || st.ribboned || st.ribboning || g.state === S.NEUTRALIZING || (this.level('wrapper') && st.i === 0)) return [];
    const row = g.plan.filter((q) => q.ids.some((s) => st.flaps[s].on)).pop(); return row && st.tapes <= row.tapes ? row.ids.filter((s) => st.flaps[s].on && !isCard(s)) : [];
  }
  unfold(st, side, from = 1) { if (!this.undoable(st).includes(side)) return false; const f = st.flaps[side]; f.on = false; f.t = Math.min(f.t, from); if (st.gift.state === S.SEALED) st.gift.to(S.FOLDING); this.emit('unfold', { station: st.i, side, gift: st.gift }); return true; }
  /** Something sharp goes through the paper: this flap has to be patched with tape before it will hold. */
  puncture(st, side, region) { st.torn[side] = true; st.flaps[side].t = Math.max(st.flaps[side].t, 0.6); st.gift.mistakes++; this.stats.tears++; st.gift.marks.patches++; this.emit('punctured', { station: st.i, side, region, gift: st.gift }); }
  patch(st, side) {
    if (!st.torn[side]) return false; if (this.tape.holder) { this.emit('noTape', { station: st.i, holder: this.tape.holder }); return 'stolen'; }
    st.torn[side] = false; this.emit('patched', { station: st.i, side }); return true;
  }
  /** Something swelled up inside unfinished paper. */
  stretch(st, g) { const on = Object.values(st.flaps).filter((f) => f.on); if (!on.length && !(st.flaps && Object.values(st.flaps).some((f) => f.t > 0.3))) return; on.forEach((f) => (f.on = false)); st.block = 0.5; g.mistakes++; this.stats.tears++; this.emit('paperTorn', { station: st.i, cause: 'stretch', gift: g }); }
  applyTape(st, from = 0, mark = 1) {
    if (this.stage(st) !== 'tape' || st.taping || st.block > 0) return false;
    if (this.tape.holder) { this.emit('noTape', { station: st.i, holder: this.tape.holder }); return 'stolen'; }
    if (Object.values(st.flaps).some((f) => f.on && f.t < 0.6)) { st.queueTape = true; return true; }
    st.taping = true; st.tapeT = from; if (mark !== null) st.gift.marks.tapes.push(mark); this.emit('tapeStart', { station: st.i });
    return true;
  }
  applyRibbon(st, from = 0, mark = 1) {
    if (this.stage(st) !== 'ribbon' || st.ribboning || st.block > 0 || st.gift.state !== S.SEALED) return false;
    st.ribboning = true; st.ribbonT = from; if (mark !== null) st.gift.marks.finish.push(mark); this.emit('ribbonStart', { station: st.i }); return true;
  }
  applyBow(st, mark = 1) {
    if (this.stage(st) !== 'bow' || st.bowing) return false;
    st.bowing = true; st.bowT = 0; if (mark !== null) st.gift.marks.finish.push(mark); this.emit('bowStart', { station: st.i });
    return true;
  }
  dispatch(st) {
    const g = st.gift;
    if (this.stage(st) !== 'done' || g.state !== S.DECORATED || this.over) return false;
    if (this.jam > 0) { this.emit('jammed', { station: st.i }); return 'jammed'; }
    if (!g.to(S.DISPATCHED)) return false;                    // the only road to a reward, and it runs once per present
    const R = ECONOMY, quality = judge(g), perfect = quality.score >= 95;
    this.combo++; this.comboT = R.comboTimeout;
    const mult = comboMultiplier(this.combo), rose = mult > comboMultiplier(this.combo - 1);
    let coins = (g.def.reward ?? R.reward[g.def.difficulty]) * (1 + 0.1 * this.level('bonus'));
    coins *= quality.pay + (perfect ? 0.15 * this.level('quality') : 0);
    let express = null;
    for (const m of g.mods) {
      if (m === 'express') { express = g.expressT > 0; if (express) coins *= MODIFIERS.express.reward; }
      else coins *= MODIFIERS[m].reward;
    }
    if (this.event?.id === 'double') coins *= 2;
    coins = Math.round(coins * mult);
    const s = this.stats;
    s.delivered++; s.coins += coins; if (perfect) s.perfect++;
    s.maxCombo = Math.max(s.maxCombo, this.combo);
    s.wrapped[g.id] = (s.wrapped[g.id] || 0) + 1;
    for (const m of g.mods) (s.mods[g.id] ??= []).includes(m) || s.mods[g.id].push(m);
    this.gifts.splice(this.gifts.indexOf(g), 1);
    const pattern = st.pattern, wrap = st.wrap;
    Object.assign(st, this.freshStation(st.i));
    if (this.endless) this.timeLeft = Math.min(this.totalTime, this.timeLeft + Math.max(ENDLESS.timeFloor, ENDLESS.timePerDelivery - ENDLESS.timeDecay * s.delivered));
    this.emit('delivered', { gift: g, station: st.i, coins, perfect, quality, combo: this.combo, mult, rose, express, pattern, wrap });
    if (!this.quotaMet && this.quota && s.delivered >= this.quota) { this.quotaMet = true; this.emit('quota', {}); }
    return true;
  }
  brake() {
    const l = this.level('brake');
    if (!l || this.brakeCd > 0 || this.brakeT > 0) return false;
    this.brakeT = TIMING.brakeFreeze[l]; this.brakeCd = TIMING.brakeCooldown[l] + this.brakeT;
    this.emit('brake', { time: this.brakeT });
    return true;
  }
  finish() { if (this.over) return; this.over = true; this.emit('ended', this.results()); }
  results() { return { night: this.night, endless: this.endless, quota: this.quota, success: this.endless || this.stats.delivered >= this.quota, ...this.stats }; }

  // ------------------------------------------------------------------ things that go wrong
  mistake(g) {
    if (g) g.mistakes++;
    if (!this.combo) return;
    if (this.insurance > 0) { this.insurance--; this.emit('insured', { left: this.insurance }); return; }
    const lost = this.combo; this.combo = 0; if (lost >= 3) this.emit('comboLost', { lost });
  }
  countEscape(g) { this.stats.escapes++; this.stats.escaped[g.id] = (this.stats.escaped[g.id] || 0) + 1; this.mistake(g); }
  /** Someone tried to wrap a present that did not want to be wrapped. */
  burst(st) { this.countEscape(st.gift); const g = st.gift; this.spring(st, 3.6); st.block = 0.5; this.emit('burst', { gift: g, station: st.i }); }
  /** An angry animal comes out through the cardboard. */
  breakout(st) { const g = st.gift, spiky = g.def.id === 'hedgehog'; this.countEscape(g); this.spring(st, g.id === 'crab' ? 2.6 : 4.2); st.block = 0.5; this.stats.tears++; flee(g, this); this.emit('breakout', { gift: g, station: st.i, spiky }); }
  /** Off the station in one jump, to the farthest clear spot around. */
  spring(st, vy, keep) {
    const g = st.gift, p = STATIONS[st.i]; Object.assign(st, this.freshStation(st.i, null, keep ? st.sheet : null)); g.station = null; g.slot = this.takeSlot(g); g.tween = null; g.x = p.x; g.z = p.z; g.y = 0.35; g.to(S.ESCAPING); g.anim = 'jump';
    const to = this.farFrom(g, p) || this.table.free(p.x - 1.4, p.z, g.r, this.bodies, g) || this.slotPos(g); g.leap(to.x, to.z, vy); g.b.ready = false; g.b.warn = 0;
  }
  leaveDesk(g) {
    if (g.tween || !g.to(S.ESCAPING)) return;
    this.countEscape(g); g.want = null; g.vx = g.vz = g.vy = 0;
    if (this.tape.holder === g) this.returnTape();
    const out = g.x > 0.4 ? { x: Math.min(g.x + 0.6, 3.4), z: 3.9 } : { x: g.x - 0.4, z: 3.9 };
    this.emit('leftDesk', { gift: g });
    g.moveTo(out.x, out.z, 1.2, 0.8, () => {
      g.to(S.QUEUED); g.anim = 'idle'; g.x = BELT.x0; g.z = BELT.z; g.y = BELT.y; g.slot = -1; g.age = 0; g.b = {};
      this.gifts.splice(this.gifts.indexOf(g), 1); this.gifts.push(g);
    });
  }
  sealed(st) { return [S.SEALED, S.DECORATED].includes(st.gift?.state); }
  damage(st, cause, g) {
    if (st.block > 0 || this.sealed(st)) return;           // sealed while it was winding up: too late
    if (st.hp > 0) { st.hp--; this.emit('paperHeld', { station: st.i, cause, gift: g, left: st.hp }); return; }
    const last = Object.keys(st.flaps).reverse().find((s) => !isCard(s) && st.flaps[s].on);
    if (last) this.undo(st, last);
    st.taping = st.autoTape = st.queueTape = false; st.tapeT = 0; st.block = 0.7; st.hp = this.level('paper'); st.gift.mistakes++; st.gift.marks.patches++; this.stats.tears++;
    this.emit('paperTorn', { station: st.i, cause, gift: g });
  }
  /** A flap comes loose again, and any tape that was on it. */
  undo(st, side) { st.flaps[side].on = false; st.tapes = Math.min(st.tapes, st.gift.plan.find((q) => q.ids.includes(side)).tapes); }
  /** The raccoon undoes one thing at a time: first the bow, then a strip of tape. */
  loosen(st, g) {
    st.gift.mistakes++; const bow = st.bowed || st.bowing || st.ribboned;
    if (bow) { st.bowed = st.bowing = st.ribboned = st.ribboning = false; st.bowT = st.ribbonT = 0; st.gift.to(S.SEALED); } else { st.taping = st.ribboning = false; st.tapeT = st.ribbonT = 0; if (st.tapes && st.gift.plan.at(-1).name === 'tape') st.tapes--; else this.undo(st, st.gift.plan.at(-1).ids.at(-1)); st.gift.to(S.FOLDING); }
    this.emit('reopened', { station: st.i, gift: g, what: bow ? 'bow' : 'tape' });
  }
  jamChute(g) { this.jam = 3; this.emit('jam', { gift: g }); }
  takeTape(g) { if (!this.tape.holder) { this.tape.holder = g; this.emit('tapeTaken', { gift: g }); } }
  returnTape() { if (this.tape.holder) { const g = this.tape.holder; this.tape.holder = null; this.emit('tapeBack', { gift: g }); } }
  takeSlot(g) {
    const used = new Set(this.gifts.filter((o) => o !== g && o.slot >= 0).map((o) => o.slot));
    const owned = BASE_SLOTS + this.level('holding');
    for (let i = 0; i < SLOTS.length; i++) if (!used.has(i) && (i < owned || i >= BASE_SLOTS + HOLDING_SLOTS)) return i;
    return used.has(3) ? 4 : 3;
  }

  // ------------------------------------------------------------------ the belt
  live(pred) { return this.gifts.filter(pred).length; }
  pickGift() {
    const hazards = this.live((g) => g.def.disruptive && !g.secured);
    if (this.event?.id === 'batch' && this.event.gift) return this.event.gift;
    // each newly unlocked present is guaranteed an early appearance
    if (this.intro.length && (this.tutorial || this.spawned === 0 || this.spawned % 2 === 0 || this.spawned >= 6)) {
      const i = this.intro.findIndex((id) => !GIFTS[id].disruptive || hazards < this.cfg.hazards);
      if (i >= 0) return this.intro.splice(i, 1)[0];
    }
    const last = this.recent[this.recent.length - 1], prev = this.recent[this.recent.length - 2];
    const ok = this.pool.filter((id) => (!GIFTS[id].disruptive || hazards < this.cfg.hazards) && !(id === last && id === prev));
    return this.rng.weighted(ok, (id) => (GIFTS[id].weight ?? 1) * (id === last ? 0.15 : this.recent.includes(id) ? 0.55 : 1) * (GIFTS[id].night === this.night ? 1.35 : 1));
  }
  /** Presents get livelier with every night, and through each shift. */
  get pace() { return this.tutorial ? 1 : this.endless ? 1.25 + Math.min(0.5, this.stats.delivered * 0.012) : (PACE[this.night - 1] ?? 1) * (1 + RUSH * clamp(1 - this.timeLeft / this.totalTime, 0, 1)); }
  pickMods(def) {
    const mods = [];
    const force = this.event?.id === 'golden' && !this.event.used;
    if (force && modAllowed(def, 'golden')) { mods.push('golden'); this.event.used = true; }
    if (this.tutorial || this.spawned < 2) return mods;
    const goldChance = 0.02 * (1 + this.level('golden'));
    if (this.night > 1 && !mods.length && this.rng() < goldChance) mods.push('golden');
    while (mods.length < this.cfg.maxMods && this.rng() < this.cfg.modifiers * (mods.length ? 0.45 : 1)) {
      const ok = Object.keys(MODIFIERS).filter((m) => m !== 'golden' && MODIFIERS[m].night <= this.night && modAllowed(def, m) && mods.every((x) => compatible(x, m)));
      if (!ok.length) break;
      mods.push(this.rng.weighted(ok, (m) => MODIFIERS[m].weight));
    }
    return mods;
  }
  spawn(id = this.pickGift(), mods) {
    const g = new Gift(id, mods ?? this.pickMods(GIFTS[id]));
    g.x = BELT.x0; g.y = BELT.y; g.z = BELT.z; g.speed *= this.pace;
    const [item, note] = this.rng.pick(ORDERS[id]);
    g.order = { to: this.rng.pick(KIDS), item, note };
    this.gifts.push(g); this.spawned++;
    this.recent.push(id); if (this.recent.length > 3) this.recent.shift();
    if (!this.stats.discovered.includes(id)) this.stats.discovered.push(id);
    this.emit('spawn', { gift: g });
    return g;
  }
  get beltLine() { return this.gifts.filter((g) => g.state === S.QUEUED || g.state === S.ARRIVING || g.state === S.AVAILABLE); }
  stepBelt(dt) {
    const line = this.beltLine, rush = this.event?.id === 'rush' ? 1.8 : 1;
    this.beltMoving = false; this.beltV = 0;
    if (this.brakeT > 0) return;
    this.spawnT -= dt * rush;
    const limit = this.tutorial ? 1 : 3;
    if (this.spawnT <= 0 && line.length < limit && !(this.tutorial && this.gifts.length)) { this.spawnT = this.cfg.interval; this.spawn(); }
    line.forEach((g, i) => {
      const goal = BELT.waits[i] ?? BELT.x0; g.anim = 'look';
      if (g.x < goal) { g.x = Math.min(goal, g.x + TIMING.beltSpeed * rush * dt); this.beltMoving = true; this.beltV = TIMING.beltSpeed * rush; }
      g.y = BELT.y;
      if (i === 0 && g.state === S.QUEUED) g.to(S.ARRIVING);
      if (i === 0 && g.x >= BELT.waits[0] - 0.001) g.to(S.AVAILABLE);
    });
    if (this.gifts.some((g) => g.kin && g.tween && g.x < BELT.x1)) { this.beltMoving = true; this.beltV = TIMING.beltSpeed; }
    const first = line[0];
    if (first?.state === S.AVAILABLE && this.benchCount < this.benchCap) {
      first.to(S.ACTIVE); first.slot = this.takeSlot(first); first.age = 0;
      const q = this.slotPos(first), p = this.table.free(q.x, q.z, first.r, this.bodies, first) || q;
      if (first.has('express') && first.expressT === null) first.expressT = ECONOMY.expressTime;
      // off the end of the belt over the steel plate, then along the bench to a free spot; it shoulders loose things aside
      first.kin = true; const v = TIMING.beltSpeed, done = () => { first.kin = false; this.emit('land', { gift: first, first: true }); };
      const mid = { x: -2.72, z: BELT.z }; first.moveTo(mid.x, mid.z, 0, (mid.x - first.x) / v, () => first.moveTo(p.x, p.z, 0, clamp(dist(mid, p) / v, 0.12, 0.8), done));
      this.emit('arrive', { gift: first });
    }
  }

  // ------------------------------------------------------------------ per frame
  stepGift(g, dt) {
    g.t += dt;
    const frozenTime = this.brakeT > 0;
    if (g.expressT > 0 && !this.tutorial) { g.expressT -= dt; if (g.expressT <= 0) { g.expressT = 0; this.emit('expressLate', { gift: g }); } }
    g.stepTween(dt); g.pose.fall += ((g.b.down ? 1 : 0) - g.pose.fall) * Math.min(1, dt * 11);
    const c = CONTROLLERS[g.def.behavior], st = g.station;
    if (g.state === S.ACTIVE && !g.tween) {
      if (g.thaw || frozenTime) { g.want = STILL; if (frozenTime) g.vx = g.vz = 0; g.anim = 'idle'; }
      else { if (!g.b.ready) { g.b.ready = true; c.enter(g, this); } g.age += dt; c.update(g, dt, this); }
    } else if (g.state === S.ESCAPING && !g.tween) {
      if (g.t > 0.15 && g.y <= 0) { g.to(S.ACTIVE); this.emit('land', { gift: g }); }
    } else if (g.state === S.NEUTRALIZING) {
      g.want = STILL;
      if (g.t >= g.b.dur) {
        if (g.h.regions) g.covered[g.b.region] = true;
        g.uses++;
        if (g.uses >= g.usesNeeded) { this.secure(g); if (st) st.rage = 0; }
        else { g.to(g.station ? S.ON_STATION : S.ACTIVE); this.emit('partly', { gift: g, left: g.usesNeeded - g.uses }); }
      }
    } else if (g.state === S.SECURED) g.want = STILL;
    else if (g.state === S.HELD) {
      g.y += (HOLD_Y - g.y) * Math.min(1, dt * 14);
      if (!g.secured && !g.thaw && g.h.struggle && !frozenTime) {
        g.b.grip += dt * g.speed; g.pose.alert = Math.min(1, g.b.grip / g.h.struggle);
        if (!g.b.squirm && g.b.grip > g.h.struggle - 1) { g.b.squirm = true; this.emit('squirm', { gift: g }); }
        if (g.b.grip > g.h.struggle) this.slip(g);
      }
    }
    // good moods wear off, unless the lid is already shut
    if (g.secured && g.def.calms && !g.contained && !this.tutorial && g.state !== S.NEUTRALIZING && !frozenTime) {
      g.calmT -= dt; if (g.calmT <= 0) { g.secured = false; g.uses = 0; g.b.ready = false; g.drag = 5; if (g.state === S.SECURED) g.to(S.ACTIVE); if (g.state === S.HELD) g.b.grip = 0; g.anim = 'look'; this.emit('wokeUp', { gift: g }); }
    }
    if (st && !g.secured && !g.tween && !g.thaw && !frozenTime && (g.state === S.ON_STATION || g.state === S.FOLDING)) {
      c.inside?.(g, dt, this, st);
      if (st.wrap === 'crate') this.stepRage(st, dt * g.speed);
      else if (!g.b.down && g.t > g.h.restless / g.speed && !Object.values(st.flaps).some((f) => f.on)) { this.spring(st, 2.6, true); this.emit('hopOff', { gift: g }); }
    }
    if (g.secured) { g.pose.open += (0 - g.pose.open) * Math.min(1, dt * 14); g.pose.inflate = g.pose.open * ((g.def.params.grow ?? 1) - 1); }
    if (g.body) g.pose.moving = Math.hypot(g.vx, g.vz) > 0.08 ? 1 : 0;
    if (g.state !== S.HELD) faceStep(g, dt);
  }
  /** Shut in cardboard and not happy about it: shakes, then a flap flies open and the box starts to give (view/damage.js shows how), then it leaves. */
  stepRage(st, dt) {
    const g = st.gift, was = st.rage; st.rage += dt / g.h.rage; g.anim = st.rage > 0.5 ? 'swat' : 'struggle'; const past = (k) => was < k && st.rage >= k;
    if (past(0.2) || past(0.36)) this.emit('boxShake', { station: st.i, gift: g });
    if (past(0.5)) { const s = Object.keys(st.flaps).filter((k) => isCard(k) && st.flaps[k].on).pop(); if (s) st.flaps[s].on = false; this.emit('boxTear', { station: st.i, gift: g, side: s }); }
    if (past(0.68) || past(0.85)) this.emit('boxShake', { station: st.i, gift: g });
    if (st.rage >= 1) this.breakout(st);
  }
  stepStation(st, dt) {
    if (st.block > 0) st.block -= dt;
    const foldT = this.foldTime();
    for (const [k, f] of Object.entries(st.flaps)) { if (st.torn[k]) { f.t += (0.46 - f.t) * Math.min(1, dt * 8); continue; } if (f.on && f.t < 1) f.t = Math.min(1, f.t + dt / foldT); else if (!f.on && f.t > 0 && !f.held) f.t = Math.max(0, f.t - dt / 0.25); }
    const g = st.gift;
    if (!g || g.tween) return;
    if (g.secured) { st.time += dt; st.rage = Math.max(0, st.rage - dt); }
    const stage = this.stage(st);
    const folded = Object.values(st.flaps).every((f) => !f.on || f.t > 0.95) && stage !== 'paper';
    if (stage === 'lid' && g.secured && Object.keys(st.flaps).every((k) => !isCard(k) || st.flaps[k].t > 0.97 && st.flaps[k].on)) { g.contained = true; st.auto = 0; this.emit('contained', { station: st.i, gift: g }); return; }
    if (st.queueTape && stage === 'tape') { if (folded) { st.queueTape = false; this.applyTape(st); } }
    if (st.taping && stage !== 'tape') { st.taping = st.autoTape = false; st.tapeT = 0; }
    if (st.taping) {
      const auto = st.autoTape;
      st.tapeT += dt / (auto ? TIMING.autoTape : TIMING.tape * (1 - 0.2 * this.level('tape')));
      if (st.tapeT >= 1) { st.taping = false; st.tapeT = 0; st.tapes++; st.autoTape = false; this.emit('taped', { station: st.i, left: this.step(st)?.name === 'tape' ? 1 : 0 }); }
    }
    if (folded && !this.step(st) && !this.sealed(st) && this.papered(st)) { if (!g.secured && !g.h.regions) this.secure(g); g.to(S.FOLDING); if (g.to(S.SEALED)) this.emit('sealed', { station: st.i, gift: g }); }
    if (st.ribboning) { st.ribbonT += dt / TIMING.ribbon; if (st.ribbonT >= 1) { st.ribboning = false; st.ribboned = true; this.emit('ribboned', { station: st.i, gift: g }); } }
    if (st.bowing) {
      st.bowT += dt / TIMING.bow;
      if (st.bowT >= 1) { st.bowing = false; st.bowed = true; g.to(S.DECORATED); this.emit('decorated', { station: st.i, gift: g }); }
    }
    // machinery
    if (!g.secured || st.block > 0 || st.carried) return;
    st.auto += dt;
    const machine = this.level('wrapper') && st.i === 0;
    const next = (machine || (stage === 'ends' && this.level('corner'))) && st.auto > TIMING.autoFold ? this.open(st)[0] : null;
    if (stage === 'paper') { if ((machine || this.level('cutter')) && st.auto > TIMING.autoCut) { this.emit('machine', { station: st.i }); this.cutPaper(st, 1, true); } }
    else if (next) {
      st.auto = 0; this.emit('machine', { station: st.i }); if (st.torn[next]) this.patch(st, next); else this.fold(st, next, 0, null);
    } else if (stage === 'tape' && folded && !st.taping && (machine || this.level('taper')) && st.auto > 0.3) {
      st.auto = 0; st.taping = true; st.autoTape = true; st.tapeT = 0; this.emit('tapeStart', { station: st.i, auto: true });
    } else if (stage === 'ribbon' && !st.ribboning && (machine || this.level('ribbon')) && st.auto > 0.25) { st.auto = 0; this.applyRibbon(st, 0, null);
    } else if (stage === 'bow' && !st.bowing && (machine || this.level('bow')) && st.auto > 0.25) { st.auto = 0; this.applyBow(st, null); }
  }
  /** The hired elf. It uses the same moves as the player, so every rule about paper, jams and rewards still holds: it never
   *  calms anybody, never touches a present that is not settled, and keeps its hands off whatever you are holding. */
  stepElf(dt) {
    const l = this.level('elf'); if (!l || this.tutorial || this.brakeT > 0) return;
    for (const st of this.stations) {
      const g = st.gift, mine = st.i === this.stations.length - 1, busy = st.carried || Object.values(st.flaps).some((f) => f.held); if (!g || g.tween || busy) { st.elf = 0; st.shy = busy ? TIMING.elfShy : 0; continue; }
      const stage = this.stage(st); if (st.elfStage !== stage) { st.elfStage = stage; st.elf = 0; } st.elf = (st.elf || 0) + dt; st.shy = Math.max(0, (st.shy || 0) - dt);
      if (stage === 'done') { if (st.elf > TIMING.elfShip[l] && this.jam <= 0 && this.dispatch(st)) this.emit('helper', { act: 'ship', station: st.i }); continue; }
      if (l < 2 || !mine || !g.secured || st.shy > 0 || st.block > 0 || st.taping || st.bowing || st.ribboning || st.elf < TIMING.elfWork[l] || (l < 3 && g.def.difficulty !== 'easy') || (this.level('wrapper') && st.i === 0)) continue;
      const side = this.open(st)[0], torn = Object.keys(st.torn).find((k) => st.torn[k]); let done = false;
      if (torn) done = this.patch(st, torn) === true; else if (stage === 'paper') done = !this.level('cutter') && this.cutPaper(st, 1, true); else if (side) done = !(stage === 'ends' && this.level('corner')) && this.fold(st, side, 0, null); else if (stage === 'ribbon') done = !this.level('ribbon') && this.applyRibbon(st, 0, null); else if (stage === 'tape' && !this.level('taper') && !this.tape.holder && !st.queueTape) done = this.applyTape(st, 0, null); else if (stage === 'bow' && !this.level('bow')) done = this.applyBow(st, null);
      if (done) { st.elf = 0; this.emit('helper', { act: torn ? 'patch' : side ? 'fold' : stage, side: torn || side, station: st.i }); }
    }
  }
  stepEvents(dt) {
    if (this.tutorial || !this.cfg.events.length) return;
    if (this.event) { this.event.t -= dt; if (this.event.t <= 0) { const id = this.event.id; this.event = null; this.emit('eventEnd', { id }); } return; }
    this.eventCd -= dt;
    if (this.eventCd > 0 || this.timeLeft < 20) return;
    this.eventCd = this.rng.range(32, 50);
    this.startEvent(this.rng.pick(this.cfg.events));
  }
  startEvent(id) {
    const T = { golden: 8, double: 14, flicker: 5, rush: 12, batch: 9 };
    this.event = { id, t: T[id] };
    if (id === 'batch') this.event.gift = this.rng.pick(this.pool.filter((g) => !GIFTS[g].disruptive));
    this.emit('event', { id, gift: this.event.gift, time: T[id] });
  }
  update(dt) {
    if (this.over) return;
    this.clock += dt;
    this.brakeT = Math.max(0, this.brakeT - dt); this.brakeCd = Math.max(0, this.brakeCd - dt); this.jam = Math.max(0, this.jam - dt);
    this.stepBelt(dt);
    for (const g of [...this.gifts]) this.stepGift(g, dt);
    this.table.update(dt, this.bodies, this.solids); this.feed(dt);
    for (const st of this.stations) this.stepStation(st, dt);
    this.stepElf(dt); this.stepEvents(dt);
    this.cursor.speed = Math.max(0, this.cursor.speed - dt * 60);
    const snacks = this.level('snacks');
    if (snacks && !this.tutorial) {
      this.snackCd = Math.max(0, this.snackCd - dt);
      const hungry = this.snackCd <= 0 && this.gifts.find((g) => g.def.family === 'creature' && !g.secured && !g.tween && !g.thaw && ((g.state === S.ACTIVE && g.t > 0.6) || (g.station && g.station.rage > 0.2)));
      if (hungry) { this.snackCd = TIMING.snackCooldown[snacks]; this.emit('snack', { gift: hungry }); this.useTool(hungry.method, hungry); }
    }
    if (this.tutorial) return;
    if (this.combo > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) { const tier = ECONOMY.combo.find(([m]) => this.combo >= m)[0]; this.combo = Math.max(0, (ECONOMY.combo.find(([m]) => m < tier) || [0])[0]); this.comboT = 8; this.emit('comboMelt', {}); }
    }
    this.timeLeft -= dt;
    if (!this.warned && this.timeLeft < 30) { this.warned = true; this.emit('hurry', { short: this.quota - this.stats.delivered }); }
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(); }
  }
  /** Food held close enough to a mouth gets eaten. */
  feed(dt) {
    const o = this.offer; if (!o) return;
    const g = this.gifts.find((q) => q.method === o.tool && q.def.family === 'creature' && !q.secured && !q.thaw && !q.tween && (q.state === S.ACTIVE || q.state === S.ON_STATION || q.state === S.FOLDING) && dist(q, o) < 0.72 + (q.station ? 0.15 : 0));
    this.nibble = g ? (this.nibble || 0) + dt : 0;
    if (this.nibble > 0.3) { this.nibble = 0; if (this.useTool(o.tool, g) === 'ok') { this.offer = null; this.emit('fed', { gift: g, tool: o.tool }); } }
  }
  endTutorial() { this.tutorial = false; this.spawnT = 0.3; this.emit('tutorialDone', {}); }
}
