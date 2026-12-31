// Turns a simulated Gift into something with a personality. Works the same for GLBs and procedural models: all motion is applied
// to parent groups, so swapping a model never touches behaviour.
import * as THREE from 'three';
import { geo, put, group, mat, shadows, blob, halo, canvasTexture, softDot } from './kit.js';
import { instance, hasModel } from './assets.js';
import { buildGift } from './giftmodels.js';
import { TOOL_MODEL } from './props.js';
import { S } from '../sim/gift.js';
import { clamp, damp, easeOutBack } from '../core/util.js';

const GAIT = { cat: 7.5, crab: 15, hedgehog: 17, raccoon: 11 }, ROLL = new THREE.Vector3(), SPIN = new THREE.Quaternion();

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
    this.anchor = new THREE.Vector3(); this.squash = 0; this.hit = 0; this.held = 0; this.lie = 0; this.fitted = [1, 1, 1]; this.fy = 0; this.px = gift.x; this.pz = gift.z; this.spark = [];
    this.setModel(); this.setMods();
  }
  get base() { return this.g.def.size * (this.g.has('giant') ? 1.26 : 1); }
  setModel() {
    this.model?.root.removeFromParent();
    this.model = makeModel(this.g.def); this.body.add(this.model.root);
    this.size = this.model.size.clone().multiplyScalar(this.base); this.reach = (this.model.reach ?? this.model.size).clone().multiplyScalar(this.base); this.reach.ball = (this.model.reach?.ball || 0) * this.base;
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
  apply(tool, region) {
    const s = this.model.size, at = this.model.attach || {}, n = this.g.uses, add = (o, from) => { shadows(o); this.acc.add(o); (this.anims ??= []).push({ o, t: 0, s: o.scale.clone(), from }); };
    if (tool === 'strap') {
      // one strap over the top from side to side, one round the middle with a buckle: both stay clear of the face
      const ball = this.model.attach?.bands === undefined && s.x > 0.9 && s.y > 0.9, a = group(null, 0, s.y / 2, 0), b = group(null, 0, s.y * 0.27, 0), belt = (g, turn, x, y) => { const o = group(g); o.rotation.x = turn; o.scale.set(x, 1, y); put(o, geo.lathe([[0.485, -0.05], [0.515, -0.05], [0.522, -0.04], [0.522, 0.04], [0.515, 0.05], [0.485, 0.05]], 32), 'leather'); for (const q of [-1, 1]) put(o, geo.lathe([[0.519, q * 0.034 - 0.004], [0.526, q * 0.034 - 0.004], [0.526, q * 0.034 + 0.004], [0.519, q * 0.034 + 0.004]], 32), 'cream'); return o; };
      belt(a, Math.PI / 2, Math.min(s.x, 1) * (this.g.id === 'pufferfish' ? 0.84 : 1.03), s.y * 1.04); const W = this.g.id === 'pufferfish' ? 0.8 : ball ? 0.93 : Math.min(s.x, 0.95) * 1.02, D = ball ? s.z * 0.93 : s.z * 1.06; belt(b, 0, W, D);
      const buckle = (g, x, y, z, rx) => { const o = group(g, x, y, z); o.rotation.x = rx; for (const q of [-1, 1]) { put(o, geo.box(0.15, 0.026, 0.03, 0.009), 'brass', [0, q * 0.062, 0]); put(o, geo.box(0.026, 0.15, 0.03, 0.009), 'brass', [q * 0.062, 0, 0]); } put(o, geo.cyl(0.01, 0.01, 0.12, 6), 'gold', [0, 0, 0.012], [0, 0, Math.PI / 2]); }; buckle(a, 0, s.y * 0.545, 0, -Math.PI / 2); buckle(b, 0, 0, D * 0.53, 0); add(a, 1.8); add(b, 1.6);
    } else if (tool === 'pad') {
      // one cushion per sharp region, strapped on where it was put; animals without regions get the full set
      const R = this.g.h.regions, spots = R ? [[...R[region].at, R[region].r]] : (at.pads || [[0, 0.95, 0]]).map((q) => [...q, (at.padSize || 0.24) * 1.05]);
      spots.forEach(([x, y, z, k]) => { const p = group(null, x * s.x, y * s.y, z * s.z); if (this.g.id === 'crab') { put(p, geo.ball(0.5, 1), 'red', [0, 0.05, 0.03], [0, 0, 0], [1.15, 1.25, 0.95]); put(p, geo.ball(0.24, 1), 'red', [x > 0 ? -0.44 : 0.44, -0.02, 0.05]); put(p, geo.cyl(0.42, 0.42, 0.24, 9), 'cream', [0, -0.5, 0]); } else { put(p, geo.box(1.35, 1.1, 1.35, 0.32), 'foam'); put(p, geo.box(1.4, 0.18, 1.4, 0.04), 'red', [0, -0.16, 0]); put(p, geo.box(0.18, 1.14, 1.4, 0.04), 'red', [0, 0, 0]); } p.scale.setScalar(k); p.rotation.z = -x * 0.9; add(p, 2); });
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
  mouth(out) { const beak = this.model.rig?.bones.headfront?.b; if (beak) return beak.getWorldPosition(out); const s = this.model.size, m = this.model.attach?.mouth || (this.g.id === 'magnet' ? [0.55, 0.05, 0.4] : [0, 0.6, 0.6]); return this.body.localToWorld(out.set(m[0] * s.x, m[1] * s.y, m[2] * s.z)); }
  /** World position of a sharp region. */
  region(name, out = new THREE.Vector3()) { const s = this.model.size, a = this.g.h.regions[name].at; return this.body.localToWorld(out.set(a[0] * s.x, a[1] * s.y, a[2] * s.z)); }
  react(k = 1) { this.hit = k; }
  update(dt, fit) {
    const g = this.g, p = g.pose, t = (this.t += dt), root = this.root, pv = this.pivot, b = this.body, id = g.id, loose = !g.secured, frozen = g.thaw > 0, rig = this.model.rig;
    const dx = g.x - this.px, dz = g.z - this.pz, gone = Math.hypot(dx, dz), v = dt > 0 ? Math.min(6, gone / dt) : 0; this.px = g.x; this.pz = g.z; this.v = damp(this.v || 0, v, 14, dt);
    root.position.set(g.x, g.y, g.z); root.rotation.y = this.model.ball ? 0 : g.rot;
    const held = g.state === S.HELD; this.held = damp(this.held, held ? 1 : 0, 16, dt);
    let sx = 1, sy = 1, rx = 0, rz = 0, py = 0;
    // weight: a dip on landing, nothing while it just stands there
    if (g.y > 0.02 && !held) this.air = true; else if (this.air) { this.air = false; this.squash = rig ? 0.5 : 1; }
    this.squash = Math.max(0, this.squash - dt * 4.5); const q = Math.sin(this.squash * Math.PI) * 0.15; sy -= q; sx += q * 0.6;
    this.hit = Math.max(0, this.hit - dt * 2.6); if (this.hit > 0) rz += Math.sin(t * 34) * 0.14 * this.hit;
    if (!frozen) {
      if (this.model.ball) {                                                 // turns exactly as far as it has travelled
        const m = this.model.ball, r = 0.5 * this.base; if (!g.secured && gone > 1e-5 && gone < 0.6 && !held && !(g.x < -3.1)) m.quaternion.premultiply(SPIN.setFromAxisAngle(ROLL.set(dz / gone, 0, -dx / gone), gone / r)); else if (g.secured || held) m.quaternion.slerp(SPIN.identity(), Math.min(1, dt * 6));
      }
      if (id === 'pufferfish') { py += loose && !fit ? 0.05 + Math.sin(t * 3) * 0.03 : 0; rz += Math.sin(t * 3.3) * 0.05 + p.alert * Math.sin(t * 46) * 0.07; }
      if (id === 'hedgehog') rz += p.spikes * Math.sin(t * 55) * 0.04;
      if (id === 'goose') { const w = this.model.walk, r = this.model.run, go = g.anim === 'walk' || g.anim === 'run' || this.v > 0.15 ? 1 : 0, fast = g.anim === 'run' ? 1 : 0; this.gw = damp(this.gw || 0, go, 12, dt); this.gr = damp(this.gr || 0, fast, 8, dt); if (w) { w.timeScale = clamp(this.v * 1.6, 0.5, 2.6); w.setEffectiveWeight(this.gw * (r ? 1 - this.gr : 1)); } if (r) { if (!r.isRunning()) r.play(); r.timeScale = clamp(this.v * 0.8, 0.6, 1.8); r.setEffectiveWeight(this.gw * this.gr); } }
    }
    if (held && !frozen) { rx += clamp(dz / Math.max(dt, 1e-3), -5, 5) * -0.05; rz += clamp(dx / Math.max(dt, 1e-3), -5, 5) * -0.05; if (loose && g.def.family !== 'destructive') rz += Math.sin(t * 22) * (0.05 + p.alert * 0.12); }
    if (!frozen) this.model.mixer?.update(dt);
    if (rig && !frozen) { rig.update(dt, { anim: held && loose ? 'struggle' : g.anim, t, v: this.v, gait: this.v * (GAIT[id] || 8), alert: p.alert, spikes: p.spikes, open: p.open, y: g.y }, !!this.model.mixer); }
    
    this.model.anim?.({ ...p, alert: frozen ? 0 : p.alert }, frozen ? 0 : t, frozen ? 0 : dt, g);
    // settling into paper or a box: squeezed to its walls, and the umbrella lies down
    const grow = 1 + p.inflate, sc = this.base * grow, z = this.fitted, goal = fit?.scale || [1, 1, 1], lie = fit?.lie ? 1 : 0; for (let i = 0; i < 3; i++) z[i] = damp(z[i], goal[i], 18, dt); this.lie = damp(this.lie, lie, 12, dt); this.fy = damp(this.fy, fit?.y || 0, 18, dt); if (rig?.drop) py += rig.drop * this.model.root.scale.y * sc;
    pv.position.set((this.lie * this.size.y * z[1]) / 2, py + this.fy, 0); pv.rotation.set(rx, 0, rz + (this.lie * Math.PI) / 2); pv.scale.set(sx * z[0], sy * z[1], sx * z[2]); b.scale.setScalar(sc);
    this.tuck = damp(this.tuck || 0, fit?.tuck || 0, 16, dt); const ak = 1 - this.tuck * 0.14; this.acc.scale.setScalar(ak); this.acc.position.y = this.model.size.y * 0.5 * (1 - ak);     // straps and cushions are pulled tight by the paper
    // accessories settling in
    if (this.anims) { for (const a of this.anims) { a.t = Math.min(1, a.t + dt * 3.4); const k = easeOutBack(a.t, 1.4); a.o.scale.copy(a.s).multiplyScalar(a.from + (1 - a.from) * k); } this.anims = this.anims.filter((a) => a.t < 1); }
    if (this.ice) { const k = g.thaw / 3; this.ice.visible = g.thaw > 0; const s = this.model.size; this.ice.scale.set(s.x * (1.02 + 0.13 * k), s.y * 1.12 * (0.45 + 0.55 * k), s.z * (1.02 + 0.18 * k)); this.ice.position.y = (s.y * (0.45 + 0.55 * k) * 1.12) / 2; }
    this.spark.forEach((q, i) => { const k = Math.max(0, Math.sin(t * 3 + i * 1.9)); q.scale.setScalar(0.05 + 0.24 * k); });
    this.zs?.forEach((q, i) => { const k = (t * 0.4 + i / 3) % 1; q.position.set(0.25 + k * 0.35, this.size.y + 0.05 + k * 0.6, 0); q.scale.setScalar(0.12 + k * 0.16); q.material.opacity = Math.sin(k * Math.PI); });
    if (this.ex) { this.drawExpress(); this.ex.position.set(-this.size.x * 0.45, this.size.y + 0.22, 0.2); }
    // contact shadow
    const lift = g.y; this.shadow.visible = g.x > -6.6 && !fit;
    this.shadow.position.set(g.x, 0.034, g.z); this.shadow.scale.setScalar(Math.max(this.size.x, this.size.z) * grow * (1.45 - clamp(lift, 0, 1) * 0.5)); this.shadow.material.opacity = 0.5 - clamp(lift, 0, 1) * 0.25;
    root.visible = g.x > -7.35;
  }
  /** Top of the present in world space, for bubbles and floating text. */
  top(out) { return out.set(this.root.position.x, this.root.position.y + this.fy + this.size.y * this.fitted[1] * (1 + this.g.pose.inflate) + 0.12, this.root.position.z); }
  dispose() { this.root.removeFromParent(); this.shadow.removeFromParent(); if (this.g.has('golden')) this.model.root.traverse((m) => m.isMesh && m.material.dispose()); this.exT?.dispose(); }
}
