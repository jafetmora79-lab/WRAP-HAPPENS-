// The living half of the room: the raised working deck, the second production line, the tree on its stand with the train round
// it, the outgoing corner with Santa's sack, and the door. Everything the crew touches is exposed as a real position.
import * as THREE from 'three';
import { geo, put, group, bake, halo, softDot, paperMat, ribbonMat } from './kit.js';
import { loadDecor } from './assets.js';
import { clamp, damp, smooth } from '../core/util.js';

export const DECK = -1.15, FLOOR = -2.3, BACK = -8.8;
export const LINE = { x0: -3.9, x1: 3.7, y: -0.5, z: -6.7, press: 1.0, speed: 0.42 };
export const SACK = { x: 6.15, z: -1.7, r: 0.8, top: -0.12 }, DOOR = { x: 5.0, w: 1.5, h: 3.4 }, TREE = { x: 7.75, z: -5.5, y: -0.98, r: 1.12 }, STAIRS = { x: 4.95, z0: -6.75, w: 1.35 };
export const COUNTER = { x: -0.75, z: -5.0, top: DECK + 0.78 };

/** Wrapped boxes share one unit geometry per paper; only their scale differs. */
const units = [];
export function parcelMesh(i, w, h, d) {
  const u = (units[i % 5] ??= (() => { const g = group(null); put(g, geo.box(1, 1, 1, 0.03), paperMat(i % 5), [0, 0.5, 0]); put(g, geo.box(1.02, 1.02, 0.16, 0), ribbonMat(i % 5), [0, 0.5, 0]); put(g, geo.box(0.16, 1.02, 1.02, 0), ribbonMat(i % 5), [0, 0.5, 0]); for (const s of [-1, 1]) put(g, geo.torus(0.13, 0.045, 4, 8), ribbonMat(i % 5), [s * 0.13, 1.1, 0], [0, 0, s * 0.5]); return bake(g, { receive: false }); })());
  const m = u.clone(); m.scale.set(w, h, d); m.userData.size = new THREE.Vector3(w, h, d); return m;
}
const TOYS = ['red', 'gold', '#3f6690', 'green'];
/** Something off the shelf, not wrapped yet. */
export function toyMesh(i) {
  const g = group(null), c = TOYS[i % 4]; let s = new THREE.Vector3(0.36, 0.36, 0.3);
  if (i % 3 === 0) { put(g, geo.box(0.36, 0.14, 0.2), c, [0, 0.13, 0]); put(g, geo.box(0.18, 0.14, 0.18), 'cream', [-0.03, 0.27, 0]); for (const q of [-0.11, 0.11]) put(g, geo.cyl(0.07, 0.07, 0.25, 9), 'black', [q, 0.07, 0], [Math.PI / 2, 0, 0]); }
  else if (i % 3 === 1) { put(g, geo.cyl(0.17, 0.17, 0.26, 12), c, [0, 0.13, 0]); for (const y of [0.02, 0.25]) put(g, geo.cyl(0.18, 0.18, 0.04, 12), 'gold', [0, y, 0]); put(g, geo.cyl(0.15, 0.15, 0.02, 12), 'cream', [0, 0.275, 0]); s.set(0.36, 0.28, 0.36); }
  else { for (const [x, y, k] of [[-0.1, 0, 0], [0.1, 0, 1], [0, 0.18, 2]]) put(g, geo.box(0.17, 0.17, 0.17), TOYS[(i + k) % 4], [x, y + 0.085, 0], [0, k * 0.2, 0]); s.set(0.38, 0.35, 0.2); }
  const m = bake(g, { receive: false }); m.userData.size = s; return m;
}

