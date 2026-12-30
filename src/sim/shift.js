// One working night, with no knowledge of rendering, input or sound. Everything the player can do is a method here;
// everything that happens is an event. The balance bots, the unit tests and the real game all drive this same class.
import { Emitter, makeRng, clamp, dist } from '../core/util.js';
import { GIFTS, GIFT_IDS } from '../config/gifts.js';
import { MODIFIERS, compatible, modAllowed } from '../config/modifiers.js';
import { ECONOMY, TIMING, comboMultiplier } from '../config/economy.js';
import { NIGHTS, ENDLESS } from '../config/nights.js';
import { BELT, SLOTS, BASE_SLOTS, HOLDING_SLOTS, STATIONS } from '../config/layout.js';
import { KIDS, ORDERS } from '../config/orders.js';
import { Gift, S } from './gift.js';
import { CONTROLLERS, faceStep } from './behaviors.js';

export const FLAPS = ['L', 'R', 'F', 'B'];
const PAIR = { L: 'R', R: 'L', F: 'B', B: 'F' };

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
    this.stations = STATIONS.slice(0, 1 + this.level('station')).map((_, i) => this.freshStation(i));
    this.tape = { holder: null };
    this.cursor = { x: 0, z: 3, speed: 0 };
    this.combo = 0; this.comboT = 0;
    this.insurance = this.level('insurance');
    this.stats = { delivered: 0, perfect: 0, coins: 0, maxCombo: 0, escapes: 0, tears: 0, discovered: [], wrapped: {}, escaped: {}, mods: {} };
    this.spawnT = 0.2; this.recent = []; this.spawned = 0;
    this.pool = GIFT_IDS.filter((id) => GIFTS[id].night <= night);
    this.intro = tutorial ? ['cat', 'cactus', 'basketball'] : this.shuffle([...this.cfg.unlocks]);
    this.brakeT = 0; this.brakeCd = 0; this.snackCd = 2;
    this.jam = 0;
    this.event = null; this.eventCd = this.rng.range(38, 55);
    this.over = false; this.quotaMet = false; this.warned = false;
    this.calmTime = TIMING.calm;
  }
  level(id) { return this.up[id] || 0; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  freshStation(i) {
    return { i, gift: null, flaps: { L: { t: 0, on: false }, R: { t: 0, on: false }, F: { t: 0, on: false }, B: { t: 0, on: false } }, tapes: 0, tapeT: 0, taping: false, bowT: 0, bowing: false, bowed: false, hp: 0, block: 0, auto: 0, time: 0, pattern: 0, wait: 0 };
  }

  // ------------------------------------------------------------------ queries
  stage(st) {
    if (!st.gift) return 'empty';
    if (!st.flaps.L.on || !st.flaps.R.on) return 'sides';
    if (!st.flaps.F.on || !st.flaps.B.on) return 'ends';
    if (st.tapes < st.gift.tapeNeeded) return 'tape';
    if (!st.bowed) return 'bow';
    return 'done';
  }
  slotPos(g) { return SLOTS[g.slot] ?? SLOTS[0]; }
  get benchCap() { return Math.min(BASE_SLOTS + HOLDING_SLOTS, this.cfg.bench + this.level('holding')); }
  get benchCount() { return this.gifts.filter((g) => g.onBench).length; }
  freeStation() { return this.stations.find((s) => !s.gift); }
  crowded(x, z, self) { return this.gifts.some((o) => o !== self && o.onBench && Math.hypot(o.x - x, o.z - z) < 0.75) || this.stations.some((s) => s.gift && Math.hypot(STATIONS[s.i].x - x, STATIONS[s.i].z - z) < 0.9); }
  touching(g, r) { return this.gifts.find((o) => o !== g && o.onBench && !o.tween && dist(o, g) < r); }
  /** A station whose paper can still be got at. */
  exposedStation(by) {
    if (this.tutorial) return null;
    const open = this.stations.filter((s) => s.gift && s.gift !== by && s.gift.secured && ['sides', 'ends'].includes(this.stage(s)) && s.block <= 0);
    return open.find((s) => s.flaps.L.on || s.flaps.R.on) || open[0] || null;
  }
  foldTime() { return TIMING.fold * (1 - 0.11 * this.level('nimble')); }

  // ------------------------------------------------------------------ player actions
  useTool(tool, g) {
    const onStation = g.state === S.ON_STATION && !g.secured;
    if (!(g.state === S.ACTIVE || onStation)) return 'no';
    if (g.thaw) return 'frozen';
    const c = CONTROLLERS[g.def.behavior];
    if (g.method !== tool) { g.mistakes++; this.emit('wrongTool', { gift: g, tool }); return 'wrong'; }
    if (c.canApply && !c.canApply(g)) { this.emit('badTiming', { gift: g, tool }); return 'timing'; }
    if (this.tape.holder === g) this.returnTape();
    const quick = tool === 'pad' || tool === 'band' || tool === 'shield' ? 0 : this.level('restraints') * 0.25;
    g.tween = null; g.y = 0;
    if (g.station) { g.x = STATIONS[g.station.i].x; g.z = STATIONS[g.station.i].z; }
    g.to(S.NEUTRALIZING);
    g.b.tool = tool; g.b.warn = 0; g.b.dur = TIMING.neutralize * (g.usesNeeded > 1 ? 0.6 : 1) * (1 - quick);
    this.emit('neutralizing', { gift: g, tool, dur: g.b.dur });
    return 'ok';
  }
  tap(g) {
    if (g.thaw && g.state === S.ACTIVE) {
      g.thaw--; this.emit('crack', { gift: g, left: g.thaw });
      return true;
    }
    if (g.state !== S.ACTIVE && !(g.state === S.ON_STATION && !g.secured)) return false;
    return CONTROLLERS[g.def.behavior].tap?.(g, this) || false;
  }
  secure(g) {
    if (g.secured) return;
    g.secured = true; g.tween = null; g.y = 0;
    CONTROLLERS[g.def.behavior].secured?.(g, this);
    g.pose.moving = 0; g.pose.alert = 0; g.pose.spikes = 0;
    if (g.station) { g.to(S.ON_STATION); }
    else { g.to(S.SECURED); this.settle(g); }
    this.emit('secured', { gift: g });
  }
  /** Loose or secured presents glide back to their own resting place, so nothing ends up out of reach. */
  settle(g) { const p = this.slotPos(g); if (dist(g, p) > 0.05) g.moveTo(p.x, p.z, 0.12, clamp(dist(g, p) / 5, 0.15, 0.45)); }

  grab(g) {
    if (g.state === S.ON_STATION && Object.values(g.station.flaps).some((f) => f.on)) return false;
    if (![S.ACTIVE, S.SECURED, S.ON_STATION].includes(g.state) || (g.tween && g.state !== S.ACTIVE && g.state !== S.SECURED)) return false;
    if (this.tape.holder === g) return false;
    if (g.station) { const st = g.station; Object.assign(st, this.freshStation(st.i)); g.station = null; if (g.slot < 0) g.slot = this.takeSlot(g); }
    g.tween = null; g.to(S.HELD); this.emit('grab', { gift: g });
    return true;
  }
  drag(g, x, z) { if (g.state === S.HELD) { g.x = x; g.z = z; } }
  drop(g) {
    if (g.state !== S.HELD) return;
    g.y = 0;
    const st = this.stations.filter((s) => !s.gift).sort((a, b) => dist(g, STATIONS[a.i]) - dist(g, STATIONS[b.i]))[0];
    if (st && dist(g, STATIONS[st.i]) < 1.25) return this.place(g, st);
    if (g.secured) { g.to(S.SECURED); this.settle(g); }
    else { g.to(S.ACTIVE); g.x = clamp(g.x, -2.7, 3.2); g.z = clamp(g.z, -0.45, 1.3); }
    this.emit('drop', { gift: g });
  }
  /** Click-to-place: the present hops to a free station by itself. */
  place(g, st = this.freeStation()) {
    if (!st || st.gift || ![S.HELD, S.SECURED, S.ACTIVE].includes(g.state)) return false;
    Object.assign(st, this.freshStation(st.i));
    st.gift = g; g.station = st; g.slot = -1; st.hp = this.level('paper'); st.pattern = this.rng.int(5);
    g.to(S.ON_STATION);
    const p = STATIONS[st.i], far = dist(g, p);
    g.moveTo(p.x, p.z, far > 0.6 ? 0.5 : 0.1, far > 0.6 ? 0.34 : 0.14, () => this.emit('placed', { gift: g, station: st.i }));
    return true;
  }
  /** Folds one flap (or its pair with Double Fold). `from` is the progress a drag already made. */
  fold(st, side, from = 0) {
    const g = st.gift;
    if (!g || st.block > 0 || g.tween || g.state === S.NEUTRALIZING) return false;
    const stage = this.stage(st);
    if (stage !== 'sides' && stage !== 'ends') return false;
    if (!g.secured) { this.burst(st); return false; }
    const legal = stage === 'sides' ? ['L', 'R'] : ['F', 'B'];
    if (!legal.includes(side) || st.flaps[side].on) side = legal.find((s) => !st.flaps[s].on);
    const go = (s) => { const f = st.flaps[s]; if (f.on) return; f.on = true; f.t = Math.max(f.t, from); this.emit('fold', { station: st.i, side: s, gift: g }); };
    go(side);
    if (this.level('double')) go(PAIR[side]);
    g.to(S.FOLDING);
    return true;
  }
  applyTape(st, from = 0) {
    if (this.stage(st) !== 'tape' || st.taping || st.block > 0) return false;
    if (this.tape.holder) { this.emit('noTape', { station: st.i, holder: this.tape.holder }); return 'stolen'; }
    if (st.flaps.F.t < 0.6 || st.flaps.B.t < 0.6) { st.queueTape = true; return true; }
    st.taping = true; st.tapeT = from; this.emit('tapeStart', { station: st.i });
    return true;
  }
  applyBow(st) {
    if (this.stage(st) !== 'bow' || st.bowing) return false;
    st.bowing = true; st.bowT = 0; this.emit('bowStart', { station: st.i });
    return true;
  }
  dispatch(st) {
    const g = st.gift;
    if (this.stage(st) !== 'done' || g.state !== S.DECORATED || this.over) return false;
    if (this.jam > 0) { this.emit('jammed', { station: st.i }); return 'jammed'; }
    if (!g.to(S.DISPATCHED)) return false;                    // the only road to a reward, and it runs once per present
    const R = ECONOMY, par = R.perfectPar + (g.tapeNeeded - 1) * 3;
    const perfect = g.mistakes === 0 && st.time <= par;
    this.combo++; this.comboT = R.comboTimeout;
    const mult = comboMultiplier(this.combo), rose = mult > comboMultiplier(this.combo - 1);
    let coins = R.reward[g.def.difficulty] * (1 + 0.1 * this.level('bonus'));
    if (perfect) coins *= 1 + R.perfectBonus + 0.15 * this.level('quality');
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
    const pattern = st.pattern;
    Object.assign(st, this.freshStation(st.i));
    if (this.endless) this.timeLeft = Math.min(this.totalTime, this.timeLeft + Math.max(ENDLESS.timeFloor, ENDLESS.timePerDelivery - ENDLESS.timeDecay * s.delivered));
    this.emit('delivered', { gift: g, station: st.i, coins, perfect, combo: this.combo, mult, rose, express, pattern });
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
  burst(st) {
    const g = st.gift;
    if (!g || g.secured || !g.to(S.ESCAPING)) return;
    this.countEscape(g);
    Object.assign(st, this.freshStation(st.i)); st.block = 0.5;
    g.station = null; g.slot = this.takeSlot(g);
    const p = this.slotPos(g);
    g.moveTo(p.x, p.z, 1.1, 0.7, () => { g.to(S.ACTIVE); this.emit('land', { gift: g }); });
    this.emit('burst', { gift: g, station: st.i });
  }
  leaveDesk(g) {
    if (!g.to(S.ESCAPING)) return;
    this.countEscape(g);
    if (this.tape.holder === g) this.returnTape();
    const out = g.x > 0.4 ? { x: Math.min(g.x + 0.6, 3), z: 3.4 } : { x: g.x - 0.4, z: 3.4 };
    this.emit('leftDesk', { gift: g });
    g.moveTo(out.x, out.z, 1.2, 0.8, () => {
      g.to(S.QUEUED); g.x = BELT.x0; g.z = BELT.z; g.y = BELT.y; g.slot = -1; g.age = 0; g.b = {};
      this.gifts.splice(this.gifts.indexOf(g), 1); this.gifts.push(g);
    });
  }
  damage(st, cause, g) {
    if (st.block > 0) return;
    if (st.hp > 0) { st.hp--; this.emit('paperHeld', { station: st.i, cause, gift: g, left: st.hp }); return; }
    const last = ['B', 'F', 'R', 'L'].find((s) => st.flaps[s].on);
    if (last) { st.flaps[last].on = false; if (this.level('double')) st.flaps[PAIR[last]].on = false; }
    st.block = 0.7; st.hp = this.level('paper'); st.gift.mistakes++; this.stats.tears++;
    this.emit('paperTorn', { station: st.i, cause, gift: g });
  }
  reopen(st, g) {
    st.bowed = st.bowing = false; st.bowT = 0; st.taping = false; st.tapes = 0; st.tapeT = 0;
    st.flaps.F.on = st.flaps.B.on = false; st.block = 0.5; st.gift.mistakes++;
    st.gift.to(S.FOLDING);
    this.emit('reopened', { station: st.i, gift: g });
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
    if (this.intro.length && (this.spawned === 0 || this.spawned % 2 === 0 || this.spawned >= 6)) {
      const i = this.intro.findIndex((id) => !GIFTS[id].disruptive || hazards < this.cfg.hazards);
      if (i >= 0) return this.intro.splice(i, 1)[0];
    }
    const last = this.recent[this.recent.length - 1], prev = this.recent[this.recent.length - 2];
    const ok = this.pool.filter((id) => (!GIFTS[id].disruptive || hazards < this.cfg.hazards) && !(id === last && id === prev));
    return this.rng.weighted(ok, (id) => (id === last ? 0.15 : this.recent.includes(id) ? 0.55 : 1) * (GIFTS[id].night === this.night ? 1.35 : 1));
  }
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
    g.x = BELT.x0; g.y = BELT.y; g.z = BELT.z;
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
    this.beltMoving = false;
    if (this.brakeT > 0) return;
    this.spawnT -= dt * rush;
    const limit = this.tutorial ? 1 : 3;
    if (this.spawnT <= 0 && line.length < limit && !(this.tutorial && this.gifts.length)) { this.spawnT = this.cfg.interval; this.spawn(); }
    line.forEach((g, i) => {
      const goal = BELT.waits[i] ?? BELT.x0;
      if (g.x < goal) { g.x = Math.min(goal, g.x + TIMING.beltSpeed * rush * dt); this.beltMoving = true; }
      g.y = BELT.y;
      if (i === 0 && g.state === S.QUEUED) g.to(S.ARRIVING);
      if (i === 0 && g.x >= BELT.waits[0] - 0.001) g.to(S.AVAILABLE);
    });
    const first = line[0];
    if (first?.state === S.AVAILABLE && this.benchCount < this.benchCap) {
      first.to(S.ACTIVE); first.slot = this.takeSlot(first); first.age = 0;
      const p = this.slotPos(first);
      if (first.has('express') && first.expressT === null) first.expressT = ECONOMY.expressTime;
      first.moveTo(p.x, p.z, 0.75, 0.5, () => { this.emit('land', { gift: first, first: true }); });
      this.emit('arrive', { gift: first });
    }
  }

  // ------------------------------------------------------------------ per frame
  stepGift(g, dt) {
    g.t += dt;
    const frozenTime = this.brakeT > 0;
    if (g.expressT > 0 && !this.tutorial) { g.expressT -= dt; if (g.expressT <= 0) { g.expressT = 0; this.emit('expressLate', { gift: g }); } }
    g.stepTween(dt);
    const c = CONTROLLERS[g.def.behavior];
    if (g.state === S.ACTIVE && !g.thaw && !frozenTime) {
      if (!g.b.ready && !g.tween) { g.b.ready = true; c.enter(g, this); }
      if (g.b.ready && (!g.tween || g.b.phase)) { g.age += dt; c.update(g, dt, this); }
    } else if (g.state === S.NEUTRALIZING) {
      if (g.t >= g.b.dur) {
        g.uses++;
        if (g.uses >= g.usesNeeded) this.secure(g);
        else { g.to(g.station ? S.ON_STATION : S.ACTIVE); this.emit('partly', { gift: g }); }
      }
    } else if (g.state === S.SECURED && g.def.calms && !this.tutorial) {
      g.calmT -= dt;
      if (g.calmT <= 0) { g.secured = false; g.uses = 0; g.to(S.ACTIVE); g.b.ready = false; this.emit('wokeUp', { gift: g }); }
    } else if (g.state === S.ON_STATION && !g.secured && !g.tween && !g.thaw && g.t > 2.6 && !this.tutorial) {
      const st = g.station; Object.assign(st, this.freshStation(st.i)); g.station = null; g.slot = this.takeSlot(g);
      if (g.to(S.ESCAPING)) { const p = this.slotPos(g); g.moveTo(p.x, p.z, 0.8, 0.55, () => g.to(S.ACTIVE)); this.emit('hopOff', { gift: g }); }
    }
    if (g.secured) { g.pose.open += (0 - g.pose.open) * Math.min(1, dt * 14); g.pose.inflate = g.pose.open * ((g.def.params.grow ?? 1) - 1); }
    if (g.state !== S.HELD) faceStep(g, dt);
  }
  stepStation(st, dt) {
    if (st.block > 0) st.block -= dt;
    const foldT = this.foldTime();
    for (const s of FLAPS) { const f = st.flaps[s]; if (f.on && f.t < 1) f.t = Math.min(1, f.t + dt / foldT); else if (!f.on && f.t > 0 && !f.held) f.t = Math.max(0, f.t - dt / 0.25); }
    const g = st.gift;
    if (!g || g.tween) return;
    if (g.secured) st.time += dt;
    const stage = this.stage(st);
    const folded = FLAPS.every((s) => st.flaps[s].t > 0.95);
    if (st.queueTape && stage === 'tape') { if (folded) { st.queueTape = false; this.applyTape(st); } }
    if (st.taping) {
      const auto = st.autoTape;
      st.tapeT += dt / (auto ? TIMING.autoTape : TIMING.tape * (1 - 0.2 * this.level('tape')));
      if (st.tapeT >= 1) { st.taping = false; st.tapeT = 0; st.tapes++; st.autoTape = false; this.emit('taped', { station: st.i, left: g.tapeNeeded - st.tapes }); if (st.tapes >= g.tapeNeeded) { g.to(S.SEALED); this.emit('sealed', { station: st.i, gift: g }); } }
    }
    if (st.bowing) {
      st.bowT += dt / TIMING.bow;
      if (st.bowT >= 1) { st.bowing = false; st.bowed = true; g.to(S.DECORATED); this.emit('decorated', { station: st.i, gift: g }); }
    }
    // machinery
    if (!g.secured || st.block > 0) return;
    st.auto += dt;
    const machine = this.level('wrapper') && st.i === 0;
    if ((stage === 'sides' || stage === 'ends') && machine && st.auto > TIMING.autoFold) {
      st.auto = 0; const legal = stage === 'sides' ? ['L', 'R'] : ['F', 'B'];
      this.emit('machine', { station: st.i }); this.fold(st, legal.find((s) => !st.flaps[s].on));
    } else if (stage === 'tape' && folded && !st.taping && (machine || this.level('taper')) && st.auto > 0.3) {
      st.auto = 0; st.taping = true; st.autoTape = true; st.tapeT = 0; this.emit('tapeStart', { station: st.i, auto: true });
    } else if (stage === 'bow' && !st.bowing && (machine || this.level('bow')) && st.auto > 0.25) { st.auto = 0; this.applyBow(st); }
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
    for (const st of this.stations) this.stepStation(st, dt);
    this.stepEvents(dt);
    this.cursor.speed = Math.max(0, this.cursor.speed - dt * 60);
    const snacks = this.level('snacks');
    if (snacks && !this.tutorial) {
      this.snackCd = Math.max(0, this.snackCd - dt);
      const hungry = this.snackCd <= 0 && this.gifts.find((g) => g.def.family === 'creature' && g.state === S.ACTIVE && !g.tween && !g.thaw && g.t > 0.6);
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
  endTutorial() { this.tutorial = false; this.spawnT = 0.3; this.emit('tutorialDone', {}); }
}
