// People. One small library of poses for every Meshy humanoid in the workshop, whatever its size or number of bones.
//   legs   the model's own Walking clip, sampled once per model and shared; its phase follows the distance really covered
//   arms   two-bone reach: a pose names where the hands go (in arm lengths from the shoulder), a job names a real point in the room
//   rest   breathing, weight, glances; every actor has its own seed, so copies never move together
import * as THREE from 'three';
import { model, instance } from './assets.js';
import { group, blob } from './kit.js';
import { clamp, damp, smooth, lerp } from '../core/util.js';

const FRAMES = 24, UP = new THREE.Vector3(0, 1, 0), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), h = V(), q = Q(), q2 = Q(), q3 = Q(), eul = new THREE.Euler(), BASIS = new THREE.Matrix4();
const short = (n) => n.replace(/^mixamorig[:_]?/, ''), SIDES = ['Left', 'Right'];
const bonesOf = (root) => { const o = {}; root.traverse((x) => { if (x.isBone) o[short(x.name)] = x; }); return o; };

/** The walking clip as plain numbers: every bone's rotation, the hips' offset, and how fast the standing foot slides back. */
const walks = new Map();
function walkOf(id) {
  if (walks.has(id)) return walks.get(id);
  const m = model(id), root = instance(id).root; root.updateMatrixWorld(true); const B = bonesOf(root), names = Object.keys(B), rest = {}, world = {};
  for (const n of names) { rest[n] = B[n].quaternion.clone(); world[n] = B[n].getWorldQuaternion(Q()); }
  const hip0 = B.Hips.position.clone(), foot0 = SIDES.map((s) => B[`${s}Foot`].getWorldPosition(V()).y), clip = m.clips.find((x) => x.name === 'Walking'), mixer = new THREE.AnimationMixer(root), quats = {}, hips = [], feet = [];
  for (const n of names) quats[n] = []; mixer.clipAction(clip).play();
  for (let i = 0; i < FRAMES; i++) { mixer.setTime((clip.duration * i) / FRAMES); root.updateMatrixWorld(true); for (const n of names) quats[n].push(B[n].quaternion.clone()); hips.push(B.Hips.position.clone().sub(hip0)); feet.push(SIDES.map((s) => B[`${s}Foot`].getWorldPosition(V()))); }
  // the lower foot is the one carrying weight: its speed relative to the body is the walking speed of this clip
  let way = 0, n = 0; for (let i = 0; i < FRAMES; i++) { const j = (i + 1) % FRAMES, s = feet[i][0].y < feet[i][1].y ? 0 : 1, s2 = feet[j][0].y < feet[j][1].y ? 0 : 1; if (s === s2) { way += feet[i][s].z - feet[j][s].z; n++; } }
  const w = { names, rest, world, quats, hips, hip0, foot0, stride: (way / n) * FRAMES, height: m.size.y }; walks.set(id, w); return w;
}

/** Hue-shifts only the saturated reds and greens of the clothes; skin, hair, leather and wood stay what they are. */
function dye(root, red, green) {
  root.traverse((m) => {
    if (!m.isMesh) return; const mat = (m.material = m.material.clone()), u = { dyeR: { value: new THREE.Color(red || '#fff') }, dyeG: { value: new THREE.Color(green || '#fff') }, dyeK: { value: new THREE.Vector2(red ? 1 : 0, green ? 1 : 0) } };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.fragmentShader = `uniform vec3 dyeR, dyeG; uniform vec2 dyeK;\n${s.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 t = diffuseColor.rgb; float hi = max(t.r, max(t.g, t.b)), sat = (hi - min(t.r, min(t.g, t.b))) / max(hi, .001);
          float r = smoothstep(.72, .86, sat) * smoothstep(.16, .04, abs(t.g - t.b) / max(hi, .001)) * step(t.g, t.r) * dyeK.x, g = smoothstep(.02, .14, (t.g - t.r) / max(hi, .001)) * step(t.b, t.g) * dyeK.y;
          diffuseColor.rgb = mix(mix(t, dyeR * hi * 1.15, r), dyeG * hi * 1.5, g); }`);
    };
    mat.customProgramCacheKey = () => 'dye';
  });
}

