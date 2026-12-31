// The wrapping paper. One present, one uncut sheet: a grid of points whose place on the flat sheet never changes (that is also where
// its print comes from), bent by a few exact rules into tubes, triangles, pleats and twists. Nothing here is simulated; every
// pose follows from how far each flap has been pulled, so paper can be folded, let go and opened again and always lies the same.
//   Boxed   a tube round a silhouette, both ends folded in: triangles and flaps on a box, pleats to the middle on anything round
//   Pouch   a loose bag round something soft or tall: two sides swing up on their hinge at the foot, overlap in front, then the top is pinched
//   Gather  drawn up all round something upright and pinched into a neck
//   Rolled  wound round something long, both ends twisted
import * as THREE from 'three';
import { group, paperFront, paperReverse, paperEdge, smoothFront, smoothReverse } from './kit.js';
import { clamp, lerp, smooth } from '../core/util.js';

const PI = Math.PI, HALF = PI / 2, FAR = new THREE.Sphere(new THREE.Vector3(), 9), P = new THREE.Vector3(), HOT = '#ffb03a';
const edgeMat = () => new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
/** Sorted numbers without near doubles. */
const uniq = (a) => a.sort((x, y) => x - y).filter((v, i, l) => !i || v - l[i - 1] > 1e-3);
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

/** What the station and the hand see of one flap: a row and a column on the shared sheet. */
class Flap {
  constructor(sheet, id, { grips, spot, edge, twist }) { Object.assign(this, { sheet, id, grips, spot, twist, t: 0, root: { visible: true }, paper: true }); this.edge = sheet.trim(edge); }
  shape(t, grow = 1, wob = 0, flutter = 0) { this.t = t; const s = this.sheet; if (Math.abs((s.T[this.id] ?? -1) - t) > 1e-4) { s.T[this.id] = t; s.dirty = true; } const w = t > 0.995 ? 0 : Math.round((Math.sin(wob) * 0.02 + flutter * 0.35) * 200) / 200; if (s.W[this.id] !== w) { s.W[this.id] = w; s.dirty = true; } if (Math.abs(s.grow - grow) > 1e-3) { s.grow = grow; s.dirty = true; } }
  point(row, col, t, out) { const T = this.sheet.T, was = T[this.id]; T[this.id] = t; this.sheet.pose(); this.sheet.at(row, col, out); T[this.id] = was; this.sheet.stale = true; return out; }
  hit(ray) { return this.sheet.hit(ray, this.id); }
  dispose() { this.edge.geometry.dispose(); this.edge.material.dispose(); }
}
class Sheet {
  /** nu x nv cells; uv(i, j) is the place on the flat sheet; diag(i, j) says which way a cell is split; flip turns the print over. */
  build(parent, nu, nv, uv, pattern, { flip = false, closed = false, diag = () => false } = {}) {
    Object.assign(this, { nu, nv, T: {}, W: {}, grow: 1, dirty: true, root: group(parent) }); const n = (nu + 1) * (nv + 1), g = this.g = new THREE.BufferGeometry(), idx = [], q = new Float32Array(n * 2); this.cell = (i, j) => { const a = i * (nv + 1) + j, b = a + nv + 1, t = diag(i, j) ? [a, b, b + 1, a, b + 1, a + 1] : [a, b, a + 1, a + 1, b, b + 1]; return flip ? [t[0], t[2], t[1], t[3], t[5], t[4]] : t; };
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [u, v] = uv(i, j); q[(i * (nv + 1) + j) * 2] = u; q[(i * (nv + 1) + j) * 2 + 1] = v; } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) idx.push(...this.cell(i, j));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(q, 2)); g.setIndex(idx); g.boundingSphere = FAR; this.a = new THREE.Mesh(g, paperFront(pattern)); this.b = new THREE.Mesh(g, paperReverse()); for (const m of [this.a, this.b]) { m.frustumCulled = false; m.castShadow = m === this.a; m.receiveShadow = true; this.root.add(m); }
    const rim = [], v = (i, j) => i * (nv + 1) + j; if (!closed) for (let i = 0; i < nu; i++) rim.push(v(i, 0), v(i + 1, 0), v(i, nv), v(i + 1, nv)); for (let j = 0; j < nv; j++) if (closed) rim.push(v(nu, j), v(nu, j + 1)); else rim.push(v(0, j), v(0, j + 1), v(nu, j), v(nu, j + 1)); const e = this.cut = new THREE.BufferGeometry(); e.setAttribute('position', g.attributes.position); e.setIndex(rim); e.boundingSphere = FAR; const l = new THREE.LineSegments(e, paperEdge()); l.frustumCulled = false; this.root.add(l);
  }
  trim(cells) { const e = new THREE.BufferGeometry(); e.setAttribute('position', this.g.attributes.position); e.setIndex(cells.flatMap(([i, j]) => this.cell(clamp(i, 0, this.nu - 1), clamp(j, 0, this.nv - 1)))); e.boundingSphere = FAR; const m = new THREE.Mesh(e, edgeMat()); m.renderOrder = 4; m.frustumCulled = false; this.root.add(m); return m; }
  flush() { if (!this.dirty) return; this.dirty = false; this.pose(); const p = this.g.attributes.position; let n = 0; for (let i = 0; i <= this.nu; i++) for (let j = 0; j <= this.nv; j++) { this.at(i, j, P); p.setXYZ(n++, P.x * this.grow, P.y, P.z * this.grow); } p.needsUpdate = true; }
  hit(ray, id) {
    this.flush(); const h = ray.intersectObject(this.a, false).concat(ray.intersectObject(this.b, false)).sort((x, y) => x.distance - y.distance)[0]; if (!h) return null; const p = this.g.attributes.position; let k = h.face.a, d = 9; for (const v of [h.face.a, h.face.b, h.face.c]) { const e = P.fromBufferAttribute(p, v).applyMatrix4(this.a.matrixWorld).distanceTo(h.point); if (e < d) { d = e; k = v; } }
    const i = Math.floor(k / (this.nv + 1)), j = k % (this.nv + 1), at = this.owns(id, i, j); return at ? { row: at[0], col: at[1], d: h.distance } : null;
  }
  dispose() { this.g.dispose(); this.cut.dispose(); }
}

