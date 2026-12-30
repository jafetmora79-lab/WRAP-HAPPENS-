import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift } from '../../src/sim/shift.js';
import { S } from '../../src/sim/gift.js';
import { GIFTS, GIFT_IDS } from '../../src/config/gifts.js';
import { MODIFIERS, compatible, modAllowed } from '../../src/config/modifiers.js';
import { UPGRADES } from '../../src/config/upgrades.js';
import { NIGHTS } from '../../src/config/nights.js';
import { ECONOMY } from '../../src/config/economy.js';
import { Bot, playShift } from '../bots.mjs';

const step = (s, sec, fn) => { for (let t = 0; t < sec; t += 1 / 30) { s.update(1 / 30); if (fn?.()) return true; } return false; };
const quiet = (up = {}, night = 5) => { const s = new Shift({ night, upgrades: up, seed: 3 }); s.spawnT = 1e9; s.eventCd = 1e9; s.intro = []; s.timeLeft = 1e5; return s; };
const arrive = (s, id, mods = []) => { const g = s.spawn(id, mods); assert.ok(step(s, 8, () => g.state === S.ACTIVE && !g.tween), `${id} reaches the bench`); return g; };
/** Secures with the real rules: retries while the timing is bad. */
const calm = (s, g) => step(s, 30, () => {
  if (g.secured) return true;
  if (g.state !== S.ACTIVE) return false;
  if (g.thaw || g.method === 'switch' || g.method === 'latch') s.tap(g); else if (s.useTool(g.method, g) === 'timing') s.tap(g);
  return g.secured;
});
const ready = (s, g) => { assert.ok(calm(s, g), `${g.id} can be calmed`); assert.ok(s.place(g)); step(s, 1); return s.stations[0]; };
const wrap = (s, st) => step(s, 20, () => {
  const k = s.stage(st);
  if (k === 'sides') s.fold(st, 'L'); else if (k === 'ends') s.fold(st, 'F');
  else if (k === 'tape') s.applyTape(st); else if (k === 'bow') s.applyBow(st);
  return k === 'done';
});

