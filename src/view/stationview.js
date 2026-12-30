// The wrapping itself. Four paper strips bend along their length (no cloth simulation): each vertex row follows a path whose
// direction is blended from "lying open" to "up the side and over the top". Fully covered, it swaps for a clean parcel.
import * as THREE from 'three';
import { geo, put, group, paperMat, ribbonMat, paperTexture, shadows, blob } from './kit.js';
import { bowModel } from './props.js';
import { STATIONS, CHUTE } from '../config/layout.js';
import { FLAPS } from '../sim/shift.js';
import { clamp, lerp, smooth, easeOutBack, damp } from '../core/util.js';

const ROWS = 16;
const back = new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.92, side: THREE.BackSide });
const front = [0, 1, 2, 3, 4].map(() => null);
const frontMat = (i) => (front[i] ??= new THREE.MeshStandardMaterial({ map: paperTexture(i), roughness: 0.62, side: THREE.FrontSide }));
const boxMat = (i) => paperMat(i);

class Flap {
  constructor(parent, side) {
    this.side = side; this.lat = side === 'L' || side === 'R';
    const n = (ROWS + 1) * 2, g = this.g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (let i = 0; i < ROWS; i++) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    g.setIndex(idx);
    this.root = group(parent); this.root.rotation.y = { L: Math.PI, R: 0, F: -Math.PI / 2, B: Math.PI / 2 }[side];   // local +x points outward
    this.a = new THREE.Mesh(g, frontMat(0)); this.b = new THREE.Mesh(g, back); this.a.castShadow = true; this.a.receiveShadow = this.b.receiveShadow = true; this.a.frustumCulled = this.b.frustumCulled = false;
    this.root.add(this.a, this.b);
  }
  shape(dim, t, unroll, wob) {
    const { w, h, d } = dim, half = (this.lat ? w : d) / 2, wide = this.lat ? d : w, over = this.lat ? half + 0.05 : half * 0.86, out = this.lat ? 0.004 : 0.018, top = this.lat ? (this.side === 'L' ? 0.006 : 0.014) : 0.024;
    const len = (h + top + over) * unroll, p = this.g.attributes.position, uv = this.g.attributes.uv, ds = len / ROWS;
    let x = half + out, y = 0.012;
    for (let i = 0; i <= ROWS; i++) {
      const s = i * ds, q = s / (h + over), taper = this.lat ? 1 : 1 - 0.42 * clamp((s - h * 0.9) / (over + 0.1), 0, 1);
      const hw = (wide / 2) * taper + (this.lat ? 0.004 : 0.012);
      p.setXYZ(i * 2, x, y, -hw); p.setXYZ(i * 2 + 1, x, y, hw); uv.setXY(i * 2, s * 1.05, 0.5 - hw); uv.setXY(i * 2 + 1, s * 1.05, 0.5 + hw);
      const rest = 0.16 + q * 0.75 + Math.sin(q * 3 + wob) * 0.035;                                             // paper wants to curl
      const bend = clamp((s + ds / 2 - (h + top)) / 0.04 + 0.5, 0, 1), goal = Math.PI / 2 + bend * (Math.PI / 2);  // up the side, then over
      const k = smooth(clamp(t * 1.75 - q * 0.75, 0, 1)), a = lerp(rest, goal, k);
      x += Math.cos(a) * ds; y += Math.sin(a) * ds;
    }
    p.needsUpdate = uv.needsUpdate = true; this.g.computeVertexNormals();
  }
}
export class StationView {
  constructor(scene, i) {
    this.i = i; this.root = group(scene, STATIONS[i].x, 0.03, STATIONS[i].z);
    this.sheet = group(this.root); this.flaps = Object.fromEntries(FLAPS.map((s) => [s, new Flap(this.sheet, s)]));
    this.base = put(this.sheet, new THREE.PlaneGeometry(1, 1), back.clone(), [0, 0.008, 0], [-Math.PI / 2, 0, 0]); this.base.material.side = THREE.DoubleSide; this.base.receiveShadow = true;
    this.pkg = group(this.root); this.dim = { w: 0.9, h: 0.8, d: 0.8 }; this.open = 0; this.wrapped = false; this.t = i * 3; this.drag = null; this.hold = { side: null, t: 0, tape: 0 }; this.pop = 0; this.shiver = 0;
    this.blob = blob(this.pkg, 0.8, 0.5);
    this.guides = this.makeGuides(); this.sheet.visible = this.pkg.visible = false;
  }
  makeGuides() {
    const g = group(this.root), shape = new THREE.Shape([[-0.2, -0.05], [0.03, -0.05], [0.03, -0.14], [0.2, 0], [0.03, 0.14], [0.03, 0.05], [-0.2, 0.05]].map((p) => new THREE.Vector2(...p)));
    const sg = new THREE.ShapeGeometry(shape), arrows = {};
    for (const s of FLAPS) { const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#e07a2c', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, { L: 0, R: Math.PI, F: Math.PI / 2, B: -Math.PI / 2 }[s], 0); m.renderOrder = 5; g.add(m); arrows[s] = m; }
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.17), new THREE.MeshBasicMaterial({ color: '#fff2cf', transparent: true, opacity: 0, depthTest: false, depthWrite: false })); tape.rotation.x = -Math.PI / 2; tape.renderOrder = 5; g.add(tape);
    return { g, arrows, tape };
  }
  /** Called when a present lands: sizes the paper from the present's own bounds. */
  begin(size, pattern) {
    this.dim = { w: clamp(size.x * 1.02, 0.66, 1.16), h: clamp(size.y * 1.0, 0.5, 0.98), d: clamp(size.z * 1.02, 0.62, 1.05) };
    this.pattern = pattern; this.open = 0; this.wrapped = false; this.pop = 0; this.drag = null;
    for (const f of Object.values(this.flaps)) f.a.material = frontMat(pattern);
    this.base.scale.set(this.dim.w + 0.03, this.dim.d + 0.03, 1);
    this.build();
  }
  build() {
    const { w, h, d } = this.dim, p = this.pattern;
    for (const c of [...this.pkg.children]) if (c !== this.blob) c.removeFromParent();
    const box = this.box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.045, d + 0.05), boxMat(p)); box.position.y = (h + 0.045) / 2 + 0.005;
    const uv = box.geometry.attributes.uv, n = box.geometry.attributes.normal; for (let i = 0; i < uv.count; i++) { const up = Math.abs(n.getY(i)) > 0.5, side = Math.abs(n.getX(i)) > 0.5; uv.setXY(i, uv.getX(i) * (side ? d : w) * 1.05, uv.getY(i) * (up ? d : h) * 1.05); }
    this.pkg.add(box);
    // fold creases on the ends sell it as paper rather than a box
    const crease = new THREE.MeshStandardMaterial({ color: '#000', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    for (const s of [-1, 1]) { const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, h, 0, w / 2, h, 0, 0, h * 0.42, 0], 3)), crease); tri.position.z = s * (d / 2 + 0.029); this.pkg.add(tri); }
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#f6ead0', transparent: true, opacity: 0.78, roughness: 0.25 });
    this.tapes = [0, 1].map((i) => { const g = group(this.pkg, -(w * 0.44), h + 0.056, i ? d * 0.22 : 0); put(g, new THREE.BoxGeometry(w * 0.88, 0.012, 0.13).translate(w * 0.44, 0, 0), tapeMat); g.visible = false; return g; });
    const r = ribbonMat(p); this.ribbons = [[w + 0.07, h + 0.065, 0.12], [0.12, h + 0.066, d + 0.07]].map((q) => { const m = put(this.pkg, new THREE.BoxGeometry(...q), r, [0, (h + 0.06) / 2 + 0.004, 0]); m.visible = false; return m; });
    this.bow = bowModel(p, 1.15); this.bow.position.y = h + 0.05; this.bow.visible = false; this.pkg.add(this.bow);
    shadows(this.pkg); this.blob.castShadow = this.blob.receiveShadow = false; this.blob.position.y = 0.004; this.blob.scale.setScalar(Math.max(w, d) * 1.7);
  }
  /** Packs the present down so nothing pokes through the paper. */
  squeeze(size) { const { w, h, d } = this.dim, k = this.cover ?? 0; return [lerp(1, Math.min(1, (w * 0.96) / size.x), k), lerp(1, Math.min(1, (h * 0.96) / size.y), k), lerp(1, Math.min(1, (d * 0.96) / size.z), k)]; }
  /** Detaches the finished parcel so it can fly off while the station is already free. */
  release() { const p = this.pkg; this.pkg = group(this.root); this.blob.removeFromParent(); this.pkg.add(this.blob); this.pkg.visible = false; this.sheet.visible = false; this.wrapped = false; this.drag = null; return p; }
  update(dt, st, stage, hint, clicky) {
    this.t += dt; const g = st.gift, on = !!g && !g.tween, h = this.hold;
    this.open = clamp(this.open + (on ? dt / 0.28 : -dt / 0.12), 0, 1);
    const T = {}; let min = 1, sum = 0;
    for (const s of FLAPS) { const f = st.flaps[s]; T[s] = f.on ? Math.max(smooth(f.t), h.side === s ? 0 : 0) : Math.max(f.t, h.side === s || (h.both && h.both === s) ? h.t : 0); min = Math.min(min, f.on ? f.t : 0); sum += T[s]; }
    this.cover = clamp(sum / 2, 0, 1);
    const full = on && min >= 0.97;
    if (full && !this.wrapped) { this.wrapped = true; this.pop = 1; }
    if (!full) this.wrapped = false;
    this.sheet.visible = !!g && this.open > 0.02 && !this.wrapped; this.pkg.visible = !!g && this.wrapped;
    if (this.sheet.visible) { const u = 0.15 + 0.85 * easeOutBack(this.open, 0.9); for (const s of FLAPS) this.flaps[s].shape(this.dim, T[s], u, this.t * 2 + s.charCodeAt(0)); this.sheet.position.x = st.block > 0 ? Math.sin(this.t * 60) * 0.03 * st.block : 0; }
    if (this.pkg.visible) {
      const n = st.tapes, k = st.taping ? st.tapeT : h.tape;
      this.tapes.forEach((m, i) => { const v = i < n ? 1 : i === n && stage === 'tape' ? k : 0; m.visible = v > 0.01; m.scale.x = Math.max(0.01, v); });
      const b = st.bowed ? 1 : st.bowing ? st.bowT : 0;
      this.ribbons[0].visible = b > 0; this.ribbons[1].visible = b > 0.15; this.ribbons[0].scale.x = clamp(b * 3, 0.01, 1); this.ribbons[1].scale.z = clamp(b * 3 - 0.4, 0.01, 1);
      this.bow.visible = b > 0.3; this.bow.scale.setScalar(1.15 * Math.max(0.01, easeOutBack(clamp((b - 0.3) / 0.7, 0, 1), 3)));
      this.pop = Math.max(0, this.pop - dt * 3.2);
      // muffled objections from inside
      this.shiver -= dt; if (this.shiver < -2.2 - (g.uid % 5) * 0.4) this.shiver = 0.45;
      const q = Math.sin(this.pop * Math.PI) * 0.16, w = this.shiver > 0 && !this.drag ? Math.sin(this.t * 38) * 0.03 : 0;
      this.pkg.scale.set(1 + q, 1 - q * 1.2, 1 + q); this.pkg.rotation.set(0, w, w * 0.6);
      const goal = this.drag || { x: 0, z: 0, y: 0 }; this.pkg.position.x = damp(this.pkg.position.x, goal.x, 26, dt); this.pkg.position.z = damp(this.pkg.position.z, goal.z, 26, dt); this.pkg.position.y = damp(this.pkg.position.y, goal.y, 18, dt);
      this.blob.position.y = 0.004 - this.pkg.position.y;
    }
    // guides: which way to pull next
    const { arrows, tape } = this.guides, D = this.dim, ph = (this.t * 1.1) % 1, show = on && g.secured && st.block <= 0 && !clicky;
    for (const s of FLAPS) { const m = arrows[s], able = show && h.side === null && !st.flaps[s].on && (stage === 'sides' ? s === 'L' || s === 'R' : stage === 'ends' && (s === 'F' || s === 'B')); m.material.opacity = damp(m.material.opacity, able ? hint * Math.sin(ph * Math.PI) : 0, 14, dt); m.visible = m.material.opacity > 0.02; const r = (s === 'L' || s === 'R' ? D.w : D.d) / 2 + 0.5 - ph * 0.42; m.position.set(s === 'L' ? -r : s === 'R' ? r : 0, 0.42 + ph * 0.28, s === 'F' ? r : s === 'B' ? -r : 0); }
    const wantTape = show && stage === 'tape' && !st.taping && h.tape < 0.02; tape.material.opacity = damp(tape.material.opacity, wantTape ? hint * (0.4 + 0.3 * Math.sin(this.t * 6)) : 0, 12, dt); tape.visible = tape.material.opacity > 0.02; tape.scale.x = D.w * 0.9; tape.position.set(0, D.h + 0.07, st.tapes ? D.d * 0.22 : 0);
  }
}
/** A finished parcel's last journey. */
export class Flight {
  constructor(scene, pkg, done) { pkg.updateMatrixWorld(); const p = new THREE.Vector3(); pkg.getWorldPosition(p); scene.add(pkg); pkg.position.copy(p); this.pkg = pkg; this.from = p; this.t = 0; this.done = done; }
  update(dt) {
    this.t += dt; const a = clamp(this.t / 0.42, 0, 1), p = this.pkg;
    if (a < 1) { p.position.set(lerp(this.from.x, CHUTE.x - 0.2, a), lerp(this.from.y, 0.12, a) + Math.sin(a * Math.PI) * 0.9, lerp(this.from.z, CHUTE.z, a)); p.rotation.set(0, a * 0.6, -Math.sin(a * Math.PI) * 0.35); return false; }
    const b = clamp((this.t - 0.42) / 0.5, 0, 1), s = b < 0.2 ? 1 - Math.sin((b / 0.2) * Math.PI) * 0.18 : 1;
    p.scale.set(1 / Math.sqrt(s) , s, 1 / Math.sqrt(s)); p.position.set(CHUTE.x - 0.2 + b * b * 2.4, 0.12 - b * b * 1.9, CHUTE.z); p.rotation.set(0, 0.6, -0.2 - b * 0.7);
    if (b >= 1) { p.removeFromParent(); this.done?.(); return true; }
    return false;
  }
}
