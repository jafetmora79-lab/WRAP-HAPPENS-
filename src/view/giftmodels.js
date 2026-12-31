// Procedural presents. Each builder returns { root, size, anim(pose, t, dt, gift), attach } standing on y = 0, facing +z, longest side about 1.
// The eight non-animal gifts are final art; the seven animals here are cheap stand-ins for missing GLBs.
import * as THREE from 'three';
import { geo, put, group, mat, glow, eyes, shadows } from './kit.js';
import { lerp } from '../core/util.js';

const done = (root, size, anim, attach = {}) => { shadows(root); return { root, size: new THREE.Vector3(...size), anim, attach }; };

const PI = Math.PI, HALF = PI / 2;
/** A fat ribbed limb with a domed top, like a real cactus. */
const ribbed = (() => { const c = {}; return (r, h, ribs) => (c[`${r},${h},${ribs}`] ??= (() => {
  const n = ribs * 4, rows = [[0.86, 0], [0.97, 0.12], [1, 0.4], [1, 0.75], [0.97, 1]], pos = [], idx = []; for (let i = 1; i <= 5; i++) { const a = (i / 5) * HALF; rows.push([Math.cos(a) * 0.97, 1 + (Math.sin(a) * r) / h]); }
  rows.forEach(([q, y], j) => { for (let i = 0; i <= n; i++) { const a = (i / n) * PI * 2, k = r * q * (1 + 0.11 * Math.cos(a * ribs)); pos.push(Math.cos(a) * k, y * h, Math.sin(a) * k); if (j && i < n) { const p = (j - 1) * (n + 1) + i, o = p + n + 1; idx.push(p, o, p + 1, p + 1, o, o + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
})()); })();
const windKey = (par, m = 'brass') => { put(par, geo.cyl(0.026, 0.03, 0.15, 8), m, [0, 0, 0.03], [HALF, 0, 0]); put(par, geo.ball(0.042, 1), m, [0, 0, -0.06]); for (const s of [-1, 1]) put(par, geo.torus(0.062, 0.024, 6, 12), m, [s * 0.078, 0, -0.07], [0, 0, 0], [1, 0.85, 1]); };

const BUILD = {
  basketball() {
    const r = group(), b = group(r, 0, 0.5, 0), hide = '#d2682b';
    put(b, geo.ball(0.485, 4), hide); const seam = (q, z, rx, ry) => put(b, geo.torus(q, 0.013, 5, 40), 'black', [0, 0, 0], [rx, ry, 0]).translateZ(z);
    seam(0.483, 0, 0, HALF); seam(0.483, 0, HALF, 0); for (const s of [-1, 1]) seam(0.402, s * 0.268, 0, 0);
    const face = group(b, 0, 0.06, 0.4); eyes(face, 0.07, 0.03, 0.14, 0.1, 0.35, { lid: '#b3521f' });
    const grin = put(face, geo.slab([[-0.11, 0.02], [0, -0.05], [0.11, 0.02], [0.1, 0.05], [0, 0], [-0.1, 0.05]], 0.02, 0.008), 'black', [0, -0.13, 0.055]); grin.rotation.x = 0.25; for (const s of [-1, 1]) put(face, geo.box(0.035, 0.035, 0.02, 0.006), 'white', [s * 0.035, -0.115, 0.075], [0.2, 0, 0]);
    put(b, geo.cyl(0.02, 0.02, 0.02, 8), 'black', [0.16, 0.455, -0.08], [-0.2, 0, -0.35]);
    return { ...done(r, [1, 1, 1], () => {}), ball: b };
  },
  robot() {
    const r = group(), body = group(r, 0, 0.3, 0), teal = '#3f8783', teal2 = '#55a39c';
    put(body, geo.box(0.5, 0.4, 0.36, 0.07), teal, [0, 0.2, 0]); put(body, geo.box(0.52, 0.05, 0.38, 0.02), 'brass', [0, 0.05, 0]); put(body, geo.box(0.44, 0.05, 0.3, 0.02), 'iron', [0, 0.41, 0]);
    put(body, geo.box(0.36, 0.25, 0.03, 0.012), 'brass', [0, 0.23, 0.178]); put(body, geo.box(0.31, 0.2, 0.03, 0.012), 'cream', [0, 0.23, 0.187]);
    put(body, geo.cyl(0.058, 0.058, 0.02, 16), 'brass', [-0.085, 0.255, 0.205], [HALF, 0, 0]); put(body, geo.cyl(0.046, 0.046, 0.022, 16), 'white', [-0.085, 0.255, 0.207], [HALF, 0, 0]); put(body, geo.box(0.008, 0.045, 0.006, 0), 'red', [-0.075, 0.268, 0.22], [0, 0, -0.6]);
    for (let i = 0; i < 3; i++) { put(body, geo.cyl(0.024, 0.028, 0.025, 10), 'iron', [0.02 + i * 0.055, 0.28, 0.205], [HALF, 0, 0]); put(body, geo.ball(0.021, 1), ['red', 'gold', 'green'][i], [0.02 + i * 0.055, 0.28, 0.22]); } for (let i = 0; i < 3; i++) put(body, geo.box(0.14, 0.012, 0.01, 0), 'iron', [0.075, 0.215 - i * 0.024, 0.204]);
    for (const x of [-1, 1]) for (const y of [0.11, 0.35]) put(body, geo.ball(0.016, 1), 'gold', [x * 0.212, y, 0.176]);
    const head = group(body, 0, 0.45, 0); for (let i = 0; i < 3; i++) put(head, geo.torus(0.078, 0.018, 5, 12), 'iron', [0, -0.01 + i * 0.03, 0], [HALF, 0, 0]);
    put(head, geo.box(0.42, 0.27, 0.32, 0.075), teal2, [0, 0.19, 0]); put(head, geo.box(0.37, 0.12, 0.03, 0.025), 'iron', [0, 0.215, 0.152]);
    for (const s of [-1, 1]) {
      put(head, geo.torus(0.062, 0.017, 6, 16), 'brass', [s * 0.095, 0.22, 0.17]); put(head, geo.ball(0.054, 2), glow('#ffcf5e', 1.05), [s * 0.095, 0.22, 0.162], [0, 0, 0], [1, 1, 0.55]); put(head, geo.cyl(0.02, 0.02, 0.012, 10), 'black', [s * 0.087, 0.215, 0.193], [HALF, 0, 0]);
      put(head, geo.slab(s > 0 ? [[-0.075, -0.012], [0.07, 0.004], [0.07, 0.036], [-0.07, 0.03]] : [[-0.07, 0.004], [0.075, -0.012], [0.07, 0.03], [-0.07, 0.036]], 0.03, 0.006), 'black', [s * 0.095, 0.29, 0.178], [0, 0, -s * -0.32]);
      put(head, geo.cyl(0.062, 0.075, 0.05, 12), 'brass', [s * 0.225, 0.2, 0], [0, 0, -s * HALF]); put(head, geo.ball(0.036, 1), 'red', [s * 0.252, 0.2, 0]);
    }
    put(head, geo.box(0.22, 0.062, 0.03, 0.012), 'iron', [0, 0.103, 0.153]); for (let i = 0; i < 5; i++) put(head, geo.box(0.03, 0.036, 0.02, 0.005), 'cream', [-0.076 + i * 0.038, 0.103, 0.166]);
    put(head, geo.lathe([[0.06, 0], [0.045, 0.03], [0.014, 0.045], [0.011, 0.12], [0, 0.12]], 10), 'brass', [0, 0.315, 0]); put(head, geo.ball(0.04, 2), glow('#e2412f', 0.75), [0, 0.455, 0]);
    const legs = [-1, 1].map((s) => { const l = group(r, s * 0.13, 0.3, 0); for (let i = 0; i < 4; i++) put(l, geo.torus(0.042, 0.018, 5, 10), 'iron', [0, -0.03 - i * 0.045, 0], [HALF, 0, 0]); put(l, geo.box(0.17, 0.1, 0.27, 0.045), 'red', [0, -0.235, 0.035]); put(l, geo.box(0.185, 0.035, 0.29, 0.012), 'redDeep', [0, -0.283, 0.035]); put(l, geo.box(0.1, 0.03, 0.04, 0.01), 'brass', [0, -0.19, 0.135], [0.5, 0, 0]); return l; });
    const arms = [-1, 1].map((s) => { const a = group(body, s * 0.3, 0.34, 0); put(a, geo.ball(0.078, 2), 'brass'); for (let i = 0; i < 5; i++) put(a, geo.torus(0.037, 0.017, 5, 10), 'iron', [s * 0.03, -0.07 - i * 0.038, 0], [HALF, 0, 0]); put(a, geo.cyl(0.06, 0.05, 0.05, 10), 'brass', [s * 0.03, -0.26, 0]); for (const q of [-1, 1]) put(a, geo.slab(q > 0 ? [[0, 0], [0.05, -0.03], [0.055, -0.085], [0.02, -0.12], [0.025, -0.07], [0, -0.04]] : [[0, -0.04], [-0.025, -0.07], [-0.02, -0.12], [-0.055, -0.085], [-0.05, -0.03], [0, 0]], 0.045, 0.01), 'red', [s * 0.03, -0.275, 0]); return a; });
    // battery hatch on the back: the only soft spot it has
    const pack = group(body, 0, 0.2, -0.18); put(pack, geo.box(0.34, 0.27, 0.05, 0.02), 'iron', [0, 0, -0.012]); put(pack, geo.box(0.29, 0.22, 0.02, 0.008), 'black', [0, 0, -0.034]); for (const q of [-1, 1]) { put(pack, geo.box(0.34, 0.024, 0.06, 0.008), 'brass', [0, q * 0.125, -0.024]); put(pack, geo.cyl(0.03, 0.03, 0.012, 8), 'gold', [q * 0.07, -0.098, -0.04], [0, 0, 0]); }
    const cells = [-1, 1].map((q) => { const c = group(pack, q * 0.07, 0, -0.07); put(c, geo.lathe([[0, -0.095], [0.05, -0.095], [0.055, -0.088], [0.055, 0.09], [0.05, 0.097], [0, 0.097]], 16), q < 0 ? 'green' : 'red'); put(c, geo.lathe([[0.0565, 0.03], [0.0565, 0.092], [0.05, 0.099], [0, 0.099]], 16), 'gold'); put(c, geo.lathe([[0, 0], [0.02, 0], [0.02, 0.018], [0, 0.02]], 10), 'steel', [0, 0.097, 0]); put(c, geo.slab([[0.012, 0.045], [-0.022, -0.008], [-0.002, -0.008], [-0.012, -0.045], [0.022, 0.008], [0.002, 0.008]], 0.006, 0.002), 'cream', [0, -0.03, -0.055]); return c; }); let out = 0;
    let ph = 0;
    return done(r, [0.7, 1, 0.5], (p, t, dt, g) => { const lying = p.fall > 0.4, v = g.secured ? 0 : lying ? 1.25 : p.moving; ph += dt * (lying ? 17 : 9) * v * g.speed; out = g.secured ? Math.min(1, out + dt * 2.6) : 0; cells.forEach((c, i) => { const q = i ? 1 : -1; c.visible = out < 1; c.position.set(q * (0.07 + out * 0.5), out * 0.25, -0.07 - Math.sin(out * PI * 0.72) * 0.85); c.rotation.set(out * 9, 0, q * out * 5); }); legs.forEach((l, i) => (l.rotation.x = Math.sin(ph + i * PI) * 0.55 * Math.min(1, v * 2))); arms.forEach((l, i) => (l.rotation.x = -Math.sin(ph + i * PI) * 0.6)); body.rotation.z = Math.sin(ph) * 0.07; head.rotation.y = Math.sin(t * 1.3) * 0.12; head.rotation.x = g.secured ? 0.22 : 0; });
  },
  cactus() {
    const r = group(), g0 = group(r, 0, 0.3, 0), clay = '#b8623a', green = '#4f8a45';
    put(r, geo.lathe([[0, 0], [0.2, 0], [0.215, 0.02], [0.275, 0.25], [0.32, 0.255], [0.33, 0.275], [0.33, 0.335], [0.315, 0.35], [0.28, 0.35], [0.275, 0.31], [0, 0.31]], 16), clay); put(r, geo.lathe([[0.232, 0.08], [0.244, 0.082], [0.262, 0.17], [0.25, 0.172]], 16), 'cream');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; put(r, geo.box(0.045, 0.045, 0.012, 0.004), i % 2 ? 'red' : 'greenDeep', [Math.sin(a) * 0.253, 0.126, Math.cos(a) * 0.253], [0, a, PI / 4]); }
    put(r, geo.ball(0.265, 2), '#4a2f20', [0, 0.305, 0], [0, 0, 0], [1, 0.2, 1]); for (let i = 0; i < 9; i++) put(r, geo.ball(0.03 + (i % 3) * 0.008, 0), i % 2 ? '#8d7f72' : '#6b4a33', [Math.cos(i * 2.3) * 0.235, 0.335, Math.sin(i * 2.3) * 0.235], [i, i, 0]);
    put(g0, ribbed(0.2, 0.42, 9), green, [0, 0.02, 0]);
    for (const s of [-1, 1]) { const y = 0.2 + s * 0.05; put(g0, ribbed(0.082, 0.17, 6), green, [s * 0.15, y, 0], [0, 0, -s * HALF]); put(g0, geo.ball(0.095, 2), green, [s * 0.345, y, 0]); put(g0, ribbed(0.09, 0.17, 7), green, [s * 0.35, y, 0]); }
    const spike = geo.cone(0.011, 0.1, 5), list = [], up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const a = (i / 9) * PI * 2, y = 0.07 + j * 0.125 + (i % 2) * 0.05; if (Math.sin(a) > 0.55 && y > 0.18 && y < 0.5) continue; list.push([Math.cos(a) * 0.225, y, Math.sin(a) * 0.225, a, 0.15], [Math.cos(a) * 0.222, y - 0.012, Math.sin(a) * 0.222, a + 0.7, -0.2]); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const a = (i / 7) * PI * 2; list.push([s * 0.35 + Math.cos(a) * 0.102, 0.25 + s * 0.05 + j * 0.1, Math.sin(a) * 0.102, a, 0.3]); } for (let i = 0; i < 5; i++) list.push([Math.cos(i * 1.26 + 0.6) * 0.12, 0.6, Math.sin(i * 1.26 + 0.6) * 0.12, i * 1.26 + 0.6, 1.4]);
    const im = new THREE.InstancedMesh(spike, mat('cream'), list.length), m = new THREE.Object3D(); im.castShadow = true; list.forEach(([x, y, z, a, e], i) => { m.position.set(x, y, z); m.quaternion.setFromUnitVectors(up, new THREE.Vector3(Math.cos(a), e, Math.sin(a)).normalize()); m.updateMatrix(); im.setMatrixAt(i, m.matrix); }); g0.add(im);
    eyes(g0, 0.37, 0.185, 0.085, 0.062, 0.2, { lid: '#3d7038' }); put(g0, geo.slab([[-0.06, -0.012], [0, 0.02], [0.06, -0.012], [0.062, 0.006], [0, 0.044], [-0.062, 0.006]], 0.02, 0.006), 'black', [0, 0.235, 0.21]);
    const fl = group(g0, 0.05, 0.645, 0.03); fl.rotation.z = -0.25; for (let i = 0; i < 7; i++) put(fl, geo.ball(0.05, 1), i % 2 ? '#d9577a' : '#e57f97', [Math.cos(i * 0.9) * 0.055, 0.02, Math.sin(i * 0.9) * 0.055], [Math.sin(i * 0.9) * 0.6, 0, -Math.cos(i * 0.9) * 0.6], [1, 0.45, 1]); put(fl, geo.ball(0.034, 1), 'gold', [0, 0.045, 0]);
    return done(r, [0.88, 1, 0.64], (p, t, dt, g) => { g0.rotation.z = Math.sin(t * 2.1) * (g.secured ? 0.02 : 0.07); g0.scale.y = 1 + Math.sin(t * 4.2) * 0.012; }, { pads: [[0, 0.98, 0], [-0.4, 0.66, 0.05], [0.4, 0.76, 0.05]], padSize: 0.25 });
  },
  jack() {
    const r = group(), S = 0.62, H = S * 0.92, blue = '#2f5590'; put(r, geo.box(S - 0.05, H - 0.04, S - 0.05, 0.01), blue, [0, H / 2, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { put(r, geo.box(0.075, H, 0.075, 0.022), 'gold', [x * (S / 2 - 0.035), H / 2, z * (S / 2 - 0.035)]); put(r, geo.ball(0.05, 1), 'brass', [x * (S / 2 - 0.035), 0.03, z * (S / 2 - 0.035)]); }
    for (const y of [0.05, H - 0.04]) { for (const z of [-1, 1]) put(r, geo.box(S - 0.1, 0.07, 0.05, 0.015), 'red', [0, y, z * (S / 2 - 0.028)]); for (const x of [-1, 1]) put(r, geo.box(0.05, 0.07, S - 0.1, 0.015), 'red', [x * (S / 2 - 0.028), y, 0]); }
    for (let i = 0; i < 4; i++) { const f = group(r, 0, H / 2, 0); f.rotation.y = i * HALF; put(f, geo.box(0.25, 0.25, 0.02, 0.008), 'gold', [0, 0, S / 2 - 0.018], [0, 0, PI / 4]); put(f, geo.box(0.205, 0.205, 0.02, 0.008), i % 2 ? 'green' : 'red', [0, 0, S / 2 - 0.01], [0, 0, PI / 4]); put(f, geo.slab(Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * PI * 2 + HALF, q = k % 2 ? 0.035 : 0.082; return [+(Math.cos(a) * q).toFixed(3), +(Math.sin(a) * q).toFixed(3)]; }), 0.012, 0.005), 'cream', [0, 0, S / 2 + 0.004]); for (const x of [-1, 1]) for (const y of [-1, 1]) put(f, geo.ball(0.02, 1), 'gold', [x * 0.17, y * 0.14, S / 2 - 0.022]); }
    const lid = group(r, 0, S * 0.93, -S / 2); put(lid, geo.box(S + 0.05, 0.07, S + 0.05, 0.025), 'red', [0, 0.02, S / 2]); put(lid, geo.box(S - 0.06, 0.03, S - 0.06, 0.012), 'gold', [0, 0.056, S / 2]); put(lid, geo.box(S - 0.11, 0.03, S - 0.11, 0.012), blue, [0, 0.063, S / 2]); const latch = put(lid, geo.box(0.12, 0.13, 0.05, 0.018), 'brass', [0, -0.02, S + 0.02]); put(lid, geo.ball(0.018, 1), 'iron', [0, -0.03, S + 0.048]);
    const crank = group(r, S / 2, S * 0.45, 0); put(crank, geo.cyl(0.055, 0.065, 0.03, 12), 'brass', [0.01, 0, 0], [0, 0, -HALF]); put(crank, geo.cyl(0.026, 0.026, 0.12, 8), 'brass', [0.06, 0, 0], [0, 0, HALF]); put(crank, geo.box(0.03, 0.18, 0.045, 0.012), 'brass', [0.11, 0.07, 0]); put(crank, geo.lathe([[0, 0], [0.025, 0.005], [0.034, 0.04], [0.025, 0.075], [0, 0.08]], 10), 'red', [0.11, 0.15, 0], [0, 0, -HALF]);
    const pop = group(r, 0, S * 0.9, 0), coil = []; pop.visible = false; for (let i = 0; i < 9; i++) coil.push(put(pop, geo.torus(0.12, 0.018, 5, 16), 'steel', [0, 0, 0], [HALF + 0.12, 0, 0]));
    const head = group(pop); put(head, geo.ball(0.17, 3), '#f0cda6', [0, 0.14, 0]); eyes(head, 0.18, 0.13, 0.065, 0.05, -0.25, { lid: '#e3b78c', iris: '#4b86b4' }); put(head, geo.ball(0.045, 2), 'red', [0, 0.12, 0.18]); for (const s of [-1, 1]) put(head, geo.ball(0.035, 1), '#e58f80', [s * 0.105, 0.095, 0.115], [0, 0, 0], [1, 0.8, 0.5]); put(head, geo.slab([[-0.075, 0.02], [0, -0.03], [0.075, 0.02], [0.07, 0.035], [0, 0.005], [-0.07, 0.035]], 0.02, 0.006), 'redDeep', [0, 0.05, 0.145], [0.3, 0, 0]);
    put(head, geo.torus(0.158, 0.026, 6, 16), 'gold', [0, 0.215, -0.01], [HALF - 0.12, 0, 0]); for (const s of [-1, 1]) { const c = s < 0 ? 'green' : 'red'; put(head, geo.ball(0.12, 2), c, [s * 0.06, 0.25, 0], [0, 0, -s * 0.5], [1, 0.9, 1]); put(head, geo.cone(0.085, 0.24, 9), c, [s * 0.16, 0.32, 0], [0, 0, -s * 0.95]); put(head, geo.cone(0.045, 0.14, 8), c, [s * 0.262, 0.31, 0], [0, 0, -s * 2.3]); put(head, geo.ball(0.036, 2), 'gold', [s * 0.3, 0.245, 0]); }
    for (let i = 0; i < 10; i++) { const a = i * 0.628; put(head, geo.cone(0.05, 0.13, 5), i % 2 ? 'cream' : 'gold', [Math.cos(a) * 0.115, -0.02, Math.sin(a) * 0.115], [Math.sin(a) * 1.35, 0, -Math.cos(a) * 1.35]); }
    let wob = 0;
    return done(r, [0.8, 0.68, 0.66], (p, t, dt) => { const o = p.open, h = o * 0.62; wob += dt; pop.visible = o > 0.05; coil.forEach((c, i) => (c.position.y = (i / 9) * h)); head.position.y = h; head.position.x = Math.sin(t * 9) * 0.06 * o; head.rotation.z = -Math.sin(t * 9) * 0.25 * o; head.rotation.y = Math.sin(t * 3.4) * 0.5 * o; head.scale.setScalar(0.4 + 0.6 * Math.min(1, o * 1.4)); lid.rotation.x = -o * 1.9 - (p.alert ? Math.abs(Math.sin(t * 34)) * 0.2 : 0); latch.position.z = S + 0.02; crank.rotation.x += dt * (p.alert ? 14 : 1.2); }, { bands: false });
  },
  umbrella() {
    const r = group(), tilt = group(r, 0, 0.06, 0), panels = [], colors = ['red', 'cream'];
    put(tilt, geo.cyl(0.02, 0.02, 0.92, 8), 'woodDark', [0, 0.48, 0]); put(tilt, geo.torus(0.085, 0.03, 7, 14, 3.4), 'wood', [0.085, 0.03, 0], [0, 0, PI]); put(tilt, geo.cyl(0.034, 0.034, 0.05, 10), 'brass', [0, 0.06, 0]); put(tilt, geo.ball(0.034, 1), 'brass', [0.17, 0.045, 0]); put(tilt, geo.lathe([[0.055, 0], [0.05, 0.02], [0.02, 0.035], [0.014, 0.11], [0, 0.13]], 10), 'brass', [0, 0.915, 0]);
    // one gore, hinged at the tip: it bellies out between the ribs and ends in a scallop with a gold hem
    const gore = (u0, u1, lift) => { const N = 6, M = 6, pos = [], idx = []; for (let i = 0; i <= N; i++) { const u = lerp(u0, u1, i / N); for (let j = 0; j <= M; j++) { const q = (j / M) * 2 - 1, sag = 1 - q * q; pos.push(q * 0.215 * Math.sin(u * 1.45) * 1.01, -0.52 * u + sag * 0.035 * u * u, 0.03 * u + sag * 0.06 * Math.sin(u * PI * 0.62) + lift); if (i < N && j < M) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const cloth = gore(0, 1, 0), hem = gore(0.93, 1.015, 0.004);
    for (let i = 0; i < 8; i++) { const y = group(tilt, 0, 0.93, 0); y.rotation.y = (i * PI) / 4; const h = group(y); put(h, cloth, mat(colors[i % 2], { side: THREE.DoubleSide })); put(h, hem, mat('gold', { side: THREE.DoubleSide })); put(h, geo.cyl(0.007, 0.007, 0.5, 5), 'iron', [0.2 * 0.5, -0.27, 0.008], [-0.03, 0, 0.36]); put(h, geo.ball(0.016, 1), 'brass', [0.212, -0.525, 0.03]); panels.push(h); }
    const f = group(tilt, 0, 0.42, 0.13); eyes(f, 0.04, 0, 0.06, 0.055, 0.4, { lid: 'redDeep' });
    return done(r, [0.62, 1.05, 0.5], (p, t, dt, g) => { panels.forEach((h) => { h.rotation.x = -(0.04 + p.open * 1.02) ; h.scale.x = 0.42 + p.open * 0.6; }); tilt.rotation.z = 0.12 * Math.sin(t * 2) * (g.secured ? 0.1 : 1) + (p.alert ? Math.sin(t * 40) * 0.07 : 0); tilt.position.y = 0.06 + p.open * 0.05; f.position.z = 0.13 + p.open * 0.02; }, { hold: tilt });
  },
  fan() {
    const r = group(), teal = '#3f7480'; put(r, geo.lathe([[0, 0], [0.3, 0], [0.31, 0.02], [0.3, 0.055], [0.22, 0.09], [0.1, 0.115], [0.075, 0.14], [0, 0.14]], 18), teal); put(r, geo.torus(0.3, 0.014, 5, 24), 'brass', [0, 0.03, 0], [HALF, 0, 0]);
    put(r, geo.cyl(0.05, 0.055, 0.02, 12), 'brass', [0, 0.095, 0.205], [0.35, 0, 0]); const sw = put(r, geo.ball(0.042, 2), glow('#ff3b2a', 1.3), [0, 0.112, 0.21], [0, 0, 0], [1, 0.7, 1]); for (const s of [-1, 1]) put(r, geo.cyl(0.022, 0.026, 0.03, 8), 'cream', [s * 0.09, 0.1, 0.185], [0.35, 0, 0]); put(r, geo.lathe([[0.055, 0], [0.034, 0.03], [0.03, 0.14], [0.045, 0.17], [0.045, 0.2], [0, 0.2]], 12), 'steel', [0, 0.12, 0]);
    const head = group(r, 0, 0.62, 0); put(head, geo.lathe([[0, 0], [0.07, 0.01], [0.105, 0.05], [0.13, 0.13], [0.13, 0.22], [0.1, 0.25], [0, 0.25]], 14), teal, [0, 0, -0.28], [HALF, 0, 0]); put(head, geo.torus(0.131, 0.013, 5, 18), 'brass', [0, 0, -0.1]); for (let i = 0; i < 6; i++) put(head, geo.box(0.014, 0.05, 0.05, 0), 'iron', [Math.cos(i * 1.047) * 0.122, Math.sin(i * 1.047) * 0.122, -0.18], [0, 0, i * 1.047]);
    put(head, geo.torus(0.405, 0.022, 6, 32), 'brass', [0, 0, 0.05]); for (const [q, z] of [[0.36, 0.125], [0.27, 0.155], [0.18, 0.168], [0.36, -0.03], [0.2, -0.06]]) put(head, geo.torus(q, 0.0085, 5, 28), 'brass', [0, 0, z]);
    for (let i = 0; i < 16; i++) { const w = group(head); w.rotation.z = (i * PI) / 8; put(w, geo.cyl(0.0075, 0.0075, 0.2, 5), 'brass', [0.185, 0, 0.165], [0, 0.12, HALF]); put(w, geo.cyl(0.0075, 0.0075, 0.14, 5), 'brass', [0.345, 0, 0.11], [0, 0.75, HALF]); if (i % 2) put(w, geo.cyl(0.0075, 0.0075, 0.32, 5), 'brass', [0.25, 0, -0.01], [0, -0.3, HALF]); }
    const blades = group(head, 0, 0, 0.04); put(blades, geo.cyl(0.07, 0.07, 0.07, 12), 'iron', [0, 0, 0], [HALF, 0, 0]); for (let i = 0; i < 4; i++) { const b = group(blades); b.rotation.z = (i * PI) / 2; put(b, geo.slab([[-0.035, 0.05], [0.035, 0.05], [0.11, 0.2], [0.115, 0.3], [0.05, 0.345], [-0.05, 0.33], [-0.075, 0.2]], 0.01, 0.006), 'cream', [0, 0, 0], [0, 0.45, 0]); put(b, geo.box(0.05, 0.07, 0.02, 0.005), 'red', [0, 0.09, 0], [0, 0.45, 0]); }
    put(head, geo.lathe([[0, 0], [0.095, 0], [0.1, 0.02], [0.07, 0.045], [0, 0.055]], 16), 'red', [0, 0, 0.155], [HALF, 0, 0]); const f = group(head, 0, 0.03, 0.2); eyes(f, 0.01, 0, 0.06, 0.055, 0.5, { lid: teal });
    let spin = 20; return done(r, [0.84, 1.03, 0.62], (p, t, dt, g) => { spin += ((p.on ? 26 + p.alert * 14 : 0) - spin) * Math.min(1, dt * 2.4); blades.rotation.z += spin * dt; head.rotation.y = p.on ? Math.sin(t * 1.6) * 0.22 : 0; head.rotation.x = p.on ? 0 : 0.35; sw.material = p.on ? glow('#ff3b2a', 1.3) : mat('#5a2420'); r.position.x = p.on ? Math.sin(t * 60) * 0.004 : 0; });
  },
  magnet() {
    const r = group(), m = group(r, 0, 0.52, 0), arc = (R, n, back) => Array.from({ length: n + 1 }, (_, i) => { const a = ((back ? n - i : i) / n) * PI; return [+(Math.cos(a) * R).toFixed(3), +(Math.sin(a) * R).toFixed(3)]; });
    const horse = (a, b, low, d, bev) => geo.slab([...arc(a, 14), [-a, low], [-b, low], ...arc(b, 10, true), [b, low], [a, low]], d, bev);
    put(m, horse(0.385, 0.2, -0.24, 0.2, 0.024), 'red'); put(m, horse(0.33, 0.255, -0.2, 0.25, 0.006), 'redDeep'); put(m, horse(0.315, 0.27, -0.2, 0.258, 0.004), 'red');
    for (const s of [-1, 1]) { put(m, geo.box(0.225, 0.2, 0.245, 0.028), 'steel', [s * 0.2925, -0.345, 0]); put(m, geo.box(0.238, 0.035, 0.258, 0.01), 'brass', [s * 0.2925, -0.245, 0]); for (const x of [-1, 1]) put(m, geo.cyl(0.018, 0.018, 0.012, 6), 'iron', [s * 0.2925 + x * 0.07, -0.3, 0.124], [HALF, 0, 0]); }
    for (const x of [-0.24, 0.24]) put(m, geo.ball(0.022, 1), 'brass', [x, 0.17, 0.128]);
    eyes(m, 0.3, 0.115, 0.09, 0.07, 0.45, { lid: 'redDeep', iris: '#4f9fc4' }); put(m, geo.slab([[-0.06, -0.012], [0, 0.014], [0.06, -0.012], [0.062, 0.006], [0, 0.034], [-0.062, 0.006]], 0.02, 0.006), 'black', [0, 0.205, 0.125]);
    const rings = [0, 1, 2].map(() => { const q = new THREE.Mesh(geo.torus(0.42, 0.012, 4, 20), new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, depthWrite: false })); q.rotation.x = HALF; r.add(q); return q; });
    return done(r, [0.82, 0.98, 0.3], (p, t, dt, g) => { m.position.y = 0.52 + (g.secured ? 0 : Math.sin(t * 5) * 0.03); m.rotation.z = p.alert * Math.sin(t * 18) * 0.05; rings.forEach((q, i) => { const k = (t * 0.7 + i / 3) % 1; q.visible = !g.secured && p.alert > 0.05; q.scale.setScalar(2.6 - k * 2.2); q.position.y = 0.1 + k * 0.2; q.material.opacity = Math.sin(k * PI) * 0.7 * p.alert; }); }, { shield: true });
  },
  teeth() {
    const r = group(), gum = '#c8485f', deep = '#8e2b40', U = (o, i) => { const pts = []; for (let k = 0; k <= 12; k++) { const a = PI + (k / 12) * PI; pts.push([Math.cos(a) * o[0], Math.sin(a) * o[1]]); } pts.push([o[0], 0.24], [i[0], 0.24]); for (let k = 12; k >= 0; k--) { const a = PI + (k / 12) * PI; pts.push([Math.cos(a) * i[0], Math.sin(a) * i[1]]); } pts.push([-i[0], 0.24], [-o[0], 0.24]); return pts.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]); };
    const jaw = (par, dir) => {
      const h = put(par, geo.slab(U([0.36, 0.25], [0.2, 0.1]), 0.1, 0.03), gum, [0, dir * 0.13, 0], [-HALF, 0, 0]); h.scale.z = 1; put(par, geo.slab([[-0.3, 0.22], ...Array.from({ length: 11 }, (_, k) => { const a = PI + (k / 10) * PI; return [+(Math.cos(a) * 0.32).toFixed(3), +(Math.sin(a) * 0.21).toFixed(3)]; }), [0.3, 0.22]], 0.05, 0.02), dir > 0 ? gum : deep, [0, dir * 0.16, 0], [-HALF, 0, 0]);
      const N = 12; for (let k = 0; k < N; k++) { const u = (k / (N - 1)) * 2 - 1, side = Math.abs(u) > 0.72, a = HALF - (u / 0.72) * 1.35, x = side ? Math.sign(u) * 0.29 : Math.cos(a) * 0.285, z = side ? 0.06 - (Math.abs(u) - 0.72) * 0.75 : Math.sin(a) * 0.18, big = Math.abs(u) < 0.2 ? 1.18 : k === 3 || k === 8 ? 1.25 : 1; put(par, geo.box(0.088, 0.13, 0.075, 0.028), k % 5 === 2 ? '#efe4c6' : 'white', [x, dir * (0.045 - (big - 1) * 0.05), z], [0, side ? HALF : HALF - a, 0], [1, big, 1]); }
      for (let k = 0; k < 5; k++) { const a = HALF + (k - 2) * 0.5; put(par, geo.ball(0.05, 2), gum, [Math.cos(a) * 0.325, dir * 0.105, Math.sin(a) * 0.222], [0, 0, 0], [1, 0.8, 0.8]); }
    };
    const low = group(r, 0, 0.26, 0), top = group(r, 0, 0.36, -0.2), t2 = group(top, 0, 0, 0.2); jaw(low, -1); jaw(t2, 1); put(low, geo.ball(0.13, 2), '#e07a8a', [0, -0.07, 0.03], [0.12, 0, 0], [1, 0.35, 1.25]); eyes(t2, 0.28, 0.1, 0.13, 0.1, 0.3, { lid: '#a8384e', iris: '#5b9a4c' });
    for (const s of [-1, 1]) put(r, geo.cyl(0.045, 0.045, 0.05, 10), 'brass', [s * 0.35, 0.31, -0.2], [0, 0, HALF]);
    const feet = [-1, 1].map((s) => { const f = group(r, s * 0.18, 0.045, 0.08); put(f, geo.box(0.19, 0.085, 0.33, 0.04), 'gold'); put(f, geo.box(0.2, 0.028, 0.345, 0.01), 'red', [0, -0.032, 0]); for (const q of [-1, 0, 1]) put(f, geo.box(0.012, 0.012, 0.09, 0), 'brass', [q * 0.05, 0.03, 0.115], [0.5, 0, 0]); return f; }); const key = group(r, 0.44, 0.22, -0.05), kk = group(key); kk.rotation.y = -HALF; kk.scale.setScalar(0.85); windKey(kk);
    return done(r, [0.95, 0.8, 0.58], (p, t, dt, g) => { const o = g.secured ? 0 : p.alert ? 0.75 : Math.abs(Math.sin(t * 13)) * 0.32; top.rotation.x += (-o - top.rotation.x) * Math.min(1, dt * 30); key.rotation.x += g.secured ? 0 : dt * 5; feet.forEach((f, i) => (f.position.y = 0.045 + (g.secured ? 0 : Math.max(0, Math.sin(t * 13 + i * PI)) * 0.05))); }, { bands: false, rubber: true });
  },
};
const blobAnimal = (color, belly, extras, size = [0.9, 1, 0.8]) => () => {
  const r = group(); put(r, geo.ball(0.4, 1), color, [0, 0.38, 0], [0, 0, 0], [1, 0.92, 0.95]); put(r, geo.ball(0.28, 1), belly, [0, 0.32, 0.17], [0, 0, 0], [0.9, 0.95, 0.8]); extras(r, color); return done(r, size, () => {});
};
const ears = (r, c) => { for (const s of [-1, 1]) put(r, geo.cone(0.1, 0.2, 4), c, [s * 0.2, 0.98, 0]); };
const head = (r, c, z = 0.16) => { put(r, geo.ball(0.27, 1), c, [0, 0.76, z]); eyes(r, 0.82, z + 0.2, 0.11, 0.06, 0.5); };
const STAND_IN = {
  cat: blobAnimal('#d9772e', 'cream', (r, c) => { head(r, c); ears(r, c); }), raccoon: blobAnimal('#77787c', 'cream', (r, c) => { head(r, c); ears(r, c); }),
  goose: blobAnimal('white', 'white', (r, c) => { put(r, geo.cyl(0.08, 0.11, 0.5, 7), c, [0, 0.8, 0.2]); put(r, geo.ball(0.14, 1), c, [0, 1.1, 0.22]); put(r, geo.cone(0.07, 0.2, 5), 'gold', [0, 1.08, 0.42], [1.57, 0, 0]); eyes(r, 1.14, 0.3, 0.07, 0.03, 0.5); }),
  frog: blobAnimal('#6da83c', '#cfe08e', (r) => eyes(r, 0.72, 0.18, 0.18, 0.11)), pufferfish: blobAnimal('#eab038', 'cream', (r) => eyes(r, 0.48, 0.32, 0.16, 0.09)),
  crab: blobAnimal('#cf4632', 'cream', (r, c) => { eyes(r, 0.76, 0.14, 0.12, 0.07, 0.4); for (const s of [-1, 1]) put(r, geo.ball(0.17, 1), c, [s * 0.45, 0.66, 0.1]); }),
  hedgehog: blobAnimal('#6e3f2a', 'cream', (r) => { eyes(r, 0.42, 0.34, 0.12, 0.05, 0.4); for (let i = 0; i < 14; i++) put(r, geo.cone(0.06, 0.24, 4), '#4a2a1e', [Math.cos(i) * 0.3, 0.66 + (i % 3) * 0.08, -0.05 - (i % 4) * 0.08], [-0.6, 0, -Math.cos(i) * 0.7]); }),
};
export const buildGift = (id) => { const m = (BUILD[id] || STAND_IN[id] || BUILD.basketball)(); m.reach = reach(m.root); return m; };
/** Everything that sticks out, eyebrows and all, measured from the middle: the paper has to close over this. */
export function reach(root) {
  root.updateMatrixWorld(true); const b = new THREE.Box3(), q = new THREE.Box3(); let far = 0;
  root.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || m.material.transparent) return; for (let o = m; o; o = o.parent) if (!o.visible) return; m.geometry.computeBoundingBox(); const p = m.geometry.attributes.position, v = new THREE.Vector3(); q.makeEmpty(); for (let i = 0; i < p.count; i++) { q.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); far = Math.max(far, Math.hypot(v.x, v.y - 0.5, v.z)); } b.union(q); });
  return Object.assign(new THREE.Vector3(2 * Math.max(b.max.x, -b.min.x), b.max.y, 2 * Math.max(b.max.z, -b.min.z)), { ball: far * 2 });
}