test('all fifteen gifts exist, three per family', () => {
  assert.equal(GIFT_IDS.length, 15);
  const f = {}; GIFT_IDS.forEach((i) => (f[GIFTS[i].family] = (f[GIFTS[i].family] || 0) + 1));
  assert.deepEqual(Object.values(f), [3, 3, 3, 3, 3]);
});
for (const id of GIFT_IDS) test(`${id}: arrive, calm, wrap, dispatch, one reward`, () => {
  const s = quiet(); let paid = 0; s.on('delivered', (e) => { paid++; assert.ok(e.coins > 0); });
  const g = arrive(s, id); const st = ready(s, g);
  assert.ok(wrap(s, st), 'wrapped'); assert.equal(s.dispatch(st), true); assert.equal(s.dispatch(st), false);
  assert.equal(paid, 1); assert.equal(g.state, S.DISPATCHED); assert.equal(s.gifts.length, 0);
});
for (const id of GIFT_IDS) test(`${id}: every legal modifier pair is still wrappable`, () => {
  const ids = Object.keys(MODIFIERS).filter((m) => modAllowed(GIFTS[id], m));
  for (const a of ids) for (const b of [null, ...ids.filter((m) => compatible(a, m))]) {
    const s = quiet(); const st = ready(s, arrive(s, id, b ? [a, b] : [a]));
    assert.ok(wrap(s, st), `${a}+${b}`); assert.equal(s.dispatch(st), true);
  }
});
for (const id of GIFT_IDS) test(`${id}: wrapping it loose bursts the paper, and it can be recovered`, () => {
  const s = quiet(); const g = arrive(s, id); let burst = 0; s.on('burst', () => burst++);
  assert.ok(step(s, 10, () => s.place(g))); step(s, 0.6);
  s.fold(s.stations[0], 'L'); assert.equal(burst, 1); assert.equal(s.stats.escapes, 1);
  assert.ok(step(s, 3, () => g.state === S.ACTIVE)); ready(s, g);
});
test('loose movers can leave the desk without a rail and never with one', () => {
  for (const id of ['frog', 'basketball', 'robot']) for (const rail of [0, 1]) {
    const s = quiet({ rail }); let left = 0; s.on('leftDesk', () => left++);
    const g = arrive(s, id); step(s, 60);
    assert.equal(left > 0, !rail, `${id} rail=${rail}`); assert.ok(Number.isFinite(g.x + g.z)); assert.ok(calm(s, g));
  }
});
test('presents never drift out of reach', () => {
  for (const id of GIFT_IDS) { const s = quiet({ rail: 1 }); const g = arrive(s, id); arrive(s, 'cactus'); step(s, 90, () => { if (g.state === S.ACTIVE) assert.ok(g.x > -5.2 && g.x < 4 && g.z > -1 && g.z < 1.6, `${id} ${g.x} ${g.z}`); }); }
});
test('goose and magnet hold the tape hostage; it always comes back', () => {
  for (const id of ['goose', 'magnet']) {
    const s = quiet(); const st = ready(s, arrive(s, 'cactus')); const g = arrive(s, id);
    assert.ok(step(s, 20, () => s.tape.holder === g), id);
    step(s, 3, () => { const k = s.stage(st); if (k === 'sides') s.fold(st, 'L'); if (k === 'ends') s.fold(st, 'F'); return k === 'tape'; });
    if (s.stage(st) === 'tape') assert.equal(s.applyTape(st), 'stolen');
    s.tap(g); assert.equal(s.tape.holder, null);
    step(s, 20, () => s.tape.holder === g); calm(s, g); assert.equal(s.tape.holder, null);
  }
});
test('the raccoon reopens a sealed present but costs no money', () => {
  const s = quiet(); s.stats.coins = 50; const st = ready(s, arrive(s, 'cactus')); wrap(s, st);
  arrive(s, 'raccoon'); let re = 0; s.on('reopened', () => re++);
  assert.ok(step(s, 30, () => re)); assert.equal(s.stats.coins, 50); assert.ok(wrap(s, st)); assert.equal(s.dispatch(st), true);
});
test('attackers tear exposed paper; reinforced paper absorbs it', () => {
  for (const id of ['crab', 'fan', 'teeth', 'cat']) for (const paper of [0, 2]) {
    const s = quiet({ paper }); const st = ready(s, arrive(s, 'cactus')); s.fold(st, 'L'); arrive(s, id);
    let torn = 0, held = 0; s.on('paperTorn', () => torn++); s.on('paperHeld', () => held++);
    assert.ok(step(s, 40, () => torn), `${id} attacks`); assert.equal(held, paper);
  }
});
test('every upgrade changes the simulation', () => {
  const s = (up, night) => quiet(up, night);
  assert.ok(s({ nimble: 3 }).foldTime() < s().foldTime());
  assert.equal(s({ holding: 2 }).benchCap, s().benchCap + 2); assert.equal(s({ station: 1 }).stations.length, 2);
  assert.equal(new Shift({ night: 1, upgrades: { overtime: 2 } }).timeLeft, NIGHTS[0].time + 30);
  const pay = (up) => { const x = s(up); let c; x.on('delivered', (e) => (c = e.coins)); const st = ready(x, arrive(x, 'cactus')); wrap(x, st); x.dispatch(st); return c; };
  assert.ok(pay({ bonus: 3 }) > pay({})); assert.ok(pay({ quality: 3 }) > pay({}));
  const auto = (up, stage) => { const x = s(up); const st = ready(x, arrive(x, 'cactus')); step(x, 12, () => { const k = x.stage(st); if (k === stage[0]) { x.fold(st, 'L'); } if (k === stage[1]) x.fold(st, 'F'); if (k === stage[2]) x.applyTape(st); if (k === stage[3]) x.applyBow(st); }); return x.stage(st); };
  assert.equal(auto({ wrapper: 1 }, []), 'done'); assert.equal(auto({ taper: 1 }, ['sides', 'ends', '', 'bow']), 'done'); assert.equal(auto({ bow: 1 }, ['sides', 'ends', 'tape']), 'done'); assert.equal(auto({}, []), 'sides');
  const d = s({ double: 1 }); const st = ready(d, arrive(d, 'cactus')); d.fold(st, 'L'); assert.equal(d.stage(st), 'ends');
  const time = (up, id) => { const x = s(up); const g = arrive(x, id); let t = 0; x.useTool(g.method, g); step(x, 5, () => { t++; return g.secured; }); return t; };
  assert.ok(time({ restraints: 3 }, 'frog') < time({}, 'frog'));
  const tapeT = (up) => { const x = s(up); const a = ready(x, arrive(x, 'cactus')); step(x, 5, () => { const k = x.stage(a); if (k === 'sides') x.fold(a, 'L'); if (k === 'ends') x.fold(a, 'F'); return k === 'tape'; }); step(x, 1); x.applyTape(a); let t = 0; step(x, 3, () => { t++; return a.tapes; }); return t; };
  assert.ok(tapeT({ tape: 3 }) < tapeT({}));
  const b = s({ brake: 1 }); assert.ok(b.brake()); assert.ok(b.brakeT > 5); assert.equal(b.brake(), false); assert.equal(s().brake(), false);
  const sn = s({ snacks: 1 }); const c = arrive(sn, 'cat'); assert.ok(step(sn, 20, () => c.secured));
  const ins = s({ insurance: 1 }); ins.combo = 5; ins.mistake(); assert.equal(ins.combo, 5); ins.mistake(); assert.equal(ins.combo, 0);
  const gold = (l) => { let n = 0; const x = new Shift({ night: 5, upgrades: { golden: l }, seed: 9 }); x.spawned = 5; for (let i = 0; i < 4000; i++) if (x.pickMods(GIFTS.frog).includes('golden')) n++; return n; };
  assert.ok(gold(3) > gold(0) * 2);
  assert.equal(UPGRADES.length, 18);                                       // rail and paper have tests of their own above
});
test('new gifts are guaranteed on their night and nights never starve', () => {
  for (let n = 1; n <= 5; n++) for (let seed = 1; seed <= 6; seed++) {
    const s = playShift({ night: n, seed }, 'average');
    for (const id of NIGHTS[n - 1].unlocks) assert.ok(s.stats.discovered.includes(id), `night ${n} seed ${seed}: ${id}`);
    assert.ok(NIGHTS[n - 1].time / NIGHTS[n - 1].interval > NIGHTS[n - 1].quota * 1.5, 'belt outpaces quota');
  }
});
test('a missed quota ends the night as a failure that keeps its coins', () => {
  const s = new Shift({ night: 3, seed: 1 }); s.stats.coins = 12; let r; s.on('ended', (e) => (r = e)); step(s, 215); assert.equal(r.success, false); assert.equal(r.coins, 12);
});
test('soak: random play on every night reaches no illegal state', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const up = seed % 2 ? {} : { station: 1, holding: 2, wrapper: seed % 4 ? 0 : 1, brake: 1, snacks: 2, paper: 1 };
    const s = new Shift({ night: 1 + (seed % 5), upgrades: up, seed }); const bot = new Bot(s, 'average'); let n = 0, ships = 0; s.on('delivered', () => ships++);
    const seen = new Set();
    s.on('delivered', ({ gift }) => { assert.ok(!seen.has(gift.uid)); seen.add(gift.uid); });
    while (!s.over) {
      s.update(1 / 30); bot.update(1 / 30);
      if (s.rng() < 0.03 && s.gifts.length) {                                // chaos monkey
        const g = s.rng.pick(s.gifts), st = s.rng.pick(s.stations);
        s.rng.pick([() => s.tap(g), () => { if (s.grab(g)) { s.drag(g, s.rng.range(-3, 3), s.rng.range(-1, 2)); s.drop(g); } }, () => s.useTool(s.rng.pick(['strap', 'fish', 'pad']), g), () => s.fold(st, 'R'), () => s.dispatch(st), () => s.place(g)])();
      }
      for (const g of s.gifts) {
        assert.ok(Number.isFinite(g.x + g.y + g.z), g.id); assert.notEqual(g.state, S.DISPATCHED);
        if (g.station) assert.equal(g.station.gift, g);
      }
      const slots = s.gifts.filter((g) => g.onBench).map((g) => g.slot); assert.equal(new Set(slots).size, slots.length, 'slots unique');
      n++;
    }
    assert.ok(ships >= 3, `seed ${seed} shipped ${ships}`); assert.equal(ships, s.stats.delivered);
  }
});
test('combo tiers follow the configuration', () => { assert.deepEqual(ECONOMY.combo.map((c) => c[0]), [20, 10, 6, 3, 0]); });
