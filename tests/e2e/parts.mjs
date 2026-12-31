import { open } from './driver.mjs';
import { playShift, shop } from '../bots.mjs';
import { makeRng } from '../../src/core/util.js';
import http from 'node:http';
import fs from 'node:fs';
import { act, pull, log } from './player.mjs';
const K = process.env.WH_TOUCH ? 390 / 720 : 1;                // distances measured on a 720 pixel high screen
// a tag gives under the finger before it acts, so wait for the action, not just the click
const ui = async (t, a, i = 0) => { await t.page.locator(`#ui [data-a="${a}"]`).nth(i).click(); await t.page.waitForTimeout(160); };
const save = (t) => t.ev(() => JSON.parse(localStorage.getItem('wrap-happens.save')));
const G = ['frog', 'basketball', 'robot', 'cactus', 'crab', 'hedgehog', 'pufferfish', 'jack', 'umbrella', 'fan', 'magnet', 'teeth', 'cat', 'goose', 'raccoon'];
const veteran = (o = {}) => ({ v: 1, night: 5, retries: 0, coins: 640, tutorial: true, up: {}, gifts: Object.fromEntries(G.map((id, i) => [id, { seen: true, wrapped: i, escapes: 1, mods: ['giant'] }])), stats: { delivered: 160, perfect: 120, escapes: 5, tears: 6, coins: 5000, maxCombo: 22, shifts: 4, fails: 0 }, ...o });
const until = async (t, fn, max = 120) => { for (let i = 0; i < max; i++) { if (await t.ev(fn)) return true; await act(t); } return false; };

