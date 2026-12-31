// The paper dispenser behind a mat: three rolls on brass axles, a cutter on a rail, a rule along the bench. It also shows the
// paper that has been pulled off but not cut, and a cut sheet that has no present on it yet.
import * as THREE from 'three';
import { geo, put, group, paperMat, paperFront, paperReverse, shadows, glow } from './kit.js';
import { ROLLS, STATIONS } from '../config/layout.js';
import { damp, lerp } from '../core/util.js';

const W = 0.8, LIP = ROLLS.lip - STATIONS[0].z, Z = ROLLS.z - STATIONS[0].z, N = 22, HALF = Math.PI / 2, HUES = 6, SPOTS = [[0.14, 0.13, 0.092], [-0.06, 0.2, 0.075], [-0.2, 0.13, 0.065]];
export const rollsOf = (p) => [p, (p + 1) % HUES, (p + 2) % HUES];
class Strip {
  constructor(parent) { const g = this.g = new THREE.PlaneGeometry(1, 1, 4, N), ix = g.index.array, a = this.a = new THREE.Mesh(g, paperFront(0)), b = new THREE.Mesh(g, paperReverse()); this.root = group(parent); for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); for (const m of [a, b]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = m === a; this.root.add(m); } }
  /** From z0 toward the player for `len`; `hung`: its back edge still goes up onto the roll. */
  lay(z0, len, hung, pattern) {
    const p = this.g.attributes.position, uv = this.g.attributes.uv; this.a.material = paperFront(pattern); for (let r = 0; r <= N; r++) { const q = r / N, s = q * len, end = Math.max(0, 1 - (len - s) / 0.2), start = Math.max(0, 1 - s / 0.2); let y = 0.02 + end * end * 0.055, z = z0 + s - end * end * 0.02; if (hung) { y += start * start * 0.15; z -= start * 0.02; } else { y += start * start * 0.05; z += start * start * 0.02; } for (let c = 0; c <= 4; c++) { const k = r * 5 + c, x = (c / 4 - 0.5) * 2 * W; p.setXYZ(k, x, y + Math.sin(c * 2.1 + s * 5) * 0.003, z); uv.setXY(k, x, s - len); } } p.needsUpdate = uv.needsUpdate = true;
  }
}
export class Dispenser {
  constructor(parent) {
    const g = this.g = group(parent); this.r = 0; this.cut = 0; this.loose = 0; const frame = group(g);
    for (const s of [-1, 1]) { put(frame, geo.box(0.06, 0.2, 0.5, 0.02), 'wood', [s * (W + 0.1), 0.1, Z - 0.02]); put(frame, geo.box(0.075, 0.03, 0.53, 0.012), 'woodDark', [s * (W + 0.1), 0.015, Z - 0.02]); for (const [z, y] of SPOTS) put(frame, geo.cyl(0.026, 0.026, 0.05, 12), 'brass', [s * (W + 0.14), y, Z + z], [0, 0, HALF]); }
    put(frame, geo.box(W * 2 + 0.26, 0.022, 0.045, 0.008), 'brass', [0, 0.075, LIP + 0.02]); put(frame, geo.box(W * 2 + 0.2, 0.05, 0.03, 0.008), 'woodDark', [0, 0.032, LIP - 0.02]); shadows(frame);
    this.rolls = SPOTS.map(([z, y, r]) => { const o = group(g, 0, y, Z + z), spin = group(o); put(spin, geo.cyl(r, r, W * 2, 20), paperMat(0), [0, 0, 0], [0, 0, HALF]); for (const s of [-1, 1]) { put(spin, geo.cyl(r * 0.985, r * 0.985, 0.006, 20), 'cream', [s * (W + 0.002), 0, 0], [0, 0, HALF]); put(spin, geo.cyl(r * 0.4, r * 0.4, 0.012, 12), 'woodDark', [s * (W + 0.004), 0, 0], [0, 0, HALF]); put(spin, geo.cyl(0.014, 0.014, 0.1, 8), 'brass', [s * (W + 0.05), 0, 0], [0, 0, HALF]); } shadows(o); return { o, spin, r }; });
    this.knife = group(g, 0, 0.1, LIP + 0.02); put(this.knife, geo.box(0.1, 0.05, 0.085, 0.015), 'red', [0, 0, 0]); put(this.knife, geo.ball(0.036, 2), 'brass', [0, 0.052, 0]); put(this.knife, geo.box(0.012, 0.05, 0.03, 0), 'iron', [0, -0.036, 0.03]); shadows(this.knife);
    // the rule: small ticks beside the mat, and the length this present wants
    this.rule = group(g); for (let i = 1; i <= 10; i++) put(this.rule, geo.box(i % 5 ? 0.045 : 0.08, 0.004, 0.008, 0), 'cream', [-W - 0.07, 0.016, LIP + (i / 10) * ROLLS.reach * 1.25]).castShadow = false;
    this.mark = new THREE.MeshBasicMaterial({ color: '#ffe6a4', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }); this.zone = group(g, 0, 0, LIP + ROLLS.reach); for (let i = 0; i < 9; i++) put(this.zone, new THREE.PlaneGeometry(0.1, 0.016).rotateX(-HALF), this.mark, [lerp(-W + 0.06, W - 0.06, i / 8), 0.031, 0]).castShadow = false;
    this.lamp = put(g, geo.box(0.09, 0.012, 0.035, 0.004), glow('#8fe39a', 0.9), [-W - 0.07, 0.022, LIP + ROLLS.reach]); this.strip = new Strip(g); this.sheet = new Strip(g);
  }
  /** Share of an ideal sheet at a z in the station's space. */
  at(z) { return (z - LIP) / ROLLS.reach; }
  end(r = this.r) { return LIP + r * ROLLS.reach; }
  get lip() { return new THREE.Vector3(0, 0.1, LIP); }
  get cutter() { return new THREE.Vector3(lerp(W + 0.06, -W - 0.06, this.cut), 0.13, LIP + 0.02); }
  update(dt, { pattern, can, guide, loose, busy, hot }) {
    const list = rollsOf(pattern); this.rolls.forEach((q, i) => { q.spin.children[0].material = paperMat(list[i]); const y = SPOTS[i][1] + (hot === i ? 0.02 : 0); q.o.position.y = damp(q.o.position.y, y, 14, dt); });
    if (!can && !busy) { this.r = damp(this.r, 0, 14, dt); if (this.r < 0.02) this.r = 0; this.cut = 0; } const was = this.seen ?? 0, now = Math.max(this.r, 0.075); this.rolls[0].spin.rotation.x += ((now - was) * ROLLS.reach) / SPOTS[0][2]; this.seen = now;
    if (this.last !== now || this.pat !== pattern) { this.last = now; this.pat = pattern; this.strip.lay(LIP - 0.02, now * ROLLS.reach, true, pattern); }
    this.sheet.root.visible = loose > 0; if (loose > 0 && (this.loose !== loose || this.lp !== pattern)) { this.loose = loose; this.lp = pattern; const len = Math.min(1.35, loose) * 1.45; this.sheet.lay(-len / 2, len, false, pattern); } else if (!loose) this.loose = 0;
    this.knife.position.x = damp(this.knife.position.x, this.cutter.x, 30, dt); const close = this.r >= 0.93 && this.r <= 1.12; this.mark.opacity = damp(this.mark.opacity, can && this.r > 0.1 ? (guide ? 0.95 : 0.5) : 0, 10, dt); this.mark.color.set(close ? '#8fe39a' : '#ffe6a4'); this.zone.visible = this.mark.opacity > 0.02; this.lamp.visible = !!guide && can;
  }
}
