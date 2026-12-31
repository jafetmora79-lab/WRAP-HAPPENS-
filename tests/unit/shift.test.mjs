import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift } from '../../src/sim/shift.js';
import { S } from '../../src/sim/gift.js';
import { GIFTS, GIFT_IDS, BY_HAND } from '../../src/config/gifts.js';
import { MODIFIERS, compatible, modAllowed } from '../../src/config/modifiers.js';
import { UPGRADES } from '../../src/config/upgrades.js';
import { NIGHTS } from '../../src/config/nights.js';
import { ECONOMY } from '../../src/config/economy.js';
import { HANDLING, flapsOf, isCard } from '../../src/config/handling.js';
import { fixtures, contact } from '../../src/sim/physics.js';
import { Bot, playShift } from '../bots.mjs';

const step = (s, sec, fn) => { for (let t = 0; t < sec; t += 1 / 30) { s.update(1 / 30); if (fn?.()) return true; } return false; };
const quiet = (up = {}, night = 5) => { const s = new Shift({ night, upgrades: up, seed: 3 }); s.spawnT = 1e9; s.eventCd = 1e9; s.intro = []; s.timeLeft = 1e5; return s; };
const arrive = (s, id, mods = []) => { const g = s.spawn(id, mods); assert.ok(step(s, 8, () => (g.state === S.ACTIVE || g.state === S.SECURED) && !g.tween), `${id} reaches the bench`); return g; };
/** Secures with the real rules: retries while the timing is bad. */
const calm = (s, g) => step(s, 30, () => {
  if (g.secured) return true;
  if (g.state !== S.ACTIVE) return false;
  if (g.thaw || BY_HAND.includes(g.method)) s.tap(g); else if (s.useTool(g.method, g) === 'timing') s.tap(g);
  return g.secured;
});
const ready = (s, g) => { assert.ok(calm(s, g), `${g.id} can be calmed`); assert.ok(s.place(g)); step(s, 1); return s.stations[0]; };
/** Folds until the tape stage, one flap at a time. */
const folded = (s, st) => step(s, 10, () => { if (s.stage(st) === 'paper') s.cutPaper(st); else if (s.open(st).length) s.fold(st, s.open(st)[0]); return s.stage(st) === 'tape'; });
const wrap = (s, st) => step(s, 20, () => {
  const k = s.stage(st);
  if (k === 'paper') s.cutPaper(st); else if (s.open(st).length) s.fold(st, s.open(st)[0]); else if (k === 'tape') s.applyTape(st); else if (k === 'ribbon') s.applyRibbon(st); else if (k === 'bow') s.applyBow(st);
  return k === 'done';
});

