// Tools, treats and purchased machinery. Everything stands on y = 0 unless noted.
import * as THREE from 'three';
import { geo, put, group, mat, glow, shadows, ribbonMat, bake, paperMat, halo } from './kit.js';
import { BENCH, BELT, SLOTS, STATIONS, TAPE_HOME, TOOL_Z, ROAM } from '../config/layout.js';
import { loadTexture } from './assets.js';

export const TOOL_MODEL = {
  strap() { const g = group(); put(g, geo.lathe([[0.1, -0.06], [0.17, -0.062], [0.185, -0.05], [0.185, 0.05], [0.17, 0.062], [0.1, 0.06], [0.1, -0.06]], 20), 'leather', [-0.05, 0.19, 0], [Math.PI / 2, 0, 0]); for (const r of [0.125, 0.15]) for (const s of [-1, 1]) put(g, geo.torus(r, 0.006, 4, 20), 'woodDark', [-0.05, 0.19, s * 0.062]); put(g, geo.box(0.38, 0.028, 0.115, 0.01), 'leather', [0.1, 0.018, 0]); for (const z of [-1, 1]) put(g, geo.box(0.36, 0.005, 0.008, 0), 'cream', [0.1, 0.034, z * 0.045]); for (let i = 0; i < 3; i++) put(g, geo.cyl(0.011, 0.011, 0.006, 8), 'black', [0.06 + i * 0.05, 0.035, 0]); for (const z of [-1, 1]) put(g, geo.box(0.11, 0.03, 0.022, 0.008), 'brass', [0.25, 0.05, z * 0.075]); for (const x of [0.2, 0.3]) put(g, geo.box(0.022, 0.03, 0.17, 0.008), 'brass', [x, 0.05, 0]); put(g, geo.cyl(0.008, 0.008, 0.12, 6), 'gold', [0.25, 0.062, 0], [0, 0, Math.PI / 2]); return g; },
  pad() { const g = group(); for (const [x, y, z, r, c] of [[-0.12, 0.085, 0, 0.1, 'foam'], [0.13, 0.085, 0.03, 0.5, '#d9b3c0'], [0.01, 0.22, 0.01, 0.25, 'foam']]) { const p = group(g, x, y, z); p.rotation.y = r; put(p, geo.ball(0.17, 3), c, [0, 0, 0], [0, 0, 0], [0.82, 0.48, 0.74]); put(p, geo.box(0.235, 0.075, 0.21, 0.035), c); put(p, geo.ball(0.018, 1), 'red', [0, 0.083, 0]); for (const q of [-1, 1]) for (const w of [-1, 1]) put(p, geo.ball(0.026, 1), 'cream', [q * 0.118, 0, w * 0.105]); } return g; },
  fish() { const g = group(), b = group(g, 0, 0.14, 0), blue = '#5f94b0'; b.rotation.z = 0.12; put(b, geo.lathe([[0, -0.25], [0.04, -0.24], [0.085, -0.17], [0.125, -0.05], [0.13, 0.05], [0.1, 0.15], [0.055, 0.21], [0, 0.225]], 12), blue, [0, 0, 0], [0, 0, -Math.PI / 2], [1, 1, 0.62]); put(b, geo.ball(0.12, 2), 'cream', [0.02, -0.035, 0], [0, 0, 0], [1.5, 0.75, 0.6]); put(b, geo.slab([[0, 0.02], [-0.13, 0.12], [-0.1, 0], [-0.13, -0.12], [0, -0.02]], 0.02, 0.01), '#44728c', [-0.22, 0, 0]); put(b, geo.slab([[-0.1, 0], [0.09, 0], [-0.02, 0.08], [-0.09, 0.075]], 0.018, 0.008), '#44728c', [0, 0.115, 0]); for (const s of [-1, 1]) { put(b, geo.slab([[0, 0], [-0.09, 0.02], [-0.08, -0.055]], 0.012, 0.006), '#44728c', [0.03, -0.02, s * 0.08], [0, s * 0.4, 0]); put(b, geo.ball(0.032, 2), 'white', [0.15, 0.03, s * 0.052]); put(b, geo.ball(0.017, 1), 'black', [0.158, 0.03, s * 0.076]); put(b, geo.torus(0.075, 0.006, 4, 10, 1.6), '#44728c', [0.055, 0, s * 0.071], [0, 0, -0.8]); } return g; },
  bread() { const g = group(); put(g, geo.ball(0.15, 3), '#c4803c', [0, 0.115, 0], [0, 0, 0], [1.62, 0.8, 0.88]); put(g, geo.ball(0.15, 2), '#e0b070', [0, 0.075, 0], [0, 0, 0], [1.55, 0.5, 0.86]); for (const x of [-0.14, -0.045, 0.05, 0.145]) { put(g, geo.ball(0.06, 2), '#f2dcab', [x, 0.215 - Math.abs(x) * 0.22, 0], [0, 0.55, -x * 1.2], [0.36, 0.28, 1.5]); } for (let i = 0; i < 9; i++) put(g, geo.ball(0.009, 0), 'cream', [Math.cos(i * 2.4) * 0.16, 0.2 - (i % 3) * 0.012, Math.sin(i * 2.4) * 0.07]); return g; },
  cookie() { const g = group(), c = group(g, 0, 0.17, 0); c.rotation.x = 1.15; put(c, geo.lathe([[0, -0.028], [0.17, -0.028], [0.195, -0.012], [0.198, 0.006], [0.18, 0.026], [0.12, 0.036], [0, 0.04]], 15), '#c08444'); for (const [x, z] of [[0.05, 0.09], [-0.09, 0.05], [0.11, -0.04], [-0.04, -0.11], [0, 0], [0.13, 0.06], [-0.12, -0.04]]) put(c, geo.ball(0.03, 1), '#4a2a1c', [x, 0.036, z], [x * 9, z * 9, 0], [1, 0.75, 1]); for (let i = 0; i < 8; i++) put(c, geo.box(0.03, 0.01, 0.01, 0.003), ['red', 'green', 'white'][i % 3], [Math.cos(i * 2.1) * 0.1, 0.042, Math.sin(i * 2.1) * 0.12], [0, i, 0]); return g; },
  band() { const g = group(); for (let i = 0; i < 4; i++) put(g, geo.torus(0.135, 0.02, 7, 22), ['rubber', '#c94f4f', '#4f8f6d', '#d9a441'][i], [(i - 1.5) * 0.06, 0.03 + i * 0.034, (i % 2) * 0.05 - 0.02], [Math.PI / 2 + (i % 2 ? 0.16 : -0.1), i * 0.12, i], [1.15, 0.88, 1.2]); return g; },
  shield() { const g = group(); put(g, geo.box(0.42, 0.23, 0.29, 0.05), 'iron', [0, 0.13, 0]); put(g, geo.box(0.45, 0.045, 0.315, 0.014), 'gold', [0, 0.18, 0]); put(g, geo.box(0.45, 0.03, 0.315, 0.01), 'gold', [0, 0.05, 0]); put(g, geo.box(0.1, 0.1, 0.02, 0.01), 'brass', [0, 0.135, 0.158]); put(g, geo.cyl(0.018, 0.018, 0.012, 8), 'black', [0, 0.14, 0.17], [Math.PI / 2, 0, 0]); put(g, geo.torus(0.07, 0.014, 6, 12, Math.PI), 'brass', [0, 0.245, 0]); for (const x of [-0.16, 0.16]) for (const y of [0.05, 0.18]) put(g, geo.ball(0.02, 1), 'brass', [x, y, 0.16]); return g; },
};
export function tapeRoll() {
  const g = group(), c = group(g, 0, 0.21, 0); put(c, geo.lathe([[0.1, -0.045], [0.168, -0.045], [0.175, -0.038], [0.175, 0.038], [0.168, 0.045], [0.1, 0.045], [0.1, -0.045]], 28), '#f3e2ba', [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) for (const [r, m] of [[0.155, 'red'], [0.128, 'gold']]) put(c, geo.torus(r, 0.006, 4, 28), m, [0, 0, s * 0.045]); put(c, geo.lathe([[0.075, -0.055], [0.1, -0.055], [0.1, 0.055], [0.075, 0.055], [0.075, -0.055]], 20), 'red', [0, 0, 0], [Math.PI / 2, 0, 0]); return g;
}
/** A tied satin bow: two full loops, two small ones, notched tails and a soft knot. One geometry, shared by every bow. */
let bowG;
const bowShape = () => (bowG ??= (() => {
  const g = group(), m = mat('red');
  const strip = (pts, wide) => { const pos = [], idx = [], n = pts.length; pts.forEach(([x, y, z], i) => { const w = wide(i / (n - 1)); for (const s of [-1, 0, 1]) pos.push(x, y + (s ? 0 : 0.006), z + s * w); if (i < n - 1) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); } }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); q.setIndex(idx); q.computeVertexNormals(); return q; };
  const loop = (L, H) => strip(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI * 2, k = (1 - Math.cos(a)) / 2; return [0.02 + L * k ** 0.8, 0.075 + Math.sin(a) * -H * (0.35 + 0.65 * k) + k * 0.04, 0]; }), (u) => 0.032 + 0.05 * Math.sin(u * Math.PI) ** 0.7);
  const tail = (() => { const P = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [u * 0.27, 0.07 * (1 - u) ** 2 + 0.012 + Math.sin(u * 9) * 0.008 * u, 0]; }), q = strip(P, (u) => 0.03 + 0.026 * u), p = q.attributes.position; p.setX(25, p.getX(25) - 0.05); return q; })();
  for (const s of [-1, 1]) { put(g, loop(0.27, 0.085), m, [0, 0.01, 0], [0, s > 0 ? -0.12 : Math.PI + 0.12, 0.16]); put(g, loop(0.17, 0.065), m, [0, 0.05, 0.02], [0, s > 0 ? 0.35 : Math.PI - 0.35, 0.5]); put(g, tail, m, [s * 0.02, 0, 0.03], [0, s > 0 ? -1.0 : Math.PI + 1.0, 0]); }
  put(g, new THREE.SphereGeometry(0.058, 12, 8), m, [0, 0.09, 0.01], [0, 0, 0], [0.9, 0.85, 1.25]); return bake(g).children[0].geometry;
})());
export function bowModel(i = 0, s = 1) { const g = group(); put(g, bowShape(), ribbonMat(i)); g.scale.setScalar(s); return shadows(g); }
const label = () => {};

