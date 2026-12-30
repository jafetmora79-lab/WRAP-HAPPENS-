// Turns a simulated Gift into something with a personality. Works the same for GLBs and procedural models: all motion is applied
// to parent groups, so swapping a model never touches behaviour.
import * as THREE from 'three';
import { geo, put, group, mat, shadows, blob, halo, canvasTexture, softDot } from './kit.js';
import { instance, hasModel } from './assets.js';
import { buildGift } from './giftmodels.js';
import { TOOL_MODEL } from './props.js';
import { S } from '../sim/gift.js';
import { clamp, damp, easeOutBack } from '../core/util.js';

const iceMat = new THREE.MeshPhysicalMaterial({ color: '#bfe8f7', transparent: true, opacity: 0.5, roughness: 0.15, metalness: 0, flatShading: true, side: THREE.DoubleSide });
const zTex = () => (zTex.t ??= canvasTexture(64, 64, (x) => { x.font = '900 52px Georgia'; x.textAlign = 'center'; x.lineWidth = 9; x.strokeStyle = '#3a2c55'; x.strokeText('Z', 32, 50); x.fillStyle = '#efe9ff'; x.fillText('Z', 32, 50); }));
const TREATS = ['fish', 'bread', 'cookie'];

export function makeModel(def) {
  const m = def.model && hasModel(def.model) ? instance(def.model) : null;
  return m ? { ...m, glb: true } : { ...buildGift(def.id), glb: false };
}
export class GiftView {
  constructor(scene, gift) {
    this.g = gift; this.t = Math.random() * 9; this.scene = scene;
    this.root = group(scene); this.shadow = blob(scene, 0.55, 0.45);
    this.pivot = group(this.root); this.body = group(this.pivot); this.acc = group(this.body);
    this.anchor = new THREE.Vector3(); this.squash = 0; this.hit = 0; this.lunge = 0; this.held = 0; this.applied = {}; this.spark = [];
    this.setModel(); this.setMods();
  }
  get base() { return this.g.def.size * (this.g.has('giant') ? 1.26 : 1); }
  setModel() {
    this.model?.root.removeFromParent();
    this.model = makeModel(this.g.def); this.body.add(this.model.root);
    this.size = this.model.size.clone().multiplyScalar(this.base);
    if (this.g.has('golden')) this.model.root.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color?.lerp(new THREE.Color('#ffc53d'), 0.62); m.material.metalness = 0.55; m.material.roughness = 0.38; m.material.emissive = new THREE.Color('#7a4a00'); m.material.emissiveIntensity = 0.45; m.material.emissiveMap = null; } });
  }
  setMods() {
    const g = this.g, s = this.model.size;
    if (g.has('frozen')) { this.ice = put(this.body, geo.box(1, 1, 1, 0.12), iceMat, [0, s.y / 2, 0], [0, 0.1, 0], [s.x * 1.15, s.y * 1.12, s.z * 1.2]); this.ice.renderOrder = 3; }
    if (g.has('golden')) for (let i = 0; i < 5; i++) this.spark.push(halo(this.body, '#ffe08a', 0.2, [Math.cos(i * 1.26) * 0.5, 0.2 + (i % 3) * 0.3, Math.sin(i * 1.26) * 0.45], 0.9));
    if (g.has('sleepy')) { this.zs = [0, 1, 2].map(() => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex(), transparent: true, depthWrite: false })); this.root.add(q); return q; }); }
    if (g.has('hyper')) { this.hyper = put(this.body, geo.torus(0.5, 0.035, 5, 16), 'red', [0, s.y * 0.8, 0], [Math.PI / 2 + 0.12, 0, 0], [s.x * 0.86, s.z * 0.86, 1.3]); for (const q of [-1, 1]) put(this.body, geo.box(0.05, 0.03, 0.26, 0), 'red', [q * 0.05, s.y * 0.78, -s.z * 0.55], [0.5, q * 0.4, 0]); }
    if (g.has('express')) { const c = document.createElement('canvas'); c.width = c.height = 128; this.exC = c.getContext('2d'); this.exT = new THREE.CanvasTexture(c); this.exT.colorSpace = THREE.SRGBColorSpace; this.ex = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.exT, transparent: true, depthTest: false })); this.ex.scale.setScalar(0.46); this.ex.renderOrder = 8; this.root.add(this.ex); }
  }
  drawExpress() {
    const v = this.g.expressT, n = v === null ? 1 : Math.ceil(v); if (n === this.exN) return; this.exN = n;
    const x = this.exC, k = v === null ? 1 : v / 24; x.clearRect(0, 0, 128, 128); x.fillStyle = v === 0 ? '#6d6259' : '#f6ead2'; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill(); x.lineWidth = 13; x.strokeStyle = k < 0.35 ? '#c22f26' : '#2f7a4a'; x.beginPath(); x.arc(64, 64, 52, -1.57, -1.57 + 6.283 * k); x.stroke(); x.fillStyle = v === 0 ? '#e8dcc6' : '#8c2622'; x.font = '900 44px "Alegreya Sans"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v === 0 ? 'late' : v === null ? 'go' : n, 64, 67); this.exT.needsUpdate = true;
  }
  /** Straps, pads, mittens, covers, treats: added the moment the tool is used and popped into place. */
  apply(tool) {
    const s = this.model.size, at = this.model.attach || {}, n = this.g.uses, add = (o, from) => { shadows(o); this.acc.add(o); (this.anims ??= []).push({ o, t: 0, s: o.scale.clone(), from }); };
    if (tool === 'strap') {
      const strap = mat('leather'), a = group(null, 0, s.y / 2, 0), b = group(null, 0, s.y / 2, 0);
      const w = Math.min(s.x, 0.95), belt = (g, r, dx, z) => put(g, geo.torus(0.5, 0.034, 4, 18), strap, [0, 0, 0], [0, r, 0], [dx * 1.03, s.y * 1.05, z]);
      belt(a, 0, w, 3); belt(b, Math.PI / 2, s.z * 1.04, 3);
      put(a, geo.box(0.17, 0.05, 0.17, 0.015), 'brass', [0, s.y * 0.54, 0]); add(a, 1.8); add(b, 1.6);
    } else if (tool === 'pad') {
      const spots = at.pads || [[0, 0.95, 0], [-0.45, 0.6, 0.1], [0.45, 0.6, 0.1]], k = at.padSize || 0.24, two = this.g.usesNeeded > 1;
      spots.forEach(([x, y, z], i) => { if (two && i !== n) return; const p = group(null, x * s.x, y * s.y, z * s.z); if (two) { put(p, geo.ball(0.5, 1), 'red', [0, 0.05, 0.03], [0, 0, 0], [1.05, 1.15, 0.85]); put(p, geo.ball(0.24, 1), 'red', [x > 0 ? -0.42 : 0.42, -0.02, 0.05]); put(p, geo.cyl(0.4, 0.4, 0.24, 9), 'cream', [0, -0.5, 0]); } else { put(p, geo.box(1, 0.8, 1, 0.24), 'foam'); put(p, geo.box(1.04, 0.16, 1.04, 0.03), 'red', [0, -0.1, 0]); } p.scale.setScalar(k); p.rotation.z = -x * 1.2; add(p, 2); });
    } else if (tool === 'band') {
      const b = group(null, 0, 0.3, 0); put(b, geo.torus(0.5, 0.045, 5, 16), 'rubber', [0, 0, 0.05], [0, Math.PI / 2, 0], [0.72, 0.64, 2.4]); put(b, geo.torus(0.5, 0.04, 5, 16), '#c94f4f', [-0.12, 0, 0.05], [0, Math.PI / 2, 0], [0.72, 0.62, 2]); add(b, 2.2);
    } else if (tool === 'shield') {
      const c = group(null, 0, 0, 0); put(c, geo.box(0.98, 0.36, 0.44, 0.04), 'iron', [0, 0.2, 0]); put(c, geo.box(1.0, 0.07, 0.46, 0.01), 'gold', [0, 0.28, 0]); for (const x of [-0.36, -0.12, 0.12, 0.36]) put(c, geo.ball(0.028), 'brass', [x, 0.1, 0.23]); add(c, 1.8);
    } else if (TREATS.includes(tool)) {
      const [x, y, z] = at.treat || [0, 0, 0.75], o = TOOL_MODEL[tool](); o.position.set(x * s.x, y * s.y, z * s.z + 0.06); o.scale.setScalar(0.78); o.rotation.y = 0.35; this.treat = o; add(o, 0.2);
    }
  }
  clearAcc() { this.acc.clear(); this.treat = null; this.anims = []; }
  /** Where a carried object should hang (the goose's beak, the magnet's poles). */
  mouth(out) { const s = this.model.size, m = this.model.attach?.mouth || (this.g.id === 'magnet' ? [0.55, 0.05, 0.4] : [0, 0.6, 0.6]); return this.body.localToWorld(out.set(m[0] * s.x, m[1] * s.y, m[2] * s.z)); }
  react(k = 1) { this.hit = k; }
  update(dt, squeeze, cam) {
    const g = this.g, p = g.pose, t = (this.t += dt), root = this.root, pv = this.pivot, b = this.body, id = g.id, loose = !g.secured, frozen = g.thaw > 0;
    root.position.set(g.x, g.y, g.z); root.rotation.y = g.rot;
    const held = g.state === S.HELD; this.held = damp(this.held, held ? 1 : 0, 16, dt);
    let sx = 1, sy = 1, rx = 0, rz = 0, py = this.held * 0.55, px = 0;
    // shared: squash on landing, stretch in the air
    if (g.tween) { const v = Math.cos(g.tween.t * Math.PI); if (g.tween.h > 0.3) { sy += Math.abs(v) * 0.16; sx -= Math.abs(v) * 0.08; } this.air = g.tween.h > 0.2; } else if (this.air) { this.air = false; this.squash = 1; }
    this.squash = Math.max(0, this.squash - dt * 4.5); const q = Math.sin(this.squash * Math.PI) * 0.2; sy -= q; sx += q * 0.7;
    this.hit = Math.max(0, this.hit - dt * 2.6); if (this.hit > 0) { rz += Math.sin(t * 34) * 0.16 * this.hit; sy -= 0.07 * this.hit; }
    const breathe = Math.sin(t * (loose ? 4 : 2.1)) * 0.014; sy += breathe; sx -= breathe * 0.6;
    if (!frozen) {
      const a = p.alert, walk = p.moving && !g.tween && loose;
      if (id === 'frog') { sy -= a * 0.22; sx += a * 0.13; }
      if (id === 'cat') { rz += loose ? Math.sin(t * 44) * (0.012 + a * 0.05) : Math.sin(t * 1.6) * 0.03; rx += a * -0.13; sy -= a * 0.08; }
      if (id === 'crab') { rx -= a * 0.32; py += a * 0.08 + (walk ? Math.abs(Math.sin(t * 16)) * 0.04 : 0); rz += walk ? Math.sin(t * 16) * 0.1 : a * Math.sin(t * 36) * 0.05; if (loose && !walk) rz += Math.sin(t * 3) * 0.03; }
      if (id === 'goose') { const w = this.model.walk; if (w) { w.timeScale = walk ? 1.7 * g.speed : 0; } else rz += walk ? Math.sin(t * 12) * 0.14 : 0; rx += loose && !walk ? Math.sin(t * 2) * 0.04 + a * 0.14 : 0; }
      if (id === 'raccoon') { rz += walk ? Math.sin(t * 13) * 0.13 : loose ? Math.sin(t * 7) * 0.025 : 0; rx += a * 0.2 + a * Math.sin(t * 24) * 0.07; py += walk ? Math.abs(Math.sin(t * 13)) * 0.06 : 0; }
      if (id === 'hedgehog') { const k = p.spikes; sx += k * 0.2; sy += k * 0.13; rz += k * Math.sin(t * 55) * 0.05 + (loose ? Math.sin(t * 26) * 0.012 : 0); }
      if (id === 'pufferfish') { py += loose ? 0.07 + Math.sin(t * 3) * 0.04 : 0; rz += Math.sin(t * 3.3) * 0.06 + a * Math.sin(t * 46) * 0.1; }
      if (this.lunge > 0) {                                               // the cat has had enough of you
        this.lunge = Math.max(0, this.lunge - dt * 1.05); const k = 1 - this.lunge, j = Math.sin(clamp(k * 1.15, 0, 1) * Math.PI) ** 0.7; root.position.lerp(cam, j * 0.62); root.position.y -= j * 0.25; root.rotation.y = 0; rx -= j * 0.35; sx += j * 0.1; root.position.z = Math.min(root.position.z, cam.z - 1.1);
      }
    }
    if (held && loose && !frozen) { rz += Math.sin(t * 22) * 0.13; rx += Math.sin(t * 17) * 0.09; }
    this.model.mixer?.update(dt);
    this.model.anim?.({ ...p, alert: frozen ? 0 : p.alert }, frozen ? 0 : t, frozen ? 0 : dt, g);
    const grow = 1 + p.inflate, sc = this.base * grow, z = squeeze || [1, 1, 1];
    pv.position.set(px, py, 0); pv.rotation.set(rx, 0, rz); pv.scale.set(sx * z[0], sy * z[1], sx * z[2]); b.scale.setScalar(sc);
    // accessories settling in
    if (this.anims) { for (const a of this.anims) { a.t = Math.min(1, a.t + dt * 3.4); const k = easeOutBack(a.t, 1.4); a.o.scale.copy(a.s).multiplyScalar(a.from + (1 - a.from) * k); } this.anims = this.anims.filter((a) => a.t < 1); }
    if (this.ice) { const k = g.thaw / 3; this.ice.visible = g.thaw > 0; const s = this.model.size; this.ice.scale.set(s.x * (1.02 + 0.13 * k), s.y * 1.12 * (0.45 + 0.55 * k), s.z * (1.02 + 0.18 * k)); this.ice.position.y = (s.y * (0.45 + 0.55 * k) * 1.12) / 2; }
    this.spark.forEach((q, i) => { const k = Math.max(0, Math.sin(t * 3 + i * 1.9)); q.scale.setScalar(0.05 + 0.24 * k); });
    this.zs?.forEach((q, i) => { const k = (t * 0.4 + i / 3) % 1; q.position.set(0.25 + k * 0.35, this.size.y + 0.05 + k * 0.6, 0); q.scale.setScalar(0.12 + k * 0.16); q.material.opacity = Math.sin(k * Math.PI); });
    if (this.ex) { this.drawExpress(); this.ex.position.set(-this.size.x * 0.45, this.size.y + 0.22, 0.2); }
    // contact shadow
    const lift = g.y + py + root.position.y - g.y, on = g.x > -6.4; this.shadow.visible = on && !squeeze; const tx = g.tween && g.tween.h > 0.3 ? 1 : 0;
    this.shadow.position.set(root.position.x, (g.x < -3.3 && g.z < -0.2 ? 0.17 : 0.03), root.position.z); this.shadow.scale.setScalar(Math.max(this.size.x, this.size.z) * grow * (1.45 - clamp(lift, 0, 1) * 0.5)); this.shadow.material.opacity = 0.5 - clamp(lift, 0, 1) * 0.22 + tx * 0.05;
    root.visible = g.x > -7.35;
  }
  /** Top of the present in world space, for bubbles and floating text. */
  top(out) { return out.set(this.root.position.x, this.root.position.y + this.held * 0.55 + this.size.y * (1 + this.g.pose.inflate) + 0.12, this.root.position.z); }
  dispose() { this.root.removeFromParent(); this.shadow.removeFromParent(); if (this.g.has('golden')) this.model.root.traverse((m) => m.isMesh && m.material.dispose()); this.exT?.dispose(); }
}
