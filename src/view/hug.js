// Restraints that are cut to the body they go round. A belt is found by slicing the present where the belt should sit and pulling a
// strip tight around that slice, so it lies on whatever shape is there instead of standing off it.
import * as THREE from 'three';
import { geo, put, group, mat } from './kit.js';

const A = new THREE.Vector3(), M = new THREE.Matrix4(), PI = Math.PI, AX = { x: [1, 2, 0], y: [0, 2, 1], z: [0, 1, 2] };     // [u, v, along]
/** Every triangle of a model, in the space of `frame`, in the pose it is in now. */
export function soup(root, frame) {
  root.updateWorldMatrix(true, true); frame.updateWorldMatrix(true, false); const inv = frame.matrixWorld.clone().invert(), out = [];
  root.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !m.visible) return; for (let p = m; p && p !== root; p = p.parent) if (!p.visible || p.userData.noBelt) return; M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : P.count, at = new Array(P.count); for (let i = 0; i < n; i++) { const k = ix ? ix.getX(i) : i; at[k] ??= m.getVertexPosition(k, A).applyMatrix4(M).toArray(); out.push(at[k]); } });
  return out;
}
/** Presses the skin of a model into a new shape: `fn(v)` moves a point given in the space of `frame` and says whether it did. The
 *  geometry is copied first, since other presents of the same kind share it. */