/** The bin a tool lives in. */
export function toolBin() {
  const g = group(); put(g, geo.box(0.6, 0.05, 0.54, 0.018), 'woodDark', [0, 0.025, 0]);
  for (const s of [-1, 1]) { for (const [y, m] of [[0.085, 'wood'], [0.165, 'woodLight']]) put(g, geo.box(0.045, 0.074, 0.5, 0.014), m, [s * 0.27, y, 0]); for (const z of [-1, 1]) put(g, geo.box(0.07, z > 0 ? 0.19 : 0.26, 0.07, 0.018), 'woodDark', [s * 0.268, z > 0 ? 0.115 : 0.15, z * 0.24]); }
  put(g, geo.box(0.5, 0.11, 0.04, 0.014), 'woodLight', [0, 0.095, 0.245]); for (const [y, m] of [[0.085, 'wood'], [0.17, 'woodLight']]) put(g, geo.box(0.5, 0.08, 0.04, 0.014), m, [0, y, -0.245]);
  for (const x of [-0.2, 0.2]) put(g, geo.ball(0.013, 1), 'brass', [x, 0.1, 0.268]); return bake(g);
}
export function tapeStand() {
  const g = group(); put(g, geo.box(0.54, 0.07, 0.34, 0.03), 'greenDeep', [0, 0.035, 0]); put(g, geo.box(0.48, 0.03, 0.28, 0.012), 'green', [0, 0.075, 0]);
  for (const s of [-1, 1]) { put(g, geo.slab([[-0.11, 0.06], [0.11, 0.06], [0.055, 0.27], [-0.055, 0.27]], 0.025, 0.012), 'greenDeep', [0, 0, s * 0.115]); put(g, geo.cyl(0.036, 0.036, 0.03, 12), 'brass', [0, 0.25, s * 0.14], [Math.PI / 2, 0, 0]); }
  put(g, geo.cyl(0.02, 0.02, 0.24, 8), 'steel', [0, 0.25, 0], [Math.PI / 2, 0, 0]); put(g, geo.box(0.04, 0.13, 0.17, 0.012), 'greenDeep', [0.235, 0.12, 0]); for (let i = 0; i < 6; i++) put(g, geo.cone(0.014, 0.035, 4), 'steel', [0.243, 0.198, -0.065 + i * 0.026]); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, geo.ball(0.014, 1), 'brass', [x * 0.22, 0.085, z * 0.12]); return bake(g);
}
export function mat_(scene, st) {
  const g = group(scene, STATIONS[st].x, 0.012, STATIONS[st].z);
  const t = loadTexture('mat_bench.png');
  const m = put(g, geo.box(2.15, 0.024, 1.9, 0.01), new THREE.MeshStandardMaterial({ color: '#2f4038', roughness: 0.95 })); m.receiveShadow = true;
  const top = put(g, new THREE.PlaneGeometry(2.15, 1.9), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, color: '#e6efe6' }), [0, 0.0145, 0], [-Math.PI / 2, 0, 0]); top.receiveShadow = true;
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, geo.box(0.16, 0.03, 0.16, 0.02), 'brass', [x * 1.02, 0.004, z * 0.9]);
  return g;
}

