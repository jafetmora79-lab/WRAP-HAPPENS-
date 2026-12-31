import { createRequire } from 'node:module';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
export const OUT = new URL('./output/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
export const URL_ = process.env.WH_URL || 'http://localhost:5199/';
/** WH_TOUCH=1 plays everything with one finger on a phone held sideways. */
const TOUCH = !!process.env.WH_TOUCH;
export async function open({ width = TOUCH ? 844 : 1280, height = TOUCH ? 390 : 720, query = '', save, url = URL_, scale = 1, block } = {}) {
  const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, ...(TOUCH && { hasTouch: true, isMobile: true }) }); const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  if (TOUCH) {
    const cdp = await ctx.newCDPSession(page), at = { x: 0, y: 0 }; let on = false; const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x, y: at.y }] });
    const mouse = { down: page.mouse.down.bind(page.mouse), up: page.mouse.up.bind(page.mouse) };
    Object.assign(page.mouse, { move: async (x, y, { steps = 1 } = {}) => { const a = { ...at }; for (let i = 1; i <= steps; i++) { at.x = a.x + ((x - a.x) * i) / steps; at.y = a.y + ((y - a.y) * i) / steps; if (on) await send('touchMove'); } if (on) await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)))); /* the browser hands touches over once a frame */ }, down: async (o) => { if (o?.button === 'right') return mouse.down(o); on = true; await send('touchStart'); }, up: async (o) => { if (o?.button === 'right') return mouse.up(o); on = false; await send('touchEnd'); } });
  }
  await page.addInitScript((s) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('wrap-happens.settings', JSON.stringify({ quality: 'medium' })); if (s) localStorage.setItem('wrap-happens.save', JSON.stringify(s)); } }, save);
  if (block) await page.route(block, (r) => r.abort());
  await page.goto(url + query);
  const dev = url === URL_ && !process.env.WH_PROD; if (dev) { for (let i = 0; !(await page.evaluate(`!!window.__WH && ${block ? 'true' : '__WH.models().length === 16 && __WH.game.workshop.crew.ready'}`)); i++) { if (errors.length || i > 200) { await browser.close(); throw new Error('Did not start: ' + (errors[0] || 'timeout')); } await page.waitForTimeout(150); } await page.evaluate('__WH.game.keepRunning = true; __WH.lazy()'); } await page.waitForFunction(() => !document.getElementById('load'), null, { timeout: 40000 });
  const t = {
    browser, page, errors, ev: (f, a) => page.evaluate(f, a), run: (s) => page.evaluate((x) => __WH.run(x), s), shot: async (n) => { if (dev) await page.evaluate('__WH.draw()'); await page.screenshot({ path: `${OUT}${n}.png` }); },
    at: (o) => page.evaluate((x) => __WH.screen(x), o),
    gift: (i = 0) => page.evaluate((k) => { const g = __WH.shift.gifts[k]; if (!g) return null; const v = __WH.game.floor.view(g); return { uid: g.uid, id: g.id, state: g.state, secured: g.secured, method: g.method, uses: g.uses, thaw: g.thaw, phase: g.b.phase, p: __WH.screen({ x: g.x, y: g.y + v.size.y * 0.45, z: g.z }) }; }, i),
    stage: (i = 0) => page.evaluate((k) => __WH.shift.stage(__WH.shift.stations[k]), i),
    async click(p) { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); }, async drag(a, b, n = 6) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: n }); await page.mouse.up(); },
    bin: (id) => page.evaluate((k) => { const b = __WH.game.floor.tools[k].bin.position; return __WH.screen({ x: b.x, y: 0.3, z: b.z }); }, id), close: () => browser.close(),
  };
  return t;
}
