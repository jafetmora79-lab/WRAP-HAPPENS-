// Shapes for the wrapping. No cloth simulation: a panel is a grid of columns, each column a chain of paper segments whose
// directions are blended from "lying open on the desk" to "hugging the parcel". Segment lengths never change, so the paper
// bends instead of stretching. The same panels are the finished parcel; nothing is swapped at the end.
//   extrude  a front silhouette pulled through a depth (boxes, wedges, arches, discs): two sides and two ends
//   radial   a silhouette spun round an upright axis, with an elliptical or rectangular cross-section
//   roll     a lying tube with twisted ends
import * as THREE from 'three';
import { geo, put, group, paperTexture, ribbonMat, shadows, canvasTexture } from './kit.js';
import { clamp, lerp, smooth } from '../core/util.js';

const PI = Math.PI, ROWS = 20;
const back = new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.92, side: THREE.BackSide });
const fronts = [];
export const frontMat = (i) => (fronts[i] ??= new THREE.MeshStandardMaterial({ map: paperTexture(i), roughness: 0.62, side: THREE.FrontSide }));
const edgeMat = () => new THREE.MeshBasicMaterial({ color: '#ffb03a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const cardMat = () => (cardMat.m ??= new THREE.MeshStandardMaterial({ map: canvasTexture(256, 256, (x) => { x.fillStyle = '#bd8a54'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#c4925b' : '#b4814c'; x.globalAlpha = 0.5; x.fillRect(0, i * 4, 256, 2); } for (let i = 0; i < 90; i++) { x.globalAlpha = 0.18; x.fillStyle = '#8c6238'; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 14, 1.5); } }), roughness: 0.95 }));

/** Grid of paper. cols: [{x, z, dx, dz, pts: [[out, up]...], u}] with the same number of points in every column. */
export class Panel {
  constructor(parent, cols, { pattern = 0, rest = [0.14, 0.75], y = 0.012, flip = false } = {}) {
    this.cols = cols; this.rest = rest; this.y = y; const nc = cols.length, segs = cols[0].pts.length - 1;
    // give every straight stretch its own rows, so creases fall exactly on a row
    const len = Array.from({ length: segs }, (_, k) => Math.max(...cols.map((c) => Math.hypot(c.pts[k + 1][0] - c.pts[k][0], c.pts[k + 1][1] - c.pts[k][1])))), total = len.reduce((a, b) => a + b, 0), rows = [];
    len.forEach((l, k) => { const n = Math.max(1, Math.round((l / total) * ROWS)); for (let i = 0; i < n; i++) rows.push([k, 1 / n]); });
    this.rows = rows.length; this.len = total;
    for (const c of cols) { let prev = null; c.seg = rows.map(([k, f]) => { const dx = c.pts[k + 1][0] - c.pts[k][0], dy = c.pts[k + 1][1] - c.pts[k][1]; let a = Math.atan2(dy, dx); if (prev !== null) { while (a < prev - PI) a += 2 * PI; while (a > prev + PI) a -= 2 * PI; } prev = a; return [Math.hypot(dx, dy) * f, a]; }); }
    for (const c of cols) if (c.xAt) { let q = 0; c.xs = [c.xAt(0)]; for (const [ds] of c.seg) c.xs.push(c.xAt((q += ds))); }
    const n = (this.rows + 1) * nc, g = this.g = new THREE.BufferGeometry(), idx = [], edge = [], uv = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    cols.forEach((c, j) => { let s = 0; for (let i = 0; i <= this.rows; i++) { uv[(i * nc + j) * 2] = s * 1.05; uv[(i * nc + j) * 2 + 1] = c.u * 1.05; s += c.seg[Math.min(i, this.rows - 1)][0]; } });
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (let i = 0; i < this.rows; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, q = flip ? [a, a + nc + 1, a + 1, a, a + nc, a + nc + 1] : [a, a + 1, a + nc + 1, a, a + nc + 1, a + nc]; idx.push(...q); if (i >= this.rows - 3) edge.push(...q); }
    g.setIndex(idx); this.root = group(parent);
    this.a = new THREE.Mesh(g, frontMat(pattern)); this.b = new THREE.Mesh(g, back);
    const e = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) e.setAttribute(k, g.attributes[k]); e.setIndex(edge); this.edge = new THREE.Mesh(e, edgeMat()); this.edge.renderOrder = 4;
    for (const m of [this.a, this.b, this.edge]) { m.frustumCulled = false; this.root.add(m); } this.a.castShadow = this.a.receiveShadow = this.b.receiveShadow = true;
    this.key = ''; this.t = 0;
  }
  /** Walks one column; calls back with every point. */
  walk(c, t, unroll, wob, flap, out) {
    let r = c.pts[0][0], y = this.y + c.pts[0][1]; const n = this.rows; out(0, r, y);
    for (let i = 0; i < n; i++) {
      const [ds, goal] = c.seg[i], q = (i + 0.5) / n, rest = this.rest[0] + q * this.rest[1] + Math.sin(q * 3 + wob + c.u * 2) * (0.03 + flap * 0.4) * (0.3 + q), k = smooth(clamp(t * 1.75 - q * 0.75, 0, 1)), a = lerp(rest, goal, k);
      r += Math.cos(a) * ds * unroll; y = Math.max(this.y, y + Math.sin(a) * ds * unroll); out(i + 1, r, y);
    }
  }
  shape(t, unroll = 1, wob = 0, flap = 0) {
    const key = `${t.toFixed(4)}|${unroll.toFixed(3)}|${t > 0.995 ? 0 : wob.toFixed(2)}`; this.t = t; if (key === this.key) return; this.key = key;
    const p = this.g.attributes.position, nc = this.cols.length;
    this.cols.forEach((c, j) => this.walk(c, t, unroll, wob, flap, (i, r, y) => p.setXYZ(i * nc + j, c.xs ? c.xs[i] : c.x + c.dx * r, y, c.z + c.dz * r)));
    p.needsUpdate = true; this.g.computeVertexNormals();
  }
  /** Where a spot of the paper would be at progress t. */
  point(row, col, t, out) { const c = this.cols[col]; this.walk(c, t, 1, 0, 0, (i, r, y) => { if (i === row) out.set(c.xs ? c.xs[i] : c.x + c.dx * r, y, c.z + c.dz * r); }); return out; }
  /** Row and column under a ray, or null. */
  hit(ray) { const h = ray.intersectObject(this.a, false)[0] || ray.intersectObject(this.b, false)[0]; if (!h) return null; const nc = this.cols.length; return { row: Math.max(3, Math.floor(Math.max(h.face.a, h.face.b, h.face.c) / nc)), col: h.face.a % nc, d: h.distance }; }
  get grips() { const nc = this.cols.length; return [[this.rows, nc >> 1], [this.rows, 1], [this.rows, nc - 2], [Math.round(this.rows * 0.7), nc >> 1]]; }
  dispose() { this.g.dispose(); this.edge.geometry.dispose(); this.edge.material.dispose(); }
}

/** A stiff cardboard lid flap on a hinge. */
export class Card {
  constructor(parent, side, w, h, d, lift = 0) {
    this.side = side; const lat = side === 'cL' || side === 'cR', s = side === 'cL' || side === 'cB' ? -1 : 1, L = (lat ? w : d) - 0.006, W = (lat ? d : w) * 2 - 0.03; this.L = L; this.W = W;
    this.pivot = group(parent, lat ? s * w : 0, h + lift, lat ? 0 : s * d); this.pivot.rotation.y = lat ? (s > 0 ? 0 : PI) : (s > 0 ? -PI / 2 : PI / 2); this.arm = group(this.pivot);
    const g = new THREE.BoxGeometry(L, 0.016, W).translate(L / 2, 0, 0); this.a = this.b = put(this.arm, g, cardMat()); shadows(this.arm); this.edge = put(this.arm, new THREE.BoxGeometry(0.07, 0.024, W).translate(L - 0.03, 0, 0), edgeMat()); this.edge.renderOrder = 4; this.edge.castShadow = false;
    this.rows = 10; this.cols = { length: 5 }; this.open = side === 'cB' ? 1.05 : -0.75;                    // the far one stands up, or nobody could reach it
  }
  angle(t) { return lerp(this.open, PI, smooth(t)); }
  shape(t, unroll = 1, wob = 0, flap = 0) { this.t = t; this.arm.rotation.z = this.angle(t) + (t < 0.99 ? Math.sin(wob) * 0.02 : 0) - flap; }
  point(row, col, t, out) { const a = this.angle(t), r = (row / 10) * this.L; out.set(Math.cos(a) * r, Math.sin(a) * r, ((col - 2) / 4) * this.W); return out.applyEuler(this.pivot.rotation).add(this.pivot.position); }
  hit(ray) { const h = ray.intersectObject(this.a, false)[0]; if (!h) return null; const p = this.arm.worldToLocal(h.point.clone()); return { row: Math.max(3, Math.round((p.x / this.L) * 10)), col: clamp(Math.round((p.z / this.W) * 4 + 2), 0, 4), d: h.distance }; }
  get grips() { return [[10, 2], [10, 0], [10, 4]]; }
  dispose() { this.edge.material.dispose(); }
}
/** The loose end of a rolled tube, twisted shut like a sweet wrapper. */
export class Twist {
  constructor(parent, s, half, rad, pattern) {
    Object.assign(this, { s, half, rad }); this.rows = 12; this.n = 18; this.cols = { length: this.n + 1 }; const n = (this.rows + 1) * (this.n + 1), g = this.g = new THREE.BufferGeometry(), idx = [], edge = [], uv = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i <= this.rows; i++) for (let j = 0; j <= this.n; j++) uv.push((half + (i / this.rows) * 0.34) * 1.05, (j / this.n) * 2 * PI * rad * 1.05); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    for (let i = 0; i < this.rows; i++) for (let j = 0; j < this.n; j++) { const a = i * (this.n + 1) + j, b = a + this.n + 1, q = s > 0 ? [a, a + 1, b + 1, a, b + 1, b] : [a, b + 1, a + 1, a, b, b + 1]; idx.push(...q); if (i > this.rows - 4) edge.push(...q); } g.setIndex(idx);
    this.root = group(parent); this.a = new THREE.Mesh(g, frontMat(pattern)); this.b = new THREE.Mesh(g, back); const e = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) e.setAttribute(k, g.attributes[k]); e.setIndex(edge); this.edge = new THREE.Mesh(e, edgeMat()); this.edge.renderOrder = 4;
    for (const m of [this.a, this.b, this.edge]) { m.frustumCulled = false; this.root.add(m); } this.a.castShadow = this.a.receiveShadow = true; this.v = new THREE.Vector3();
  }
  point(row, col, t, out) {
    const q = row / this.rows, k = smooth(t), x = this.half - 0.02 + q * 0.34, neck = clamp(q / 0.38, 0, 1), fan = clamp((q - 0.45) / 0.55, 0, 1), closed = lerp(lerp(this.rad, 0.035, smooth(neck)), 0.15, fan * fan), r = lerp(this.rad * (1 + q * 0.12), closed, k) * (1 + (col % 2 ? 0.16 : -0.1) * k * neck), a = (col / this.n) * 2 * PI + k * neck * 2.6 * this.s;
    return out.set(this.s * (x - k * 0.05), this.rad + 0.012 + Math.sin(a) * r, Math.cos(a) * r);
  }
  shape(t) { if (t === this.t) return; this.t = t; const p = this.g.attributes.position; let n = 0; for (let i = 0; i <= this.rows; i++) for (let j = 0; j <= this.n; j++) { this.point(i, j, t, this.v); p.setXYZ(n++, this.v.x, this.v.y, this.v.z); } p.needsUpdate = true; this.g.computeVertexNormals(); }
  hit(ray) { const h = ray.intersectObject(this.a, false)[0] || ray.intersectObject(this.b, false)[0]; return h ? { row: Math.max(6, Math.floor(h.face.a / (this.n + 1))), col: h.face.a % (this.n + 1), d: h.distance } : null; }
  get grips() { return [[this.rows, 4], [this.rows, 14], [6, 4]]; }
  dispose() { this.g.dispose(); this.edge.geometry.dispose(); this.edge.material.dispose(); }
}

