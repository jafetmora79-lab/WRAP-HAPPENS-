// Port of LogWall (Second-Hand, scripts/log_wall.gd): unbroken courses of low-poly logs over a dark core, cut cleanly
// round framed openings. Modular wall pieces show seams; this does not.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, put, grade } from './kit.js';
import { loadTexture } from './assets.js';

const COURSE = 0.42, HALF_H = 0.232, HALF_D = 0.17, SIDES = 8;
let bark;

function log(u0, u1, y, ry, shift) {                     // along x, facing +z; only the room side is ever seen
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= SIDES; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / SIDES, sy = Math.sin(a), cz = Math.cos(a), shade = 0.3 + 0.8 * Math.abs(cz) ** 0.8;
    for (const u of [u0, u1]) { pos.push(u, y + sy * ry, cz * HALF_D); nor.push(0, sy, cz); uv.push((u + shift) / 6.5, i / SIDES); col.push(shade, shade, shade); }
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx);
  return g;
}
/** Wall along x from u0 to u1, y0..y1, room toward +z. openings: [{x, y, w, h}] by their lower-left corner. */
export function logWall(u0, u1, y0, y1, openings = []) {
  bark ??= grade(new THREE.MeshStandardMaterial({ map: loadTexture('log_bark.png'), color: '#c4b79c', vertexColors: true, roughness: 0.88 }), 0.5);
  const root = new THREE.Group(), logs = [];
  const cuts = [u0, u1, ...openings.flatMap((o) => [o.x, o.x + o.w])].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2;
    if (b - a < 0.01) continue;
    const hole = openings.find((o) => mid > o.x && mid < o.x + o.w);
    let k = 0;
    for (let y = y0 + 0.2; y < y1; y += COURSE, k++) {
      let spans = [[y - HALF_H, y + HALF_H]];
      if (hole) spans = spans.flatMap(([s, e]) => [[s, Math.min(e, hole.y)], [Math.max(s, hole.y + hole.h), e]]).filter(([s, e]) => e - s > 0.05);
      for (const [s, e] of spans) logs.push(log(a, b, (s + e) / 2, (e - s) / 2, k * 0.77));
    }
    const core = hole ? [[y0, hole.y], [hole.y + hole.h, y1]] : [[y0, y1]];
    for (const [s, e] of core) put(root, new THREE.PlaneGeometry(b - a, e - s), '#23150c', [mid, (s + e) / 2, 0.02]);
  }
  const m = new THREE.Mesh(mergeGeometries(logs), bark); m.receiveShadow = true; root.add(m);
  const frame = mat('#6e4527');
  for (const o of openings) if (!o.bare) {
    const j = 0.15, d = 0.46;
    put(root, new THREE.BoxGeometry(j, o.h, d), frame, [o.x - j / 2, o.y + o.h / 2, 0.02]); put(root, new THREE.BoxGeometry(j, o.h, d), frame, [o.x + o.w + j / 2, o.y + o.h / 2, 0.02]);
    put(root, new THREE.BoxGeometry(o.w + 0.5, 0.2, d + 0.06), frame, [o.x + o.w / 2, o.y + o.h + 0.1, 0.02]); put(root, new THREE.BoxGeometry(o.w + 0.56, 0.13, d + 0.14), frame, [o.x + o.w / 2, o.y - 0.065, 0.04]);
  }
  return root;
}
