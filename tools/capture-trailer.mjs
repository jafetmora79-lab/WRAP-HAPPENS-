// Records the trailer from the real game, one exact frame at a time. Needs the dev server (npm run dev -- --port 5199) and ffmpeg.
//   node tools/capture-trailer.mjs preview <shot...>   quick low-res contact sheet with times, and what happened when
//   node tools/capture-trailer.mjs shot <shot...>      the frames the edit uses, 1920x1080
//   node tools/capture-trailer.mjs edit                captions, sound and the finished mp4
import { open } from '../tests/e2e/driver.mjs';
import { act, pull } from '../tests/e2e/player.mjs';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { SHOTS, EDIT, CAPTIONS, MOODS, EXTRA } from './trailer-shots.mjs';

const OUT = process.env.TRAILER_OUT || new URL('../trailer/', import.meta.url).pathname, FPS = 30, [, , mode, ...names] = process.argv; fs.mkdirSync(OUT, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
/** A shot with a `take` never plays out the same twice: it is recorded whole and the edit cuts from that. */
const windows = (name) => SHOTS[name].take ? [{ id: `take-${name}`, from: 0, len: SHOTS[name].take }] : EDIT.filter((e) => e.shot === name).sort((a, b) => a.from - b.from);

async function stage(width = 1920) {
  const t = await open({ width, height: 1080 }); await t.ev((q) => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; if (q) { const r = __WH.game.stage; r.renderer.setPixelRatio(0.3); r.setQuality = () => {}; } }, mode === 'preview');
  await t.page.addScriptTag({ type: 'module', url: process.env.TRAILER_PAGE || '/tools/trailer-page.js' }); await t.page.waitForFunction('!!window.TR'); return t;
}
async function record(name) {
  const shot = SHOTS[name], preview = mode === 'preview', t = await stage(), cdp = await t.page.context().newCDPSession(t.page), wins = windows(name), end = preview ? 1e9 : Math.max(...wins.map((w) => w.from + w.len * (w.speed || 1))); let sim = 0, live = false, over = false; const sheets = [], enc = wins.map((w) => ({ ...w, n: Math.round(w.len * FPS), got: 0, speed: w.speed || 1 }));
  const grab = async (q) => { await t.ev('TR.draw()'); return Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: q, optimizeForSpeed: true })).data, 'base64'); };
  // every wait of the player, every pause of the script comes through here: time moves in frames
  t.run = async (s) => {
    if (!live) return t.ev((x) => TR.run(x), s); if (over) return; const to = sim + s;
    while (sim < to - 1e-6) {
      const w = !preview && enc.find((e) => e.got < e.n && sim < e.from + (e.n * e.speed) / FPS), next = preview ? Math.floor(sim / shot.every + 1 + 1e-6) * shot.every : w ? w.from + (w.got * w.speed) / FPS : 1e9;
      const d = Math.min(1 / 30, to - sim, Math.max(1e-4, next - sim)); if (next > sim + 1e-6) { await t.ev((x) => TR.step(x), d); sim += d; } if (sim < next - 1e-6) continue;
      if (preview) { const f = `${OUT}p-${name}-${sheets.length}.jpg`; fs.writeFileSync(f, await grab(70)); sheets.push([f, sim]); } else { w.enc ??= spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', `${FPS}`, '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `${OUT}${w.id}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }); const b = await grab(96); if (!w.enc.stdin.write(b)) await new Promise((ok) => w.enc.stdin.once('drain', ok)); if (++w.got === w.n) { w.enc.stdin.end(); await new Promise((ok) => w.enc.on('close', ok)); console.log(w.id, w.n, 'frames'); } if (enc.every((e) => e.got === e.n)) { over = true; return; } }
    }
  };
  const ctl = { t, ev: t.ev, run: (s) => t.run(s), act: (p) => act(t, p), pull: (a, o) => pull(t, a, o), get over() { return over || sim > (preview ? shot.max || 30 : end + 0.5); }, async roll() { await t.ev(() => TR.reset()); live = true; sim = 0; } };
  await shot.play(ctl); const log = await t.ev(() => ({ log: TR.log, events: TR.events })); fs.writeFileSync(`${OUT}${name}.json`, JSON.stringify(log)); if (t.errors.length) console.log(name, 'ERRORS', t.errors.slice(0, 3)); await t.close();
  if (preview) { const cols = 6; ff(...sheets.flatMap(([f]) => ['-i', f]), '-filter_complex', sheets.map(([, s], i) => `[${i}]scale=400:-1,drawtext=text='${s.toFixed(2)}':x=6:y=205:fontsize=17:fontcolor=white:box=1:boxcolor=black[v${i}]`).join(';') + ';' + sheets.map((_, i) => `[v${i}]`).join('') + (sheets.length > 1 ? `xstack=inputs=${sheets.length}:layout=${sheets.map((_, i) => `${(i % cols) * 400}_${Math.floor(i / cols) * 225}`).join('|')}` : 'null'), '-q:v', '4', `${OUT}preview-${name}.jpg`); sheets.forEach(([f]) => fs.unlinkSync(f)); console.log(name, JSON.stringify(log.events.filter((e) => !['fold', 'land', 'knock', 'hop', 'bounce', 'spawn', 'cut'].includes(e[1]) || e[2]).slice(0, 60))); }
}

async function edit() {
  const t = await stage(), { page } = t, D = EDIT.reduce((s, e) => s + e.len, 0), cap = []; 
  // captions: gift tags in the game's own lettering
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'cap'; document.documentElement.append(d); document.body.style.visibility = 'hidden'; document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent'; const s = document.createElement('style'); s.textContent = `#cap{position:fixed;inset:0;display:grid;z-index:99999;visibility:visible} #cap .tag{position:relative;justify-self:center;align-self:end;margin-bottom:58px;padding:20px 58px 24px 96px;font:400 66px/1 var(--show);letter-spacing:.01em;color:#a8161f;background:var(--grain),#f7e6c2;background-blend-mode:multiply;clip-path:polygon(52px 0,100% 0,100% 100%,52px 100%,0 66%,0 34%)} #cap .wrap{justify-self:center;align-self:end;filter:drop-shadow(0 8px 10px #0009);transform:rotate(-1.2deg);display:grid} #cap .tag::before{content:'';position:absolute;left:36px;top:50%;width:24px;height:24px;margin-top:-12px;border-radius:50%;background:#17402b;box-shadow:0 0 0 6px #d99f38} #cap .tag::after{content:'';position:absolute;inset:9px 10px 9px 76px;border:3px solid #17402b;border-radius:4px;opacity:.75} #cap .end{align-self:end;justify-self:start;margin:0 0 300px 96px;text-align:left;display:grid;gap:10px;color:#f7e6c2;font:400 40px/1.1 var(--show);text-shadow:0 3px 8px #000c,0 0 2px #000} #cap .end b{font-weight:400;justify-self:start;color:#f7e6c2;background:#a8161f;padding:8px 22px 10px;border-radius:6px;font-size:36px;text-shadow:none;box-shadow:0 4px 8px #0008}`; document.head.append(s); });
  for (const [i, c] of CAPTIONS.entries()) { await page.evaluate((c) => { document.getElementById('cap').innerHTML = c.end ? `<div class="end"><span>${c.text}</span><b>${c.sub}</b></div>` : `<div class="wrap"><div class="tag">${c.text}</div></div>`; }, c); await T_sleep(120); await page.screenshot({ path: `${OUT}cap${i}.png`, omitBackground: true }); cap.push(`${OUT}cap${i}.png`); }
  // sound: every effect where its frame ended up after the cut
  let at = 0; const sounds = []; for (const e of EDIT) { const sp = e.speed || 1, { log } = JSON.parse(fs.readFileSync(`${OUT}${e.shot}.json`)); let belt = 0; for (const [s, n, a] of log) { if (n === '#belt' && s <= e.from) belt = a; if (s >= e.from - 0.02 && s < e.from + e.len * sp - 0.03 && n !== 'hover' && !(e.mute || []).includes(n)) sounds.push([at + Math.max(0, (s - e.from) / sp), n, a]); } sounds.push([at, '#belt', belt]); e.at = at; at += e.len; } sounds.push(...EXTRA);
  const m = await t.ev((o) => TR.mix(o), { length: D, sounds, moods: MOODS }); fs.writeFileSync(`${OUT}mix.wav`, Buffer.from(m.wav, 'base64')); console.log('mix peak before levelling', m.peak.toFixed(2)); await t.close();
  const n = EDIT.length, F = EDIT.map((_, i) => `[${i}:v]setpts=PTS-STARTPTS,fps=${FPS},setsar=1[c${i}]`).join(';') + ';' + EDIT.map((_, i) => `[c${i}]`).join('') + `concat=n=${n}:v=1:a=0[b0]`;
  const over = CAPTIONS.map((c, i) => `;[${n + i}:v]format=rgba,fade=in:st=${c.at}:d=0.1:alpha=1,fade=out:st=${(c.at + c.len - 0.12).toFixed(2)}:d=0.12:alpha=1[k${i}];[b${i}][k${i}]overlay=x=0:y='if(lt(t,${c.at}+0.22),130*pow(1-(t-${c.at})/0.22,3)*${c.end ? 0.2 : 1},0)':enable='between(t,${c.at},${c.at + c.len})'[b${i + 1}]`).join('');
  ff(...EDIT.flatMap((e) => (SHOTS[e.shot].take ? ['-ss', e.from.toFixed(4), '-t', `${e.len}`, '-i', `${OUT}take-${e.shot}.mp4`] : ['-i', `${OUT}${e.id}.mp4`])), ...cap.flatMap((c) => ['-loop', '1', '-framerate', `${FPS}`, '-t', `${D}`, '-i', c]), '-i', `${OUT}mix.wav`, '-filter_complex', F + over, '-map', `[b${CAPTIONS.length}]`, '-map', `${n + cap.length}:a`, '-r', `${FPS}`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-af', 'volume=7.5dB,alimiter=limit=0.8:attack=2:release=80:level=disabled', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-t', `${D}`, '-movflags', '+faststart', `${OUT}Wrap-Happens-Trailer.mp4`);
  ff('-i', `${OUT}Wrap-Happens-Trailer.mp4`, '-vf', `fps=1/1.6,scale=480:-1,tile=5x5:padding=4:color=0x17402b`, '-frames:v', '1', '-q:v', '3', `${OUT}Wrap-Happens-Contact-Sheet.jpg`); console.log('done', D.toFixed(2), 's');
}
const T_sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (mode === 'edit') await edit(); else for (const n of names) await record(n);
