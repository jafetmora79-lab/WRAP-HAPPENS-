import './ui/style.css';
import * as THREE from 'three';
import { Stage } from './view/stage.js';
import { Workshop } from './view/workshop.js';
import { Hero } from './view/hero.js';
import { Snap } from './view/snap.js';
import { loadModel, onModel, hasModel, traffic } from './view/assets.js';
import { makeModel } from './view/giftview.js';
import { upgradeModel } from './view/props.js';
import { MODELS } from './config/models.js';
import { GIFTS } from './config/gifts.js';
import { NIGHTS, ENDLESS } from './config/nights.js';
import { UPGRADE, upgradeCost } from './config/upgrades.js';
import { Shift } from './sim/shift.js';
import { Bot } from './sim/bot.js';
import { Floor } from './floor.js';
import { Input } from './input.js';
import { Tutorial } from './tutorial.js';
import { UI } from './ui/ui.js';
import { AudioManager } from './core/audio.js';
import * as Save from './core/save.js';

const EVENTS = { golden: ['A golden order!', 'Double pay, twice the pressure'], double: ['Santa is watching', 'Double coins'], flicker: ['Who touched the fuse box?', ''], rush: ['Belt rush', 'Somebody leaned on the lever'], batch: ['Bulk order', ''] };

const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(t); ok(); }); }); };
const idle = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 600 }) : setTimeout(ok, 60)));
/** The night a present first turns up: the early ones are fetched first. */
const order = (id) => { const g = Object.values(GIFTS).find((q) => q.model === id), n = NIGHTS.findIndex((q) => g && q.unlocks.includes(g.id)); return n < 0 ? 9 : n; };