export const parts = {
  async tutorial(ok) {
    const t = await open(); await t.run(6); await t.shot('01-main-menu');
    await ui(t, 'new'); await t.run(1); await ui(t, 'go'); await t.run(3); ok('lesson starts with the clock held', await t.ev(() => __WH.shift.tutorial && __WH.shift.timeLeft === __WH.shift.totalTime));
    await t.shot('02-first-shift');
    const seen = new Set(); for (let i = 0; i < 280 && await t.ev(() => !!__WH.game.lesson); i++) { seen.add(await t.ev(() => document.querySelector('.coach p')?.textContent)); await act(t); }
    ok('lesson completed with the mouse', await t.ev(() => !__WH.game.lesson && __WH.shift.stats.delivered === 4 && !__WH.shift.tutorial), `${seen.size} messages`);
    const left = await t.ev(() => __WH.shift.timeLeft); await t.run(2); ok('clock runs after the lesson', await t.ev((l) => __WH.shift.timeLeft < l, left));
    // refresh mid-shift: no coins kept, lesson not repeated
    await t.page.reload(); await t.page.waitForFunction('!!window.__WH'); await t.ev('__WH.game.keepRunning = true; __WH.lazy()'); await t.page.waitForFunction('__WH.models().length === 16'); let s = await save(t);
    ok('refreshing mid-shift banks nothing', s.coins === 0 && s.stats.delivered === 0 && s.tutorial === true); await ui(t, 'cont'); await t.run(0.5); await ui(t, 'go'); ok('continue resumes night 1 without the lesson', await t.ev(() => __WH.shift.night === 1 && !__WH.shift.tutorial));
    return t;
  },
  async failure(ok) {
    const t = await open(); await ui(t, 'new'); await ui(t, 'go'); await t.run(0.2); await t.page.locator('.coach .link').click(); let s; ok('the lesson can be skipped', await t.ev(() => !__WH.shift.tutorial));
    // do nothing: fail, keep coins, retry the same night
    ok('one present shipped', await until(t, () => __WH.shift.stats.delivered >= 1, 60)); await t.run(100); await t.run(85); await t.page.waitForTimeout(1700); await t.shot('10-failed-shift');
    s = await save(t); ok('failure keeps earned coins', s.coins > 0 && s.night === 1 && s.retries === 1, `${s.coins} coins`);
    await ui(t, 'next').catch(() => {}); await t.page.waitForSelector('.catalogue'); ok('catalogue offers a retry', /Retry night 1/i.test(await t.page.locator('.catalogue footer').innerText()));
    const c0 = s.coins; await t.ev(() => { __WH.coins(200); __WH.game.shop(); }); await t.page.locator('.buy').first().click(); s = await save(t); ok('purchase is saved at once', s.coins < c0 + 200 && Object.values(s.up).some(Boolean));
    await t.page.reload(); await t.page.waitForFunction('window.__WH'); const s2 = await save(t); ok('purchase survives a reload', JSON.stringify(s2.up) === JSON.stringify(s.up) && s2.coins === s.coins);
    // new game asks before erasing
    await ui(t, 'new'); await t.page.waitForSelector('dialog[open]'); await t.page.locator('dialog [data-a=no]').click(); await t.page.waitForTimeout(160); ok('declining keeps the save', (await save(t)).coins === s.coins); await ui(t, 'new'); await t.page.locator('dialog [data-a=yes]').click(); await t.page.waitForTimeout(160); await t.page.waitForSelector('.intro'); ok('accepting starts over', (await save(t)).coins === 0);
    return t;
  },
  /** Every present from belt to chute with a real mouse. Split in three so it runs side by side. */
  async gifts(ok, from = 0, to = 16) {
    const t = await open({ save: veteran() });
    for (const id of G.slice(from, to)) {
      await t.ev((x) => { __WH.night(5); __WH.clearBelt(); __WH.spawn(x); }, id); let n = 0; for (; n < 110 && await t.ev(() => __WH.shift.stats.delivered < 1); n++) await act(t);
      const r = await t.ev(() => ({ d: __WH.shift.stats.delivered, left: __WH.shift.gifts.length, s: __WH.shift.totalTime - __WH.shift.timeLeft })); ok(`${id}: handled, wrapped and shipped by mouse`, r.d === 1 && r.left === 0, `${r.s.toFixed(0)} s of play`);
    }
    return t;
  },
  async gifts1(ok) { return parts.gifts(ok, 0, 5); }, async gifts2(ok) { return parts.gifts(ok, 5, 10); }, async gifts3(ok) { return parts.gifts(ok, 10, 16); },
  /** The hands themselves: what a click may not do, what a drag must do. */
  async hands(ok) {
    const t = await open({ save: veteran() }), mat = { x: 0.2, y: 0.35, z: 0.42 }, flaps = () => t.ev(() => Object.fromEntries(Object.entries(__WH.shift.stations[0].flaps).map(([k, f]) => [k, [f.on, +f.t.toFixed(3)]]))), on = async () => Object.values(await flaps()).filter((f) => f[0]).length;
    const to = async (id, what) => { await t.ev((x) => { __WH.night(5); __WH.clearBelt(); __WH.spawn(x); }, id); for (let i = 0; i < 70; i++) { const a = await t.ev(() => { const q = __WH.guide(); return q && { what: q.what, open: __WH.game.floor.stations[0].open }; }); if (a && [what].flat().includes(a.what)) return true; await act(t); } return false; }, next = () => t.ev(() => { const a = __WH.guide(); return { id: a.id, what: a.what, path: a.path.map((v) => __WH.screen(v)) }; });
    // paper off the roll: too little, pushed back, enough, cut
    ok('robot reaches the mat', await to('robot', 'pull')); const roll = () => t.ev(() => +__WH.game.floor.stations[0].rolls.r.toFixed(3)); let q = await next(); const whole = await t.ev(() => __WH.game.floor.view(__WH.shift.stations[0].gift).fitted.map((v) => +v.toFixed(3)).join());
    await t.click(q.path[0]); await t.run(0.4); ok('a click pulls no paper', (await roll()) === 0); await pull(t, q.path, { stop: 0.5 }); await t.run(0.3); const short = await roll(); ok('paper comes off as far as the hand goes', short > 0.35 && short < 0.7, `${short}`);
    const knife = () => t.ev(() => { const v = __WH.game.floor.stations[0], a = v.rolls.cutter.add({ x: 0.2, y: 0.03, z: 0.42 }); return Array.from({ length: 9 }, (_, i) => __WH.screen({ x: a.x - (i / 8) * 1.66, y: a.y, z: a.z })); });
    await pull(t, (await knife()).slice(0, 4)); await t.run(0.3); ok('half a cut is no cut', (await t.ev(() => !__WH.shift.stations[0].sheet)) && (await roll()) === short); await pull(t, await knife()); await t.run(0.4); ok('a short sheet is cut but not enough', (await t.stage()) === 'paper' && await t.ev(() => !!__WH.shift.stations[0].sheet)); await t.shot('03-short-sheet');
    q = await next(); ok('and another can be pulled', q.what === 'pull'); await pull(t, q.path); await t.run(0.3); await t.shot('03-paper-unrolled'); ok('up to the marks', Math.abs((await roll()) - 1) < 0.12, `${await roll()}`); await pull(t, (await next()).path); await t.run(1);
    ok('cut to size, the sheet lies under the present', await t.stage() === 'sides'); const c = await t.at(mat);
    // 1: clicking never wraps, anywhere on the station
    for (let i = 0; i < 30; i++) { await t.click(c); await t.run(0.12); } ok('30 clicks on the present fold nothing', (await on()) === 0 && (await t.stage()) === 'sides');
    let a = await next(); for (let i = 0; i < 30; i++) { await t.click(a.path[0]); await t.run(0.12); } for (let x = -150; x <= 150; x += 30) for (const y of [-70, 0, 60]) { await t.click({ x: c.x + x, y: c.y + y }); await t.run(0.04); } ok('clicking the flap or anywhere round it folds nothing', (await on()) === 0);
    // 3: let go early
    a = await next(); await pull(t, a.path, { stop: 0.5 }); const half = (await flaps())[a.id]; const falls = []; for (let i = 0; i < 9; i++) { await t.run(1 / 30); falls.push((await flaps())[a.id][1]); } ok('a flap let go early slides back smoothly', !half[0] && falls.every((v, i) => !i || v <= falls[i - 1]) && falls[1] > 0.02 && falls.at(-1) < 0.05 && falls.every((v, i) => !i || falls[i - 1] - v < 0.2), falls.map((v) => v.toFixed(2)).join(' '));
    // wrong direction, empty bench
    a = await next(); const [p0, p1] = [a.path[0], a.path[14]]; await pull(t, a.path.map((p) => ({ x: p0.x - (p.x - p0.x), y: p0.y + 40 }))); await t.run(0.4); ok('pulling the wrong way folds nothing', (await on()) === 0);
    await pull(t, Array.from({ length: 9 }, (_, i) => ({ x: c.x - 170 + i * 45, y: c.y + 128 }))); await t.run(0.4); ok('dragging across empty bench folds nothing', (await on()) === 0);
    // 2: one gesture, one flap, even when the hand keeps going
    a = await next(); await pull(t, [...a.path, ...Array.from({ length: 24 }, (_, i) => ({ x: c.x + Math.cos(i * 0.8) * 150, y: c.y + Math.sin(i * 0.8) * 90 }))], { speed: 1500 }); await t.run(0.5); ok('one long wild gesture folds exactly one flap', (await on()) === 1 && (await flaps())[a.id][0]);
    // follows the hand
    a = await next(); await t.page.mouse.move(a.path[0].x, a.path[0].y); await t.run(0.1); await t.page.mouse.down(); const live = []; for (let i = 1; i < 12; i++) { await t.page.mouse.move(a.path[i].x, a.path[i].y); await t.run(0.05); live.push(await t.ev((id) => __WH.game.floor.stations[0].parcel.panels[id].t, a.id)); } await t.shot('04-wrapping-halfway'); await t.page.mouse.move(a.path[4].x, a.path[4].y); await t.run(0.3); const back = await t.ev((id) => __WH.game.floor.stations[0].parcel.panels[id].t, a.id); await t.page.mouse.up(); await t.run(0.5);
    ok('the paper follows the pointer, forwards and back', live.at(-1) > 0.6 && live.every((v, i) => !i || v >= live[i - 1] - 0.03) && back < live.at(-1) - 0.25 && (await on()) === 1, `${live.map((v) => v.toFixed(2)).join(' ')} then ${back.toFixed(2)}`);
    for (let i = 0; i < 12 && (await t.stage()) !== 'tape'; i++) await act(t); ok('both sides done by dragging', (await t.stage()) === 'tape');
    // tape
    await t.run(0.4); for (let i = 0; i < 30; i++) { await t.click(c); await t.run(0.06); } ok('clicking does not tape', (await t.stage()) === 'tape'); a = await next(); await pull(t, a.path.slice(0, 5)); await t.run(1); ok('tape let go short of the parcel does not count', (await t.stage()) === 'tape');
    a = await next(); const grow = []; await t.page.mouse.move(a.path[0].x, a.path[0].y); await t.page.mouse.down(); for (const p of a.path.slice(1)) { await t.page.mouse.move(p.x, p.y); await t.run(0.07); grow.push(await t.ev(() => __WH.game.floor.stations[0].hold.tape)); } await t.shot('04-tape'); await t.page.mouse.up(); await t.run(1); ok('pulled over the edge, it sticks', (await t.stage()) === 'ends' && grow.at(-1) > 0.9 && grow.filter((v) => v > 0.05 && v < 0.95).length > 1, grow.map((v) => v.toFixed(2)).join(' '));
    ok('nothing has been squeezed to fit', whole === await t.ev(() => __WH.game.floor.view(__WH.shift.stations[0].gift).fitted.map((v) => +v.toFixed(3)).join()), whole); await act(t); await t.run(0.6); await t.shot('04-corner-folds');
    for (let i = 0; i < 20 && (await t.stage()) !== 'ribbon'; i++) await act(t); ok('ends folded and taped, one after the other', (await t.stage()) === 'ribbon' && await t.ev(() => __WH.shift.stations[0].tapes === 3)); await t.run(0.8); a = await next(); await pull(t, a.path.slice(0, 10)); await t.run(0.6); ok('ribbon half way over does not hold', (await t.stage()) === 'ribbon'); a = await next(); await pull(t, a.path); await t.run(1); ok('ribbon right across does', (await t.stage()) === 'bow');
    ok('the roll is back on its stand, upright', await t.ev(() => { const r = __WH.game.floor.roll, p = r.position; return r.visible && Math.hypot(p.x - 1.18, p.y - 0.04, p.z - 1.86) < 0.03 && Math.abs(r.rotation.x) + Math.abs(r.rotation.y) + Math.abs(r.rotation.z) < 0.05; }));
    // bow and chute
    for (let i = 0; i < 20; i++) { await t.click(c); await t.run(0.06); } ok('clicking does not add a bow', (await t.stage()) === 'bow'); await act(t); await t.run(0.8); ok('a bow set on top stays', (await t.stage()) === 'done'); await t.shot('05-finished-present');
    for (let i = 0; i < 30; i++) { await t.click(c); await t.run(0.08); } ok('clicking a finished parcel does not ship it', await t.ev(() => __WH.shift.stats.delivered === 0)); await pull(t, [c, { x: c.x + 60, y: c.y }, { x: c.x + 40, y: c.y + 50 }], { speed: 200, dwell: 0.4 }); await t.run(1); ok('put down on the bench, it goes back to the mat', await t.ev(() => __WH.shift.stats.delivered === 0));
    a = await next(); await pull(t, a.path); const fly = await t.ev(() => __WH.game.floor.flights.length); await t.run(1.5); ok('carried to the chute, it flies in and slides away', fly === 1 && await t.ev(() => __WH.shift.stats.delivered === 1 && __WH.game.floor.flights.length === 0));
    // an open box on the far mat stands in front of the bow tray
    await t.ev(() => { __WH.night(5, { station: 1 }); __WH.clearBelt(); __WH.shift.spawnT = 1e9; const s = __WH.shift, put = (id, i) => { __WH.spawn(id); __WH.run(3); const g = s.gifts.find((q) => q.id === id); s.secure(g); __WH.run(0.3); s.place(g, s.stations[i]); __WH.run(1); }; put('robot', 0); const q = s.stations[0]; for (let i = 0; i < 60 && s.stage(q) !== 'bow'; i++) { const o = s.open(q), k = s.stage(q); if (k === 'paper') s.cutPaper(q); else if (k === 'tape') s.applyTape(q); else if (k === 'ribbon') s.applyRibbon(q); else if (o.length) s.fold(q, o[0]); __WH.run(0.3); } __WH.run(1.2); put('raccoon', 1); });
    let tries = 0; while (tries < 4 && await t.ev(() => __WH.shift.stage(__WH.shift.stations[0]) === 'bow' && !__WH.shift.stations[0].bowing)) { await act(t); tries++; } ok('a bow can be taken past an open box', tries === 1, `${tries} tries`);
    return t;
  },
  /** Night one's three presents and what they do when handled badly. */
  async trouble(ok) {
    const t = await open({ save: veteran() }); await t.ev(() => __WH.night(5)); await t.run(3); const fresh = async (...ids) => { await t.ev((x) => { __WH.night(5); __WH.clearBelt(); x.forEach((q) => __WH.spawn(q)); const s = __WH.shift; __WH.seen = {}; for (const e of ['boxShake', 'boxTear', 'breakout', 'contained', 'ouch', 'punctured', 'patched', 'swat', 'nudge', 'knock', 'fed', 'slipped']) s.on(e, () => { __WH.seen[e] ??= __WH.api_time?.() ?? s.timeLeft; }); }, ids); await t.run(3.2 * ids.length); }, seen = (e) => t.ev((x) => x in __WH.seen, e), at = (id) => t.ev((x) => { const g = __WH.shift.gifts.find((q) => q.id === x), v = g && __WH.game.floor.view(g); return g && { x: g.x, y: g.y, z: g.z, state: g.state, secured: g.secured, on: !!g.station, anim: g.anim, r: g.r, h: v.size.y }; }, id);
    const part = async (id, f, dx = 0) => { const g = await at(id); return t.at({ x: g.x + dx, y: g.y + g.h * f, z: g.z }); }, mat = await t.at({ x: 0.2, y: 0.5, z: 0.42 }), line = (a, b, n = 8) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
    // 5b: a latch and a switch answer only where they really are
    for (const id of ['fan', 'jack']) {
      await fresh(id); await t.ev((k) => { const s = __WH.shift, g = s.gifts.find((q) => q.id === k); g.speed = 0; }, id); for (let i = 0; i < 80 && id === 'jack' && await t.ev(() => __WH.shift.gifts[0].b.phase !== 'big'); i++) await t.run(0.1);
      if (id === 'jack') { for (let i = 0; i < 12 && await t.ev(() => __WH.shift.gifts[0].b.phase === 'big'); i++) { await t.click(await part('jack', 0.5)); await t.run(0.15); } }
      await t.click(await part(id, id === 'fan' ? 0.7 : 0.25, id === 'fan' ? 0 : -0.2)); await t.run(0.1); const miss = await t.ev(() => __WH.shift.gifts[0].secured); const hot = await t.ev(() => { const v = __WH.game.floor.view(__WH.shift.gifts[0]).hotSpot(); return v && __WH.screen({ x: v.x, y: v.y, z: v.z }); }); if (hot) { await t.page.mouse.move(hot.x, hot.y); await t.run(0.05); await t.click(hot); await t.run(0.3); }
      ok(`the ${id} gives in at its ${id === 'fan' ? 'button' : 'latch'} and nowhere else`, !miss && !!hot && await t.ev(() => __WH.shift.gifts[0].secured), `${miss} ${!!hot}`);
    }
    // 6: cactus by the spikes, then by the pot
    await fresh('cactus'); for (const [f, dx] of [[0.88, 0], [0.62, -0.3], [0.7, 0.3]]) { const p = await part('cactus', f, dx); await pull(t, line(p, mat)); await t.run(0.4); } let g = await at('cactus'); ok('a cactus grabbed by its spikes stings and stays put', !g.on && await seen('ouch') && g.x < -1); await pull(t, line(await part('cactus', 0.16), mat)); await t.run(0.8); g = await at('cactus'); ok('held by the pot it can be carried', g.on, JSON.stringify(g));
    // 7: bare spikes ruin the paper
    await t.ev(() => __WH.shift.cutPaper(__WH.shift.stations[0])); await t.run(0.8);
    for (let i = 0; i < 6 && !(await seen('punctured')); i++) { const a = await t.ev(() => { const s = __WH.shift, v = __WH.game.floor.stations[0], id = s.open(s.stations[0])[0]; return v.path(id).map((q) => __WH.screen(q)); }); await pull(t, a); await t.run(0.4); } await t.shot('07-torn-by-cactus'); const torn = await t.ev(() => ({ torn: Object.values(__WH.shift.stations[0].torn).filter(Boolean).length, shown: Object.values(__WH.game.floor.stations[0].tears).filter((x) => x.visible).length })); ok('an unpadded cactus visibly rips the paper', await seen('punctured') && torn.torn === 1 && torn.shown === 1, JSON.stringify(torn));
    ok('pad, patch, finish: the ripped cactus still ships', await until(t, () => __WH.shift.stats.delivered === 1, 60) && await seen('patched'));
    // one hat on, one off: the covered side folds, the bare one rips, and nothing is stuck. Pull the paper open, or lift the plant out
    await fresh('cactus'); await t.ev(() => { const s = __WH.shift, g = s.gifts[0], st = s.stations[0]; s.useTool('pad', g, 'left'); __WH.run(0.8); s.place(g, st); __WH.run(1); s.cutPaper(st); __WH.run(0.8); s.fold(st, 'L'); __WH.run(1); });
    const flap = () => t.ev(() => __WH.shift.stations[0].flaps.L.on), was = await flap(), mid = await t.at({ x: 0.2, y: 0.5, z: 0.42 }); await pull(t, line({ x: mid.x - 45 * K, y: mid.y - 15 * K }, { x: mid.x - 235 * K, y: mid.y + 60 * K })); await t.run(0.6); ok('folded paper can be pulled open again', was && !(await flap()));
    await t.ev(() => { __WH.shift.fold(__WH.shift.stations[0], 'L'); __WH.run(1); }); const pot = await part('cactus', 0.14, 0.2); await pull(t, line(pot, { x: pot.x - 260 * K, y: pot.y + 60 * K })); await t.run(0.6); ok('a half padded cactus lifts out of its paper', !(await at('cactus')).on); ok('and still ships in the end', await until(t, () => __WH.shift.stats.delivered === 1, 60));
    // 8: done properly
    await fresh('cactus'); ok('a padded cactus wraps without a scratch', await until(t, () => __WH.shift.stats.delivered === 1, 60) && !(await seen('punctured')) && await t.ev(() => __WH.shift.stats.perfect === 1));
    // 9 to 11: the cat
    await fresh('cat'); for (let i = 0; i < 12 && !(await at('cat')).on; i++) { await pull(t, line(await part('cat', 0.5), mat), { speed: 1600, reach: 0.1 }); await t.run(0.5); } ok('an angry cat can be forced into the box', (await at('cat')).on); await t.run(1); await t.shot('08-cat-in-box'); for (let i = 0; i < 40 && !(await seen('breakout')); i++) await t.run(0.25); g = await at('cat');
    ok('it shakes the box, tears it and gets out', await seen('boxShake') && await seen('boxTear') && await seen('breakout') && !g.on); await t.run(0.3); const a = await at('cat'); await t.run(0.35); const b = await at('cat'); await t.shot('09-cat-escapes'); ok('it runs off across the bench instead of teleporting', Math.hypot(a.x - b.x, a.z - b.z) > 0.15 && Math.hypot(a.x - b.x, a.z - b.z) < 1.6, `${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} units in 0.35 s, ${b.anim}`);
    await t.run(1.5); ok('fed, caught, boxed and shipped after all', await until(t, () => __WH.shift.stats.delivered === 1, 80) && await seen('contained'));
    // 12: the ball
    await fresh('cactus', 'basketball'); let worst = 9, fx = 0; for (let k = 0; k < 7; k++) { const b0 = await at('basketball'); if (!b0 || b0.state !== 'ACTIVE') { await t.run(1); continue; } const from = await part('basketball', 0.5), c = await at('cactus'), aim = await t.at(k % 2 ? { x: 1.27, y: 0.4, z: -0.9 } : { x: c.x, y: 0.4, z: c.z }); await pull(t, line(from, { x: (from.x * 2 + aim.x) / 3, y: (from.y * 2 + aim.y) / 3 }, 4), { speed: 2400, reach: 0.05 });
      for (let i = 0; i < 36; i++) { await t.run(1 / 30); const m = await t.ev(() => { const s = __WH.shift, p = s.gifts.find((q) => q.id === 'basketball'), q = s.gifts.find((x) => x.id === 'cactus'); if (!p || p.state !== 'ACTIVE' || p.y > 0.35) return [9, 0]; return [Math.hypot(p.x - q.x, p.z - q.z) / (p.r + q.r), s.table.fixed.filter((f) => { const lx = f.r ? 9 : Math.abs((p.x - f.x) * f.c + (p.z - f.z) * f.s), lz = f.r ? 9 : Math.abs(-(p.x - f.x) * f.s + (p.z - f.z) * f.c); return lx < f.hx && lz < f.hz && p.y < f.top; }).length]; }); worst = Math.min(worst, m[0]); fx += m[1]; } }
    ok('the ball bounces off the cactus and the machinery, never through', worst > 0.86 && !fx && (await seen('knock')), `closest ${worst.toFixed(2)} of touching distance`); return t;
  },
  async wrapping(ok) {
    const t = await open({ save: veteran() }); await t.ev(() => { __WH.night(5); __WH.clearBelt(); __WH.spawn('cat'); }); await t.run(4);
    let g = await t.gift(), c = await t.at({ x: 0.2, y: 0.4, z: 0.42 }); const b = await t.bin('fish'); await t.click(b); await t.page.mouse.move(b.x + 60, b.y + 60); await t.run(0.1); await t.shot('03-neutralizing'); ok('a clicked tool stays in the hand', await t.ev(() => __WH.game.input.tool === 'fish')); await t.page.mouse.click(700 * K, 420 * K, { button: 'right' }); ok('right click puts the tool back', await t.ev(() => !__WH.game.input.tool));
    // loose on the mat: it bursts out and is recoverable
    await t.ev(() => { __WH.clearBelt(); __WH.spawn('robot'); }); await t.run(4); for (let i = 0; i < 6 && (await t.stage()) === 'empty'; i++) { g = await t.gift(); await t.drag(g.p, c); await t.run(0.7); } await t.ev(() => { const st = __WH.shift.stations[0]; if (st.gift) __WH.shift.cutPaper(st); }); await t.run(0.2); const o = await t.ev(() => { const v = __WH.game.floor.stations[0]; return __WH.shift.stations[0].gift && v.path('L').map((q) => __WH.screen(q)); }); if (o) await pull(t, o); await t.run(1.2); ok('a loose robot cannot be wrapped', await t.ev(() => !__WH.shift.stations[0].gift)); ok('and is recoverable afterwards', await until(t, () => __WH.shift.stats.delivered === 1, 60));
    // pause and focus
    await t.page.keyboard.press('Escape'); ok('Escape pauses', await t.ev(() => __WH.game.mode === 'paused')); const l = await t.ev(() => __WH.shift.timeLeft); await t.run(3); ok('time stops while paused', await t.ev((x) => __WH.shift.timeLeft === x, l)); await t.shot('11-paused'); await t.page.keyboard.press('Escape'); ok('Escape resumes', await t.ev(() => __WH.game.mode === 'play'));
    await t.ev(() => { __WH.game.keepRunning = false; dispatchEvent(new Event('blur')); }); ok('losing focus pauses', await t.ev(() => __WH.game.mode === 'paused')); await ui(t, 'resume');
    const cat = await t.bin('fish'); await t.click(cat); await t.ev(() => dispatchEvent(new Event('blur'))); ok('focus loss puts the tool away', await t.ev(() => !__WH.game.input.tool)); await ui(t, 'resume');
    return t;
  },
  /** Bought machines may do the work nobody can do by clicking. */
  async automation(ok, t0) {
    const t = t0 || await open({ save: veteran() }), only = async (up, id, what) => { await t.ev(([u, x]) => { __WH.night(5, u); __WH.clearBelt(); __WH.spawn(x); }, [up, id]); const did = new Set(); for (let i = 0; i < 90 && await t.ev(() => __WH.shift.stats.delivered < 1); i++) { const a = await act(t); if (a.what) did.add(a.what); } const d = await t.ev(() => __WH.shift.stats.delivered); ok(`${Object.keys(up)}: ${what[0]}`, d === 1 && what[1].every((w) => !did.has(w)), [...did].join(' ')); };
    await only({ wrapper: 1 }, 'robot', ['wraps, tapes and ties on its own mat', ['pull', 'cut', 'sides', 'ends', 'tape', 'ribbon', 'bow']]); await only({ cutter: 1, corner: 1, ribbon: 1 }, 'jack', ['pull paper, fold ends and tie ribbons', ['pull', 'cut', 'ends', 'ribbon']]); await only({ taper: 1 }, 'cactus', ['tapes by itself', ['tape']]); await only({ bow: 1 }, 'basketball', ['ties by itself', ['bow']]);
    const max = await t.ev(() => __WH.all()); await t.ev((u) => { __WH.night(5, u); }, max); for (let i = 0; i < 40; i++) await act(t); await t.shot('07-automated-workshop'); ok('the fully equipped workshop delivers', await until(t, () => __WH.shift.stats.delivered > 4, 160)); return t;
  },
  /** One night of the campaign with a real mouse, on the upgrades a careful beginner would own by then, then the shop and on to
   *  the next night. The five nights run side by side; together they cover New game to the final evaluation. */
  async campaign(ok, night = 1) {
    const up = {}, own = { coins: 0, up }, rng = makeRng(82); for (let n = 1; n < night; n++) { const s = playShift({ night: n, upgrades: { ...up }, seed: n * 10 }, 'beginner'); own.coins += s.stats.coins; shop(own, 'smart', n + 1, rng); }
    const t = await open(night > 1 ? { save: { ...veteran({ completed: false, rank: null }), night, coins: own.coins, up: { ...up } } } : {}); await ui(t, night > 1 ? 'cont' : 'new'); await t.page.waitForSelector('.intro, .catalogue'); if (await t.page.locator('.catalogue').count()) await ui(t, 'go'); await t.page.waitForSelector('.intro'); await ui(t, 'go'); await t.run(0.5); if (night === 1) await t.page.locator('.coach .link').click();
    ok(`night ${night} starts`, await t.ev((n) => __WH.shift.night === n, night)); for (let now = {}, met = 0; !now.over; now = await act(t)) if (now.met && !met) { met = await t.ev(() => __WH.shift.timeLeft); await t.page.locator('.finish').click(); break; }
    const r = await t.ev(() => ({ d: __WH.game.result.delivered, q: __WH.game.result.quota, ok: __WH.game.result.success, c: __WH.game.result.coins, geo: __WH.game.stage.renderer.info.memory.geometries, left: __WH.shift?.timeLeft })); ok(`night ${night}: quota met by mouse`, r.ok, `${r.d}/${r.q}, ${r.c} coins, owned ${Object.entries(up).map(([k, v]) => k + v).join(' ') || 'nothing'}`);
    const pace = Object.entries(log.time).map(([k, v]) => `${k} ${(v / log.n[k]).toFixed(2)}`).join(', '); console.log(`     seconds per action, reach and thought included: ${pace}`);
    await t.page.waitForSelector('.report', { timeout: 10000 }); await t.page.waitForTimeout(1300); ok('the report needs no sideways scrolling', await t.ev(() => { const f = document.querySelector('.report .form'); return f.scrollWidth <= f.clientWidth && getComputedStyle(f).overflowX === 'hidden'; })); if (night === 2) await t.shot('06-shift-summary'); await ui(t, 'next');
    if (night === 5) { await t.page.waitForSelector('.finale'); await t.run(4); await t.shot('08-finale'); ok('everyone is there on Christmas morning', await t.ev(() => { const c = __WH.game.workshop.crew; return [c.santa, c.boss, c.runner, c.wrapper].every((a) => a.root.visible && a.script); })); await t.run(4.2); await t.page.waitForSelector('.final'); const s = await save(t); ok('campaign finished', s.completed && !!s.rank, `rank ${s.rank}`); await t.run(2); await t.shot('09-final-evaluation'); const n = s.stats.shifts; await t.page.reload(); await t.page.waitForFunction('window.__WH'); ok('final result is not awarded twice', (await save(t)).stats.shifts === n); await ui(t, 'cont'); ok('endless mode unlocked', /endless/i.test(await t.page.locator('.catalogue footer').innerText())); return t; }
    await t.page.waitForSelector('.catalogue'); if (night === 2) await t.shot('08-shop'); const c0 = (await save(t)).coins; let bought = 0; for (let tab = 0; tab < 3; tab++) { await ui(t, 'tab', tab); for (let k = 0; k < 12; k++) { const b = t.page.locator('.buy:not(.poor)'); if (!await b.count()) break; await b.first().click(); bought++; } }
    { const over = await t.ev(() => [...document.querySelectorAll('.goods, .case')].some((e) => e.scrollWidth > e.clientWidth) || Math.max(...[...document.querySelectorAll('.goods article')].map((e) => e.getBoundingClientRect().right)) > document.querySelector('.case').getBoundingClientRect().left); ok('the catalogue keeps to its pages', !over); } const s = await save(t); ok('coins buy upgrades', bought > 0 && s.coins < c0, `${bought} bought`); await ui(t, 'go'); await t.page.waitForSelector('.intro'); await ui(t, 'go'); ok(`night ${night + 1} follows`, await t.ev((n) => __WH.shift.night === n, night + 1)); return t;
  },
  async night1(ok) { return parts.campaign(ok, 1); }, async night2(ok) { return parts.campaign(ok, 2); }, async night3(ok) { return parts.campaign(ok, 3); }, async night4(ok) { return parts.campaign(ok, 4); }, async night5(ok) { return parts.campaign(ok, 5); },
  /** Every screen at every size: nothing clipped, everything on the bench reachable. */
  async layout(ok, sizes = [[800, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1080]]) {
    const t = await open({ save: veteran() }); for (const [width, height] of sizes) {
      await t.page.setViewportSize({ width, height }); await t.ev((s) => { __WH.game.save = s; __WH.game.menu(); }, veteran()); const bad = [], look = async (name) => { await t.page.mouse.move(2, 300); await t.page.waitForTimeout(450); /* judged at rest, once whatever slides or swings in has arrived */ await t.ev(() => Promise.all(document.getAnimations().filter((x) => x.effect.getComputedTiming().endTime < 5000).map((x) => x.finished.catch(() => 0))).then(() => 0)); const r = await t.ev(clipped); if (r.length) bad.push(`${name}: ${r.join(' | ')}`); };
      await t.run(1); await look('menu'); await t.ev(() => __WH.game.list('menu')); await look('list'); await t.ev(() => __WH.game.shop()); for (let i = 0; i < 3; i++) { await ui(t, 'tab', i); await look(`shop${i}`); } await t.shot(`size-${width}x${height}-shop`);
      await t.ev(() => { __WH.game.save.gifts = {}; __WH.game.play(); }); await look('intro'); await ui(t, 'go'); await t.run(4); await t.ev(() => { __WH.game.ui.banner('Quota met!', 'Keep wrapping for bonus coins, or finish the shift'); }); await look('hud');
      const hid = await t.ev(() => { const s = __WH.shift, pts = { chute: [4.8, 0.2, 0.42], tape: [1.18, 0.2, 1.86], bow: [1.84, 0.2, 1.86], mat: [0.2, 0.3, 0.42], mat2: [2.8, 0.3, 0.42], nearL: [-2.6, 0.3, 1.2], nearR: [3.2, 0.3, 1.3], belt: [-3.55, 0.5, -0.95] }; for (const [k, v] of Object.entries(__WH.game.floor.tools)) if (v.bin.visible) pts[k] = [v.bin.position.x, 0.3, v.bin.position.z]; return Object.entries(pts).filter(([, p]) => { const q = __WH.screen({ x: p[0], y: p[1], z: p[2] }); return q.x < 6 || q.y < 6 || q.x > innerWidth - 6 || q.y > innerHeight - 6 || document.elementFromPoint(q.x, q.y)?.id !== 'game'; }).map(([k]) => k); });
      if (hid.length) bad.push(`out of reach: ${hid}`); await t.shot(`size-${width}x${height}`); await t.page.keyboard.press('Escape'); await look('pause'); await ui(t, 'settings'); await look('settings');
      await t.ev(() => { const g = __WH.game; g.save.rank = 'A'; g.save.completed = true; g.ui.final(g.save); }); await look('final'); ok(`${width}x${height}: nothing clipped or unreachable`, !bad.length, bad.join('; '));
    } return t;
  },
  /** The built game, served from a sub-path exactly as GitHub Pages does. Needs `npm run build` first. */
  async production(ok) {
    const dist = new URL('../../dist/', import.meta.url).pathname, base = '/WRAP-HAPPENS-/', type = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' }, missing = [];
    const srv = http.createServer((q, r) => { const f = q.url.split('?')[0].replace(base, '') || 'index.html', file = dist + f; if (!q.url.startsWith(base) || f.includes('..') || !fs.existsSync(file)) { missing.push(q.url); r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(file)); });
    await new Promise((r) => srv.listen(0, r)); const t = await open({ url: `http://localhost:${srv.address().port}${base}`, query: '?dev&preview=all' }); await t.page.waitForSelector('.menu'); await t.page.waitForTimeout(3000);
    ok('development tools are absent', await t.ev(() => !window.__WH && !/no modifier/.test(document.body.innerText))); await ui(t, 'new'); await ui(t, 'go'); await t.page.waitForTimeout(6000); ok('the first shift runs in real time', /teddy|bear/i.test(await t.page.locator('.coach p').innerText())); await t.shot('13-production-build');
    const odd = missing.filter((m) => !/(elf|santa)\.glb|workshop\.ogg|favicon/.test(m)); ok('every asset resolves under a sub-path', !odd.length, odd.join()); srv.closeAllConnections(); srv.close(); return t;
  },
  async fallback(ok) {
    const t = await open({ save: veteran(), block: /\.(glb)$/ }); await t.run(1); ok('no GLB available: game still starts', await t.ev(() => __WH.models().length === 0)); await t.ev(() => { __WH.night(5); __WH.clearBelt(); ['cat', 'goose', 'crab'].forEach((g) => __WH.spawn(g)); });
    ok('stand-ins can be wrapped', await until(t, () => __WH.shift.stats.delivered >= 3, 150)); await t.ev(() => { __WH.clearBelt(); ['frog', 'raccoon', 'hedgehog'].forEach((g) => __WH.spawn(g)); }); await t.run(5); await t.shot('12-fallback-models'); return t;
  },
  /** Santa, the supervisor and the elves: nobody walks through anybody, floats, slides or stands in the pose the model came with. */
  async staff(ok) {
    const t = await open(); await t.ev(() => { __WH.night(3, { elf: 2 }); __WH.clearBelt(); __WH.shift.timeLeft = 1e5; __WH.game.workshop.crew.santaCd = 1; });
    const r = await t.ev(() => {
      const C = __WH.game.workshop.crew, st = {}, pairs = {}, bumps = {}, SOLID = { bench: [-3.05, 4.12, -1.62, 2.2], counter: [-1.9, 0.4, -5.36, -4.64], line: [-4.7, 3.95, -7.2, -6.25], desk: [-5.82, -4.88, -4.03, -3.47], paper: [0.55, 1.35, -5.0, -4.5], nutcracker: [-3.4, -2.7, -5.3, -4.6], tree: [6.3, 9.2, -7, -4], sack: [5.45, 6.9, -2.4, -1], shelves: [-7.9, -4.7, -8.8, -7.75], wallL: [-20, -8.4, -20, 20], wallR: [9.6, 20, -20, 20], railL: [4.2, 4.3, -6.75, -5.5], railR: [5.6, 5.7, -6.75, -5.5], horse: [-7.3, -6.5, -3.6, -2.6] }, at = (o) => { const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
      for (let i = 0; i < 30 * 75; i++) {
        for (const a of C.all) { a.p_ = [a.x, a.z]; a.f_ = ['LeftFoot', 'RightFoot'].map((k) => at(a.B[k])); } __WH.game.step(1 / 30); const v = C.all.filter((a) => a.root.visible);
        for (const a of v) {
          a.root.updateMatrixWorld(true); const s = (st[a.name] ??= { walk: 0, slip: 0, feet: 0, spread: 0, n: 0 }), f = ['LeftFoot', 'RightFoot'].map((k) => at(a.B[k])), g = f.map((q, j) => (q[1] - a.root.position.y) / a.k - a.w.foot0[j]), d = Math.hypot(a.x - a.p_[0], a.z - a.p_[1]); if (a.now.hop < 0.01) s.feet = Math.max(s.feet, Math.abs(Math.min(...g)));
          if (d > 1e-4 && d < 0.3 && a.now.walk > 0.95) { const j = g[0] < g[1] ? 0 : 1; s.walk += d; s.slip += Math.hypot(f[j][0] - a.f_[j][0], f[j][2] - a.f_[j][2]); }
          const hand = at(a.B.LeftHand), arm = at(a.B.LeftArm); s.n++; if (a.pose === 'rest' && a.poseT > 0.5 && a.now.walk < 0.05 && !a.props.length && !a.load && !a.reach.both && !a.reach.L && !a.reach.R && Math.hypot(hand[0] - arm[0], hand[2] - arm[2]) > Math.abs(hand[1] - arm[1]) * 0.8) s.spread++;
        }
        for (const a of v) for (const [k, [x0, x1, z0, z1]] of Object.entries(SOLID)) { const d = Math.hypot(Math.max(x0 - a.x, 0, a.x - x1), Math.max(z0 - a.z, 0, a.z - z1)), key = `${a.name}/${k}`; bumps[key] = Math.min(bumps[key] ?? 9, d); } if (C.santa.root.visible && C.santa.z < -8.2 && C.santa.z > -9.4) bumps['santa/doorframe'] = Math.min(bumps['santa/doorframe'] ?? 9, 0.75 - Math.abs(C.santa.x - 5));
        for (let x = 0; x < v.length; x++) for (let y = x + 1; y < v.length; y++) { const k = `${v[x].name}-${v[y].name}`; pairs[k] = Math.min(pairs[k] ?? 9, Math.hypot(v[x].x - v[y].x, v[x].z - v[y].z)); }
      }
      return { st, pairs, bumps };
    });
    const S = Object.entries(r.st), near = Object.entries(r.pairs).sort((a, b) => a[1] - b[1])[0]; ok('all seven are at work', S.length === 7, S.map(([k]) => k).join(' ')); ok('nobody walks through anybody', near[1] > (near[0].includes('santa') ? 0.8 : 0.5), `${near[0]} ${near[1].toFixed(2)}`);
    { const need = (k) => (k.startsWith('santa/rail') ? 0.5 : k.startsWith('santa') ? 0.55 : k.startsWith('supervisor') ? 0.36 : 0.26), bad = Object.entries(r.bumps).filter(([k, d]) => d < need(k)); ok('nobody walks into walls or furniture', !bad.length, bad.map(([k, d]) => `${k} ${d.toFixed(2)}`).join(' ')); } ok('one foot is always on the floor', S.every(([, s]) => s.feet < 0.01)); const w = S.filter(([, s]) => s.walk > 3); ok('feet keep up with the ground', w.length >= 3 && w.every(([, s]) => s.slip / s.walk < 0.35), w.map(([k, s]) => `${k} ${((100 * s.slip) / s.walk).toFixed(0)}%`).join(' ')); ok('arms hang when they have nothing to do', S.every(([, s]) => s.spread / s.n < 0.03), S.map(([k, s]) => `${k} ${((100 * s.spread) / s.n).toFixed(1)}%`).join(' '));
    // remarks: at most one per cooldown unless it is a milestone, never the same one twice running
    const said = await t.ev(() => { const C = __WH.game.workshop.crew, g = { id: 'cat', x: 0, z: 0 }; C.log = []; C.sayT = 0; for (let i = 0; i < 80; i++) { C.event('leftDesk', { gift: g }); C.event('wrongTool', { gift: g }); __WH.run(1); } return C.log; });
    ok('the supervisor does not go on about it', said.length >= 2 && said.length <= 4 && said.every((s, i) => !i || (s[0] !== said[i - 1][0] && s[1] - said[i - 1][1] >= 25)), said.map((s) => `${s[0]}@${s[1].toFixed(0)}`).join(' '));
    await t.ev(() => { __WH.game.workshop.crew.sayT = __WH.game.workshop.crew.saying = 0; __WH.game.workshop.crew.last = null; __WH.game.workshop.crew.event('leftDesk', { gift: { id: 'cat', x: 0, z: 0 } }); }); await t.run(0.4); const box = await t.page.locator('.speech p').boundingBox(), mat = await t.at({ x: 0.2, y: 0.4, z: 0.42 }); ok('the bubble is on screen and off the bench', box && box.width > 30 && box.x >= 0 && box.y >= 0 && box.y + box.height < mat.y - 120, JSON.stringify(box)); await t.shot('18-supervisor');
    // reactions may cut in at any moment, even between two steps, without anybody losing the thread
    const lost = await t.ev(() => { const C = __WH.game.workshop.crew, w = [C.runner, C.loader, C.boss, C.wrapper], from = w.map((a) => a.x + a.z), far = w.map(() => 0); for (let i = 0; i < 30 * 40; i++) { __WH.game.step(1 / 30); if (i < 900) w.forEach((a, j) => (i + j * 7) % 23 === 0 && C.over(a, ['startled', 'cheer', 'clap'][i % 3], 0.2)); w.forEach((a, j) => (far[j] = Math.max(far[j], Math.abs(a.x + a.z - from[j])))); } return { bad: w.filter((a) => ![a.x, a.z, a.ph, a.yaw].every(Number.isFinite) || !a.script).map((a) => a.name), far }; });
    ok('interrupted routines carry on', !lost.bad.length && lost.far[0] > 0.8 && lost.far[1] > 0.8, JSON.stringify(lost));
    // a hired elf wraps the present on the far mat without the player, and is paid for once
    await t.ev(() => { __WH.night(3, { elf: 3, station: 1 }); __WH.clearBelt(); __WH.spawn('teddy'); }); await t.run(3.5); await t.ev(() => { const s = __WH.shift; s.place(s.gifts.find((g) => g.id === 'teddy'), s.stations[1]); }); await t.run(14); ok('the hired elf wraps and ships one', await t.ev(() => __WH.shift.stats.delivered === 1 && __WH.game.workshop.crew.helper.root.visible)); await t.ev(() => __WH.night(3, {})); await t.run(0.2); ok('no wages, no elf', await t.ev(() => !__WH.game.workshop.crew.helper.root.visible));
    // Christmas morning can be skipped
    await t.ev(() => { __WH.game.save.rank = 'B'; __WH.game.finale(); }); await t.run(1); await t.page.locator('.finale .btn').click(); await t.page.waitForTimeout(160); await t.run(0.1); ok('the ending can be skipped', await t.page.locator('.final').count() === 1);
    return t;
  },
  /** The belt meets the bench without two surfaces fighting for the same pixels, still and moving, at three window sizes. */
  async conveyor(ok) {
    const t = await open(); for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
      await t.page.setViewportSize({ width, height }); await t.page.waitForFunction((w) => { const c = document.querySelector('canvas'), a = __WH.game.stage.camera.aspect; return innerWidth === w && c.width >= w && Math.abs(a - innerWidth / innerHeight) < 0.01 && Math.abs(c.width / c.height - a) < 0.01; }, width); await t.ev(() => { __WH.night(3); __WH.clearBelt(); __WH.game.floor.quiet = true; __WH.game.workshop.crew.all.forEach((q) => (q.root.visible = false));   /* the supervisor stands behind the joint and moves */ }); await t.run(2.6);
      for (const moving of [true, false]) {
        if (!moving) await t.ev(() => Object.defineProperty(__WH.shift, 'beltV', { get: () => 0, set() {}, configurable: true }));
        const a = await t.at({ x: -4.4, y: 0, z: -1 }), n = await t.ev(async ([x, y, w, h]) => {
          const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), src = document.querySelector('canvas'), k = src.width / innerWidth, f = []; c.width = w; c.height = h;
          for (let i = 0; i < 10; i++) { __WH.run(1 / 60); __WH.draw(); g.drawImage(src, x * k, y * k, w * k, h * k, 0, 0, w, h); f.push(g.getImageData(0, 0, w, h).data); }
          let bad = 0, box = [w, h, 0, 0]; for (let p = 1; p < f[0].length; p += 4) { let flips = 0, last = 0; for (let i = 1; i < f.length; i++) { const d = f[i][p] - f[i - 1][p]; if (Math.abs(d) > 14) { const s = Math.sign(d); if (last && s !== last) flips++; last = s; } } if (flips >= 3) { bad++; const X = (p >> 2) % w, Y = Math.floor((p >> 2) / w); box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)]; } }
          return { share: bad / (w * h), box, w, h, seen: __WH.shift.gifts.map((g) => g.id), canvas: [src.width, src.height, innerWidth, innerHeight], cam: __WH.game.stage.camera.position.toArray() };
        }, [Math.max(0, Math.round(a.x)), Math.round(a.y) - 20, Math.round(width * 0.156), Math.round(height * 0.3)]);
        ok(`${width}x${height}: joint steady, belt ${moving ? 'moving' : 'stopped'}`, n.share < 0.001, `${(n.share * 100).toFixed(3)}% of pixels flicker${n.share < 0.001 ? '' : ' ' + JSON.stringify(n)}`);
      }
    } return t;
  },
  /** A save written by the first release, before wrapping by hand existed. */
  async oldsave(ok) {
    const up = { nimble: 3, bonus: 2, tape: 2, snacks: 1, station: 1, taper: 1, bow: 1 }, old = veteran({ night: 4, completed: false, rank: null, coins: 321, up, bankedShift: 3, endlessBest: 0 });
    const t = await open({ save: old }); await t.run(1); await ui(t, 'cont'); await t.page.waitForSelector('.catalogue'); await t.shot('13-old-save');
    let s = await save(t); ok('old save opens on its own night with its coins', s.night === 4 && s.coins === 321); ok('old upgrades kept', JSON.stringify(s.up) === JSON.stringify(up));
    await ui(t, 'go'); await t.page.waitForSelector('.intro'); await ui(t, 'go'); await t.run(2); ok('old upgrades work on the new bench', await t.ev(() => __WH.shift.stations.length === 2 && __WH.shift.level('taper') === 1 && !__WH.shift.tutorial));
    ok('presents still ship', await until(t, () => __WH.shift.stats.delivered >= 2, 130)); return t;
  },
};
function clipped() {
  const out = []; for (const e of document.querySelectorAll('#ui *')) {
    if (!e.checkVisibility({ opacityProperty: true })) continue; const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own && !e.matches('button, img, canvas, input, select')) continue; if (e.closest('.floats, .pointer')) continue;
    const r = e.getBoundingClientRect(), scroll = (() => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p; })(), n = (e.textContent.trim() || e.className).slice(0, 24);
    if (r.left < -1 || r.right > innerWidth + 1 || ((r.top < -1 || r.bottom > innerHeight + 1) && !(scroll && scroll.scrollHeight > scroll.clientHeight))) out.push(`off screen "${n}"`); if (scroll) { const s = scroll.getBoundingClientRect(); if (r.right > s.right + 1 || r.left < s.left - 1) out.push(`cut off "${n}"`); }
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) out.push(`overflow "${n}"`);
  } return out;
}