/** Everything bought from the catalogue, visible on the desk. */
export class Machines {
  constructor(root) { this.root = group(root); this.t = 0; this.parts = {}; this.pop = []; }
  sync(up, animate) {
    for (const [id, make] of Object.entries(MACHINES)) {
      const l = up[id] || 0, cur = this.parts[id];
      if ((cur?.level || 0) === l) continue;
      cur?.g.removeFromParent(); delete this.parts[id];
      if (!l) continue;
      const g = group(this.root), part = { g, level: l, ...make(g, l, up) }; shadows(g); this.parts[id] = part;
      if (animate) { g.scale.setScalar(0.001); this.pop.push({ g, t: 0 }); }
    }
  }
  has(id) { return this.parts[id]; }
  update(dt, s) {
    this.t += dt;
    for (const p of this.pop) { p.t = Math.min(1, p.t + dt * 2.2); const k = p.t; p.g.scale.setScalar(Math.max(0.001, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2)); }
    this.pop = this.pop.filter((p) => p.t < 1);
    for (const p of Object.values(this.parts)) p.update?.(dt, this.t, s);
  }
}
const follow = (o, k, v, sp, dt) => { o[k] += (v - o[k]) * Math.min(1, dt * sp); };
const MACHINES = {
  nimble(g, l) { // spare gloves on a stand, one finger brighter per level
    g.position.set(-2.95, 0.1, -1.5); for (const s of [-1, 1]) { put(g, geo.cyl(0.03, 0.05, 0.16, 6), 'brass', [s * 0.1, 0.08, 0]); put(g, geo.box(0.13, 0.17, 0.07, 0.03), ['cream', 'cream', 'green', 'red', 'gold', 'gold'][l], [s * 0.1, 0.24, 0]); for (let i = 0; i < 3; i++) put(g, geo.box(0.035, 0.12, 0.04, 0.015), 'white', [s * 0.1 + (i - 1) * 0.043, 0.37, 0]); }
    return { update: (dt, t) => (g.rotation.z = Math.sin(t * 2) * 0.05) };
  },
  tape(g, l) { g.position.set(TAPE_HOME.x, 0, TAPE_HOME.z + 0.1); for (let i = 0; i < l; i++) put(g, geo.torus(0.24 + i * 0.045, 0.02, 5, 16), 'brass', [0, 0.2, -0.2 - i * 0.03]); return {}; },
  paper(g, l) { g.position.set(-0.1, 0.12, -1.66); put(g, geo.box(1.5, 0.05, 0.2, 0.01), 'iron', [0, 0.03, 0]); for (let i = 0; i <= l; i++) { put(g, geo.cyl(0.08, 0.08, 1.4, 9), paperMat(i), [0, 0.13 + (i > 1 ? 0.14 : 0), (i % 2) * 0.17 - 0.08], [0, 0, Math.PI / 2]); } for (const s of [-1, 1]) put(g, geo.box(0.05, 0.34, 0.24, 0.01), 'steel', [s * 0.72, 0.16, 0]); return {}; },
  bow(g) { // a little crane with a horseshoe magnet
    g.position.set(2.1, 0.1, -1.5); put(g, geo.cyl(0.14, 0.17, 0.12, 9), 'iron', [0, 0.06, 0]); put(g, geo.box(0.09, 1.25, 0.09), 'red', [0, 0.7, 0]); const arm = group(g, 0, 1.3, 0); put(arm, geo.box(0.09, 0.09, 1.0), 'red', [0, 0, 0.42]); const m = group(arm, 0, -0.18, 0.86); put(m, geo.cyl(0.01, 0.01, 0.2, 4), 'iron', [0, 0.1, 0]); put(m, geo.torus(0.1, 0.035, 5, 8, 3.14), 'steel', [0, -0.06, 0]);
    return { update: (dt, t, s) => { const st = s?.stations?.find((q) => q.bowing); follow(arm.rotation, 'y', st ? (st.i ? 0.1 : -0.85) : 0.25 * Math.sin(t * 0.6), 10, dt); } };
  },
  double(g) { for (const st of [0]) for (const s of [-1, 1]) { const a = group(g, STATIONS[st].x + s * 1.02, 0.02, STATIONS[st].z - 0.98); put(a, geo.cyl(0.06, 0.08, 0.1, 8), 'brass', [0, 0.05, 0]); put(a, geo.box(0.06, 0.34, 0.06, 0.01), 'steel', [0, 0.2, 0], [0, 0, s * 0.3]); put(a, geo.box(0.16, 0.14, 0.05, 0.03), 'cream', [-s * 0.06, 0.4, 0]); } return {}; },
  taper(g) { // articulated tape arm behind the first station
    g.position.set(STATIONS[0].x + 1.08, 0, STATIONS[0].z - 0.72); put(g, geo.cyl(0.16, 0.2, 0.14, 10), 'iron', [0, 0.07, 0]); const a = group(g, 0, 0.14, 0); put(a, geo.box(0.11, 0.8, 0.11), 'gold', [0, 0.4, 0]); const b = group(a, 0, 0.8, 0); put(b, geo.ball(0.1, 1), 'iron'); put(b, geo.box(0.09, 0.62, 0.09), 'gold', [0, 0.3, 0]); const h = group(b, 0, 0.62, 0); const roll = put(h, geo.torus(0.11, 0.05, 5, 14), '#e6cf9c', [0, 0.02, 0]); put(h, geo.ball(0.05), 'iron');
    a.rotation.z = 0.2; b.rotation.z = 0.5;
    return { update: (dt, t, s) => { const st = s?.stations?.find((q) => q.taping && q.autoTape); const w = st ? Math.sin(st.tapeT * Math.PI) : 0; follow(a.rotation, 'z', st ? (st.i ? -0.75 : 0.45) : 0.12, 9, dt); follow(a.rotation, 'x', st ? 0.55 : -0.1, 9, dt); follow(b.rotation, 'z', st ? (st.i ? -1.3 : 1.35) + w * 0.3 : 0.6 + Math.sin(t) * 0.05, 9, dt); roll.rotation.z -= dt * (st ? 12 : 0.3); } };
  },
  wrapper(g) { // gantry over station one with two folding paddles
    const { x, z } = STATIONS[0]; g.position.set(x, 0, z);
    for (const s of [-1, 1]) { put(g, geo.box(0.12, 1.55, 0.16), 'red', [s * 1.16, 0.77, -0.86]); put(g, geo.box(0.17, 0.12, 0.22), 'brass', [s * 1.16, 0.06, -0.86]); }
    put(g, geo.box(2.5, 0.2, 0.24, 0.04), 'red', [0, 1.55, -0.86]); put(g, geo.box(0.7, 0.2, 0.05, 0.01), 'cream', [0, 1.55, -0.73]); const lamp = put(g, geo.ball(0.08, 1), glow('#7dff8a', 1.3), [0.5, 1.72, -0.86]); const gear = put(g, geo.cyl(0.17, 0.17, 0.06, 8), 'brass', [-0.62, 1.55, -0.71], [Math.PI / 2, 0, 0]);
    const pads = [-1, 1].map((s) => { const a = group(g, s * 1.16, 1.0, -0.76); put(a, geo.box(0.08, 0.08, 0.62), 'steel', [0, 0, 0.3]); put(a, geo.box(0.07, 0.3, 0.3, 0.03), 'cream', [-s * 0.03, 0, 0.62]); return a; });
    const light = halo(g, '#7dff8a', 0.7, [0.5, 1.72, -0.7], 0.5);
    return { update: (dt, t, s) => { const st = s?.stations?.[0], busy = st?.gift?.secured && !st.bowed; follow(gear.rotation, 'y', gear.rotation.y + (busy ? 3 : 0.1), 4, dt); lamp.material = busy ? glow('#ffb53f', 1.6) : glow('#7dff8a', 1.3); light.material.color.set(busy ? '#ffb53f' : '#7dff8a'); pads.forEach((p, i) => follow(p.rotation, 'y', busy ? (i ? -1 : 1) * (0.35 + 0.3 * Math.sin(t * 12)) : (i ? 1 : -1) * 0.25, 10, dt)); } };
  },
  rail(g) { const y = 0.24, { x0, x1, z1 } = BENCH; const bar = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz); put(g, geo.cyl(0.028, 0.028, n, 7), 'brass', [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], [Math.PI / 2, 0, Math.atan2(dz, dx) + Math.PI / 2]); };
    bar([x0 + 0.05, z1 - 0.06], [x1 - 0.05, z1 - 0.06]); for (let x = x0 + 0.05; x <= x1 + 0.01; x += (x1 - x0 - 0.1) / 8) { put(g, geo.cyl(0.025, 0.035, 0.24, 7), 'brass', [x, 0.12, z1 - 0.06]); put(g, geo.ball(0.045, 1), 'red', [x, 0.27, z1 - 0.06]); } return {}; },
  brake(g, l) { g.position.set(-3.62, 0.08, BELT.z - 0.8); put(g, geo.box(0.34, 0.22, 0.24), 'iron', [0, 0, 0]); const a = group(g, 0, 0.1, 0); put(a, geo.cyl(0.04, 0.04, 0.5, 7), 'steel', [0, 0.25, 0]); put(a, geo.cyl(0.13, 0.13, 0.09, 8), 'red', [0, 0.52, 0], [Math.PI / 2, 0, 0]); for (let i = 0; i < l; i++) put(g, geo.ball(0.035), 'gold', [-0.1 + i * 0.1, 0.02, 0.13]); const h = halo(g, '#ff5a3a', 0.8, [0, 0.6, 0.1], 0);
    return { grip: a, update: (dt, t, s) => { follow(a.rotation, 'z', s?.brakeT > 0 ? -0.9 : 0.35, 14, dt); h.material.opacity = s && s.brakeCd <= 0 ? 0.45 + 0.2 * Math.sin(t * 5) : 0; } }; },
  holding(g, l) { for (let i = 0; i < l; i++) { const p = SLOTS[3 + i], w = i ? 1.12 : 1.18; put(g, geo.box(w, 0.16, 1.12, 0.04), 'bench', [p.x + (i ? 0 : 0.05), -0.1, p.z]); put(g, geo.box(w + 0.01, 0.05, 0.05, 0.01), 'brass', [p.x + (i ? 0 : 0.05), -0.06, p.z + 0.56]); put(g, geo.box(0.14, 2.2, 0.14), 'woodDark', [p.x - 0.4, -1.25, p.z + 0.35]); put(g, geo.box(0.14, 2.2, 0.14), 'woodDark', [p.x - 0.4, -1.25, p.z - 0.35]); put(g, geo.box(0.8, 0.012, 0.8, 0), '#8f5a34', [p.x, -0.012, p.z]); } return {}; },
  restraints(g, l) { g.position.set(-2.62, 0.1, -1.62); put(g, geo.box(0.56, 0.05, 0.05, 0.01), 'iron', [0, 0.46, 0]); for (const s of [-1, 1]) put(g, geo.box(0.05, 0.46, 0.05, 0.01), 'iron', [s * 0.26, 0.23, 0]); for (let i = 0; i < l; i++) { put(g, geo.box(0.08, 0.34, 0.03, 0.01), ['leather', 'red', 'black'][i], [-0.15 + i * 0.15, 0.3, 0.03]); put(g, geo.box(0.12, 0.08, 0.05, 0.01), 'brass', [-0.15 + i * 0.15, 0.13, 0.03]); } return {}; },
  snacks(g, l) { // treat cannon
    g.position.set(-3.35, 0.0, -0.1); g.position.set(-2.98, 0, 1.52); put(g, geo.cyl(0.2, 0.24, 0.12, 10), 'greenDeep', [0, 0.06, 0]); const a = group(g, 0, 0.26, 0); put(a, geo.ball(0.17, 1), 'brass'); const b = group(a); b.rotation.x = -1.0; put(b, geo.cyl(0.12, 0.1, 0.42, 10), 'green', [0, 0.26, 0]); put(b, geo.torus(0.12, 0.03, 5, 12), 'brass', [0, 0.47, 0], [Math.PI / 2, 0, 0]); put(a, geo.cone(0.17, 0.2, 8), 'red', [0, 0.26, -0.1], [Math.PI, 0, 0]); for (let i = 0; i < l; i++) put(g, geo.ball(0.035), 'gold', [-0.12 + i * 0.12, 0.13, 0.21]);
    return { aim: a, kick: 0, fire(p) { this.kick = 1; this.ang = Math.atan2(p.x - g.position.x, p.z - g.position.z); }, update(dt, t) { this.kick = Math.max(0, this.kick - dt * 2); follow(a.rotation, 'y', this.kick ? this.ang + Math.PI : 2.4 + Math.sin(t * 0.7) * 0.4, 12, dt); b.scale.y = 1 - Math.sin(this.kick * Math.PI) * 0.35; b.rotation.x = -1.0; } }; },
  station(g) { mat_(g, 1); return {}; },
  elf(g, l) { // the dispatch desk of the hired elf, one service stripe per level; the elf itself lives in view/crew.js
    g.position.set(3.95, 0.02, -0.92); put(g, geo.box(0.24, 0.05, 0.3, 0.01), 'woodDark', [0, 0.02, 0]); put(g, geo.cone(0.13, 0.32, 8), 'green', [0, 0.24, 0], [0, 0, -0.18]); put(g, geo.cyl(0.14, 0.14, 0.07, 10), 'red', [0, 0.09, 0]); put(g, geo.ball(0.05, 1), 'white', [0.045, 0.42, 0]); for (let i = 0; i < l; i++) put(g, geo.ball(0.022), 'gold', [-0.06 + i * 0.06, 0.09, 0.14]); return {};
  },
  bonus(g, l) { g.position.set(3.78, 0.1, -1.38); put(g, geo.ball(0.17, 1), '#d98a93', [0, 0.18, 0], [0, 0, 0], [1.2, 1, 1]); for (const s of [-1, 1]) { put(g, geo.cone(0.05, 0.08, 4), '#d98a93', [s * 0.09, 0.36, 0.06]); for (const z of [-0.08, 0.08]) put(g, geo.cyl(0.035, 0.035, 0.08, 6), '#c87680', [s * 0.1, 0.03, z]); } put(g, geo.cyl(0.055, 0.055, 0.05, 8), '#c87680', [0, 0.18, 0.18], [Math.PI / 2, 0, 0]); for (let i = 0; i < l; i++) put(g, geo.cyl(0.06, 0.06, 0.02, 10), 'gold', [0.24, 0.02 + i * 0.024, 0.08]); return {}; },
  quality(g, l) { g.position.set(3.92, 0, 1.86); put(g, geo.cyl(0.13, 0.15, 0.06, 10), 'iron', [0, 0.03, 0]); put(g, geo.cyl(0.02, 0.02, 0.5, 6), 'brass', [0, 0.28, 0]); put(g, geo.torus(0.15, 0.03, 6, 16), 'brass', [0, 0.64, 0], [-0.4, 0, 0]); put(g, geo.cyl(0.14, 0.14, 0.015, 14), new THREE.MeshStandardMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.35, roughness: 0.1 }), [0, 0.64, 0], [1.17, 0, 0]); for (let i = 0; i < l; i++) put(g, geo.ball(0.03), 'gold', [-0.08 + i * 0.08, 0.07, 0.12]); return {}; },
  insurance(g, l) { g.position.set(3.05, 0.12, -1.62); put(g, geo.box(0.36, 0.28, 0.04, 0.01), 'gold', [0, 0.18, 0], [-0.15, 0, 0]); put(g, geo.box(0.3, 0.22, 0.03, 0), 'cream', [0, 0.18, 0.012], [-0.15, 0, 0]); for (let i = 0; i < l; i++) put(g, geo.ball(0.03), 'red', [-0.08 + i * 0.08, 0.13, 0.035]); return {}; },
  overtime(g, l) { g.position.set(2.5, 0.1, -1.62); put(g, geo.cyl(0.15, 0.15, 0.1, 14), 'red', [0, 0.2, 0], [Math.PI / 2, 0, 0]); put(g, geo.cyl(0.12, 0.12, 0.11, 14), 'cream', [0, 0.2, 0.005], [Math.PI / 2, 0, 0]); const h = put(g, geo.box(0.02, 0.09, 0.01, 0), 'black', [0, 0.2, 0.07]); for (const s of [-1, 1]) { put(g, geo.ball(0.055, 1), 'brass', [s * 0.09, 0.36, 0]); put(g, geo.cyl(0.015, 0.02, 0.08, 5), 'brass', [s * 0.08, 0.04, 0], [0, 0, s * 0.3]); } for (let i = 1; i < l; i++) put(g, geo.torus(0.16 + i * 0.02, 0.008, 4, 14), 'gold', [0, 0.2, 0.04]); return { update: (dt) => (h.rotation.z -= dt) }; },
  golden(g, l) { g.position.set(1.7, 0.1, -1.62); put(g, geo.cyl(0.04, 0.15, 0.2, 10), 'gold', [0, 0.18, 0]); put(g, geo.ball(0.04), 'brass', [0, 0.06, 0]); put(g, geo.torus(0.04, 0.012, 4, 8), 'gold', [0, 0.31, 0]); const h = halo(g, '#ffd76a', 0.5 + l * 0.15, [0, 0.2, 0.05], 0.4); return { update: (dt, t) => (h.material.opacity = 0.3 + 0.15 * Math.sin(t * 3)) }; },
};
/** Small model used as the catalogue icon for an upgrade. */
export function upgradeModel(id) {
  const g = group(), inner = group(g); MACHINES[id](inner, UP_SHOW[id] || 1, {});
  if (id === 'double') { inner.children.forEach((c, i) => c.position.set(i ? 0.3 : -0.3, 0, 0)); put(g, geo.box(0.42, 0.02, 0.5, 0.005), 'cream', [0, 0.03, 0]); }   // the two folding fingers stand far apart on the bench
  return g;
}
const UP_SHOW = { elf: 3, nimble: 3, tape: 3, paper: 3, restraints: 3, bonus: 4, quality: 3, insurance: 3, overtime: 2 };