test('all sixteen gifts exist: three per troublesome family, and one that behaves', () => {
  assert.equal(GIFT_IDS.length, 16);
  const f = {}; GIFT_IDS.forEach((i) => (f[GIFTS[i].family] = (f[GIFTS[i].family] || 0) + 1));
  assert.equal(f.calm, 1); delete f.calm; assert.deepEqual(Object.values(f), [3, 3, 3, 3, 3]);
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
test('one fold call moves exactly the flap that was named', () => {
  for (const id of GIFT_IDS) {
    const s = quiet(), st = ready(s, arrive(s, id)); let n = 0;
    for (const f of flapsOf(HANDLING[id].wrap)) { assert.ok(step(s, 4, () => { if (s.stage(st) === 'paper') s.cutPaper(st); if (s.stage(st) === 'tape') s.applyTape(st); return s.open(st).includes(f); }), `${id} ${f} opens`); for (const other of flapsOf(HANDLING[id].wrap)) if (!s.open(st).includes(other)) assert.equal(s.fold(st, other), false); assert.ok(s.fold(st, f)); n++; assert.equal(Object.values(st.flaps).filter((q) => q.on).length, n, `${id} ${f}`); assert.equal(s.fold(st, f), false); }
  }
});
test('loose things on the mat burst out of plain paper and can be caught again', () => {
  for (const id of ['basketball', 'umbrella', 'robot', 'jack', 'fan', 'teeth']) {
    const s = quiet(); const g = arrive(s, id); let burst = 0; s.on('burst', () => burst++); assert.ok(step(s, 10, () => s.place(g)), id); step(s, 0.6);
    const st = s.stations[0]; if (st.gift !== g) continue; s.cutPaper(st); s.fold(st, s.open(st)[0]); assert.equal(burst, 1, id); assert.ok(step(s, 3, () => g.state === S.ACTIVE)); ready(s, g);
  }
});
test('an angry cat breaks out of an open box, runs, stays on the bench and can be fed and boxed again', () => {
  const s = quiet(), g = arrive(s, 'cat'), seen = []; for (const e of ['boxShake', 'boxTear', 'breakout', 'contained']) s.on(e, () => seen.push(e));
  assert.ok(step(s, 20, () => s.place(g))); const st = s.stations[0]; assert.ok(step(s, 15, () => seen.includes('breakout')), 'breaks out');
  assert.ok(seen.indexOf('boxShake') >= 0 && seen.indexOf('boxShake') < seen.indexOf('breakout') && seen.includes('boxTear'), `warned: ${seen}`); assert.equal(st.gift, null);
  step(s, 4, () => { assert.ok(g.x > -5.4 && g.x < 4.3 && g.z > -1.3 && g.z < 1.9, `${g.x} ${g.z}`); }); assert.ok(s.gifts.includes(g));
  assert.ok(calm(s, g)); assert.ok(s.place(g)); step(s, 1); for (const c of ['cL', 'cR', 'cF', 'cB']) { assert.equal(g.contained, false); assert.ok(s.fold(st, c)); } step(s, 0.6); assert.ok(g.contained);
  step(s, 60); assert.equal(st.gift, g, 'a sealed box stays sealed'); assert.ok(wrap(s, st)); assert.ok(s.dispatch(st));
});
test('a cactus can only be lifted by its pot', () => {
  const s = quiet(), g = arrive(s, 'cactus'); let ouch = 0; s.on('ouch', () => ouch++); for (const at of [{ x: 0, y: 0.9 }, { x: -0.4, y: 0.66 }, { x: 0.1, y: 0.55 }]) { assert.equal(!!s.grab(g, at), false); step(s, 1); }
  assert.equal(ouch, 3); assert.notEqual(g.state, S.HELD); assert.ok(s.grab(g, { x: 0, y: 0.2 })); assert.equal(g.state, S.HELD);
});
test('bare spikes pierce the paper; padding prevents it; repairs keep the good work', () => {
  const s = quiet(), g = arrive(s, 'cactus'); let holes = 0; s.on('punctured', () => holes++); s.useTool('pad', g, 'right'); assert.ok(step(s, 3, () => g.state === S.ACTIVE)); assert.deepEqual(g.bare.sort(), ['left', 'top']);
  s.place(g); step(s, 1); const st = s.stations[0]; s.cutPaper(st); assert.equal(s.fold(st, 'L'), false); assert.equal(holes, 1); assert.ok(st.torn.L); assert.ok(s.fold(st, 'R')); assert.equal(holes, 1); assert.equal(s.fold(st, 'L'), false);
  for (const r of ['left', 'top']) { assert.equal(s.useTool('pad', g, r), 'ok'); step(s, 1.2); } assert.ok(s.patch(st, 'L')); assert.ok(st.flaps.R.on, 'the finished side survives'); assert.ok(wrap(s, st)); assert.equal(holes, 1);
});
test('a rolling ball never passes through presents or machinery', () => {
  for (let k = 0; k < 40; k++) {
    const s = quiet({ rail: 1, station: k % 2 }), ball = arrive(s, 'basketball'), other = arrive(s, k % 3 ? 'cactus' : 'robot'); if (k % 3 === 0) calm(s, other); const fx = fixtures({ rail: 1, station: k % 2 });
    s.grab(ball); s.drag(ball, 0.9, 0.9); s.drop(ball); const a = k * 0.7; ball.vx = Math.cos(a) * 6; ball.vz = Math.sin(a) * 6; let bumps = 0; s.on('knock', () => bumps++); s.on('bounce', () => bumps++);
    step(s, 3, () => { if (ball.state !== S.ACTIVE) return true; if (ball.y < 0.3 && other.onBench && !other.tween) { const d = Math.hypot(ball.x - other.x, ball.z - other.z); assert.ok(d > (ball.r + other.r) * 0.86, `run ${k}: overlap ${d.toFixed(2)}`); } for (const f of fx) { const lx = f.r ? 0 : (ball.x - f.x) * f.c + (ball.z - f.z) * f.s, lz = f.r ? 0 : -(ball.x - f.x) * f.s + (ball.z - f.z) * f.c; if (!f.r && ball.y < f.top) assert.ok(Math.abs(lx) > f.hx || Math.abs(lz) > f.hz, `run ${k}: inside ${f.name}`); } });
  }
});
test('nothing walks or hops through the machines on the bench', () => {
  const up = { rail: 1, wrapper: 1, corner: 1, double: 1, cutter: 1, measure: 1, ribbon: 1, taper: 1, tape: 3, elf: 1, quality: 1, snacks: 1 }, fx = fixtures(up);
  for (const id of ['teeth', 'crab', 'frog', 'robot', 'goose', 'cat', 'basketball', 'hedgehog', 'raccoon']) for (let k = 0; k < 4; k++) {
    const s = quiet({ ...up, snacks: 0 }); s.table.fixed = fx; const g = arrive(s, id); g.vx = k - 1.5; let deep = 0, where = ''; step(s, 25, () => { if (g.state !== S.ACTIVE || g.tween || g.held) return; for (const f of fx) { if (g.y > f.top) continue; const c = contact(g, f); if (c && c.o > deep) { deep = c.o; where = f.name; } } });
    assert.ok(deep < 0.06, `${id} sank ${deep.toFixed(2)} into ${where}`);
  }
});
test('loose movers can leave the desk without a rail and never with one', () => {
  for (const id of ['frog', 'basketball', 'robot']) for (const rail of [0, 1]) {
    const s = quiet({ rail }); let left = 0; s.on('leftDesk', () => left++);
    const g = arrive(s, id); step(s, 60);
    assert.equal(left > 0, !rail, `${id} rail=${rail}`); assert.ok(Number.isFinite(g.x + g.z)); assert.ok(calm(s, g));
  }
});
test('presents never drift out of reach', () => {
  for (const id of GIFT_IDS) { const s = quiet({ rail: 1 }); const g = arrive(s, id); arrive(s, 'cactus'); step(s, 90, () => { if (g.state === S.ACTIVE) assert.ok(g.x > -5.2 && g.x < 4.12 && g.z > -1 && g.z < 2.1, `${id} ${g.x} ${g.z}`); }); }
});
test('goose and magnet hold the tape hostage; it always comes back', () => {
  for (const id of ['goose', 'magnet']) {
    const s = quiet(); const st = ready(s, arrive(s, 'cactus')); const g = arrive(s, id);
    assert.ok(step(s, 20, () => s.tape.holder === g), id);
    folded(s, st);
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
    const s = quiet({ paper }); const st = ready(s, arrive(s, 'cactus')); s.cutPaper(st); s.fold(st, 'L'); arrive(s, id);
    let torn = 0, held = 0; s.on('paperTorn', () => torn++); s.on('paperHeld', () => held++);
    assert.ok(step(s, 40, () => torn), `${id} attacks`); assert.equal(held, paper);
  }
});
test('every upgrade changes the simulation', () => {
  const s = (up, night) => quiet(up, night);
    assert.equal(s({ holding: 2 }).benchCap, s().benchCap + 2); assert.equal(s({ station: 1 }).stations.length, 2);
  assert.equal(new Shift({ night: 1, upgrades: { overtime: 2 } }).timeLeft, NIGHTS[0].time + 30);
  const pay = (up) => { const x = s(up); let c; x.on('delivered', (e) => (c = e.coins)); const st = ready(x, arrive(x, 'cactus')); wrap(x, st); x.dispatch(st); return c; };
  assert.ok(pay({ bonus: 3 }) > pay({})); assert.ok(pay({ quality: 3 }) > pay({}));
  const auto = (up, stage) => { const x = s(up); const st = ready(x, arrive(x, 'cactus')); step(x, 12, () => { const k = x.stage(st); if (stage.includes('cut') && k === 'paper') x.cutPaper(st); if (stage.includes('ribbon') && k === 'ribbon') x.applyRibbon(st); if (stage.includes('fold') && x.open(st).length) x.fold(st, x.open(st)[0]); if (stage.includes('tape') && k === 'tape') x.applyTape(st); if (stage.includes('bow') && k === 'bow') x.applyBow(st); }); return x.stage(st); };
  assert.equal(auto({ wrapper: 1 }, []), 'done'); assert.equal(auto({ taper: 1 }, ['cut', 'fold', 'ribbon', 'bow']), 'done'); assert.equal(auto({ bow: 1 }, ['cut', 'fold', 'ribbon', 'tape']), 'done'); assert.equal(auto({ cutter: 1 }, []), 'sides'); assert.equal(auto({ ribbon: 1 }, ['cut', 'fold', 'tape', 'bow']), 'done'); assert.equal(auto({}, []), 'paper');
  const d = s({ double: 1 }); const st = ready(d, arrive(d, 'cactus')); d.cutPaper(st); d.fold(st, 'L'); assert.equal(d.stage(st), 'tape');
  const time = (up, id) => { const x = s(up); const g = arrive(x, id); let t = 0; x.useTool(g.method, g); step(x, 5, () => { t++; return g.secured; }); return t; };
  assert.ok(time({ restraints: 3 }, 'frog') < time({}, 'frog'));
  const tapeT = (up) => { const x = s(up); const a = ready(x, arrive(x, 'cactus')); folded(x, a); step(x, 1); x.applyTape(a); let t = 0; step(x, 3, () => { t++; return a.tapes; }); return t; };
  assert.ok(tapeT({ tape: 3 }) < tapeT({}));
  const b = s({ brake: 1 }); assert.ok(b.brake()); assert.ok(b.brakeT > 5); assert.equal(b.brake(), false); assert.equal(s().brake(), false);
  const sn = s({ snacks: 1 }); const c = sn.spawn('cat'); assert.ok(step(sn, 25, () => c.secured));
  const ins = s({ insurance: 1 }); ins.combo = 5; ins.mistake(); assert.equal(ins.combo, 5); ins.mistake(); assert.equal(ins.combo, 0);
  const gold = (l) => { let n = 0; const x = new Shift({ night: 5, upgrades: { golden: l }, seed: 9 }); x.spawned = 5; for (let i = 0; i < 4000; i++) if (x.pickMods(GIFTS.frog).includes('golden')) n++; return n; };
  assert.ok(gold(3) > gold(0) * 2);
  assert.equal(UPGRADES.length, 23);                                       // rail, paper and the elf have tests of their own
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

test('the teddy settles itself, waits for ever, hurts nobody and pays little', () => {
  const s = quiet(), g = arrive(s, 'teddy'); assert.ok(g.secured); assert.equal(g.state, S.SECURED); step(s, 60); assert.ok(g.secured && g.onBench); assert.equal(s.stats.escapes, 0); assert.equal(g.hurts({ x: 0, y: 0.9 }), null);
  let pay; s.on('delivered', (e) => (pay = e.coins)); assert.ok(s.grab(g)); s.drop(g); assert.ok(s.place(g)); step(s, 1); const st = s.stations[0]; assert.ok(wrap(s, st)); s.dispatch(st); assert.ok(pay > 0 && pay < 10);
  const f = quiet(), ice = arrive(f, 'teddy', ['frozen']); assert.equal(ice.secured, false); while (ice.thaw) f.tap(ice); step(f, 1); assert.ok(ice.secured, 'thaws, then settles');
});
test('the teddy is the first lesson and a rare relief later on', () => {
  assert.equal(new Shift({ night: 1, tutorial: true, seed: 1 }).intro[0], 'teddy'); let n = 0, all = 0; for (let seed = 1; seed < 9; seed++) { const s = new Shift({ night: 5, seed }); for (let i = 0; i < 40; i++) { const id = s.pickGift(); s.recent.push(id); if (s.recent.length > 3) s.recent.shift(); n += id === 'teddy'; all++; } } assert.ok(n > 0 && n / all < 0.12, `${n} of ${all}`);
});
test('elf assistant: level 1 only ships, once per present, and never while the chute is jammed', () => {
  const s = quiet({ elf: 1 }); let paid = 0; s.on('delivered', () => paid++); const st = ready(s, arrive(s, 'teddy')); step(s, 12); assert.equal(s.stage(st), 'paper', 'does not wrap'); assert.ok(wrap(s, st)); s.jam = 2; step(s, 1.9); assert.equal(paid, 0); step(s, 3); assert.equal(paid, 1); assert.equal(s.stats.delivered, 1); assert.equal(st.gift, null); step(s, 5); assert.equal(paid, 1);
});
test('elf assistant: level 2 wraps settled simple presents, calms nobody and leaves odd ones alone', () => {
  const run = (up, id, sec, prep = calm) => { const s = quiet(up); const g = arrive(s, id); if (prep) prep(s, g); s.place(g); step(s, sec); return s; };
  assert.equal(run({ elf: 2 }, 'teddy', 25).stats.delivered, 1); assert.equal(run({ elf: 3 }, 'crab', 30).stats.delivered, 1); assert.equal(run({ elf: 2 }, 'crab', 30).stats.delivered, 0);
  const wild = run({ elf: 3, rail: 1 }, 'cat', 20, null); assert.equal(wild.stats.delivered, 0, 'an unfed cat stays your problem');
  const time = (l) => { const s = quiet({ elf: l }); const g = arrive(s, 'teddy'); s.place(g); let t = 0; step(s, 40, () => { t++; return s.stats.delivered; }); return t; }; assert.ok(time(3) < time(2) * 0.8);
});
test('elf assistant keeps its hands off whatever the player is holding, and works beside the machines without doubling up', () => {
  const s = quiet({ elf: 3 }), st = ready(s, arrive(s, 'teddy')); st.flaps.L.held = true; step(s, 6); assert.ok(!st.flaps.L.on && !st.flaps.R.on); st.flaps.L.held = false; step(s, 20); assert.equal(s.stats.delivered, 1);
  const all = quiet({ elf: 3, station: 1, wrapper: 1, taper: 1, bow: 1, double: 1 }); let paid = 0; all.on('delivered', () => paid++); for (let i = 0; i < 2; i++) { const g = arrive(all, 'teddy'); assert.ok(all.place(g)); } step(all, 40); assert.equal(paid, 2); assert.equal(all.stats.delivered, 2);
});

test('a half padded cactus is never stuck: lift it out, or open the paper again', () => {
  for (const [hat, side, other] of [['right', 'R', 'L'], ['left', 'L', 'R']]) {
    const s = quiet(), g = arrive(s, 'cactus'); s.useTool('pad', g, hat); assert.ok(step(s, 3, () => g.state === S.ACTIVE)); assert.ok(s.place(g)); step(s, 1); const st = s.stations[0]; s.cutPaper(st); assert.ok(s.fold(st, side)); step(s, 0.5); s.fold(st, other); assert.ok(st.torn[other]);
    assert.ok(s.unfold(st, side), 'folded paper opens again'); assert.ok(!st.flaps[side].on); assert.ok(s.fold(st, side)); step(s, 0.5);
    assert.ok(s.grab(g), 'it can be lifted out'); assert.equal(st.gift, null); assert.deepEqual(st.torn, {}); s.drag(g, -1.6, 1.2); s.drop(g); step(s, 1); for (const r of g.bare.slice()) { assert.equal(s.useTool('pad', g, r), 'ok'); step(s, 1.2); } assert.ok(s.place(g)); step(s, 1); assert.ok(wrap(s, s.stations[0]));
  }
});

test('paper: either order works, a short sheet is replaced, a long one costs marks, and nothing gets stuck', () => {
  const first = quiet(), a = arrive(first, 'teddy'); const st0 = first.stations[0]; assert.ok(first.cutPaper(st0, 1)); assert.equal(first.stage(st0), 'empty'); assert.ok(first.place(a)); step(first, 1); assert.equal(first.stage(st0), 'sides');
  const s = quiet(), st = ready(s, arrive(s, 'robot')); let short = 0; s.on('paperShort', () => short++); assert.equal(s.cutPaper(st, 0.6), false); assert.equal(short, 1); assert.equal(s.stage(st), 'paper'); assert.deepEqual(s.open(st), []); assert.ok(s.cutPaper(st, 1.45)); assert.equal(s.cutPaper(st, 1), false); let q; s.on('delivered', (e) => (q = e.quality)); assert.ok(wrap(s, st)); s.dispatch(st); assert.ok(q.score < 95 && q.score >= 70, `${q.score}`);
});
test('quality follows the hands: sloppy work pays less, machines cost nothing', () => {
  const run = (mark, up = {}) => { const s = quiet(up), st = ready(s, arrive(s, 'robot')); let d; s.on('delivered', (e) => (d = e)); assert.ok(step(s, 30, () => { const k = s.stage(st); if (k === 'paper') s.cutPaper(st); else if (s.open(st).length) s.fold(st, s.open(st)[0], 0, mark); else if (k === 'tape') s.applyTape(st, 0, mark); else if (k === 'ribbon') s.applyRibbon(st, 0, mark); else if (k === 'bow') s.applyBow(st, mark); return k === 'done'; })); s.dispatch(st); return d; };
  const good = run(1), bad = run(0), auto = run(1, { wrapper: 1 }); assert.equal(good.quality.score, 100); assert.ok(good.perfect && !bad.perfect); assert.ok(bad.quality.score < 70); assert.ok(good.coins > bad.coins); assert.equal(auto.quality.score, 100);
});