/** A chain of paper lying on the desk at one end and following `goal` angles where it has been pulled up. */
function chain(out, x0, y0, seg, goal, t, rest, wob, floor = 0.004) {
  let x = x0, y = y0; const n = seg.length; out[0] = [x, y]; for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, k = smooth(clamp(t * 1.75 - q * 0.75, 0, 1)), a = lerp(rest(q) + wob * q, goal[i], k); x += Math.cos(a) * seg[i]; y = Math.max(floor, y + Math.sin(a) * seg[i]); out[i + 1] = [x, y]; } return out;
}

export class Boxed extends Sheet {
  /** half: the right half of the silhouette from the floor up, [[x, y]...]. square: ends fold in flaps and triangles, else in pleats. */
  constructor(parent, { half, d, ids, pattern, square, lap = 0.09, layer = 0.006 }) {
    super(); const w = half[0][0], H = half[half.length - 1][1]; Object.assign(this, { w, H, d, half, ids, square, layer });
    const reach = square ? Math.min(H * 0.5, w) + 0.045 : Math.max(...half.map(([x, y]) => Math.hypot(x, y - H * 0.47))) * 1.01, e = this.e = reach, QN = 6, Q = this.Q = steps(0, e, QN);
    // the way up and over, as distances from the lower corner: creases fall on corners, and near them the grid is even, so that triangles crease cleanly
    const L = [0]; for (let i = 1; i < half.length; i++) L.push(L[i - 1] + Math.hypot(half[i][0] - half[i - 1][0], half[i][1] - half[i - 1][1])); this.over = lap * 2 * w; const end = L[L.length - 1] + this.over, near = Q.filter((q) => q < w * 0.96);
    const run = square ? uniq([...near, ...Q.filter((q) => q < H).flatMap((q) => [q, H - q]), H, ...near.map((q) => H + q), H + w * 0.55, H + w, end].filter((v) => v >= 0 && v <= end + 1e-6)) : uniq([...L, ...L.slice(1).flatMap((v, i) => (v - L[i] > 0.12 ? steps(L[i], v, Math.ceil((v - L[i]) / 0.09)).slice(1, -1) : [])), end]);
    const base = square ? uniq([...near.map((q) => w - q), 0].filter((v) => v < w - 1e-3)) : steps(0, w, 4).slice(0, -1);
    this.run = run; this.goal = run.slice(1).map((v, i) => { const m = (v + run[i]) / 2; let k = L.findIndex((q) => q >= m); if (k < 0) return PI; return Math.atan2(half[k][1] - half[k - 1][1], half[k][0] - half[k - 1][0]); }).map((a) => (a < 0 ? a + 2 * PI : a)); this.seg = run.slice(1).map((v, i) => v - run[i]);
    // u: along the girth, negative on the left. Kept as { side, s } with s < 0 for the part under the present
    const right = [...base.map((x) => ({ x, k: -1 })), ...run.map((_, k) => ({ k }))]; this.U = [...right.slice(1).reverse().map((q) => ({ ...q, s: -1 })), ...right.map((q) => ({ ...q, s: 1 }))]; this.flatU = this.U.map((q) => q.s * (q.k < 0 ? q.x : w + run[q.k]));
    const mid = steps(-d, d, 4); this.V = [...Q.slice(1).reverse().map((q) => ({ z: -d, q, s: -1 })), ...mid.map((z) => ({ z, q: 0, s: z < 0 ? -1 : 1 })), ...Q.slice(1).map((q) => ({ z: d, q, s: 1 }))];
    const nu = this.U.length - 1, nv = this.V.length - 1; this.cu = nu / 2; this.R = [[], []]; this.lie = Math.min(...half.map(([x]) => x));
    // cells near the corners are split along the crease that a triangle will need
    const diag = (i, j) => { const a = this.U[i], b = this.U[i + 1], z = this.V[j + 1].q > 0 || this.V[j].q > 0; if (!square || !z) return (i + j) % 2 === 0; const mu = (Math.abs(this.flatU[i]) + Math.abs(this.flatU[i + 1])) / 2, grows = this.flatU[i] >= 0, away = this.V[j + 1].s > 0, bottom = mu < w, top = mu > w + H, lower = !bottom && !top && mu - w < H / 2; let up = bottom ? false : top ? true : lower; if (!grows) up = !up; if (!away) up = !up; void a; void b; return up; };
    this.build(parent, nu, nv, (i, j) => [this.flatU[i], this.V[j].z + this.V[j].s * this.V[j].q], pattern, { diag, flip: false });
    const J = steps(1, nv - 1, 4).map(Math.round), I = Array.from({ length: nu }, (_, i) => i), inEnd = (i) => Math.abs(this.flatU[i]) > w + H - 0.02 || Math.abs(this.flatU[i + 1]) > w + H - 0.02 || !square; const all = Array.from({ length: nv }, (_, j) => j), m = nv >> 1, side = clamp(Math.round(run.length * 0.45), 1, run.length - 2);
    const topC = this.topRow = nu - run.findIndex((v) => 0) - 0; void topC; const crown = this.crown = this.U.findIndex((q) => q.s > 0 && q.k >= 0 && run[q.k] >= L[L.length - 1] - 1e-3);
    this.flaps = {
      [ids[0]]: new Flap(this, ids[0], { grips: [[0, m], [0, 2], [0, nv - 2], [Math.round(run.length * 0.4), m], ...J.map((j) => [0, j])], spot: [side, m], edge: all.map((j) => [0, j]) }),
      [ids[1]]: new Flap(this, ids[1], { grips: [[nu, m], [nu, 2], [nu, nv - 2], [nu - Math.round(run.length * 0.4), m], ...J.map((j) => [nu, j])], spot: [nu - side, m], edge: all.map((j) => [nu - 1, j]) }),
      [ids[2]]: new Flap(this, ids[2], { grips: [[crown, nv], [crown + 1, nv], [nu, nv], [crown - 3, nv]], spot: [crown, nv - 2], edge: I.filter(inEnd).map((i) => [i, nv - 1]) }),
      [ids[3]]: new Flap(this, ids[3], { grips: [[crown, 0], [crown + 1, 0], [nu, 0], [crown - 3, 0]], spot: [crown, 2], edge: I.filter(inEnd).map((i) => [i, 0]) }),
    };
  }
  pose() { const r = (q) => 0.03 + q ** 3 * 0.75; this.ids.slice(0, 2).forEach((id, k) => chain(this.R[k], this.w, 0.004, this.seg, this.goal, this.T[id] ?? 0, r, this.W[id] ?? 0)); this.up = Math.min(1, this.T[this.ids[0]] ?? 0, this.T[this.ids[1]] ?? 0); }
  owns(id, i, j) { const k = this.ids.indexOf(id), v = this.V[j], u = this.U[i]; if (k === 0) return u.s < 0 && u.k >= 0 ? [Math.min(i, this.cu - 6), j] : null; if (k === 1) return u.s > 0 && u.k >= 0 ? [Math.max(i, this.cu + 6), j] : null; const s = k === 2 ? 1 : -1; if (v.s !== s || (v.q <= 0 && Math.abs(v.z) < this.d - 1e-6)) return null; return [this.square ? this.crown : i, s > 0 ? Math.max(j, this.nv - 3) : Math.min(j, 3)]; }
  /** Which of the two long sides lies on top right now: the one folded last. */
  set top(id) { if (id !== this._top && (id === this.ids[0] || id === this.ids[1])) { this._top = id; this.dirty = true; } } get top() { return this._top ?? this.ids[1]; }
  at(i, j, out) {
    const u = this.U[i], v = this.V[j], { w, H } = this, side = u.s < 0 ? 0 : 1; let x, y; if (u.k < 0) { x = u.x; y = 0.004; } else [x, y] = this.R[side][u.k];
    const past = u.k >= 0 && this.run[u.k] > this.run[this.run.length - 1] - this.over - w * 1.02, lift = u.k > 0 ? this.layer * (this.ids[side] === this.top ? 1.9 : 0.4) : 0, t = this.T[this.ids[side]] ?? 0; if (t > 0.2 && u.k > 0) { const f = clamp((this.run[u.k]) / 0.05, 0, 1) * lift; if (past || !this.square) y += f; if (!past || !this.square) x += f; }
    const q = v.q, tE = this.T[this.ids[v.s > 0 ? 2 : 3]] ?? 0; if (!q) return out.set(u.s * x, y, v.z);
    if (tE <= 0 || this.up < 0.9) return out.set(u.s * x, y - (y > 0.05 ? 0 : 0), v.z + v.s * q);
    return (this.square ? this.fold(u, x, y, q, tE, out) : this.pleat(i, u, x, y, q, tE, out)).setZ(v.s * (this.d + out.z)).setX(out.x);
  }
  /** One corner of a flap: `s` in from the corner, `q` out from the crease, `a` how far the side has gone in (0 to 90 degrees). The
   *  part beyond the 45 degree crease turns over it like a page: that is the triangle. */
  gusset(s, q, a) { if (q <= s) return [s, q, 0]; const c = (s + q) / 2, p = (q - s) / 2, b = a * 2; return [c - p * Math.cos(b), c + p * Math.cos(b), (q - s) * 0.7071 * Math.sin(b) ]; }
  flap(s, q, a, turn, top, lay) { const [i, o, h] = this.gusset(s, q, a), c = Math.cos(turn), n = Math.sin(turn), up = o * n + h * c, near = Math.min(1, o / this.Q[1]) * (q > s + 1e-6 ? 0.55 : 1); return [i, top ? this.H - up : up, o * c - h * n + lay * near]; }
  fold(u, x, y, q, t, out) {
    const { w, H } = this, a = HALF * smooth(t / 0.55), low = HALF * smooth(t * 1.12), high = HALF * smooth(clamp(t * 1.06 - 0.06, 0, 1)), lay = smooth(t), S = this.run[u.k] ?? 0, sg = u.s, big = this.top === this.ids[u.s < 0 ? 0 : 1] ? this.layer * 1.9 : this.layer * 0.4;
    if (u.k < 0 || S <= 0) { const [i, Y, Z] = this.flap(w - (u.k < 0 ? u.x : w), q, a, low, false, 0.009 * lay); return out.set(sg * (w - i), Y + 0.004, Z); }
    if (S >= H - 1e-4) { const [i, Y, Z] = this.flap(S - H, q, a, high, true, (0.022 + big * 0.3) * lay); return out.set(sg * (w - i), Y + big * (1 - lay * 0.5), Z); }
    let X = w + 0.003 - q * Math.sin(a), Y = S; const under = (0.002 + (sg > 0 ? 0.0015 : 0)) * lay * Math.min(1, S / this.Q[1], (H - S) / this.Q[1]); let Z = q * Math.cos(a) + under; const pull = (near, turn, top) => { const k = clamp(1 - near / q, 0, 1); if (!k) return; const [i, y1, z1] = this.flap(0, q, a, turn, top, 0); X += (w - i - (w - q * Math.sin(a))) * k; Y += (y1 - (top ? H : 0)) * k; Z += (z1 - q * Math.cos(a)) * k; }; pull(S, low, false); pull(H - S, high, true); return out.set(sg * X, Y, Z);
  }
  /** Round ends: the rim is drawn in to the middle and the spare paper stands in pleats. */
  pleat(i, u, x, y, q, t, out) {
    const cy = this.H * 0.47, X = u.s * x, dx = -X, dy = cy - y, D = Math.hypot(dx, dy) || 1, a = HALF * smooth(t), go = Math.min(D, q * Math.sin(a)) / D, f = q / this.e, z = i % 2 ? 1 : 0; return out.set(X + dx * go + (-dy / D) * z * 0.022 * f * smooth(t) * u.s, y + dy * go, q * Math.cos(a) + smooth(t) * (0.006 + z * 0.02 * f * (1.5 - f) + f * 0.012));
  }
}

