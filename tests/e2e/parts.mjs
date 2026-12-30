import { open } from './driver.mjs';
import http from 'node:http';
import fs from 'node:fs';
import { act } from './player.mjs';
const ui = (t, a, i = 0) => t.page.locator(`#ui [data-a="${a}"]`).nth(i).click();
const save = (t) => t.ev(() => JSON.parse(localStorage.getItem('wrap-happens.save')));
const G = ['frog', 'basketball', 'robot', 'cactus', 'crab', 'hedgehog', 'pufferfish', 'jack', 'umbrella', 'fan', 'magnet', 'teeth', 'cat', 'goose', 'raccoon'];
const veteran = (o = {}) => ({ v: 1, night: 5, retries: 0, coins: 640, tutorial: true, up: {}, gifts: Object.fromEntries(G.map((id, i) => [id, { seen: true, wrapped: i, escapes: 1, mods: ['giant'] }])), stats: { delivered: 160, perfect: 120, escapes: 5, tears: 6, coins: 5000, maxCombo: 22, shifts: 4, fails: 0 }, ...o });
const until = async (t, fn, max = 120) => { for (let i = 0; i < max; i++) { if (await t.ev(fn)) return true; await act(t); } return false; };

export const parts = {
  async tutorial(ok) {
    const t = await open(); await t.run(6); await t.shot('01-main-menu');
    await ui(t, 'new'); await t.run(1); await ui(t, 'go'); await t.run(3); ok('lesson starts with the clock held', await t.ev(() => __WH.shift.tutorial && __WH.shift.timeLeft === __WH.shift.totalTime));
    await t.shot('02-first-shift');
    const seen = new Set(); for (let i = 0; i < 60 && await t.ev(() => !!__WH.game.lesson); i++) { seen.add(await t.ev(() => document.querySelector('.coach p')?.textContent)); await act(t); }
    ok('lesson completed with the mouse', await t.ev(() => !__WH.game.lesson && __WH.shift.stats.delivered === 1 && !__WH.shift.tutorial), `${seen.size} messages`);
    const left = await t.ev(() => __WH.shift.timeLeft); await t.run(2); ok('clock runs after the lesson', await t.ev((l) => __WH.shift.timeLeft < l, left));
    // refresh mid-shift: no coins kept, lesson not repeated
    await t.page.reload(); await t.page.waitForFunction('window.__WH && __WH.models().length === 7'); await t.ev('__WH.game.keepRunning = true; __WH.lazy()'); let s = await save(t);
    ok('refreshing mid-shift banks nothing', s.coins === 0 && s.stats.delivered === 0 && s.tutorial === true); await ui(t, 'cont'); await t.run(0.5); await ui(t, 'go'); ok('continue resumes night 1 without the lesson', await t.ev(() => __WH.shift.night === 1 && !__WH.shift.tutorial));
    return t;
  },
  async failure(ok) {
    const t = await open(); await ui(t, 'new'); await ui(t, 'go'); await t.run(0.2); await t.page.locator('.coach .link').click(); let s; ok('the lesson can be skipped', await t.ev(() => !__WH.shift.tutorial));
    // do nothing: fail, keep coins, retry the same night
    ok('one present shipped', await until(t, () => __WH.shift.stats.delivered >= 1, 60)); await t.run(100); await t.run(85); await t.page.waitForTimeout(1700); await t.shot('10-failed-shift');
    s = await save(t); ok('failure keeps earned coins', s.coins > 0 && s.night === 1 && s.retries === 1, `${s.coins} coins`);
    await ui(t, 'next').catch(() => {}); await t.page.waitForSelector('.catalogue'); ok('catalogue offers a retry', /Retry night 1/.test(await t.page.locator('.catalogue footer').innerText()));
    const c0 = s.coins; await t.ev(() => { __WH.coins(200); __WH.game.shop(); }); await t.page.locator('.buy').first().click(); s = await save(t); ok('purchase is saved at once', s.coins < c0 + 200 && Object.values(s.up).some(Boolean));
    await t.page.reload(); await t.page.waitForFunction('window.__WH'); const s2 = await save(t); ok('purchase survives a reload', JSON.stringify(s2.up) === JSON.stringify(s.up) && s2.coins === s.coins);
    // new game asks before erasing
    await ui(t, 'new'); await t.page.waitForSelector('dialog[open]'); await t.page.locator('dialog [data-a=no]').click(); ok('declining keeps the save', (await save(t)).coins === s.coins); await ui(t, 'new'); await t.page.locator('dialog [data-a=yes]').click(); await t.page.waitForSelector('.intro'); ok('accepting starts over', (await save(t)).coins === 0);
    return t;
  },
  async gifts(ok) {
    const t = await open({ save: veteran() });
    for (const id of G) {
      await t.ev((x) => { __WH.night(5); __WH.clearBelt(); __WH.spawn(x); }, id); let n = 0; for (; n < 60 && await t.ev(() => __WH.shift.stats.delivered < 1); n++) await act(t);
      const r = await t.ev(() => ({ d: __WH.shift.stats.delivered, left: __WH.shift.gifts.length })); ok(`${id}: calmed, wrapped and shipped by mouse`, r.d === 1 && r.left === 0, `${n} actions`);
      if (id === 'cat') { await t.ev(() => { __WH.night(5); __WH.clearBelt(); __WH.spawn('cat'); }); await t.run(4); const b = await t.bin('fish'); await t.click(b); await t.page.mouse.move(b.x + 60, b.y + 60); await t.shot('03-neutralizing'); await t.page.mouse.click(700, 420, { button: 'right' }); ok('right click puts the tool back', await t.ev(() => __WH.game.input.tool === null)); }
    }
    return t;
  },
  async wrapping(ok) {
    const t = await open({ save: veteran() }); await t.ev(() => { __WH.night(5); __WH.clearBelt(); __WH.spawn('cat'); }); await t.run(4);
    // drag a tool from its bin straight onto the gift, then drag the gift onto the mat
    let g = await t.gift(); await t.drag(await t.bin('fish'), g.p); await t.run(2.5); g = await t.gift(); ok('dragging a fish onto the cat calms it', g.secured); const c = await t.at({ x: 0.12, y: 0.3, z: 0.42 }); await t.drag(g.p, c); await t.run(1); ok('dragging the cat onto the mat places it', (await t.stage()) === 'sides', await t.stage());
    await t.drag({ x: c.x - 150, y: c.y }, { x: c.x + 60, y: c.y }); await t.run(0.16); await t.shot('04-wrapping-halfway'); await t.drag({ x: c.x + 150, y: c.y }, { x: c.x - 60, y: c.y }); await t.run(0.5); ok('two swipes fold the sides', (await t.stage()) === 'ends');
    await t.drag({ x: c.x, y: c.y + 90 }, { x: c.x, y: c.y - 60 }); await t.run(0.4); await t.drag({ x: c.x, y: c.y - 120 }, { x: c.x, y: c.y + 40 }); await t.run(0.7); ok('two swipes fold the ends', (await t.stage()) === 'tape', await t.stage());
    await t.drag({ x: c.x - 80, y: c.y - 40 }, { x: c.x + 90, y: c.y - 40 }, 12); await t.run(0.9); ok('a swipe tapes the seam', (await t.stage()) === 'bow', await t.stage());
    await t.drag(await t.at({ x: 2.1, y: 0.28, z: -1.15 }), c); await t.run(0.9); ok('dragging a bow finishes it', (await t.stage()) === 'done', await t.stage()); await t.shot('05-finished-present');
    await t.drag(c, { x: c.x + 330, y: c.y }, 10); await t.run(1.5); ok('throwing it right ships it', await t.ev(() => __WH.shift.stats.delivered === 1 && __WH.shift.earned > 0 || __WH.shift.stats.delivered === 1));
    // unsecured gift on the mat bursts out and is recoverable
    await t.ev(() => { __WH.clearBelt(); __WH.spawn('cactus'); }); await t.run(4); g = await t.gift(); await t.drag(g.p, c); await t.run(1); for (let i = 0; i < 12; i++) { await t.click(c); await t.run(0.5); } const st = await t.ev(() => __WH.shift.stats.delivered); ok('an unsecured cactus cannot be shipped', st === 1);
    ok('and is recoverable afterwards', await until(t, () => __WH.shift.stats.delivered === 2, 40));
    // pause and focus
    await t.page.keyboard.press('Escape'); ok('Escape pauses', await t.ev(() => __WH.game.mode === 'paused')); const l = await t.ev(() => __WH.shift.timeLeft); await t.run(3); ok('time stops while paused', await t.ev((x) => __WH.shift.timeLeft === x, l)); await t.shot('11-paused'); await t.page.keyboard.press('Escape'); ok('Escape resumes', await t.ev(() => __WH.game.mode === 'play'));
    await t.ev(() => { __WH.game.keepRunning = false; dispatchEvent(new Event('blur')); }); ok('losing focus pauses', await t.ev(() => __WH.game.mode === 'paused')); await ui(t, 'resume');
    const cat = await t.bin('fish'); await t.click(cat); await t.ev(() => dispatchEvent(new Event('blur'))); ok('focus loss puts the tool away', await t.ev(() => !__WH.game.input.tool)); await ui(t, 'resume');
    const max = await t.ev(() => __WH.all()); await t.ev((u) => { __WH.night(5, u); }, max); for (let i = 0; i < 30; i++) await act(t); await t.shot('07-automated-workshop'); ok('the automated workshop delivers', await until(t, () => __WH.shift.stats.delivered > 4, 160)); return t;
  },
  /** The whole campaign with a real mouse and real purchases, from "New game" to the final evaluation. */
  async campaign(ok) {
    const t = await open(); await ui(t, 'new'); const log = [];
    for (let guard = 0; guard < 9; guard++) {
      await t.page.waitForSelector('.intro'); await ui(t, 'go'); const night = await t.ev(() => __WH.shift.night); let i = 0, max = 0;
      for (let now = {}; !now.over; now = await act(t)) if (now.met) { await t.page.locator('.finish').click(); break; } max = await t.ev(() => __WH.game.stage.renderer.info.memory.geometries);
      const r = await t.ev(() => ({ d: __WH.game.result.delivered, ok: __WH.game.result.success, c: __WH.game.result.coins })); log.push(`n${night}:${r.d}${r.ok ? '' : ' FAILED'} +${r.c}c geo${max}`);
      await t.page.waitForSelector('.report', { timeout: 10000 }); if (night === 2) await t.shot('06-shift-summary'); await ui(t, 'next'); if (await t.page.locator('.final').count()) break;
      await t.page.waitForSelector('.catalogue'); if (night === 2) await t.shot('08-shop');
      for (let tab = 0; tab < 3; tab++) { await ui(t, 'tab', tab); for (let k = 0; k < 12; k++) { const b = t.page.locator('.buy:not(.poor)'); if (!await b.count()) break; await b.first().click(); } }
      await ui(t, 'go').catch(() => {});
    }
    const s = await save(t); ok('campaign finished from scratch by mouse', s.completed && !!s.rank, `${log.join(', ')}; rank ${s.rank}`); await t.run(2); await t.shot('09-final-evaluation');
    const n = s.stats.shifts; await t.page.reload(); await t.page.waitForFunction('window.__WH'); ok('final result is not awarded twice', (await save(t)).stats.shifts === n); await ui(t, 'cont'); ok('endless mode unlocked', /endless/i.test(await t.page.locator('.catalogue footer').innerText())); return t;
  },
  /** Every screen at every size: nothing clipped, everything on the bench reachable. */
  async layout(ok, sizes = [[800, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1080]]) {
    const t = await open({ save: veteran() }); for (const [width, height] of sizes) {
      await t.page.setViewportSize({ width, height }); await t.ev((s) => { __WH.game.save = s; __WH.game.menu(); }, veteran()); const bad = [], look = async (name) => { await t.page.waitForTimeout(450); const r = await t.ev(clipped); if (r.length) bad.push(`${name}: ${r.join(' | ')}`); };
      await t.run(1); await look('menu'); await t.ev(() => __WH.game.list('menu')); await look('list'); await t.ev(() => __WH.game.shop()); for (let i = 0; i < 3; i++) { await ui(t, 'tab', i); await look(`shop${i}`); } await t.shot(`size-${width}x${height}-shop`);
      await t.ev(() => { __WH.game.save.gifts = {}; __WH.game.play(); }); await look('intro'); await ui(t, 'go'); await t.run(4); await t.ev(() => { __WH.game.ui.banner('Quota met!', 'Keep wrapping for bonus coins, or finish the shift'); }); await look('hud');
      const hid = await t.ev(() => { const s = __WH.shift, pts = { chute: [4.4, 0.2, 0.42], tape: [1.27, 0.3, -1.1], bow: [2.1, 0.3, -1.1], mat: [0.12, 0.3, 0.42], mat2: [2.42, 0.3, 0.42], nearL: [-2.6, 0.3, 1.2], nearR: [3.2, 0.3, 1.3], belt: [-3.55, 0.5, -0.95] }; for (const [k, v] of Object.entries(__WH.game.floor.tools)) if (v.bin.visible) pts[k] = [v.bin.position.x, 0.3, v.bin.position.z]; return Object.entries(pts).filter(([, p]) => { const q = __WH.screen({ x: p[0], y: p[1], z: p[2] }); return q.x < 6 || q.y < 6 || q.x > innerWidth - 6 || q.y > innerHeight - 6 || document.elementFromPoint(q.x, q.y)?.id !== 'game'; }).map(([k]) => k); });
      if (hid.length) bad.push(`out of reach: ${hid}`); await t.shot(`size-${width}x${height}`); await t.page.keyboard.press('Escape'); await look('pause'); await ui(t, 'settings'); await look('settings');
      await t.ev(() => { const g = __WH.game; g.save.rank = 'A'; g.save.completed = true; g.ui.final(g.save); }); await look('final'); ok(`${width}x${height}: nothing clipped or unreachable`, !bad.length, bad.join('; '));
    } return t;
  },
  /** The built game, served from a sub-path exactly as GitHub Pages does. Needs `npm run build` first. */
  async production(ok) {
    const dist = new URL('../../dist/', import.meta.url).pathname, base = '/WRAP-HAPPENS-/', type = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' }, missing = [];
    const srv = http.createServer((q, r) => { const f = q.url.split('?')[0].replace(base, '') || 'index.html', file = dist + f; if (!q.url.startsWith(base) || f.includes('..') || !fs.existsSync(file)) { missing.push(q.url); r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(file)); });
    await new Promise((r) => srv.listen(0, r)); const t = await open({ url: `http://localhost:${srv.address().port}${base}`, query: '?dev&preview=all' }); await t.page.waitForSelector('.menu'); await t.page.waitForTimeout(3000);
    ok('development tools are absent', await t.ev(() => !window.__WH && !/no modifier/.test(document.body.innerText))); await ui(t, 'new'); await ui(t, 'go'); await t.page.waitForTimeout(6000); ok('the first shift runs in real time', /cat|kitten|belt|fish/i.test(await t.page.locator('.coach p').innerText())); await t.shot('13-production-build');
    const odd = missing.filter((m) => !/(elf|santa)\.glb|workshop\.ogg|favicon/.test(m)); ok('every asset resolves under a sub-path', !odd.length, odd.join()); srv.closeAllConnections(); srv.close(); return t;
  },
  async fallback(ok) {
    const t = await open({ save: veteran(), block: /\.(glb)$/ }); await t.run(1); ok('no GLB available: game still starts', await t.ev(() => __WH.models().length === 0)); await t.ev(() => { __WH.night(5); __WH.clearBelt(); ['cat', 'goose', 'crab'].forEach((g) => __WH.spawn(g)); });
    ok('stand-ins can be wrapped', await until(t, () => __WH.shift.stats.delivered >= 3, 150)); await t.ev(() => { __WH.clearBelt(); ['frog', 'raccoon', 'hedgehog'].forEach((g) => __WH.spawn(g)); }); await t.run(5); await t.shot('12-fallback-models'); return t;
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