/** Ribbon or tape along a list of [point, across, normal]; `grow(k)` shows the first part of it. Tape gets pinked ends. */
export class Band {
  constructor(parent, pts, width, material, lift = 0, pinked = false) {
    const n = pts.length, pos = [], idx = [], uv = [], add = (p, a, nrm, s, u) => { const w = (s * width) / 2; pos.push(p.x + a.x * w + (nrm?.x || 0) * lift, p.y + a.y * w + (nrm?.y || 0) * lift, p.z + a.z * w + (nrm?.z || 0) * lift); uv.push(u / width, (s + 1) / 2); };
    let run = 0; this.n = n - 1; this.tip = 0; const us = pts.map(([p], i) => (run += i ? p.distanceTo(pts[i - 1][0]) : 0));
    pts.forEach(([p, a, nrm], i) => { for (const s of [-1, 1]) add(p, a, nrm, s, us[i]); if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); });
    if (pinked) { this.tip = 12; const ends = [0, 1].map((e) => { const [p, a, nrm] = pts[e ? n - 1 : 0], q = pts[e ? n - 2 : 1][0], dir = p.clone().sub(q).normalize(), out = []; for (let t = 0; t < 4; t++) { const s = -1 + t * 0.5, k = pos.length / 3, u = us[e ? n - 1 : 0]; add(p, a, nrm, s, u); add(p, a, nrm, s + 0.5, u); add(p.clone().addScaledVector(dir, width * 0.2), a, nrm, s + 0.25, u + (e ? 1 : -1) * width * 0.2); out.push(k, k + 1, k + 2); } return out; }); idx.unshift(...ends[0]); idx.push(...ends[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.m = put(parent, g, material); this.m.receiveShadow = true; this.grow(0);
  }
  /** back: it is being laid from the far end. */
  grow(k, back = false) { this.m.visible = k > 0.01; const q = Math.ceil(clamp(k, 0, 1) * this.n) * 6, all = this.n * 6; this.m.geometry.setDrawRange(back ? this.tip + all - q : 0, this.tip + q + (q >= all ? this.tip : 0)); }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Z = V(0, 0, 1);
/** Clear sticky tape: you see the paper through it; only its edges, a soft sheen and a passing highlight give it away. */
const tapeMat = () => (tapeMat.m ??= new THREE.MeshStandardMaterial({ map: canvasTexture(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.fillStyle = 'rgba(226,236,240,.34)'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(120,142,156,.55)'; x.fillRect(0, 0, 64, 4); x.fillRect(0, 60, 64, 4); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, 4, 64, 4); x.fillRect(0, 56, 64, 4); x.fillStyle = 'rgba(255,255,255,.26)'; x.beginPath(); x.moveTo(12, 64); x.lineTo(34, 0); x.lineTo(50, 0); x.lineTo(28, 64); x.fill(); }, { repeat: [1, 1] }), transparent: true, depthWrite: false, roughness: 0.16, envMapIntensity: 1.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
/** The short pieces that hold one fold shut. Each one goes down as the roll comes past it. */
class Tapes {
  constructor(root, pieces) { this.parts = pieces.map(([u, pts]) => ({ u, band: new Band(root, pts, 0.1, tapeMat(), 0.004, true) })); for (const p of this.parts) p.band.m.renderOrder = 2; }
  grow(k, back = false) { for (const { u, band } of this.parts) band.grow(k >= 1 ? 1 : clamp((k - (back ? 1 - u : u) + 0.07) / 0.14, 0, 1)); }
  count(k, back = false) { return this.parts.filter(({ u }) => k >= (back ? 1 - u : u)).length; }
}
/** Densifies a polyline so bands bend smoothly over it. */
const dense = (pts, step = 0.05) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return out; };
const at = (pts, y) => { for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y) { const a = pts[i - 1], b = pts[i]; return b[1] - a[1] < 1e-6 ? b[0] : lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); } return pts[pts.length - 1][0]; };
const outline = (shape, w, h) => {
  if (shape === 'arch') { const p = [[w, 0], [w, h - w]]; for (let i = 1; i <= 8; i++) { const a = (i / 8) * PI / 2; p.push([Math.cos(a) * w, h - w + Math.sin(a) * w]); } return p; }
  if (shape === 'disc') { const p = [[w * 0.72, 0], [w * 0.74, 0.12]], c = h - w * 1.02; for (let i = -3; i <= 8; i++) { const a = (i / 8) * PI / 2; p.push([Math.max(Math.cos(a) * w, 0), c + Math.sin(a) * w * 1.02]); } return p; }
  if (shape === 'wedge') return [[w, 0], [w * 0.8, h], [0, h]];
  return [[w, 0], [w, h], [0, h]];
};
/** Height profiles [radius share, height share] for upright parcels. */
const TALL = [[0.74, 0], [0.86, 0.28], [0.88, 0.4], [1, 0.54], [1, 0.76], [0.56, 0.88]], NECK = [[0.56, 0.88], [0.3, 0.955], [0.1, 1], [0.13, 1.06], [0.3, 1.16]];

/** Something soft and seated: a wide lap, a pinched neck, a round head. */
const SOFT = [[0.84, 0], [0.97, 0.1], [1, 0.26], [0.92, 0.42], [0.7, 0.53], [0.76, 0.66], [0.72, 0.78], [0.56, 0.88]];
/** ...with two feet sticking out in front, and paper that never lies quite flat over plush. */
const lap = (a, y) => { const f = Math.max(0, 1 - y / 0.36), q = f * f * (3 - 2 * f), foot = (c) => { const d = Math.atan2(Math.sin(a - c), Math.cos(a - c)) / 0.36; return Math.exp(-d * d); }; return 1 + 0.3 * q * (foot(PI / 2 - 0.68) + foot(PI / 2 + 0.68)) + 0.03 * Math.sin(a * 3 + y * 11) * clamp((0.85 - y) * 6, 0, 1); };

/** Builds everything one parcel needs. Returns { panels, core, tapes, seams, ribbons, bowAt, crate, dim } in station space. */
export function buildParcel(parent, h, scale, pattern, { giant = 1 } = {}) {
  const [w, H, d] = h.fit.map((v) => v * scale), root = group(parent), paper = frontMat(pattern), rib = ribbonMat(pattern), out = { root, panels: {}, tapes: [], seams: [], ribbons: [], dim: { w: w * 2, h: H, d: d * 2 }, wrap: h.wrap };
  const base = out.base = put(root, new THREE.PlaneGeometry(1, 1), back.clone(), [0, 0.008, 0], [-PI / 2, 0, 0]); base.material.side = THREE.DoubleSide; base.receiveShadow = true;
  /* path: where the roll travels along the fold; pieces: [how far along, strip across the fold]; up: away from the paper */ const tape = (path, pieces, up) => { path.up = up; out.seams.push(path); out.tapes.push(new Tapes(root, pieces)); }, ribbon = (pts, wd = 0.11) => out.ribbons.push(new Band(root, pts, wd, rib, 0.012));

  const extrude = (shape, ids) => {
    const E = 0.012, half = outline(shape, w, H), sil = (e) => { const o = outline(shape, w + e, H + e); o[0][1] = 0; return o; }, lat = 5;
    base.scale.set(half[0][0] * 2, d * 2, 1); const zb = d * 0.3;                       // ribbons cross a little toward the player
    // sides follow the silhouette up and over, past the middle by a finger
    for (const [id, s, e] of [[ids[0], -1, 0.004], [ids[1], 1, 0.012]]) {
      const o = sil(e), pts = o.map(([x, y]) => [x - o[0][0], y]); pts.push([-o[0][0] - 0.07, H + e]);
      out.panels[id] = new Panel(root, Array.from({ length: lat }, (_, j) => { const v = (j / (lat - 1) - 0.5) * -s; return { x: s * o[0][0], z: v * 2 * (d + 0.004), dx: s, dz: 0, pts, u: v * 2 * d }; }), { pattern });
    }
    // ends stand up against the flat faces, keep to the silhouette, and tuck over the edge
    for (const [id, s] of [[ids[2], 1], [ids[3], -1]]) {
      const cols = 9, round = shape && shape !== 'wedge', tuck = shape ? 0.1 : d * 0.86;
      out.panels[id] = new Panel(root, Array.from({ length: cols }, (_, j) => {
        const k = (j / (cols - 1) - 0.5) * 2 * s, top = round ? topAt(half, Math.abs(k) * w * 0.995) : H, wide = (y) => at(round ? half : half.slice(0, 2), Math.min(y, H));
        const xAt = (q) => { const y = Math.min(q, top), x = round ? Math.sign(k) * Math.min(Math.abs(k) * w, wide(y)) : k * wide(y); return q > top && !round ? x * lerp(1, 0.55, (q - top) / tuck) : x; };
        return { x: xAt(0), xAt, z: s * (d + 0.02), dx: 0, dz: s, pts: [[0, 0], [0, top + 0.02], [-tuck, top + 0.026]], u: k * w };
      }), { pattern, rest: s > 0 ? [0.1, 0.5] : [0.2, 0.8] });
    }
    const E2 = 0.036, top = dense(sil(E2)), over = [...top.map(([x, y]) => [V(-x, y, zb), Z, V(-0.4, 0.8, 0)]), ...top.slice(0, -1).reverse().map(([x, y]) => [V(x, y, zb), Z, V(0.4, 0.8, 0)])];
    ribbon(over); const fr = dense([[d + E2 + 0.016, 0], [d + E2 + 0.016, H + E2], [0, H + E2]]); ribbon([...fr.map(([z, y]) => [V(0, y, z), X, V(0, 0.8, 0.5)]), ...fr.slice(0, -1).reverse().map(([z, y]) => [V(0, y, -z), X, V(0, 0.8, -0.5)])].map(([p, a, n]) => [p, a.clone().multiplyScalar(-1), n]));
    // the front flap folds over the top edge: its hem is taped down there. Giants also get their front corners done, where side meets front
    const cap = !shape, hem = cap ? d * 0.14 : d - 0.09, reach = half[half.length - 2][0], span = cap ? w * 0.52 : (shape === 'wedge' ? reach : w) * 0.8, up = (x) => (shape && shape !== 'wedge' ? topAt(half, Math.abs(x)) : H) + 0.042, slope = (x) => V(0.02, up(x + 0.01) - up(x - 0.01), 0).normalize();
    for (let i = 0; i < giant; i++) {
      if (i === 0) { const xs = [-0.86, -0.42, 0.42, 0.86].filter((_, k) => span > 0.34 || k % 3 === 0); tape(Array.from({ length: 25 }, (_, k) => { const x = lerp(-span, span, k / 24); return V(x, up(x), hem); }), xs.map((q) => { const x = q * span, a = slope(x), n = V(-a.y, a.x, 0), run = cap ? [[hem - 0.13, 0], [hem - 0.03, 0], [hem + 0.03, 0], [hem + 0.13, 0]] : [[hem - 0.1, -0.012], [hem, 0], [d + 0.012, 0], [d + 0.028, -0.02], [d + 0.028, -0.1]]; return [(q + 1) / 2, dense(run).map(([z, o]) => [V(x, up(x), z).addScaledVector(n, o), a, z > d + 0.02 ? V(0, 0, 1) : n])]; }), V(0, 1, 0)); continue; }
      const s = i % 2 ? 1 : -1, X0 = (y) => at(half, y); tape(Array.from({ length: 13 }, (_, k) => { const y = H * lerp(0.12, 0.82, k / 12); return V(s * X0(y), y, d); }), [0.15, 0.5, 0.85].map((u) => { const y = H * lerp(0.12, 0.82, u), x = X0(y); return [u, dense([[x - 0.13, d + 0.026], [x + 0.022, d + 0.026], [x + 0.026, d - 0.13]]).map(([q, z]) => [V(s * q, y, z), V(0, -s, 0), z > d ? V(0, 0, 1) : V(s, 0, 0)])]; }), V(s * 0.6, 0, 0.8));
    }
    const shp = new THREE.Shape(); half.forEach(([x, y], i) => shp[i ? 'lineTo' : 'moveTo'](x * 0.99, y * 0.985)); [...half].reverse().forEach(([x, y]) => shp.lineTo(-x * 0.99, y * 0.985));
    const g = new THREE.ExtrudeGeometry(shp, { depth: d * 1.98, bevelEnabled: false }).translate(0, 0.004, -d * 0.99); out.core = put(root, g, paper); out.bowAt = V(0, H + 0.03, zb); out.bowTilt = 0.04;
  };
  /** columns round an upright axis. n: 2 = ellipse, large = rectangle */
  const radial = (prof, sectors, n, { rest, pleat = 0, close = 0, swell = () => 1 } = {}) => {
    const kx = w, kz = d, m = (a) => 1 / (Math.abs(Math.cos(a) / kx) ** n + Math.abs(Math.sin(a) / kz) ** n) ** (1 / n), R0 = prof[0][0];
    for (const [id, a0, a1, cols, e, p = prof, y0 = 0] of sectors) {
      const r0 = p[0][0], arc = [0]; for (let j = 1; j < cols; j++) { const P = (q) => { const a = lerp(a0, a1, q / (cols - 1)); return [Math.cos(a) * m(a), Math.sin(a) * m(a)]; }, A = P(j - 1), B = P(j); arc.push(arc[j - 1] + Math.hypot(B[0] - A[0], B[1] - A[1])); }
      out.panels[id] = new Panel(root, Array.from({ length: cols }, (_, j) => { const a = lerp(a0, a1, j / (cols - 1)), k = m(a), cx = Math.cos(a), cz = Math.sin(a), foot = k * r0 * swell(a, p[0][1]), zig = (j % 2 ? 1 : -1) * pleat; return { x: cx * foot, z: cz * foot, dx: cx, dz: cz, u: arc[j], pts: p.map(([r, y], i) => [r * k * swell(a, y) + e + (i && y > 0.9 ? zig * r * k * 2.2 : 0) - foot, y * H + (i ? e : 0)]) }; }), { pattern, rest, y: 0.012, flip: true });
    }
    base.scale.set(kx * 2 * R0, kz * 2 * R0, 1); if (n < 4) { base.geometry = new THREE.CircleGeometry(0.5, 48); const q = base.geometry.attributes.position; for (let i = 1; i < q.count; i++) { const f = swell(Math.atan2(-q.getY(i), q.getX(i)), 0) * (swell(PI / 4, 0) > 1.05 ? 1.07 : 1); q.setXY(i, q.getX(i) * f, q.getY(i) * f); } }
    out.ring = (y, e = 0.014, from = 0, to = 2 * PI, steps = 40) => { const r = at(prof.concat(close ? NECK : []).map(([q, z]) => [q, z * H]), y); return Array.from({ length: steps + 1 }, (_, i) => { const a = lerp(from, to, i / steps), k = m(a) * swell(a, y / H) * r + e; return [V(Math.cos(a) * k, y, Math.sin(a) * k), V(0, -1, 0), V(Math.cos(a), 0, Math.sin(a))]; }); };
    out.line = (a, y0, y1, e = 0.02, steps = 16) => Array.from({ length: steps + 1 }, (_, i) => { const y = lerp(y0, y1, i / steps), k = m(a) * swell(a, y / H) * at(prof.map(([q, z]) => [q, z * H]), y) + e; return [V(Math.cos(a) * k, y, Math.sin(a) * k), V(Math.sin(a), 0, -Math.cos(a)), V(Math.cos(a), 0, Math.sin(a))]; });
    // solid stand-in behind the paper, so overlaps never show daylight
    const g = new THREE.BufferGeometry(), pos = [], idx = [], N = 40, full = close ? prof.concat(NECK.slice(1, 3)) : prof; full.forEach(([r, y]) => { for (let i = 0; i <= N; i++) { const a = (i / N) * 2 * PI, k = m(a) * swell(a, y) * r * 0.975; pos.push(Math.cos(a) * k, y * H * 0.985 + 0.006, Math.sin(a) * k); } }); for (let j = 0; j < full.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); out.core = put(root, g, paper);
  };

  /** Upright parcels close down the front: pieces across that edge, from the bottom up. */
  const overlap = (a, sets, half, e) => { for (let i = 0; i < giant; i++) { const hs = sets[i % 3], y0 = H * 0.1, y1 = H * 0.86; tape(Array.from({ length: 25 }, (_, k) => out.ring(lerp(y0, y1, k / 24), e, a, a, 1)[0][0]), hs.map((q) => [(q * H - y0) / (y1 - y0), out.ring(q * H, e, a + half, a - half, 12)]), V(0, 0.15, 0.99)); } };
  if (h.wrap === 'box') extrude(null, ['L', 'R', 'F', 'B']);
  else if (h.wrap === 'wide') extrude('wedge', ['L', 'R', 'F', 'B']);
  else if (h.wrap === 'strips') extrude(h.shape, ['S0', 'S1', 'S2', 'S3']);
  else if (h.wrap === 'round') {
    const prof = [], q = 11; for (let i = 0; i <= q; i++) { const a = lerp(0.42, 2.8, i / q); prof.push([Math.sin(a), ((1 - Math.cos(a)) / 2) * 0.97]); } prof[0][1] = 0;
    const full = [...prof, [0.12, 1.02], [0.15, 1.07], [0.4, 1.24]], o = 0.1;
    radial(full, [0, 1, 2, 3].map((i) => [`G${i}`, [0, PI / 2, PI, -PI / 2][i] - PI / 4 - o, [0, PI / 2, PI, -PI / 2][i] + PI / 4 + o, 9, 0.004 + i * 0.004]), 2, { rest: [0.12, 0.62], pleat: 0.055 });
    for (let i = 0; i < 3; i++) ribbon(out.ring(H * (1.015 + i * 0.022), 0.03 - i * 0.002), 0.05);
    // one flap lies over the next at the two front diagonals
    for (let i = 0; i < giant; i++) { const y = H * (0.66 - i * 0.2), a0 = (3 * PI) / 4 - o, a1 = PI / 4 - o; tape(out.ring(y, 0.02, a0 + 0.12, a1 - 0.12, 20).map((q) => q[0]), [[0.1, a0, y], [0.9, a1, y]].map(([u, a, h0]) => [u, out.ring(h0, 0.022, a + 0.2, a - 0.2, 10)]), V(0, 0.35, 0.94)); } out.bowAt = V(0, H * 1.035, d * 0.17); out.bowTilt = 0.7;
  } else if (h.wrap === 'tall') {
    radial(TALL, [['L', PI / 2 - 0.1, (3 * PI) / 2 + 0.1, 13, 0.004], ['R', -PI / 2 - 0.1, PI / 2 + 0.1, 13, 0.012], ['T', 0, 2 * PI, 25, 0.012, NECK]], 2.4, { rest: [0.16, 0.7], close: 1 });
    out.panels.T.rest = [0.75, 0.25]; out.panels.T.late = true; ribbon(out.ring(H * 0.635, 0.02), 0.1); ribbon(out.ring(H * 0.99, 0.05), 0.07);
    overlap(PI / 2 + 0.1, [[0.16, 0.48, 0.78], [0.32, 0.72], [0.24, 0.56]], 0.17, 0.02); out.bowAt = V(0, H * 0.99, d * 0.2); out.bowTilt = 0.75;
  } else if (h.wrap === 'soft') {
    radial(SOFT, [['L', PI / 2 - 0.1, (3 * PI) / 2 + 0.1, 25, 0.004], ['R', -PI / 2 - 0.1, PI / 2 + 0.1, 25, 0.014], ['T', 0, 2 * PI, 25, 0.012, NECK]], 2.2, { rest: [0.14, 0.62], close: 1, swell: lap });
    out.panels.T.rest = [0.75, 0.25]; out.panels.T.late = true; ribbon(out.ring(H * 0.54, 0.03, 0, 2 * PI, 48), 0.1); ribbon(out.ring(H * 0.99, 0.05), 0.06);
    overlap(PI / 2 + 0.1, [[0.12, 0.34, 0.72], [0.23, 0.63], [0.45, 0.8]], 0.2, 0.026); out.bowAt = V(0, H * 0.53, d * 0.74 + 0.05); out.bowTilt = 1.35;
  } else if (h.wrap === 'crate') {
    out.crate = crate(root, w, H, d, h); for (const s of ['cL', 'cR', 'cF', 'cB']) out.panels[s] = new Card(root, s, w, H, d, s === 'cF' || s === 'cB' ? 0.018 : 0);
    const e = 0.03, prof = [[1 + e / w, 0], [1 + e / w, 1.05], [0.04, 1.06]];
    radial(prof, [['L', PI / 2 - 0.06, (3 * PI) / 2 + 0.06, 25, 0.004], ['R', -PI / 2 - 0.06, PI / 2 + 0.06, 25, 0.014]], 26, { rest: [0.1, 0.42] }); out.panels.L.late = out.panels.R.late = true;
    const y = H * 1.05 + 0.04, W = w * (1 + e / w) + 0.026, D = d * (1 + e / w) + 0.026, side = (A) => dense([[A, 0], [A, y], [0, y]]);
    const loop = (A, f, a) => { const s = side(A); return [...s.map(([r, q]) => [f(-r, q), a, V(0, 0.6, 0)]), ...s.slice(0, -1).reverse().map(([r, q]) => [f(r, q), a, V(0, 0.6, 0)])]; };
    const zb = D * 0.3; ribbon(loop(W, (r, q) => V(r, q, zb), Z)); ribbon(loop(D, (r, q) => V(0, q, r), V(-1, 0, 0)));
    overlap(PI / 2 + 0.06, [[0.18, 0.5, 0.86], [0.34, 0.68], [0.26, 0.6]], 0.15 / d, 0.024); out.bowAt = V(0, y + 0.012, zb); out.bowTilt = 0.04;
  } else {
    // roll: the sheet lies toward the player and goes once and a bit round the tube
    const rad = d, turns = 1.3, pts = [[0, 0]], N = 18; for (let i = 1; i <= N; i++) { const a = (i / N) * turns * 2 * PI, r = rad + 0.004 + (i / N) * 0.008; pts.push([Math.sin(a) * r, r - Math.cos(a) * r]); }
    out.panels.O = new Panel(root, Array.from({ length: 5 }, (_, j) => { const x = (j / 4 - 0.5) * 2 * w; return { x, z: 0, dx: 0, dz: 1, pts, u: x }; }), { pattern, rest: [0.05, 0.28] });
    out.panels.TL = new Twist(root, -1, w, rad, pattern); out.panels.TR = new Twist(root, 1, w, rad, pattern); out.panels.TL.late = out.panels.TR.late = true; base.scale.set(w * 2, 0.1, 1);
    const ring = (x, r) => Array.from({ length: 31 }, (_, i) => { const a = (i / 30) * 2 * PI; return [V(x, rad + 0.012 + Math.sin(a) * r, Math.cos(a) * r), X, V(0, Math.sin(a), Math.cos(a))]; });
    ribbon(ring(0, rad + 0.018)); ribbon(ring(-w - 0.055, 0.055), 0.06); ribbon(ring(w + 0.055, 0.055), 0.06);
    // the outer edge of the sheet runs along the tube: short pieces across it
    for (let i = 0; i < giant; i++) { const a = turns * 2 * PI, r = rad + 0.02, P = (x, b) => V(x, r - Math.cos(b) * r, Math.sin(b) * r), h2 = 0.12 / rad, xs = [[-0.62, -0.2, 0.2, 0.62], [-0.42, 0.42], [-0.8, 0.8]][i % 3]; tape(Array.from({ length: 19 }, (_, k) => P(lerp(-w * 0.86, w * 0.86, k / 18), a)), xs.map((q) => [(q / 0.86 + 1) / 2, Array.from({ length: 9 }, (_, k) => { const b = a + lerp(-h2, h2, k / 8); return [P(q * w, b), X, V(0, -Math.cos(b), Math.sin(b))]; })]), V(0, -Math.cos(a), Math.sin(a))); }
    out.core = put(root, geo.cyl(rad * 0.97, rad * 0.97, w * 1.98, 16), paper, [0, rad + 0.01, 0], [0, 0, PI / 2]); out.bowAt = V(0, 2 * rad + 0.03, 0);
  }
  if (h.live) out.live = alive(root, w, H, h.wrap === 'crate', pattern);
  out.core.visible = false; out.core.castShadow = true;
  return out;
}
function topAt(half, x) { for (let i = half.length - 1; i > 0; i--) if (half[i - 1][0] >= x) { const a = half[i], b = half[i - 1]; return b[0] - a[0] < 1e-6 ? a[1] : lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return half[Math.max(0, half.length - 2)][1]; }

/** Three breathing holes, punched through box and paper in the same places: [x, y] in half widths and heights of the front. */
export const AIR = [[-0.82, 0.6], [-0.6, 0.71], [-0.38, 0.6]], airR = (w) => Math.min(0.056, w * 0.105);
/** A hole with a rough rim. */
export function punched(r, rim = '#f7ecd2') {
  const g = group(), edge = new THREE.Shape(); for (let i = 0; i < 26; i++) { const a = (i / 26) * 2 * PI, q = r * (1.22 + (i % 2 ? 0.1 : 0) + Math.sin(i * 2.3) * 0.05); edge[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  put(g, new THREE.ShapeGeometry(edge), new THREE.MeshStandardMaterial({ color: rim, roughness: 1 })).castShadow = false; put(g, new THREE.CircleGeometry(r, 22), new THREE.MeshBasicMaterial({ color: '#160c07' }), [0, 0, 0.003]).castShadow = false; return g;
}
const stampTex = (ink, text) => canvasTexture(320, 190, (x) => {
  x.fillStyle = ink; x.beginPath(); x.roundRect(6, 6, 308, 178, 20); x.fill(); x.strokeStyle = x.fillStyle = text; x.lineWidth = 7; x.beginPath(); x.roundRect(20, 20, 280, 150, 12); x.stroke(); x.textAlign = 'center'; x.font = '900 78px "Alegreya Sans", sans-serif'; x.fillText('LIVE', 160, 104); x.font = '800 27px "Alegreya Sans", sans-serif'; x.fillText('THIS SIDE BREATHES', 160, 142);
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 240; i++) { x.globalAlpha = 0.25 + (i % 5) * 0.12; x.beginPath(); x.arc((i * 73.7) % 320, (i * 41.3) % 190, 0.8 + (i % 4) * 0.7, 0, 7); x.fill(); }
}), stampMap = {};
/** What marks a wrapped animal: holes through the paper, somebody looking out of them, and a rubber stamp. */
export function alive(root, w, h, flat, pattern) {
  const pale = pattern === 3;
  const g = group(root), r = airR(w), holes = AIR.map(([x, y]) => { const p = punched(r); p.userData.at = [x * w * (flat ? 1 : 0.82), y * h * (flat ? 1 : 0.92)]; g.add(p); return p; });
  const eyes = [0, 1].map((i) => { const e = group(holes[i * 2], 0, 0, 0.006); put(e, new THREE.CircleGeometry(r * 0.62, 18), new THREE.MeshBasicMaterial({ color: '#ffe9a8' })).castShadow = false; const p = put(e, new THREE.CircleGeometry(r * 0.3, 14), new THREE.MeshBasicMaterial({ color: '#160c07' }), [0, 0, 0.002]); p.castShadow = false; e.userData.p = p; return e; });
  const sw = Math.min(0.42, w * 0.72), stamp = put(g, new THREE.PlaneGeometry(sw, sw * 0.6), new THREE.MeshStandardMaterial({ map: (stampMap[pale] ??= pale ? stampTex('#b3261d', '#fff1d4') : stampTex('#fff1d4', '#b3261d')), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); stamp.castShadow = false; stamp.renderOrder = 1; stamp.userData.at = [w * (flat ? 0.54 : 0.44), h * (flat ? 0.34 : 0.36)]; g.visible = false; return { g, holes, eyes, stamp };
}
/** An open cardboard box with a real inside. */
function crate(root, w, h, d, o) {
  const g = group(root), m = cardMat(), t = 0.022, wall = (sx, sy, sz, p) => put(g, new THREE.BoxGeometry(sx, sy, sz), m, p);
  put(g, new THREE.BoxGeometry(w * 2, t, d * 2), m, [0, t / 2 + 0.006, 0]);
  const front = wall(w * 2, h, t, [0, h / 2 + 0.006, d - t / 2]); wall(w * 2, h, t, [0, h / 2 + 0.006, -d + t / 2]); wall(t, h, d * 2 - t * 2, [w - t / 2, h / 2 + 0.006, 0]); wall(t, h, d * 2 - t * 2, [-w + t / 2, h / 2 + 0.006, 0]);
  if (o.live) AIR.forEach(([x, y]) => { const p = punched(airR(w), '#d8b07c'); p.position.set(x * w, y * h, d + 0.003); g.add(p); });
  if (o.reinforced) for (const x of [-1, 1]) { for (const z of [-1, 1]) put(g, geo.box(0.09, h * 0.98, 0.09, 0.01), 'iron', [x * (w - 0.03), h / 2, z * (d - 0.03)]); put(g, geo.box(0.02, 0.07, d * 1.7, 0), 'iron', [x * (w + 0.004), h * 0.5, 0]); }
  if (o.padded) for (const x of [-1, 1]) { put(g, geo.box(0.07, h * 0.85, d * 1.7, 0.03), 'foam', [x * (w - 0.07), h * 0.46, 0]); put(g, geo.box(w * 1.6, h * 0.6, 0.06, 0.03), 'foam', [0, h * 0.4, x * (d - 0.07)]); }
  // what comes through the front wall when the contents have had enough
  const claws = group(g, 0, 0, d + 0.004), hole = new THREE.Shape(); for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * PI, r = i % 2 ? 0.5 : 1; hole[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.13, Math.sin(a) * r * 0.1); }
  const dark = new THREE.MeshStandardMaterial({ color: '#2d1b10', roughness: 1 }), torn = new THREE.MeshStandardMaterial({ color: '#e3c08d', roughness: 1 });
  const paws = [AIR[0], AIR[2]].map(([x, y], i) => { const p = group(claws, x * w, y * h, 0); put(p, new THREE.ShapeGeometry(hole), torn, [0, 0, 0.002], [0, 0, i], 1.25); put(p, new THREE.ShapeGeometry(hole), dark, [0, 0, 0.004], [0, 0, i]); const arm = group(p); arm.userData.arm = true; const fur = o.fur || 'cream'; put(arm, geo.cyl(0.05, 0.06, 0.2, 7), fur, [0, 0, 0.05], [PI / 2, 0, 0]); put(arm, geo.ball(0.075, 1), 'cream', [0, 0, 0.17]); for (const q of [-1, 0, 1]) put(arm, geo.cone(0.012, 0.06, 4), 'white', [q * 0.035, -0.02, 0.25], [PI / 2 + 0.4, 0, 0]); shadows(arm); return p; });
  shadows(g); claws.visible = false; return { g, front, claws, paws, h, inset: t };
}
/** Jagged hole with the culprit's spikes sticking through, for paper that has met a cactus. */
export function tear(parent) {
  const g = group(parent), s = new THREE.Shape(); for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * PI, r = (i % 2 ? 0.45 : 1) * 0.15; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.8); }
  put(g, new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: '#fbf3df', roughness: 1, side: THREE.DoubleSide }), [0, 0, 0.012], [0, 0, 0], 1.3); put(g, new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: '#3a2416', roughness: 1, side: THREE.DoubleSide }), [0, 0, 0.016]);
  for (let i = 0; i < 5; i++) put(g, geo.cone(0.014, 0.15, 4), 'cream', [Math.cos(i * 2.4) * 0.06, Math.sin(i * 2.4) * 0.05, 0.06], [PI / 2 + Math.cos(i) * 0.3, 0, Math.sin(i) * 0.3]);
  return g;
}
