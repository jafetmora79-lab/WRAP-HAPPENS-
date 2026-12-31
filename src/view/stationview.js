// One wrapping station: owns the paper (and cardboard) round the present on it, and answers the hand's questions:
// which flap is under the pointer, and how far has it been pulled.
import * as THREE from 'three';
import { group, blob } from './kit.js';
import { bowModel } from './props.js';
import { buildParcel, spot, strip, tear } from './parcel.js';
import { Boxed, paperDamage, printAt } from './damage.js';
import { Dispenser } from './dispenser.js';
import { STATIONS, SLIDE } from '../config/layout.js';
import { SACK } from './scenery.js';
import { isCard } from '../config/handling.js';
import { clamp, lerp, smooth, easeOutBack, damp } from '../core/util.js';

const A = new THREE.Vector3(), RAY = new THREE.Raycaster(), OUT = new THREE.Vector3(0, 0, 1);
const airEye = 0.05, M4 = new THREE.Matrix4();
const arrow = (parent) => {
  const o = group(parent), m = new THREE.MeshBasicMaterial({ color: '#e39a17', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), s = new THREE.Shape([[-0.13, 0.026], [0.02, 0.026], [0.02, 0.075], [0.13, 0], [0.02, -0.075], [0.02, -0.026], [-0.13, -0.026]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const g of [new THREE.ShapeGeometry(s), new THREE.RingGeometry(0.04, 0.062, 24)]) { const q = new THREE.Mesh(g, m); q.renderOrder = 9; o.add(q); } o.userData.m = m; return o;
};

export class StationView {
  constructor(scene, i) {
    this.i = i; this.root = group(scene, STATIONS[i].x, 0.03, STATIONS[i].z); this.pkg = group(this.root); this.blob = blob(this.root, 0.8, 0.5); this.t = i * 3; this.rolls = new Dispenser(this.root); this.reset();
    this.dim = { w: 0.9, h: 0.8, d: 0.8 };
  }
  reset() { this.parcel = null; this.open = 0; this.fresh = {}; this.wrapped = false; this.drag = null; this.hold = { side: null, both: null, t: 0, tape: 0, u: 0.5, from: 0, ribbon: 0 }; this.strips = []; this.spot = null; this.yaw = 0; this.goal = 0; this.sheetT = 0; this.shake = 0; this.pop = 0; this.shiver = 0; this.tears = {}; this.cover = 0; this.lid = 0; this.hover = null; this.back = null; this.rage = null; this.gape = 0; this.rise = 0; this.liveT = 0; }
  /** Called when a present lands: the paper is cut to the present itself, with everything it is wearing. `pts`: its skin, in this station's space. */
  begin(g, st, pts) {
    this.release()?.removeFromParent(); const h = g.h;
    this.g = g; const p = this.parcel = buildParcel(this.pkg, h, g.scale, st.pattern, { giant: Math.max(0, g.plan.find((q) => q.name === 'tape')?.tapes - 1 || 0), pts }); this.dim = p.dim; this.pattern = st.pattern; this.pts = pts;
    p.bow = bowModel(st.pattern, 1.05); p.bowK = p.wrap === 'roll' ? 0.62 : p.crate || p.back ? 1 : 0.85; p.bow.position.copy(p.bowAt); p.bow.rotation.x = p.bowTilt || 0; p.bow.visible = false; p.root.add(p.bow); if (p.crate) { this.rage = new Boxed(p.crate, g.id, g.uid % 2 ? 1 : -1, (n, k) => this.bite?.(n, k)); this.pkg.userData.dispose = () => p.crate.dispose(); } this.blob.scale.setScalar(Math.max(this.dim.w, this.dim.d) * 1.5);
  }
  /** Detaches the finished parcel so it can fly off while the station is already free. */
  release() { this.sign(9); const p = this.pkg; this.pkg = group(this.root); const had = this.parcel; this.reset(); if (!had) { p.removeFromParent(); return null; } return p; }
  /** Where the present stands in its paper. Only an animal ducking under the lid of its box ever changes shape. */
  fit(size) {
    const p = this.parcel; if (!p) return null; const O = [1, 1, 1];
    if (p.crate) { const [w, h, d] = this.g.h.fit.map((v) => v * this.g.scale), m = 1.72, q = Math.min(1, (w * m) / size.x, (d * m) / size.z); return { scale: [q, lerp(q, Math.min(q, (h * (this.g.h.padded ? 0.6 : this.g.h.regions ? 0.68 : 0.92)) / size.y), clamp(this.lid * 2.4, 0, 1)), q * lerp(1, 0.8, Math.max(this.lid, this.rage?.calm || 0))], y: 0.06 + this.rise, z: -0.16 * d * Math.max(this.lid, this.rage?.calm || 0), still: this.lid > 0.25 || this.rage?.calm > 0.05, lie: false }; }
    const c = p.at, turn = p.wrap === 'roll' ? (p.panels.O.t || 0) * p.turns * Math.PI * 2 : 0; if (p.wrap !== 'roll') return { scale: O, x: -c.x, y: 0.014 - Math.min(0, c.lo[1]), z: -c.z, lie: false };
    const cy = c.lo[1] + c.h / 2, k = Math.cos(turn), n = Math.sin(turn); return { scale: O, x: -c.x, y: 0.006 + p.rad - (cy * k - c.z * n), z: -(cy * n + c.z * k), lie: true, spin: turn };
  }

  // ---------------------------------------------------------------- questions from the hand
  /** The flap under the ray: the paper itself first, then a small halo round its free edge. */
  pick(ray, ids, screen, px) {
    const p = this.parcel; if (!p) return null; let best = null;
    for (const id of ids) { const q = p.panels[id]; if (!q || !q.root && !q.pivot || !(q.root ?? q.pivot).visible) continue; const h = q.hit(ray); if (h && (!best || h.d < best.d)) best = { id, ...h }; }
    if (best) return best;
    let near = px; for (const id of ids) { const q = p.panels[id]; if (!q || !(q.root ?? q.pivot).visible) continue; for (const [row, col] of q.grips) { const s = screen(this.world(q.point(row, col, q.t || 0, A))), e = Math.hypot(s.x - ray.px, s.y - ray.py); if (e < near) { near = e; best = { id, row, col, e: e / px }; } } }
    return best;
  }
  world(v) { return v.applyMatrix4(this.pkg.matrixWorld); }
  /** How far the held spot has travelled along its own path, judged by where it would be closest to the pointer. */
  track(hold, x, y, screen) {
    const q = this.parcel?.panels[hold.id]; if (!q) return 0; const t0 = hold.t ?? 0;
    if (q.sheet?.soft) {
      // loose paper: how far the hand has gone roughly the right way. Wandering sideways or past the end costs nothing
      const [a, b] = this.straight(hold.id, q, hold).map((v) => ({ ...screen(v) })), px = innerHeight / 720, l = Math.hypot(b.x - a.x, b.y - a.y) || 1, L = clamp(l * 0.84, 48 * px, 140 * px); hold.o ??= { ...(hold.from ?? { x, y }), t: t0, ways: [[(b.x - a.x) / l, (b.y - a.y) / l], ...(hold.id === 'T' ? [[0, 1], [0, -1]] : [])] };
      const X = x - hold.o.x, Y = y - hold.o.y, D = Math.hypot(X, Y), go = D < 1 ? 0 : Math.max(...hold.o.ways.map(([u, v]) => D * clamp(((X * u + Y * v) / D) * 1.4, 0, 1))), t = clamp(hold.o.t + go / L, 0, 1); hold.best = Math.max(t, hold.best ?? t0); if (hold.best - t < 0.07) return hold.best; hold.best = t + 0.069; return t;
    }
    const pull = this.straight(hold.id, q, hold); if (pull) { const [a, b] = pull.map((v) => screen(v)), L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; hold.o ??= { ...(hold.from ?? { x, y }), t: t0 }; return clamp(hold.o.t + ((x - hold.o.x) * (b.x - a.x) + (y - hold.o.y) * (b.y - a.y)) / L, 0, 1); }   // turned like a tap: down towards you
    if (hold.from) { if (!hold.off) { const s = screen(this.world(q.point(hold.row, hold.col, t0, A))); hold.off = { x: hold.from.x - s.x, y: hold.from.y - s.y }; } x -= hold.off.x; y -= hold.off.y; }      // a finger rarely lands right on the edge it is after
    let best = t0, d = 1e9;
    for (let k = -6; k <= 9; k++) { const t = clamp(t0 + k * 0.022, 0, 1), s = screen(this.world(q.point(hold.row, hold.col, t, A))), e = Math.hypot(s.x - x, s.y - y) + Math.abs(k) * 0.05; if (e < d - 0.01) { d = e; best = t; } }
    return best;
  }
  /** Folded paper being opened: one pull back toward where its free edge used to lie. 1 is shut, 0 is flat. */
  opening(hold, x, y, screen) {
    const q = this.parcel?.panels[hold.id]; if (!q) return 1; const [row, col] = q.grips[0], a = { ...screen(this.world(q.point(row, col, 1, new THREE.Vector3()))) }, b = screen(this.world(q.point(row, col, 0, new THREE.Vector3()))), dx = b.x - a.x, dy = b.y - a.y, L = Math.max(90 * Math.min(1, innerHeight / 720), Math.hypot(dx, dy)), k = Math.hypot(dx, dy) || 1;
    return clamp(1 - ((x - hold.o.x) * dx + (y - hold.o.y) * dy) / k / Math.min(L, 200), 0, 1);
  }
  /** A point of a tape seam in the world: `u` along it, `v` across it, in units of half a strip. */
  seam(i, u = 0.5, v = 0, out = new THREE.Vector3()) { const s = this.parcel?.seams[Math.min(i, this.parcel.seams.length - 1)]; return s ? this.world(out.copy(s.a).lerp(s.b, u).addScaledVector(s.across, v * 0.13)) : null; }
  /** Where the tape roll is while a strip is being pressed down, and which way it is rolling. */
  rollAt(i, u, v, r = 0.2) { const s = this.parcel?.seams[Math.min(i, this.parcel.seams.length - 1)]; if (!s) return null; const p = this.seam(i, u, v), n = A.copy(s.up).transformDirection(this.pkg.matrixWorld); return { x: p.x + n.x * r, y: p.y + n.y * r, z: p.z + n.z * r, yaw: Math.abs(s.across.y) > 0.5 ? Math.PI / 2 : 0, stuck: true }; }
  /** The way a ribbon is carried round: left to right over the parcel. */
  around(u, out = new THREE.Vector3()) { const l = this.parcel?.line; return l ? this.world(out.copy(l[0]).lerp(l[1], u)) : null; }
  get bowSpot() { return this.parcel ? this.world(new THREE.Vector3().copy(this.parcel.bowAt)) : null; }
  get still() { return Math.abs(this.yaw - this.goal) < 0.04; }
  /** The pull that twists an end shut: from the top of the loose end, over and down to the desk. */
  turn(q) { const x = q.s * (q.half + 0.22); return [this.world(new THREE.Vector3(x, q.rad * 1.9, q.rad * 0.3)), this.world(new THREE.Vector3(x, 0, q.rad + 0.42))]; }
  /** Ends, gathers and twists take one straight pull, whatever arc the sheet itself describes. Null: follow the paper. */
  straight(id, q, hold) {
    if (q.twist) return this.turn(q.twist);
    if (q.sheet?.soft) { const [r, c] = hold ? [hold.row, hold.col] : q.grips[0], a = this.world(q.point(r, c, 0, new THREE.Vector3())), H = this.dim.h, b = this.world(id === 'T' ? new THREE.Vector3(0, H + 0.1, 0.05) : new THREE.Vector3(0, H * 0.72, this.dim.d * 0.4)), l = a.distanceTo(b); return [a, l < 0.6 ? a.clone().lerp(b, 0.6 / Math.max(l, 0.1)) : b]; } const end = q.sheet?.ids.indexOf(id) > 1 && 'square' in q.sheet; if (!end && id[0] !== 'G' && id !== 'T') return null; const { h, d } = this.dim, [row, col] = hold ? [hold.row, hold.col] : q.grips[0], a = q.point(row, col, 0, new THREE.Vector3());
    if (end || id === 'T') return [this.world(a.clone()), this.world(a.clone().add(A.set(0, -Math.max(0.36, h * 0.42), 0.1 * (id === 'T' ? 1 : Math.sign(a.z)))))];
    const far = id === 'G3', b = far ? new THREE.Vector3(a.x * 0.3, h * 0.62, d * 0.5 + 0.1) : new THREE.Vector3(0, h, 0); return [this.world(a), this.world(b)];
  }
  /** A run of points a grabbed edge passes through, for the ghost hand. */
  path(id, n = 14) { const q = this.parcel?.panels[id]; if (!q) return null; const pull = this.straight(id, q); if (pull) { const [a, b] = pull; return Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n)); } const [row, col] = q.grips[0]; return Array.from({ length: n + 1 }, (_, i) => this.world(q.point(row, col, (i / n) * 0.96, new THREE.Vector3()))); }

  /** When the hand hesitates over loose paper: a small arrow runs from the free edge to where it wants to go, and a dot waits there. */
  point(dt, id, want) {
    this.idle = want && id && id === this.asked ? (this.idle || 0) + dt : 0; this.asked = id; const show = this.idle > 1.1; if (!this.arrow) { if (!show) return; this.arrow = arrow(this.root); }
    const o = this.arrow, m = o.userData.m; m.opacity = damp(m.opacity, show ? 0.85 : 0, show ? 6 : 14, dt); o.visible = m.opacity > 0.02; if (!show) return;
    const pull = this.straight(id, this.parcel.panels[id]), [a, b] = pull.map((v) => this.root.worldToLocal(v)), n = OUT.clone().set(0, 0.62, 0.78), x = b.clone().sub(a), l = x.length(); x.addScaledVector(n, -x.dot(n)).normalize(); const y = n.clone().cross(x), u = (this.idle * 0.7) % 1, [tip, dot] = o.children;
    tip.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, n)); tip.position.copy(a).lerp(b, 0.1 + 0.62 * smooth(u)).addScaledVector(n, 0.22); tip.scale.setScalar(Math.max(0.01, Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.4)); dot.quaternion.copy(tip.quaternion); dot.position.copy(b).addScaledVector(n, 0.24); dot.scale.setScalar(1 + Math.sin(this.idle * 5) * 0.12);
  }
  /** Holes, then the stamp, `t` seconds after the last fold. They sit on the paper wherever it ended up. */
  sign(t) {
    const L = this.parcel?.live; if (!L) return; if (!this.wrapped) { L.g.visible = false; return; }
    if (!L.g.visible) { L.g.visible = true; this.pkg.updateWorldMatrix(true, true); this.parcel.sheet.flush(); const sheets = [this.parcel.sheet.a], Q = new THREE.Vector3(), N = new THREE.Matrix3(); for (const o of [...L.holes, L.stamp]) { const [x, y] = o.userData.at; RAY.set(this.world(A.set(x, y, 3)).clone(), Q.set(0, 0, -1).transformDirection(this.pkg.matrixWorld)); const hit = RAY.intersectObjects(sheets, true).find((q) => q.object.isMesh && q.face && q.object.material.opacity === 1); o.position.set(x, y, this.dim.d / 2 + 0.04); if (hit) { o.position.copy(this.pkg.worldToLocal(hit.point.clone())); Q.copy(hit.face.normal).applyNormalMatrix(N.getNormalMatrix(hit.object.matrixWorld)).transformDirection(this.pkg.matrixWorld.clone().invert()); if (Q.z < 0) Q.negate(); o.quaternion.setFromUnitVectors(OUT, Q); o.position.addScaledVector(Q, 0.007); } } L.stamp.rotateZ(-0.16); }
    const was = this.liveT; this.liveT = t; L.holes.forEach((o, i) => { const at = 0.12 + i * 0.13; o.visible = t > at; o.scale.setScalar(Math.max(0.01, easeOutBack(clamp((t - at) / 0.16, 0, 1), 3))); if (was <= at && t > at && t < 5) this.cue?.('hole', o); });
    const at = 0.66, k = clamp((t - at) / 0.13, 0, 1); L.stamp.visible = t > at; L.stamp.scale.setScalar(1 + (1 - k) * 1.8); L.stamp.material.opacity = 0.35 + 0.65 * k; if (was <= at + 0.13 && t > at + 0.13 && t < 5) { this.cue?.('stamp', L.stamp); this.pop = Math.max(this.pop, 0.8); }
    const blink = (this.t % 2.7) > 2.55 || t < 0.9 ? 0.05 : 1, look = Math.sin(this.t * 0.9) * 0.3; L.eyes.forEach((e) => { e.scale.y = blink; e.userData.p.position.x = look * airEye; });
  }
  update(dt, st, stage, open, { hint = 0, held = false, papered = false, rolls = {} } = {}) {
    this.t += dt; this.rolls.update(dt, rolls); const g = st.gift, on = !!g && !g.tween, h = this.hold, p = this.parcel; this.blob.visible = !!p && !!g;
    if (!p) return; if (!g) { this.release()?.removeFromParent(); return; }
    this.open = clamp(this.open + (on ? dt / 0.3 : 0), 0, 1); const T = {}, wind = st.wind || 0; let all = 1, lid = 0, cards = 0;
    for (const [id, f] of Object.entries(st.flaps)) {
      const live = h.side === id || h.both === id ? h.t : 0; let t = f.on ? (h.side === id ? h.t : f.t) : Math.max(f.t, live); if (st.torn[id] && !live) t = Math.min(t, 0.62); T[id] = t;
      if (isCard(id)) { lid += t; cards++; } if (!f.on || f.t < 0.97) all = 0;
    }
    const mood = this.rage?.update(dt, clamp(st.rage, 0, 1), on && !g.secured && !g.contained, this.lid); this.lid = cards ? smooth(lid / cards) * (1 - (mood?.lid || 0)) : 0;
    if (!papered) all = 0; if (all && !this.wrapped) { this.wrapped = true; this.pop = 1; this.liveT = 0; } if (!all) this.wrapped = false;
    const sheet = p.sheet, boxed = (!p.crate || g.contained) && !!papered, hot = h.side || this.hover; if (sheet.top !== undefined && st.top && sheet.ids.includes(h.side && sheet.ids.indexOf(h.side) < 2 ? h.side : st.top)) sheet.top = h.side && sheet.ids.indexOf(h.side) < 2 ? h.side : st.top;
    // the cut sheet swings round and slides in under the present
    this.sheetT = clamp(this.sheetT + (boxed && on ? dt / 0.36 : -dt * 9), 0, 1); const come = 0.3 + 0.7 * easeOutBack(this.sheetT, 0.7); sheet.root.visible = this.sheetT > 0.01 && on; sheet.root.rotation.y = (1 - smooth(this.sheetT)) * 1.3;
    const gape = this.gape = mood ? Math.max(mood.lid, smooth((this.rise / this.dim.h) * 3.6), (this.gape || 0) - dt * 2.6) * this.rage.calm : 0;      // never shuts faster than a head can duck
    for (const [id, q] of Object.entries(p.panels)) {
      this.fresh[id] = isCard(id) ? clamp((this.fresh[id] || 0) + dt / 0.3, 0, 1) : this.sheetT; const wob = this.t * 2 + id.charCodeAt(id.length - 1), flap = T[id] < 0.9 ? wind * 0.5 * Math.sin(this.t * 24 + id.length) : 0;
      if (isCard(id)) { q.pivot.visible = on; q.shape(T[id], 1, wob, flap + gape * T[id] * 2.05); } else { q.root.visible = sheet.root.visible; if (sheet.root.visible) q.shape(T[id], come, wob, flap); }
      const can = open.includes(id) && !st.torn[id] && on && st.block <= 0, m = q.edge.material, goal = !can ? 0 : hot === id ? 0.95 : h.side || this.hover ? 0.12 : 0.28 + 0.24 * Math.sin(this.t * 4.5) * hint; m.opacity = damp(m.opacity, goal, 16, dt); q.edge.visible = m.opacity > 0.02; m.color.set(hot === id ? '#fff0b8' : '#ffb03a');
    }
    if (sheet.root.visible) sheet.flush();
    this.point(dt, open.find((id) => !st.torn[id]), sheet.soft && on && papered && this.sheetT >= 1 && !h.side && st.block <= 0 && !held);
    for (const [id, q] of Object.entries(p.panels)) if (!isCard(id)) { const torn = st.torn[id]; if (torn && !this.tears[id]) this.tears[id] = tear(p.root); const o = this.tears[id]; if (!o) continue; o.visible = !!torn; const D = paperDamage(p, this.pattern); if (!torn && o.cut) { D.cuts.splice(D.cuts.indexOf(o.cut), 1); o.cut = null; for (const f of o.userData.flaps) f.userData.open = 0; } if (torn && !o.cut) { q.point(...q.spot, T[id], A); const s = printAt(sheet, A.x, A.y, A.z); D.u.cutEdge.value = 0.02 * s.grain; o.cut = D.cut(s.at, s.at.clone(), 0.034 * s.grain); o.grain = s.grain; } if (o.cut) { o.cut.r = damp(o.cut.r, 0.1 * o.grain, 3, dt); o.userData.flaps.forEach((f) => f.userData.step(dt, false)); } if (torn) { const [i, j] = q.spot; q.point(i, j, T[id], o.position); const u = q.point(i > 1 ? i - 1 : i + 1, j, T[id], new THREE.Vector3()).sub(o.position), nn = q.point(i, j > 1 ? j - 1 : j + 1, T[id], new THREE.Vector3()).sub(o.position).cross(u).normalize(), away = o.position.clone().sub(A.set(0, this.dim.h * 0.45, 0)); if (nn.dot(away) < 0) nn.negate(); o.quaternion.setFromUnitVectors(OUT, nn); o.position.addScaledVector(nn, 0.008); sheet.dirty = true; } }
    p.damage?.update(dt); this.sign(this.liveT + dt);
    // tape: short strips already down, and the one being pulled over its edge
    const k = st.taping ? Math.max(st.tapeT, h.tape) : h.tape, live = stage === 'tape' || st.taping, want = st.tapes + (live && k > 0.01 ? 1 : 0);
    for (let i = 0; i < Math.max(want, this.strips.length); i++) { const u = i === st.tapes && h.tape > 0 ? h.u : this.strips[i]?.u ?? 0.5; if (i >= want) { if (this.strips[i]) { this.strips[i].b.m.removeFromParent(); this.strips[i].b.m.geometry.dispose(); } this.strips[i] = null; continue; } if (!this.strips[i] || this.strips[i].u !== u) { if (this.strips[i]) { this.strips[i].b.m.removeFromParent(); this.strips[i].b.m.geometry.dispose(); } this.strips[i] = { u, b: strip(p.root, p.seams[Math.min(i, p.seams.length - 1)], u), back: i === st.tapes && !!h.from }; } this.strips[i].b.grow(i < st.tapes ? 1 : Math.min(1, k), this.strips[i].back); } this.strips.length = want;
    const show = stage === 'tape' && held && h.tape <= 0 && this.still; if (this.spot && (!show || this.spot.i !== st.tapes || this.spot.root !== p.root)) { this.spot.b.m.removeFromParent(); this.spot.b.m.geometry.dispose(); this.spot = null; }
    if (show) { this.spot ??= { i: st.tapes, root: p.root, b: spot(p.root, p.seams[Math.min(st.tapes, p.seams.length - 1)]) }; this.spot.b.m.material.opacity = 0.5 + 0.25 * Math.sin(performance.now() / 160); }
    const rb = st.ribboned ? 1 : st.ribboning ? Math.max(st.ribbonT, h.ribbon) : stage === 'ribbon' ? h.ribbon : 0; p.ribbons.forEach((r, i) => r.grow(st.ribboned ? 1 : clamp(rb * 1.15 - i * 0.12, 0, 1), !!h.rfrom)); if (st.ribboned && !this.tied) this.pop = Math.max(this.pop, 0.9); this.tied = st.ribboned;
    const b = st.bowed ? 1 : st.bowing ? st.bowT : 0; p.bow.visible = b > 0.02; p.bow.scale.setScalar(1.05 * p.bowK * Math.max(0.01, easeOutBack(clamp(b * 1.3, 0, 1), 3)));
    // the far end is folded by turning the parcel round
    this.goal = p.back && (open.includes(p.back) || (stage === 'tape' && st.flaps[p.back]?.on)) && !st.torn[p.back] ? Math.PI : 0; this.yaw = damp(this.yaw, this.goal, 11, dt); if (Math.abs(this.yaw - this.goal) < 0.01) this.yaw = this.goal;
    this.pop = Math.max(0, this.pop - dt * 3.2); this.shiver -= dt; if (this.shiver < -2.4 - (g.uid % 5) * 0.4) this.shiver = 0.45; this.shake = Math.max(0, this.shake - dt * 1.7);
    // the box and its contents disagree: it climbs up to look over the edge, higher the angrier it gets
    const climb = p.crate && !g.contained ? (1 - this.lid) * (g.secured ? 0.1 : 0.12 + (mood?.up || 0)) * this.dim.h : 0; this.rise = damp(this.rise, climb, mood ? 26 : 12, dt);
    const q = Math.sin(this.pop * Math.PI) * 0.07, murmur = this.wrapped && this.shiver > 0 && !this.drag ? Math.sin(this.t * 38) * 0.02 : 0, r = Math.sin(this.t * 47) * 0.045 * this.shake + murmur + (mood ? Math.sin(this.t * 31) * 0.02 * clamp(st.rage, 0, 1) * (g.secured ? 0 : 1) : 0) + (st.block > 0 ? Math.sin(this.t * 60) * 0.04 * st.block : 0);
    const sq = mood?.squash || 0, puff = !p.crate && !g.secured && !this.drag ? clamp(g.pose.inflate, 0, 1) * 0.3 : 0; this.pkg.scale.set(1 + q + sq * 0.6 + puff, 1 - q * 1.2 - sq + puff, 1 + q + sq * 0.6 + puff); this.pkg.rotation.y = this.yaw + r; const goal = this.drag || { x: 0, z: 0, y: 0 }, P = this.pkg.position, sp = this.drag ? 30 : 11; const ox = P.x, oz = P.z;
    P.x = damp(P.x, goal.x, sp, dt); P.z = damp(P.z, goal.z, sp, dt); P.y = damp(P.y, goal.y + Math.abs(r) * 0.4 + (mood?.y || 0), mood?.y ? 40 : 16, dt); P.x += (mood?.shift || 0) * 0.3; this.pkg.rotation.z = damp(this.pkg.rotation.z, clamp((ox - P.x) * 5, -0.4, 0.4), 10, dt) + murmur * 0.5; if (mood) this.pkg.rotation.z = lerp(this.pkg.rotation.z, mood.roll, Math.min(1, dt * 24) * (g.secured ? 0 : 1)); this.pkg.rotation.x = damp(this.pkg.rotation.x, clamp((P.z - oz) * 5, -0.4, 0.4), 10, dt);
    this.vel = { x: (P.x - ox) / Math.max(dt, 1e-3), z: (P.z - oz) / Math.max(dt, 1e-3) }; this.blob.position.set(P.x, 0.004, P.z); this.blob.material.opacity = 0.5 - clamp(P.y, 0, 0.6) * 0.4; st.carried = !!this.drag;
  }
}
/** A finished parcel's last journey: through the air, onto the slide, round it and down into the sack. It keeps its own shape all the way. */
export class Flight {
  constructor(scene, pkg, height, done) { pkg.updateMatrixWorld(); const p = new THREE.Vector3(); pkg.getWorldPosition(p); scene.add(pkg); pkg.position.copy(p); this.pkg = pkg; this.from = p; this.r0 = pkg.rotation.clone(); this.t = 0; this.h = height; this.done = done; this.on = SLIDE.at(0.08); const d = Math.hypot(this.on.x - p.x, this.on.z - p.z); this.air = clamp(0.16 + d * 0.1, 0.2, 0.55); this.arc = clamp(d * 0.24, 0.08, 0.8); }
  update(dt) {
    this.t += dt; const a = clamp(this.t / this.air, 0, 1), p = this.pkg, f = this.from, on = this.on;
    if (a < 1) { p.position.set(lerp(f.x, on.x, a), lerp(f.y, on.y, a * a) + Math.sin(a * Math.PI) * this.arc, lerp(f.z, on.z, a)); p.rotation.set(lerp(this.r0.x, 0, a), lerp(this.r0.y, 0.1, a), lerp(this.r0.z, -0.1, a)); return false; }
    // sliding round the bend, then one tumble over the lip and down between the others
    const s = this.t - this.air, u = 0.08 + 0.7 * s + 1.5 * s * s, land = s < 0.14 ? 1 - Math.sin((s / 0.14) * Math.PI) * 0.12 : 1;
    if (u < 1) { const q = SLIDE.at(u); p.scale.set(1 / Math.sqrt(land), land, 1 / Math.sqrt(land)); p.position.set(q.x, q.y, q.z); p.rotation.set(0, 0.1 + SLIDE.yaw(u) * 0.9, -0.08); this.off = this.t; return false; }
    const k = (this.t - this.off) / 0.38, e = SLIDE.at(1), w = clamp(k, 0, 1); p.position.set(lerp(e.x, SACK.x, w), e.y + Math.sin(w * Math.PI * 0.62) * 0.34 - w * w * 1.35, lerp(e.z, SACK.z, w)); p.rotation.x = -w * 1.1; p.scale.setScalar(lerp(1, 0.55, w));
    if (k >= 1) { p.removeFromParent(); p.userData.dispose?.(); this.done?.(); return true; }
    return false;
  }
}
