// Mouse-first controls. A ray is tested against generous invisible hitboxes (spheres and pads), never against render meshes.
import * as THREE from 'three';
import { STATIONS, TOOL_X, TOOL_Z, BOW_HOME, TAPE_HOME, CHUTE } from './config/layout.js';
import { TOOLS } from './config/gifts.js';
import { S } from './sim/gift.js';
import { clamp } from './core/util.js';

const PAIR = { L: 'R', R: 'L', F: 'B', B: 'F' }, C = new THREE.Vector3(), P = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Input {
  constructor(canvas, stage, floor) {
    Object.assign(this, { canvas, stage, floor }); this.ray = new THREE.Raycaster(); this.m = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 }; this.enabled = false; this.tool = null; this.press = null; this.hover = null; this.hint = ''; this.world = new THREE.Vector3();
    canvas.addEventListener('pointermove', (e) => this.move(e)); canvas.addEventListener('pointerdown', (e) => this.down(e)); canvas.addEventListener('pointerup', (e) => this.up(e)); canvas.addEventListener('pointercancel', () => this.cancel()); canvas.addEventListener('lostpointercapture', () => this.press && this.cancel());
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointermove', (e) => { this.m.nx = (e.clientX / innerWidth) * 2 - 1; this.m.ny = -((e.clientY / innerHeight) * 2 - 1); });
  }
  get shift() { return this.floor.shift; }
  aim() { this.ray.setFromCamera(new THREE.Vector2(this.m.nx, this.m.ny), this.stage.camera); }
  at(y, out = new THREE.Vector3()) { plane.constant = -y; return this.ray.ray.intersectPlane(plane, out) || out.copy(this.world); }
  /** Pixels per bench unit at a station. */
  scale(i) { const p = STATIONS[i], a = this.floor.screen({ x: p.x - 0.5, y: 0.4, z: p.z }), b = this.floor.screen({ x: p.x + 0.5, y: 0.4, z: p.z }); return Math.max(20, b.x - a.x); }

  pick(filter) {
    const sh = this.shift, f = this.floor; let best = null, score = 1;
    const sphere = (x, y, z, r, t, bias = 0) => { if (filter && !filter(t)) return; const d = Math.sqrt(this.ray.ray.distanceSqToPoint(C.set(x, y, z))) / r; if (d < 1 && d + bias < score) { score = d + bias; best = t; } };
    for (const g of sh.gifts) {
      const v = f.view(g); if (!v || g.state === S.ESCAPING || !(g.onBench || g.station)) continue;
      if (g.station && g.secured) continue;
      const r = Math.max(0.52, Math.max(v.size.x, v.size.y) * 0.6 * (1 + g.pose.inflate * 0.6)); sphere(g.x, g.y + v.size.y * 0.45, g.z, r, { k: 'gift', g }, g.secured ? 0.08 : 0);
    }
    for (const st of sh.stations) { const p = STATIONS[st.i]; this.at(0.3, P); if (Math.abs(P.x - p.x) < 1.17 && Math.abs(P.z - p.z) < 1.05) { const t = { k: 'station', st }; if ((!filter || filter(t)) && 0.72 < score) { score = 0.72; best = t; } }
      const g = sh.stage(st), t = { k: 'station', st }, w = 0.15 + f.stations[st.i].dim.h * 0.5;      // the open flaps themselves can be grabbed too
      if (g === 'sides' || g === 'ends') { if (!st.flaps.B.on) sphere(p.x, w + 0.35, p.z - 1.0, 0.62, t, -0.15); if (!st.flaps.F.on) sphere(p.x, 0.1, p.z + 1.0, 0.55, t); if (!st.flaps.L.on) sphere(p.x - 1.2, 0.35, p.z, 0.6, t, 0.2); if (!st.flaps.R.on) sphere(p.x + 1.2, 0.35, p.z, 0.6, t, 0.2); } }
    if (sh.stations.some((s) => sh.stage(s) === 'done')) { this.at(0, P); if (Math.abs(P.x - CHUTE.x) < 0.8 && Math.abs(P.z - CHUTE.z) < 0.8 && score > 0.8) { const t = { k: 'chute' }; if (!filter || filter(t)) { score = 0.8; best = t; } } sphere(3.8, 0.45, -0.62, 0.45, { k: 'chute' }); }
    for (const [id, t] of Object.entries(f.tools)) if (t.bin.visible) sphere(TOOL_X[id], 0.28, TOOL_Z - 0.1, 0.4, { k: 'tool', id }, 0.1);
    sphere(BOW_HOME.x, 0.28, BOW_HOME.z - 0.1, 0.42, { k: 'tool', id: 'bow' }, 0.1); if (!sh.tape.holder) sphere(TAPE_HOME.x, 0.3, TAPE_HOME.z - 0.1, 0.4, { k: 'tape' }, 0.12);
    if (sh.level('brake')) sphere(-3.55, 0.5, -0.17, 0.42, { k: 'brake' }, -0.1);
    return best;
  }
  /** With a tool in hand only things it could be used on matter. */
  target() {
    if (this.tool === 'bow') return this.pick((t) => t.k === 'station' || t.k === 'tool');
    if (this.tool) return this.pick((t) => (t.k === 'gift' && !t.g.secured) || t.k === 'tool');
    return this.pick();
  }
  move(e) {
    const m = this.m, dx = e.clientX - m.x, dy = e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; m.nx = (m.x / innerWidth) * 2 - 1; m.ny = -((m.y / innerHeight) * 2 - 1);
    if (!this.enabled || !this.shift) return;
    this.aim(); const prev = this.world.clone(); this.at(0.4, this.world); const c = this.shift.cursor, now = performance.now(); const dt = Math.max(8, now - (this.last || now - 16)); this.last = now;
    c.x = this.world.x; c.z = this.world.z; c.speed = Math.min(24, Math.max(c.speed * 0.7, (this.world.distanceTo(prev) / dt) * 1000));   // capped, so a flick is forgotten within half a second
    this.floor.ptr.copy(this.at(0.55, P));
    const p = this.press; if (!p) return; p.dist += Math.hypot(dx, dy); if (!p.moved && Math.hypot(m.x - p.x, m.y - p.y) > 7) { p.moved = true; this.begin(p); }
    if (p.moved) this.dragging(p);
  }
  down(e) {
    if (e.button === 2) { this.cancel(true); return; }
    if (e.button !== 0 || !this.enabled) return;
    this.move(e); this.canvas.setPointerCapture(e.pointerId);
    const t = this.target(); this.press = { t, x: this.m.x, y: this.m.y, ox: this.m.x, oy: this.m.y, moved: false, dist: 0, kind: null, had: this.tool };
    if (t?.k === 'tool' && !(t.id === this.tool)) { this.take(t.id); this.press.fresh = true; }
    if (t?.k === 'brake') { if (!this.shift.brake()) this.floor.sound('deny'); }
  }
  take(id) { this.tool = id; this.floor.setHand(id); this.floor.sound('tool'); }
  putBack(silent) { if (this.tool && !silent) this.floor.sound('drop'); this.tool = null; this.floor.setHand(null); }

  begin(p) {
    const sh = this.shift, t = p.t; if (!t) return;
    if (t.k === 'tool') { p.kind = 'tool'; return; }
    if (p.had) return;
    if (t.k === 'gift') { if (sh.grab(t.g)) { p.kind = 'gift'; this.held = t.g; this.floor.busy = true; } return; }
    if (t.k === 'station') { const s = sh.stage(t.st); p.kind = s === 'done' ? 'parcel' : 'paper'; p.st = t.st; p.began = s; }
    if (t.k === 'tape') { const st = sh.stations.find((s) => sh.stage(s) === 'tape'); if (st) { p.kind = 'paper'; p.st = st; p.began = 'tape'; } }
  }
  dragging(p) {
    const sh = this.shift, f = this.floor;
    if (p.kind === 'gift') { this.at(0.55, P); sh.drag(p.t.g, clamp(P.x, -5.6, 4.4), clamp(P.z, -1.2, 1.7)); return; }
    if (p.kind === 'parcel') { this.at(0.7, P); f.stations[p.st.i].drag = { x: clamp(P.x, -4, 5) - STATIONS[p.st.i].x, z: clamp(P.z, -1.2, 1.7) - STATIONS[p.st.i].z, y: 0.45 }; return; }
    if (p.kind !== 'paper') return;
    const st = p.st, stage = sh.stage(st), sv = f.stations[st.i], h = sv.hold, dx = this.m.x - p.ox, dy = this.m.y - p.oy, u = this.scale(st.i), nimble = sh.level('nimble');
    if (!st.gift || st.gift.tween) { p.ox = this.m.x; p.oy = this.m.y; return; }
    if (stage === 'sides' || stage === 'ends') {
      const legal = (stage === 'sides' ? ['L', 'R'] : ['F', 'B']).filter((s) => !st.flaps[s].on), ax = Math.abs(dx), ay = Math.abs(dy) * 1.25, dir = ax > ay ? (dx > 0 ? 'L' : 'R') : dy < 0 ? 'F' : 'B', side = legal.includes(dir) ? dir : p.folded ? null : legal[0], k = Math.max(ax, ay) / (u * 0.8);
      if (!side) { p.ox = this.m.x; p.oy = this.m.y; return; }       // one swipe, one flap; scrubbing back and forth folds the others
      if (k > 0.12) { h.side = side; h.both = sh.level('double') ? PAIR[side] : null; h.t = clamp(k * 0.62, 0, 0.6); }
      if (k > 0.78 - nimble * 0.07) { const from = h.t; h.side = null; h.both = null; h.t = 0; sh.fold(st, side, from); p.folded = true; p.ox = this.m.x; p.oy = this.m.y; }
    } else if (stage === 'tape' && !st.taping && p.began === 'tape') {
      if (sh.tape.holder) { if (!p.told) { p.told = true; sh.applyTape(st); } return; }
      const k = Math.hypot(dx, dy) / (u * sv.dim.w * 0.95); h.tape = clamp(k, 0, 1); if (k > 0.72 - sh.level('tape') * 0.12) { sh.applyTape(st, h.tape); h.tape = 0; p.ox = this.m.x; p.oy = this.m.y; }
    } else if (stage === 'bow') { if (p.began === 'bow' && !p.told && Math.hypot(dx, dy) > u * 0.3) { p.told = true; sh.applyBow(st); } }
    else { p.ox = this.m.x; p.oy = this.m.y; }
  }
  up(e) {
    if (e.button !== 0) return; const p = this.press; this.press = null; this.floor.busy = false; if (!p || !this.enabled) return;
    this.move(e); const sh = this.shift;
    if (p.kind === 'gift') { const g = p.t.g; this.held = null; if (g.x > 3.35) this.floor.float(this.floor.above(g), 'Wrap it first', 'bad'); sh.drop(g); return; }
    if (p.kind === 'parcel') { const sv = this.floor.stations[p.st.i], d = sv.drag; sv.drag = null; if (d && (d.x > 0.85 || STATIONS[p.st.i].x + d.x > 3.2 || this.m.x - p.x > 90)) this.ship(p.st); else this.floor.sound('drop'); return; }
    if (p.kind === 'paper') { const h = this.floor.stations[p.st.i].hold; if (h.side) p.st.flaps[h.side].t = Math.max(p.st.flaps[h.side].t, h.t); h.side = h.both = null; h.t = 0; h.tape = 0; return; }
    if (this.tool) {
      const t = this.target();
      if (p.moved && p.kind === 'tool') { if (t?.k === 'gift') this.use(t.g); else if (t?.k === 'station' && this.tool === 'bow') this.useBow(t.st); else if (t?.k === 'tool' && t.id === this.tool) return; this.putBack(!!t && t.k !== 'tool'); return; }
      if (p.fresh) return;                                     // a click on a bin: the tool now follows the pointer
      if (t?.k === 'gift') { const r = this.use(t.g); if (r !== 'timing') this.keep(t.g); } else if (t?.k === 'station' && this.tool === 'bow') { this.useBow(t.st); this.putBack(true); } else this.putBack();
      return;
    }
    if (!p.moved || p.dist < 14) this.click(p.t);
  }
  /** Crab mittens come in pairs: stay in hand until the job is done. */
  keep(g) { if (g.usesNeeded > 1 && g.uses + 1 < g.usesNeeded && this.tool === g.method) return; this.putBack(true); }
  use(g) { return this.shift.useTool(this.tool, g); }
  useBow(st) { if (!this.shift.applyBow(st)) this.floor.sound('deny'); }
  ship(st) { const r = this.shift.dispatch(st); if (r === 'jammed') this.floor.float({ x: CHUTE.x, y: 0.7, z: CHUTE.z }, 'Chute blocked', 'bad'); }
  click(t) {
    const sh = this.shift, f = this.floor; if (!t) return;
    if (t.k === 'gift') {
      const g = t.g;
      if (g.secured) { if (g.state === S.SECURED && !sh.place(g)) { f.view(g)?.react(0.5); f.sound('deny'); f.float(f.above(g), 'The mat is full'); } }
      else if (!sh.tap(g)) { f.suggest(g); f.sound('wrong'); }
    } else if (t.k === 'station') {
      const st = t.st, s = sh.stage(st);
      if (s === 'sides' || s === 'ends') sh.fold(st, s === 'sides' ? 'L' : 'F'); else if (s === 'tape') sh.applyTape(st); else if (s === 'bow') sh.applyBow(st); else if (s === 'done') this.ship(st);
    } else if (t.k === 'chute') { const st = sh.stations.find((s) => sh.stage(s) === 'done'); if (st) this.ship(st); }
    else if (t.k === 'tape') { const st = sh.stations.find((s) => sh.stage(s) === 'tape'); if (st) sh.applyTape(st); }
  }
  /** Right click, focus loss, pause: everything goes safely home. */
  cancel(user) {
    const sh = this.shift, p = this.press; this.press = null; this.floor.busy = false;
    if (this.held) { const g = this.held; this.held = null; if (g.state === S.HELD) { sh.drop(g); } }
    for (const s of this.floor.stations) { s.hold.side = s.hold.both = null; s.hold.t = s.hold.tape = 0; s.drag = null; }
    if (this.tool) this.putBack(!user);
    else if (user && !p && this.enabled) { this.aim(); const t = this.pick(); if (t?.k === 'station' && t.st.gift?.state === S.ON_STATION && !t.st.gift.tween && sh.grab(t.st.gift)) { const g = t.st.gift || sh.gifts.find((x) => x.state === S.HELD); if (g) { g.x = -1.4; sh.drop(g); } } }
  }
  update(dt) {
    const f = this.floor, sh = this.shift; if (!this.enabled || !sh) { f.highlight(null, 1, null, dt); this.canvas.dataset.cur = ''; return { hover: null }; }
    this.aim(); const p = this.press, t = p?.kind ? null : this.target(), g = t?.k === 'gift' ? t.g : null; let pos = null, r = 0.6, col = '#ffdf94', cur = '';
    if (this.held) { cur = 'grab'; const st = sh.stations.filter((s) => !s.gift).sort((a, b) => Math.abs(this.held.x - STATIONS[a.i].x) - Math.abs(this.held.x - STATIONS[b.i].x))[0]; if (st) { pos = STATIONS[st.i]; r = 1.0; col = this.held.secured ? '#8fe39a' : '#f08a5c'; } }
    else if (p?.kind === 'parcel') { cur = 'grab'; pos = { x: CHUTE.x, y: 0.12, z: CHUTE.z }; r = 0.7; col = '#8fe39a'; }
    else if (p?.kind) cur = 'grab';
    else if (this.tool) { cur = 'grab'; if (g) { pos = { x: g.x, z: g.z }; r = 0.72; col = g.method === this.tool ? '#8fe39a' : '#f08a5c'; } else if (t?.k === 'station' && sh.stage(t.st) === 'bow') { pos = STATIONS[t.st.i]; r = 0.8; col = '#8fe39a'; } }
    else if (g) { cur = g.secured ? 'open' : 'point'; pos = { x: g.x, z: g.z }; r = 0.7; if (!g.secured) col = '#ffb36b'; }
    else if (t?.k === 'station' && t.st.gift) { cur = 'point'; } else if (t?.k === 'tool') { cur = 'open'; pos = { x: TOOL_X[t.id] ?? BOW_HOME.x, y: 0.12, z: TOOL_Z - 0.1 }; r = 0.42; } else if (t) cur = 'point';
    f.highlight(pos, r, col, dt); this.canvas.dataset.cur = cur;
    const key = t ? `${t.k}${t.id || t.g?.uid || ''}` : ''; if (key !== this.key) { this.key = key; if (t && t.k !== 'station') f.sound('hover'); }
    this.hint = this.hintFor(t, g, sh);
    return { hover: g || (t?.k === 'tool' ? (t.id === 'bow' ? 'bow' : f.tools[t.id]) : null) };
  }
  hintFor(t, g, sh) {
    if (this.tool) { if (this.tool === 'bow') return 'Put the bow on a taped parcel'; const x = TOOLS[this.tool]; return g ? `${x.verb}: click the ${short(g)}` : `${x.verb}. Right click puts it back`; }
    if (this.held) return this.held.secured ? 'Drop it on the mat' : 'It will not sit still on the mat like this';
    if (g) return g.thaw ? 'Tap the ice to crack it' : g.secured ? 'Click or drag it onto the mat' : g.id === 'umbrella' && g.b.phase === 'big' ? 'Tap to close it' : g.def.hint;
    if (t?.k === 'tool') return t.id === 'bow' ? 'Bows' : `${TOOLS[t.id].name}: ${TOOLS[t.id].verb.toLowerCase()}`;
    if (t?.k === 'brake') return sh.brakeCd > 0 ? `Brake cooling down (${Math.ceil(sh.brakeCd)}s)` : 'Pull the brake: everything freezes';
    const st = t?.st?.gift ? t.st : sh.stations.find((s) => s.gift && !(sh.level('wrapper') && s.i === 0 && sh.stage(s) !== 'done')); if (!st) return '';
    if (!st.gift.secured) return st.gift.def.hint;
    return { sides: 'Swipe the sides over (or click)', ends: 'Swipe the ends in (or click)', tape: sh.tape.holder ? `Get the tape back from the ${short(sh.tape.holder)}` : 'Swipe tape along the seam (or click)', bow: 'Click the parcel to add a bow', done: 'Throw it down the chute (or click)' }[sh.stage(st)] || '';
  }
}
const short = (g) => ({ frog: 'frog', basketball: 'ball', robot: 'robot', cactus: 'cactus', crab: 'crab', hedgehog: 'hedgehog', pufferfish: 'pufferfish', jack: 'box', umbrella: 'umbrella', fan: 'fan', magnet: 'magnet', teeth: 'teeth', cat: 'cat', goose: 'goose', raccoon: 'raccoon' })[g.id];
