// Shared materials, small geometry helpers and painted textures.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTE, PAPERS } from '../config/palette.js';

const cache = new Map();
const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

/** Material by palette name (or css colour). Shared: clone before changing one. */
export function mat(name, o = {}) {
  return memo(`m:${name}:${JSON.stringify(o)}`, () => {
    const metal = { brass: 0.75, gold: 0.7, iron: 0.45, steel: 0.7 }[name] ?? 0;
    return painted(new THREE.MeshStandardMaterial({ color: PALETTE[name] ?? name, roughness: metal ? 0.42 : 0.78, metalness: metal, flatShading: true, ...o }));
  });
}
/** Hand-painted finish, so shapes built in code sit next to the sculpted models: every facet gets its own tone, brushed
 *  unevenness, a cool dark underside and a warm worn edge wherever a corner is bevelled. Works in object space, no texture. */
export function painted(material, k = 1) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPaint;
      float ph(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float pn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ph(i), ph(i + vec3(1,0,0)), f.x), mix(ph(i + vec3(0,1,0)), ph(i + vec3(1,1,0)), f.x), f.y), mix(mix(ph(i + vec3(0,0,1)), ph(i + vec3(1,0,1)), f.x), mix(ph(i + vec3(0,1,1)), ph(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 pN = normalize(cross(dFdx(vPaint), dFdy(vPaint)) + 1e-9), pA = abs(pN); float pM = max(pA.x, max(pA.y, pA.z));
      float pT = (pn(vPaint * 5.0) - 0.5) * 0.26 + (pn(vPaint * vec3(34.0, 9.0, 34.0)) - 0.5) * 0.15 + (ph(floor(pN * 6.0 + 0.5) + 3.0) - 0.5) * 0.09;
      float pE = smoothstep(0.97, 0.8, pM) * smoothstep(0.35, 0.7, pn(vPaint * 11.0)) * 0.13;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0 + pT + pE) * mix(vec3(0.97, 0.98, 1.03), vec3(1.04, 1.0, 0.95), 0.5 + pT), ${k.toFixed(2)});`);
  };
  material.customProgramCacheKey = () => `painted${k}`;
  return material;
}
/** Pulls a texture's saturation down, the job Kit.grade_node does in the source games. */
export function grade(material, saturation) {
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, ${saturation.toFixed(3)});`); };
  material.customProgramCacheKey = () => `grade${saturation}`;
  return material;
}
export const glow = (color, k = 1.6) => memo(`g:${color}:${k}`, () => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: k, roughness: 1 }));

