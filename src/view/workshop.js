// The room: everything that is scenery. Imported kit pieces arrive asynchronously and slot in when they are ready.
import * as THREE from 'three';
import { PALETTE as P, LIGHT, PAPERS } from '../config/palette.js';
import { BENCH, BELT, CHUTE, LEVER, SLIDE } from '../config/layout.js';
import { geo, put, group, mat, glow, bake, canvasTexture, halo, paperMat, ribbonMat, shadows, blob } from './kit.js';
import { logWall } from './logwall.js';
import { loadEnv, kitMesh, loadTexture } from './assets.js';
import { Scenery, DECK, DOOR, COUNTER, FLOOR, BACK } from './scenery.js';
import { Crew } from './crew.js';

const HALF = Math.PI / 2, LEFT = -8.6, RIGHT = 9.8, TOP = 4.9, FRONT = 6.5;
const rnd = (() => { let s = 7; return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * (s / 2147483647); }; })();

/** Hand-painted plank texture for the bench and anything else that needs a flat wooden face. */
export const plankTexture = (base, dark, rows, repeat) => canvasTexture(1024, 512, (x, w, h) => {
  const ph = h / rows;
  for (let r = 0; r < rows; r++) {
    const c = new THREE.Color(base).lerp(new THREE.Color(dark), rnd(0, 0.34));
    x.fillStyle = `#${c.getHexString()}`; x.fillRect(0, r * ph, w, ph);
    for (let i = 0; i < 26; i++) { x.strokeStyle = rnd() > 0.45 ? dark : '#e2b27c'; x.globalAlpha = rnd(0.05, 0.2); x.lineWidth = rnd(1, 5); const y = r * ph + rnd(4, ph - 4), a = rnd(2, 9); x.beginPath(); x.moveTo(-10, y); for (let q = 0; q <= w; q += 64) x.lineTo(q, y + Math.sin(q / rnd(90, 200) + i) * a * 0.4); x.stroke(); }
    x.globalAlpha = 0.35; if (rnd() > 0.35) { const kx = rnd(60, w - 60), ky = r * ph + ph / 2; for (let k = 0; k < 3; k++) { x.strokeStyle = dark; x.lineWidth = 3; x.beginPath(); x.ellipse(kx, ky, 8 + k * 9, 4 + k * 5, 0, 0, 7); x.stroke(); } }
    x.globalAlpha = 0.75; x.fillStyle = '#2c190d'; x.fillRect(0, r * ph, w, 3); x.globalAlpha = 0.25; x.fillStyle = '#f0c892'; x.fillRect(0, r * ph + 3, w, 2); x.globalAlpha = 1;
  }
}, { repeat });

const gifty = (parent, w, h, d, i, pos, ry = 0) => {
  const g = group(parent, ...pos); g.rotation.y = ry;
  put(g, geo.box(w, h, d, 0.03), paperMat(i), [0, h / 2, 0]);
  put(g, geo.box(w + 0.015, h + 0.015, 0.09, 0), ribbonMat(i), [0, h / 2, 0]); put(g, geo.box(0.09, h + 0.015, d + 0.015, 0), ribbonMat(i), [0, h / 2, 0]);
  for (const s of [-1, 1]) put(g, geo.torus(0.09, 0.03, 4, 8), ribbonMat(i), [s * 0.09, h + 0.06, 0], [0, 0, s * 0.5]);
  return g;
};
export { gifty };

function garland(parent, a, b, sag, lights) {
  const g = group(parent), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 3.4);
  const greens = [mat('#35603a'), mat('#2a4f33')], bulbs = ['#ffcf73', '#ff6a4d', '#8fd17a', '#ffd98f'];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -4 * sag * t * (1 - t), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
    put(g, geo.cone(0.17, 0.36, 5), greens[i % 2], p, [rnd(-0.6, 0.6), rnd(0, 6), 1.57 + rnd(-0.5, 0.5)]);
    if (i % 3 === 1) lights.push([p[0], p[1] - 0.1, p[2] + 0.13, bulbs[(i / 3 | 0) % 4]]);
    else if (i % 7 === 0) put(g, geo.ball(0.075, 1), 'red', [p[0], p[1] - 0.1, p[2] + 0.12]);
  }
}
function windowView() {
  return canvasTexture(256, 320, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0f1f3d'); g.addColorStop(0.55, '#2b4a78'); g.addColorStop(0.75, '#6d8fb5'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { x.globalAlpha = rnd(0.3, 0.9); x.fillRect(rnd(0, w), rnd(0, h * 0.5), 1.6, 1.6); }
    x.globalAlpha = 1; x.fillStyle = '#e4edf7'; x.beginPath(); x.ellipse(w * 0.3, h * 0.98, w * 0.8, h * 0.24, 0, 0, 7); x.fill(); x.fillStyle = '#c3d5e8'; x.beginPath(); x.ellipse(w * 0.95, h, w * 0.7, h * 0.2, 0, 0, 7); x.fill();
    for (const [px, s] of [[0.18, 1], [0.72, 1.3], [0.9, 0.8], [0.5, 0.6]]) for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? '#1c3a44' : '#234753'; x.beginPath(); const y = h * 0.82 - k * 22 * s; x.moveTo(px * w, y - 40 * s); x.lineTo(px * w + (36 - k * 7) * s, y); x.lineTo(px * w - (36 - k * 7) * s, y); x.fill(); }
  });
}
function signTexture(lines, bg, fg, w = 512, h = 256) {
  return canvasTexture(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 7; x.strokeRect(14, 14, w - 28, h - 28);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [text, y, size, weight = 800] of lines) { x.font = `${weight} ${size}px "Sansita Swashed", Georgia, serif`; x.fillText(text, w / 2, y * h, w - 50); }
  });
}