export class Gather extends Sheet {
  /** rho(y, a): how far the present reaches out at height y in direction a. neck: radius it is pinched to. ids: the pulls (2 or 4), then the neck if it has one of its own. */
  constructor(parent, { H, rho, ids, own, pattern, neck = 0.06, dome = false, folds = [], fan = 0.17 }) {
    super(); this.N = 64; Object.assign(this, { H, rho, ids, own, neck, folds, dome }); const N = this.N, ang = (j) => HALF + (j / N) * 2 * PI, rows = dome ? 15 : 13, foot = 0.02; this.ang = ang;
    // height stations up the body, then in to the neck, up through it and out again
    const ys = dome ? Array.from({ length: rows + 1 }, (_, i) => (H * (1 - Math.cos(lerp(0.3, 2.74, i / rows)))) / 2) : steps(foot, H, rows), top = H + (dome ? 0.05 : 0.09); this.ys = ys; const cols = [];
    for (let j = 0; j <= N; j++) { const a = ang(j), r0 = rho(ys[0], a), pts = [[0, 0.004], [r0 * 0.55, 0.004], [r0, 0.006], ...ys.slice(1).map((y) => [rho(y, a), y])]; const last = pts[pts.length - 1][0]; pts.push([Math.max(neck * 1.25, last * 0.45), lerp(H, top, 0.75)], [neck, top], [neck * 1.02, top + 0.045]); cols.push(pts); }
    this.body = cols[0].length - 3; this.rim = cols[0].length - 1; const len = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0), most = Math.max(...cols.map(len)) + fan, sq = (a) => (Math.abs(Math.cos(a)) ** 3.2 + Math.abs(Math.sin(a)) ** 3.2) ** (-1 / 3.2), FN = 4;
    this.C = cols.map((p, j) => { const a = ang(j), rest = clamp(most * sq(a) - len(p), fan * 0.8, fan * 1.7), g = p.slice(1).map((q, i) => [Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), Math.atan2(q[1] - p[i][1], q[0] - p[i][0])]); for (let k = 0; k < FN; k++) g.push([rest / FN, 1.3 - k * 0.26]); let prev = 0; for (const s of g) { while (s[1] < prev - PI) s[1] += 2 * PI; prev = s[1]; } return { a, seg: g.map((q) => q[0]), goal: g.map((q) => q[1]), arc: g.reduce((s, q) => (s.push(s[s.length - 1] + q[0]), s), [0]) }; });
    const nr = this.C[0].seg.length; this.build(parent, nr, N, (i, j) => { const c = this.C[j]; return [Math.cos(c.a) * c.arc[i], Math.sin(c.a) * c.arc[i]]; }, pattern, { closed: true, diag: (i, j) => (i + j) % 2 === 0 });
    this.poly = this.C.map(() => []); const near = (a) => Math.round((((a - HALF) / (2 * PI) + 2) % 1) * N) % N, dirs = this.dirs = ids.length === 2 ? [PI, 0] : [0, HALF, PI, -HALF], half = PI / ids.length; this.flaps = {};
    ids.forEach((id, k) => { const c = near(dirs[k]), span = Math.round((N * half) / (2 * PI)), list = Array.from({ length: span * 2 }, (_, q) => (c - span + q + N) % N); this.flaps[id] = new Flap(this, id, { grips: [[nr, c], [nr, (c + 5) % N], [nr, (c + N - 5) % N], [nr - 5, c]], spot: [6, Math.max(1, c)], edge: list.map((j) => [nr - 1, j]) }); });
    if (own) this.flaps[own] = new Flap(this, own, { grips: [[nr, Math.round(N / 2)], [nr, 6], [nr, N - 6], [this.rim, 2]], spot: [this.body, 2], edge: Array.from({ length: N }, (_, j) => [nr - 1, j]) });
  }
  /** How much a pull has hold of the paper in direction a. */
  share(k, a) { const n = this.ids.length, d = Math.abs(Math.atan2(Math.sin(a - this.dirs[k]), Math.cos(a - this.dirs[k]))), h = PI / n; return smooth(clamp((h * 1.22 - d) / (h * 0.44), 0, 1)); }
  pose() {
    const T = this.ids.map((id) => this.T[id] ?? 0), W = this.ids.map((id) => this.W[id] ?? 0), own = this.own ? this.T[this.own] ?? 0 : 1, all = Math.min(...T);
    this.C.forEach((c, j) => { let t = 0, s = 0, wob = 0; for (let k = 0; k < T.length; k++) { const q = this.share(k, c.a); t += T[k] * q; wob += W[k] * q; s += q; } t /= s; wob /= s; c.t = t; const back = Math.max(0, -Math.sin(c.a)), rest = (q) => (q < 0.12 ? 0 : Math.min(1.45, 0.03 + (q - 0.12) ** 2 * 0.75 + back * back * Math.max(0, q - 0.22) * 3.4)), out = this.poly[j], n = c.seg.length; let x = 0, y = 0.004; out[0] = [0, 0.004];
      for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, k = smooth(clamp(t * 1.75 - q * 0.75, 0, 1)); let goal = c.goal[i]; if (this.own && i >= this.body) goal = lerp(1.32 + (i - this.body) * 0.03, goal, smooth(own)); const a = lerp(rest(q) + wob * q, goal, k); x += Math.cos(a) * c.seg[i]; y = Math.max(0.004, y + Math.sin(a) * c.seg[i]); out[i + 1] = [Math.max(i > 1 ? 0.02 : 0, x), y]; } });
    this.tight = all * own;
  }
  owns(id, i, j) { if (id === this.own) return i > this.body - 2 ? [Math.max(i, this.rim), j % this.N] : null; const k = this.ids.indexOf(id), a = this.C[j].a; return i > 1 && this.share(k, a) >= 0.5 ? [Math.max(i, 7), j % this.N] : null; }
  at(i, j, out) {
    const c = this.C[j], [r, y] = this.poly[j][i], flat = c.arc[i], t = c.t; let a = c.a, R = r;
    if (t > 0 && i > 1) {
      // the ring of paper is far longer than the ring it now has to follow; what is left over stands in pleats
      const spare = clamp(flat / Math.max(r, 0.03) - 1, 0, 3), gap = (2 * PI * Math.max(r, 0.03)) / this.N, k = smooth(clamp(t * 1.4 - 0.4, 0, 1)), deep = Math.min(gap * 0.85 * Math.sqrt(spare * (spare + 2)) * 0.5, i > this.body ? 0.03 : 0.034) * k, uneven = 0.65 + 0.35 * Math.sin(j * 2.4); R += (j % 2 ? deep * 1.7 * uneven : 0) + 0.002;
      for (const [at, wide] of this.folds) { const d = Math.atan2(Math.sin(c.a - at), Math.cos(c.a - at)) / wide; if (Math.abs(d) < 1) { const z = i > 1 ? k : 0; a = lerp(a, at + wide * (d + 1.05 * Math.sin(d * PI)), z); R += (d > -0.5 ? (d > 0.5 ? 0.0 : 0.012) : 0.024) * z * Math.min(1, (1 - Math.abs(d)) * 5); } }
    }
    return out.set(Math.cos(a) * R, y, Math.sin(a) * R);
  }
}

