// One wrapping station: owns the paper (and cardboard) round the present on it, and answers the hand's questions:
// which flap is under the pointer, and how far has it been pulled.
import * as THREE from 'three';
import { group, blob } from './kit.js';
import { bowModel } from './props.js';
import { buildParcel, tear, Twist } from './parcel.js';
import { STATIONS, SLIDE } from '../config/layout.js';
import { SACK } from './scenery.js';
import { isCard } from '../config/handling.js';
import { clamp, lerp, smooth, easeOutBack, damp } from '../core/util.js';

const A = new THREE.Vector3(), FUR = { cat: '#d9772e', goose: 'white', frog: '#6da83c', raccoon: '#5b5c60', hedgehog: '#7d3026', crab: '#c4452c' }, RAY = new THREE.Raycaster(), OUT = new THREE.Vector3(0, 0, 1);
const airEye = 0.05, paper = (id) => !isCard(id);

export class StationView {
  constructor(scene, i) {
    this.i = i; this.root = group(scene, STATIONS[i].x, 0.03, STATIONS[i].z); this.pkg = group(this.root); this.blob = blob(this.root, 0.8, 0.5); this.t = i * 3; this.reset();
    this.dim = { w: 0.9, h: 0.8, d: 0.8 };
  }
  reset() { this.parcel = null; this.open = 0; this.fresh = {}; this.wrapped = false; this.drag = null; this.hold = { side: null, both: null, t: 0, tape: 0, from: 0 }; this.shake = 0; this.pop = 0; this.shiver = 0; this.tears = {}; this.cover = 0; this.lid = 0; this.hover = null; this.back = null; this.clawT = 0; this.rise = 0; this.liveT = 0; }
  /** Called when a present lands: the paper takes its shape from the present's own profile. */
  begin(g, st) {
    this.release()?.removeFromParent(); const h = { ...g.h, fur: FUR[g.id] };
    this.g = g; this.parcel = buildParcel(this.pkg, h, g.scale, st.pattern, { giant: g.tapeNeeded }); this.dim = this.parcel.dim; this.pattern = st.pattern; const p = this.parcel;
    p.bow = bowModel(st.pattern, 1.05); p.bow.position.copy(p.bowAt); p.bow.rotation.x = p.bowTilt || 0; p.bow.visible = false; p.root.add(p.bow); this.blob.scale.setScalar(Math.max(this.dim.w, this.dim.d) * 1.5);
  }
  /** Detaches the finished parcel so it can fly off while the station is already free. */
  release() { this.sign(9); const p = this.pkg; this.pkg = group(this.root); const had = this.parcel; this.reset(); if (!had) { p.removeFromParent(); return null; } return p; }
  /** Packs the present down so nothing pokes through. Returns { scale, y, lie }. */
  fit(size, reach = size, fall = 0) {
    const p = this.parcel; if (!p) return null; const { w, h, d } = this.dim, crate = p.crate, roll = p.wrap === 'roll', k = roll ? 1 : this.cover, m = crate ? 0.86 : p.wrap === 'tall' ? 0.78 : p.wrap === 'soft' ? 0.86 : 0.9, s = roll || crate ? [size.x, size.y, size.z] : [reach.x, reach.y, reach.z];
    if (roll) return { scale: [Math.min(1, (d * 0.9) / s[0]), Math.min(1, (w * 0.97) / s[1]), Math.min(1, (d * 0.9) / s[2])], y: 0.03 + d / 2, lie: true };
    if (crate) { const q = Math.min(1, (w * m) / s[0], (d * m) / s[2]); return { scale: [q, lerp(q, Math.min(q, (h * (this.g.h.padded ? 0.6 : this.g.h.regions ? 0.68 : 0.92)) / s[1]), clamp(this.lid * 2.4, 0, 1)), q], y: 0.06 + this.rise, lie: false }; }
    if (p.wrap === 'round') { const q = lerp(1, Math.min(1, (w * m) / s[0], (d * m) / s[2], (h * 0.88) / s[1], reach.ball ? (Math.min(w, d, h) * 0.88) / reach.ball : 1), k); return { scale: [q, q, q], y: 0.03 + k * h * 0.03, lie: false, tuck: k }; }
    if (fall > 0.5) return { scale: [Math.min(1, (w * m) / s[0]), Math.min(1, (d * 0.8) / s[1]), Math.min(1, (h * 0.9) / s[2])], y: 0.03, lie: false, tuck: k };      // flat on its face
    const round = p.wrap === 'wide' ? 0.9 : p.wrap === 'box' ? 0.94 : 1; return { scale: [lerp(1, Math.min(1, (w * m * round) / s[0]), k), lerp(1, Math.min(1, (h * 0.93 * round) / s[1]), k), lerp(1, Math.min(1, (d * m * round) / s[2]), k)], y: 0.03, lie: false, tuck: k };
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
    const pull = this.straight(hold.id, q, hold); if (pull) { const [a, b] = pull.map((v) => screen(v)), L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; hold.o ??= { x, y, t: t0 }; return clamp(hold.o.t + ((x - hold.o.x) * (b.x - a.x) + (y - hold.o.y) * (b.y - a.y)) / L, 0, 1); }   // turned like a tap: down towards you
    let best = t0, d = 1e9;
    for (let k = -6; k <= 9; k++) { const t = clamp(t0 + k * 0.022, 0, 1), s = screen(this.world(q.point(hold.row, hold.col, t, A))), e = Math.hypot(s.x - x, s.y - y) + Math.abs(k) * 0.05; if (e < d - 0.01) { d = e; best = t; } }
    return best;
  }
  /** Point of the tape seam, 0 to 1, in the world. */
  seam(i, u, out = new THREE.Vector3()) { const s = this.parcel?.seams[Math.min(i, this.parcel.seams.length - 1)]; if (!s) return null; const q = clamp(u, 0, 1) * (s.length - 1), a = Math.floor(q), b = Math.min(s.length - 1, a + 1); return this.world(out.copy(s[a]).lerp(s[b], q - a)); }
  /** Where the centre of the tape roll is while it runs along the fold, and which way it is rolling. */
  rollAt(i, u, r = 0.2) { const s = this.parcel?.seams[Math.min(i, this.parcel.seams.length - 1)]; if (!s) return null; const p = this.seam(i, u), a = s[0], b = s[s.length - 1], up = Math.abs(b.y - a.y) > Math.abs(b.x - a.x); return { x: p.x + s.up.x * r, y: p.y + s.up.y * r, z: p.z + s.up.z * r, yaw: up ? Math.PI / 2 : 0, stuck: true }; }
  get bowSpot() { return this.parcel ? this.world(new THREE.Vector3().copy(this.parcel.bowAt)) : null; }
  /** The pull that twists an end shut: from the top of the loose end, over and down to the desk. */
  turn(q) { const x = q.s * (q.half + 0.22); return [this.world(new THREE.Vector3(x, q.rad * 1.9, q.rad * 0.3)), this.world(new THREE.Vector3(x, 0, q.rad + 0.42))]; }
  /** Paper that is gathered or twisted takes one straight pull, whatever arc the sheet itself describes: near and side sheets
   *  go to the top of the ball, the far one and the collar simply come down toward you. Null: follow the paper. */
  straight(id, q, hold) {
    if (q instanceof Twist) return this.turn(q); if (id[0] !== 'G' && id !== 'T') return null; const { h, d } = this.dim, [row, col] = hold ? [hold.row, hold.col] : id === 'T' ? [q.rows, 6] : q.grips[0];
    if (id === 'T') { const a = q.point(row, col, 0, new THREE.Vector3()); return [this.world(a.clone()), this.world(a.clone().add(A.set(0, -h * 0.42, 0.12)))]; }
    const a = q.point(row, col, 0, new THREE.Vector3()), far = id === 'G3', b = far ? new THREE.Vector3(a.x * 0.3, h * 0.62, d * 0.5 + 0.1) : new THREE.Vector3(0, h, 0); return [this.world(a), this.world(b)];
  }
  /** A run of points a grabbed edge passes through, for the ghost hand. */
  path(id, n = 14) { const q = this.parcel?.panels[id]; if (!q) return null; const pull = this.straight(id, q); if (pull) { const [a, b] = pull; return Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n)); } const [row, col] = q.grips[0]; return Array.from({ length: n + 1 }, (_, i) => this.world(q.point(row, col, (i / n) * 0.96, new THREE.Vector3()))); }

  /** Holes, then the stamp, `t` seconds after the last fold. They sit on the paper wherever it ended up. */
  sign(t) {
    const L = this.parcel?.live; if (!L) return; if (!this.wrapped) { L.g.visible = false; return; }
    if (!L.g.visible) { L.g.visible = true; this.pkg.updateWorldMatrix(true, true); const sheets = Object.entries(this.parcel.panels).filter(([k]) => paper(k)).map(([, q]) => q.root ?? q.pivot), Q = new THREE.Vector3(), N = new THREE.Matrix3(); for (const o of [...L.holes, L.stamp]) { const [x, y] = o.userData.at; RAY.set(this.world(A.set(x, y, 3)).clone(), Q.set(0, 0, -1).transformDirection(this.pkg.matrixWorld)); const hit = RAY.intersectObjects(sheets, true).find((q) => q.object.isMesh && q.face && q.object.material.opacity === 1); o.position.set(x, y, this.dim.d / 2 + 0.04); if (hit) { o.position.copy(this.pkg.worldToLocal(hit.point.clone())); Q.copy(hit.face.normal).applyNormalMatrix(N.getNormalMatrix(hit.object.matrixWorld)).transformDirection(this.pkg.matrixWorld.clone().invert()); if (Q.z < 0) Q.negate(); o.quaternion.setFromUnitVectors(OUT, Q); o.position.addScaledVector(Q, 0.007); } } L.stamp.rotateZ(-0.16); }
    const was = this.liveT; this.liveT = t; L.holes.forEach((o, i) => { const at = 0.12 + i * 0.13; o.visible = t > at; o.scale.setScalar(Math.max(0.01, easeOutBack(clamp((t - at) / 0.16, 0, 1), 3))); if (was <= at && t > at && t < 5) this.cue?.('hole', o); });
    const at = 0.66, k = clamp((t - at) / 0.13, 0, 1); L.stamp.visible = t > at; L.stamp.scale.setScalar(1 + (1 - k) * 1.8); L.stamp.material.opacity = 0.35 + 0.65 * k; if (was <= at + 0.13 && t > at + 0.13 && t < 5) { this.cue?.('stamp', L.stamp); this.pop = Math.max(this.pop, 0.8); }
    const blink = (this.t % 2.7) > 2.55 || t < 0.9 ? 0.05 : 1, look = Math.sin(this.t * 0.9) * 0.3; L.eyes.forEach((e) => { e.scale.y = blink; e.userData.p.position.x = look * airEye; });
  }
  update(dt, st, stage, open, { hint = 0, cam } = {}) {
    this.t += dt; const g = st.gift, on = !!g && !g.tween, h = this.hold, p = this.parcel; this.blob.visible = !!p && !!g;
    if (!p) return; if (!g) { this.release()?.removeFromParent(); return; }
    this.open = clamp(this.open + (on ? dt / 0.3 : 0), 0, 1); const T = {}, wind = st.wind || 0; let all = 1, sum = 0, n = 0, lid = 0, cards = 0;
    for (const [id, f] of Object.entries(st.flaps)) {
      const live = h.side === id || h.both === id ? h.t : 0; let t = f.on ? (h.side === id ? h.t : f.t) : Math.max(f.t, live); if (st.torn[id] && !live) t = Math.min(t, 0.62); T[id] = t;
      if (isCard(id)) { lid += t; cards++; } else { sum += t; n++; } if (!f.on || f.t < 0.97) all = 0;
    }
    this.lid = cards ? smooth(lid / cards) : 0; this.cover = n ? clamp((sum / n) * 1.7, 0, 1) : 0;
    if (all && !this.wrapped) { this.wrapped = true; this.pop = 1; this.liveT = 0; } if (!all) this.wrapped = false;
    const boxed = !p.crate || g.contained, un = 0.12 + 0.88 * easeOutBack(this.open, 0.9), hot = h.side || this.hover;
    for (const [id, q] of Object.entries(p.panels)) {
      const node = q.root ?? q.pivot, prev = Object.keys(p.panels).filter((k) => paper(k) && !p.panels[k].late), ready = paper(id) ? boxed && (!q.late || p.crate || q instanceof Twist || prev.every((k) => T[k] > 0.9)) : true;
      this.fresh[id] = clamp((this.fresh[id] || 0) + (ready ? dt / 0.3 : -dt * 9), 0, 1); node.visible = this.fresh[id] > 0.01 && on;
      if (node.visible) { const grow = q.late && !(q instanceof Twist) ? 0.1 + 0.9 * easeOutBack(this.fresh[id], 0.7) : un; q.shape(T[id], T[id] > 0.02 ? 1 : grow, this.t * 2 + id.charCodeAt(id.length - 1), T[id] < 0.9 ? wind * 0.5 * Math.sin(this.t * 24 + id.length) : 0); }
      const can = open.includes(id) && !st.torn[id] && on && st.block <= 0, m = q.edge.material, goal = !can ? 0 : hot === id ? 0.95 : h.side || this.hover ? 0.12 : 0.28 + 0.24 * Math.sin(this.t * 4.5) * hint; m.opacity = damp(m.opacity, goal, 16, dt); q.edge.visible = m.opacity > 0.02; m.color.set(hot === id ? '#fff0b8' : '#ffb03a');
      // tears
      const torn = st.torn[id]; if (torn && !this.tears[id]) { this.tears[id] = tear(p.root); } if (this.tears[id]) { const o = this.tears[id]; o.visible = !!torn; if (torn) { const row = Math.round(q.rows * 0.55), col = (q.cols.length - 1) >> 1; q.point(row, col, T[id], o.position); q.point(row + 1, col, T[id], A).sub(o.position); const side = q.point(row, Math.max(0, col - 1), T[id], new THREE.Vector3()).sub(o.position), nn = A.cross(side).normalize(); if (nn.dot(new THREE.Vector3(0, 0.6, 1)) < 0) nn.negate(); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nn); o.position.addScaledVector(nn, 0.02); } }
    }
    this.sign(this.liveT + dt);
    p.base.visible = !p.crate && p.wrap !== 'roll' && this.open > 0.02; p.core.visible = this.wrapped; if (p.crate) p.crate.g.visible = true;
    // tape: laid strips, the one being pulled, and one on its way down
    const k = st.taping ? Math.max(st.tapeT, h.tape) : h.tape; p.tapes.forEach((m, i) => (i < st.tapes ? m.grow(1) : i === st.tapes && (stage === 'tape' || st.taping) ? m.grow(Math.min(1, k), !!h.from && !st.taping) : m.grow(0)));
    const b = st.bowed ? 1 : st.bowing ? st.bowT : 0; p.ribbons.forEach((r, i) => r.grow(clamp(b * 2.4 - i * 0.4, 0, 1))); p.bow.visible = b > 0.02; p.bow.scale.setScalar(1.05 * Math.max(0.01, easeOutBack(clamp(b * 1.3, 0, 1), 3)));
    this.pop = Math.max(0, this.pop - dt * 3.2); this.shiver -= dt; if (this.shiver < -2.4 - (g.uid % 5) * 0.4) this.shiver = 0.45; this.shake = Math.max(0, this.shake - dt * 1.7);
    // the box and its contents disagree: it climbs up to look over the edge, higher the angrier it gets
    const climb = p.crate && !g.contained ? (1 - this.lid) * (g.secured ? 0.1 : 0.12 + clamp(st.rage, 0, 1) * 0.26 + Math.max(0, Math.sin(this.t * 7)) * 0.07 * st.rage) * this.dim.h : 0; this.rise = damp(this.rise, climb, 12, dt);
    if (p.crate) { const mad = !g.secured && !g.contained ? clamp((st.rage - 0.5) / 0.08, 0, 1) : 0, c = p.crate; this.clawT = damp(this.clawT, mad, 14, dt); c.claws.visible = this.clawT > 0.03; if (c.claws.visible) c.paws.forEach((o, i) => { o.scale.setScalar(Math.max(0.01, this.clawT * 1.7)); const arm = o.children.find((m) => m.userData.arm); arm.position.z = -0.12 + Math.abs(Math.sin(this.t * 11 + i * 1.7)) * 0.16; arm.rotation.z = Math.sin(this.t * 13 + i) * 0.5; }); if (!g.secured && !g.contained) this.shake = Math.max(this.shake, st.rage * 0.5); }
    const q = Math.sin(this.pop * Math.PI) * 0.07, murmur = this.wrapped && this.shiver > 0 && !this.drag ? Math.sin(this.t * 38) * 0.02 : 0, r = Math.sin(this.t * 47) * 0.045 * this.shake + murmur + (st.block > 0 ? Math.sin(this.t * 60) * 0.04 * st.block : 0);
    this.pkg.scale.set(1 + q, 1 - q * 1.2, 1 + q); this.pkg.rotation.y = r; const goal = this.drag || { x: 0, z: 0, y: 0 }, P = this.pkg.position, sp = this.drag ? 30 : 11; const ox = P.x, oz = P.z;
    P.x = damp(P.x, goal.x, sp, dt); P.z = damp(P.z, goal.z, sp, dt); P.y = damp(P.y, goal.y + Math.abs(r) * 0.4, 16, dt); this.pkg.rotation.z = damp(this.pkg.rotation.z, clamp((ox - P.x) * 5, -0.4, 0.4), 10, dt) + murmur * 0.5; this.pkg.rotation.x = damp(this.pkg.rotation.x, clamp((P.z - oz) * 5, -0.4, 0.4), 10, dt);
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
    if (k >= 1) { p.removeFromParent(); this.done?.(); return true; }
    return false;
  }
}
