// Hands. One press grabs one physical thing (a present, a flap, the tape, a bow, a tool, a finished parcel) and it stays in
// that hand until the button comes up. Nothing here finishes a job by itself: a flap folds because its paper was pulled
// across, tape sticks because it was drawn along the seam. Clicking only pokes things.
import * as THREE from 'three';
import { STATIONS, TOOL_X, TOOL_Z, BOW_HOME, TAPE_HOME, CHUTE, BELT } from './config/layout.js';
import { TOOLS } from './config/gifts.js';
import { FOLD, OPPOSITE, isCard } from './config/handling.js';
import { S } from './sim/gift.js';
import { clamp } from './core/util.js';

const C = new THREE.Vector3(), HOT = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), TREAT = ['fish', 'bread', 'cookie'];

export class Input {
  constructor(canvas, stage, floor) {
    Object.assign(this, { canvas, stage, floor }); this.ray = new THREE.Raycaster(); this.m = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 }; this.enabled = false; this.tool = null; this.press = null; this.hint = ''; this.world = new THREE.Vector3(); this.vel = { x: 0, z: 0 }; this.clock = () => performance.now();
    this.screen = (v) => floor.screen(v);
    canvas.addEventListener('pointermove', (e) => this.move(e)); canvas.addEventListener('pointerdown', (e) => this.down(e)); canvas.addEventListener('pointerup', (e) => this.up(e)); canvas.addEventListener('pointercancel', () => this.cancel()); canvas.addEventListener('lostpointercapture', () => this.press && this.cancel());
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointermove', (e) => { this.m.nx = (e.clientX / innerWidth) * 2 - 1; this.m.ny = -((e.clientY / innerHeight) * 2 - 1); });
  }
  get shift() { return this.floor.shift; }
  aim() { this.ray.setFromCamera(new THREE.Vector2(this.m.nx, this.m.ny), this.stage.camera); this.ray.px = this.m.x; this.ray.py = this.m.y; }
  at(y, out = new THREE.Vector3()) { plane.constant = -y; return this.ray.ray.intersectPlane(plane, out) || out.copy(this.world); }
  /** Pixels per bench unit at a station. */
  scale(i) { const p = STATIONS[i], a = this.floor.screen({ x: p.x - 0.5, y: 0.4, z: p.z }), b = this.floor.screen({ x: p.x + 0.5, y: 0.4, z: p.z }); return Math.max(20, b.x - a.x); }
  near(v, px) { if (!v) return false; const s = this.floor.screen(v); return Math.hypot(s.x - this.m.x, s.y - this.m.y) < px; }

  // ------------------------------------------------------------------ what is under the pointer
  pick(filter) {
    const sh = this.shift, f = this.floor; let best = null, score = 1;
    const offer = (t, s) => { if (s < score && (!filter || filter(t))) { score = s; best = t; } }, sphere = (x, y, z, r, t, bias = 0) => { const d = Math.sqrt(this.ray.ray.distanceSqToPoint(C.set(x, y, z))) / r; if (d < 1) offer(t, d + bias); };
    for (const g of sh.gifts) {
      const v = f.view(g); if (!v || g.state === S.ESCAPING || !(g.onBench || g.station) || g.contained) continue;
      const hot = !g.thaw && v.hotSpot(HOT); if (hot && !g.tween) sphere(hot.x, hot.y, hot.z, 0.13, { k: 'gift', g, hot: true }, -0.6);
      if (g.h.flesh && !g.station && !g.thaw && !this.tool && !this.press?.kind && g.misses(this.spot(g))) continue;
      if (g.station) { const on = Object.entries(g.station.flaps).filter(([, q]) => q.on); if (g.secured && (on.some(([k]) => !isCard(k)) || on.length > 1)) continue; }      // out of reach under paper or cardboard
      const s = v.size, r = Math.max(0.42, Math.max(s.x, s.y) * 0.56 * (1 + g.pose.inflate * 0.6)); sphere(g.x, g.y + s.y * (g.station?.wrap === 'crate' ? 0.75 : 0.45), g.z, g.station ? r * 0.8 : r, { k: 'gift', g }, g.secured ? 0.08 : 0);
    }
    for (const st of sh.stations) {
      if (!st.gift || st.gift.tween) continue; const sv = f.stations[st.i], stage = sh.stage(st);
      if (stage === 'done') { if (sv.parcel && this.ray.intersectObject(sv.parcel.root, true).length) offer({ k: 'parcel', st }, 0.1); continue; }
      const open = sh.open(st).filter((s) => !st.torn[s]), hit = open.length && st.block <= 0 ? sv.pick(this.ray, open, this.screen, Math.max(42, this.scale(st.i) * 0.34)) : null;
      if (hit) { const cam = this.stage.camera.position, own = Math.hypot(cam.x - st.gift.x, cam.y - 0.5, cam.z - st.gift.z); offer({ k: 'flap', st, id: hit.id, hit }, hit.d === undefined ? 0.03 + hit.e * 0.5 : hit.d < own + 0.15 || best?.k !== 'gift' || best.g !== st.gift ? 0.05 : 0.62); }
    }
    for (const [id, t] of Object.entries(f.tools)) if (t.bin.visible) sphere(TOOL_X[id], 0.28, TOOL_Z - 0.1, 0.4, { k: 'tool', id }, 0.1);
    // open paper can lie over these two: whichever is needed right now can be grabbed through it
    const wanted = (k) => (sh.stations.some((st) => st.gift && !st.taping && !st.bowing && sh.stage(st) === k) ? -0.55 : 0.1);
    sphere(BOW_HOME.x, 0.18, BOW_HOME.z, 0.4, { k: 'bow' }, wanted('bow')); if (!sh.tape.holder) sphere(TAPE_HOME.x, 0.24, TAPE_HOME.z, 0.4, { k: 'tape' }, wanted('tape'));
    if (sh.level('brake')) sphere(-3.62, 0.45, BELT.z - 0.8, 0.42, { k: 'brake' }, -0.1);
    // folded paper can be pulled open again, as long as nothing else is there to take hold of
    if (!best && !this.tool) for (const st of sh.stations) { const ids = sh.undoable(st), hit = ids.length ? f.stations[st.i].pick(this.ray, ids, this.screen, 0) : null; if (hit) offer({ k: 'fold', st, id: hit.id, hit }, 0.9); }
    return best;
  }
  target() { if (!this.tool) return this.pick(); const loose = (t) => t.k === 'gift' && !t.g.secured, fits = this.shift.gifts.find((g) => g.method === this.tool && g.onBench && !g.tween && g.h.regions && this.region(g, 46));
    return (fits && { k: 'gift', g: fits }) || this.pick((t) => loose(t) && t.g.method === this.tool) || this.pick(loose) || this.pick((t) => t.k === 'tool'); }   // whoever needs what is in the hand comes first
  /** Where on a present the pointer is, in units of its own box. */
  spot(g) { const s = this.floor.view(g).size; plane.normal.set(0, 0, 1); plane.constant = -g.z; const p = this.ray.ray.intersectPlane(plane, Q) || Q.set(g.x, 0.5, g.z); plane.normal.set(0, 1, 0); return { x: (p.x - g.x) / s.x, y: (p.y - g.y) / s.y }; }
  /** The bare spike patch nearest the pointer. */
  region(g, px = 95) { let best, d = px; for (const r of g.bare) { const s = this.floor.screen(this.floor.view(g).region(r)), e = Math.hypot(s.x - this.m.x, s.y - this.m.y); if (e < d) { d = e; best = r; } } return best; }

  // ------------------------------------------------------------------ pointer
  move(e) {
    const m = this.m, dx = e.clientX - m.x, dy = e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; m.nx = (m.x / innerWidth) * 2 - 1; m.ny = -((m.y / innerHeight) * 2 - 1);
    if (!this.enabled || !this.shift) return;
    this.aim(); const prev = this.world.clone(); this.at(0.4, this.world); const c = this.shift.cursor, now = this.clock(), dt = Math.max(8, now - (this.last || now - 16)); this.last = now;
    c.x = this.world.x; c.z = this.world.z; c.speed = Math.min(24, Math.max(c.speed * 0.7, (this.world.distanceTo(prev) / dt) * 1000));   // capped, so a flick is forgotten within half a second
    const k = Math.min(1, dt / 60); this.vel.x += (((this.world.x - prev.x) / dt) * 1000 - this.vel.x) * k; this.vel.z += (((this.world.z - prev.z) / dt) * 1000 - this.vel.z) * k;
    this.floor.ptr.copy(this.at(0.55, P));
    const p = this.press; if (!p) return; p.dist += Math.hypot(dx, dy); if (!p.moved && Math.hypot(m.x - p.x, m.y - p.y) > 5) { p.moved = true; this.begin(p); }
    if (p.moved) this.dragging(p, 0.016);
  }
  down(e) {
    if (e.button === 2) { this.cancel(true); return; }
    if (e.button !== 0 || !this.enabled) return;
    this.move(e); this.canvas.setPointerCapture(e.pointerId);
    const t = this.target(); this.press = { t, x: this.m.x, y: this.m.y, moved: false, dist: 0, kind: null, had: this.tool };
    if (t?.k === 'tool' && t.id !== this.tool) { this.take(t.id); this.press.fresh = true; }
    if (t?.k === 'brake' && !this.shift.brake()) this.floor.sound('deny');
  }
  take(id) { this.tool = id; this.floor.setHand(id); this.floor.sound('tool'); }
  putBack(silent) { if (this.tool && !silent) this.floor.sound('drop'); this.tool = null; this.shift.offer = null; this.floor.setHand(null); }

  /** The press turned into a drag: take hold of whatever it started on. Empty space gives nothing to hold. */
  begin(p) {
    const sh = this.shift, f = this.floor, t = p.t; if (!t) return;
    if (t.k === 'tool') { p.kind = 'tool'; return; }
    if (p.had) return;
    if (t.k === 'gift') {
      const g = t.g; if (g.thaw) { f.float(f.above(g), 'Crack the ice first', 'bad'); f.sound('deny'); return; }
      if (sh.grab(g, g.station ? null : this.spotAt(g, p))) { p.kind = 'gift'; this.held = g; f.busy = true; } else p.kind = 'none';
    } else if (t.k === 'flap') { const sv = f.stations[t.st.i]; p.kind = 'flap'; p.st = t.st; p.gift = t.st.gift; p.hold = { ...t.hit, t: t.st.flaps[t.id].t }; sv.hold.side = t.id; sv.hold.both = sh.level('double') && !t.st.torn[OPPOSITE[t.id]] && sh.open(t.st).includes(OPPOSITE[t.id]) ? OPPOSITE[t.id] : null; sv.hold.t = p.hold.t; f.sound('grab'); }
    else if (t.k === 'fold') { const sv = f.stations[t.st.i]; p.kind = 'fold'; p.st = t.st; p.gift = t.st.gift; p.hold = { ...t.hit, t: 1 }; sv.hold.side = t.id; sv.hold.both = null; sv.hold.t = 1; p.slack = 1 - sv.track(p.hold, this.m.x, this.m.y, this.screen); f.sound('grab'); }
    else if (t.k === 'parcel') { p.kind = 'parcel'; p.st = t.st; f.sound('grab'); }
    else if (t.k === 'tape') { p.kind = 'tape'; sh.tape.held = true; f.sound('grab'); }
    else if (t.k === 'bow') { p.kind = 'bow'; f.setHand('bow'); f.sound('ribbon'); }
  }
  spotAt(g, p) { const x = this.m.nx, y = this.m.ny; this.ray.setFromCamera(new THREE.Vector2((p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2), this.stage.camera); const s = this.spot(g); this.m.nx = x; this.m.ny = y; this.aim(); return s; }

  dragging(p, dt) {
    const sh = this.shift, f = this.floor;
    if (p.kind === 'gift') { if (p.t.g.state !== S.HELD) { this.letGo(p); return; } this.at(0.55, P); sh.drag(p.t.g, clamp(P.x, -5.6, 4.8), clamp(P.z, -1.2, 2.1)); }
    else if (p.kind === 'parcel') { this.at(0.75, P); if (sh.stage(p.st) !== 'done') { this.letGo(p); return; } f.stations[p.st.i].drag = { x: clamp(P.x, -4, 5.4) - STATIONS[p.st.i].x, z: clamp(P.z, -1.2, 2.1) - STATIONS[p.st.i].z, y: 0.42 }; }
    else if (p.kind === 'flap') this.pullFlap(p, dt); else if (p.kind === 'fold') this.openFold(p, dt); else if (p.kind === 'tape') this.pullTape(p, dt);
  }
  /** The held spot of paper goes where the pointer goes, along the only path paper can take. */
  pullFlap(p, dt) {
    const sh = this.shift, st = p.st, sv = this.floor.stations[st.i], h = sv.hold, id = p.hold.id, g = st.gift;
    if (g !== p.gift || !sh.open(st).includes(id) || st.torn[id] || st.block > 0) { this.letGo(p); return; }
    const goal = sv.track(p.hold, this.m.x, this.m.y, this.screen), step = dt * (6 + sh.level('nimble')); p.hold.t += clamp(goal - p.hold.t, -step, step); h.t = p.hold.t;
    const mark = Math.floor(h.t * 5); if (mark !== p.mark) { p.mark = mark; if (mark > 0) this.floor.sound(isCard(id) ? 'card' : 'rustle'); }
    const trouble = !isCard(id) && !g.secured && g.id !== 'pufferfish' && (g.h.regions ? g.bare.some((r) => g.h.regions[r].flap === id) && h.t > 0.62 : h.t > 0.4);
    if (trouble || h.t >= FOLD.snap - 0.01 * sh.level('nimble')) { const t = h.t; this.letGo(p); sh.fold(st, id, t); }
  }
  /** The same path backwards: the fold follows the pointer open, and stays open once it is well past the middle. */
  openFold(p, dt) {
    const sh = this.shift, sv = this.floor.stations[p.st.i], h = sv.hold; if (p.st.gift !== p.gift || !sh.undoable(p.st).includes(p.hold.id)) { this.letGo(p); return; }
    const step = dt * 6; p.hold.t += clamp(clamp(sv.track(p.hold, this.m.x, this.m.y, this.screen) + p.slack, 0, 1) - p.hold.t, -step, step); h.t = p.hold.t; const mark = Math.floor(h.t * 5); if (mark !== p.mark) { p.mark = mark; this.floor.sound('rustle'); }
    if (h.t < 0.3) { const t = h.t; this.letGo(p); sh.unfold(p.st, p.hold.id, t); }
  }
  pullTape(p, dt) {
    const sh = this.shift, f = this.floor; if (sh.tape.holder) { this.letGo(p); return; }
    this.at(0.7, P); p.head = { x: P.x, y: 0.75, z: P.z };
    // a tear under the tape gets patched
    for (const st of sh.stations) for (const id of Object.keys(st.torn)) if (st.torn[id]) { const q = f.stations[st.i].tears[id]; if (q && this.near(q.getWorldPosition(Q), this.scale(st.i) * 0.32)) { p.over = (p.over || 0) + dt; p.head = Q.clone(); if (p.over > 0.28) { p.over = 0; sh.patch(st, id); f.sound('cut'); } return; } }
    const st = p.st && sh.stage(p.st) === 'tape' ? p.st : sh.stations.find((s) => sh.stage(s) === 'tape' && !s.taping && Object.values(s.flaps).every((q) => q.t > 0.8)); if (!st) { p.st = null; return; }
    const sv = f.stations[st.i], u = this.scale(st.i), h = sv.hold;
    if (!p.st) { for (const end of [0, 1]) if (this.near(sv.seam(st.tapes, end, Q), u * 0.38)) { p.st = st; h.from = end; h.tape = 0.02; f.sound('tape'); break; } if (!p.st) return; }
    // stuck down at one end: it only gets longer where the pointer really follows the seam
    let best = 0, d = 1e9; for (let i = 0; i <= 24; i++) { const s = f.screen(sv.seam(st.tapes, i / 24, Q)), e = Math.hypot(s.x - this.m.x, s.y - this.m.y); if (e < d) { d = e; best = i / 24; } }
    const len = h.from ? 1 - best : best; if (d < u * 0.46 && len > h.tape) { const was = h.tape; h.tape = Math.min(len, h.tape + dt * 5); const row = sv.parcel.tapes[Math.min(st.tapes, sv.parcel.tapes.length - 1)], back = !!h.from; if (Math.floor(was * 7) !== Math.floor(h.tape * 7)) f.sound('tape'); if (row.count(h.tape, back) !== row.count(was, back)) f.sound('stick'); }
    p.head = sv.rollAt(st.tapes, h.from ? 1 - h.tape : h.tape);
  }
  /** Opens the hand without finishing anything. */
  letGo(p) {
    const sh = this.shift, f = this.floor;
    if (p.kind === 'flap') { const h = f.stations[p.st.i].hold, q = p.st.flaps[p.hold.id]; if (q && p.st.gift === p.gift && !q.on) q.t = Math.max(q.t, h.t); h.side = h.both = null; h.t = 0; }
    if (p.kind === 'fold') { const h = f.stations[p.st.i].hold; h.side = h.both = null; h.t = 0; }
    if (p.kind === 'tape') { sh.tape.held = false; if (p.st) f.stations[p.st.i].hold.tape = 0; }
    if (p.kind === 'parcel') f.stations[p.st.i].drag = null;
    if (p.kind === 'bow') f.setHand(null);
    if (p.kind === 'gift') this.held = null;
    p.kind = 'none'; f.busy = false;
  }
  up(e) {
    if (e.button !== 0) return; const p = this.press; this.press = null; this.floor.busy = false; if (!p || !this.enabled) return;
    this.move(e); const sh = this.shift, f = this.floor;
    if (p.moved && p.kind) this.dragging(p, 0.016);
    if (p.kind === 'gift') { const g = p.t.g; this.held = null; if (g.x > 3.75) f.float(f.above(g), 'Wrap it first', 'bad'); sh.drop(g, this.vel.x * 0.4, this.vel.z * 0.4); return; }
    if (p.kind === 'parcel') { const sv = f.stations[p.st.i], d = sv.drag, x = STATIONS[p.st.i].x + (d?.x || 0), thrown = this.vel.x > 3 && Math.abs(this.vel.z) < this.vel.x * 1.6 && d?.x > 0.35; if (d && (x > 3.45 || thrown)) { const r = sh.dispatch(p.st); if (r === 'jammed') f.float({ x: CHUTE.x, y: 0.7, z: CHUTE.z }, 'Chute blocked', 'bad'); sv.drag = null; } else { sv.drag = null; f.sound('drop'); } return; }
    if (p.kind === 'flap') { const h = f.stations[p.st.i].hold, t = h.t, id = p.hold.id; this.letGo(p); if (t >= FOLD.enough - 0.03 * sh.level('nimble')) sh.fold(p.st, id, t); return; }
    if (p.kind === 'fold') { const t = f.stations[p.st.i].hold.t, id = p.hold.id; this.letGo(p); if (t < 0.6) sh.unfold(p.st, id, t); return; }
    if (p.kind === 'tape') { const st = p.st, h = st && f.stations[st.i].hold, len = h?.tape || 0; if (st && len >= FOLD.tape - 0.08 * sh.level('tape')) sh.applyTape(st, len); else if (st) { f.sound('rustle'); f.float(f.stationTop(st.i), 'Tape the whole seam', 'bad'); } this.letGo(p); return; }
    if (p.kind === 'bow') { const st = sh.stations.find((s) => sh.stage(s) === 'bow' && !s.bowing && this.near(f.stations[s.i].bowSpot, this.scale(s.i) * 0.6)); this.letGo(p); if (st) sh.applyBow(st); else f.sound('drop'); return; }
    if (this.tool) {
      const t = this.target();
      if (p.moved && p.kind === 'tool') { if (t?.k === 'gift') this.use(t.g); else if (t?.k === 'tool' && t.id === this.tool) return; this.putBack(!!t && t.k !== 'tool'); return; }
      if (p.fresh) return;                                     // a click on a bin: the tool now follows the pointer
      if (t?.k === 'gift') { const r = this.use(t.g); if (r === 'ok' && t.g.usesNeeded - t.g.uses <= 1) this.putBack(true); else if (r === 'wrong' || r === 'no') this.putBack(true); } else this.putBack();
      return;
    }
    if (!p.moved || p.dist < 8) this.poke(p.t);
  }
  use(g) { return this.shift.useTool(this.tool, g, this.tool === g.method && g.h.regions ? this.region(g, 1e4) : undefined); }
  /** An empty-handed click: cracks ice, winds down clockwork, presses switches. It never wraps anything. */
  poke(t) {
    const sh = this.shift, f = this.floor; if (!t) return;
    if (t.k === 'gift') { const g = t.g; if (g.secured) { f.view(g)?.react(0.4); f.sound('hover'); if (g.state === S.SECURED) f.float(f.above(g), 'Pick it up and carry it'); } else if (f.view(g)?.hot && !g.thaw && !t.hot && sh.tape.holder !== g) { f.view(g).react(0.5); f.sound('wrong'); f.float(f.above(g), g.method === 'latch' ? 'Tap the brass latch' : 'Press the red button'); } else if (!sh.tap(g)) { f.suggest(g); f.sound('wrong'); } }
    else if (t.k === 'flap' || t.k === 'fold') { f.stations[t.st.i].shake = 0.25; f.sound('rustle'); }
    else if (t.k === 'parcel') { f.stations[t.st.i].shake = 0.4; f.sound('hover'); }
  }
  /** Right click, focus loss, pause: everything goes safely home. */
  cancel(user) {
    const sh = this.shift, p = this.press; this.press = null; this.floor.busy = false; if (!sh) return;
    if (p?.kind) { const g = p.kind === 'gift' ? p.t.g : null; this.letGo(p); if (g?.state === S.HELD) sh.drop(g); }
    for (const s of this.floor.stations) { Object.assign(s.hold, { side: null, both: null, t: 0, tape: 0 }); s.drag = null; } sh.tape.held = false;
    if (this.tool) this.putBack(!user);
  }
  /** The animal took the food straight from the hand. */
  taken() { this.tool = null; this.floor.setHand(null); if (this.press) this.press.kind = 'none'; }

  update(dt) {
    const f = this.floor, sh = this.shift; if (!this.enabled || !sh) { f.highlight(null, 1, null, dt); this.canvas.dataset.cur = ''; return { hover: null }; }
    this.aim(); let p = this.press; if (p?.moved && (p.kind === 'flap' || p.kind === 'fold' || p.kind === 'tape' || p.kind === 'gift')) this.dragging(p, dt);
    const age = this.clock() - (this.last || 0); if (age > 60) { this.vel.x *= 0.8; this.vel.z *= 0.8; }
    p = this.press; const busy = p?.kind && p.kind !== 'none' && p.kind !== 'tool', t = busy ? null : this.target(), g = t?.k === 'gift' ? t.g : null; let pos = null, r = 0.6, col = '#ffdf94', cur = '';
    for (const v of f.views.values()) v.over = !!t?.hot && t.g === v.g; if (TREAT.includes(this.tool)) { this.at(0.35, P); sh.offer = { tool: this.tool, x: P.x, z: P.z }; } else sh.offer = null;
    for (const s of f.stations) s.hover = t?.k === 'flap' && t.st.i === s.i ? t.id : null;
    f.tapeHead = p?.kind === 'tape' ? p.head || { x: f.ptr.x, y: 0.7, z: f.ptr.z } : null;
    if (this.held) { cur = 'grab'; const st = sh.stations.filter((s) => !s.gift).sort((a, b) => Math.abs(this.held.x - STATIONS[a.i].x) - Math.abs(this.held.x - STATIONS[b.i].x))[0]; if (st) { pos = STATIONS[st.i]; r = 0.95; col = this.held.secured || this.held.h.regions || this.held.h.wrap === 'crate' ? '#8fe39a' : '#f08a5c'; } }
    else if (p?.kind === 'parcel') { cur = 'grab'; pos = { x: CHUTE.x, y: 0.12, z: CHUTE.z }; r = 0.7; col = '#8fe39a'; }
    else if (busy) cur = 'grab';
    else if (this.tool) { cur = 'grab'; if (g) { pos = { x: g.x, z: g.z }; r = 0.72; col = g.method === this.tool ? '#8fe39a' : '#f08a5c'; } }
    else if (t?.hot) { cur = 'point'; pos = { x: g.x, z: g.z }; r = 0.7; col = '#8fe39a'; }
    else if (g) { cur = 'open'; pos = { x: g.x, z: g.z }; r = 0.7; if (!g.secured) col = '#ffb36b'; if (!g.station && g.hurts(this.spot(g))) { cur = 'point'; col = '#ff6a4d'; } }
    else if (t?.k === 'flap' || t?.k === 'fold' || t?.k === 'parcel') cur = 'open'; else if (t?.k === 'tool') { cur = 'open'; pos = { x: TOOL_X[t.id], y: 0.12, z: TOOL_Z - 0.1 }; r = 0.42; } else if (t?.k === 'tape' || t?.k === 'bow') { cur = 'open'; const o = t.k === 'tape' ? TAPE_HOME : BOW_HOME; pos = { x: o.x, y: 0.02, z: o.z }; r = 0.42; } else if (t) cur = 'point';
    f.highlight(pos, r, col, dt); this.canvas.dataset.cur = cur;
    const key = t ? `${t.k}${t.id || t.g?.uid || ''}` : ''; if (key !== this.key) { this.key = key; if (t) f.sound('hover'); }
    this.hint = this.hintFor(t, g, sh, p);
    return { hover: g || (t?.k === 'tool' ? f.tools[t.id] : t?.k === 'bow' ? 'bow' : null) };
  }
  hintFor(t, g, sh, p) {
    if (this.tool) { const x = TOOLS[this.tool]; return g ? `${x.verb}: ${g.h.regions ? 'put it on the sharp bits' : TREAT.includes(this.tool) ? 'hold it by its mouth' : `let go over the ${short(g)}`}` : x.verb; }
    if (this.held) { const h = this.held; return !h.secured && h.h.struggle ? `Quick, before the ${short(h)} wriggles free` : h.h.wrap === 'crate' ? 'Drop it in the box' : h.secured || h.h.regions ? 'Drop it on the mat' : 'It will not sit still on the mat like this'; }
    if (p?.kind === 'flap') return 'Pull it across'; if (p?.kind === 'fold') return 'Pull it open again'; if (p?.kind === 'tape') return p.st ? 'Along the seam, then let go to cut' : 'Start at one end of the seam'; if (p?.kind === 'parcel') return 'Throw it down the chute'; if (p?.kind === 'bow') return 'Set it on top and let go';
    const bad = g?.station || t?.st; if (bad?.gift?.bare.length && !g?.thaw && Object.values(bad.flaps).some((q) => q.on || q.t > 0.4)) return Object.values(bad.torn).some(Boolean) ? 'Cover the spikes, then tape the tear. Or lift it out' : 'Cover the bare spikes, or lift it out';
    if (g) return g.thaw ? 'Tap the ice to crack it' : g.secured ? 'Carry it to the mat' : g.id === 'umbrella' && g.b.phase === 'big' ? 'Tap to close it' : g.hurts(this.spot(g)) ? { prick: 'Not there. Hold it by the pot', pinch: 'Mind the claws' }[g.h.hurt] : g.def.hint;
    if (t?.k === 'tool') return `${TOOLS[t.id].name}: ${TOOLS[t.id].verb.toLowerCase()}`; if (t?.k === 'tape') return 'Tape: drag it along a seam'; if (t?.k === 'bow') return 'Bows: drag one onto a taped parcel';
    if (t?.k === 'brake') return sh.brakeCd > 0 ? `Brake cooling down (${Math.ceil(sh.brakeCd)}s)` : 'Pull the brake: everything freezes';
    const st = t?.st?.gift ? t.st : sh.stations.find((s) => s.gift && !(sh.level('wrapper') && s.i === 0 && sh.stage(s) !== 'done')); if (!st) return '';
    if (Object.values(st.torn).some(Boolean)) return st.gift.bare.length ? 'Pad the spikes, then tape over the tear' : 'Drag tape over the tear';
    if (!st.gift.secured && !st.gift.h.regions && sh.stage(st) !== 'lid') return st.gift.def.hint;
    return { lid: st.gift.secured ? 'Pull the four box flaps shut' : `The ${short(st.gift)} is not staying. ${st.gift.def.hint}`, sides: 'Pull each side over the top', ends: 'Fold the ends in', gather: 'Grab a sheet and pull it over the ball', roll: 'Roll the paper over', twist: 'Twist both ends', neck: 'Grab the top and pull it down', strips: 'Wrap each strip round', tape: sh.tape.holder ? `Get the tape back from the ${short(sh.tape.holder)}` : 'Drag the tape along the seam', bow: 'Drag a bow onto the parcel', done: 'Throw it down the chute' }[sh.stage(st)] || '';
  }
}
const short = (g) => ({ teddy: 'teddy', frog: 'frog', basketball: 'ball', robot: 'robot', cactus: 'cactus', crab: 'crab', hedgehog: 'hedgehog', pufferfish: 'pufferfish', jack: 'box', umbrella: 'umbrella', fan: 'fan', magnet: 'magnet', teeth: 'teeth', cat: 'cat', goose: 'goose', raccoon: 'raccoon' })[g.id];