const geo = {
  box: (w, h, d, r = 0.02) => memo(`b${w},${h},${d},${r}`, () => (r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d))),
  cyl: (r0, r1, h, n = 12) => memo(`c${r0},${r1},${h},${n}`, () => new THREE.CylinderGeometry(r0, r1, h, n)),
  ball: (r, n = 1) => memo(`s${r},${n}`, () => new THREE.IcosahedronGeometry(r, n)),
  torus: (r, t, n = 6, m = 16, arc = Math.PI * 2) => memo(`t${r},${t},${n},${m},${arc}`, () => new THREE.TorusGeometry(r, t, n, m, arc)),
  /** A turned shape: [radius, height] from bottom to top. */
  lathe: (pts, n = 14) => memo(`l${pts},${n}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n)),
  /** A flat outline cut from a slab with soft edges. */
  slab: (pts, d, b = 0.015) => memo(`e${pts},${d},${b}`, () => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: d, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 3 }).translate(0, 0, -d / 2)),
  cone: (r, h, n = 8) => memo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n)),
};
export { geo };
/** One mesh, positioned and rotated, added to a parent. */
export function put(parent, geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], s) {
  const m = new THREE.Mesh(geometry, typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  if (s) Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  parent?.add(m);
  return m;
}
export const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };
export function shadows(o, cast = true, receive = true) { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } }); return o; }

/** Collapses a static group into one mesh per material. The pieces it was made of leave the scene: drawn twice in the same
 *  place, the two copies would fight for every pixel and flicker. */
export function bake(root, { cast = true, receive = true } = {}) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), by = new Map(), used = [];
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh) return; used.push(m);
    let g = m.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    for (const k of ['position', 'normal', 'uv']) {                      // imported geometry is quantised: bring it all back to floats
      const a = g.attributes[k]; if (!a) { if (k === 'uv') g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); continue; }
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    const key = m.material.uuid + ('color' in g.attributes);
    (by.get(key) ?? by.set(key, { mat: m.material, list: [] }).get(key)).list.push(g);
  });
  for (const m of used) m.removeFromParent();
  const out = new THREE.Group();
  for (const { mat: material, list } of by.values()) { const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.castShadow = cast; mesh.receiveShadow = receive; out.add(mesh); }
  out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  return out;
}

export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function motif(x, kind, r) {
  x.lineWidth = r * 0.22; x.lineCap = 'round';
  if (kind === 'flake') for (let i = 0; i < 6; i++) { x.save(); x.rotate((i * Math.PI) / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r); x.moveTo(0, -r * 0.55); x.lineTo(r * 0.3, -r * 0.85); x.moveTo(0, -r * 0.55); x.lineTo(-r * 0.3, -r * 0.85); x.stroke(); x.restore(); }
  if (kind === 'tree') { for (const [y, w] of [[-0.35, 0.5], [0.1, 0.7], [0.55, 0.9]]) { x.beginPath(); x.moveTo(0, (y - 0.65) * r); x.lineTo(w * r, y * r); x.lineTo(-w * r, y * r); x.fill(); } x.fillRect(-r * 0.12, r * 0.5, r * 0.24, r * 0.4); }
  if (kind === 'star') { x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }
  if (kind === 'bell') { x.beginPath(); x.moveTo(-r * 0.75, r * 0.45); x.quadraticCurveTo(-r * 0.45, r * 0.2, -r * 0.42, -r * 0.25); x.quadraticCurveTo(-r * 0.35, -r * 0.8, 0, -r * 0.8); x.quadraticCurveTo(r * 0.35, -r * 0.8, r * 0.42, -r * 0.25); x.quadraticCurveTo(r * 0.45, r * 0.2, r * 0.75, r * 0.45); x.closePath(); x.fill(); x.beginPath(); x.arc(0, r * 0.62, r * 0.17, 0, 7); x.fill(); x.beginPath(); x.arc(0, -r * 0.88, r * 0.12, 0, 7); x.stroke(); }
  if (kind === 'cane') { x.lineWidth = r * 0.36; x.rotate(0.35); x.beginPath(); x.moveTo(0, r); x.lineTo(0, -r * 0.4); x.arc(r * 0.4, -r * 0.4, r * 0.4, Math.PI, 0); x.stroke(); }
}
/** One tile of printed paper. A picture supplied under that paper's file name replaces the drawing as soon as it has loaded. */
export const paperTexture = (i) => memo(`paper${i}`, () => {
  const p = PAPERS[i], t = canvasTexture(1024, 1024, (x, W) => {
    x.fillStyle = p.base; x.fillRect(0, 0, W, W); x.fillStyle = x.strokeStyle = p.ink;
    const wrapAt = (cx, cy, r, fn) => { for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { if (cx + ox < -r || cx + ox > W + r || cy + oy < -r || cy + oy > W + r) continue; x.save(); x.translate(cx + ox, cy + oy); fn(); x.restore(); } };
    if (p.motif === 'stripe') { for (let k = -4; k < 9; k++) { x.save(); x.translate(k * 256, 0); x.transform(1, 0, -1, 1, 0, 0); x.fillRect(0, 0, 72, W); x.globalAlpha = 0.55; x.fillRect(120, 0, 20, W); x.restore(); } for (let k = 0; k < 16; k++) { x.globalAlpha = 0.6; wrapAt((k % 4) * 256 + 200 - Math.floor(k / 4) * 256, Math.floor(k / 4) * 256 + 0, 30, () => { x.rotate(0.3); motif(x, 'star', 20); }); } }
    else for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {                       // a half-drop repeat, like real printed rolls
      const cx = a * 256 + 128, cy = b * 256 + (a % 2 ? 128 : 0) + 64, turn = (((a * 7 + b * 3) % 5) - 2) * 0.13; wrapAt(cx, cy, 110, () => { x.rotate(turn); motif(x, p.motif, 74); }); x.globalAlpha = 0.75;
      wrapAt(cx, cy + 128, 30, () => { x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill(); for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(Math.cos(k * 1.571) * 30, Math.sin(k * 1.571) * 30, 5, 0, 7); x.fill(); } }); x.globalAlpha = 1;
    }
    x.globalAlpha = 0.05; for (let k = 0; k < 900; k++) { x.fillStyle = k % 2 ? '#fff' : '#000'; x.fillRect((k * 377.7) % W, (k * 211.3) % W, 3 + (k % 40), 1.5); } x.globalAlpha = 1;
  }, { repeat: [1, 1] });
  if (typeof __PAPER_FILES__ !== 'undefined' && __PAPER_FILES__.includes(`${p.file}.webp`)) fetch(`${import.meta.env.BASE_URL}assets/textures/wrapping/${p.file}.webp`).then((r) => r.blob()).then(createImageBitmap).then((im) => { t.image.getContext('2d').drawImage(im, 0, 0, 1024, 1024); t.needsUpdate = true; }).catch(() => {});
  return t;
});
const fibre = () => memo('fibre', () => canvasTexture(256, 256, (x, w) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, w); for (let i = 0; i < 700; i++) { const v = 170 + ((i * 53) % 80); x.strokeStyle = `rgb(${v},${v},${v})`; x.globalAlpha = 0.4; x.beginPath(); const a = (i * 97.3) % w, b = (i * 61.7) % w; x.moveTo(a, b); x.lineTo(a + ((i * 13) % 18) - 9, b + ((i * 7) % 18) - 9); x.stroke(); } }, { repeat: [2, 2], srgb: false }));
/** Wrapping paper as a folded sheet: print outside, warm unprinted stock inside. Flat shading keeps every crease a crease. */
export const paperFront = (i) => memo(`pf${i}`, () => new THREE.MeshStandardMaterial({ map: paperTexture(i), roughnessMap: fibre(), roughness: 0.78, envMapIntensity: 0.55, flatShading: true, side: THREE.FrontSide }));
export const paperReverse = () => memo('prev', () => new THREE.MeshStandardMaterial({ color: '#eee2c9', roughnessMap: fibre(), roughness: 1, envMapIntensity: 0.4, flatShading: true, side: THREE.BackSide }));
export const smoothFront = (i) => memo(`ps${i}`, () => { const m = paperFront(i).clone(); m.flatShading = false; return m; });
export const smoothReverse = () => memo('psr', () => { const m = paperReverse().clone(); m.flatShading = false; return m; });
export const paperEdge = () => memo('pedge', () => new THREE.LineBasicMaterial({ color: '#f3e8d2', transparent: true, opacity: 0.75 }));
export const paperMat = (i) => memo(`pm${i}`, () => new THREE.MeshStandardMaterial({ map: paperTexture(i), roughness: 0.62, side: THREE.DoubleSide }));
export const paperBack = () => memo('pback', () => new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9, side: THREE.BackSide }));
export const ribbonMat = (i) => memo(`rm${i}`, () => new THREE.MeshStandardMaterial({ color: PAPERS[i].ribbon, roughness: 0.66, envMapIntensity: 0.6, side: THREE.DoubleSide }));
export const softDot = () => memo('dot', () => canvasTexture(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
/** Additive halo: cheap bloom. */
export function halo(parent, color, size, pos, opacity = 0.5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.position.set(...pos); parent.add(s); return s;
}
export function blob(parent, r, opacity = 0.42) {
  const m = new THREE.Mesh(memo('blobg', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: softDot(), color: '#1a0d06', transparent: true, opacity, depthWrite: false }));
  m.scale.setScalar(r * 2); m.renderOrder = 1; parent.add(m); return m;
}
/** Cartoon eyes: flattened white, coloured iris, glint, and a heavy lid that carries the mood. */
export function eyes(parent, y, z, gap, r, angry = 0, { lid, iris = '#c98a2b' } = {}) {
  for (const s of [-1, 1]) {
    const e = group(parent, s * gap, y, z); e.scale.z = 0.8; put(e, geo.ball(r, 3), 'white');
    put(e, geo.ball(r * 0.62, 2), iris, [-s * r * 0.1, -r * 0.04, r * 0.52], [0, 0, 0], [1, 1, 0.92]); put(e, geo.ball(r * 0.38, 2), 'black', [-s * r * 0.13, -r * 0.04, r * 0.84], [0, 0, 0], [1, 1, 0.8]); put(e, geo.ball(r * 0.13, 1), glow('#fff6e0', 0.9), [-s * r * 0.13 + r * 0.16, r * 0.16, r * 1.08]);
    if (lid) put(e, memo('eyelid', () => new THREE.SphereGeometry(1.1, 14, 5, 0, Math.PI * 2, 0, 1.25)), mat(lid, { side: THREE.DoubleSide }), [0, 0, 0], [0.3, 0, s * angry * 0.8], r);
    if (angry) put(e, geo.slab([[-1.25 * r, 0], [1.1 * r, 0.12 * r], [1.2 * r, 0.5 * r], [-1.0 * r, 0.62 * r]].map(([x, q]) => [+(s * x).toFixed(3), +q.toFixed(3)])[s > 0 ? 'slice' : 'reverse'](), r * 0.4, r * 0.08), 'black', [0, r * 0.82, r * 0.62], [0, 0, s * angry * 0.8]);
  }
}
