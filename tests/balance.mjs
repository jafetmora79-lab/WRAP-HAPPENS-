// Plays whole campaigns with simulated elves and prints how each night went.  npm run test:sim [campaigns]
import { playShift, shop } from './bots.mjs';
import { NIGHTS } from '../src/config/nights.js';
import { makeRng } from '../src/core/util.js';
import { spawn } from 'node:child_process';
import os from 'node:os';

const RUNS = Number(process.argv[2]) || 6;
const PAIRS = ['beginner', 'average', 'expert'].flatMap((k) => ['smart', 'random', 'cheap'].map((b) => [k, b]));
if (process.argv[3] === undefined) {                       // one process per skill and shopping style, as many at a time as there are cores
  console.log('quotas', NIGHTS.map((n) => n.quota).join(' / ')); let stuck = 0; const queue = [...PAIRS.keys()], text = [];
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => { for (let i; (i = queue.shift()) !== undefined;) await new Promise((done) => { const p = spawn(process.execPath, [new URL(import.meta.url).pathname, RUNS, i]); let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('exit', (c) => { if (c) stuck++; text[i] = out; done(); }); }); }));
  process.stdout.write(text.join('')); console.log(stuck ? `FAIL: ${stuck} skill/build pairs got stuck` : 'OK: every skill level finishes every night with every shopping style'); process.exit(stuck ? 1 : 0);
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
let bad = 0;
{ const [skill, build] = PAIRS[process.argv[3]];
  const rows = NIGHTS.map(() => ({ first: [], tries: [], coins: [], up: [] }));
  for (let r = 0; r < RUNS; r++) {
    const save = { coins: 0, up: {} }, rng = makeRng(r * 77 + 5);
    for (let n = 1; n <= 5; n++) {
      let tries = 0, s;
      do {
        s = playShift({ night: n, upgrades: { ...save.up }, seed: r * 1000 + n * 10 + tries, retries: tries }, skill);
        if (!tries) { rows[n - 1].first.push(s.stats.delivered); rows[n - 1].coins.push(s.stats.coins); }
        tries++; save.coins += s.stats.coins;
        shop(save, build, Math.min(5, n + (s.quotaMet ? 1 : 0)), rng);
      } while (!s.quotaMet && tries < 6);
      rows[n - 1].tries.push(tries);
    }
  }
  const worst = rows.map((x) => Math.max(...x.tries));
  if (worst.some((t) => t >= 6)) bad++;
  console.log(`${skill.padEnd(8)} ${build.padEnd(6)}`, rows.map((x) => `${String(med(x.first)).padStart(3)} del ${String(med(x.coins)).padStart(5)}c ${(x.tries.reduce((a, b) => a + b, 0) / RUNS).toFixed(1)}t(max ${Math.max(...x.tries)})`).join(' | '));
}
process.exitCode = bad ? 1 : 0;
