// The title scene: the cat, halfway out of a present nobody finished wrapping. It has its own small stage and lights and is drawn
// sharp in front of the working workshop, which is rendered small, blurred and dimmed behind it: soft background, half the cost.
import * as THREE from 'three';
import { geo, put, group, mat, canvasTexture, shadows, painted, halo } from './kit.js';
import { plankTexture } from './workshop.js';
import { makeModel } from './giftview.js';
import { hasModel } from './assets.js';
import { GIFTS } from '../config/gifts.js';
import { clamp, damp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), CREAM = '#cfae78', GREEN = '#1c5233', RIBBON = '#b3141d';
let seed = 5; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const RIM = 0.44, HX = 0.8, HZ = 0.53;

const starPaper = () => canvasTexture(512, 512, (x, w) => {
  x.fillStyle = GREEN; x.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { x.fillStyle = i % 2 ? '#fff' : '#000'; x.globalAlpha = 0.035; x.fillRect(rnd(0, w), rnd(0, w), rnd(2, 9), 1.5); } x.globalAlpha = 1;
  const star = (cx, cy, r, a) => { x.fillStyle = '#dcbd84'; x.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.43 : r, b = a + i * Math.PI / 5; x.lineTo(cx + Math.sin(b) * q, cy - Math.cos(b) * q); } x.fill(); };
  for (const [a, b, r, t] of [[130, 150, 88, 0.12], [385, 400, 92, -0.16], [392, 110, 46, 0.3], [120, 410, 50, -0.3]]) star(a, b, r, t);
}, { repeat: [1, 1] });

/** Unindexed grid so every facet stays flat, like creased card. */
function sheet(rows, uvs) {
  const p = [], u = []; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]; for (const [a, b] of q) { p.push(...rows[a][b]); u.push(...(uvs ? uvs[a][b] : [0, 0])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); return g;
}
/** Where the box wall runs: a rounded rectangle, by distance travelled. */
const ring = (t) => { const a = t * Math.PI * 2, c = Math.sin(a), s = Math.cos(a), k = 1 / Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, 0.2); return [c * k * HX, s * k * HZ]; };

class Ribbon {
  constructor(parent, n, width) { this.n = n; this.w = width; this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 18); this.g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.m = put(parent, this.g, new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.5, side: THREE.DoubleSide, flatShading: true, envMapIntensity: 0.9 })); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; }
  /** pts: [{ p, side }] control points; side is the direction the ribbon is wide in. */
  shape(pts) {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => q.p), false, 'centripetal'), N = this.n, L = [], R = [], k = pts.length - 1, q = V(0, 0, 0), s = V(0, 0, 0);
    for (let i = 0; i <= N; i++) { const t = i / N, f = Math.min(k - 1e-4, t * k), a = Math.floor(f), e = f - a, r = e * e * (3 - 2 * e); c.getPoint(t, q); s.copy(pts[a].side).lerp(pts[a + 1].side, r).normalize().multiplyScalar(this.w / 2); L.push([q.x - s.x, q.y - s.y, q.z - s.z]); R.push([q.x + s.x, q.y + s.y, q.z + s.z]); }
    let o = 0; for (let i = 0; i < N; i++) for (const v of [L[i], R[i], R[i + 1], L[i], R[i + 1], L[i + 1]]) { this.p[o++] = v[0]; this.p[o++] = v[1]; this.p[o++] = v[2]; } this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}