export class Rolled extends Sheet {
  constructor(parent, { hw, rad, ends = 0.36, turns = 1.22, pattern }) {
    super(); Object.assign(this, { hw, rad, ends, turns, ids: ['O', 'TL', 'TR'] }); const n = this.M = 36, X = this.X = uniq([...steps(-hw - ends, -hw, 11), ...steps(-hw, hw, 8), ...steps(hw, hw + ends, 11)]), circ = 2 * PI * rad * turns, seg = circ / n; this.seg = Array(n).fill(seg); this.goal = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * turns * 2 * PI); this.circ = circ;
    this.build(parent, X.length - 1, n, (i, j) => [X[i], j * seg], pattern, { flip: false, diag: (i, j) => (X[i] < 0) === ((i + j) % 2 === 0) }); this.R = []; const nu = X.length - 1, c = nu >> 1, all = Array.from({ length: nu }, (_, i) => i), row = Array.from({ length: n }, (_, j) => j), L = 4, tw = (s) => ({ twist: { s, half: hw, rad }, grips: [[s < 0 ? 1 : nu - 1, 9], [s < 0 ? 4 : nu - 4, 9], [s < 0 ? 1 : nu - 1, 20]], spot: [s < 0 ? L : nu - L, 9], edge: row.flatMap((j) => (s < 0 ? [[0, j], [1, j]] : [[nu - 1, j], [nu - 2, j]])) });
    this.flaps = { O: new Flap(this, 'O', { grips: [[c, n], [c - 3, n], [c + 3, n], [c, n - 8], [c - 6, n], [c + 6, n]], spot: [c, 14], edge: all.map((i) => [i, n - 1]) }), TL: new Flap(this, 'TL', tw(-1)), TR: new Flap(this, 'TR', tw(1)) };
  }
  pose() { chain(this.R, 0, 0.004, this.seg, this.goal, this.T.O ?? 0, (q) => 0.015 + q ** 3 * 0.5, this.W.O ?? 0); }
  owns(id, i, j) { const x = this.X[i]; if (id === 'O') return Math.abs(x) <= this.hw + 1e-3 || (this.T.O ?? 0) < 0.9 ? [clamp(i, 9, this.nu - 9), Math.max(j, 14)] : null; return id === 'TL' ? (x < -this.hw + 0.02 ? [Math.min(i, 5), j] : null) : x > this.hw - 0.02 ? [Math.max(i, this.nu - 5), j] : null; }
  at(i, j, out) {
    const X = this.X[i], s = X < 0 ? -1 : 1, q = clamp((Math.abs(X) - this.hw) / this.ends, 0, 1), t = this.T[s < 0 ? 'TL' : 'TR'] ?? 0, up = this.T.O ?? 0, lay = up * (j / this.M) * 0.012; let [z, y] = this.R[j]; let x = X;
    if (up > 0.5) { const cy = this.rad, dz = z, dy = y - cy, r = Math.hypot(dz, dy), a = Math.atan2(dy, dz), k = smooth(t) * smooth(clamp((up - 0.9) * 10, 0, 1)); let R = r + lay * smooth(clamp((up - 0.6) * 4, 0, 1)), b = a; if (q > 0) { const pinch = smooth(clamp(q / 0.42, 0, 1)), fan = clamp((q - 0.5) / 0.5, 0, 1), shut = lerp(lerp(this.rad, 0.026, pinch), 0.15, fan ** 1.6), ridge = (j % 3 ? 0.16 : -0.34) * pinch; R = lerp(R * (1 + q * 0.05), shut * (1 + ridge) + lay, k); b = a + k * (pinch * 2.4 + fan * 0.5) * s; x -= s * k * q * 0.05; } z = Math.cos(b) * R; y = cy + 0.004 + Math.sin(b) * R; }
    return out.set(x, y, z);
  }
}

