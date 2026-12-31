// Things to eat. Every treat is built in slices, so it can be eaten bite by bite: serve() returns { root, bite(n) } with n from
// 0 (untouched) to 4 (nothing left but the evidence).
import * as THREE from 'three';
import { geo, put, group, mat } from './kit.js';

const PI = Math.PI, C = new THREE.Color(), skin = () => mat('#ffffff', { vertexColors: true, roughness: 0.6 });
/** A body along x, cut between x0 and x1: size(x) gives [half height, half width, middle], tint(angle, x) the colour. */
export function loft(x0, x1, size, tint, { n = 6, m = 16, caps = [null, null], bump = () => 0 } = {}) {
  const pos = [], col = [], P = (i, j) => { const x = x0 + ((x1 - x0) * i) / n, a = (j / m) * 2 * PI, [h, w, c] = size(x), k = 1 + bump(a, x); return [x, c + Math.sin(a) * h * k, Math.cos(a) * w * k]; };
  const tri = (q, colour) => { for (const v of q) pos.push(...v); C.set(colour); for (let i = 0; i < 3; i++) col.push(C.r, C.g, C.b); };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), t = tint(((j + 0.5) / m) * 2 * PI, x0 + ((x1 - x0) * (i + 0.5)) / n); tri([a, b, c], t); tri([a, c, d], t); }
  caps.forEach((c, e) => { if (!c) return; const i = e ? n : 0, x = e ? x1 : x0, mid = [x, size(x)[2], 0]; for (let j = 0; j < m; j++) { const a = P(i, j), b = P(i, j + 1); tri(e ? [mid, b, a] : [mid, a, b], c); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals(); return g;
}
const cache = {}, once = (k, f) => (cache[k] ??= f());

const FISH = [[-0.25, 0.02], [-0.2, 0.034], [-0.12, 0.078], [-0.02, 0.118], [0.08, 0.124], [0.16, 0.102], [0.225, 0.06], [0.26, 0.012]];
const fishR = (x) => { for (let i = 1; i < FISH.length; i++) if (x <= FISH[i][0]) { const [a, r] = FISH[i - 1], [b, s] = FISH[i], u = (x - a) / (b - a); return r + (s - r) * u; } return 0.012; };
function fish() {
  const root = group(), b = group(root, 0, 0.15, 0); b.rotation.z = 0.1; const size = (x) => { const r = fishR(x); return [r, r * 0.6, 0]; };
  const tint = (a, x) => { const s = Math.sin(a), row = Math.round(x * 28) + Math.round(a * 3); return s > 0.62 ? '#2c6480' : s > 0.18 ? (row % 2 ? '#4f93ab' : '#5fa6bc') : s > -0.45 ? (row % 2 ? '#a9ccd0' : '#bcdadb') : '#f0e6d2'; }, flesh = '#e58f72', edges = [-0.19, -0.085, 0.01, 0.105];
  const cut = edges.slice(1).map((x, i) => { const g = group(b); put(g, once(`f${i}`, () => loft(edges[i], x, size, tint, { n: 3, caps: [flesh, flesh] })), skin()); return g; });
  put(cut[1], geo.slab([[-0.12, 0], [0.1, 0], [-0.01, 0.1], [-0.1, 0.085]], 0.014, 0.006), '#2c6480', [0.0, 0.1, 0]); for (const s of [-1, 1]) put(cut[2], geo.slab([[0, 0.02], [-0.11, 0.0], [-0.09, -0.07], [-0.01, -0.03]], 0.01, 0.005), '#3b7c96', [0.075, -0.03, s * 0.074], [s * 0.35, s * -0.35, 0]);
  // head and tail are what is always left, joined by the bones
  put(b, once('fh', () => loft(0.105, 0.26, size, tint, { n: 5, caps: [flesh, null] })), skin()); put(b, once('ft', () => loft(-0.25, -0.19, size, tint, { n: 2, caps: [null, flesh] })), skin()); put(b, geo.slab([[0.02, 0.012], [-0.06, 0.06], [-0.14, 0.15], [-0.11, 0.05], [-0.095, 0], [-0.11, -0.05], [-0.14, -0.13], [-0.06, -0.05], [0.02, -0.012]], 0.016, 0.007), '#3b7c96', [-0.235, 0, 0]);
  for (const s of [-1, 1]) { put(b, geo.ball(0.034, 2), 'white', [0.175, 0.034, s * 0.05], [0, 0, 0], [1, 1, 0.5]); put(b, geo.ball(0.019, 2), 'black', [0.18, 0.034, s * 0.063], [0, 0, 0], [1, 1, 0.5]); put(b, geo.ball(0.007, 1), 'white', [0.186, 0.043, s * 0.073]); put(b, geo.torus(0.072, 0.006, 5, 12, 1.7), '#2c6480', [0.068, 0, s * 0.066], [0, s * 0.12, -0.85]); } put(b, geo.torus(0.028, 0.008, 5, 10, 2.6), '#c9705c', [0.236, -0.024, 0], [HALF, 0, -1.3]);
  const bones = group(b); put(bones, geo.cyl(0.009, 0.009, 0.32, 6), 'white', [-0.04, 0, 0], [0, 0, HALF]); for (let i = 0; i < 6; i++) { const x = -0.165 + i * 0.05, h = fishR(x) * 1.7; put(bones, geo.box(0.011, 1, 0.013, 0.004), 'white', [x, 0, 0], [0, 0, 0.18], [1, h, 1]); }
  return { root, bite: (n) => { cut.forEach((c, i) => (c.visible = n <= [2, 1, 0][i])); bones.visible = n > 0; } };
}
const HALF = PI / 2;
function bread() {
  const root = group(), size = (x) => { const k = Math.sqrt(Math.max(0.02, 1 - (x / 0.275) ** 4)); return [0.105 * k * (1 + 0.05 * Math.cos(x * 70)), 0.122 * k, 0.1]; };
  // scored across the top: the crust opens pale between golden ridges
  const tint = (a, x) => { const s = Math.sin(a), score = Math.sin((x + Math.cos(a) * 0.05) * 58); return s > 0.35 && score > 0.55 ? '#f3dcaa' : s > 0.35 && score > 0.2 ? '#d99a4e' : s > 0.1 ? '#b9712f' : s > -0.5 ? '#c98a45' : '#dcae6c'; }, e = [-0.27, -0.13, 0.01, 0.15, 0.27], crumb = '#f6e3bb';
  const cut = e.slice(1).map((x, i) => put(root, once(`b${i}`, () => loft(e[i], x, size, tint, { n: 7, m: 18, caps: [i ? crumb : null, i < 3 ? crumb : null], bump: (a, q) => (Math.sin(a) > 0.35 ? Math.sin((q + Math.cos(a) * 0.05) * 58) * -0.035 : 0) })), skin()));
  const bits = group(root); for (let i = 0; i < 7; i++) put(bits, geo.ball(0.014 + (i % 3) * 0.005, 0), i % 2 ? '#d99a4e' : crumb, [Math.cos(i * 2.4) * 0.13, 0.015, Math.sin(i * 2.4) * 0.09], [i, i, 0]);
  return { root, bite: (n) => { cut.forEach((c, i) => (c.visible = i < 4 - n)); bits.visible = n > 0; } };
}
const BITES = [[0.17, 0.09, 0.1], [0.08, 0.2, 0.1], [0.19, -0.06, 0.1], [-0.02, 0.09, 0.13], [0.06, -0.06, 0.13], [-0.13, 0.15, 0.1], [0.04, -0.2, 0.11]], EATEN = [0, 2, 4, 7];
/** Outline of a round biscuit with the first k bites gone, seen from its middle (which moves away from the bites). */
const outline = (k) => { const N = 52, o = k >= 7 ? [-0.11, -0.05] : k >= 4 ? [-0.1, -0.04] : k ? [-0.05, -0.04] : [0, 0]; return Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * PI, dx = Math.cos(a), dy = Math.sin(a), R = 0.2 * (1 + 0.018 * Math.sin(a * 7) + 0.012 * Math.sin(a * 11 + 1)), q = o[0] * dx + o[1] * dy; let r = -q + Math.sqrt(Math.max(0, q * q - (o[0] ** 2 + o[1] ** 2) + R * R)); for (const [x, y, s] of BITES.slice(0, k)) { const ex = x - o[0], ey = y - o[1], p = ex * dx + ey * dy, d = ex * ex + ey * ey - p * p; if (p > 0 && d < s * s) r = Math.min(r, Math.max(0.012, p - Math.sqrt(s * s - d))); } return [o[0] + dx * r, o[1] + dy * r]; }); };
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
function cookie() {
  const root = group(), c = group(root, 0, 0.19, 0); c.rotation.x = -0.42;
  const stage = EATEN.map((k) => { const g = group(c), P = outline(k), ok = (x, y) => inside(P, x * 1.12, y * 1.12) && inside(P, x, y); put(g, once(`c${k}`, () => geo.slab(P, 0.034, 0.013)), '#c98d4c'); put(g, once(`d${k}`, () => geo.slab(P.map(([x, y]) => [x * 0.93, y * 0.93]), 0.05, 0.012)), '#dba864', k ? [-0.006, -0.004, 0] : [0, 0, 0]);
    [[0.06, 0.1], [-0.1, 0.07], [0.12, -0.02], [-0.05, -0.12], [0.005, 0.005], [0.07, -0.11], [-0.145, -0.04], [-0.03, 0.15], [0.15, 0.07]].forEach(([x, y], i) => ok(x, y) && put(g, geo.ball(0.031, 1), i % 3 ? '#4a2a1c' : '#5f3822', [x, y, 0.035], [i, i * 2, 0], [1, 0.9, 0.62])); for (let i = 0; i < 11; i++) { const x = Math.cos(i * 2.1) * (0.07 + (i % 3) * 0.04), y = Math.sin(i * 2.1) * (0.07 + (i % 3) * 0.04); if (ok(x, y)) put(g, geo.box(0.032, 0.011, 0.011, 0.004), ['red', 'green', 'white', 'gold'][i % 4], [x + 0.02, y - 0.03, 0.041], [0, 0, i * 1.3]); } return g; });
  const bits = group(root); for (let i = 0; i < 8; i++) put(bits, geo.ball(0.012 + (i % 3) * 0.006, 0), i % 3 ? '#c98d4c' : '#4a2a1c', [Math.cos(i * 2.4) * 0.12, 0.014, 0.04 + Math.sin(i * 2.4) * 0.08], [i, i, 0]);
  return { root, bite: (n) => { stage.forEach((g, i) => (g.visible = i === n)); bits.visible = n > 0; } };
}
const MENU = { fish, bread, cookie };
export function serve(kind) { const f = MENU[kind](); f.bite(0); return f; }
/** A little enamel plate, so a meal looks like one. */
export const plate = () => { const g = group(); put(g, geo.lathe([[0, 0], [0.14, 0], [0.17, 0.012], [0.255, 0.034], [0.265, 0.042], [0.255, 0.046], [0.17, 0.026], [0, 0.02]], 26), 'white'); put(g, geo.lathe([[0.232, 0.042], [0.25, 0.049], [0.258, 0.05], [0.25, 0.043]], 26), 'red'); return g; };