// ---- poses: hands in arm lengths from their own shoulder [outward, up, forward], head [turn, nod], body [lean, turn]
const wave = (t, s, k = 1) => Math.sin(t * s) * k;
export const POSES = {
  rest: (t) => ({ L: [0.2, -0.95, 0.1 + wave(t, 0.9, 0.02)], R: [0.2, -0.95, 0.1 + wave(t + 2, 0.8, 0.02)] }),
  hips: () => ({ L: [0.18, -0.68, 0.18], R: [0.18, -0.68, 0.18], out: 1 }),
  behind: () => ({ L: [-0.1, -0.86, -0.3], R: [-0.1, -0.86, -0.3], out: 1 }),
  crossed: (t) => ({ L: [-0.34, -0.5, 0.56], R: [-0.34, -0.4, 0.6], out: 1, head: [wave(t, 0.5, 0.12), 0.04] }),
  board: (t) => ({ L: [-0.16, -0.42, 0.66], R: [0.2, -0.95, 0.1], head: [0.06, 0.06] }),
  read: (t) => ({ L: [-0.2, -0.38, 0.62], R: [0.02, -0.6, 0.5], head: [0.14 + wave(t, 1.1, 0.06), 0.4 + wave(t, 0.7, 0.05)], body: [0.05, 0] }),
  write: (t) => ({ L: [-0.2, -0.42, 0.62], R: [-0.24 + wave(t, 13, 0.03), -0.36 + wave(t, 9, 0.025), 0.7], head: [0.14, 0.42], body: [0.05, 0] }),
  watch: (t) => ({ L: [0.2, -0.95, 0.1], R: [-0.12, -0.34, 0.6], head: [-0.16, 0.42 + wave(t, 1.4, 0.03)] }),
  belt: (t) => ({ L: [-0.3, -0.72 + wave(t, 7, 0.05), 0.5], R: [-0.3, -0.72 + wave(t, 7, 0.05), 0.5], out: 1, head: [0, 0.4], body: [-0.05, wave(t, 7, 0.04)] }),
  sip: (t) => { const k = smooth(clamp(Math.sin(t * 1.5) * 1.6, 0, 1)); return { L: [0.2, -0.95, 0.1], R: [lerp(-0.1, -0.42, k), lerp(-0.35, 0.16, k), lerp(0.68, 0.62, k)], out: 0.6, head: [0, -0.22 * k] }; },
  sigh: (t) => ({ L: [0.22, -0.97, 0.05], R: [0.22, -0.97, 0.05], head: [0, 0.34], body: [0.1, 0] }),
  shake: (t) => ({ L: [0.18, -0.68, 0.18], R: [0.18, -0.68, 0.18], out: 1, head: [wave(t, 6.5, 0.36), 0.16] }),
  nod: (t) => ({ L: [0.2, -0.95, 0.1], R: [0.2, -0.95, 0.1], head: [0, 0.14 + wave(t, 7, 0.2)] }),
  point: () => ({ L: [0.18, -0.68, 0.18], R: [0.1, 0.02, 0.98] }),
  thumb: (t) => ({ L: [0.18, -0.68, 0.18], R: [0.22, 0.02 + Math.abs(wave(t, 4, 0.05)), 0.82], head: [0, 0.04 + wave(t, 4, 0.08)], fist: 1 }),
  cheer: (t) => ({ L: [0.34, 0.82 + wave(t, 9, 0.12), 0.24], R: [0.34, 0.82 + wave(t + 0.35, 9, 0.12), 0.24], head: [wave(t, 4.5, 0.1), -0.16], hop: Math.abs(Math.sin(t * 4.5)) }),
  clap: (t) => { const k = Math.abs(Math.sin(t * 8)); return { L: [-0.36 + k * 0.3, -0.2, 0.72], R: [-0.36 + k * 0.3, -0.2, 0.72], head: [0, 0.02], hop: Math.abs(Math.sin(t * 4)) * 0.3 }; },
  startled: (t) => ({ L: [0.5, 0.12, 0.6], R: [0.5, 0.12, 0.6], head: [wave(t, 10, 0.05), -0.1], body: [-0.14, 0] }),
  face: () => ({ L: [0.2, -0.95, 0.1], R: [-0.32, 0.4, 0.42], out: 0.8, head: [0, 0.34], body: [0.06, 0] }),
  wrap: (t) => { const k = Math.sin(t * 3.1), j = Math.sin(t * 3.1 + 1.4); return { L: [-0.1 + k * 0.2, -0.5 + Math.max(0, j) * 0.18, 0.78], R: [-0.1 - k * 0.2, -0.5 + Math.max(0, -j) * 0.18, 0.78], head: [k * 0.08, 0.42], body: [0.14, k * 0.05] }; },
  lever: (t) => ({ L: [0.18, -0.68, 0.18], R: [0.05, -0.12, 0.92], head: [0, 0.1], body: [0.08, 0] }),
};