const Fo = new THREE.Vector3(), Vo = new THREE.Vector3(), Ve = new THREE.Vector3();
/** Paper hinged at the foot of the present. Every point of it only ever swings between where it lies on the desk and where it
 *  rests on the envelope, so neighbours stay neighbours and nothing can cross the present on the way. */
export class Pouch extends Sheet {
  /** rho(y, a): the envelope; ids: left, right, top. */
  constructor(parent, { H, rho, ids, pattern, neck = 0.06, width = 0.86, back = 0.62 }) {
    super(); const N = 108, B = 11, OV = this.ov = 0.27; Object.assign(this, { H, rho, ids: ids.slice(0, 2), own: ids[2], N, neck, soft: true, top: ids[1] }); const S = (a) => rho(H, a), q0 = 3;
    this.tie = H + 0.13; this.ang = (j) => HALF - OV + (j / N) * 2 * (PI + OV);
    // [radius, height] up one column, shut and with the top still open; and the same point on the desk
    const front = rho(0, HALF), zf = front + 0.12, lift = Math.atan2(zf, width), box = (a) => { const c = Math.cos(a), s = Math.sin(a); return 1 / ((Math.abs(c) / width) ** 7 + (Math.abs(s) / (s > 0 ? Math.max(zf * 1.05, 0.3) : back)) ** 7) ** (1 / 7); };
    this.C = Array.from({ length: N + 1 }, (_, j) => {
      const a = this.ang(j), r0 = rho(0, a) * 0.97, s = S(a), shut = [[0, 0.004], [r0 * 0.55, 0.004], [r0, 0.006]], bag = []; for (let i = 0; i <= B; i++) { const y = lerp(0.035, H, i / B); shut.push([rho(y, a), y]); }
      shut.push([lerp(s, neck, 0.42), H + 0.045], [lerp(s, neck, 0.82), H + 0.09], [neck, this.tie], [neck * 1.04, this.tie + 0.035]); for (let k = 1; k <= 4; k++) { const q = k / 4; shut.push([neck + 0.14 * q ** 1.4, this.tie + 0.035 + 0.15 * q]); }
      shut.forEach((p, i) => { const q = Math.max(0, i - (q0 + B)) / 8; bag.push(q ? [s * (1 + 0.05 * q), H + 0.27 * q] : p); });
      const A = PI - lift + (j / N) * (PI + 2 * lift), R = box(A), rise = Math.max(0, -Math.sin(A)), end = [Math.cos(A) * R, 0.014 + rise ** 3 * 0.3, Math.sin(A) * R]; return { a, f: j / N, shut, bag, end, left: 1 - smooth(clamp((j / N - 0.35) / 0.3, 0, 1)) };
    });
    const nr = this.C[0].shut.length - 1, mean = (rho(H * 0.5, 0) + rho(H * 0.5, HALF)) / 2; this.nr = nr; this.body = q0 + B; const up = [0]; for (let i = 1; i <= nr; i++) { const c = this.C[N >> 2].shut; up.push(up[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])); }
    // print runs round and up: how the sheet was laid down, and it never moves on the paper again
    this.build(parent, nr, N, (i, j) => [-(this.C[j].a - HALF) * mean, up[i]], pattern, {}); this.a.material = smoothFront(pattern); this.b.material = smoothReverse(); this.g.computeVertexNormals();
    // the middle of the sheet, where every fold meets under the present, lies flat
    const flat = new THREE.CircleGeometry(1, 48).rotateX(-HALF), fp = flat.attributes.position; for (let i = 1; i < fp.count; i++) { const a = Math.atan2(fp.getZ(i), fp.getX(i)), r = rho(0, a) * 0.95; fp.setXYZ(i, Math.cos(a) * r, 0, Math.sin(a) * r); } this.mid = new THREE.Mesh(flat, this.b.material); this.mid.position.y = 0.0125; this.mid.receiveShadow = true; this.a.parent.add(this.mid);
    const at = (f) => Math.round(f * N), rim = (a, b) => Array.from({ length: at(b) - at(a) }, (_, k) => [nr - 1, at(a) + k]), hold = (l) => l.map((f) => [nr, at(f)]), mid = 9; this.flaps = {
      [ids[0]]: new Flap(this, ids[0], { grips: [...hold([0.12, 0.03, 0.2, 0.28, 0.36, 0.07, 0.16]), [nr - 6, at(0.12)]], spot: [mid, at(0.1)], edge: rim(0, 0.44) }),
      [ids[1]]: new Flap(this, ids[1], { grips: [...hold([0.88, 0.97, 0.8, 0.72, 0.64, 0.93, 0.84]), [nr - 6, at(0.88)]], spot: [mid, at(0.9)], edge: rim(0.56, 1) }),
      [ids[2]]: new Flap(this, ids[2], { grips: [...hold([0.84, 0.16, 0.95, 0.05, 0.72, 0.28]), [this.body + 2, at(0.9)], [this.body + 2, at(0.1)]], spot: [this.body - 1, at(0.94)], edge: rim(0, 1) }) };
  }
  flush() { if (!this.dirty) return; super.flush(); this.g.computeVertexNormals(); this.mid.scale.setScalar(this.grow || 1e-3); }
  dispose() { super.dispose(); this.mid.geometry.dispose(); }
  pose() { const [l, r] = this.ids; this.tl = this.T[l] ?? 0; this.tr = this.T[r] ?? 0; this.wl = this.W[l] ?? 0; this.wr = this.W[r] ?? 0; this.to = smooth(this.T[this.own] ?? 0); }
  owns(id, i, j) { if (id === this.own) return i > this.body - 3 ? [Math.max(i, this.body + 2), j] : null; const f = j / this.N; return i > 2 && (id === this.ids[0] ? f < 0.5 : f > 0.5) ? [this.nr, j] : null; }
  at(i, j, out) {
    const c = this.C[j], t = lerp(this.tr, this.tl, c.left), s = Math.max(0, (i - 2) / (this.nr - 2)), k = i < 3 ? t : smooth(clamp(t * 1.3 - s * 0.3, 0, 1)), S = c.shut[i], G = c.bag[i];
    let r = lerp(G[0], S[0], this.to), y = lerp(G[1], S[1], this.to); const high = clamp((i - this.body + 4) / 6, 0, 1), seam = Math.min(c.f, 1 - c.f), ply = 1 - smooth(clamp((seam - 0.1) / 0.07, 0, 1)), over = (c.f < 0.5 ? this.ids[0] : this.ids[1]) === this.top ? 0.026 : 0;
    // shallow pleats: a few long even folds, deepest where the most paper is gathered
    if (i > 2) r += 0.008 + over * ply * (i > this.body + 1 ? 0.6 : 1) + k * (0.5 + 0.5 * Math.cos(c.f * 2 * PI * 18)) * lerp(0.007, i > this.body + 3 ? 0.03 : 0.02, high * lerp(0.35, 1, this.to)) * (1 - ply * 0.6);
    const ca = Math.cos(c.a), sa = Math.sin(c.a); out.set(ca * r, y + (i < 3 && over ? 0.004 * ply : 0), sa * r); if (i < 3 || k > 0.9999) return out;
    const f = c.shut[2]; Fo.set(ca * f[0], f[1], sa * f[0]); const curl = c.end[1] * s * s; Vo.set((c.end[0] - Fo.x) * s, curl, (c.end[2] - Fo.z) * s); if (k < 1e-4) return out.copy(Fo).add(Vo).setY(Math.max(0.006, Fo.y + Vo.y));
    Ve.copy(out).sub(Fo); const lo = Vo.length(), le = Ve.length(); Vo.divideScalar(lo || 1); Ve.divideScalar(le || 1); const w = Math.acos(clamp(Vo.dot(Ve), -1, 1)), n = Math.sin(w) || 1, wob = lerp(this.wr, this.wl, c.left) * (1 - k) * s * 0.25;
    out.copy(Vo).multiplyScalar(Math.sin((1 - k) * w) / n).addScaledVector(Ve, Math.sin(k * w) / n).multiplyScalar(lerp(lo, le, k)).add(Fo); out.y = Math.max(0.006, out.y + wob);
    // never through the present
    if (out.y < this.H) { const R = Math.hypot(out.x, out.z), a = Math.atan2(out.z, out.x), least = this.rho(out.y, a) + 0.008; if (R < least && R > 1e-4) { out.x *= least / R; out.z *= least / R; } } return out;
  }
}
