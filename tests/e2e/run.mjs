// End-to-end checks with a real mouse in a real browser.   npm run test:e2e [part ...]
// Parts run side by side as separate processes; each starts its own browser. A dev server and a production preview are started if needed.
import { spawn } from 'node:child_process';
import { parts } from './parts.mjs';
import { URL_ } from './driver.mjs';
const up = (u) => fetch(u).then((r) => r.ok, () => false), wait = async (u) => { for (let i = 0; i < 60 && !await up(u); i++) await new Promise((r) => setTimeout(r, 250)); };
if (process.argv[2] === '--part') {
  const name = process.argv[3], t0 = Date.now(); let fails = 0; const ok = (what, pass, note = '') => { if (!pass) fails++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}: ${what}${note ? ` (${note})` : ''}`); };
  const all = { ...parts, layoutSmall: (o) => parts.layout(o, [[800, 600], [1280, 720], [1366, 768]]), layoutWide: (o) => parts.layout(o, [[1920, 1080], [2560, 1080]]) };
  try { const t = await all[name](ok); ok('no page errors', t.errors.length === 0, t.errors.join(' | ').slice(0, 500)); await t.close(); } catch (e) { ok('finished', false, e.stack.slice(0, 900)); }
  console.log(`     ${name} took ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(fails ? 1 : 0);
}
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['night5', 'night4', 'night3', 'night2', 'night1', 'gifts1', 'gifts2', 'gifts3', 'hands', 'trouble', 'tutorial', 'layoutSmall', 'wrapping', 'automation', 'failure', 'layoutWide', 'fallback', 'production', 'conveyor', 'staff', 'oldsave'];
let server; if (!await up(URL_)) { server = spawn('npx', ['vite', '--port', new URL(URL_).port, '--strictPort'], { stdio: 'ignore', detached: true }); await wait(URL_); }
let failed = 0; const queue = [...names]; await Promise.all([1, 2, 3, 4].map(async () => { for (let n; (n = queue.shift());) await new Promise((done) => { const p = spawn(process.execPath, [new URL(import.meta.url).pathname, '--part', n], { stdio: 'inherit' }); p.on('exit', (c) => { if (c) failed++; done(); }); }); }));
if (server) process.kill(-server.pid); console.log(failed ? `${failed} part(s) failed` : 'all parts passed'); process.exit(failed ? 1 : 0);
