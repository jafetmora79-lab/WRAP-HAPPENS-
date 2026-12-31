// Animal motion. Two of the imported models carry a usable skeleton (cat, hedgehog), the goose also has walk and run clips, the
// rest are one static mesh: those get a few generated bones whose weights come from soft masks in the model's own box.
// A pose is a set of target angles per bone (about the model's axes: +x nods forward, +y turns left, +z leans to its right).
// Targets are chased with a spring-free damp, so every change of activity blends.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';

const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max;
/** Generated bones: pivot and mask in box units (x, z -0.5..0.5; y 0..1). Later bones win where masks overlap. */
export const AUTO = {
  crab: [
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => ({ name: `leg${s < 0 ? 'R' : 'L'}${i}`, at: [s * 0.2, 0.36, 0.24 - i * 0.16], w: (x, y, z) => sm(0.14, 0.27, x * s) * (1 - sm(0.36, 0.46, y)) * sm(0.42 - i * 0.24 - 0.2, 0.42 - i * 0.24 - 0.12, z + (i > 2 ? 1 : 0)) * (i ? 1 - sm(0.42 - i * 0.24 + 0.04, 0.42 - i * 0.24 + 0.12, z) : 1) }))),
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'clawR' : 'clawL', at: [s * 0.27, 0.46, 0], w: (x, y) => sm(0.21, 0.3, x * s) * sm(0.5, 0.6, y) })),
    { name: 'eyes', at: [0, 0.55, 0.05], w: (x, y) => (1 - sm(0.17, 0.21, abs(x))) * sm(0.6, 0.68, y) },
  ],
  frog: [
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'hindR' : 'hindL', at: [s * 0.24, 0.3, -0.2], w: (x, y, z) => sm(0.2, 0.32, x * s) * (1 - sm(0.12, 0.24, z)) * (1 - sm(0.52, 0.66, y)) })),
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'foreR' : 'foreL', at: [s * 0.17, 0.36, 0.2], w: (x, y, z) => sm(0.13, 0.21, x * s) * sm(0.12, 0.24, z) * (1 - sm(0.32, 0.44, y)) })),
    { name: 'head', at: [0, 0.52, 0.05], w: (x, y, z) => sm(0.5, 0.68, y + z * 0.35) * sm(-0.05, 0.16, z) },
  ],
  raccoon: [
    { name: 'tail', at: [0.24, 0.16, -0.2], w: (x, y, z) => sm(0.27, 0.36, x + max(0, -z) * 0.1) * (1 - sm(0.42, 0.5, y)) },
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'footR' : 'footL', at: [s * 0.14 - 0.08, 0.1, 0], w: (x, y, z) => sm(0, 0.05, (x + 0.08) * s) * (1 - sm(0.07, 0.13, y)) * sm(-0.05, 0.1, z) * (1 - sm(0.12, 0.19, x)) })),
    { name: 'head', at: [-0.08, 0.64, 0], w: (x, y) => sm(0.6, 0.69, y) },
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'armR' : 'armL', at: [s * 0.2 - 0.09, 0.54, 0.05], w: (x, y, z) => sm(0.0, 0.05, (x + 0.09) * s) * sm(0.4, 0.46, y) * (1 - sm(0.58, 0.63, y)) * sm(0.12, 0.24, z + abs(x + 0.09) * 0.25) })),
  ],
  pufferfish: [
    { name: 'tail', at: [0.05, 0.5, -0.36], w: (x, y, z) => sm(0.34, 0.41, -z) },
    ...[-1, 1].map((s) => ({ name: s < 0 ? 'finR' : 'finL', at: [s * 0.36, 0.5, 0.05], w: (x, y, z) => sm(0.4, 0.45, x * s) * (1 - sm(0.22, 0.3, abs(y - 0.5))) * sm(-0.25, -0.1, z) })),
  ],
};
/** Turns a static normalised model into a skinned one. size: its bounding box; standing on y = 0, centred. */
export function autoRig(root, size, spec) {
  root.updateMatrixWorld(true); let src; root.traverse((m) => { if (m.isMesh) src = m; }); if (!src) return null;
  const inv = root.matrixWorld.clone().invert().multiply(src.matrixWorld), g = src.geometry.clone(), n = g.attributes.position.count, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(inv), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(inv); v.toArray(pos, i * 3); const x = v.x / size.x, y = v.y / size.y, z = v.z / size.z; let left = 1; const w = [];
    for (let k = spec.length - 1; k >= 0 && left > 0.001; k--) { const q = spec[k].w(x, y, z) * left; if (q > 0.004) { w.push([k + 1, q]); left -= q; } } w.push([0, left]); w.sort((a, b) => b[1] - a[1]); const sum = w.slice(0, 4).reduce((a, b) => a + b[1], 0); w.slice(0, 4).forEach(([k, q], j) => { si[i * 4 + j] = k; sw[i * 4 + j] = q / sum; });
    if (g.attributes.normal) v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const body = new THREE.Bone(); body.name = 'body'; const bones = [body, ...spec.map((s) => { const b = new THREE.Bone(); b.name = s.name; b.position.set(s.at[0] * size.x, s.at[1] * size.y, s.at[2] * size.z); body.add(b); return b; })];
  const mesh = new THREE.SkinnedMesh(g, src.material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; const out = new THREE.Group(); out.add(body, mesh); out.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); return out;
}

