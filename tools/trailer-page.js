// In-page half of the trailer capture (see capture-trailer.mjs). Only ever loaded by that script, through the dev server.
// Runs the page on its own clock so every recorded frame is exactly one step apart, however long it takes to draw.
import * as THREE from 'three';
import { makeModel } from '/src/view/giftview.js';
import { Actor } from '/src/view/actor.js';
import { GIFTS } from '/src/config/gifts.js';
import { Bot } from '/src/sim/bot.js';
import { AudioManager } from '/src/core/audio.js';
import { STATIONS } from '/src/config/layout.js';
import { paperTexture } from '/src/view/kit.js';

const W = window.__WH, G = W.game, lerp = (a, b, k) => a + (b - a) * k, ease = (t) => t * t * (3 - 2 * t);
const T = window.TR = { time: 0, log: [], events: [], cam: null, bot: null, scene: null, G, STATIONS, GIFTS };
// ---- the page's clock
const real = window.setTimeout, timers = new Map(); let ids = 1e6, now = performance.now(); performance.now = () => now;
window.setTimeout = (f, ms = 0, ...a) => { const id = ++ids; timers.set(id, { at: now + ms, f: () => f(...a) }); return id; }; const clear = window.clearTimeout; window.clearTimeout = (id) => { timers.delete(id); clear.call(window, id); };
T.sleep = (ms) => new Promise((ok) => real(ok, ms));
const born = new WeakMap(); const anims = () => { for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, now); a.pause(); } const t = now - born.get(a), end = a.effect.getComputedTiming().endTime; if (t >= end) a.finish(); else a.currentTime = t; } };
// ---- what is heard, and when
const play = G.audio.play.bind(G.audio); G.audio.play = (n, a) => { T.log.push([T.time, n, a ?? 0]); play(n, a); }; let belt = null; G.audio.setBelt = (on) => { if (on !== belt) { belt = on; T.log.push([T.time, '#belt', on ? 1 : 0]); } };
T.listen = (s) => s.on('*', (n, d) => T.events.push([+T.time.toFixed(2), n, d?.gift?.id || d?.holder?.id || d?.tool || d?.side || '']));
// ---- the camera: keys of [time, position, look, fov], eased between
const cam = G.stage.update.bind(G.stage); G.stage.update = (dt, m) => {
  cam(dt, m); if (!T.cam) return; const K = T.cam, c = G.stage.camera; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= T.time) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], k = a === b ? 0 : ease(Math.min(1, Math.max(0, (T.time - a[0]) / (b[0] - a[0])))), s = G.stage.shake ** 2 * 0.05;
  c.position.set(...[0, 1, 2].map((q) => lerp(a[1][q], b[1][q], k))); c.position.x += Math.sin(T.time * 71) * s; c.position.y += Math.sin(T.time * 83) * s; c.lookAt(...[0, 1, 2].map((q) => lerp(a[2][q], b[2][q], k))); c.fov = lerp(a[3], b[3], k); c.updateProjectionMatrix(); c.updateMatrixWorld();
};
// ---- the pointer, which a recording would otherwise not have
const P = document.createElement('div'); P.innerHTML = '<svg width="46" height="46" viewBox="0 0 24 24"><path d="M5 2.5 L5 19 L9.3 15.2 L12.2 21.4 L15 20.1 L12.2 14.1 L18 13.7 Z" fill="#fff8e8" stroke="#2a160b" stroke-width="1.7" stroke-linejoin="round"/></svg>'; P.style.cssText = 'position:fixed;left:-10px;top:-5px;z-index:999;pointer-events:none;transform-origin:10px 5px;filter:drop-shadow(0 3px 3px #0007);display:none'; document.body.append(P);
let mx = 960, my = 900, px = mx, py = my, down = 0, pk = 0; addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }, true); addEventListener('pointerdown', () => (down = 1), true); addEventListener('pointerup', () => (down = 0), true);
T.pointer = (on) => (P.style.display = on ? '' : 'none');
T.step = (dt) => {
  now += dt * 1000; T.time += dt; W.time += dt; for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { timers.delete(id); t.f(); }
  T.each?.(); if (T.scene) T.scene.tick(dt); else { if (T.bot) T.bot.update(dt); G.step(dt); } G.stage.scene.updateMatrixWorld(); anims();
  const k = 1 - Math.exp(-dt * (down ? 40 : 15)); px += (mx - px) * k; py += (my - py) * k; pk += (down - pk) * (1 - Math.exp(-dt * 25)); P.style.transform = `translate(${px}px,${py}px) scale(${1 - pk * 0.14})`;
};
T.draw = () => { if (T.scene) G.stage.renderer.render(T.scene.scene, T.scene.cam); else W.draw(); const g = G.stage.renderer.getContext(); g.finish(); };
T.run = (s) => { for (let t = 0; t < s - 1e-6; t += 1 / 30) T.step(Math.min(1 / 30, s - t)); };
T.reset = () => { T.time = 0; T.log.length = 0; T.events.length = 0; belt = null; };
T.hint = (on) => { const s = document.createElement('style'); s.textContent = `.hint{visibility:${on ? 'visible' : 'hidden'}!important}`; document.head.append(s); };
/** Keeps a present turned toward the camera while it is loose. */
T.face = (yaw) => { const g = G.shift.gifts[0]; T.each = () => { g.rot = yaw; g.b.face = yaw; }; };
T.hud = (on) => (document.getElementById('ui').style.visibility = on ? '' : 'hidden');
T.useBot = (skill) => { T.bot = new Bot(G.shift, skill); };
T.until = (f, max = 60) => { for (let t = 0; t < max; t += 1 / 30) { if (f()) return true; T.step(1 / 30); } return false; };
/** An empty bench with these presents on it, already out of the chute. */
T.bench = (n, up, ...ids) => { W.night(n, up); W.clearBelt(); const s = G.shift; T.listen(s); ids.forEach((id) => W.spawn(id)); T.until(() => s.gifts.every((g) => g.state === 'ACTIVE'), 20); return s; };

