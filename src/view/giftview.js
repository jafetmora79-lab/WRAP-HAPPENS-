// Turns a simulated Gift into something with a personality. Works the same for GLBs and procedural models: all motion is applied
// to parent groups, so swapping a model never touches behaviour.
import * as THREE from 'three';
import { geo, put, group, mat, shadows, blob, halo, canvasTexture, softDot } from './kit.js';
import { instance, hasModel } from './assets.js';
import { buildGift } from './giftmodels.js';
import { serve, plate } from './food.js';
import { soup, belt, rubber, cosy, boot, mold } from './hug.js';
import { TAPE_HOME } from '../config/layout.js';
import { S } from '../sim/gift.js';
import { clamp, damp, lerp, easeOutBack } from '../core/util.js';

const GAIT = { cat: 7.5, crab: 15, hedgehog: 17, raccoon: 11 }, ROLL = new THREE.Vector3(), SPIN = new THREE.Quaternion();

const iceMat = new THREE.MeshPhysicalMaterial({ color: '#bfe8f7', transparent: true, opacity: 0.5, roughness: 0.15, metalness: 0, flatShading: true, side: THREE.DoubleSide });
const zTex = () => (zTex.t ??= canvasTexture(64, 64, (x) => { x.font = '900 52px Georgia'; x.textAlign = 'center'; x.lineWidth = 9; x.strokeStyle = '#3a2c55'; x.strokeText('Z', 32, 50); x.fillStyle = '#efe9ff'; x.fillText('Z', 32, 50); }));
const boltTex = () => (boltTex.t ??= canvasTexture(64, 96, (x) => { x.beginPath(); [[38, 5], [10, 52], [29, 52], [20, 91], [54, 38], [34, 38], [48, 5]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#4a2408'; x.stroke(); x.fillStyle = '#ffc928'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff3b0'; x.stroke(); }));
// where each belt goes: [axis it runs round, place along it, which way the buckle looks, half width]
const BELTS = { basketball: [['z', -0.02, [0.25, 1, 0]], ['y', 0.27, [0, 0, 1]]], frog: [['z', -0.12, [0, 1, 0], 0.045]], pufferfish: [['z', -0.06, [0.2, 1, 0]], ['y', 0.3, [0, 0, 1]]], umbrella: [['y', 0.6, [0, 0, 1], 0.026], ['y', 0.76, [0, 0, 1], 0.022]], any: [['y', 0.4, [0, 0, 1]]] }, A = new THREE.Vector3();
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
    if (this.g.has('golden')) this.model.root.traverse((m) => { if (m.isMesh && m.material.emissive) { m.material = m.material.clone(); m.material.color?.lerp(new THREE.Color('#ffc53d'), 0.62); m.material.metalness = 0.55; m.material.roughness = 0.38; m.material.emissive = new THREE.Color('#7a4a00'); m.material.emissiveIntensity = 0.45; m.material.emissiveMap = null; } });
  }
  setMods() {
    const g = this.g, s = this.model.size;
    if (g.has('frozen')) { this.ice = put(this.body, geo.box(1, 1, 1, 0.12), iceMat, [0, s.y / 2, 0], [0, 0.1, 0], [s.x * 1.15, s.y * 1.12, s.z * 1.2]); this.ice.renderOrder = 3; }
    if (g.has('golden')) for (let i = 0; i < 5; i++) this.spark.push(halo(this.body, '#ffe08a', 0.2, [Math.cos(i * 1.26) * 0.5, 0.2 + (i % 3) * 0.3, Math.sin(i * 1.26) * 0.45], 0.9));
    if (g.has('sleepy')) { this.zs = [0, 1, 2].map(() => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex(), transparent: true, depthWrite: false })); this.root.add(q); return q; }); }
    if (g.has('hyper')) this.bolts = [0, 1, 2, 3].map((i) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: boltTex(), transparent: true, depthWrite: false, toneMapped: false })); q.userData.i = i; this.root.add(q); return q; });
    if (g.has('express')) { const c = document.createElement('canvas'); c.width = c.height = 128; this.exC = c.getContext('2d'); this.exT = new THREE.CanvasTexture(c); this.exT.colorSpace = THREE.SRGBColorSpace; this.ex = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.exT, transparent: true, depthTest: false })); this.ex.scale.setScalar(0.46); this.ex.renderOrder = 8; this.root.add(this.ex); }
  }
  drawExpress() {
    const v = this.g.expressT, n = v === null ? 1 : Math.ceil(v); if (n === this.exN) return; this.exN = n;
    const x = this.exC, k = v === null ? 1 : v / 24; x.clearRect(0, 0, 128, 128); x.fillStyle = v === 0 ? '#6d6259' : '#f6ead2'; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill(); x.lineWidth = 13; x.strokeStyle = k < 0.35 ? '#c22f26' : '#2f7a4a'; x.beginPath(); x.arc(64, 64, 52, -1.57, -1.57 + 6.283 * k); x.stroke(); x.fillStyle = v === 0 ? '#e8dcc6' : '#8c2622'; x.font = '900 44px "Alegreya Sans"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v === 0 ? 'late' : v === null ? 'go' : n, 64, 67); this.exT.needsUpdate = true;
  }
  /** Every point of the present as it will lie on a mat, with all it is wearing: what the paper has to go round. */
  skin(lie) {
    const k = this.base, s = this.size, F = this.g.pose.fall > 0.5; return soup(this.body, this.body).map(([x, y, z]) => { x *= k; y *= k; z *= k; return lie ? [s.y / 2 - y, x, z] : F ? [x, s.z / 2 - z, y - s.y / 2] : [x, y, z]; });
  }
  /** Belts, cosies, bands, treats: added the moment the tool is used, cut to fit the body they go on, and popped into place. */
  apply(tool, region) {
    const s = this.model.size, at = this.model.attach || {}, add = (o, from, to = this.acc, slide) => { if (!o) return; shadows(o); to.add(o); (this.worn ??= []).push(o); (this.anims ??= []).push({ o, t: 0, s: o.scale.clone(), from, slide, y: o.position.y }); };
    const calm = () => this.model.anim?.({ ...this.g.pose, alert: 0, open: 0, moving: 0, tilt: 0 }, 0, 0, { ...this.g, secured: true, g: this.g });
    if (tool === 'strap' || tool === 'band') {
      const ball = this.model.ball, turned = ball?.quaternion.clone(); ball?.quaternion.identity(); calm(); const cinch = at.cinch; if (cinch) mold(this.model.root, at.hold, (v) => { for (const [y, r] of cinch) { const d = Math.abs(v.y - y * s.y) / 0.085, max = r + Math.max(0, d - 0.35) ** 2 * 0.09, l = Math.hypot(v.x, v.z); if (d < 1 && l > max) { v.x *= max / l; v.z *= max / l; return true; } } return false; }); const tris = soup(this.model.root, at.hold ?? this.body); if (turned) ball.quaternion.copy(turned);
      if (tool === 'band') (at.bands || [-0.27, -0.13, 0.2]).map((x, i) => [x, ['#e2622d', '#3f7f63', '#d9a441'][i]]).forEach(([x, c]) => { const o = rubber(tris, 'x', x * s.x, c, 0.024, at.bandLift); if (o) { o.position.y = 0.012; add(o, 1.5); } });
      else for (const [axis, k, look, half] of at.belts ?? BELTS[this.g.id] ?? BELTS.any) add(belt(tris, axis, axis === 'y' ? k * s.y : k * s[axis], { look, half }), 1.35, at.hold);
    } else if (tool === 'pad' && at.cosies) {
      const c = at.cosies[region]; if (!c) return; const p = group(null, ...c.at), o = cosy(region === 'left' ? 'green' : 'red', { pom: !c.open, open: c.open }); p.add(o); p.scale.set(...c.size); p.rotation.z = c.tilt || 0; this.body.add(p); calm();
      // the wool presses the spikes flat; the rest of the plant is left alone
      const back = new THREE.Matrix4(); p.updateMatrix(); back.copy(p.matrix).invert(); mold(this.model.root, this.body, (v) => { if (region === 'top' ? Math.abs(v.x) > 0.235 : Math.abs(v.x) < 0.205) return false; v.applyMatrix4(back); const r = Math.hypot(v.x, v.z), max = v.y < 0 || v.y > (c.open ? 0.86 : 1.05) ? 9 : 0.47 * Math.sqrt(Math.max(0.02, 1 - Math.max(0, v.y - 0.35) ** 2 * (c.open ? 1.1 : 2.2))), hit = r > max && r < 0.85; if (hit) { v.x *= max / r; v.z *= max / r; } v.applyMatrix4(p.matrix); return hit; }); add(p, 1.35, this.acc, -0.24);      // drawn down over the end it was knitted for
    } else if (tool === 'shield' && at.poles) {
      calm(); const tris = soup(this.model.root, this.body); for (const q of [-1, 1]) { const own = []; for (let i = 0; i < tris.length; i += 3) if (tris[i][0] * q > 0 && Math.min(tris[i][1], tris[i + 1][1], tris[i + 2][1]) < at.poles + 0.05) own.push(tris[i], tris[i + 1], tris[i + 2]); add(boot(own, at.poles), 1, this.acc, 0.3); }
    } else if (tool === 'pad') {
      // a woolly hat for everything that stabs, a mitten for everything that pinches
      const R = this.g.h.regions, crab = this.g.id === 'crab', spots = R ? [[...R[region].at, R[region].r]] : (at.pads || [[0, 0.95, 0]]).map((q) => [...q, (at.padSize || 0.24) * 1.05]);
      spots.forEach(([x, y, z, k], i) => { const p = group(null, x * s.x, y * s.y, z * s.z), o = cosy(crab ? 'red' : ['red', 'green'][(i + (region === 'left' ? 1 : 0)) % 2], { pom: !crab }); p.add(o); o.position.y = crab ? -0.55 : -0.62; if (crab) { put(o, geo.ball(0.2, 2), 'red', [x > 0 ? -0.46 : 0.46, 0.42, 0.06], [0, 0, x > 0 ? 0.5 : -0.5], [0.8, 1.25, 0.8]); o.scale.set(1.05, 1.25, 0.9); } p.scale.setScalar(k * (crab ? 1.02 : 1.7)); p.rotation.set(R ? 0 : z * 1.6, 0, -x * (R ? (crab ? 0.7 : 0.35) : 1.5)); add(p, 1.9); });
    } else if (tool === 'shield') {
      // two soft boots, one on each pole
      for (const q of [-1, 1]) { const c = group(null, q * 0.32 * s.x, 0, 0); put(c, geo.box(0.36, 0.3, 0.42, 0.07), 'iron', [0, 0.155, 0]); put(c, geo.box(0.375, 0.06, 0.435, 0.02), 'gold', [0, 0.27, 0]); for (const z of [-1, 1]) for (const x of [-1, 1]) put(c, geo.ball(0.024, 1), 'brass', [x * 0.12, 0.07, z * 0.21]); add(c, 1.6); }
    } else if (TREATS.includes(tool)) {
      this.treat?.removeFromParent(); const [x, y, z] = at.treat || [0, 0, 0.75], f = serve(tool), o = group(), dish = plate(); o.add(dish, f.root); f.root.position.y = 0.03; o.position.set(x * s.x, y * s.y, z * s.z + 0.06); o.scale.setScalar(0.82); f.root.rotation.y = 0.35; this.treat = o;
      this.meal = { ...f, dish, kind: tool, t: 0, n: 0, air: this.tossed ? 0.34 : 0, from: this.tossed?.clone(), home: o.position.clone() }; this.tossed = null; if (!this.meal.air) add(o, 0.2); else { this.acc.add(o); shadows(o); }
    }
  }
  /** One bite at a time: the treat shrinks, crumbs fly, and it goes on until the plate is empty. */
  eat(dt, away) {
    const m = this.meal, o = this.treat; if (!m || !o) return; m.t += dt;
    if (m.t < m.air) { const k = m.t / m.air; this.acc.updateWorldMatrix(true, false); A.copy(m.from); this.acc.worldToLocal(A); o.position.lerpVectors(A, m.home, k); o.position.y += Math.sin(k * Math.PI) * 0.75; m.root.rotation.x = k * Math.PI * 4; m.dish.visible = false; return; }
    if (m.air) { o.position.copy(m.home); m.root.rotation.x = 0; m.dish.visible = true; m.air = 0; m.t = 0; this.onBite?.(o.getWorldPosition(A), m.kind, 0); }
    if (away) return; const n = Math.min(4, Math.floor((m.t + 0.12) / 0.42)); if (n > m.n && m.n < (m.kind === 'cookie' ? 3 : 4)) { m.n = n; m.bite(Math.min(n, m.kind === 'cookie' ? 3 : 4)); m.jolt = 1; this.onBite?.(o.getWorldPosition(A), m.kind, n); }
    m.jolt = Math.max(0, (m.jolt || 0) - dt * 5); m.root.rotation.z = Math.sin(m.jolt * 9) * 0.22 * m.jolt; m.root.position.y = 0.03 + Math.sin(m.jolt * Math.PI) * 0.05;
  }
  get eating() { return !!this.meal && !this.meal.air && this.meal.n < 4 && this.treat?.visible; }
  clearAcc() { this.acc.clear(); this.worn?.forEach((o) => o.removeFromParent()); this.worn = []; this.treat = this.meal = null; this.anims = []; }
  /** Where a carried object should hang (the goose's beak, the magnet's poles). */
  mouth(out) { if (this.model.attach?.poles) { const s = this.model.size, q = this.poleSide ??= this.body.worldToLocal(out.set(TAPE_HOME.x, 0, TAPE_HOME.z)).x < 0 ? -1 : 1; return this.body.localToWorld(out.set(q * (s.x * 0.5 + 0.12), 0.24, 0.06)); } const beak = this.model.rig?.bones.headfront?.b; if (beak) return beak.getWorldPosition(out); const s = this.model.size, m = this.model.attach?.mouth || (this.g.id === 'magnet' ? [0.55, 0.05, 0.4] : [0, 0.6, 0.6]); return this.body.localToWorld(out.set(m[0] * s.x, m[1] * s.y, m[2] * s.z)); }
  /** World position of a sharp region. */
  region(name, out = new THREE.Vector3()) { const s = this.model.size, a = this.g.h.regions[name].at; return this.body.localToWorld(out.set(a[0] * s.x, a[1] * s.y, a[2] * s.z)); }
  /** The spot that has to be pressed, if it has one: a button, a latch. */
  get hot() { return this.model.hot && !this.g.secured && !(this.g.b.phase === 'big') ? this.model.hot : null; }
  hotSpot(out = new THREE.Vector3()) { return this.hot?.getWorldPosition(out) ?? null; }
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
      if (id !== 'magnet' || !this.g.pose.alert) this.poleSide = undefined; if (id === 'pufferfish') { py += loose && !fit ? 0.05 + Math.sin(t * 3) * 0.03 : 0; rz += Math.sin(t * 3.3) * 0.05 + p.alert * Math.sin(t * 46) * 0.07; }
      if (id === 'hedgehog') rz += p.spikes * Math.sin(t * 55) * 0.04;
      if (id === 'goose') { const w = this.model.walk, r = this.model.run, go = g.anim === 'walk' || g.anim === 'run' || this.v > 0.15 ? 1 : 0, fast = g.anim === 'run' ? 1 : 0; this.gw = damp(this.gw || 0, go, 12, dt); this.gr = damp(this.gr || 0, fast, 8, dt); if (w) { w.timeScale = clamp(this.v * 1.6, 0.5, 2.6); w.setEffectiveWeight(this.gw * (r ? 1 - this.gr : 1)); } if (r) { if (!r.isRunning()) r.play(); r.timeScale = clamp(this.v * 0.8, 0.6, 1.8); r.setEffectiveWeight(this.gw * this.gr); } }
    }
    if (held && !frozen) { rx += clamp(dz / Math.max(dt, 1e-3), -5, 5) * -0.05; rz += clamp(dx / Math.max(dt, 1e-3), -5, 5) * -0.05; if (loose && g.def.family !== 'destructive') rz += Math.sin(t * 22) * (0.05 + p.alert * 0.12); }
    if (!frozen) this.model.mixer?.update(dt);
    if (rig && !frozen) { rig.update(dt, { anim: held && loose ? 'struggle' : this.eating && g.anim !== 'walk' ? 'eat' : fit?.still && loose ? 'idle' : g.anim, t, v: this.v, gait: this.v * (GAIT[id] || 8), alert: p.alert, spikes: p.spikes, open: p.open, y: g.y }, !!this.model.mixer); }
    
    this.model.over = !!this.over; this.sprung = Math.max(0, (this.sprung || 0) - dt); this.model.anim?.({ ...p, open: Math.max(p.open, Math.min(1, this.sprung * 5)), alert: frozen ? 0 : p.alert }, frozen ? 0 : t, frozen ? 0 : dt, g);
    // settling into paper or a box: squeezed to its walls, and the umbrella lies down
    const F = p.fall, grow = 1 + p.inflate, sc = this.base * grow, z = this.fitted, goal = fit?.scale || [1, 1, 1], lie = fit?.lie ? 1 : 0; for (let i = 0; i < 3; i++) z[i] = damp(z[i], goal[i], 18, dt); this.lie = damp(this.lie, lie, 12, dt); this.fy = damp(this.fy, fit?.y || 0, fit?.spin ? 60 : 18, dt); this.fx = damp(this.fx || 0, fit?.x || 0, 18, dt); this.fz = damp(this.fz || 0, fit?.z || 0, fit?.spin ? 60 : 18, dt); if (rig?.drop) py += rig.drop * this.model.root.scale.y * sc;
    pv.position.set((this.lie * this.size.y * z[1]) / 2, py + this.fy, this.fz); pv.position.x += this.fx; pv.rotation.set(rx + (fit?.spin || 0), 0, rz + (this.lie * Math.PI) / 2); if (F > 0.001) { const L = this.size.y * z[1]; pv.position.y += F * this.size.z * z[2] * 0.5 + Math.sin(F * Math.PI) * 0.06; pv.position.z -= F * L * 0.5; pv.rotation.x += F * Math.PI * 0.5; } pv.scale.set(sx * z[0], sy * z[1], sx * z[2]); b.scale.setScalar(sc);
    this.tuck = damp(this.tuck || 0, fit?.tuck || 0, 16, dt); const ak = 1 - this.tuck * 0.14; this.acc.scale.setScalar(ak); this.acc.position.y = this.model.size.y * 0.5 * (1 - ak);     // straps and cushions are pulled tight by the paper
    // accessories settling in; what goes on from below lifts the present while it does
    let rise = 0;
    if (this.anims) { for (const a of this.anims) { a.t = Math.min(1, a.t + dt * 3.4); const k = easeOutBack(a.t, 1.4); a.o.scale.copy(a.s).multiplyScalar(a.from + (1 - a.from) * k); if (a.slide) { const u = (1 - a.t) ** 3; a.o.position.y = a.y - a.slide * u; if (a.slide > 0) rise = a.slide * u; } } this.anims = this.anims.filter((a) => a.t < 1); pv.position.y += rise * sc; }
    if (this.ice) { const k = g.thaw / 3; this.ice.visible = g.thaw > 0; const s = this.model.size; this.ice.scale.set(s.x * (1.02 + 0.13 * k), s.y * 1.12 * (0.45 + 0.55 * k), s.z * (1.02 + 0.18 * k)); this.ice.position.y = (s.y * (0.45 + 0.55 * k) * 1.12) / 2; }
    this.spark.forEach((q, i) => { const k = Math.max(0, Math.sin(t * 3 + i * 1.9)); q.scale.setScalar(0.05 + 0.24 * k); });
    this.zs?.forEach((q, i) => { const k = (t * 0.4 + i / 3) % 1; q.position.set(0.25 + k * 0.35, this.size.y + 0.05 + k * 0.6, 0); q.scale.setScalar(0.12 + k * 0.16); q.material.opacity = Math.sin(k * Math.PI); });
    this.bolts?.forEach((q) => { const i = q.userData.i, c = t * 1.9 + i * 0.27, k = c % 1, a = Math.floor(c) * 2.4 + i * 1.7, r = this.size.x * 0.42 + 0.1 + k * 0.16; q.position.set(Math.cos(a) * r, this.size.y * (0.72 + 0.2 * Math.sin(a * 3)) + k * 0.16, Math.abs(Math.sin(a)) * 0.2 + 0.1); const e = Math.sin(Math.min(1, k * 1.5) * Math.PI) * (g.secured ? 0.55 : 1); q.scale.set(0.15 * e, 0.225 * e, 1); q.material.rotation = -Math.cos(a) * 0.55 + Math.sin(t * 40 + i) * 0.1; q.visible = e > 0.03 && !frozen; });
    this.eat(dt, held || fit);
    if (this.ex) { this.drawExpress(); this.ex.position.set(-this.size.x * 0.45, this.size.y + 0.22, 0.2); }
    // contact shadow
    const lift = g.y; this.shadow.visible = g.x > -6.6 && !fit;
    this.shadow.position.set(g.x, 0.034, g.z); this.shadow.scale.setScalar(Math.max(this.size.x, this.size.z) * grow * (1.45 - clamp(lift, 0, 1) * 0.5)); this.shadow.material.opacity = 0.5 - clamp(lift, 0, 1) * 0.25;
    root.visible = g.x > -7.35;
  }
  /** Top of the present in world space, for bubbles and floating text. */
  top(out) { return out.set(this.root.position.x, this.root.position.y + this.fy + lerp(this.size.y * this.fitted[1] * (1 + this.g.pose.inflate), this.size.z, this.g.pose.fall) + 0.12, this.root.position.z); }
  dispose() { this.root.removeFromParent(); this.shadow.removeFromParent(); if (this.g.has('golden')) this.model.root.traverse((m) => m.isMesh && m.material.dispose()); this.exT?.dispose(); }
}