export class Actor {
  /** height in world units; girth pushes the hands clear of a belly; dyes recolour the clothes */
  constructor(parent, id, { height, girth = 0, red, green, seed = Math.random() * 40, pace = 1, floor = 0 } = {}) {
    this.id = id; this.seed = seed; this.pace = pace; this.girth = girth; this.k = height / model(id).size.y; this.height = height; this.w = walkOf(id);
    this.root = group(parent); this.root.name = `actor:${id}`; this.lift = group(this.root); this.body = instance(id).root; this.body.scale.multiplyScalar(this.k); this.lift.add(this.body); this.body.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
    if (red || green) dye(this.body, red, green);
    this.shade = blob(this.root, height * 0.27, 0.6); this.shade.position.y = 0.015; this.B = bonesOf(this.body); this.now = { L: V(), R: V(), wL: 0, wR: 0, hx: 0, hy: 0, lean: 0, turn: 0, out: 0, hop: 0, walk: 0 }; this.root.updateMatrixWorld(true);
    this.arm = {}; for (const [k, s] of [['L', 'Left'], ['R', 'Right']]) { const [A, E, H] = ['Arm', 'ForeArm', 'Hand'].map((x) => this.B[s + x]); this.arm[k] = { A, E, H, side: k === 'L' ? 1 : -1, l1: A.getWorldPosition(a).distanceTo(E.getWorldPosition(b)), l2: b.distanceTo(H.getWorldPosition(c)) }; this.arm[k].len = this.arm[k].l1 + this.arm[k].l2; }
    this.t = seed; this.ph = (seed * 0.37) % 1; this.yaw = 0; this.v = 0; this.pose = 'rest'; this.poseT = 0; this.reach = { L: null, R: null }; this.props = []; this.script = null; this.looking = null; this.glance = 0; this.glanceT = 2; this.root.position.y = floor; this.snap = true;
  }
  get x() { return this.root.position.x; } get z() { return this.root.position.z; }
  at(x, z, yaw = this.yaw, y = this.root.position.y) { this.root.position.set(x, y, z); this.yaw = this.goal = yaw; this.v = 0; this.snap = true; return this; }
  strike(name) { if (this.pose !== name) { this.pose = name; this.poseT = 0; } return this; }