const Q = new THREE.Quaternion(), E = new THREE.Euler(), W = new THREE.Vector3();
export class Rig {
  constructor(id, root) {
    this.id = id; this.root = root; this.bones = {}; this.now = {}; this.lift = 0; this.ph = 0; root.updateMatrixWorld(true); const inv = root.getWorldQuaternion(new THREE.Quaternion()).invert(); this.unit = root.children[0]?.isBone ? 1 : root.scale.y;
    root.traverse((b) => { if (b.isBone) { const w = inv.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())); this.bones[b.name.replace(/[.:]/g, '')] = { b, rest: b.quaternion.clone(), pos: b.position.clone(), w, wi: w.clone().invert() }; } });
    this.feet = (FEET[id] || []).map((k) => this.bones[k]?.b).filter(Boolean); this.ground = this.feet.map((f) => root.worldToLocal(f.getWorldPosition(W)).y); this.pose = POSES[id];
  }
  // additive: on top of whatever a clip wrote this frame. A clip only writes what has changed, so a bone still holding our own
  // last answer starts from the pose under it, or the turn would pile up frame after frame.
  /** s: { anim, t, v (speed along the table), alert, spikes, open, turn, y } */
  update(dt, s, additive = false) {
    if (!this.pose) return; this.ph += dt * (s.gait ?? 0); const want = {}; const set = (k, x = 0, y = 0, z = 0) => { const a = (want[k] ??= [0, 0, 0]); a[0] += x; a[1] += y; a[2] += z; }; this.up = 0; this.pose(set, s, this.ph, this);
    for (const [k, o] of Object.entries(this.bones)) {
      const goal = want[k], a = this.now[k]; if (!goal && !a) continue; const c = (this.now[k] ??= [0, 0, 0]); for (let i = 0; i < 3; i++) c[i] = damp(c[i], goal ? goal[i] : 0, s.snap ? 1e3 : 15, dt);
      Q.setFromEuler(E.set(c[0], c[1], c[2])); Q.premultiply(o.wi).multiply(o.w); if (additive) { if (!o.out || !o.b.quaternion.equals(o.out)) o.clip = o.b.quaternion.clone(); o.out = (o.out ??= new THREE.Quaternion()).copy(o.clip).multiply(Q); o.b.quaternion.copy(o.out); } else o.b.quaternion.copy(o.rest).multiply(Q);
    }
    if (!this.feet.length) return;
    // whatever the pose, the lowest paw stands on the desk
    this.root.updateMatrixWorld(true); let low = 1e9; this.feet.forEach((f, i) => { low = Math.min(low, this.root.worldToLocal(f.getWorldPosition(W)).y - this.ground[i]); }); this.drop = -low;
  }
}
const FEET = { cat: ['frontToeR', 'frontToeL', 'rearToeR', 'rearToeL'], hedgehog: ['frontToeR', 'frontToeL', 'rearToeR', 'rearToeL'] };
const pulse = (t, every, len, seed = 0) => { const k = (t + seed) % every; return k < len ? sin((k / len) * Math.PI) : 0; };