export function mold(root, frame, fn) {
  root.updateWorldMatrix(true, true); frame.updateWorldMatrix(true, false); const inv = frame.matrixWorld.clone().invert(), back = new THREE.Matrix4();
  root.traverse((m) => { if (!m.isMesh || !m.visible) return; for (let p = m; p && p !== root; p = p.parent) if (!p.visible || p.userData.noBelt) return; M.multiplyMatrices(inv, m.matrixWorld); back.copy(M).invert(); const P = m.geometry.attributes.position; let out = null; for (let i = 0; i < P.count; i++) { A.fromBufferAttribute(P, i).applyMatrix4(M); if (!fn(A)) continue; out ??= Float32Array.from({ length: P.count * 3 }, (_, k) => P.getComponent((k / 3) | 0, k % 3)); A.applyMatrix4(back).toArray(out, i * 3); } if (out) { m.geometry = m.geometry.clone(); m.geometry.setAttribute('position', new THREE.BufferAttribute(out, 3)); } });
}
/** The tight loop round a slice: points { p: [u, v], n: [u, v] } on the skin, dipping into hollows a little and ignoring spikes. */
export function girth(tris, axis, at, half, N = 56) {
  const [U, V, W] = AX[axis], cuts = [at - half, at, at + half].map((c) => { const seg = []; for (let i = 0; i < tris.length; i += 3) { const q = []; for (let e = 0; e < 3; e++) { const a = tris[i + e], b = tris[i + ((e + 1) % 3)], da = a[W] - c, db = b[W] - c; if (da * db < 0) { const t = da / (da - db); q.push([a[U] + (b[U] - a[U]) * t, a[V] + (b[V] - a[V]) * t]); } } if (q.length === 2) seg.push(q); } return seg; }), all = cuts.flat(2); if (all.length < 6) return null;
  const lo = [0, 1].map((k) => Math.min(...all.map((q) => q[k]))), hi = [0, 1].map((k) => Math.max(...all.map((q) => q[k]))), cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, around = (k) => (k + N * 4) % N;
  // how far out the skin is in every direction; the middle one of the three cuts
  let r = Array.from({ length: N }, (_, k) => { const a = (k / N) * 2 * PI, dx = Math.cos(a), dy = Math.sin(a); return cuts.map((seg) => { let m = 0; for (const [p, q] of seg) { const px = p[0] - cx, py = p[1] - cy, ex = q[0] - p[0], ey = q[1] - p[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const t = (px * ey - py * ex) / d, u = (px * dy - py * dx) / d; if (t > m && u >= -0.001 && u <= 1.001) m = t; } return m; }).sort((x, y) => x - y)[1]; });
  const med = [...r].sort((a, b) => a - b)[N >> 1]; r = r.map((v) => v || med); r = r.map((_, k) => [-3, -2, -1, 0, 1, 2, 3].map((q) => r[around(k + q)]).sort((a, b) => a - b)[4]);
  // leather is stiff: it bridges narrow hollows instead of following them
  const P = r.map((v, k) => [Math.cos((k / N) * 2 * PI) * v, Math.sin((k / N) * 2 * PI) * v]); for (let pass = 0; pass < 60; pass++) for (let k = 0; k < N; k++) { const a = P[around(k - 1)], b = P[around(k + 1)], q = P[k], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (Math.hypot(...m) > Math.hypot(...q)) { q[0] = m[0]; q[1] = m[1]; } else if (pass > 54) { q[0] += (m[0] - q[0]) * 0.35; q[1] += (m[1] - q[1]) * 0.35; } }
  const near = (k) => P[around(k)], norm = (k) => { const a = near(k - 1), b = near(k + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  return P.map((q, k) => ({ p: [q[0] + cx, q[1] + cy], n: norm(k) }));
}
/** A closed band of rectangular section: from w0 to w1 along the axis, standing e0 to e1 off the body. */
function band(loop, axis, at, w0, w1, e0, e1) {
  const [U, V, W] = AX[axis], pos = [], idx = [], n = loop.length; loop.forEach(({ p, n: q }) => { for (const [w, e] of [[w0, e0], [w0, e1], [w1, e1], [w1, e0]]) { const v = [0, 0, 0]; v[U] = p[0] + q[0] * e; v[V] = p[1] + q[1] * e; v[W] = at + w; pos.push(...v); } });
  for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) { const a = i * 4 + s, b = i * 4 + ((s + 1) % 4), c = ((i + 1) % n) * 4 + s, d = ((i + 1) % n) * 4 + ((s + 1) % 4); axis === 'y' ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const both = (name) => mat(name, { side: THREE.DoubleSide });
/** A stitched leather belt with a brass buckle where you can see it. `look` is the direction the buckle should face. */
export function belt(tris, axis, at, { half = 0.05, look = [0, 0.35, 1], colour = 'leather', shut = 1 } = {}) {
  const loop = girth(tris, axis, at, half); if (!loop) return null; const g = group(), [U, V, W] = AX[axis], wide = Math.max(...loop.map((q) => q.p[0])) - Math.min(...loop.map((q) => q.p[0])), thin = Math.min(1, Math.max(0.35, wide / 0.4)), e = 0.008 * thin;
  put(g, band(loop, axis, at, -half, half, e - 0.02, e + 0.014 * thin), both(colour)); for (const s of [-1, 1]) put(g, band(loop, axis, at, s * half * 0.74 - 0.004, s * half * 0.74 + 0.004, e + 0.01 * thin, e + 0.0175 * thin), both('cream'));
  let best = null, score = -9; for (const q of loop) { const v = [0, 0, 0]; v[U] = q.n[0]; v[V] = q.n[1]; const s = v[0] * look[0] + v[1] * look[1] + v[2] * look[2]; if (s > score) { score = s; best = q; } }
  // buckle: frame, pin, and the loose end tucked through a loop
  const at3 = [0, 0, 0], n3 = new THREE.Vector3(), w3 = new THREE.Vector3(); at3[U] = best.p[0] + best.n[0] * (e + 0.02 * thin); at3[V] = best.p[1] + best.n[1] * (e + 0.02 * thin); at3[W] = at; n3.setComponent(U, best.n[0]); n3.setComponent(V, best.n[1]); w3.setComponent(W, 1);
  const b = group(g, ...at3), t = new THREE.Vector3().crossVectors(w3, n3); b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, w3, n3)); const r = half * 1.32;
  for (const s of [-1, 1]) { put(b, geo.box(r * 2.1, 0.02, 0.022, 0.007), 'brass', [0, s * r, 0]); put(b, geo.box(0.02, r * 2.1, 0.022, 0.007), 'brass', [s * r, 0, 0]); } put(b, geo.cyl(0.008, 0.008, r * 2, 6), 'gold', [0, 0, 0.012], [0, 0, PI / 2]); if (wide > 0.3) put(b, geo.box(0.022, half * 2.3, 0.02, 0.006), 'leather', [r + 0.05, 0, -0.004]); if (Math.max(...loop.map((q) => Math.abs(q.p[0]))) > 0.3) for (let i = 0; i < 3; i++) put(b, geo.cyl(0.006, 0.006, 0.008, 6), 'black', [-r - 0.03 - i * 0.035, 0, -0.006], [PI / 2, 0, 0]);
  g.userData.shut = shut; return g;
}
/** A fat rubber band. */
export function rubber(tris, axis, at, colour, half = 0.022, lift = 0) { const loop = girth(tris, axis, at, half, 40); if (!loop) return null; const g = group(); put(g, band(loop, axis, at, -half, half, -0.01, 0.032 + lift), both(colour)); put(g, band(loop, axis, at, -half * 0.45, half * 0.45, 0.02, 0.041 + lift), both(colour)); return g; }

/** A lead boot, cast to the pole it goes on: the foot is measured at several heights and the shell follows. */
export function boot(tris, high) {
  const at = [0.02, 0.33, 0.66, 1].map((k) => 0.012 + k * (high - 0.012)), rings = at.map((y) => girth(tris, 'y', y, 0.006)); if (rings.some((r) => !r)) return null; const g = group(), n = rings[0].length, pos = [], idx = [], e = 0.021;
  const add = (ring, y, off) => { const b = pos.length / 3; ring.forEach(({ p, n: q }) => pos.push(p[0] + q[0] * off, y, p[1] + q[1] * off)); return b; }, wall = (a, b) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
  const out = [add(rings[0], -0.012, e), ...rings.map((r, i) => add(r, at[i], e))], lip = add(rings[3], at[3] - 0.004, -0.012); for (let i = 1; i < out.length; i++) wall(out[i - 1], out[i]); wall(out[4], lip); const c = pos.length / 3, mx = rings[0].reduce((s, q) => s + q.p[0], 0) / n, mz = rings[0].reduce((s, q) => s + q.p[1], 0) / n; pos.push(mx, -0.012, mz); for (let i = 0; i < n; i++) idx.push(c, out[0] + i, out[0] + ((i + 1) % n));
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); o.setIndex(idx); o.computeVertexNormals(); put(g, o, both('iron'));
  put(g, band(rings[3], 'y', high - 0.014, -0.014, 0.014, 0.004, e + 0.012), both('brass')); put(g, band(rings[0], 'y', 0.012, -0.012, 0.012, 0.004, e + 0.008), both('steel')); for (const k of [0.1, 0.4, 0.6, 0.9]) { const q = rings[2][Math.round(k * n) % n]; put(g, geo.ball(0.015, 1), 'brass', [q.p[0] + q.n[0] * (e + 0.002), at[2] - 0.03, q.p[1] + q.n[1] * (e + 0.002)]); }
  return g;
}

/** A knitted cosy: ribbed wool, a fluffy cuff and a pompom. Unit size: 1 wide, 1 high, standing on its cuff. */
export function cosy(colour = 'red', { pom = true, stripe = 'cream', open = false } = {}) {
  const g = group(), N = 28, prof = open ? [[0.5, 0.04], [0.52, 0.2], [0.515, 0.42], [0.49, 0.62], [0.43, 0.8], [0.34, 0.93], [0.27, 0.97]] : [[0.5, 0.04], [0.52, 0.2], [0.51, 0.4], [0.455, 0.62], [0.33, 0.82], [0.16, 0.94], [0, 0.97]], pos = [], col = [], idx = [], c = new THREE.Color(), base = mat(colour).color, alt = mat(stripe).color;
  prof.forEach(([r, y], i) => { for (let a = 0; a <= N; a++) { const t = (a / N) * 2 * PI, k = r * (a % 2 ? 1.035 : 0.965); pos.push(Math.cos(t) * k, y, Math.sin(t) * k); c.copy(i === 2 ? alt : base).multiplyScalar(a % 2 ? 1.08 : 0.86); col.push(c.r, c.g, c.b); if (i && a < N) { const p = (i - 1) * (N + 1) + a, q = p + N + 1; idx.push(p, q, q + 1, p, q + 1, p + 1); } } });
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); o.setIndex(idx); o.computeVertexNormals(); put(g, o, mat('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }));
  for (let i = 0; i < 15; i++) { const a = (i / 15) * 2 * PI; put(g, geo.ball(0.115, 1), 'white', [Math.cos(a) * 0.5, 0.05 + (i % 2) * 0.015, Math.sin(a) * 0.5], [i, i * 2, 0], [1.05, 0.95, 1]); } if (open) put(g, geo.torus(0.27, 0.05, 6, 20), stripe, [0, 0.965, 0], [PI / 2, 0, 0]); else if (pom) for (let i = 0; i < 7; i++) put(g, geo.ball(0.1, 1), 'white', i ? [Math.cos(i) * 0.075, 1.02 + (i % 2) * 0.07, Math.sin(i) * 0.075] : [0, 1.08, 0], [i, i, i]);
  return g;
}