export class Hero {
  constructor(stage) {
    this.stage = stage; const s = this.scene = new THREE.Scene(); s.environment = stage.env; s.environmentIntensity = 0.2; this.k = 0; this.t = 0; this.n = 0; this.look = [0, 0]; this.act = null; this.wait = 2.5; this.cam = new THREE.PerspectiveCamera(26, 1, 0.3, 30);
    s.add(new THREE.HemisphereLight('#8fa6d6', '#5a2c14', 0.42));
    const key = new THREE.DirectionalLight('#ffcd96', 2.75); key.position.set(-1.5, 2.9, 2.7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.6, right: 2, top: 1.8, bottom: -1.4, near: 0.5, far: 8 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012; key.shadow.radius = 4; s.add(key, key.target);
    const rim = new THREE.DirectionalLight('#8db4ff', 1.15); rim.position.set(2.2, 1.8, -2.6); s.add(rim); const warm = new THREE.PointLight('#ff9c48', 1.5, 5, 1.6); warm.position.set(1.7, 1.3, 0.6); s.add(warm);
    this.table(); this.parcel(); this.props(); this.wall(); this.lights();
    // the pass that puts the workshop behind it all
    const RT = () => new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); this.a = RT(); this.b = RT(); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const quad = (fs, u, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fs, ...o }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q); return { sc, u }; };
    this.blur = quad('varying vec2 u; uniform sampler2D t; uniform vec2 d; void main() { vec4 c = texture2D(t, u) * 0.2; for (int i = 1; i < 5; i++) { float k = float(i), w = i == 1 ? 0.16 : i == 2 ? 0.12 : i == 3 ? 0.08 : 0.04; c += (min(texture2D(t, u + d * k), 6.0) + min(texture2D(t, u - d * k), 6.0)) * w; } gl_FragColor = c; }', { t: { value: null }, d: { value: new THREE.Vector2() } }, { toneMapped: false });
    this.back = quad('varying vec2 u; uniform sampler2D t; uniform float k; void main() { vec3 c = texture2D(t, u).rgb; float l = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(l), c, 1.12) * vec3(0.72, 0.58, 0.52); c *= mix(0.55, 1.12, smoothstep(0.1, 0.8, u.y)) * mix(0.8, 1.1, smoothstep(0.35, 0.9, u.x)); gl_FragColor = vec4(c, k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { t: { value: null }, k: { value: 1 } }, { transparent: true });
  }
  table() {
    const top = put(this.scene, geo.box(16, 0.14, 3.1, 0.02), new THREE.MeshStandardMaterial({ map: plankTexture('#875029', '#452411', 4, [0.42, 0.36]), roughness: 0.62 }), [0, -0.07, 0.5]), uv = top.geometry.attributes.uv, p = top.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.4, p.getZ(i) / 1.3); top.receiveShadow = true;
  }
  /** The present it has just come through. */
  parcel() {
    const g = this.box = group(this.scene), N = 92, H = 5, map = starPaper(), high = [], tip = [];
    for (let i = 0; i < N; i++) { const t = i / N, front = Math.max(0, Math.cos(t * Math.PI * 2)), side = Math.abs(Math.sin(t * Math.PI * 2)); const base = RIM + (1 - front) * 0.1 + side * 0.13 - Math.max(0, front - 0.8) * 0.2; high.push(base + rnd(-0.035, 0.035) + (i % 9 === 4 ? 0.07 : 0)); tip.push(rnd(0.012, 0.04) + (i % 5 === 2 ? 0.02 : 0)); }
    const at = (i, h, out) => { const [x, z] = ring((i % N) / N), k = 1 + out; return [x * k, h, z * k]; }, dent = Array.from({ length: H + 1 }, (_, r) => Array.from({ length: N }, (_, i) => (r === 0 ? 0.03 : Math.sin(i * 0.9 + r * 2.1) * 0.016 + (r === 2 ? 0.035 : 0) + (i % 7 === r ? -0.03 : 0))));
    let run = [0]; for (let i = 1; i <= N; i++) { const a = at(i, 0, 0), b = at(i - 1, 0, 0); run.push(run[i - 1] + Math.hypot(a[0] - b[0], a[2] - b[2])); }
    const rows = [], uvs = []; for (let r = 0; r <= H; r++) { rows.push([]); uvs.push([]); for (let i = 0; i <= N; i++) { const h = high[i % N] * (r / H); rows[r].push(at(i, h, dent[r][i % N])); uvs[r].push([run[i] / 0.74 + 0.33, h / 0.74 + 0.06]); } }
    const green = new THREE.MeshStandardMaterial({ map, roughness: 0.68, flatShading: true, side: THREE.DoubleSide }), inner = painted(new THREE.MeshStandardMaterial({ color: '#c39a61', roughness: 0.95, flatShading: true, side: THREE.DoubleSide })), torn = this.torn = painted(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }), 0.7);
    rows.forEach((q, j) => q.forEach((v) => { const k = 0.955 + 0.075 * (j / H); v[0] *= k; v[2] *= k; })); put(g, sheet(rows, uvs), green); put(g, sheet(rows.map((r) => r.map(([x, y, z]) => [x * 0.975, y, z * 0.975]))), inner);
    put(g, sheet([rows[H], rows[H].map(([x, y, z], i) => [x * 0.99, y + tip[i % N], z * 0.99])]), torn);                                     // the fluffy white line a tear leaves
    // tongues of paper bent outwards: from the front you see the plain inside of the sheet
    this.flaps = []; const flap = (t, w, len, fold, lean = 0) => {
      const i = Math.round(t * N) % N, [x, z] = ring(i / N), [x2, z2] = ring((i + 0.5) / N), f = group(g, x * 1.03, high[i] - 0.05, z * 1.03); f.rotation.order = 'YXZ'; f.rotation.y = Math.atan2(-(z2 - z), x2 - x); const S = 5, W = 8, R = [], G = [], edge = Array.from({ length: W + 1 }, () => rnd(-0.7, 0.7));
      for (let r = 0; r <= S; r++) { const q = r / S, a = fold * Math.min(1, q * 1.7), y = len * (q < 0.25 ? q : 0.25 + (q - 0.25) * Math.cos(a)), o = len * Math.max(0, q - 0.12) * Math.sin(a); R.push([]); G.push([]); for (let c = 0; c <= W; c++) { const u = c / W - 0.5, e = 1 - Math.abs(u * 2) ** 1.6 * 0.75 + edge[c] * 0.13, k = 1 - q * 0.3; R[r].push([u * w * k + lean * q * len, y * (r ? e : 1) + Math.sin(u * 7) * 0.008, o * e + 0.012 + Math.sin(u * 5 + 1) * 0.014 * q]); G[r].push([u * w / 0.74 + 0.4 + i * 0.13, y / 0.74]); } }
      put(f, sheet(R), torn); put(f, sheet(R.map((r) => r.map(([a1, b1, c1], c) => [a1 * 0.93, b1 * (b1 > 0 ? 0.92 : 1), c1 - 0.007])), G), green); this.flaps.push({ f, v: 0, a: 0 });
    };
    // t round the box (0 is the front), width, length, how far it folds over (past 1.57 it hangs), sideways lean
    for (const q of [[0.055, 0.34, 0.26, 2.35, 0.25], [0.935, 0.3, 0.25, 2.5, -0.3], [0.13, 0.38, 0.34, 1.9, 0.3], [0.865, 0.4, 0.33, 1.75, -0.2], [0.19, 0.36, 0.3, 0.7, 0.1], [0.81, 0.36, 0.3, 0.6, -0.1], [0.28, 0.42, 0.3, 0.55], [0.71, 0.42, 0.34, 0.45], [0.995, 0.2, 0.15, 2.6]]) flap(...q);
    shadows(g);
  }
  props() {
    const s = this.scene, P = this.scraps = []; const green = new THREE.MeshStandardMaterial({ map: starPaper(), roughness: 0.7, flatShading: true, side: THREE.DoubleSide });
    for (const [x, z, r, a, flip] of [[-1.05, 0.95, 0.19, 0.4, 0], [-0.32, 1.04, 0.24, 1.2, 1], [0.3, 0.86, 0.15, 2, 0], [1.02, 0.78, 0.12, 0.7, 1], [1.28, 0.2, 0.14, 2.6, 1], [0.06, 1.28, 0.2, 5.1, 0], [-1.55, 0.6, 0.12, 3.3, 1]]) {
      const n = 9, pts = Array.from({ length: n }, (_, i) => { const b = i / n * 6.283, q = r * rnd(0.55, 1.15); return [Math.cos(b) * q, Math.max(0.006, 0.02 + Math.abs(Math.cos(b * 1.0)) * r * rnd(0.1, 0.4)), Math.sin(b) * q * 0.62]; }), g = group(s, x, 0, z); g.rotation.y = a; const fan = (k, y) => { const p = [], u = []; pts.forEach((q, i) => { const w = pts[(i + 1) % n]; for (const v of [[0, 0.012, 0], w, q]) { p.push(v[0] * k, v[1] + y, v[2] * k); u.push(v[0] / 0.7 + 0.25, v[2] / 0.7 + 0.3); } }); const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); e.computeVertexNormals(); return e; };
      put(g, fan(1, 0), this.torn); put(g, fan(flip ? 0.5 : 0.84, 0.006), green); shadows(g); P.push({ g, x, z, vx: 0, vz: 0, r: 0 });
    }
    // tape dispenser: a faceted weight with the roll in its cradle and a toothed steel lip
    const d = group(s, -0.87, 0, 0.98); d.rotation.y = 0.34; put(d, geo.slab([[-0.3, 0], [0.3, 0], [0.33, 0.17], [0.27, 0.23], [0.16, 0.22], [0.1, 0.12], [-0.12, 0.12], [-0.19, 0.25], [-0.28, 0.24], [-0.33, 0.1]], 0.2, 0.022), mat('#a3161f'));
    const roll = put(d, new THREE.LatheGeometry([[0.085, -0.05], [0.17, -0.05], [0.17, 0.05], [0.085, 0.05], [0.085, -0.05]].map(([a, b]) => new THREE.Vector2(a, b)), 22), new THREE.MeshStandardMaterial({ color: '#e6cf9c', roughness: 0.35, flatShading: true, transparent: true, opacity: 0.93 }), [-0.02, 0.27, 0], [Math.PI / 2, 0, 0]); roll.renderOrder = 1; put(d, geo.cyl(0.082, 0.082, 0.13, 14), 'black', [-0.02, 0.27, 0], [Math.PI / 2, 0, 0]);
    put(d, geo.box(0.3, 0.006, 0.075, 0), mat('#ecd9ac'), [0.17, 0.262, 0], [0, 0, -0.17]); for (let i = 0; i < 9; i++) put(d, geo.cone(0.012, 0.03, 4), 'steel', [0.315, 0.228, -0.085 + i * 0.021], [0, 0, -1.2]); put(d, geo.box(0.05, 0.02, 0.2, 0.004), 'steel', [0.285, 0.232, 0]); shadows(d); d.scale.setScalar(0.62);
    // scissors, left open
    const c = this.scissors = group(s, 0.56, 0.03, 1.12); c.rotation.y = 0.2; for (const e of [-1, 1]) { const h = group(c, 0, e * 0.008, 0); h.rotation.y = e * 0.17; put(h, geo.slab([[0.03, -0.03], [-0.5, -0.004], [-0.51, 0.006], [0.03, 0.035]], 0.012, 0.004), 'steel', [0, 0, 0], [Math.PI / 2, 0, 0]); put(h, geo.slab([[0, -0.03], [0.17, -0.02 - e * 0.02], [0.17, 0.03 - e * 0.02], [0, 0.035]], 0.03, 0.008), mat('#9c141d'), [0, 0, 0], [Math.PI / 2, 0, 0]); put(h, geo.torus(0.092, 0.026, 6, 12), mat('#a8161f'), [0.24, 0, -e * 0.045], [Math.PI / 2, 0, 0], [1.25, 1, 1.1]); } put(c, geo.cyl(0.02, 0.02, 0.05, 8), 'brass'); shadows(c);
    // a roll of candy stripe at the near edge
    const roll2 = this.roll = group(s, -2.35, 0.13, 1.35), stripes = canvasTexture(256, 256, (x) => { x.fillStyle = '#ead6ab'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#ab1a22'; for (let k = -2; k < 4; k++) { x.beginPath(); x.moveTo(k * 128, 0); x.lineTo(k * 128 + 64, 0); x.lineTo(k * 128 + 192, 256); x.lineTo(k * 128 + 128, 256); x.fill(); } }, { repeat: [5, 1] });
    put(roll2, new THREE.CylinderGeometry(0.15, 0.15, 2.3, 18, 1, true), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6, side: THREE.DoubleSide }), [0, 0, 0], [0, 0, Math.PI / 2]); stripes.rotation = Math.PI / 2; stripes.repeat.set(1, 5); put(roll2, new THREE.CylinderGeometry(0.11, 0.11, 2.28, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#c9a56c', roughness: 0.95, side: THREE.DoubleSide }), [0, 0, 0], [0, 0, Math.PI / 2]); roll2.rotation.y = -0.2; shadows(roll2);
  }
  /** Dark boards for the title to hang on, ending in a post with a brace. */
  wall() {
    const w = this.panel = group(this.scene), tex = plankTexture('#4a2c1c', '#2a160c', 6, [1.1, 1.5]); tex.rotation = Math.PI / 2; const m = new THREE.MeshStandardMaterial({ map: tex, color: '#8d7468', roughness: 0.95 });
    put(w, new THREE.PlaneGeometry(9, 5), m, [-4.5, 1.6, 0]).receiveShadow = true; const post = mat('#3d2314'); put(w, geo.box(0.2, 5, 0.18, 0.02), post, [0, 1.6, 0.06]); put(w, geo.box(0.13, 1.5, 0.12, 0.015), post, [0.42, 1.62, 0.04], [0, 0, 0.74]); put(w, geo.box(9, 0.14, 0.12, 0.02), post, [-4.5, 0.04, 0.05]); shadows(w); w.position.z = -0.82;
  }
  lights() {
    const g = this.string = group(this.scene), n = 11, P = (u) => V(-0.25 + u * 4.3, 1.62 - 0.34 * Math.sin(u * Math.PI) + u * 0.12, -0.55), c = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => P(i / 8))); put(g, new THREE.TubeGeometry(c, 40, 0.009, 5), mat('#24140c')); this.bulbs = [];
    const M = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff8420', emissiveIntensity: 2.3 }); for (let i = 0; i < n; i++) { const p = P((i + 0.5) / n); put(g, geo.cyl(0.018, 0.022, 0.045, 7), 'brass', [p.x, p.y - 0.03, p.z]); const b = put(g, geo.ball(0.028, 1), M.clone(), [p.x, p.y - 0.078, p.z], [0, 0, 0], [1, 1.25, 1]); this.bulbs.push([b, halo(g, '#ff9a34', 0.6, [p.x, p.y - 0.08, p.z + 0.02], 0.6), rnd(0, 9)]); }
  }
  /** The real cat (or the stand-in, until its model has arrived). */
  cast() {
    this.cat?.root.removeFromParent(); const m = this.cat = makeModel(GIFTS.cat), r = this.body = group(this.scene, 0.19, -0.07, -0.15); r.add(m.root); shadows(m.root); this.cat.root.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; if (m.glb) { o.material = o.material.clone(); o.material.color.set('#fbe0b4'); } }); r.scale.set(1.62, 1.3, 1.36); this.head = null; if (this.tail) this.tail.m.visible = false; if (!m.glb || !m.rig?.bones?.head) return;
    m.rig.pose = (set) => this.pose(set); this.head = m.rig.bones.head.b; this.head.scale.set(1.3, 1.24, 1.22); for (let i = 0; i < 40; i++) m.rig.update(0.05, {}); this.scene.updateMatrixWorld(true); this.dress();
  }
  /** Ribbon laid over the head by feeling for the surface, then riding on the head bone. */
  dress() {
    let skin; this.cat.root.traverse((o) => { if (o.isSkinnedMesh) skin = o; }); skin.computeBoundingSphere(); const ray = new THREE.Raycaster(), c = this.head.getWorldPosition(V(0, 0, 0)).add(V(0, 0.1, 0.03)), inv = this.head.matrixWorld.clone().invert(), hits = [];
    // the band runs from behind its left ear, over the crown, across the brow and down past the outer corner of its right eye
    const N = 15; for (let i = 0; i <= N; i++) { const q = i / N, a = -0.75 + q * 2.75, f = q < 0.25 ? 0.1 : 0.1 + 0.62 * Math.sin(Math.min(1, (q - 0.25) / 0.6) * 1.9), dir = V(-Math.sin(a), Math.cos(a), f).normalize(); ray.set(c.clone().addScaledVector(dir, 0.95), dir.clone().negate()); const h = ray.intersectObject(skin, false)[0]; if (h) hits.push({ d: h.point.distanceTo(c), dir }); }
    if (hits.length < 6) return; const pos = hits.map((h, i) => c.clone().addScaledVector(h.dir, Math.max(h.d, ((hits[i - 1]?.d ?? h.d) + (hits[i + 1]?.d ?? h.d)) / 2) + 0.016)), pts = pos.map((p, i) => ({ p, side: (pos[i + 1] ?? p).clone().sub(pos[i - 1] ?? p).cross(hits[i].dir).normalize() }));
    this.on?.removeFromParent(); const on = this.on = group(this.head); on.matrixAutoUpdate = false; on.matrix.copy(inv); const band = new Ribbon(on, 44, 0.085); band.shape(pts);
    // two loops sprung loose on top
    const top = pts[4].p, L = (s, w) => { const b = new Ribbon(on, 30, 0.105), o = top.clone().add(V(0, 0.03, 0.01)); b.shape([[0, 0, 0.03, 0], [0.4, 0.09, 0.1, 0.1], [0.86, 0.15, 0.08, 0.3], [1, 0.13, -0.01, 0.35], [0.8, 0.08, -0.09, 0.2], [0.38, 0.03, -0.07, 0], [0, 0, -0.02, 0]].map(([x, y, z, k]) => ({ p: o.clone().add(V(x * s * w, y, z)), side: V(-k * s, 1, 0.42).normalize() }))); }; L(-1, 0.3); L(1, 0.33);
    { const b = new Ribbon(on, 26, 0.09), o = top.clone(); b.shape([[0, 0.03, 0.03], [0.14, 0.03, 0.1], [0.27, -0.03, 0.12], [0.36, 0.0, 0.1], [0.45, 0.06, 0.05]].map(([x, y, z], i) => ({ p: o.clone().add(V(x, y, z)), side: V(0.1 * i, 0.8, 0.75).normalize() }))); }
    const kn = put(on, geo.box(0.085, 0.1, 0.1, 0.022), new THREE.MeshStandardMaterial({ color: '#a3121b', roughness: 0.55, flatShading: true }), top.toArray()); kn.position.y += 0.035; kn.position.z += 0.02; shadows(on);
    this.end = pts[pts.length - 1].p.clone().applyMatrix4(inv); this.tail ??= new Ribbon(this.scene, 110, 0.095); this.tail.m.visible = true; this.drape(0);
  }
  /** From the cheek down over the torn rim, across the box and along the table. */
  drape(sway) {
    if (!this.end) return; const e = this.end.clone().applyMatrix4(this.on.matrix.clone().premultiply(this.head.matrixWorld)); /* its end in the world */ e.copy(this.end).applyMatrix4(this.head.matrixWorld); const x = V(1, 0, 0.1), t = this.t;
    this.tail.shape([{ p: e, side: V(0.75, 0, 0.6) }, { p: V(e.x - 0.1 + sway * 0.12, e.y - 0.1, e.z + 0.13), side: V(0.9, 0.1, 0.4) }, { p: V(-0.48 + sway * 0.06, 0.56, 0.5), side: x }, { p: V(-0.52, 0.47, 0.64), side: x }, { p: V(-0.49 + Math.sin(t * 1.1) * 0.006, 0.26, 0.655), side: V(1, 0.1, 0.1) }, { p: V(-0.42, 0.07, 0.69), side: V(0.9, 0.35, 0.1) }, { p: V(-0.25, 0.055, 0.8), side: V(0.4, 0.5, -0.8) }, { p: V(-0.02, 0.1, 0.77), side: V(0.1, 0.9, -0.5) }, { p: V(0.13, 0.05, 0.9), side: V(0.5, 0.5, 0.7) }, { p: V(0.36, 0.09, 0.96), side: V(-0.1, 0.9, 0.5) }, { p: V(0.46, 0.02, 1.1), side: V(0.4, 0.1, 0.9) }, { p: V(0.6, 0.02, 1.2), side: V(0.3, 0, 1) }]);
  }
  pose(set) {
    const t = this.t, m = this.calm ? 0.25 : 1, a = this.act, q = a ? Math.sin(Math.min(1, a.t / a.len) * Math.PI) : 0, is = (n) => (a?.name === n ? q : 0), [lx, ly] = this.look, S = Math.sin;
    const lift = is('shift'), scratch = is('scratch'), push = is('push'), up = is('ribbon'), shake = is('shake'), hiss = is('hiss');
    set('hips', 0.17 + S(t * 1.7) * 0.012 * m + lift * 0.05 + hiss * 0.08, lift * 0.07, S(t * 0.6) * 0.012 * m + lift * 0.07);
    set('neck2', 0.1 - up * 0.08 + hiss * 0.16, lx * 0.24, 0); set('head', -0.03 + ly * 0.16 - up * 0.13 + S(t * 1.7 - 0.5) * 0.014 * m, lx * 0.4 + S(t * 26) * 0.2 * shake, S(t * 0.53) * 0.03 * m + up * 0.2 + S(t * 26 + 1) * 0.12 * shake);
    // forearms out over the rim, paws hanging down in front
    const k = S(t * 15) * scratch; set('frontLegR_01', -1.13 - scratch * 0.16 + k * 0.1, -0.12, -0.1 - scratch * 0.08); set('clavicleR', -0.28 + k * 0.3); set('frontToeR', 1.75 + k * 0.25); set('clavicleL', -1.13 - push * 0.22, 0.12 + push * 0.5, 0.1 + push * 0.1); set('frontUprL', -0.28 + push * 0.16); set('frontToeL', 1.75 - push * 0.35);
    const lash = a?.name === 'tail' || a?.name === 'hiss' ? 7.5 : 1.7; set('tail3', 0.4); set('tail_03', 0, 0, 1.0); set('tail_06', 0, 0, 0.55 + S(t * lash) * 0.16 * m); set('tail_05', 0, 0, S(t * lash - 0.8) * 0.26 * m); set('tail_04', 0, 0, S(t * lash - 1.5) * 0.36 * m);
  }
  update(dt, mouse, on, calm) {
    this.k = on ? 1 : damp(this.k, 0, 9, dt); if (this.k < 0.01) { this.k = 0; return; } this.t += dt; this.calm = calm;
    if (!this.cat && !hasModel('cat') && !this.standIn) return; if (!this.cat || (!this.cat.glb && hasModel('cat'))) this.cast();      // nobody sits in the box until the real cat is here
    const r = calm ? 0 : 1; this.look[0] = damp(this.look[0], clamp((mouse.nx - 0.4) * 1.35, -1.15, 1) * r, 5, dt); this.look[1] = damp(this.look[1], clamp(-(mouse.ny - 0.05) * 1.2, -0.9, 1.1) * r, 5, dt);
    if (this.act) { const a = this.act; a.t += dt; if (a.name === 'push' && !a.hit && a.t > a.len * 0.45) { a.hit = 1; const s = this.scraps[a.i]; s.vx = 0.75; s.vz = 0.25; s.r = 2.4; } if (a.name === 'scratch') this.flaps[1].v += Math.sin(this.t * 15) * dt * 9, this.flaps[8].v += Math.cos(this.t * 15) * dt * 6; if (a.t > a.len) { this.act = a.name === 'ribbon' ? { name: 'shake', t: 0, len: 0.8 } : null; } }
    else if (!calm && (this.wait -= dt) < 0) { const n = ['scratch', 'ribbon', 'tail', 'shift', 'push', 'hiss'][(this.turn = ((this.turn ?? -1) + 1 + (Math.random() < 0.35 ? 1 : 0)) % 6)]; this.act = { name: n, t: 0, i: 2, len: { scratch: 1.5, ribbon: 1.7, tail: 2.4, shift: 1.6, push: 1.2, hiss: 1.3 }[n] }; this.wait = 2.2 + Math.random() * 3.2; }
    this.cat.rig?.update(dt, {});
    for (const f of this.flaps) { f.v += (-f.a * 90 - f.v * 7) * dt; f.a += f.v * dt; f.f.rotation.x = clamp(f.a, -0.3, 0.3); }
    for (const s of this.scraps) { const g = s.g; g.position.x += s.vx * dt; g.position.z += s.vz * dt; g.rotation.y += s.r * dt; const d = Math.exp(-3.4 * dt); s.vx *= d; s.vz *= d; s.r *= d; if (Math.abs(s.vx) < 0.01) { g.position.x = damp(g.position.x, s.x, 0.12, dt); g.position.z = damp(g.position.z, s.z, 0.12, dt); } }
    for (const [b, h, p] of this.bulbs) { const v = calm ? 1 : 0.86 + 0.14 * Math.sin(this.t * 1.3 + p) - (Math.sin(this.t * 0.7 + p * 3) > 0.985 ? 0.4 : 0); b.material.emissiveIntensity = 2.3 * v; h.material.opacity = 0.6 * v; }
    if (this.head) { this.scene.updateMatrixWorld(); const gust = calm ? 0 : Math.max(0, Math.sin(this.t * 0.42)) ** 8; this.drape(Math.sin(this.t * 0.9) * 0.12 * r + gust * Math.sin(this.t * 5) * 0.7 + (this.act?.name === 'shake' ? Math.sin(this.t * 22) * 0.5 : 0)); }
    this.frame(r);
  }
  /** The cat keeps its place in the picture at every window shape: right of centre, sitting on the lower third. */
  frame(r) {
    const c = this.cam, w = innerWidth, h = innerHeight, A = w / h, D = 5.2, wide = Math.max(3.42, 1.96 * A), tall = wide / A; c.aspect = A; c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / D)); c.position.set(Math.sin(this.t * 0.24) * 0.045 * r, 1.2 + Math.sin(this.t * 0.17 + 2) * 0.022 * r, D); c.lookAt(0, 0.36, 0); c.updateProjectionMatrix();
    const nx = Math.min(0.41, 0.16 + 1.0 / wide * 0.86), ny = -0.27 - Math.max(0, tall - 2.1) * 0.12; c.projectionMatrix.elements[8] = -nx; c.projectionMatrix.elements[9] = -ny; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.panel.position.x = -(nx + 0.13) * wide / 2 * 1.16; this.string.position.x = this.panel.position.x; this.string.position.y = (tall - 1.96) * 0.62; this.roll.position.x = -(1 + nx) * wide / 2 * 0.8 - 0.55;
    this.scene.position.y = -(1 - this.k) * 2.4;
  }
  render(R, scene, camera) {
    if (!this.cat) return; const w = innerWidth, h = innerHeight, q = this.stage.quality, W = Math.round(Math.min(q === 'low' ? 420 : 640, w / 2)), H = Math.round(W * h / w), a = this.a, b = this.b, now = performance.now(); if (a.width !== W || a.height !== H) { a.setSize(W, H); b.setSize(W, H); this.n = 0; }
    if (this.n++ % 2 === 0 || now - (this.last ?? 0) > 60) { this.last = now; const u = this.blur.u; R.setRenderTarget(a); R.render(scene, camera); for (const k of [0.8]) for (const [from, to, dx, dy] of [[a, b, k / W, 0], [b, a, 0, k / H]]) { u.t.value = from.texture; u.d.value.set(dx, dy); R.setRenderTarget(to); R.render(this.blur.sc, this.quadCam); } R.setRenderTarget(null); }
    const auto = R.autoClear; if (this.k < 0.999) R.render(scene, camera); R.autoClear = false; if (this.k >= 0.999) R.clear(); this.back.u.t.value = a.texture; this.back.u.k.value = this.k; R.render(this.back.sc, this.quadCam); R.clearDepth(); R.render(this.scene, this.cam); R.autoClear = auto;
  }
}