export const POSES = {
  // hips carries the whole body; tail1 the haunches with rear legs and tail; frontLeg.R_01 / clavicle.L the shoulders
  cat(set, s, ph) {
    const { anim, t, alert } = s, run = anim === 'run', walk = anim === 'walk' || run, up = walk || s.stand ? 1 : 0, swat = anim === 'swat', twitch = pulse(t, 3.7, 0.24) + pulse(t, 5.3, 0.2, 1);
    if (up) {
      // on all fours: the back comes down to level, haunches open out, every leg turns back to vertical
      const RL = globalThis.RL || [0.85, 0.6], lean = RL[2] ?? 0.42; set('hips', lean + (run ? sin(ph * 2) * 0.12 : 0)); set('tail1', -0.12 + (run ? -sin(ph * 2) * 0.2 : 0)); set('neck2', -0.2); set('head', -0.42 + sin(ph * 2) * 0.03, sin(ph) * 0.04);
      const A = run ? 0.75 : 0.45, leg = (hip, knee, q, rear) => { const f = sin(ph + q), lift = max(0, cos(ph + q)); set(hip, (rear ? RL[0] : -lean + 0.05) - f * A); set(knee, (rear ? RL[1] : 0.05) + lift * (rear ? 0.5 : 0.65)); };
      leg('frontLegR_01', 'clavicleR', 0, 0); leg('clavicleL', 'frontUprL', run ? 0.7 : Math.PI, 0); leg('rearUprR', 'rearLwrR', run ? Math.PI : Math.PI * 1.5, 1); leg('rearUprL', 'rearLwrL', run ? Math.PI + 0.7 : Math.PI / 2, 1);
      set('tail3', -0.35, sin(ph * 0.5) * 0.2); set('tail_06', 0, sin(ph * 0.5 - 0.6) * 0.3);
    } else {
      // seated: weight settles, tail sweeps, ears and head never quite stop
      const lash = alert > 0.4 || anim === 'startled' || anim === 'struggle' ? 9 : 2.1, amp = lash > 5 ? 0.3 : 0.16; set('tail_06', 0, sin(t * lash) * amp); set('tail_05', 0, sin(t * lash - 0.7) * amp * 1.2); set('tail_04', 0, sin(t * lash - 1.3) * amp * 1.4);
      set('neck2', sin(t * 1.9) * 0.02); set('head', sin(t * 1.9 - 0.4) * 0.02 - twitch * 0.05, sin(t * 0.7) * 0.1, twitch * 0.12);
      if (anim === 'look') { set('neck2', 0, sin(t * 1.1) * 0.25); set('head', -0.05, sin(t * 1.1 - 0.35) * 0.45, sin(t * 0.8) * 0.1); }
      if (anim === 'sniff') { set('neck2', 0.24); set('head', 0.24 + sin(t * 9) * 0.05); }
      if (anim === 'clean') { const k = sin(t * 5.2); set('clavicleL', -1.15, 0, -0.1); set('frontUprL', -1.25 + k * 0.16); set('neck2', 0.16, 0.16); set('head', 0.3 + k * 0.13, 0.12, -0.1 + k * 0.05); }
      if (anim === 'eat') { set('hips', 0.16); set('frontLegR_01', -0.16); set('clavicleL', -0.16); set('neck2', 0.42); set('head', 0.4 + sin(t * 13) * 0.13); }
      if (anim === 'calm') { set('head', 0.16, 0, 0.06); set('neck2', 0.05 + sin(t * 1.4) * 0.03); }
      if (anim === 'startled') { set('hips', -0.14); set('neck2', -0.2); set('head', -0.1); set('clavicleL', -0.2); }
      if (alert > 0.2 && !swat && anim !== 'struggle') { set('neck2', 0.12 * alert); set('head', 0.12 * alert, 0, sin(t * 21) * 0.03); }
    }
    if (swat) { const k = max(0, sin(t * 11)); set('hips', -0.06, 0.1); set('frontLegR_01', -1.15 - k * 0.65, 0.2 - k * 0.5); set('clavicleR', -0.7 + k * 0.85); set('head', 0.1, 0.12); }
    if (anim === 'struggle' || anim === 'jump') { const k = sin(t * 17), m = cos(t * 14); set('frontLegR_01', -0.7 + k * 0.6, 0, -0.2); set('clavicleL', -0.7 - k * 0.6, 0, 0.2); set('clavicleR', -0.4); set('frontUprL', -0.4); set('rearUprR', m * 0.4); set('rearUprL', -m * 0.4); set('head', -0.12, k * 0.25, m * 0.16); set('neck2', 0, m * 0.15); set('hips', 0, 0, k * 0.08); }
  },
  hedgehog(set, s, ph) {
    const { anim, t } = s, ball = s.spikes, walk = anim === 'walk' ? 1 : 0; const leg = (a, b, q) => { const f = sin(ph + q), lift = max(0, cos(ph + q)); set(a, -f * 0.5 * walk); set(b, lift * 0.5 * walk); };
    leg('frontUprR', 'frontHorselinkR', 0); leg('frontUprL', 'frontHorselinkL', Math.PI); leg('rearUprR', 'rearHorselinkR', Math.PI); leg('rearUprL', 'rearHorselinkL', 0); set('hips', 0, sin(ph) * 0.05 * walk, sin(ph) * 0.05 * walk); set('neck2', 0.02, sin(t * 1.3) * 0.12 * (1 - walk)); set('head_01', sin(t * 9) * 0.05);
    set('head_05', 0, 0, pulse(t, 2.9, 0.25) * 0.3); set('head_07', 0, 0, -pulse(t, 4.1, 0.25) * 0.3);
    if (anim === 'sniff') { set('neck2', 0.22); set('head', 0.2 + sin(t * 10) * 0.06, sin(t * 2) * 0.12); } if (anim === 'look') set('head', -0.08, sin(t * 1.2) * 0.3);
    if (ball > 0.02) { set('neck2', 0.5 * ball); set('head', 0.55 * ball); set('neck1', 0.12 * ball); for (const q of ['frontUprR', 'frontUprL']) set(q, 0.55 * ball); for (const q of ['rearUprR', 'rearUprL']) set(q, -0.55 * ball); }
    if (anim === 'struggle') { const k = sin(t * 18); set('frontUprR', k * 0.6); set('frontUprL', -k * 0.6); set('rearUprR', -k * 0.6); set('rearUprL', k * 0.6); set('head', 0, k * 0.2); }
  },
  crab(set, s, ph) {
    const { anim, t, alert } = s, walk = anim === 'walk' ? 1 : 0, snap = anim === 'snap', wave = sin(t * 1.7);
    for (const d of ['R', 'L']) for (let i = 0; i < 4; i++) { const q = ph + i * 1.6 + (d === 'L' ? Math.PI : 0), k = d === 'L' ? 1 : -1, wild = anim === 'struggle' ? 1 : 0; set(`leg${d}${i}`, 0, 0, k * (max(0, sin(q)) * 0.3 * walk + sin(t * 19 + i * 1.7) * 0.22 * wild + sin(t * 2 + i) * 0.02)); set(`leg${d}${i}`, cos(q) * 0.14 * walk, cos(q) * 0.1 * walk * k); }
    const clack = snap ? sin(t * 26) : 0; for (const [n, k] of [['clawR', -1], ['clawL', 1]]) { set(n, 0.1 + alert * -0.5 + (snap ? 0.38 : 0) + wave * 0.05 * k, 0, k * (-0.05 + (snap ? -0.25 + clack * 0.16 : 0) + sin(t * 2.3 + k) * 0.05)); if (anim === 'struggle') set(n, sin(t * 15 + k) * 0.28, 0, sin(t * 13) * 0.2); }
    set('eyes', alert * 0.12, sin(t * 0.9) * 0.16); set('body', snap ? 0.12 : 0, 0, sin(ph) * 0.05 * walk);
  },
  frog(set, s, ph) {
    const { anim, t } = s; const air = anim === 'jump' ? clamp(0.4 + s.y, 0, 1) : 0, low = anim === 'crouch' ? 1 : 0, kick = anim === 'struggle' ? 1 : 0;
    for (const [d, k] of [['R', -1], ['L', 1]]) { set(`hind${d}`, air * 1.35 - low * 0.18 + kick * (0.5 + sin(t * 16 + k) * 0.6), 0, k * (air * 0.2 + low * 0.2)); set(`fore${d}`, -air * 0.9 + low * 0.25 + kick * sin(t * 14 - k) * 0.7, 0, k * low * 0.16); }
    set('body', low * 0.05 - air * 0.4); set('head', low * -0.12 + sin(t * 2.6) * 0.025 + air * 0.1, anim === 'look' ? sin(t * 1.4) * 0.16 : 0);
  },
  raccoon(set, s, ph) {
    const { anim, t } = s, walk = anim === 'walk' || anim === 'run' ? (anim === 'run' ? 1.3 : 1) : 0, reach = anim === 'reach' || anim === 'swat' ? 1 : 0, f = sin(ph);
    set('footR', -f * 0.45 * walk); set('footL', f * 0.45 * walk); set('body', 0.12 * walk + 0.16 * reach, f * 0.1 * walk, f * 0.12 * walk); set('head', -0.08 * walk, -f * 0.1 * walk + sin(t * 0.8) * 0.12, -f * 0.09 * walk + pulse(t, 4, 0.3) * 0.08); set('tail', sin(t * 1.8) * 0.06, sin(t * 1.6) * 0.1 - f * 0.12 * walk, 0);
    for (const [n, k] of [['armR', -1], ['armL', 1]]) { const pick = sin(t * 13 + k * 1.5); set(n, -0.95 * reach + pick * 0.24 * reach + f * k * 0.25 * walk + sin(t * 6 + k) * 0.05, k * -0.1 * reach, 0); if (anim === 'struggle') set(n, -0.8 + sin(t * 16 + k) * 0.6, 0, k * 0.3); if (anim === 'eat') set(n, -0.55 + sin(t * 12) * 0.12); }
    if (anim === 'look') set('head', -0.03, sin(t * 1.3) * 0.5); if (anim === 'sniff') set('head', 0.16 + sin(t * 9) * 0.05); if (anim === 'eat') set('head', 0.22 + sin(t * 12) * 0.1); if (anim === 'calm') set('head', 0.12, 0, 0.08);
  },
  pufferfish(set, s) { const { t, alert, anim } = s, k = anim === 'walk' ? 11 : alert ? 22 : 6; set('tail', 0, sin(t * k) * 0.45); set('finR', 0, sin(t * k * 1.3) * 0.5, 0); set('finL', 0, -sin(t * k * 1.3) * 0.5, 0); },
  goose(set, s) {
    const { anim, t, alert } = s, N = 'mixamorigNeck', H = 'mixamorigHead', S2 = 'mixamorigSpine2';
    if (anim === 'reach') { set(S2, 0.35); set(N, 0.45); set(H, 0.25 + sin(t * 12) * 0.08); } if (anim === 'eat' || anim === 'sniff') { set('mixamorigSpine', 0.35); set(N, 0.7); set(H, 0.35 + sin(t * 12) * 0.14); }
    if (anim === 'look' || anim === 'idle') { set(N, 0, sin(t * 0.9) * 0.3); set(H, sin(t * 1.7) * 0.05, sin(t * 0.9 - 0.5) * 0.45); } if (anim === 'calm') set(N, 0.12 + sin(t * 1.5) * 0.04); if (anim === 'run') { set(N, 0.4); set(H, -0.35); }
    if (anim === 'struggle' || anim === 'startled') { const k = sin(t * 18); set('mixamorigLeftArm', 0, 0, 0.7 + k * 0.5); set('mixamorigRightArm', 0, 0, -0.7 - k * 0.5); set(N, -0.1, k * 0.2); } if (alert > 0.3 && anim === 'walk') set(N, 0.25);
  },
};
