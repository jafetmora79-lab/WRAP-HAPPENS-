// Who does what. Santa, the supervisor and the elves are Actors running small scripts; the shift's own events make them look up,
// comment and cheer. Nothing here can touch the game: they handle props of their own on the second line. The one exception is the
// hired assistant, whose decisions are made in sim/shift.js and only acted out here.
//   lanes  each elf keeps to a stretch of the deck of its own; Santa walks in front of the counter; the corner by the sack is
//          shared, so it has a key: whoever wants through waits until it is free
import * as THREE from 'three';
import { geo, put, group, bake } from './kit.js';
import { loadModel, model } from './assets.js';
import { PEOPLE, SANTA_HEIGHT } from '../config/models.js';
import { Actor } from './actor.js';
import { DECK, FLOOR, LINE, SACK, COUNTER, DOOR, STAIRS, BACK, TREE, parcelMesh, toyMesh } from './scenery.js';
import { STATIONS, LEVER } from '../config/layout.js';
import { clamp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, CLOCK = V(0.18, 1.95, BACK);
const LANE = -2.85, AISLE = LINE.z + 0.9, OUT = [DOOR.x, BACK - 0.9, FLOOR], UPSTAIRS = [[DOOR.x, BACK + 0.75, FLOOR], [STAIRS.x, STAIRS.z0 - 0.25, FLOOR], [STAIRS.x, STAIRS.z0 + 1.3, DECK], [4.75, -4.2, DECK]];
/** Where everybody stands when they are not going anywhere, and how much room their body needs. */
const HOME = { runner: [-5.4, -6.0, PI], wrapper: [COUNTER.x, COUNTER.z - 0.74, 0], loader: [3.05, AISLE, PI], press: [LINE.press + 0.62, AISLE, PI], supervisor: [-4.35, -2.6, 0] }, GIRTH = { santa: 0.62, supervisor: 0.42 }, SIDE = [5.12, -2.62], DROP = [SACK.x - 0.42, SACK.z - 0.4];
const board = () => { const g = group(null); put(g, geo.box(0.36, 0.5, 0.025, 0.01), 'woodDark'); put(g, geo.box(0.31, 0.42, 0.012, 0), 'cream', [0, -0.01, 0.018]); put(g, geo.box(0.16, 0.06, 0.055, 0.01), 'brass', [0, 0.23, 0.008]); put(g, geo.box(0.2, 0.26, 0.006, 0.002), 'leather', [0, -0.02, -0.014]); put(g, geo.cyl(0.05, 0.05, 0.01, 5), 'gold', [0, 0.02, -0.019], [PI / 2, 0, 0]); for (let i = 0; i < 5; i++) put(g, geo.box(0.2, 0.012, 0.004, 0), i % 2 ? 'red' : 'iron', [i % 2 ? -0.02 : 0, 0.13 - i * 0.07, 0.026]); const b = bake(g, { receive: false }); b.scale.setScalar(1.05); b.userData.clipboard = true; return b; };
const pencil = () => { const g = group(null); put(g, geo.cyl(0.011, 0.011, 0.17, 6), 'gold', [0, 0.02, 0]); put(g, geo.cyl(0.0115, 0.0115, 0.03, 6), 'red', [0, 0.115, 0]); put(g, geo.cone(0.011, 0.03, 6), 'cream', [0, -0.08, 0], [PI, 0, 0]); const b = bake(g, { receive: false }); b.scale.setScalar(1.6); b.userData.pencil = true; return b; };
const mug = () => { const g = group(null); put(g, geo.cyl(0.13, 0.11, 0.24, 12), 'cream'); put(g, geo.cyl(0.134, 0.128, 0.05, 12), 'red', [0, 0.05, 0]); put(g, geo.cyl(0.115, 0.115, 0.02, 12), 'woodDark', [0, 0.115, 0]); put(g, geo.torus(0.075, 0.022, 5, 10), 'cream', [-0.15, 0, 0]); return bake(g, { receive: false }); };
const watch = () => { const g = group(null); put(g, geo.cyl(0.115, 0.115, 0.045, 16), 'gold', [0, 0, 0], [PI / 2, 0, 0]); put(g, geo.cyl(0.092, 0.092, 0.05, 16), 'white', [0, 0, 0.004], [PI / 2, 0, 0]); put(g, geo.box(0.012, 0.07, 0.01, 0), 'black', [0, 0.025, 0.034]); put(g, geo.box(0.05, 0.012, 0.01, 0), 'black', [0.02, 0, 0.034]); put(g, geo.torus(0.03, 0.01, 4, 8), 'gold', [0, 0.14, 0]); for (let i = 0; i < 6; i++) put(g, geo.ball(0.016, 0), 'gold', [0.03 * i, 0.17 - i * 0.055, -0.02 * i]); return bake(g, { receive: false }); };

/** What the supervisor may say, and only then. */
export const LINES = { damaged: 'That was new paper.', cat: 'Again?', tape: "That's company property.", three: "I'll get another clipboard.", five: 'Acceptable.', ten: "Don't get comfortable.", quota: 'Finally.', great: 'Perhaps we can keep you.' };
const COOLDOWN = 30;

export class Crew {
  constructor(root, scenery) { Object.assign(this, { root, set: scenery }); this.all = []; this.t = 0; this.mode = 'menu'; this.night = 1; this.key = null; this.pokes = []; this.sayT = 0; this.said = null; this.last = null; this.once = {}; this.saying = 0; this.onSay = () => {}; this.santaCd = 14; }
  async load() {
    await Promise.all(Object.keys(PEOPLE).map(loadModel)); const make = (id, o) => { if (!model(id)) return null; const p = PEOPLE[id], a = new Actor(this.root, id, { height: SANTA_HEIGHT * p.height * (o.scale || 1), girth: p.girth, floor: DECK, ...o }); a.name = o.name || id; this.all.push(a); return a; };
    this.santa = make('santa', { seed: 3 }); this.boss = make('supervisor', { seed: 11 });
    this.runner = make('elf', { name: 'runner', seed: 21 }); this.wrapper = make('elf_female', { name: 'wrapper', seed: 5, scale: 1.02 });
    this.loader = make('elf_female', { name: 'loader', seed: 31, scale: 0.97, red: '#e0a83a', green: '#2f7f86', pace: 1.08 }); this.press = make('elf', { name: 'press', seed: 44, scale: 1.05, red: '#3d6ea3', green: '#d8a53c', pace: 0.92 });
    this.helper = make('elf', { name: 'helper', seed: 57, scale: 0.98, red: '#2f7a4c', green: '#b8332b' });
    this.santa?.at(OUT[0], OUT[1], 0, FLOOR); this.setTheBoard();
    for (const a of this.all) { if (HOME[a.name]) a.at(...HOME[a.name]); a.r = GIRTH[a.name] || 0.34; a.others = this.all; } this.helper?.at(4.45, -1.12, -PI / 2);
    if (this.helper) this.pole();
    this.ready = true; this.scene(this.mode, this.data); this.staff(this.night, this.up || {});
    for (const a of this.all) { a.update(0.016); }
  }
  setTheBoard() { this.boss?.hold('L', board(), [0.06, 0.12, 0.04], [-0.75, 0.25, 0]); this.boss?.hold('R', pencil(), [0, 0.02, 0.05], [0.5, 0, 0.35]); }
  pole() { const p = this.stick = group(this.root); this.rod = put(p, geo.cyl(0.02, 0.025, 1, 7), 'woodLight'); this.pad = put(p, geo.box(0.16, 0.05, 0.16, 0.02), 'red'); p.visible = false; }
  /** Who is on duty tonight. The hired hand only exists once paid for. */
  staff(night, up) { this.night = night; this.up = up; if (!this.ready) return; const show = (a, on) => { if (a) { a.root.visible = on; a.off = !on; } }; show(this.press, night >= 3); show(this.helper, (up.elf || 0) > 0); if (this.stick && !(up.elf > 0)) this.stick.visible = false; this.hurry = night >= 5 ? 1.18 : 1; }
  get level() { return this.up?.elf || 0; }

  // ------------------------------------------------------------ scenes
  scene(mode, data) {
    if (mode === 'menu' && this.mode === 'menu' && this.santa?.script) return;
    const was = this.mode; this.mode = mode; this.data = data; if (!this.ready) return; const s = this.santa; this.stop?.(); this.stop = null;
    for (const a of [this.runner, this.wrapper, this.loader, this.press, this.boss]) if (a && (!a.script || was === 'finale')) { if (was === 'finale') this.home(a); a.script = this.job(a); }
    if (this.helper && was === 'finale') this.helper.at(4.45, -1.12, -PI / 2, DECK).strike('rest').script = null;
    if (!s) return; if (was === 'finale') this.key = null;
    if (mode === 'menu') { this.bare(s); this.free(s); s.at(...MENU_SPOT, 0, DECK).strike('rest'); s.script = this.santaMenu(s); this.set.doorWant = 0; }
    if (mode === 'work') { if (was === 'menu' || was === 'report' || was === 'finale') { s.script = this.santaLeaves(s); this.santaCd = 16; } }
    if (mode === 'report') { s.script = this.santaReport(s, data); }
    if (mode === 'finale') this.finale();
  }
  /** Clears away whatever somebody was working on when their script is cut short. */
  tidy(a) { a.drop(); a.work?.removeFromParent(); a.work = null; }
  home(a) { this.tidy(a); a.strike('rest'); a.looking = null; a.stack = null; a.root.position.y = DECK; a.at(...HOME[a.name], DECK); if (a === this.boss) this.setTheBoard(); }
  bare(a) { a.hold('L', null); a.hold('R', null); a.looking = null; }
  free(a) { if (this.key === a) this.key = null; }
  *enter(a) { while (this.key && this.key !== a) { a.strike('rest'); yield; } this.key = a; }
  job(a) { return { runner: () => this.runnerJob(a), wrapper: () => this.wrapperJob(a), loader: () => this.loaderJob(a), press: () => this.pressJob(a), supervisor: () => this.bossJob(a) }[a.name](); }

  // ------------------------------------------------------------ the elves
  /** Shelf to hopper, with a stop at the rocking horse now and then. */
  *runnerJob(a) {
    for (let n = 0; ; n++) {
      if (n % 5 === 3) { yield* a.go([[-6.3, -5.4], [-6.35, -4.55]], { yaw: -0.35 }); a.looking = () => V(-6.9, DECK + 0.7, -3.1); a.reach.L = null; a.strike('lever'); yield* a.wait(0.5); this.set.rock = 1; yield* a.wait(0.9); a.strike('nod'); yield* a.wait(1.6); a.looking = null; a.strike('rest'); }
      const x = -6.95 + (n % 3) * 0.42, shelf = DECK + 1.1, zs = BACK + 1.48; yield* a.go([[-5.75, -6.0], [x, zs]], { yaw: PI });
      a.looking = () => V(x, shelf + 0.1, BACK + 0.8); yield* a.wait(0.5 + (n % 2) * 0.5); const toy = (a.work = toyMesh(n)), sz = toy.userData.size; this.root.add(toy); toy.position.set(x, shelf - 0.18, zs - 0.5); yield* a.take(toy, sz); a.looking = null;
      if (n % 3 === 1) { a.looking = () => toy.getWorldPosition(V()); yield* a.wait(1.3); a.looking = null; }                       // has a good look at it first
      yield* a.go([[-5.75, -6.0], [HOP, AISLE + 0.05]], { yaw: PI, speed: 0.85 }); a.looking = () => V(HOP, LINE.y + 0.6, LINE.z); const o = yield* a.put(this.root, HOP, LINE.y + 0.62, LINE.z + 0.28); a.looking = null; a.work = null; if (o) this.set.swallow(o); this.set.queue = Math.min(2, this.set.queue + 1); yield* a.wait(0.4 + Math.random());
    }
  }
  /** Wraps at the counter, turns round and puts the result on the line. */
  *wrapperJob(a) {
    for (let n = 0; ; n++) {
      const toy = (a.work = toyMesh(n + 1)), sz = toy.userData.size, y = COUNTER.top, z = COUNTER.z - 0.16; toy.position.set(COUNTER.x, y, z); this.root.add(toy); yield* a.go([[COUNTER.x, COUNTER.z - 0.74]], { yaw: 0 });
      a.strike('wrap'); yield* a.wait((3.4 + Math.random() * 2) / this.hurry); toy.removeFromParent(); const box = (a.work = parcelMesh(n + 2, sz.x + 0.06, sz.y + 0.02, sz.z + 0.08)); box.position.set(COUNTER.x, y, z); this.root.add(box); yield* a.wait(1.6 / this.hurry); a.strike('rest');
      if (n % 3 === 2) { a.looking = this.nosy(a); yield* a.wait(1.1); a.looking = null; }
      yield* a.take(box, box.userData.size); while (!this.set.clearAt(COUNTER.x, 0.8)) yield; yield* a.turn(PI); while (!this.set.clearAt(COUNTER.x, 0.45)) yield; this.set.pause = 0.7; const o = yield* a.put(this.root, COUNTER.x, LINE.y, LINE.z + 0.16); a.work = null; if (o) this.set.items.push(o); yield* a.wait(0.2);
      if (n % 4 === 1) yield* a.act('face', 1.1); yield* a.turn(0);
    }
  }
  /** Takes presents off the line and walks them to Santa's sack. */
  *loaderJob(a) {
    for (let n = 0; ; n++) {
      yield* a.go([[3.05, AISLE]], { yaw: PI }); let m; a.looking = () => V(clamp((this.set.items[0]?.position.x ?? 2), 1.6, 3.4), LINE.y + 0.2, LINE.z); while (!(m = this.set.nearest(3.05, 0.05))) yield; a.looking = null;
      this.set.pause = 1.1; yield* a.take(m, m.userData.size); this.set.pick(m); yield* a.go([[3.3, -5.2]], { speed: 0.9 }); yield* this.enter(a);
      yield* a.go([[4.4, -4.1], SIDE], { yaw: Math.atan2(SACK.x - SIDE[0], SACK.z - SIDE[1]), speed: 0.9 }); a.looking = () => V(SACK.x, SACK.top, SACK.z); const o = yield* a.put(this.root, DROP[0], SACK.top + 0.12, DROP[1], 0.4); a.looking = null; if (o) this.set.swallow(o, true);
      if (n % 3 === 1) { this.set.sackHit = 0.7; yield* a.act('belt', 0.7); } else if (n % 3 === 2) { a.looking = () => V(TREE.x, TREE.y + 1.6, TREE.z); yield* a.wait(1.5); a.looking = null; }
      yield* a.go([[4.4, -4.1], [3.3, -5.2]]); this.free(a); yield* a.go([[3.05, AISLE]]);
    }
  }
  /** Minds the press: pulls the crank when a present is underneath, otherwise checks what goes by. */
  *pressJob(a) {
    const x = LINE.press + 0.62; for (;;) { yield* a.go([[x, AISLE]], { yaw: PI }); const m = this.set.items.find((i) => i.position.x < LINE.press && i.position.x > LINE.press - 0.5);
      if (m) { a.looking = () => m.position; a.reach.R = () => V(x, LINE.y + 0.66, LINE.z + 0.56); while (m.position.x < LINE.press - 0.05 && this.set.items.includes(m)) yield; for (let t = 0; t < 0.4;) { t += yield; this.set.pull = t / 0.4; } yield* a.wait(0.25); a.release(); for (let t = 0; t < 0.4;) { t += yield; this.set.pull = 1 - t / 0.4; } this.set.pull = 0; a.looking = null; }
      else yield* a.act(['read', 'hips', 'rest'][(a.t | 0) % 3], 0.9); }
  }
  nosy(a) { const g = this.shift?.gifts.find((q) => q.onBench && !q.secured); return g ? () => V(g.x, 0.5, g.z) : () => V(STATIONS[0].x, 0.4, STATIONS[0].z); }

  // ------------------------------------------------------------ the supervisor
  *bossJob(a) {
    const spot = HOME.supervisor.slice(0, 2), rail = [-3.0, -2.45]; let k = 0, last = ''; yield* a.go([spot], { yaw: 0.35 });
    for (;;) {
      let next; do next = ['read', 'write', 'write', 'clock', 'rail', 'desk', 'shake', 'board'][(Math.random() * 8) | 0]; while (next === last); last = next; k++;
      if (next === 'clock') { yield* a.turn(1.0); a.looking = CLOCK; a.strike('board'); yield* a.wait(1.8); a.looking = null; yield* a.act('write', 1.4); yield* a.turn(0.35); }
      else if (next === 'rail') { yield* a.go([rail], { yaw: 0.75, speed: 0.75 }); a.looking = this.nosy(a); yield* a.act('board', 2.4); a.looking = null; yield* a.act(Math.random() < 0.5 ? 'write' : 'shake', 2); yield* a.go([spot], { yaw: 0.35, speed: 0.75 }); }
      else if (next === 'desk') { yield* a.go([[-5.35, -2.95]], { yaw: PI, speed: 0.75 }); yield* a.act('read', 2); yield* a.go([spot], { yaw: 0.35, speed: 0.75 }); }
      else yield* a.act(next, 1.6 + Math.random() * 1.8); yield* a.wait(0.5 + Math.random() * 1.2);
    }
  }
  /** One short remark over his head, never twice running, never too often. Milestones may cut in; nothing else may. */
  say(id, force = false) {
    if (!this.boss || this.mode !== 'work' || this.saying > 0 || this.last === id || (!force && this.sayT > 0)) return false; this.last = id; this.sayT = COOLDOWN; this.saying = 3.2; this.onSay(LINES[id], () => this.boss.root.localToWorld(V(0, this.boss.height + 0.16, 0))); this.log?.push([id, this.t]);
    this.over(this.boss, { damaged: 'shake', cat: 'face', tape: 'point', three: 'write', five: 'nod', ten: 'crossed', quota: 'nod', great: 'thumb' }[id], 2.4); return true;
  }
  /** A short pose on top of whatever somebody is doing; skipped while hands or feet are busy. */
  over(a, pose, s, look) {
    if (!a || a.off) return; if (look) { a.looking = look; a.lookT = s; } if (a.load || a.reach.both || a.reach.R || a.moved || !a.script || a.script === a.held) return; const back = a.script, was = a.pose, crossed = a === this.boss && (pose === 'crossed' || pose === 'face' || pose === 'point' || pose === 'thumb'); if (crossed) a.props.forEach((p) => (p.obj.visible = false)); 
    // the interrupted script is put back whole: delegating to it with yield* would swallow one time step
    a.script = a.held = (function* () { yield* a.act(pose, s); a.strike(was); if (crossed) a.props.forEach((p) => (p.obj.visible = true)); a.script = back; })();
  }

  // ------------------------------------------------------------ Santa
  *santaMenu(a) {
    for (let k = 0; ; k = (k + 1) % 7) {
      if (k === 0) { a.hold('L', board(), [0.04, 0.2, 0.05], [-0.7, 0.2, 0]); yield* a.act('read', 3.6); yield* a.act('board', 0.5); a.hold('L', null); }
      if (k === 1) { yield* a.act('sigh', 1.8); yield* a.act('shake', 1.3); }
      if (k === 2) { a.hold('R', watch(), [0.02, 0.02, 0.1], [-0.5, 0, 0]); yield* a.act('watch', 3); a.hold('R', null); }
      if (k === 3) { a.looking = V(-6, 0.5, -1); yield* a.act('hips', 1.6); a.looking = V(5, 0.6, -3); yield* a.act('hips', 1.8); a.looking = null; }
      if (k === 4) { a.hold('R', mug(), [0.02, 0.1, 0.1], [0, 0, 0]); yield* a.act('sip', 4.2); a.hold('R', null); }
      if (k === 5) yield* a.act('belt', 1.5); if (k === 6) { a.looking = V(0, 0.3, 0.4); yield* a.act('crossed', 2.6); a.looking = null; }
      yield* a.wait(0.9);
    }
  }
  *santaLeaves(a) { this.bare(a); if (a.root.position.z > BACK) { yield* a.go([[3.0, LANE]], { speed: 1.25 }); yield* this.enter(a); if (!this.sulk) yield* this.checkSack(a); yield* a.go([[4.75, -4.2, DECK], [STAIRS.x, STAIRS.z0 + 1.3, DECK], [STAIRS.x, STAIRS.z0 - 0.25, FLOOR], [DOOR.x, BACK + 0.9, FLOOR]], { speed: 1.1 }); this.set.doorWant = 1; yield* a.wait(0.5); yield* a.go([OUT], { speed: 1.1 }); this.set.doorWant = 0; this.free(a); } a.root.visible = false; }
  *checkSack(a) { yield* a.go([[4.85, -2.95]], { yaw: Math.atan2(SACK.x - 4.85, SACK.z + 2.95) }); a.looking = () => V(SACK.x, SACK.top, SACK.z); a.reach.R = () => V(SACK.x - 0.6, SACK.top + 0.14, SACK.z - 0.62); yield* a.wait(0.5); this.set.sackHit = 0.8; yield* a.wait(0.7); a.release(); a.looking = null; yield* a.act('nod', 1.2); }
  *santaComes(a, speed = 1.1) { this.bare(a); a.strike('rest'); if (a.root.position.z < BACK + 0.2 || !a.root.visible) { a.at(OUT[0], OUT[1], 0, FLOOR); a.root.visible = true; yield* this.enter(a); this.set.doorWant = 1; yield* a.wait(0.35); yield* a.go(UPSTAIRS.slice(0, 1), { speed }); this.set.doorWant = 0; yield* a.go(UPSTAIRS.slice(1), { speed }); } }
  /** Comes in, looks over the bench from behind the counter, and leaves again by way of the sack. */
  *santaVisit(a) {
    yield* this.santaComes(a); yield* a.go([[2.4, LANE]], { yaw: 0 }); this.free(a); a.looking = () => V(STATIONS[1].x - 0.6, 0.2, 0.3); yield* a.act('hips', 2.2); a.looking = null; a.hold('L', board(), [0.04, 0.2, 0.05], [-0.7, 0.2, 0]); yield* a.act('read', 1.8);
    yield* a.go([[0.9, LANE]], { yaw: -0.1 }); a.looking = this.nosy(a); yield* a.act('board', 2.4); a.looking = null; const s = this.shift, good = s && s.stats.delivered >= s.stats.tears + s.stats.escapes; yield* a.act(good ? 'nod' : 'shake', 1.5); a.hold('L', null); if (Math.random() < 0.5) { a.hold('R', watch(), [0.02, 0.02, 0.1], [-0.5, 0, 0]); yield* a.act('watch', 1.8); a.hold('R', null); }
    this.sulk = !good; yield* this.santaLeaves(a); this.santaCd = 30 + Math.random() * 20;
  }
  /** Hurries in when the bell goes and gives his verdict: thumbs up, a neutral nod, or a long look at the clipboard. */
  *santaReport(a, r) {
    yield* this.santaComes(a, 3.4); yield* a.go([REPORT_SPOT.slice(0, 2)], { yaw: REPORT_SPOT[2], speed: 3.2 }); this.free(a); a.root.position.y = DECK; const grade = r?.grade || 'fine';
    for (let k = 0; ; k++) { if (grade === 'great') { yield* a.act('thumb', 3); yield* a.act('clap', 1.8); yield* a.act('hips', 2.4); } else if (grade === 'fine') { yield* a.act('nod', 1.8); yield* a.act('hips', 3); } else { a.hold('L', board(), [0.04, 0.2, 0.05], [-0.7, 0.2, 0]); yield* a.act('read', 3.4); yield* a.act('sigh', 1.7); yield* a.act('shake', 1.5); a.hold('L', null); } yield* a.wait(0.8); }
  }
  finale() {
    const cast = [[this.santa, 2.85, -2.7, 0.05], [this.boss, 1.45, -2.5, 0.25], [this.runner, 2.0, -3.75, 0.1], [this.wrapper, 4.05, -2.6, -0.1], [this.loader, 0.6, -3.1, 0.3], [this.press, 4.35, -3.75, -0.15], [this.helper, -0.1, -2.5, 0.35]];
    for (const [a, x, z, yaw] of cast) { if (!a || (a === this.helper && !this.level)) continue; this.tidy(a); a.root.visible = true; a.off = false; a.at(x, z, yaw, DECK); this.bare(a); a.release(); a.script = this.party(a); }
    for (let i = this.set.inBag; i < 17; i++) this.set.stuff(i % 5); this.stop = () => { this.staff(this.night, this.up); this.set.clearPile(); };
  }
  *party(a) {
    if (a === this.santa) { yield* a.act('hips', 1); yield* a.act('thumb', 2); yield* a.act('cheer', 2.6); yield* a.act('clap', 60); }
    if (a === this.boss) { yield* a.act('crossed', 2.4); yield* a.act('nod', 1.6); a.looking = V(2.9, 1.2, -2.2); yield* a.wait(0.8); a.looking = null; yield* a.act('clap', 60); }
    yield* a.wait((a.seed % 7) * 0.09); for (;;) { yield* a.act('cheer', 1.7 + (a.seed % 5) * 0.2); yield* a.act('clap', 1.2 + (a.seed % 3) * 0.3); yield* a.turn(a.yaw + (a.seed % 2 ? 0.2 : -0.2)); }
  }

  // ------------------------------------------------------------ what happens on the bench
  event(type, d) {
    if (!this.ready || this.mode !== 'work') return; const g = d.gift, at = () => V(g?.x ?? 0, 0.5, g?.z ?? 0.4), s = this.shift, S = this.santa, inside = S?.root.visible && S.root.position.y > DECK - 0.1, elves = [this.runner, this.wrapper, this.loader, this.press].filter((a) => a && !a.off);
    const slip = ['paperTorn', 'punctured', 'breakout', 'burst', 'leftDesk', 'wrongTool'].includes(type), noise = ['breakout', 'burst', 'leftDesk', 'tapeTaken'].includes(type);
    if (noise) { elves.forEach((a, i) => this.over(a, 'startled', 1 + i * 0.2, at)); if (this.boss) { this.boss.looking = at; this.boss.lookT = 2.2; } if (inside) this.over(S, 'shake', 2.2, at); }
    if (slip) { this.pokes.push(this.t); this.pokes = this.pokes.filter((t) => this.t - t < 20); if (this.pokes.length >= 3) { this.pokes = []; this.say('three'); if (S && !inside) this.santaCd = Math.min(this.santaCd, 2); else if (S) this.over(S, 'shake', 2); } }
    if ((type === 'paperTorn' || type === 'punctured') && !this.once.damaged) { if (this.say('damaged', true)) this.once.damaged = 1; }
    if ((type === 'breakout' || type === 'burst' || type === 'leftDesk') && g?.id === 'cat') this.say('cat'); if (type === 'tapeTaken' && g?.id === 'goose') this.say('tape', true);
    if (type === 'delivered') { this.set.addPile(d.pattern); const n = s.stats.delivered; if (n === 5) this.say('five'); if (n === 10) this.say('ten'); if (s.quota && n >= s.quota * 1.35 && !this.once.great) { if (this.say('great')) this.once.great = 1; } if (d.combo && d.combo % 5 === 0) { if (inside) this.over(S, 'nod', 1.8); elves.slice(0, 2).forEach((a) => this.over(a, 'clap', 1.1)); } }
    if (type === 'quota') { this.say('quota', true); elves.forEach((a, i) => this.over(a, 'cheer', 2 + i * 0.25)); if (this.helper && !this.helper.off) this.over(this.helper, 'cheer', 2); if (inside) this.over(S, 'thumb', 2.4); }
    if (type === 'helper') this.assist(d);
  }
  /** Acts out what the hired assistant has just done: the lever for a dispatch, the padded pole for paper, tape and bows. */
  assist(d) {
    const a = this.helper; if (!a || a.off) return; const st = STATIONS[d.station]; if (d.act === 'ship') { a.stickT = 0; a.leverT = 0.9; a.looking = V(LEVER.x, 0.4, LEVER.z); a.lookT = 0.9; } else { a.stickT = 0.75; a.stickAt = V(st.x + ({ L: -0.45, R: 0.45 }[d.side] ?? 0.1), 0.62, st.z + ({ F: 0.35, B: -0.35 }[d.side] ?? 0)); a.looking = a.stickAt; a.lookT = 0.8; }
  }
  start(shift) { this.shift = shift; this.once = {}; this.pokes = []; this.sayT = 6; this.last = null; this.set.clearPile(); }
  update(dt) {
    if (!this.ready) return; this.t += dt; this.sayT -= dt; this.saying -= dt; const S = this.santa;
    if (this.mode === 'work' && S && !S.script && !this.shift?.tutorial) { this.santaCd -= dt; if (this.santaCd <= 0 && !(this.shift?.timeLeft < 14)) S.script = this.santaVisit(S); }
    const h = this.helper; if (h && !h.off && this.mode !== 'finale') { if (!h.script) h.script = (function* () { for (;;) { yield* h.wait(1.5 + Math.random() * 3); yield* h.act(['hips', 'rest', 'board'][(Math.random() * 3) | 0], 1.6); } })(); h.goal = -PI / 2 + 0.35; h.leverT = (h.leverT || 0) - dt; h.stickT = (h.stickT || 0) - dt; h.reach.R = h.leverT > 0 ? () => V(3.86, 0.62, -0.62) : h.stickT > 0 ? () => V(3.72, 0.34, -0.86) : null; if (h.leverT > 0) h.goal = 0.4 - PI / 6; }
    for (const a of this.all) { if (!a.root.visible) { if (a.script && a === S) a.update(dt); continue; } if (a.lookT > 0 && (a.lookT -= dt) <= 0) a.looking = null; a.update(dt); }
    if (h && this.stick) { const on = !h.off && h.stickT > 0 && this.mode !== 'finale'; this.stick.visible = on; if (on) { const p = this.p0 ??= V(); h.arm.R.H.getWorldPosition(p); const e = p.clone().lerp(h.stickAt, clamp((0.75 - h.stickT) * 5, 0.15, 1)), m = e.clone().sub(p), L = m.length(); this.rod.position.copy(p).addScaledVector(m, 0.5); this.rod.scale.y = L; this.rod.quaternion.setFromUnitVectors(V(0, 1, 0), m.normalize()); this.pad.position.copy(e); } }
  }
}
const HOP = LINE.x0 - 0.32, MENU_SPOT = [-0.55, -2.35], REPORT_SPOT = [-0.4, -2.45, 0.12];

