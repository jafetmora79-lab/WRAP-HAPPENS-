// Everything one parcel is made of besides its paper: cardboard, tape, ribbon, breathing holes. The paper itself is one uncut sheet
// (sheet.js), cut to the outline of the present that is really lying there: nothing gets squeezed to fit its paper.
import * as THREE from 'three';
import { geo, put, group, ribbonMat, shadows, canvasTexture } from './kit.js';
import { Boxed, Gather, Pouch, Rolled } from './sheet.js';
import { clamp, lerp, smooth } from '../core/util.js';

const PI = Math.PI, HALF = PI / 2, AIRY = 1.03;           // how much room the paper leaves round the present
const edgeMat = () => new THREE.MeshBasicMaterial({ color: '#ffb03a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const cardMat = () => (cardMat.m ??= new THREE.MeshStandardMaterial({ map: canvasTexture(256, 256, (x) => { x.fillStyle = '#bd8a54'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#c4925b' : '#b4814c'; x.globalAlpha = 0.5; x.fillRect(0, i * 4, 256, 2); } for (let i = 0; i < 90; i++) { x.globalAlpha = 0.18; x.fillStyle = '#8c6238'; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 14, 1.5); } }), roughness: 0.95 }));

const cardRim = () => (cardRim.m ??= new THREE.MeshStandardMaterial({ color: '#8f6238', roughness: 1 }));

/** A stiff cardboard lid flap on a hinge. */
export class Card {
  constructor(parent, side, w, h, d, lift = 0) {
    this.side = side; const lat = side === 'cL' || side === 'cR', s = side === 'cL' || side === 'cB' ? -1 : 1, L = (lat ? w : d) - 0.006, W = (lat ? d : w) * 2 - 0.03; this.L = L; this.W = W;
    this.pivot = group(parent, lat ? s * w : 0, h + lift, lat ? 0 : s * d); this.pivot.rotation.y = lat ? (s > 0 ? 0 : PI) : (s > 0 ? -PI / 2 : PI / 2); this.arm = group(this.pivot);
    const g = new THREE.BoxGeometry(L, 0.018, W).translate(L / 2, 0, 0), k = cardMat(), rim = cardRim(); this.a = this.b = put(this.arm, g, [rim, rim, k, k, rim, rim]); put(this.arm, new THREE.BoxGeometry(0.012, 0.021, W * 0.995).translate(0.012, 0, 0), rim); shadows(this.arm); this.edge = put(this.arm, new THREE.BoxGeometry(0.07, 0.024, W).translate(L - 0.03, 0, 0), edgeMat()); this.edge.renderOrder = 4; this.edge.castShadow = false;
    this.rows = 10; this.cols = { length: 5 }; this.open = side === 'cB' ? 1.05 : -0.75;                    // the far one stands up, or nobody could reach it
  }
  angle(t) { return lerp(this.open, PI, smooth(t)); }
  shape(t, unroll = 1, wob = 0, flap = 0) { this.t = t; this.arm.rotation.z = this.angle(t) + (t < 0.99 ? Math.sin(wob) * 0.02 : 0) - flap; }
  point(row, col, t, out) { const a = this.angle(t), r = (row / 10) * this.L; out.set(Math.cos(a) * r, Math.sin(a) * r, ((col - 2) / 4) * this.W); return out.applyEuler(this.pivot.rotation).add(this.pivot.position); }
  hit(ray) { const h = ray.intersectObject(this.a, false)[0]; if (!h) return null; const p = this.arm.worldToLocal(h.point.clone()); return { row: Math.max(3, Math.round((p.x / this.L) * 10)), col: clamp(Math.round((p.z / this.W) * 4 + 2), 0, 4), d: h.distance }; }
  get grips() { return [[10, 2], [10, 0], [10, 4]]; }
  dispose() { this.edge.material.dispose(); }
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
const tapeMat = () => (tapeMat.m ??= new THREE.MeshStandardMaterial({ map: canvasTexture(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.fillStyle = 'rgba(232,240,243,.5)'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(120,142,156,.55)'; x.fillRect(0, 0, 64, 4); x.fillRect(0, 60, 64, 4); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, 4, 64, 4); x.fillRect(0, 56, 64, 4); x.fillStyle = 'rgba(255,255,255,.26)'; x.beginPath(); x.moveTo(12, 64); x.lineTo(34, 0); x.lineTo(50, 0); x.lineTo(28, 64); x.fill(); }, { repeat: [1, 1] }), transparent: true, depthWrite: false, roughness: 0.16, envMapIntensity: 1.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
/** Clear strip pressed over an edge: `strip(u)` gives its points when it is stuck down at share u of the seam. */
export const strip = (root, seam, u) => { const b = new Band(root, seam.strip(u), 0.135, tapeMat(), 0.005, true); b.m.renderOrder = 2; return b; };
/** The place a strip belongs, shown while the roll is in hand. */
const spotMat = () => (spotMat.m ??= new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
export const spot = (root, seam) => { const b = new Band(root, seam.strip(0.5), 0.15, spotMat(), 0.006); b.m.renderOrder = 2; b.m.receiveShadow = false; b.grow(1); return b; };
/** Densifies a polyline so bands bend smoothly over it. */
const dense = (pts, step = 0.05) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return out; };

/** Room a present takes up: half width, height, half depth, and where its middle is. */
export function bounds(pts) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } return { lo, hi, x: (lo[0] + hi[0]) / 2, z: (lo[2] + hi[2]) / 2, w: (hi[0] - lo[0]) / 2, h: hi[1] - lo[1], d: (hi[2] - lo[2]) / 2 }; }
/** The outline of a present seen from the front, as taut paper would follow it: right half, floor to top. */
function outline(pts, b) {
  const q = [], top = b.h * AIRY; for (let i = 0; i < 40; i++) q[i] = 0; for (const p of pts) { const i = clamp(Math.floor(((p[1] - b.lo[1]) / b.h) * 40), 0, 39); q[i] = Math.max(q[i], Math.abs(p[0] - b.x)); }
  const all = q.flatMap((x, i) => [[x * AIRY, (i / 40) * top], [x * AIRY, ((i + 1) / 40) * top]]), hull = [[all[0][0], 0]]; let cur = hull[0], dir = 0;
  while (cur[1] < top - 1e-4) { let best = null, ang = 9; for (const c of all) { if (c[1] <= cur[1] + 1e-4) continue; const a = Math.atan2(c[1] - cur[1], c[0] - cur[0]); if (a >= dir - 1e-4 && (a < ang - 1e-4 || (a < ang + 1e-4 && c[1] > best[1]))) { ang = a; best = c; } } if (!best) break; hull.push(best); cur = best; dir = ang; }
  if (cur[0] > 0.01) hull.push([0, top]); else hull[hull.length - 1] = [0, top]; const out = [hull[0]]; for (let i = 1; i < hull.length; i++) if (i === hull.length - 1 || Math.hypot(hull[i][0] - out[out.length - 1][0], hull[i][1] - out[out.length - 1][1]) > 0.05) out.push(hull[i]); return out;
}
/** How far a present reaches out, at any height and in any direction, bridging its hollows: rho(y, a). */
function reachOf(pts, b, rows = 16, dirs = 32) {
  const H = b.h * AIRY, sup = Array.from({ length: rows }, () => new Float32Array(dirs)), U = Array.from({ length: dirs }, (_, k) => [Math.cos((k / dirs) * 2 * PI), Math.sin((k / dirs) * 2 * PI)]);
  for (const p of pts) { const x = p[0] - b.x, z = p[2] - b.z, f = ((p[1] - b.lo[1]) / b.h) * rows - 0.5, i0 = clamp(Math.floor(f), 0, rows - 1), i1 = clamp(i0 + 1, 0, rows - 1); for (let k = 0; k < dirs; k++) { const v = x * U[k][0] + z * U[k][1]; if (v > sup[i0][k]) sup[i0][k] = v; if (v > sup[i1][k]) sup[i1][k] = v; } }
  const M = 64, R = sup.map((s) => Float32Array.from({ length: M }, (_, j) => { const a = (j / M) * 2 * PI; let r = 9; for (let k = 0; k < dirs; k++) { const c = Math.cos(a - (k / dirs) * 2 * PI); if (c > 0.2) r = Math.min(r, s[k] / c); } return r * AIRY; }));
  for (let j = 0; j < M; j++) { const col = R.map((r) => r[j]); for (let i = 0; i < rows; i++) { let best = col[i]; for (let a = 0; a < i; a++) for (let c = i + 1; c < rows; c++) best = Math.max(best, lerp(col[a], col[c], (i - a) / (c - a))); R[i][j] = Math.max(best, 0.03); } }
  return (y, a) => { const f = clamp((y / H) * rows - 0.5, 0, rows - 1), i = Math.floor(f), n = Math.min(rows - 1, i + 1), g = ((a / (2 * PI) + 4) % 1) * M, j = Math.floor(g) % M, q = (j + 1) % M, u = g - Math.floor(g); return lerp(lerp(R[i][j], R[i][q], u), lerp(R[n][j], R[n][q], u), f - i); };
}
/** The loose shape a bag of paper takes round a present: seven rounded sections from the floor up, hollows bridged, corners eased. Nothing smaller shows. */
function envelope(pts, b, K = 6, p = 2.5) {
  const H = b.h * AIRY, w = [], d = [], bridge = (r) => { const o = [...r]; for (let i = 0; i <= K; i++) for (let x = 0; x < i; x++) for (let y = i + 1; y <= K; y++) o[i] = Math.max(o[i], lerp(r[x], r[y], (i - x) / (y - x))); return o.map((v, i) => Math.max(v, ((o[i - 1] ?? v) + v * 2 + (o[i + 1] ?? v)) / 4)); };
  for (let i = 0; i <= K; i++) { w[i] = d[i] = 0.05; } for (const q of pts) { const f = ((q[1] - b.lo[1]) / b.h) * K; for (const i of [Math.floor(f), Math.ceil(f)]) if (i >= 0 && i <= K) { w[i] = Math.max(w[i], Math.abs(q[0] - b.x)); d[i] = Math.max(d[i], Math.abs(q[2] - b.z)); } }
  const W = bridge(w), D = bridge(d.map((v, i) => Math.max(v, w[i] * 0.72))), read = (r, y) => { const f = clamp((y / H) * K, 0, K), i = Math.min(K - 1, Math.floor(f)), u = f - i, a = r[Math.max(0, i - 1)], m = r[i], n = r[i + 1], z = r[Math.min(K, i + 2)]; return Math.max(0.04, m + 0.5 * u * (n - a + u * (2 * a - 5 * m + 4 * n - z + u * (3 * (m - n) + z - a)))); };
  const over = (x, y, z) => ((Math.abs(x) / read(W, y)) ** p + (Math.abs(z) / read(D, y)) ** p) ** (1 / p); let k = 1; for (const q of pts) k = Math.max(k, over(q[0] - b.x, (q[1] - b.lo[1]) * AIRY, q[2] - b.z)); k = k * 1.03;
  return (y, a) => k / ((Math.abs(Math.cos(a)) / read(W, y)) ** p + (Math.abs(Math.sin(a)) / read(D, y)) ** p) ** (1 / p);
}
/** Without a present to measure, a stand-in the size its settings say. */
const standIn = ([w, H, d]) => { const out = []; for (const y of [0, H / 2, H]) for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI; out.push([Math.cos(a) * w, y, Math.sin(a) * d]); } return out; };

/** Builds everything one parcel needs, in station space. seams: { a, b, up, strip(u) }, in the order they get taped. */
export function buildParcel(parent, h, scale, pattern, { giant = 0, pts = null } = {}) {
  const box = h.wrap === 'crate', b = bounds(pts && !box ? pts : standIn(h.fit.map((v) => v * scale))), root = group(parent), rib = ribbonMat(pattern), out = { root, panels: {}, seams: [], ribbons: [], wrap: h.wrap, at: b };
  const ribbon = (list, wd = 0.11) => out.ribbons.push(new Band(root, list, wd, rib, 0.012)); if (!pts || box) pts = standIn(h.fit.map((v) => v * scale));
  if (h.wrap === 'tall' || h.wrap === 'soft') {
    const H = b.h * AIRY, rho = envelope(pts, b), neck = 0.06, s = out.sheet = new Pouch(root, { H, rho, neck, pattern, ids: ['L', 'R', 'T'], width: Math.max(0.86, b.w * 1.9), back: Math.max(0.66, b.d * 1.9) }); Object.assign(out.panels, s.flaps); out.dim = { w: rho(H * 0.5, 0) * 2, h: H, d: rho(H * 0.5, HALF) * 2 };
    const top = s.tie, ring = (y, r) => Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 2 * PI - HALF; return [V(Math.cos(a) * r, y, Math.sin(a) * r), V(0, -1, 0), V(Math.cos(a), 0, Math.sin(a))]; }); ribbon(ring(top - 0.004, neck + 0.05), 0.055); ribbon(ring(top + 0.03, neck + 0.045), 0.055);
    // the seam runs up the free edge of whichever side lies on top
    const edge = () => HALF + (s.top === 'L' ? -s.ov : s.ov), on = (y, a) => rho(y, a) + 0.046; for (let i = 0; i <= giant; i++) { const y0 = H * [0.42, 0.24, 0.62][i % 3], at = (u) => clamp(y0 + (u - 0.5) * H * 0.5, 0.1, H * 0.78), P = (u) => { const y = at(u), a = edge(), r = on(y, a); return V(Math.cos(a) * r, y, Math.sin(a) * r); }; out.seams.push({ get a() { return P(0); }, get b() { return P(1); }, up: V(0, 0, 1), across: V(1, 0, 0), strip: (u) => { const y = at(u), a0 = edge(), r0 = on(y, a0); return Array.from({ length: 11 }, (_, k) => { const a = a0 - lerp(-0.18, 0.18, k / 10) / r0, r = on(y, a); return [V(Math.cos(a) * r, y, Math.sin(a) * r), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a))]; }); } }); }
    out.bowAt = V(0, top + 0.012, neck + 0.08); out.bowTilt = 1.15; out.line = [V(-neck - 0.3, top, 0.1), V(neck + 0.3, top, 0.1)];
  } else if (h.wrap === 'round') {
    const H = b.h * AIRY, rho = reachOf(pts, b), neck = 0.07, s = out.sheet = new Gather(root, { H, rho, neck, dome: true, pattern, ids: ['G0', 'G1', 'G2', 'G3'], own: null }); Object.assign(out.panels, s.flaps); out.dim = { w: b.w * 2 * AIRY, h: H, d: b.d * 2 * AIRY };
    const top = H + 0.05, ring = (y, r) => Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 2 * PI - HALF; return [V(Math.cos(a) * r, y, Math.sin(a) * r), V(0, -1, 0), V(Math.cos(a), 0, Math.sin(a))]; }); ribbon(ring(top - 0.012, neck + 0.055), 0.055); ribbon(ring(top + 0.022, neck + 0.05), 0.055);
    out.bowAt = V(0, top + 0.005, neck + 0.085); out.bowTilt = 1.15; out.line = [V(-neck - 0.3, top, 0.1), V(neck + 0.3, top, 0.1)];
  } else if (h.wrap === 'roll') {
    const hw = b.w + 0.025, rad = (Math.max(b.h, b.d * 2) / 2) * AIRY, s = out.sheet = new Rolled(root, { hw, rad, pattern }); Object.assign(out.panels, s.flaps); out.rad = rad; out.turns = s.turns; out.dim = { w: hw * 2, h: rad * 2, d: rad * 2 };
    const ring = (x, r) => Array.from({ length: 31 }, (_, i) => { const a = (i / 30) * 2 * PI; return [V(x, rad + 0.006 + Math.sin(a) * r, Math.cos(a) * r), X, V(0, Math.sin(a), Math.cos(a))]; }); ribbon(ring(0, rad + 0.016)); for (const q of [-1, 1]) ribbon(ring(q * (hw + s.ends * 0.43), 0.05), 0.05);
    const a0 = s.turns * 2 * PI, P = (x, e) => V(x, rad + 0.004 - Math.cos(e) * (rad + 0.018), Math.sin(e) * (rad + 0.018)); for (let i = 0; i <= giant; i++) { const c = [0, -0.55, 0.55][i % 3] * hw, at = (u) => clamp(c + (u - 0.5) * hw * 1.4, -hw * 0.8, hw * 0.8); out.seams.push({ a: P(at(0), a0), b: P(at(1), a0), up: V(0, -Math.cos(a0), Math.sin(a0)), across: V(0, Math.sin(a0), Math.cos(a0)), strip: (u) => Array.from({ length: 9 }, (_, k) => { const e = a0 + lerp(-0.16, 0.16, k / 8) / rad; return [P(at(u), e), X, V(0, -Math.cos(e), Math.sin(e))]; }) }); }
    out.bowAt = V(0, 2 * rad + 0.035, 0); out.line = [V(-hw * 0.8, rad * 2, 0), V(hw * 0.8, rad * 2, 0)];
  } else {
    const [fw, fh, fd] = h.fit.map((v) => v * scale), square = h.wrap !== 'strips', ids = square ? ['L', 'R', 'F', 'B'] : ['S0', 'S1', 'S2', 'S3'], rim = h.reinforced ? 0.026 : 0.014, w = box ? fw + rim : b.w * AIRY, H = box ? fh + 0.05 : b.h * AIRY, d = box ? fd + rim : b.d * AIRY, half = square ? [[w, 0], [w, H], [0, H]] : outline(pts, b);
    if (box) { out.crate = crate(root, fw, fh, fd, h); for (const s of ['cL', 'cR', 'cF', 'cB']) out.panels[s] = new Card(root, s, fw, fh, fd, s === 'cF' || s === 'cB' ? 0.02 : 0); }
    const s = out.sheet = new Boxed(root, { half, d, ids, pattern, square, lap: square ? 0.07 : 0.09 }); Object.assign(out.panels, s.flaps); out.dim = { w: w * 2, h: H, d: d * 2 }; out.back = ids[3];
    const topAt = (x) => { for (let i = half.length - 1; i > 0; i--) if (half[i - 1][0] >= Math.abs(x)) { const p = half[i], q = half[i - 1]; return q[0] - p[0] < 1e-6 ? p[1] : lerp(p[1], q[1], (Math.abs(x) - p[0]) / (q[0] - p[0])); } return H; };
    for (let i = 0; i <= giant; i++) { const c = [0, -0.55, 0.55][i % 3] * d, at = (u) => clamp(c + (u - 0.5) * d * 1.7, 0.09 - d, d - 0.09), y = (x) => topAt(x) + 0.018, edge = () => (s.top === ids[0] ? 1 : -1) * s.over; out.seams.push({ get a() { return V(edge(), y(edge()), at(0)); }, get b() { return V(edge(), y(edge()), at(1)); }, up: V(0, 1, 0), across: X, loose: 1 + Math.min(H / 2, w) / d, strip: (u) => Array.from({ length: 9 }, (_, k) => { const x = edge() + lerp(-0.18, 0.18, k / 8); return [V(x, y(x), at(u)), V(0, 0, 1), V(0, 1, 0)]; }) }); }
    const gap = square ? Math.max(0, H - 2 * w) : 0, yc = square ? H * 0.5 : H * 0.47, L = Math.max(0.12, gap / 2 + 0.07); for (const q of [1, -1]) { const z = q * (d + (square ? 0.024 : 0.036)), side = square ? clamp((w - s.e) * 0.7, 0, 0.17) : 0, at = (u) => clamp(side + (u - 0.5) * w * 1.8, 0.08 - w, w - 0.08); out.seams.push({ a: V(at(0), yc, z), b: V(at(1), yc, z), up: V(0, 0, q), across: V(0, 1, 0), strip: (u) => Array.from({ length: 9 }, (_, k) => [V(at(u), yc + lerp(-L, L, k / 8), z), V(q, 0, 0), V(0, 0, q)]) }); }
    const zb = d * 0.18, E = 0.022, wide = [...half.map(([x, y]) => [x + E * Math.min(1, x * 9), y ? y + (y / H) * E : 0])], arch = dense(wide), D = d + (square ? 0.034 : 0.05), fr = dense([[D, 0], [D, H + E], [0, H + E]]);
    ribbon([...arch.map(([x, y]) => [V(-x, y, zb), Z, V(-0.4, 0.8, 0)]), ...arch.slice(0, -1).reverse().map(([x, y]) => [V(x, y, zb), Z, V(0.4, 0.8, 0)])]); ribbon([...fr.map(([z, y]) => [V(0, y, z), V(-1, 0, 0), V(0, 0.8, 0.5)]), ...fr.slice(0, -1).reverse().map(([z, y]) => [V(0, y, -z), V(-1, 0, 0), V(0, 0.8, -0.5)])]);
    out.bowAt = V(0, H + 0.04, zb); out.bowTilt = 0.04; out.line = [V(-w, H, zb), V(w, H, zb)];
  }
  if (h.live) out.live = alive(root, out.dim.w / 2, out.dim.h, box, pattern);
  return out;
}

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
  const g = group(root), m = cardMat(), rim = cardRim(), t = 0.03, wall = (sx, sy, sz, p) => put(g, new THREE.BoxGeometry(sx, sy, sz), [m, m, rim, m, m, m], p);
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