// ---- the cast on a stage of its own: the same models, posed by the same rigs, under warm lights
T.showcase = (cast, { cam: keys, turn = 0 }) => {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d2a1c'); scene.fog = new THREE.Fog('#0d2a1c', 12, 30); scene.environment = G.stage.env; scene.environmentIntensity = 0.3;
  scene.add(new THREE.HemisphereLight('#ffeeda', '#1d3a28', 0.8)); const key = new THREE.DirectionalLight('#ffd9a4', 3); key.position.set(-3, 5, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 7, bottom: -5 }); key.shadow.normalBias = 0.02; key.shadow.radius = 5; const rim = new THREE.DirectionalLight('#ffe2b8', 1.1); rim.position.set(4, 3, -5); const warm = new THREE.PointLight('#ff9c48', 14, 12); warm.position.set(3, 2.2, 3); scene.add(key, rim, warm);
  // the backdrop is a sheet of the game's own wrapping paper, swept from the wall down under everybody's feet
  const W = 30, R = 2.2, wall = turn ? -3.4 : -4.2, F = 9, H = 9, N = 90, arc = (R * Math.PI) / 2, all0 = F + arc + H, geoP = new THREE.PlaneGeometry(W, all0, 1, N), P = geoP.attributes.position, U = geoP.attributes.uv, tile = turn ? 2 : 3.2;
  for (let q = 0; q < P.count; q++) { const u = P.getX(q), l = P.getY(q) + all0 / 2; let y, z; if (l < F) { y = 0; z = wall + R + F - l; } else if (l < F + arc) { const a = (l - F) / R; y = R - R * Math.cos(a); z = wall + R - R * Math.sin(a); } else { y = R + l - F - arc; z = wall; } P.setXYZ(q, u, y, z); U.setXY(q, u / tile, l / tile); } geoP.computeVertexNormals();
  const print = paperTexture(1).clone(); print.wrapS = print.wrapT = THREE.RepeatWrapping; print.anisotropy = 8; print.needsUpdate = true; const paper = new THREE.Mesh(geoP, new THREE.MeshStandardMaterial({ map: print, color: '#a3a399', roughness: 1, envMapIntensity: 0.4, side: THREE.DoubleSide })); paper.receiveShadow = true; scene.add(paper); scene.fog = null;
  const table = new THREE.Group(); scene.add(table); if (turn) { const wood = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.16, 64), new THREE.MeshStandardMaterial({ color: '#7a4526', roughness: 0.55 })); wood.position.y = 0.08; const band = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.022, 10, 80).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e0ac3e', metalness: 0.75, roughness: 0.3 })); band.position.y = 0.12; for (const m of [wood, band]) { m.castShadow = m.receiveShadow = true; table.add(m); } }
  const all = cast.map(([id, x, z, yaw = 0, k = 1, o = {}]) => {
    if (o.height) { const a = new Actor(scene, id, { height: o.height, girth: o.girth || 0, red: o.red, green: o.green }); a.at(x, z, yaw, 0); a.strike(o.pose || 'hips'); a.body.traverse((m) => m.isMesh && (m.castShadow = true)); return (dt) => a.update(dt); }
    const m = makeModel(GIFTS[id]), g = new THREE.Group(); g.add(m.root); g.position.set(x, turn ? 0.16 : 0, z); g.rotation.y = yaw; g.scale.setScalar(k * GIFTS[id].size); (turn ? table : scene).add(g); m.root.traverse((q) => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); let t = x * 3 + 5; const pose = { alert: 0, open: o.open || 0, moving: 0, spikes: 0, inflate: 0, fall: 0, on: 1, tilt: 0 };
    return (dt) => { t += dt; m.rig?.update(dt, { anim: 'idle', t, v: 0, gait: 0, alert: 0, spikes: 0, open: 0, y: 0 }, !!m.mixer); m.anim?.(pose, t, dt, { secured: false, speed: 1, pose, b: {} }); }; });
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60); T.pointer(false); T.hud(false);
  T.scene = { scene, cam, tick(dt) { for (const f of all) f(dt); table.rotation.y += dt * turn; const [a, b] = keys, k = Math.min(1, T.time / b[0]), p = [0, 1, 2].map((q) => lerp(a[1][q], b[1][q], k)); cam.position.set(...p); cam.lookAt(...a[2].map((v, q) => lerp(v, b[2][q], k))); cam.fov = lerp(a[3], b[3], k); cam.updateProjectionMatrix(); } }; T.scene.tick(0.016);
};