export class Scenery {
  constructor(root) {
    this.root = root; this.t = 0; this.items = []; this.pause = 0; this.made = 0; this.pile = []; this.piled = 0; this.rock = 0; this.sackHit = 0; this.doorOpen = 0; this.doorWant = 0; this.night = 0; this.queue = 0;
    this.deck(); this.bag(); this.line(); this.stand(); this.door(); this.lights(); this.tracks();
  }
  deck() {
    const d = group(this.root), plank = (x0, x1, z0, z1, y = DECK) => { const n = Math.max(1, Math.round((z1 - z0) / 0.4)), w = (z1 - z0) / n; for (let i = 0; i < n; i++) put(d, geo.box(x1 - x0, 0.1, w - 0.025, 0.015), i % 3 === 1 ? 'woodMid' : 'wood', [(x0 + x1) / 2, y - 0.05, z0 + (i + 0.5) * w]); };
    plank(-8.0, 4.1, -6.15, -1.8); plank(-8.0, -5.0, -7.75, -6.15); plank(4.1, 5.7, -5.55, -2.55); plank(4.1, 5.25, -2.55, -1.8); plank(4.08, 4.86, -1.8, -0.72);
    // skirting and legs
    put(d, geo.box(12.1, 0.22, 0.08, 0.02), 'woodDark', [-1.95, DECK - 0.2, -1.84]); put(d, geo.box(0.08, 0.22, 3.0, 0.02), 'woodDark', [5.66, DECK - 0.2, -4.05]);
    for (const x of [-7.7, -5, -2.5, 0, 2.5, 3.95]) for (const z of [-1.95, -4.0, -5.95]) put(d, geo.box(0.18, 1.1, 0.18, 0.02), 'woodDark', [x, DECK - 0.62, z]);
    // steps from the door
    for (let i = 0; i < 5; i++) { put(d, geo.box(STAIRS.w, 0.09, 0.3, 0.025), i % 2 ? 'wood' : 'woodMid', [STAIRS.x, FLOOR + 0.19 + i * 0.225, STAIRS.z0 + 0.1 + i * 0.235]); put(d, geo.box(STAIRS.w - 0.1, 0.17, 0.05, 0.01), 'woodDark', [STAIRS.x, FLOOR + 0.08 + i * 0.225, STAIRS.z0 + 0.0 + i * 0.235]); }
    for (const s of [-1, 1]) { const x = STAIRS.x + s * (STAIRS.w / 2 + 0.03); put(d, geo.box(0.09, 0.24, 1.75, 0.02), 'woodDark', [x, (FLOOR + DECK) / 2 - 0.02, STAIRS.z0 + 0.6], [-0.77, 0, 0]); for (const [z, y] of [[STAIRS.z0 + 0.02, FLOOR], [STAIRS.z0 + 1.28, DECK]]) { put(d, geo.lathe([[0, 0], [0.075, 0], [0.075, 0.1], [0.045, 0.16], [0.06, 0.42], [0.04, 0.68], [0.07, 0.74], [0.07, 0.82], [0, 0.86]], 9), 'red', [x, y, z]); put(d, geo.ball(0.075, 2), 'gold', [x, y + 0.9, z]); } put(d, geo.cyl(0.032, 0.032, 1.72, 8), 'woodLight', [x, (FLOOR + DECK) / 2 + 0.78, STAIRS.z0 + 0.65], [Math.PI / 2 - 0.74, 0, 0]); }
    // the supervisor's corner: a standing desk with paperwork, a stamp and a bell
    const k = group(d, -5.35, DECK, -3.75); put(k, geo.box(0.94, 0.07, 0.56, 0.03), 'wood', [0, 0.86, 0], [0.16, 0, 0]); put(k, geo.box(0.8, 0.16, 0.42, 0.03), 'woodDark', [0, 0.75, 0]); put(k, geo.lathe([[0, 0], [0.026, 0], [0.034, 0.03], [0, 0.05]], 10), 'brass', [0, 0.75, 0.21], [Math.PI / 2, 0, 0]); for (const x of [-0.34, 0.34]) for (const z of [-0.16, 0.16]) put(k, geo.lathe([[0, 0], [0.045, 0], [0.05, 0.06], [0.026, 0.12], [0.044, 0.4], [0.028, 0.6], [0.045, 0.68], [0, 0.7]], 9), 'woodDark', [x, 0, z]); put(k, geo.box(0.8, 0.05, 0.4, 0.01), 'woodMid', [0, 0.3, 0]);
    for (const [x, r] of [[-0.18, 0.2], [0.02, -0.1]]) put(k, geo.box(0.26, 0.012, 0.32, 0), 'cream', [x, 0.905, 0.02], [0.16, r, 0]); put(k, geo.box(0.12, 0.1, 0.12, 0.02), 'red', [0.3, 0.95, 0.02]); put(k, geo.ball(0.05, 1), 'brass', [0.3, 1.03, 0.02]); for (let i = 0; i < 4; i++) put(k, geo.box(0.34, 0.06, 0.26, 0), ['red', 'green', 'gold', 'cream'][i], [-0.15, 0.36 + i * 0.062, 0], [0, i * 0.12, 0]);
    this.root.add(bake(d, { cast: false }));
  }
  line() {
    const c = group(this.root), { x0, x1, y, z } = LINE, len = x1 - x0, cx = (x0 + x1) / 2;
    put(c, geo.box(len, 0.08, 0.72, 0), '#4a433f', [cx, y - 0.04, z]); for (const s of [-1, 1]) { put(c, geo.box(len, 0.18, 0.08, 0.01), 'wood', [cx, y - 0.02, z + s * 0.4]); put(c, geo.box(len, 0.03, 0.1, 0), 'brass', [cx, y + 0.075, z + s * 0.4]); }
    for (let x = x0 + 0.5; x < x1; x += 1.4) { for (const s of [-1, 1]) put(c, geo.lathe([[0, 0], [0.1, 0], [0.11, 0.12], [0.06, 0.22], [0.09, 0.9], [0.06, 1.4], [0.1, 1.52], [0.1, y - FLOOR - 0.06], [0, y - FLOOR - 0.06]], 9), 'woodDark', [x, FLOOR, z + s * 0.32]); put(c, geo.box(0.1, 0.1, 0.6, 0.02), 'woodDark', [x, FLOOR + 0.5, z]); put(c, geo.ball(0.035, 1), 'gold', [x, y - 0.02, z + 0.45]); }
    // hopper: toys go in on the left, wrapped presents come out; the tunnel on the right takes them to the loading bay
    const hop = group(c, x0 - 0.32, y, z); put(hop, geo.slab([[-0.42, -0.42], [0.42, -0.42], [0.5, 0.5], [-0.5, 0.5]], 0.86, 0.06), 'red', [0, 0, 0]); for (const s of [-1, 1]) put(hop, geo.slab([[-0.28, -0.26], [0.28, -0.26], [0.34, 0.36], [-0.34, 0.36]], 0.02, 0.016), 'redDeep', [0, 0, s * 0.5]); put(hop, geo.box(1.02, 0.07, 1.06, 0.01), 'brass', [0, 0.5, 0]); put(hop, geo.box(0.7, 0.03, 0.7, 0), 'black', [0, 0.53, 0]); for (const [px, pz, w, d2] of [[0, 0.45, 1, 0.1], [0, -0.45, 1, 0.1], [-0.45, 0, 0.1, 1], [0.45, 0, 0.1, 1]]) put(hop, geo.box(w, 0.22, d2, 0.02), 'redDeep', [px, 0.6, pz]); put(hop, geo.lathe([[0, 0], [0.17, 0], [0.18, 0.025], [0.13, 0.05], [0.1, 0.04], [0, 0.07]], 20), 'brass', [0, 0.08, 0.51], [Math.PI / 2, 0, 0]); put(hop, geo.box(0.9, 1.4, 0.9, 0), 'woodDark', [0, -1.1, 0]);
    const tun = group(c, x1 + 0.12, y, z); put(tun, geo.box(0.5, 0.12, 1.0, 0.02), 'red', [0, 0.78, 0]); for (const s of [-1, 1]) put(tun, geo.box(0.5, 0.86, 0.12, 0.02), 'red', [0, 0.33, s * 0.45]); put(tun, geo.box(0.42, 0.7, 0.8, 0), 'black', [0.06, 0.36, 0]); put(tun, geo.box(0.54, 0.05, 1.04, 0.01), 'brass', [0, 0.86, 0]); put(tun, geo.box(0.4, 1.7, 0.8, 0), 'woodDark', [0.05, -0.95, 0]);
    // the press: bows go on here
    const px = LINE.press; for (const s of [-1, 1]) { put(c, geo.lathe([[0, 0], [0.12, 0], [0.12, 0.08], [0.065, 0.16], [0.08, 0.6], [0.06, 1.1], [0.1, 1.2], [0.1, 1.28], [0, 1.28]], 12), 'iron', [px + s * 0.46, y - 0.06, z - 0.42]); put(c, geo.ball(0.08, 2), 'gold', [px + s * 0.5, y + 1.5, z - 0.2]); } put(c, geo.slab([[-0.58, 0], [0.58, 0], [0.58, 0.18], [0.3, 0.22], [0, 0.36], [-0.3, 0.22], [-0.58, 0.18]], 0.4, 0.025), 'red', [px, y + 1.2, z - 0.2]); put(c, geo.box(1.24, 0.05, 0.5, 0.015), 'brass', [px, y + 1.2, z - 0.2]); put(c, geo.lathe([[0, 0], [0.1, 0], [0.11, 0.02], [0.06, 0.045], [0, 0.05]], 16), 'gold', [px, y + 1.38, z + 0.02], [Math.PI / 2, 0, 0]);
    put(c, geo.box(0.16, 0.5, 0.12, 0.02), 'iron', [px + 0.62, y + 0.05, z + 0.46]);
    this.root.add(bake(c, { cast: false }));
    this.stamp = group(this.root, px, y + 1, z); put(this.stamp, geo.cyl(0.05, 0.05, 0.5, 7), 'steel', [0, 0.18, 0]); put(this.stamp, geo.box(0.44, 0.1, 0.44, 0.02), 'brass'); this.stampT = 9;
    this.crank = group(this.root, px + 0.62, y + 0.24, z + 0.54); put(this.crank, geo.cyl(0.024, 0.024, 0.44, 7), 'brass', [0, 0.22, 0]); put(this.crank, geo.ball(0.065, 1), 'red', [0, 0.46, 0]);
    this.slats = Array.from({ length: 12 }, (_, i) => put(this.root, geo.box(0.05, 0.02, 0.7, 0), '#625951', [x0 + 0.1 + (i * len) / 12, y + 0.003, z]));
    for (let i = 0; i < 4; i++) this.feed(x0 + 1 + i * 1.5);
  }
  /** A present appears on the second line. */
  feed(x = LINE.x0 - 0.1, mesh) { const i = this.made++, m = mesh || parcelMesh(i, 0.36 + (i % 3) * 0.05, 0.26 + ((i * 2) % 3) * 0.06, 0.34); this.root.add(m); m.position.set(x, LINE.y, LINE.z); this.items.push(m); return m; }
  nearest(x, r) { return this.items.filter((m) => Math.abs(m.position.x - x) < r).sort((p, q) => Math.abs(p.position.x - x) - Math.abs(q.position.x - x))[0]; }
  pick(m) { this.items.splice(this.items.indexOf(m), 1); }
  clearAt(x, r = 0.42) { return !this.items.some((m) => Math.abs(m.position.x - x) < r); }
  stand() {
    const c = group(this.root, TREE.x, 0, TREE.z), y = TREE.y; put(c, geo.cyl(1.46, 1.46, y - FLOOR - 0.12, 28), 'red', [0, (y + FLOOR) / 2 - 0.06, 0]); put(c, geo.cyl(1.5, 1.5, 0.12, 28), 'woodMid', [0, y - 0.06, 0]); put(c, geo.torus(1.48, 0.035, 5, 32), 'gold', [0, y - 0.14, 0], [Math.PI / 2, 0, 0]); put(c, geo.cyl(0.98, 0.98, 0.012, 24), 'cream', [0, y + 0.006, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; put(c, geo.box(0.05, y - FLOOR - 0.2, 0.03, 0), 'gold', [Math.sin(a) * 1.465, (y + FLOOR) / 2 - 0.08, Math.cos(a) * 1.465], [0, a, 0]); }
    this.root.add(bake(c, { cast: false }));
    const spots = [[0.5, 0.42, 0.36], [-0.42, 0.55, 0.3], [0.05, 0.7, 0.34], [-0.7, 0.1, 0.3], [0.72, -0.05, 0.3], [-0.12, 0.6, 0.24, 0.3], [0.34, 0.6, 0.22, 0.32], [-0.62, 0.4, 0.22, 0.27], [0.62, 0.4, 0.2, 0.3], [-0.3, 0.76, 0.2], [0.42, 0.72, 0.2], [-0.8, 0.26, 0.18], [0.2, 0.5, 0.2, 0.36], [-0.5, 0.3, 0.2, 0.27]];
    this.under = spots.map(([x, z, s, up = 0], i) => { const m = parcelMesh(i * 2 + (i > 4 ? 1 : 0), s, s * (0.7 + (i % 3) * 0.18), s); m.position.set(TREE.x + x, TREE.y + up, TREE.z + z); m.rotation.y = i * 1.3; this.root.add(m); return m; });
  }
  tracks() {
    const g = group(this.root, TREE.x, TREE.y, TREE.z), G = 0.11; for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2; put(g, geo.box(0.34, 0.02, 0.07, 0), 'woodDark', [Math.cos(a) * TREE.r, 0.012, Math.sin(a) * TREE.r], [0, -a, 0]); } this.root.add(bake(g, { cast: false }));
    const pts = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(Math.cos((i / 24) * Math.PI * 2) * TREE.r, 0, Math.sin((i / 24) * Math.PI * 2) * TREE.r)); this.path = new THREE.CatmullRomCurve3(pts, true); this.pathLen = this.path.getLength();
    for (const s of [-1, 1]) { const q = pts.map((p) => p.clone().multiplyScalar(1 + (s * G) / TREE.r)); put(this.root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, true), 96, 0.014, 5, true), 'steel', [TREE.x, TREE.y + 0.034, TREE.z]); }
    this.train = { s: 0, v: 0, wait: 0, cars: [], next: 1 };
    // two open wagons with a present each
    for (let i = 0; i < 2; i++) { const w = group(null), c = i ? 'green' : 'red'; put(w, geo.box(0.36, 0.05, 0.22, 0.01), 'woodDark', [0, 0.1, 0]); for (const s of [-1, 1]) { put(w, geo.box(0.36, 0.11, 0.02, 0), c, [0, 0.17, s * 0.1]); put(w, geo.box(0.02, 0.11, 0.22, 0), c, [s * 0.17, 0.17, 0]); } put(w, geo.box(0.12, 0.02, 0.03, 0), 'iron', [0.23, 0.1, 0]); const b = bake(w, { cast: false }); const p = parcelMesh(i + 1, 0.19, 0.17, 0.16); p.position.y = 0.125; b.add(p); const wheels = []; for (const x of [-0.1, 0.1]) { const ax = group(b, x, 0.06, 0); for (const s of [-1, 1]) put(ax, geo.cyl(0.05, 0.05, 0.03, 10), 'black', [0, 0, s * G], [Math.PI / 2, 0, 0]); put(ax, geo.box(0.02, 0.07, 0.29, 0), 'gold'); wheels.push(ax); } const holder = group(this.root); holder.add(b); this.train.cars.push({ o: holder, back: 0.55 + i * 0.44, wheels }); }
    this.puffs = Array.from({ length: 5 }, () => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#f3ece2', transparent: true, opacity: 0, depthWrite: false })); this.root.add(p); return { p, t: 1 }; });
  }
  door() {
    const r = this.root, { x, w, h } = DOOR, y0 = FLOOR; const f = group(r); for (const s of [-1, 1]) put(f, geo.box(0.2, h + 0.1, 0.34, 0.03), 'woodDark', [x + s * (w / 2 + 0.06), y0 + h / 2, BACK + 0.08]); put(f, geo.box(w + 0.5, 0.24, 0.38, 0.03), 'woodDark', [x, y0 + h + 0.08, BACK + 0.08]); put(f, geo.box(w, 0.06, 0.5, 0), 'woodMid', [x, y0 + 0.03, BACK]); r.add(bake(f, { cast: false }));
    // night and snow outside
    put(r, new THREE.PlaneGeometry(2.6, h + 0.6), new THREE.MeshBasicMaterial({ color: '#22365c' }), [x, y0 + h / 2, BACK - 1.7]); put(r, new THREE.PlaneGeometry(2.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a9c0e0' }), [x, y0 + 0.01, BACK - 0.95]);
    const l = this.leaf = group(r, x - w / 2, y0, BACK + 0.04), b = group(null); for (let i = 0; i < 5; i++) put(b, geo.box(w / 5 - 0.012, h - 0.04, 0.09, 0.015), i % 2 ? '#7c3b26' : '#87422b', [(i + 0.5) * (w / 5), h / 2, 0]); for (const y of [0.45, h - 0.5]) put(b, geo.box(w - 0.06, 0.14, 0.13, 0.02), 'iron', [w / 2, y, 0]); put(b, geo.ball(0.075, 1), 'brass', [w - 0.14, 1.35, 0.11]); l.add(bake(b, { cast: false }));
  }
  /** Fairy lights sit on the real branches: rays find the surface. Without the model they follow its cone. */
  lights(tree) {
    const N = 74, C = ['#ffcf73', '#ff7a55', '#ffe3a8', '#8fd17a', '#8ecbff'].map((c) => new THREE.Color(c)), ray = new THREE.Raycaster(), H = 2.9, pos = new Float32Array(N * 3); this.bulbTint = Array.from({ length: N }, (_, i) => C[i % 5]); tree?.updateMatrixWorld(true);
    for (let i = 0; i < N; i++) { const u = 0.26 + 0.62 * (((i * 0.7549) % 1) ** 1.15), a = i * 2.4, y = TREE.y + u * H, dx = Math.sin(a), dz = Math.cos(a); let r = (1 - u) * 1.25; if (tree) { ray.set(new THREE.Vector3(TREE.x + dx * 3, y, TREE.z + dz * 3), new THREE.Vector3(-dx, 0, -dz)); const hit = ray.intersectObject(tree, true)[0]; r = hit ? 3 - hit.distance + 0.02 : 0; } pos.set([TREE.x + dx * r, y, TREE.z + dz * r], i * 3); }
    this.bulbs?.removeFromParent(); this.glows?.removeFromParent(); const m = new THREE.Matrix4(); this.bulbs = new THREE.InstancedMesh(geo.ball(0.034, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), N); for (let i = 0; i < N; i++) { m.makeTranslation(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); this.bulbs.setMatrixAt(i, m); this.bulbs.setColorAt(i, this.bulbTint[i]); } this.root.add(this.bulbs);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); this.glows = new THREE.Points(g, new THREE.PointsMaterial({ map: softDot(), size: 0.34, vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); this.root.add(this.glows); this.dress(this.night || 1);
  }
  /** The room fills up as Christmas gets closer. */
  dress(night) {
    this.night = night; const n = Math.min(5, night) - 1; this.bulbN = [16, 24, 42, 58, 74][n]; this.bulbs.count = this.bulbN; this.glows.geometry.setDrawRange(0, this.bulbN); const u = [3, 5, 6, 10, 14][n]; this.under.forEach((m, i) => (m.visible = i < u)); this.minor?.forEach((m, i) => (m.visible = night >= [2, 4][i]));
  }
  async load() {
    const P = async (name, x, y, z, yaw = 0) => { const d = await loadDecor(name); if (!d) return null; const g = group(this.root, x, y, z); g.rotation.y = yaw; g.add(d.root); g.userData.size = d.size; return g; }, soft = (o, cast = false) => { o?.traverse((m) => { if (m.isMesh) m.castShadow = cast; }); return o; };
    const [tree, sack, horse, nut, wreath, train] = await Promise.all([P('christmas_tree', TREE.x, TREE.y, TREE.z, -0.35), P('gift_sack', 7.75, FLOOR, -2.9, -0.3), P('rocking_horse', -6.9, DECK, -3.1, 1.05), P('nutcracker', -3.05, DECK, -4.95, 0.12), P('wreath', 0, 0, 0), P('toy_train', 0, 0, 0)]);
    if (tree) { soft(tree); this.lights(tree); this.star = halo(this.root, '#ffd76a', 1.1, [TREE.x, TREE.y + 2.78, TREE.z + 0.2], 0.5); }
    this.sack = soft(sack); if (horse) { soft(horse); const s = horse.userData.size, piv = group(horse); piv.add(horse.children[0]); this.horse = { g: horse, piv, R: s.y * 1.35, x: horse.position.x, z: horse.position.z }; }
    if (nut) { soft(nut); this.minor = [[-3.42, 0.02], [2.92, 0.02]].map(([x, y]) => { const m = nut.clone(true); m.scale.setScalar(0.3); m.position.set(x, y - 0.06, BACK + 0.28); this.root.add(m); return m; }); nut.scale.setScalar(0.74); }
    if (wreath) { soft(wreath); wreath.scale.setScalar(1); wreath.position.set(DOOR.w / 2, 1.95, 0.075); this.leaf.add(wreath); }
    if (train) { soft(train); train.position.set(0, 0, 0); const e = group(this.root); train.rotation.y = Math.PI; train.position.y = 0.044; e.add(train); this.lamp = halo(e, '#ffe2a0', 0.5, [0.4, 0.26, 0], 0.8); this.train.cars.unshift({ o: e, back: 0, wheels: [] }); this.train.engine = e; }
    this.dress(this.night || 1);
  }
  /** Santa's own sack: it stands on the floor between the deck and the slide, mouth wide open. The slide ends over it and the
   *  loader reaches into it from the deck, so every wrapped present in the room goes in here. */
  bag() {
    const g = (this.sackG = group(this.root, SACK.x, FLOOR, SACK.z)), N = 44, H = SACK.top - FLOOR, prof = [[0.55, 0], [0.88, 0.05], [1.12, 0.3], [1.2, 0.62], [1.14, 0.98], [0.98, 1.36], [0.84, 1.68], [0.8, 1.88], [0.88, H]], velvet = new THREE.MeshStandardMaterial({ color: '#a81f22', roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
    // soft cloth: gathers that deepen toward the mouth, a sag to one side
    const sheet = (pts, k = 1) => { const pos = [], uv = [], idx = []; pts.forEach(([r, y], q) => { for (let a = 0; a <= N; a++) { const t = (a / N) * Math.PI * 2, h = y / H, f = 1 + (Math.sin(t * 11 + h * 2) * 0.03 + Math.sin(t * 5 + 1 + h * 3) * 0.035) * (0.4 + h) + Math.sin(t * 2 + 0.6) * 0.03 * (1 - h); pos.push(Math.cos(t) * r * f * k, y + Math.sin(t * 3 + 1) * 0.035 * h, Math.sin(t) * r * f * k); uv.push(a / N, h); if (q && a < N) { const i0 = (q - 1) * (N + 1) + a, i1 = q * (N + 1) + a; idx.push(i0, i1, i1 + 1, i0, i1 + 1, i0 + 1); } } }); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); o.computeVertexNormals(); return o; };
    const body = put(g, sheet(prof), velvet); body.castShadow = body.receiveShadow = true;
    put(g, sheet([[0.88, H], [0.8, H - 0.12], [0.84, H - 0.5], [0.98, H - 0.95], [0, H - 0.97]], 0.97), new THREE.MeshStandardMaterial({ color: '#5e1114', roughness: 1, side: THREE.DoubleSide }));
    const trim = group(null); for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI * 2; put(trim, geo.ball(0.13, 1), 'snow', [Math.cos(t) * 0.9, H + Math.sin(t * 3 + 1) * 0.035 + (i % 2) * 0.018, Math.sin(t) * 0.9], [i, i * 2, 0], [1.05, 0.9, 1.05]); }
    // a loose gold cord with tassels, a patch and a star
    put(trim, geo.torus(0.86, 0.032, 6, 40), 'gold', [0, H - 0.3, 0], [Math.PI / 2, 0.05, 0]); for (const [t, l] of [[1.95, 0.42], [2.12, 0.56]]) { const x = Math.cos(t) * 0.98, z = Math.sin(t) * 0.98; put(trim, geo.cyl(0.018, 0.018, l, 6), 'gold', [x, H - 0.3 - l / 2, z]); put(trim, geo.lathe([[0, 0], [0.07, 0], [0.05, 0.09], [0.028, 0.13], [0.045, 0.17], [0, 0.2]], 9), 'gold', [x, H - 0.45 - l, z]); }
    const star = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.13 : 0.3; return [+(Math.cos(a) * r).toFixed(3), +(Math.sin(a) * r).toFixed(3)]; }); put(trim, geo.slab(star, 0.03, 0.015), 'gold', [Math.cos(2.35) * 1.13, H * 0.52, Math.sin(2.35) * 1.13], [-0.12, Math.PI / 2 - 2.35, 0.1]);
    g.add(bake(trim)); this.inside = group(g, 0, H, 0); this.inBag = 0;
  }
  /** One more present on the heap in the sack: it rises as it fills, and once it is brimful the newest one goes on top. */
  stuff(pattern) {
    const n = this.inBag++, layer = Math.floor(n / 5), k = n % 5, a = k * 1.2566 + layer * 0.7, r = k === 4 && layer % 2 ? 0.05 : 0.42, s = 0.36 + ((n * 7) % 4) * 0.035; if (this.inside.children.length > 24) this.inside.children[0].removeFromParent();
    const m = parcelMesh(pattern ?? n, s, s * 0.85, s * 0.94), y = Math.min(-0.72 + layer * 0.26, 0.02 + (n % 3) * 0.05); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.rotation.set(Math.sin(n * 2.3) * 0.3, n * 1.1, Math.cos(n * 1.7) * 0.3); m.userData.pop = 1; this.inside.add(m); this.sackHit = 1;
  }
  addPile() {}
  clearPile() { this.inside.clear(); this.inBag = 0; }
  /** A parcel is let go over something it falls into: the hopper, or the sack, where it stays in sight. */
  swallow(m, bag = false) { this.down ??= []; this.down.push({ m, t: 0, y: m.position.y, bag }); if (bag) this.sackHit = 1; }
  update(dt, power = 1) {
    this.t += dt; const t = this.t;
    // second line: stops while somebody has a hand on it
    this.pause = Math.max(0, this.pause - dt); const v = this.pause > 0 ? 0 : LINE.speed, len = LINE.x1 - LINE.x0;
    if (v) { for (const s of this.slats) { s.position.x += v * dt; if (s.position.x > LINE.x1) s.position.x -= len; } for (let i = this.items.length - 1; i >= 0; i--) { const m = this.items[i]; m.position.x += v * dt; if (m.position.x > LINE.x1 + 0.2) { m.removeFromParent(); this.items.splice(i, 1); } } if (this.queue > 0 && this.clearAt(LINE.x0, 0.7)) { this.queue--; this.feed(); } }
    if (!this.stamped && this.stampT > 1 && this.items.some((m) => Math.abs(m.position.x - LINE.press) < 0.03)) this.stampT = 0; this.stampT += dt; const k = this.stampT < 0.5 ? Math.sin((this.stampT / 0.5) * Math.PI) : 0; this.stamp.position.y = LINE.y + 1 - k * 0.52; this.crank.rotation.x = 0.35 + clamp(this.pull || 0, 0, 1) * 0.9;
    // rocking on the runners: it rolls, so the ground contact travels with the angle
    if (this.horse) { this.rock = Math.max(0, this.rock - dt * 0.05); const h = this.horse, a = Math.sin(t * 2.1) * (0.025 + this.rock * 0.15), yaw = h.g.rotation.y, s = h.R * a; h.piv.rotation.x = a; h.piv.position.set(0, h.R - h.R * Math.cos(a), -h.R * Math.sin(a)); h.g.position.set(h.x + Math.sin(yaw) * s, DECK, h.z + Math.cos(yaw) * s); }
    this.sackHit = Math.max(0, this.sackHit - dt * 1.6); { const q = Math.sin(this.sackHit * 16) * 0.035 * this.sackHit; this.sackG.scale.set(1 + q, 1 - q * 0.8, 1 + q); }
    for (const p of this.inside.children) if (p.userData.pop > 0) { p.userData.pop = Math.max(0, p.userData.pop - dt * 3); const s = p.userData.size, z = 1 - p.userData.pop ** 2; p.scale.set(s.x * z, s.y * z, s.z * z); }
    if (this.down) this.down = this.down.filter((q) => { q.t += dt; q.m.position.y = q.y - smooth(q.t / 0.45) * 0.5; if (q.t < 0.45) return true; q.m.removeFromParent(); if (q.bag) this.stuff(); return false; });
    // the train slows into its stop at the front of the tree, waits, and goes round again
    const T = this.train; T.wait -= dt; const stop = this.pathLen * 0.22, left = (stop - (T.s % this.pathLen) + this.pathLen) % this.pathLen, near = T.laps >= T.next && left < 0.55; T.v = damp(T.v, T.wait > 0 ? 0 : near ? 0.05 + left * 0.55 : 0.42, 3, dt);
    if (near && left < 0.02 && T.wait <= 0) { T.wait = 4; T.next = T.laps + 2; } const s0 = T.s; T.s += T.v * dt; T.laps = Math.floor((T.s - stop) / this.pathLen) + 1; if (T.wait > 0) T.s = s0;
    for (const c of T.cars) { const u = ((((T.s - c.back) / this.pathLen) % 1) + 1) % 1, p = this.path.getPointAt(u), d = this.path.getTangentAt(u); c.o.position.set(TREE.x + p.x, TREE.y + 0.005, TREE.z + p.z); c.o.rotation.y = Math.atan2(-d.z, d.x); c.wheels.forEach((w) => (w.rotation.z -= (T.wait > 0 ? 0 : T.v * dt) / 0.05)); }
    if (T.engine) { this.puffT = (this.puffT || 0) - dt; if (this.puffT < 0 && T.wait <= 0) { this.puffT = 0.42; const q = this.puffs.find((x) => x.t >= 1); if (q) { q.t = 0; T.engine.localToWorld(q.p.position.set(0.24, 0.5, 0)); this.root.worldToLocal(q.p.position); } } } for (const q of this.puffs) { q.t = Math.min(1, q.t + dt * 0.7); q.p.position.y += dt * 0.25; q.p.scale.setScalar(0.1 + q.t * 0.24); q.p.material.opacity = Math.sin(q.t * Math.PI) * 0.35; }
    // bulbs
    const col = this.glows.geometry.attributes.color, c = Scenery.c; for (let i = 0; i < this.bulbN; i++) { const g = (0.84 + 0.16 * Math.sin(t * (1.1 + (i % 4) * 0.23) + i * 1.9)) * power; c.copy(this.bulbTint[i]).multiplyScalar(g); this.bulbs.setColorAt(i, c); col.setXYZ(i, c.r, c.g, c.b); } this.bulbs.instanceColor.needsUpdate = col.needsUpdate = true;
    this.doorOpen = damp(this.doorOpen, this.doorWant, 4, dt); this.leaf.rotation.y = this.doorOpen * 1.75;
  }
}
Scenery.c = new THREE.Color();