  // ------------------------------------------------------------ steps for scripts (generators: one resume per frame)
  *wait(s) { while (s > 0) s -= yield; }
  *act(name, s) { this.strike(name); yield* this.wait(s); this.strike('rest'); }
  *turn(yaw) { this.goal = yaw; let t = 0; while (Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))) > 0.06 && t < 3) t += yield; }
  face(x, z) { return this.turn(Math.atan2(x - this.x, z - this.z)); }
  /** Turns to each corner first, then walks there; speeds up and slows down. */
  *go(points, { speed = 0.95, yaw, y } = {}) {
    speed *= this.pace; const p = this.root.position;
    for (let i = 0; i < points.length; i++) {
      const [x, z, py = p.y] = points[i], y0 = p.y, all = Math.hypot(x - p.x, z - p.z); if (all < 0.03) continue; const dir = Math.atan2(x - p.x, z - p.z); if (Math.abs(Math.atan2(Math.sin(dir - this.yaw), Math.cos(dir - this.yaw))) > 0.7) { this.v = 0; yield* this.turn(dir); } this.goal = dir;
      for (;;) {
        const dt = yield, left = Math.hypot(x - p.x, z - p.z); if (left < 0.015) break; if (this.waits(x - p.x, z - p.z, left, dt)) continue; const last = i === points.length - 1, want = Math.min(speed, last ? 0.16 + left * 3 : speed); this.v += clamp(want - this.v, -dt * 6, dt * 3); const s = Math.min(left, this.v * dt);
        p.x += ((x - p.x) / left) * s; p.z += ((z - p.z) / left) * s; p.y = lerp(py, y0, clamp(left / all, 0, 1)); this.moved = s; if (left - s < 0.015) { p.x = x; p.z = z; p.y = py; break; }
      }
    }
    this.v = 0; if (yaw !== undefined) yield* this.turn(yaw);
  }
  /** Somebody in the way: stand still and let them pass. Whoever is already waiting for me has the longer patience, so two never wait for each other. */
  waits(dx, dz, left, dt) {
    let hit = false; for (const o of this.others || []) { if (o === this || o.off || !o.root.visible || Math.abs(o.root.position.y - this.root.position.y) > 0.9) continue; const ox = o.x - this.x, oz = o.z - this.z, d = Math.hypot(ox, oz), room = (this.r || 0.34) + (o.r || 0.34) + 0.12; if (d < room && (ox * dx + oz * dz) / (d * left) > 0.35 && d < room + left && !(o.patience > 0 && o.waitFor === this)) { hit = true; this.waitFor = o; } }
    if (!hit) { this.patience = 0; return false; } this.patience = (this.patience || 0) + dt; this.v = 0; return this.patience < 6;
  }
  /** Both hands go to the sides of something at a world point, bending toward it. */
  *hands(point, half, s = 0.45) { this.reach.both = { p: point, half }; yield* this.wait(s); }
  release() { this.reach.both = this.reach.L = this.reach.R = null; }
  /** Picks up `obj` (origin at its base): hands arrive first, then it moves with them. */
  *take(obj, size) { yield* this.hands(() => obj.getWorldPosition(f).add(e.set(0, size.y * 0.5, 0)), size.x / 2); this.carry(obj, size); yield* this.wait(0.35); }
  carry(obj, size) {
    this.root.updateWorldMatrix(true, false); obj.updateWorldMatrix(true, false); this.root.attach(obj); this.load = { obj, size, t: 0, from: obj.position.clone(), q: obj.quaternion.clone() }; this.release();
  }
  /** Sets the load down with its base at a world point, then lets go. */
  *put(parent, x, y, z, ry = 0) {
    const l = this.load; if (!l) return null; l.to = V().set(x, y, z); l.t = 0; l.from = l.obj.position.clone(); let t = 0; while (t < 0.55) t += yield; l.obj.removeFromParent(); parent.add(l.obj); parent.updateWorldMatrix(true, false); l.obj.position.copy(parent.worldToLocal(l.to)); l.obj.quaternion.setFromAxisAngle(UP, ry); this.load = null; yield* this.wait(0.25); return l.obj;
  }
  drop() { const o = this.load?.obj; this.load = null; this.release(); o?.removeFromParent(); return o; }
  /** Something small in one hand. place: where it sits seen from the hand, tilt: how it is turned relative to the body. */
  hold(hand, obj, place = [0, 0, 0], tilt = [0, 0, 0]) { this.props = this.props.filter((p) => { if (p.hand === hand) p.obj.removeFromParent(); return p.hand !== hand; }); if (hand === 'L') this.clip = obj?.userData.clipboard ? obj : null; else this.pen = obj?.userData.pencil ? obj : null; if (obj) { this.root.add(obj); obj.rotation.set(...tilt); this.props.push({ hand, obj, place }); } return this; }

  update(dt) {
    this.t += dt; this.poseT += dt; this.moved = 0;
    const now = this.script; if (now && now.next(dt).done && this.script === now) this.script = null;   // a script may hand over to another as it ends
    const n = this.now, sn = this.snap, to = (v, g, k) => (sn ? g : damp(v, g, k, dt)), diff = Math.atan2(Math.sin((this.goal ?? this.yaw) - this.yaw), Math.cos((this.goal ?? this.yaw) - this.yaw)), spin = clamp(diff * 6, -3.6, 3.6) * dt;
    this.yaw += Math.abs(spin) > Math.abs(diff) ? diff : spin; this.root.rotation.y = this.yaw;
    const turning = Math.abs(diff) > 0.12 && !this.moved, w = this.w, speed = this.moved / Math.max(dt, 1e-4); n.walk = to(n.walk, this.moved > 0 ? 1 : turning ? 0.45 : 0, 9);
    this.ph = (this.ph + (this.moved / (w.stride * this.k)) + (turning ? dt * 0.9 : 0)) % 1;
    // legs and torso: standing blended with the walk
    const fr = this.ph * FRAMES, i0 = Math.floor(fr) % FRAMES, i1 = (i0 + 1) % FRAMES, k = fr % 1, W = smooth(clamp(n.walk, 0, 1));
    for (const name of w.names) { const o = this.B[name], z = w.quats[name]; if (W < 0.002) o.quaternion.copy(w.rest[name]); else { q.copy(z[i0]).slerp(z[i1], k); o.quaternion.copy(w.rest[name]).slerp(q, W); } }
    a.copy(w.hips[i0]).lerp(w.hips[i1], k).multiplyScalar(W); this.B.Hips.position.copy(w.hip0).add(a);
    // what the upper body is doing
    const P = POSES[this.pose](this.poseT, this), br = Math.sin(this.t * 1.7) * 0.5 + 0.5; let gx = 0, gy = 0;
    this.glanceT -= dt; if (this.glanceT < 0) { this.glanceT = 1.4 + ((this.t * 7.3) % 3.2); this.glance = Math.abs(this.glance) > 0.05 ? 0 : (Math.sin(this.t * 91) > 0 ? 1 : -1) * (0.25 + ((this.t * 3.1) % 0.4)); }
    if (this.looking) { d.copy(typeof this.looking === 'function' ? this.looking() : this.looking); this.root.worldToLocal(d); const y0 = this.height * 0.8; gx = clamp(Math.atan2(d.x, d.z), -1.1, 1.1); gy = clamp(-Math.atan2(d.y - y0, Math.hypot(d.x, d.z)), -0.5, 0.6); } else { gx = this.glance * (P.head ? 0.3 : 1) + (P.head?.[0] || 0); gy = P.head?.[1] || 0; }
    const both = this.reach.both, load = this.load; let bend = P.body?.[0] || 0; if (both) { h.copy(both.p()); this.root.worldToLocal(h); const sh = this.height * 0.6; bend = clamp((sh - h.y) * 0.32 / this.height * 2 + (h.z - this.height * 0.22) * 0.55, 0, 0.6); }
    if (load?.to) { h.copy(load.to); this.root.worldToLocal(h); bend = clamp((this.height * 0.5 - h.y) * 0.5, 0, 0.45) * smooth(clamp(load.t / 0.5, 0, 1)); }
    n.hx = to(n.hx, gx, 6); n.hy = to(n.hy, gy, 6); n.lean = to(n.lean, bend + (this.v > 1.6 ? 0.1 : 0), 7); n.turn = to(n.turn, P.body?.[1] || 0, 8); n.hop = to(n.hop, this.moved ? 0 : P.hop || 0, 14); n.out = to(n.out, P.out || 0, 8);
    const twist = (name, x, y, z = 0) => { const o = this.B[name]; if (!o) return; q3.setFromEuler(eul.set(x, y, z)); q.copy(w.world[name]).invert().multiply(q3).multiply(w.world[name]); o.quaternion.multiply(q); };
    const sway = Math.sin(this.t * 0.62 + this.seed) * 0.018 * (1 - W); if (this.B.Spine) { twist('Spine', n.lean * 0.5, n.turn * 0.5, sway); twist('Spine1', n.lean * 0.3 - br * 0.012, 0); }
    twist('Spine2', (this.B.Spine ? 0.2 : 0.8) * n.lean - br * 0.02, n.turn * 0.5 + n.hx * 0.16, this.B.Spine ? 0 : sway); const nk = this.B.Head ? 0.4 : 1; twist('Neck', n.hy * nk - n.lean * 0.3, n.hx * 0.84 * nk); if (this.B.Head) twist('Head', n.hy * 0.6 - n.lean * 0.3, n.hx * 0.5);
    this.lift.position.y = 0; this.root.updateMatrixWorld(true);
    // whichever foot is lower stands on the ground, then the joy on top of it
    let low = 1e9; SIDES.forEach((s, i) => { low = Math.min(low, (this.B[`${s}Foot`].getWorldPosition(a).y - this.root.position.y) / this.k - w.foot0[i]); }); const hop = n.hop * 0.1 * this.height; this.lift.position.y = -low * this.k + hop; this.shade.material.opacity = 0.6 - n.hop * 0.2; this.root.updateMatrixWorld(true);
    // arms
    if (load) { load.t += dt; const s = load.size, g = smooth(clamp(load.t / 0.45, 0, 1)), o = load.obj; if (load.to) { h.copy(load.to); this.root.worldToLocal(h); } else h.set(0, this.height * 0.36 - s.y * 0.2 + br * 0.008 + this.lift.position.y * 0.6, this.height * (0.17 + this.girth * 0.3) + s.z * 0.5); o.position.lerpVectors(load.from, h, g); if (!load.to) o.quaternion.copy(load.q).slerp(q2.identity(), g); }
    for (const key of ['L', 'R']) {
      const m = this.arm[key]; let want = 1; m.A.getWorldPosition(a);
      if (load || both) { if (load) { b.copy(load.obj.position); b.y += load.size.y * 0.42; b.x += m.side * (load.size.x * 0.5 + 0.02 * this.height); this.root.localToWorld(b); } else { b.copy(both.p()); this.root.worldToLocal(b); b.x += m.side * (both.half + 0.02 * this.height); this.root.localToWorld(b); } this.root.worldToLocal(b); this.root.worldToLocal(a); b.sub(a); }
      else { const p = this.reach[key]; if (p) { b.copy(p()); this.root.worldToLocal(b); this.root.worldToLocal(a); b.sub(a); } else { const r = P[key]; b.set(r[0] * m.side, r[1], r[2] + (r[1] > -0.9 && r[2] > 0.3 ? this.girth : 0)).multiplyScalar(m.len); if (this.pose === 'rest') want = 1 - W * 0.95; } }
      if (!load && !both && this.clip) {
        // whoever has a clipboard keeps it up in front of him, whatever else he does; the pencil hand follows the line being written
        if (key === 'L') { want = 1; this.penK = to(this.penK ?? 0, this.pose === 'write' ? 1 : 0, 6); b.set(-0.06, lerp(-0.3, -0.52, this.penK) + br * 0.006, 0.6 + this.girth).multiplyScalar(m.len); }
        else if (this.pen && this.pose === 'write') { want = 1; this.root.worldToLocal(this.onPaper(h)); this.palm(m, c); this.root.worldToLocal(c); this.root.worldToLocal(e.copy(m.H.getWorldPosition(e))); b.copy(h).add(d.set(-0.3, 0.62, -0.72).multiplyScalar(0.16)).sub(c.sub(e)); a.copy(m.A.getWorldPosition(a)); this.root.worldToLocal(a); b.sub(a); }
        else if (this.pen && this.pose === 'shake') { want = 1; b.set(0.04 + Math.sin(this.poseT * 6.5 + 1) * 0.1, -0.12, 0.72 + this.girth * 0.4).multiplyScalar(m.len); }
      }
      const cur = n[key]; if (sn) cur.copy(b); else { const j = 1 - Math.exp(-(load || both ? 16 : 9) * dt); cur.lerp(b, j); } n[`w${key}`] = to(n[`w${key}`], want, 9); this.bendArm(m, cur, n[`w${key}`], load || both ? 0.25 : 0.12 + n.out * 0.9); if (key === 'L' && this.clip) this.steady();
    }
    for (const p of this.props) { if (p.obj === this.clip) continue; if (p.obj === this.pen) { this.grasp(p.obj); continue; } this.arm[p.hand].H.getWorldPosition(a); this.root.worldToLocal(a); p.obj.position.set(a.x + p.place[0], a.y + p.place[1], a.z + p.place[2]); }
    this.snap = false;
  }
  /** Middle of the closed hand, in the world: the hand bone itself is the wrist. */
  palm(m, out) { m.H.getWorldPosition(out); m.E.getWorldPosition(f); f.subVectors(out, f).normalize(); return out.addScaledVector(f, this.height * 0.062); }
  /** The clipboard sits in the left hand by its lower corner, and its page is always turned to the eyes of whoever holds it. */
  steady() {
    const o = this.clip, k = o.scale.x; this.palm(this.arm.L, c); this.root.worldToLocal(c); d.set(0, this.height * 0.83, this.height * 0.05).sub(c); d.y *= lerp(0.42, 0.85, this.penK || 0); d.x = -0.12; d.normalize(); e.crossVectors(UP, d).normalize(); h.crossVectors(d, e); o.quaternion.setFromRotationMatrix(BASIS.makeBasis(e, h, d)); o.position.copy(c).sub(f.set(-0.15, -0.13, -0.035).multiplyScalar(k).applyQuaternion(o.quaternion));
  }
  /** Where the pencil's tip is: short words along a line, then back for the next one. */
  onPaper(out) { const t = this.poseT * 0.5, line = Math.floor(t) % 4, u = t % 1, w = Math.min(1, u / 0.86), lift = u > 0.86 ? 0.025 : 0; return this.clip.localToWorld(out.set(lerp(lift ? 0.11 : -0.1, 0.11, lift ? 1 - (u - 0.86) / 0.14 : w) + (lift ? 0 : Math.sin(this.poseT * 17) * 0.007), 0.06 - line * 0.07 + (lift ? 0 : Math.sin(this.poseT * 23) * 0.012), 0.03 + lift)); }
  /** A pencil held between the fingers: on the page while writing, pointing ahead otherwise. */
  grasp(o) {
    this.palm(this.arm.R, c); this.root.worldToLocal(c); this.root.updateWorldMatrix(true, false); const on = this.pose === 'write' && this.clip; d.set(-0.12, 0.72, -0.68); if (on) { this.root.worldToLocal(this.onPaper(h)); e.subVectors(c, h); d.lerp(e.normalize(), this.penK); } o.quaternion.setFromUnitVectors(UP, d.normalize()); o.position.copy(c).addScaledVector(d, on ? 0.152 - clamp(c.distanceTo(h), 0.1, 0.24) : 0.03);
  }
  /** Analytic two-bone reach to an offset from the shoulder (in the actor's own frame), elbow kept down and outward. */
  bendArm(m, off, wt, out) {
    if (wt < 0.01) return; const S = m.A.getWorldPosition(a), E = m.E.getWorldPosition(b), H = m.H.getWorldPosition(c), T = d.copy(off); q3.copy(this.root.quaternion); T.applyQuaternion(q3).add(S).lerp(H, 1 - wt); const dir = T.sub(S), len = clamp(dir.length(), Math.abs(m.l1 - m.l2) + 0.01, m.len * 0.998); dir.normalize();
    const along = (m.l1 ** 2 - m.l2 ** 2 + len ** 2) / (2 * len), up = Math.sqrt(Math.max(0, m.l1 ** 2 - along ** 2)); e.set(m.side * (0.25 + out), -0.75, -0.55).applyQuaternion(q3); e.addScaledVector(dir, -e.dot(dir)).normalize();
    f.copy(S).addScaledVector(dir, along).addScaledVector(e, up); h.copy(S).addScaledVector(dir, len);                    // elbow and hand
    this.aim(m.A, E.sub(S), f.clone().sub(S)); m.A.updateMatrixWorld(true); m.E.getWorldPosition(b); m.H.getWorldPosition(c); this.aim(m.E, c.sub(b), h.sub(b)); m.E.updateMatrixWorld(true);
  }
  aim(bone, from, to) { q.setFromUnitVectors(from.normalize(), to.normalize()); bone.getWorldQuaternion(q2); q.multiply(q2); bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(q2.multiply(q)); }
}