// ---- the soundtrack: the game's own instruments, played again from the log into a file
/** One pass over a graph of its own: the band and the effects never share a compressor, so neither pushes the other about. */
const pass = async (length, set, each) => {
  const rate = 48000, off = new OfflineAudioContext(2, rate * length, rate); let t = 0; const ctx = new Proxy(off, { get: (o, k) => (k === 'currentTime' ? t : k === 'state' ? 'running' : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  const a = new AudioManager({ master: 0.9, sfx: 1, music: 1, mute: false, ...set }), C = window.AudioContext, every = window.setInterval; let tick; window.AudioContext = function () { return ctx; }; window.setInterval = (f) => { tick = f; return 0; }; a.mood({ heat: 1, night: 3, progress: 0 }); a.unlock(); for (let i = 0; i < 100 && !tick; i++) await T.sleep(20); window.AudioContext = C; window.setInterval = every;
  for (let n = 0; n * 0.005 < length; n++) { t = n * 0.005; each(a, t, off, n % 20 === 0 ? tick : null); } return off.startRendering();
};
/** The band plays one whole carol from the first frame to the last, never changing pace or loudness; the effects lie under it,
 *  each with a little room round it so nothing stops dead at a cut. gains: how loud a kind of sound is; every: how often it may come. */
T.mix = async ({ length, sounds, gains = {}, every = {}, music = 1, sfx = 1, tune = 38.4, fade = 0.9 }) => {
  const rate = 48000, last = {}, q = sounds.slice().sort((x, y) => x[0] - y[0]).filter(([t, n]) => { if (n === '#belt' || t - (last[n] ?? -9) < (every[n] ?? 0.16)) return false; last[n] = t; return true; }); let n = 0, room;
  const band = await pass(length, { sfx: 0 }, (a, t, c, tick) => { if (tick && t < tune) tick(); });
  const fx = await pass(length, { music: 0 }, (a, t, c) => {
    if (!room) { const m = rate * 1.1 | 0, ir = c.createBuffer(2, m, rate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < m; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / m) ** 2.6; } room = c.createConvolver(); room.buffer = ir; const wet = c.createGain(), soft = c.createBiquadFilter(); wet.gain.value = 0.3; soft.type = 'lowpass'; soft.frequency.value = 5200; room.connect(wet).connect(a.master); a.dry = soft; soft.connect(a.fx); soft.connect(room); a.bus = a.fx; }
    while (n < q.length && q[n][0] <= t) { const [, name, arg] = q[n++], g = c.createGain(); g.gain.value = gains[name] ?? 0.6; g.connect(a.dry); a.fx = g; a.play(name, arg); a.fx = a.bus; }
  });
  const rms = (b) => { let s = 0; for (const k of [0, 1]) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) s += d[i] * d[i]; } return Math.sqrt(s / b.length / 2); }, gm = (0.1 / rms(band)) * music, gf = (0.05 / rms(fx)) * sfx, L = band.getChannelData(0), R = band.getChannelData(1), f0 = fx.getChannelData(0), f1 = fx.getChannelData(1); let top = 0;
  for (let i = 0; i < L.length; i++) { const e = Math.min(1, i / (rate * 0.03), (L.length - i) / (rate * fade)); L[i] = (L[i] * gm + f0[i] * gf) * e; R[i] = (R[i] * gm + f1[i] * gf) * e; top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); }
  const k = 0.89 / top, o = new DataView(new ArrayBuffer(44 + L.length * 4)), s = (p, x) => [...x].forEach((c, i) => o.setUint8(p + i, c.charCodeAt(0)));
  s(0, 'RIFF'); o.setUint32(4, 36 + L.length * 4, true); s(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true); o.setUint32(24, rate, true); o.setUint32(28, rate * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); s(36, 'data'); o.setUint32(40, L.length * 4, true); for (let i = 0; i < L.length; i++) { o.setInt16(44 + i * 4, L[i] * k * 32767, true); o.setInt16(46 + i * 4, R[i] * k * 32767, true); }
  const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode(...u.subarray(i, i + 32768)); return { wav: btoa(str), peak: top };
};