const OPENING = 5e6;                                           // about how many bytes of models the title needs
class Game {
  constructor() {
    this.settings = Save.loadSettings(); this.save = Save.load(); this.mode = 'menu';
    this.stage = new Stage(document.getElementById('game')); this.workshop = new Workshop(this.stage.scene); this.snap = new Snap(this.stage); this.audio = new AudioManager(this.settings);
    this.floor = new Floor(this.stage, this.workshop, this.audio, this.snap); this.floor.known = (id) => (this.save?.gifts[id]?.wrapped || 0) + (this.shift?.stats.wrapped[id] || 0);
    this.input = new Input(this.stage.renderer.domElement, this.stage, this.floor);
    this.ui = this.floor.ui = new UI(document.getElementById('ui'), {
      settings: this.settings, setting: () => this.applySettings(), sound: (n) => this.audio.play(n), menu: () => (this.shift ? this.wipe(() => this.menu()) : this.menu()), newGame: () => this.sideways() ?? this.wipe(() => this.newGame()), cont: () => this.sideways() ?? this.wipe(() => this.cont()), endless: () => this.wipe(() => this.play({ endless: true })), list: (from) => this.list(from), display: (id, c) => this.display(id, c), cheer: () => { const q = this.show; if (q) { q.boost = Math.min(15, (q.boost || 0) + 9); q.vy = Math.min(0.8, Math.max(0, q.vy || 0) + 0.6); } },
      finish: () => this.shift?.finish(), pause: () => this.pause(), resume: () => this.resume(), skip: () => this.endLesson(true), afterSummary: () => this.afterSummary(), buy: (id) => this.buy(id), nextNight: () => this.wipe(() => this.nextNight()), preview: (id, c) => this.preview(id, c), shopEndless: () => this.shop(),
    });
    this.workshop.crew.onSay = (text, at) => this.ui.say(text, () => this.floor.screen(at()));
    this.applySettings();
    for (const k of ['pointerdown', 'pointerup', 'click']) addEventListener(k, () => this.audio.unlock()); this.phone(); addEventListener('keydown', (e) => { this.audio.unlock(); if (e.key === 'Escape' && !e.repeat && !document.querySelector('dialog[open]')) { if (this.mode === 'play') this.pause(); else if (this.mode === 'paused' && this.ui.shown === 'pause') this.resume(); } });
    addEventListener('blur', () => this.mode === 'play' && !this.keepRunning && this.pause()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); this.audio.hold(document.hidden); });
    onModel((id) => { this.snap.forget(`gift:${id}`); this.snap.forget(`dark:${id}`); clearTimeout(this.refresh); });
    this.stage.hero = new Hero(this.stage); this.boot();
    this.stage.go('menu', true); this.menu(); this.last = performance.now(); requestAnimationFrame((t) => this.loop(t));
  }
  /** Phones: the bench is wide, so it is played sideways. Upright, the shift waits behind a card that says so. */
  phone() {
    const up = matchMedia('(orientation: portrait) and (pointer: coarse), (orientation: portrait) and (max-width: 600px)'), look = () => { if (up.matches && this.mode === 'play') this.pause(); }; up.addEventListener('change', look); this.upright = up;
    document.getElementById('turn').onclick = () => this.sideways(); for (const k of ['gesturestart', 'dblclick']) addEventListener(k, (e) => e.preventDefault());
  }
  /** Where the browser allows it, takes the whole screen and turns it; everywhere else the player turns the phone. */
  sideways() {
    if (!matchMedia('(pointer: coarse)').matches) return; const d = document.documentElement, turn = () => screen.orientation?.lock?.('landscape')?.catch?.(() => {});
    if (document.fullscreenElement || !d.requestFullscreen) turn(); else d.requestFullscreen({ navigationUI: 'hide' }).then(turn, () => {});
  }
  /** A phone that cannot keep up gets a simpler picture. */
  pace(real) {
    if (this.mode !== 'play' || real > 0.5 || !matchMedia('(pointer: coarse)').matches) return; this.slow = (this.slow || 0) + (real > 0.036 ? real : -real * 1.5); if (this.slow < 0) this.slow = 0; if (this.slow < 5) return; this.slow = 0;
    const q = { high: 'medium', medium: 'low' }[this.settings.quality]; if (q) { this.settings.quality = q; this.applySettings(); }
  }
  /** First the title: its star, its cast and the shaders they need, then the picture fades up. The other presents follow behind it, one by one. */
  async boot() {
    const sheet = document.getElementById('load'), bar = sheet.querySelector('.bar i'), line = sheet.querySelector('p'), lines = ['Waking the elves', 'Ironing the wrapping paper', 'Looking for the end of the tape', 'Negotiating with the cat']; let shown = 0.06;
    const show = (k) => { shown = Math.max(shown, k); bar.style.transform = `translateX(${(shown - 1) * 100}%)`; line.textContent = lines[Math.min(3, Math.floor(shown * 4))]; }, tick = setInterval(() => show(0.9 * Math.min(1, traffic.bytes / OPENING)), 200);
    const late = (ms) => new Promise((ok) => setTimeout(ok, ms)), cat = loadModel('cat'), rest = Object.keys(MODELS).filter((id) => id !== 'cat').sort((a, b) => (order(a) - order(b)));
    await Promise.race([Promise.all([cat.then((real) => { this.stage.hero.standIn = !real; }), this.workshop.ready]), late(12000)]);
    clearInterval(tick); show(0.94); await late(60); this.step(0.016); await Promise.race([this.stage.warm(), late(4000)]); this.stage.open = true; show(1); await frames(2); document.body.classList.add('lit'); await frames(2);
    this.ui.slide(sheet, '0%', '112%', 700, 'cubic-bezier(.6,0,.35,1)').then(() => sheet.remove());
    const got = []; let k = 0; const lane = async () => { while (k < rest.length) { const id = rest[k++]; if (await loadModel(id)) got.push(this.warmGift(id)); } };
    await Promise.all([lane(), lane(), lane()]); await Promise.all(got); this.stocked = true;
  }
  /** Sends a present to the graphics card while nobody is waiting for it, so its first ride down the belt costs nothing. */
  async warmGift(id) { await idle(); const g = Object.values(GIFTS).find((q) => q.model === id); if (g) await this.stage.warm(makeModel(g).root); }
  /** Changes scenes behind a sheet of wrapping paper: it rolls across, everything is set up and drawn behind it, and it is pulled away. */
  async wipe(fn) {
    if (this.wiping) return; if (this.stage.lazy) return fn(); this.wiping = true; this.audio.play('slide'); this.audio.play('rustle'); await this.ui.cover();
    try {
      fn(); this.stage.settle(); const t0 = performance.now(); const need = this.mode === 'intro' ? Object.keys(MODELS).filter((id) => order(id) < this.shift.night) : []; while (!this.stocked && !need.every(hasModel) && performance.now() - t0 < 9000) await frames(4);
      await Promise.race([this.stage.warm(), new Promise((ok) => setTimeout(ok, 2500))]);
      // wait for the room to run smoothly before anybody sees it
      const t1 = performance.now(); let good = 0, last = t1; for (let i = 0; i < 40 && good < 4; i++) { await frames(1); const now = performance.now(); good = now - last < 45 ? good + 1 : 0; last = now; if (now - t1 > 1200) break; }
    } finally { this.stage.approach(); this.audio.play('rustle'); this.wiping = false; await this.ui.uncover(); }
  }
  applySettings() { this.audio.apply(); this.stage.motion = this.settings.motion; if (this.stage.quality !== this.settings.quality || !this.qset) { this.qset = true; this.stage.setQuality(this.settings.quality); } Save.saveSettings(this.settings); }
  giftIcon(id, dark) { return this.snap.url(`${dark ? 'dark' : 'gift'}:${id}`, () => { const m = makeModel(GIFTS[id]); m.anim?.({ alert: 0, open: id === 'jack' ? 1 : id === 'umbrella' ? 0.5 : 0, moving: 0, on: 1, spikes: 0, inflate: 0, fall: 0 }, 1, 0.016, { secured: false, speed: 1 }); return m.root; }, 256, { yaw: 0.42, tilt: 0.22, silhouette: dark }); }
  upIcon(id) { return this.snap.url(`up:${id}`, () => upgradeModel(id), 320, { yaw: { brake: 0.5, wrapper: 0.4, golden: 0.3 }[id] ?? 0.5, tilt: ['station', 'double', 'rail', 'wrapper'].includes(id) ? 0.5 : 0.3 }); }
  /** The catalogue's shop window: the machine itself, running, on a turntable. */
  display(id, canvas) {
    this.show = null; if (!id) return; const kept = (this.kept ??= new Map()).get(id); if (kept) { this.show = { ...kept, canvas, t: 0, boost: 0, y: 0, vy: 0, drag: undefined }; this.turn(canvas); return; } const root = upgradeModel(id), mid = new THREE.Group(), v = new THREE.Vector3(), all = []; mid.add(root); root.userData.tick(0.016, 0); mid.updateMatrixWorld(true);
    root.traverse((m) => { const p = m.isMesh && m.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i += p.count > 900 ? 3 : 1) all.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); });
    // it turns about the middle of whatever it stands on, and that middle is the middle of the table
    const lo = Math.min(...all.map((p) => p.y)), h = Math.max(...all.map((p) => p.y)) - lo, foot = new THREE.Box3().setFromPoints(all.filter((p) => p.y < lo + h * 0.14)), c = foot.getCenter(new THREE.Vector3()); root.position.sub(c.setY(lo));
    const r = Math.max(...all.map((p) => Math.hypot(p.x - c.x, p.z - c.z))), radius = Math.max(h * 0.62, r * 1.06);
    this.show = { up: root.userData, m: {}, root: mid, canvas, fit: { center: new THREE.Vector3(0, radius * 0.72, 0), radius }, yaw: 0.35, spin: 0.55, t: 0, tilt: 0.3 }; this.kept.set(id, this.show); this.turn(canvas);
  }

  /** Behind every menu a simulated elf keeps working. */
  demo(up) {
    this.shift = null; this.demoShift = new Shift({ night: 5, upgrades: up ?? { station: 1, rail: 1, holding: 1, taper: 1, bow: 1, snacks: 1, nimble: 3 }, seed: (Math.random() * 1e6) | 0 }); this.demoShift.eventCd = 1e9; this.bot = new Bot(this.demoShift, 'average'); this.floor.start(this.demoShift, { quiet: true }); this.floor.showTools({ night: 5 }); this.staff(up ? this.save?.night : 3, up);
  }
  /** Who is at work and how festive the room is. */
  staff(night = 1, up = {}) { this.workshop.scenery.dress(this.save?.completed ? 5 : night); this.workshop.crew.staff(night, up); }
  menu() { this.mode = 'menu'; this.show = null; this.ui.hush(); this.workshop.crew.scene('menu'); this.input.enabled = false; this.input.cancel?.(); this.ui.stopHud(); this.audio.setBelt(false); if (!this.demoShift) { this.demo(); this.workshop.unload(); } this.stage.go('menu'); this.ui.menu(this.save); }
  newGame() { this.save = Save.fresh(); Save.persist(this.save); this.play(); }
  cont() { const s = this.save; if (s.completed) this.shop(); else if (s.stats.shifts > 0) this.shop(); else this.play(); }
  play({ endless = false } = {}) {
    this.show = null;
    const s = this.save, night = endless ? 5 : s.night, cfg = endless ? ENDLESS : NIGHTS[night - 1];
    this.demoShift = null; this.floor.days = 0; this.workshop.incident(0); this.workshop.unload();
    this.shift = new Shift({ night, upgrades: { ...s.up }, endless, retries: endless ? 0 : s.retries, tutorial: !endless && night === 1 && !s.tutorial });
    this.floor.start(this.shift); this.staff(night, s.up); this.workshop.crew.scene('work'); this.mode = 'intro'; this.input.enabled = false; this.stage.go('work'); this.ui.stopHud();
    this.shift.on('ended', (r) => this.ended(r)); this.shift.on('event', (e) => { const [t, sub] = EVENTS[e.id]; this.ui.banner(t, e.gift ? `Everyone wants the same thing: ${GIFTS[e.gift].name}` : sub); }); this.shift.on('quota', () => this.ui.banner('Quota met!', 'Keep wrapping for bonus coins, or finish the shift', 4200)); this.shift.on('hurry', ({ short }) => { this.audio.play('hurry'); this.ui.banner('Thirty seconds!', short > 0 ? `${short} more to go` : ''); }); this.shift.on('fed', () => this.input.taken()); this.shift.on('slipped', () => { if (this.input.press) this.input.letGo(this.input.press); });
    const fresh = cfg.unlocks.filter((id) => !s.gifts[id]?.seen); this.ui.intro(night, cfg, fresh, (id) => this.giftIcon(id), this.shift.quota, () => this.begin());
  }
  begin() { this.ui.clear(); this.ui.startHud(this.shift); this.mode = 'play'; this.input.enabled = true; this.input.tool = null; if (this.shift.tutorial) this.lesson = new Tutorial(this.shift, this.floor, this.input); }
  endLesson(skipped) { if (!this.lesson) return; this.lesson = null; this.ui.coach(null); this.shift.endTutorial(); this.save.tutorial = true; Save.persist(this.save); this.ui.banner(skipped ? 'On your own, then' : 'Employee of the minute', `The clock is running. ${this.shift.quota - this.shift.stats.delivered} more by the bell`, 3600); }
  pause() { if (this.mode !== 'play') return; this.mode = 'paused'; this.input.cancel(); this.input.enabled = false; this.audio.setBelt(false); this.ui.pause(); }
  resume() { this.ui.clear(); this.mode = 'play'; this.input.enabled = true; this.last = performance.now(); }
  ended(r) {
    if (this.mode !== 'play') return; this.mode = 'ending'; this.input.cancel(); this.input.enabled = false; this.lesson = null; this.ui.coach(null); this.audio.setBelt(false); this.audio.play(r.success ? 'shiftEnd' : 'fail'); this.wasDone = this.save.completed; const fresh = Save.bank(this.save, r); this.result = r; this.ui.hush(); this.workshop.crew.scene('report', { grade: gradeOf(r) }); if (r.success) this.floor.shift.emit('quota', {});
    setTimeout(() => { if (this.mode !== 'ending') return; this.mode = 'summary'; this.ui.stopHud(); this.stage.go('report'); this.ui.summary(r, fresh, (id) => this.giftIcon(id), this.save, r.night === 5 && r.success && !this.wasDone && !r.endless ? "See Santa's verdict" : 'Open the catalogue'); }, 1500);
  }
  afterSummary() { if (this.save.completed && !this.wasDone && !this.result.endless) { this.wasDone = true; this.finale(); } else this.shop(); }
  /** Christmas morning: everyone on the deck for a few seconds, then Santa's evaluation. Any click or key skips it. */
  finale() {
    this.mode = 'finale'; this.ui.stopHud(); this.demo({}); this.floor.machines.sync({}); this.staff(5, this.save.up); this.workshop.crew.scene('finale'); this.stage.go('finale', true); this.audio.play('quota'); this.party = 8; this.wait = 8;
    this.ui.finale(() => { this.wait = 0; });
  }
  verdict() { this.mode = 'final'; this.ui.final(this.save); }
  shop() { this.mode = 'shop'; if (this.workshop.crew.mode !== 'work') this.workshop.crew.scene('work'); this.stage.go('shop'); this.input.enabled = false; this.ui.stopHud(); if (this.shift || !this.demoShift) { this.demo({ ...this.save.up }); } this.floor.machines.sync(this.save.up); this.ui.shop(this.save, (id) => this.upIcon(id), this.nextLabel()); }
  nextLabel() { const s = this.save; return s.completed ? 'Start endless shift' : s.retries ? `Retry night ${s.night}` : `Start night ${s.night}`; }
  nextNight() { this.play({ endless: this.save.completed }); }
  buy(id) {
    const s = this.save, l = s.up[id] || 0, u = UPGRADE[id], c = upgradeCost(id, l); if (l >= u.max || c > s.coins || (u.night || 1) > (s.completed ? 5 : s.night)) { this.audio.play('deny'); return false; }
    s.coins -= c; s.up[id] = l + 1; Save.persist(s); this.audio.play('buy'); this.floor.machines.sync(s.up, true); this.staff(s.night, s.up); return true;
  }
  list(from) { const back = () => (from === 'shop' ? this.shop() : this.menu()); this.ui.list(this.save, (id, dark) => this.giftIcon(id, dark), back); }
  preview(id, canvas) {
    this.show = null; if (!id) return; const m = makeModel(GIFTS[id]), root = new THREE.Group(); root.add(m.root); const fit = { center: new THREE.Vector3(0, m.size.y / 2, 0), radius: Math.max(m.size.x, m.size.z, m.size.y) * 0.72 }; this.show = { m, root, canvas, fit, yaw: 0.4, spin: 0.5, t: 0 }; this.turn(canvas);
  }
  turn(canvas) {
    canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); this.show.drag = e.clientX; }; canvas.onpointermove = (e) => { const s = this.show; if (s?.drag !== undefined) { s.yaw -= (e.clientX - s.drag) * 0.012; s.drag = e.clientX; } }; canvas.onpointerup = () => { if (this.show) this.show.drag = undefined; };
  }
  loop(now) {
    requestAnimationFrame((t) => this.loop(t)); const real = (now - this.last) / 1000; this.last = now; this.pace(real); this.step(Math.min(0.05, Math.max(0, real))); }
  step(dt) {
    const live = this.shift || this.demoShift, play = this.mode === 'play';
    if (play) live.update(dt); else if (this.demoShift) { this.demoShift.update(dt); this.bot.update(dt); if (this.demoShift.over) this.demo(this.mode === 'menu' ? undefined : { ...this.save.up }); }
    const ptr = this.input.update(dt); if (this.mode !== 'paused') this.floor.update(dt, { hover: ptr.hover });
    const s = this.shift || this.demoShift, first = s.beltLine; this.workshop.update(dt, { belt: this.mode !== 'paused' ? s.beltV : 0, curtain: first.some((g) => g.x > -7.3 && g.x < -6.3), ready: s.stations.some((q) => s.stage(q) === 'done'), still: this.mode === 'paused', progress: this.shift ? 1 - s.timeLeft / s.totalTime : undefined });
    this.audio.mood(play && !s.tutorial ? { night: s.endless ? 6 : s.night, heat: s.timeLeft < 10 ? 3 : s.timeLeft < 30 ? 2 : 1, progress: 1 - s.timeLeft / s.totalTime } : play || this.mode === 'paused' ? { night: 1, heat: 0.5, progress: 0 } : { heat: 0 });
    if (play) {
      this.audio.setBelt(!!s.beltMoving); this.ui.tick(s, this.save.coins, this.input.hint); if (s.timeLeft < 10 && !s.tutorial) { const n = Math.ceil(s.timeLeft); if (n !== this.tock) { this.tock = n; this.audio.play('tock'); } }
      if (this.lesson?.done) this.endLesson(); else if (this.lesson) { const st = this.lesson.step(); if (st) { st.dt = dt; this.ui.coach(st, st.path?.map((v) => this.floor.screen(v))); } }
    }
    if (this.mode === 'finale' && (this.wait -= dt) <= 0) this.verdict(); this.ui.follow();
    if (this.party > 0) { this.party -= dt; if (Math.random() < dt * 7) this.floor.fx.burst(this.stage.view === 'finale' ? 0.6 + Math.random() * 4.4 : -2.5 + Math.random() * 5, 1.6, this.stage.view === 'finale' ? -1.4 - Math.random() * 1.6 : Math.random(), ['#c23a30', '#3f7a4c', '#f1e3c6', '#e0ac3e'], 24, { up: 4, gravity: 3.4, life: 2, size: 0.09 }); }
    this.stage.update(dt, this.input.m);
    if (this.show) { const q = this.show; q.t += dt; if (q.drag === undefined) q.yaw += dt * q.spin; if (q.up) { q.yaw += dt * (q.boost ||= 0); q.boost *= Math.exp(-dt * 3.2); q.vy = (q.vy || 0) - dt * (6 + (q.y || 0) * 20); q.y = (q.y || 0) + q.vy * dt; if (q.y <= 0) { q.y = 0; q.vy = 0; } q.root.position.y = q.y; q.root.scale.setScalar(1 + q.y * 0.5); q.up.tick(dt, q.t); this.snap.draw(q.root, q.canvas, { yaw: q.yaw, tilt: q.tilt, fit: q.fit }); this.stage.render(); return; } q.m.mixer?.update(dt); q.m.rig?.update(dt, { anim: 'idle', t: q.t, v: 0, gait: 0, alert: 0, spikes: 0, open: 0, y: 0 }, !!q.m.mixer); q.m.anim?.({ alert: 0, open: ['jack', 'umbrella'].includes(this.ui.cur) ? 0.5 + 0.5 * Math.sin(q.t * 1.5) : 0, moving: 1, on: 1, spikes: 0, inflate: 0, fall: 0 }, q.t, dt, { secured: false, speed: 0.5 }); this.snap.draw(q.root, q.canvas, { yaw: q.yaw, tilt: 0.2, fit: q.fit }); }
    this.stage.render();
  }
}
/** What Santa makes of a shift. */
const gradeOf = (r) => (!r.success ? 'poor' : r.endless ? (r.delivered >= 25 ? 'great' : 'fine') : r.delivered >= r.quota * 1.25 || (r.perfect >= r.delivered * 0.6 && r.escapes <= 2) ? 'great' : 'fine');
const game = new Game();
if (import.meta.env.DEV) import('./dev.js').then((m) => m.install(game));