export class Workshop {
  constructor(scene) {
    this.scene = scene; this.t = 0; this.power = 1; this.flicker = 0;
    this.root = group(scene);
    this.lightSpots = [];
    this.room(); this.lights(); this.bench(); this.conveyor(); this.chute(); this.backdrop(); this.decor(); this.snow();
    this.bulbs();
    this.scenery = new Scenery(this.root); this.crew = new Crew(this.root, this.scenery);
    this.imported();
  }
  room() {
    const r = this.root;
    this.floor = put(r, new THREE.PlaneGeometry(RIGHT - LEFT, FRONT - BACK), new THREE.MeshStandardMaterial({ map: plankTexture('#7b4c2c', '#402413', 8, [2.5, 2.9]), roughness: 0.8 }), [(LEFT + RIGHT) / 2, FLOOR, (FRONT + BACK) / 2], [-Math.PI / 2, 0, 0]);
    this.floor.receiveShadow = true;
    put(r, new THREE.PlaneGeometry(RIGHT - LEFT, FRONT - BACK), new THREE.MeshStandardMaterial({ map: plankTexture('#5a3821', '#2e1a0e', 8, [2.5, 3.6]), roughness: 0.95 }), [(LEFT + RIGHT) / 2, TOP - 0.05, (FRONT + BACK) / 2], [Math.PI / 2, 0, 0]);
    const wins = [{ x: -3.7, y: -0.1, w: 2.2, h: 2.75 }, { x: 1.75, y: -0.1, w: 2.2, h: 2.75 }];
    const back = logWall(LEFT, RIGHT, FLOOR, TOP, [...wins, { x: DOOR.x - DOOR.w / 2, y: FLOOR, w: DOOR.w, h: DOOR.h, bare: true }]); back.position.z = BACK; r.add(back);
    const view = new THREE.MeshBasicMaterial({ map: windowView(), color: '#c9d6ea' });
    for (const o of wins) {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      put(r, new THREE.PlaneGeometry(o.w + 1.4, o.h + 1.1), view, [cx, cy, BACK - 1.1]);
      const bars = group(r, cx, cy, BACK + 0.06);
      put(bars, geo.box(0.09, o.h, 0.09, 0), '#6e4527'); put(bars, geo.box(o.w, 0.09, 0.09, 0), '#6e4527');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) put(bars, geo.ball(0.3, 1), 'snow', [sx * (o.w / 2 - 0.14), sy < 0 ? -o.h / 2 + 0.03 : 0.07, -0.02], [0, 0, 0], [1.1, 0.4, 0.5]);
      put(r, geo.box(o.w + 0.4, 0.12, 0.3, 0.05), 'snow', [cx, o.y + 0.04, BACK - 0.02]);
      halo(r, '#7ea6e8', 5.2, [cx, cy, BACK + 0.4], 0.2);
      garland(r, [o.x - 0.35, o.y + o.h + 0.16, BACK + 0.36], [o.x + o.w + 0.35, o.y + o.h + 0.16, BACK + 0.36], 0.22, this.lightSpots);
    }
    // left wall has the delivery hatch, right wall is plain
    const hatch = { x: -BELT.z - 0.85, y: -0.3, w: 1.7, h: 1.95 };
    const left = logWall(-6, -BACK, FLOOR, TOP, [hatch]); left.position.x = LEFT; left.rotation.y = Math.PI / 2; r.add(left);
    put(r, new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ color: '#120b08' }), [LEFT - 0.05, 0.7, BELT.z], [0, Math.PI / 2, 0]);
    const right = logWall(BACK, 6, FLOOR, TOP); right.position.x = RIGHT; right.rotation.y = -Math.PI / 2; r.add(right);
    this.curtain = []; const GATE = -7.0;
    // the delivery tunnel: a panelled red housing that brings the belt in from the wall
    { const h = group(null), L = GATE - LEFT, x = (GATE + LEFT) / 2, z = BELT.z; for (const s of [-1, 1]) { put(h, geo.box(L, 2.5, 0.12, 0.03), 'redDeep', [x, 0.45, z + s * 0.9]); for (const q of [-0.4, 0.4]) put(h, geo.box(0.62, 1.1, 0.05, 0.02), 'red', [x + q * 0.95, 0.75, z + s * 0.96]); put(h, geo.lathe([[0, 0], [0.13, 0], [0.13, 0.14], [0.08, 0.22], [0.1, 1.7], [0.075, 3.5], [0.14, 3.6], [0.14, 3.72], [0, 3.72]], 12), 'woodDark', [GATE, FLOOR, z + s * 0.92]); put(h, geo.ball(0.11, 2), 'gold', [GATE, FLOOR + 3.8, z + s * 0.92]); }
      put(h, geo.slab([[-1.06, 0], [1.06, 0], [1.06, 0.18], [0.6, 0.24], [0.3, 0.42], [0, 0.48], [-0.3, 0.42], [-0.6, 0.24], [-1.06, 0.18]], 0.12, 0.03), 'red', [GATE, 1.38, z], [0, Math.PI / 2, 0]); put(h, geo.box(L + 0.1, 0.12, 2.06, 0.04), 'woodDark', [x, 1.6, z]); put(h, geo.box(0.16, 0.05, 2.14, 0.015), 'gold', [GATE + 0.02, 1.39, z]); put(h, geo.lathe([[0, 0], [0.13, 0], [0.14, 0.02], [0.08, 0.05], [0, 0.06]], 16), 'gold', [GATE + 0.09, 1.62, z], [0, 0, -Math.PI / 2]); r.add(bake(h)); }
    for (let i = 0; i < 6; i++) { const s = group(r, GATE - 0.02, 1.36, BELT.z - 0.71 + i * 0.284); put(s, new THREE.BoxGeometry(0.04, 1.5, 0.27).translate(0, -0.75, 0), i % 2 ? 'cream' : 'red'); this.curtain.push(s); }
    
  }
  lights() {
    const s = this.scene, L = LIGHT;
    this.hemi = new THREE.HemisphereLight(L.sky.color, L.sky.ground, L.sky.intensity); s.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(L.key.color, L.key.intensity);
    key.position.set(-3.2, 8.5, 5.2); key.target.position.set(0.4, 0, 0); s.add(key, key.target);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -8.2, right: 8.2, top: 7.2, bottom: -6.5, near: 1, far: 22 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 5;
    const point = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 1.8); l.position.set(x, y, z); s.add(l); return l; };
    this.lamps = [point(L.lantern.color, L.lantern.intensity, 12, -4.4, 2.3, -5.6), point(L.lantern.color, L.lantern.intensity, 12, 4.6, 2.3, -5.4)];
    this.fire = point(L.fire.color, L.fire.intensity, 10, 0.35, -0.7, BACK + 1.7);
    const moon = new THREE.DirectionalLight(L.moon.color, L.moon.intensity); moon.position.set(-1, 5, -9); s.add(moon);
  }
  bench() {
    const b = group(this.root), w = BENCH.x1 - BENCH.x0, d = BENCH.z1 - BENCH.z0, cx = (BENCH.x0 + BENCH.x1) / 2, cz = (BENCH.z0 + BENCH.z1) / 2;
    const top = put(this.root, geo.box(w, 0.2, d, 0.04), new THREE.MeshStandardMaterial({ map: plankTexture('#b57f4b', '#7a4a28', 5, [0.28, 0.3]), roughness: 0.72 }), [cx, -0.1, cz]);
    // planar UVs so the planks run cleanly along the top
    const uv = top.geometry.attributes.uv, p = top.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2 + 0.5, p.getZ(i) / 1.0); uv.needsUpdate = true;
    top.receiveShadow = true; top.castShadow = true;
    // scalloped aprons with drawers, turned legs on brass shoes, a stretcher shelf
    const n = 6, step = (w - 0.5) / n; for (const [z, f] of [[BENCH.z1 - 0.12, 1], [BENCH.z0 + 0.12, -1]]) { const p = [[-w / 2 + 0.12, 0], [w / 2 - 0.12, 0], [w / 2 - 0.12, -0.36]]; for (let i = 0; i < n * 2; i++) p.push([w / 2 - 0.25 - i * (step / 2), i % 2 ? -0.38 : -0.27]); p.push([-w / 2 + 0.12, -0.36]); put(b, geo.slab(p, 0.08, 0.018), 'woodDark', [cx, -0.18, z]);
      if (f > 0) for (const q of [-1, 0, 1]) { put(b, geo.box(0.9, 0.2, 0.06, 0.025), 'wood', [cx + q * 2.1, -0.31, z + 0.05]); put(b, geo.box(0.78, 0.1, 0.02, 0.008), 'woodMid', [cx + q * 2.1, -0.31, z + 0.085]); put(b, geo.lathe([[0, 0], [0.03, 0], [0.02, 0.025], [0.042, 0.05], [0.03, 0.072], [0, 0.076]], 12), 'brass', [cx + q * 2.1, -0.31, z + 0.09], [Math.PI / 2, 0, 0]); } }
    for (const x of [BENCH.x0 + 0.24, BENCH.x1 - 0.24]) for (const z of [BENCH.z0 + 0.24, BENCH.z1 - 0.24]) { put(b, geo.lathe([[0, 0], [0.13, 0], [0.15, 0.08], [0.15, 0.2], [0.09, 0.28], [0.11, 0.42], [0.11, 0.62], [0.08, 0.7], [0.15, 1.0], [0.16, 1.25], [0.1, 1.55], [0.09, 1.6], [0.15, 1.66], [0.15, 1.74], [0.11, 1.8], [0.17, 1.86], [0.17, 2.1], [0, 2.1]], 14), 'woodDark', [x, FLOOR, z]); put(b, geo.lathe([[0, 0], [0.155, 0], [0.165, 0.05], [0.158, 0.11], [0, 0.11]], 14), 'brass', [x, FLOOR, z]); put(b, geo.torus(0.115, 0.022, 6, 16), 'gold', [x, FLOOR + 1.58, z], [Math.PI / 2, 0, 0]); }
    put(b, geo.box(w - 0.3, 0.09, d - 0.5, 0.03), 'wood', [cx, -1.75, cz]);
    for (let i = 0; i < 5; i++) { const x = -1.9 + i * 0.34, z = 0.5 + (i % 2) * 0.2; put(b, geo.cyl(0.13, 0.13, 1.5, 14), paperMat(i), [x, -1.57, z], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) put(b, geo.torus(0.1, 0.03, 6, 14), 'cream', [x, -1.57, z + s * 0.75]); }
    for (const [x, h, i] of [[1.2, 0.5, 1], [1.95, 0.36, 3], [2.7, 0.56, 0]]) gifty(b, 0.6, h, 0.55, i, [x, -1.7, 0.6], x * 0.3);
    put(b, geo.box(w - 0.3, 0.05, 0.04, 0.016), 'brass', [cx, -0.075, BENCH.z1 + 0.012]);
    // corner castings: an L of brass with a rose on each face
    for (const s of [-1, 1]) { const x = s < 0 ? BENCH.x0 : BENCH.x1; put(b, geo.slab([[0, 0.012], [0.3, 0.012], [0.24, -0.09], [0.3, -0.21], [0, -0.21]], 0.02, 0.012), 'brass', [x - s * -0.012, 0, BENCH.z1 + 0.012], [0, s < 0 ? 0 : Math.PI, 0]); put(b, geo.slab([[0, 0.012], [0.26, 0.012], [0.2, -0.09], [0.26, -0.21], [0, -0.21]], 0.02, 0.012), 'brass', [x + s * 0.012, 0, BENCH.z1 + 0.01], [0, Math.PI / 2, 0]); put(b, geo.lathe([[0, 0], [0.05, 0], [0.056, 0.012], [0.03, 0.026], [0, 0.03]], 12), 'gold', [x - s * 0.1, -0.1, BENCH.z1 + 0.03], [Math.PI / 2, 0, 0]); }
    // raised tool shelf along the back edge, with a carved back board
    put(b, geo.box(w - 0.1, 0.1, 0.72, 0.025), 'wood', [cx, 0.05, -1.24]); put(b, geo.box(w - 0.1, 0.03, 0.03, 0.01), 'brass', [cx, 0.085, -0.875]); { const p = [[-w / 2 + 0.05, 0], [w / 2 - 0.05, 0]], m = 7, q = (w - 0.1) / m; for (let i = 0; i < m; i++) { const x = w / 2 - 0.05 - i * q; p.push([x, 0.15], [x - q * 0.3, 0.2], [x - q * 0.5, 0.25], [x - q * 0.7, 0.2]); } p.push([-w / 2 + 0.05, 0.15]); put(b, geo.slab(p, 0.05, 0.014), 'woodDark', [cx, 0.04, -1.6]); }
    this.root.add(bake(b));
  }
  /** One continuous belt: along the top, round the end roller, back underneath. The end roller stops short of the bench and a
   *  steel plate, let into the bench top, carries presents across. No two faces share a plane. */
  conveyor() {
    const c = group(this.root), z = BELT.z, y = BELT.y, R = 0.07, hw = 0.47, x0 = LEFT - 0.7, xe = BELT.x1 - 0.13, rail = hw + 0.08, path = [];
    path.push([x0, y]); for (let x = x0 + 0.5; x < xe; x += 0.5) path.push([x, y]); for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 - (i / 10) * Math.PI; path.push([xe + Math.cos(a) * R, y - R + Math.sin(a) * R]); } path.push([x0, y - 2 * R]);
    this.tile = 0.9; const pos = [], uv = [], idx = []; let run = 0; path.forEach(([x, q], i) => { if (i) run += Math.hypot(x - path[i - 1][0], q - path[i - 1][1]); pos.push(x, q, z + hw, x, q, z - hw); uv.push(run / this.tile, 0, run / this.tile, 1); if (i) { const a = i * 2 - 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.beltTex = canvasTexture(256, 128, (x) => { x.fillStyle = '#4d4642'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#57504a'; x.fillRect(0, 0, 122, 128); x.fillStyle = '#38312e'; x.fillRect(118, 0, 10, 128); x.fillRect(246, 0, 10, 128); x.fillStyle = '#877858'; for (const q of [12, 108]) x.fillRect(40, q, 36, 8); }, { repeat: [1, 1] });
    this.belt = put(this.root, g, new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.92, side: THREE.DoubleSide })); this.belt.receiveShadow = true;
    const len = BELT.x1 - 0.03 - x0, cx = x0 + len / 2;
    for (const s of [-1, 1]) {
      put(c, geo.box(len, 0.26, 0.1, 0.015), 'wood', [cx, y - 0.05, z + s * rail]); put(c, geo.box(len + 0.01, 0.035, 0.13, 0.01), 'brass', [cx, y + 0.092, z + s * rail]);
      for (let x = x0 + 0.5; x < xe; x += 0.8) put(c, geo.cyl(0.05, 0.05, 0.03, 8), 'brass', [x, y - 0.07, z + s * (rail + 0.055)], [Math.PI / 2, 0, 0]);
      put(c, geo.cyl(0.085, 0.085, 0.04, 10), 'iron', [xe, y - R, z + s * (rail + 0.06)], [Math.PI / 2, 0, 0]);                       // bearing of the end roller
      put(c, geo.box(0.3, 0.12, 0.06, 0.01), 'iron', [BELT.x1 - 0.02, -0.29, z + s * (rail - 0.06)]);                                 // bracket under the bench edge
      for (let x = LEFT + 0.7; x < xe; x += 1.62) put(c, geo.lathe([[0, 0], [0.11, 0], [0.12, 0.1], [0.065, 0.2], [0.085, 0.9], [0.06, 1.6], [0.1, 1.72], [0.1, 2.12], [0, 2.12]], 10), 'woodDark', [x, FLOOR, z + s * 0.5]);
    }
    for (let x = LEFT + 0.7; x < xe; x += 1.62) { put(c, geo.box(0.1, 0.1, 0.86, 0.01), 'woodDark', [x, -0.3, z]); put(c, geo.box(0.08, 0.08, 0.86, 0.01), 'woodDark', [x, -1.5, z]); }
    for (let x = LEFT + 1.5; x < xe - 0.2; x += 0.8) put(c, geo.cyl(0.05, 0.05, 0.9, 8), 'steel', [x, y - R - 0.004, z], [Math.PI / 2, 0, 0]);
    // the plate: top falls gently from belt height to bench height, everything under it is buried in the bench
    const wedge = new THREE.Shape([[xe + R * 0.62, y - 0.007], [BENCH.x0 + 0.2, 0.003], [BENCH.x0 + 0.2, -0.03], [xe + R + 0.012, -0.03]].map((q) => new THREE.Vector2(...q)));
    const plate = put(c, new THREE.ExtrudeGeometry(wedge, { depth: hw * 2 + 0.02, bevelEnabled: false }), 'steel', [0, 0, z - hw - 0.01]); plate.receiveShadow = true;
    for (const s of [-0.4, 0, 0.4]) put(c, geo.cyl(0.018, 0.018, 0.008, 8), 'brass', [BENCH.x0 + 0.13, 0.006, z + s]);
    // the opening it comes through
    for (const s of [-1, 1]) put(c, geo.box(0.34, 1.95, 0.16, 0.02), 'woodDark', [LEFT + 0.1, 0.72, z + s * 0.92]); put(c, geo.box(0.36, 0.2, 2.1, 0.02), 'woodDark', [LEFT + 0.1, 1.72, z]); put(c, geo.box(0.36, 0.12, 1.7, 0.02), 'woodDark', [LEFT + 0.1, -0.25, z]);
    this.root.add(bake(c));
    this.rollers = [put(this.root, geo.cyl(R - 0.006, R - 0.006, 1.06, 10), 'steel', [xe, y - R, z], [Math.PI / 2, 0, 0])];
    // arrival bell
    const bell = this.bell = group(this.root, -2.86, 0.98, -1.5);
    put(bell, geo.cyl(0.05, 0.17, 0.2, 10), 'brass', [0, -0.12, 0]); put(bell, geo.ball(0.05, 1), 'iron', [0, -0.25, 0]);
    const post = group(this.root); put(post, geo.box(0.08, 1.2, 0.08), 'woodDark', [-2.96, 0.45, -1.56]); put(post, geo.box(0.2, 0.06, 0.06), 'iron', [-2.88, 1.02, -1.52]); this.root.add(bake(post));
  }
  /** The way out: a polished slide between carved red cheeks, off the end of the bench and round to Santa's sack. */
  chute() {
    const c = group(null), n = 18, P = Array.from({ length: n + 1 }, (_, i) => SLIDE.at(i / n)), W = 0.6, bed = [], bi = [], red = mat('red', { side: THREE.DoubleSide }), side = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return [-(b.z - a.z) / l, (b.x - a.x) / l]; };
    P.forEach((p, i) => { const [sx, sz] = side(i); for (const q of [-1, -0.4, 0.4, 1]) bed.push(p.x + sx * W * q, p.y - (Math.abs(q) < 1 ? 0.05 : 0), p.z + sz * W * q); if (i) for (let q = 0; q < 3; q++) { const a = (i - 1) * 4 + q, b = i * 4 + q; bi.push(a, a + 1, b + 1, a, b + 1, b); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bed, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((bed.length / 3) * 2), 2)); g.setIndex(bi); g.computeVertexNormals(); put(c, g, new THREE.MeshStandardMaterial({ color: '#8f989f', metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide })); for (const q of [-0.4, 0, 0.4]) put(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map((p, i) => { const [sx, sz] = side(i); return new THREE.Vector3(p.x + sx * W * q, p.y - 0.045, p.z + sz * W * q); })), 24, 0.012, 5), 'iron');
    for (const s of [-1, 1]) {
      const pos = [], idx = [], rim = []; P.forEach((p, i) => { const [sx, sz] = side(i), u = i / n, up = 0.26 + 0.05 * Math.sin(u * Math.PI * 2) + 0.06 * (u < 0.1 ? 1 - u * 10 : 0), x = p.x + sx * W * s, z = p.z + sz * W * s, o = 0.05 * s; pos.push(x, p.y - 0.24, z, x, p.y + up, z, x + sx * o, p.y + up, z + sz * o, x + sx * o, p.y - 0.24, z + sz * o); rim.push(new THREE.Vector3(x + sx * o * 0.5, p.y + up + 0.012, z + sz * o * 0.5)); if (i) for (let q = 0; q < 4; q++) { const a = (i - 1) * 4 + q, b = i * 4 + q, a2 = (i - 1) * 4 + ((q + 1) % 4), b2 = i * 4 + ((q + 1) % 4); idx.push(a, a2, b2, a, b2, b); } });
      const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); e.setIndex(idx); e.computeVertexNormals(); put(c, e, red); put(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 30, 0.036, 7), 'brass'); for (const q of [0, n]) { put(c, geo.ball(0.075, 2), 'gold', rim[q].toArray()); }
      for (let i = 2; i < n; i += 3) { const [sx, sz] = side(i), p = P[i]; put(c, geo.ball(0.032, 1), 'gold', [p.x + sx * (W + 0.055) * s, p.y + 0.05, p.z + sz * (W + 0.055) * s]); }
    }
    for (const [u, s] of [[0.1, -1], [0.1, 1], [0.62, -1], [0.62, 1]]) { const i = Math.round(u * n), [sx, sz] = side(i), p = P[i], x = p.x + sx * 0.5 * s, z = p.z + sz * 0.5 * s, h = p.y - 0.2 - FLOOR; put(c, geo.lathe([[0, 0], [0.13, 0], [0.14, 0.12], [0.08, 0.2], [0.1, h * 0.5], [0.075, h - 0.18], [0.12, h - 0.06], [0.12, h], [0, h]], 9), 'woodDark', [x, FLOOR, z]); put(c, geo.torus(0.095, 0.02, 5, 12), 'brass', [x, FLOOR + h * 0.5, z], [Math.PI / 2, 0, 0]); }
    this.root.add(bake(c));
    this.arrow = group(this.root, CHUTE.x, 0.06, CHUTE.z);
    const shape = new THREE.Shape([[-0.42, -0.13], [0.05, -0.13], [0.05, -0.3], [0.45, 0], [0.05, 0.3], [0.05, 0.13], [-0.42, 0.13]].map((p) => new THREE.Vector2(...p)));
    this.arrowMat = new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.55, depthWrite: false });
    put(this.arrow, new THREE.ShapeGeometry(shape), this.arrowMat, [0.05, 0, 0], [-Math.PI / 2, 0, 0]); this.arrow.rotation.set(0, SLIDE.yaw(0.12), 0);
    const sign = group(this.root, 7.75, 0.95, -1.35); sign.rotation.set(-0.12, -0.42, 0);
    put(sign, geo.slab([[-0.64, -0.31], [0.64, -0.31], [0.68, 0], [0.64, 0.31], [0.3, 0.33], [0, 0.42], [-0.3, 0.33], [-0.64, 0.31], [-0.68, 0]], 0.05, 0.018), 'woodDark'); for (const s of [-1, 1]) put(sign, geo.ball(0.045, 2), 'gold', [s * 0.6, 0.26, 0.05]); put(sign, geo.ball(0.06, 2), 'gold', [0, 0.35, 0.04]); put(sign, new THREE.PlaneGeometry(1.16, 0.54), new THREE.MeshStandardMaterial({ map: signTexture([['Outgoing', 0.36, 96], ['no returns', 0.72, 54, 700]], '#7c211d', '#f1e3c6'), roughness: 0.8 }), [0, 0, 0.045]);
    for (const s of [-1, 1]) put(sign, geo.lathe([[0, -3.1], [0.1, -3.1], [0.1, -2.95], [0.05, -2.8], [0.065, -1.6], [0.045, -0.5], [0.06, 0.3], [0, 0.34]], 10), 'woodDark', [s * 0.45, 0, -0.09]);
    shadows(sign);
    // dispatch lever
    this.lever = group(this.root, LEVER.x, 0, LEVER.z); put(this.lever, geo.slab([[-0.17, 0], [0.17, 0], [0.14, 0.12], [0.07, 0.17], [-0.07, 0.17], [-0.14, 0.12]], 0.2, 0.02), 'iron'); put(this.lever, geo.torus(0.1, 0.016, 6, 16, Math.PI), 'brass', [0, 0.05, 0.125]);
    this.leverArm = group(this.lever, 0, 0.1, 0); put(this.leverArm, geo.lathe([[0, 0], [0.045, 0], [0.03, 0.12], [0.026, 0.42], [0.044, 0.5], [0.044, 0.54], [0, 0.55]], 12), 'brass'); put(this.leverArm, geo.ball(0.1, 3), 'red', [0, 0.63, 0]); this.leverArm.rotation.z = 0.5; shadows(this.lever);
    this.leverPull = 0;
    // the sleigh that fills up behind the chute
    const s = group(this.root, 8.5, FLOOR, -0.1); s.rotation.y = -0.25;
    // swept sides with a gold edge, a buttoned bench and curled runners
    const hull = [[-1.25, 0.62], [-1.05, 0.5], [0.95, 0.5], [1.12, 0.7], [1.3, 1.75], [1.08, 1.8], [0.85, 1.35], [0.3, 1.12], [-0.5, 1.1], [-1.0, 1.3], [-1.35, 1.62], [-1.5, 1.5], [-1.42, 1.0]], lip = new THREE.CatmullRomCurve3([[1.3, 1.76], [1.08, 1.8], [0.85, 1.36], [0.3, 1.13], [-0.5, 1.11], [-1.0, 1.31], [-1.35, 1.63], [-1.5, 1.5]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    for (const z of [-0.7, 0.7]) { put(s, geo.slab(hull, 0.07, 0.025), 'red', [0, 0, z]); put(s, new THREE.TubeGeometry(lip, 40, 0.04, 7), 'gold', [0, 0, z]); for (const x of [-0.7, 0, 0.7]) put(s, geo.lathe([[0, 0], [0.07, 0], [0.08, 0.015], [0.04, 0.035], [0, 0.04]], 12), 'gold', [x, 0.8, z + Math.sign(z) * 0.06], [Math.sign(z) * HALF, 0, 0]);
      put(s, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.5, 0.1], [0.5, 0.07], [-0.9, 0.07], [-1.6, 0.16], [-1.95, 0.5], [-1.85, 0.82], [-1.62, 0.8], [-1.6, 0.62]].map(([x, y]) => new THREE.Vector3(x, y, z * 0.86))), 44, 0.045, 7), 'gold'); for (const x of [-0.8, 0, 0.8]) put(s, geo.lathe([[0, 0], [0.05, 0], [0.03, 0.12], [0.05, 0.24], [0.035, 0.4], [0, 0.42]], 9), 'gold', [x, 0.1, z * 0.86]); }
    put(s, geo.box(2.1, 0.1, 1.36, 0.02), 'redDeep', [-0.05, 0.56, 0]); put(s, geo.box(0.12, 1.15, 1.36, 0.05), 'redDeep', [1.12, 1.2, 0], [0, 0, -0.16]); put(s, geo.box(0.1, 0.75, 1.36, 0.04), 'redDeep', [-1.28, 1.05, 0], [0, 0, 0.35]); put(s, geo.box(0.7, 0.24, 1.3, 0.1), 'leather', [0.62, 0.86, 0]); put(s, geo.box(0.16, 0.6, 1.3, 0.07), 'leather', [0.98, 1.22, 0], [0, 0, -0.16]); for (const q of [-0.4, 0, 0.4]) put(s, geo.ball(0.03, 1), 'gold', [0.89, 1.26, q]);
    this.root.add(bake(s));
  }
  /** A delivered present lands in Santa's sack. */
  load(pattern) { this.scenery.stuff(pattern); }
  unload() { this.scenery.clearPile(); }
  backdrop() {
    const c = group(this.root);
    // pipes with brass collars over the second line
    put(c, geo.cyl(0.1, 0.1, RIGHT - LEFT, 8), 'brass', [(LEFT + RIGHT) / 2, 3.75, BACK + 0.45], [0, 0, Math.PI / 2]);
    for (let x = -7.6; x < 9; x += 1.9) put(c, geo.cyl(0.15, 0.15, 0.14, 8), 'iron', [x, 3.75, BACK + 0.45], [0, 0, Math.PI / 2]);
    this.root.add(bake(c, { cast: false }));
    this.gears = [[5.6, 2.55, 0.5, 1], [6.32, 2.2, 0.34, -1.47]].map(([x, gy, r, k]) => { const g = group(this.root, x - 13.2, gy + 0.3, BACK + 0.32); put(g, geo.cyl(r, r, 0.1, 18), 'brass', [0, 0, 0], [Math.PI / 2, 0, 0]); put(g, geo.cyl(r * 0.3, r * 0.3, 0.16, 8), 'iron', [0, 0, 0], [Math.PI / 2, 0, 0]); const teeth = Math.round(r * 24); for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; put(g, geo.box(0.09, 0.09, 0.1, 0), 'brass', [Math.cos(a) * (r + 0.03), Math.sin(a) * (r + 0.03), 0], [0, 0, a]); } const b = bake(g, { cast: false }); this.root.add(b); g.removeFromParent(); return { b, k }; });
  }
  decor() {
    const L = this.lightSpots, r = this.root;
    // beams
    const d = group(r); for (const z of [-7.6, -5, -2.4]) put(d, geo.box(RIGHT - LEFT, 0.36, 0.36, 0.05), 'woodDark', [(LEFT + RIGHT) / 2, 4.3, z]);
    this.root.add(bake(d));
    for (const [a, b] of [[-8.2, -3], [-3, 3.2], [3.2, 9.4]]) garland(d, [a, 4.02, -4.8], [b, 4.02, -4.8], 0.75, L);
    // clock: tells the real time left in the shift
    const c = this.clock = group(r, 0.12, 2.0, BACK + 0.34);
    put(c, geo.cyl(0.78, 0.78, 0.16, 20), 'woodDark', [0, 0, 0], [Math.PI / 2, 0, 0]); put(c, geo.torus(0.74, 0.07, 6, 22), 'brass', [0, 0, 0.08]);
    this.clockFace = new THREE.MeshStandardMaterial({ map: canvasTexture(256, 256, (x) => { x.fillStyle = '#f4e8cd'; x.fillRect(0, 0, 256, 256); x.translate(128, 128); x.fillStyle = '#a8322a'; x.font = '800 40px Georgia'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; x.fillStyle = i % 3 ? '#4a2c1c' : '#a8322a'; if (i % 3) x.fillRect(Math.sin(a) * 98 - 5, -Math.cos(a) * 98 - 5, 10, 10); else x.fillText(['XII', 'III', 'VI', 'IX'][i / 3], Math.sin(a) * 88, -Math.cos(a) * 88); } }), roughness: 0.7, emissive: '#ffdca0', emissiveIntensity: 0.12 });
    put(c, new THREE.CircleGeometry(0.7, 24), this.clockFace, [0, 0, 0.09]);
    this.hand = group(c, 0, 0, 0.12); put(this.hand, geo.box(0.05, 0.56, 0.02, 0), 'black', [0, 0.24, 0]); this.hand2 = group(c, 0, 0, 0.14); put(this.hand2, geo.box(0.025, 0.62, 0.02, 0), 'red', [0, 0.24, 0]); put(c, geo.ball(0.06, 1), 'brass', [0, 0, 0.14]);
    // the incident board
    const s = this.board = group(r, 5.05, 2.05, BACK + 0.4); put(s, geo.box(1.5, 1.05, 0.08), 'woodDark'); this.boardFace = put(s, new THREE.PlaneGeometry(1.4, 0.95), new THREE.MeshStandardMaterial({ roughness: 0.8 }), [0, 0, 0.05]); this.incident(0);
    // rug by the tree, paper rolls in a stand
    const rug = put(r, new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: loadTexture('rug.png'), roughness: 1, color: '#c9b8a8' }), [-5.35, DECK + 0.008, -3.0], [-Math.PI / 2, 0, 0], [1.25, 0.7, 1]); rug.receiveShadow = true;
    const k = group(r, 0.95, DECK, -4.75); put(k, geo.box(0.8, 0.5, 0.5), 'wood', [0, 0.25, 0]); for (let i = 0; i < 6; i++) put(k, geo.cyl(0.075, 0.075, 1.15, 9), paperMat(i % 5), [-0.26 + (i % 3) * 0.26, 0.82 + (i % 2) * 0.14, -0.08 + (i > 2 ? 0.18 : 0)], [rnd(-0.1, 0.1), 0, rnd(-0.14, 0.14)]);
    r.add(bake(k));
  }
  incident(days) {
    if (this.days === days) return; this.days = days;
    this.boardFace.material.map?.dispose();
    this.boardFace.material.map = signTexture([['Presents since last', 0.17, 44, 700], ['INCIDENT', 0.33, 58], [String(days), 0.66, 150]], '#2f4a38', '#f1e3c6', 512, 348); this.boardFace.material.needsUpdate = true;
  }
  bulbs() {
    const n = this.lightSpots.length, g = new THREE.IcosahedronGeometry(0.05, 1);
    this.bulbMesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ toneMapped: false }), n);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), m = new THREE.Matrix4(), c = new THREE.Color();
    this.lightSpots.forEach(([x, y, z, color], i) => { m.makeTranslation(x, y, z); this.bulbMesh.setMatrixAt(i, m); this.bulbMesh.setColorAt(i, c.set(color)); pos.set([x, y, z], i * 3); col.set([c.r, c.g, c.b], i * 3); });
    this.bulbCol = col; this.root.add(this.bulbMesh);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col.slice(), 3));
    const dot = halo(this.root, '#fff', 0.01, [0, 0, 0]).material.map;
    this.bulbGlow = new THREE.Points(pg, new THREE.PointsMaterial({ map: dot, size: 0.62, vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); this.root.add(this.bulbGlow);
  }
  snow() {
    const n = 220, pos = new Float32Array(n * 3); this.flakes = [];
    for (let i = 0; i < n; i++) { const w = i % 2 ? -2.6 : 2.85; this.flakes.push({ x: w + rnd(-1.4, 1.4), y: rnd(-0.6, 2.8), z: BACK - rnd(0.25, 0.95), v: rnd(0.25, 0.6), s: rnd(0, 6) }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snowPts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 0.06, transparent: true, opacity: 0.9 })); this.snowPts.frustumCulled = false; this.root.add(this.snowPts);
  }
  async imported() {
    const r = this.root;
    const place = async (name, pos, size, rot, after) => { const p = await loadEnv(name); if (p) { const m = kitMesh(p, pos, size, rot); r.add(m); after?.(m); } return p; };
    this.ready = Promise.all([
      place('HK_furnace', [0.35, FLOOR, BACK + 0.7], [2.7, 0, 0], 0, () => { halo(r, '#ff8a3a', 2.2, [0.65, -1.4, BACK + 1.6], 0.5); }),
      place('shelves', [-6.3, FLOOR, BACK + 0.55], [0, 4.4, 0.9], 0, () => this.toys()),
      place('HK_workbench', [-2.6, FLOOR, BACK + 0.85], [2.3, 1.45, 0], 0),
      place('HK_workbench', [2.95, FLOOR, BACK + 0.9], [2.3, 1.45, 0], 0),
      place('HK_lantern', [-1.1, 0.8, BACK + 0.55], [0, 1.15, 0], -Math.PI / 2, () => halo(r, '#ffb45c', 2.2, [-1.1, 1.15, BACK + 1.2], 0.5)),
      place('HK_lantern', [1.32, 0.8, BACK + 0.55], [0, 1.15, 0], -Math.PI / 2, () => halo(r, '#ffb45c', 2.2, [1.32, 1.15, BACK + 1.2], 0.5)),
      place('post', [LEFT + 0.5, FLOOR, BACK + 0.5], [0.7, 7, 0.6], 0), place('post', [RIGHT - 0.4, FLOOR, BACK + 0.5], [0.7, 7, 0.6], 0),
      place('beam', [-4.0, 3.85, -4.9], [9.2, 0.5, 0.5], 0), place('beam', [5.2, 3.85, -4.9], [9.2, 0.5, 0.5], 0),
      place('HK_counter', [COUNTER.x, DECK, COUNTER.z], [2.3, COUNTER.top - DECK, 0.72], 0),
      this.scenery.load(), this.crew.load(),
    ]);
    await this.ready;
  }
  toys() {
    const t = group(this.root, -6.3, FLOOR, BACK + 0.68);
    const c = ['red', 'green', 'gold', 'cream', '#3f6690', '#b8683a'];
    for (let s = 0; s < 4; s++) for (let i = 0; i < 5; i++) {
      const x = -1.15 + i * 0.56, y = 0.62 + s * 0.88, k = (s * 5 + i) % 7, m = c[(s * 3 + i * 2) % 6];
      if (k === 0) gifty(t, 0.4, 0.36, 0.36, (s + i) % 5, [x, y, 0], 0.2);
      if (k === 1) { put(t, geo.ball(0.17, 1), m, [x, y + 0.17, 0]); put(t, geo.ball(0.12, 1), m, [x, y + 0.42, 0]); for (const q of [-1, 1]) put(t, geo.ball(0.05), m, [x + q * 0.1, y + 0.53, 0]); }
      if (k === 2) { put(t, geo.box(0.42, 0.18, 0.22), m, [x, y + 0.16, 0]); put(t, geo.box(0.2, 0.16, 0.2), 'cream', [x, y + 0.32, 0]); for (const q of [-0.13, 0.13]) put(t, geo.cyl(0.07, 0.07, 0.26, 9), 'black', [x + q, y + 0.07, 0], [Math.PI / 2, 0, 0]); }
      if (k === 3) for (let b = 0; b < 3; b++) put(t, geo.box(0.17, 0.17, 0.17), c[(b + i) % 6], [x + (b - 0.5) * 0.19 * (b < 2 ? 1 : 0.5), y + (b < 2 ? 0.09 : 0.27), 0], [0, b * 0.3, 0]);
      if (k === 4) { put(t, geo.cyl(0.13, 0.16, 0.3, 9), m, [x, y + 0.15, 0]); put(t, geo.ball(0.12, 1), 'skin', [x, y + 0.4, 0]); put(t, geo.cone(0.13, 0.22), 'red', [x, y + 0.58, 0]); }
      if (k === 5) { put(t, geo.cyl(0.19, 0.19, 0.12, 12), m, [x, y + 0.19, 0], [1.35, 0, 0]); put(t, geo.cyl(0.08, 0.08, 0.16, 8), 'cream', [x, y + 0.19, 0], [1.35, 0, 0]); }
      if (k === 6) { put(t, geo.cone(0.16, 0.34, 6), m, [x, y + 0.2, 0], [Math.PI, 0, 0]); put(t, geo.cyl(0.03, 0.03, 0.2, 5), 'gold', [x, y + 0.42, 0]); }
    }
    this.root.add(bake(t, { cast: false }));
  }
  update(dt, s = {}) {
    this.t += dt; const t = this.t;
    if (s.belt) { this.beltTex.offset.x = (this.beltTex.offset.x - (dt * s.belt) / this.tile) % 1; this.rollers.forEach((r) => r.rotateY((dt * s.belt) / 0.07)); }   // same speed as the presents on it
    this.curtain.forEach((c, i) => { const near = s.curtain || 0; c.rotation.z += ((near ? 0.55 + Math.sin(t * 9 + i) * 0.12 : Math.sin(t * 0.8 + i) * 0.03) - c.rotation.z) * Math.min(1, dt * 8); });
    this.bellSwing = Math.max(0, (this.bellSwing || 0) - dt); this.bell.rotation.z = Math.sin(t * 24) * 0.6 * this.bellSwing;
    this.leverPull = Math.max(0, this.leverPull - dt * 2.4); this.leverArm.rotation.z = 0.5 - Math.sin(Math.min(1, this.leverPull) * Math.PI) * 1.1;
    this.arrow.position.x = CHUTE.x + Math.sin(t * 3) * 0.05; this.arrowMat.opacity += ((s.ready ? 0.65 + Math.sin(t * 6) * 0.3 : 0.12) - this.arrowMat.opacity) * Math.min(1, dt * 8);
    if (!s.still) { this.scenery.update(dt, this.power); this.crew.update(dt); }
    this.gears.forEach(({ b, k }) => (b.rotation.z = t * 0.5 * k));
    
    const p = this.flicker > 0 ? (Math.sin(t * 31) + Math.sin(t * 47) > 0.2 ? 1 : 0.18) : 1; this.flicker = Math.max(0, this.flicker - dt); this.power += (p - this.power) * Math.min(1, dt * 30);
    this.fire.intensity = LIGHT.fire.intensity * (0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17.3) * 0.08);
    this.lamps.forEach((l) => (l.intensity = LIGHT.lantern.intensity * this.power)); this.key.intensity = LIGHT.key.intensity * (0.45 + 0.55 * this.power); this.bulbGlow.material.opacity = 0.6 * this.power;
    const c = this.bulbGlow.geometry.attributes.color; for (let i = 0; i < c.count; i++) { const k = 0.6 + 0.4 * Math.sin(t * 1.7 + i * 2.1); c.setXYZ(i, this.bulbCol[i * 3] * k, this.bulbCol[i * 3 + 1] * k, this.bulbCol[i * 3 + 2] * k); } c.needsUpdate = true;
    const a = this.snowPts.geometry.attributes.position; this.flakes.forEach((f, i) => { f.y -= f.v * dt; if (f.y < -0.7) f.y = 2.8; a.setXYZ(i, f.x + Math.sin(t * 0.7 + f.s) * 0.12, f.y, f.z); }); a.needsUpdate = true;
    this.hand.rotation.z = -(s.progress ?? t / 60) * Math.PI * 2; this.hand2.rotation.z = -Math.floor(t) * (Math.PI / 30);
  }
}
