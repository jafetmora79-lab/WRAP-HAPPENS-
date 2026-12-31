// Damage that belongs to the surface it is on. A handful of cuts, each a jagged line with a width, are punched out of the real material
// by its own shader (nothing is drawn over it: you look through the opening at whatever is inside), with pale torn stock round the edge.
// Shallow ones are scratches. The same material can be pushed outward from behind. Bent and torn pieces are small meshes of the same stock.
import * as THREE from 'three';
import { group, paperFront, paperReverse, smoothFront, smoothReverse } from './kit.js';
import { clamp, damp, easeOutBack, lerp, smooth } from '../core/util.js';

const MAX = 16, PUSH = 4, PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = V(), Q = V();
const FRAG = `
  uniform vec4 cutA[${MAX}]; uniform vec4 cutB[${MAX}]; uniform int cutN; uniform vec3 cutLip; uniform float cutEdge; varying vec3 vCut;
  float cutHash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float cutNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cutHash(i), cutHash(i + vec3(1,0,0)), f.x), mix(cutHash(i + vec3(0,1,0)), cutHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(cutHash(i + vec3(0,0,1)), cutHash(i + vec3(1,0,1)), f.x), mix(cutHash(i + vec3(0,1,1)), cutHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const CUT = `
  if (cutN > 0) { float jag = 0.5 + 0.62 * cutNoise(vCut * 34.0 + 7.3) + 0.38 * cutNoise(vCut * 85.0), lip = 0.0, groove = 0.0;
    for (int i = 0; i < ${MAX}; i++) { if (i >= cutN) break; vec3 a = cutA[i].xyz, ab = cutB[i].xyz - a; float l = dot(ab, ab), t = clamp(dot(vCut - a, ab) / max(l, 1e-6), 0.0, 1.0), e = abs(2.0 * t - 1.0);
      float r = cutA[i].w * (1.0 - 0.8 * e * e * smoothstep(1.0, 3.5, sqrt(l) / max(cutA[i].w, 1e-4))) * jag, d = length(vCut - a - ab * t);
      if (cutB[i].w > 0.5) { if (d < r) discard; lip = max(lip, 1.0 - smoothstep(r + cutEdge * 0.55 * jag, r + cutEdge * jag, d)); } else groove = max(groove, 1.0 - smoothstep(r * 0.55, r, d)); }
    diffuseColor.rgb = mix(diffuseColor.rgb, cutLip, lip); diffuseColor.rgb *= 1.0 - 0.62 * groove; }`;
/** The same material, but it can be cut and pushed. `card`: cut in its own space and pushed along z; paper is cut on the flat sheet, by its print. */
function breakable(src, u, card) {
  const m = src.clone(); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = `uniform vec4 pushA[${PUSH}]; uniform vec4 pushR[${PUSH}]; varying vec3 vCut;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n vCut = ${card ? 'position' : 'vec3(uv, 0.0)'};${card ? ` for (int i = 0; i < ${PUSH}; i++) { vec2 q = (position.xy - pushA[i].xy) / pushR[i].xy; transformed.z += pushA[i].w * exp(-dot(q, q)); }` : ''}`);
    if (card) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n if (abs(normal.z) > 0.5) for (int i = 0; i < ${PUSH}; i++) { vec2 r = pushR[i].xy, q = (position.xy - pushA[i].xy) / r; objectNormal.xy += sign(normal.z) * 2.0 * pushA[i].w * exp(-dot(q, q)) * q / r; }`);
    s.fragmentShader = FRAG + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${CUT}`);
  }; m.customProgramCacheKey = () => `cut${card ? 'c' : 'p'}`; return m;
}
const lift = (color) => (lift.m ??= {})[color] ??= new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
/** A torn tongue of stock: hinged along its short edge at the origin, pointing at +x, one unit long and wide. Three to choose from. */
const tongue = (k) => (tongue.g ??= [])[k] ??= new THREE.ShapeGeometry(new THREE.Shape([[0, -0.5], [0.3, -0.42 + k * 0.05], [0.42, -0.24], [0.74, -0.2 + k * 0.08], [0.82, -0.02], [1, 0.05 + k * 0.03], [0.7, 0.14], [0.58, 0.33 - k * 0.05], [0.26, 0.36], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))));
const scrapGeo = (k) => (scrapGeo.g ??= [])[k] ??= (() => { const pts = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 2 * PI, r = 0.62 + ((i * 7 + k * 5) % 5) * 0.1; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.8); }), g = new THREE.ShapeGeometry(new THREE.Shape(pts)), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 - 0.2) * 0.35); g.computeVertexNormals(); return g; })();

export class Damage {
  constructor(lip, edge) { this.cuts = []; this.pushes = []; this.mats = []; const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)); this.u = { cutA: { value: v4(MAX) }, cutB: { value: v4(MAX) }, cutN: { value: 0 }, cutLip: { value: new THREE.Color(lip) }, cutEdge: { value: edge }, pushA: { value: v4(PUSH) }, pushR: { value: Array.from({ length: PUSH }, () => new THREE.Vector4(1, 1, 1, 1)) } }; }
  material(src, card) { const m = breakable(src, this.u, card); this.mats.push(m); return m; }
  /** A cut from a to b, `r` wide at its middle. Not `open`: a scratch. It runs along its length in `run` seconds. */
  cut(a, b, r, open = true, run = 0.1) { if (this.cuts.length >= MAX) return this.cuts[MAX - 1]; const c = { a, b, r, open, run, k: 0, w: open ? 0 : r }; this.cuts.push(c); return c; }
  /** Pushed from behind, this frame. */
  push(x, y, rx, ry, by) { if (this.pushes.length < PUSH) this.pushes.push([x, y, rx, ry, by]); }
  update(dt) {
    const { cutA, cutB, cutN, pushA, pushR } = this.u; cutN.value = this.cuts.length;
    this.cuts.forEach((c, i) => { c.k = Math.min(1, c.k + dt / c.run); c.w = damp(c.w, c.r, 22, dt); P.lerpVectors(c.a, c.b, c.k); cutA.value[i].set(c.a.x, c.a.y, c.a.z, c.w); cutB.value[i].set(P.x, P.y, P.z, c.open ? 1 : 0); });
    for (let i = 0; i < PUSH; i++) { const p = this.pushes[i]; pushA.value[i].set(p?.[0] || 0, p?.[1] || 0, 0, p?.[4] || 0); if (p) pushR.value[i].set(p[2], p[3], 1, 1); } this.pushes.length = 0;
  }
  dispose() { this.mats.forEach((m) => m.dispose()); }
}
/** A piece still hanging on by one edge, standing off the surface it was torn from. `dir`: the way it pointed before it was bent. */
export function flap(parent, x, y, z, dir, len, wide, color, k = 0) {
  const o = group(parent, x, y, z), m = new THREE.Mesh(tongue(k % 3), lift(color)); o.rotation.z = dir; m.scale.set(len, wide, 1); m.castShadow = m.receiveShadow = true; o.add(m); o.userData = { m, open: 0, want: 1.9 }; m.visible = false;
  o.userData.step = (dt, flat) => { const u = o.userData; u.open = damp(u.open, flat ? 0 : u.want, 13, dt); m.rotation.y = -u.open; m.visible = u.open > 0.05; }; return o;
}
/** Pieces that came right off: they tumble, sail down to the bench, lie there a moment and are gone. */
export class Scraps {
  constructor(scene) { this.root = group(scene); this.all = []; }
  drop(at, material, n, { size = 0.16, up = 2, out = 1.6, dir } = {}) {
    for (let i = 0; i < n; i++) { if (this.all.length > 26) this.end(this.all.shift()); const m = new THREE.Mesh(scrapGeo(i % 4), [material].flat()[i % [material].flat().length]), a = dir === undefined ? Math.random() * 2 * PI : dir + (Math.random() - 0.5) * 1.6, v = out * (0.4 + Math.random() * 0.8), s = size * (0.55 + Math.random() * 0.7); m.scale.setScalar(s); m.castShadow = true; m.position.set(at.x + Math.cos(a) * 0.12, at.y + Math.random() * 0.1, at.z + Math.sin(a) * 0.12); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); this.root.add(m); this.all.push({ m, s, t: 0, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.6 + Math.random() * 0.6), w: (Math.random() - 0.5) * 9 }); }
  }
  end(q) { q.m.removeFromParent(); }
  update(dt) {
    this.all = this.all.filter((q) => { const p = q.m.position; q.t += dt; q.vy = Math.max(-1.5, q.vy - 8 * dt); const f = Math.exp(-dt * 1.7); q.vx *= f; q.vz *= f; const on = p.x > -4 && p.x < 3.9 && p.z < 1.9 ? 0.05 : -2;
      if (p.y > on || q.vy > 0) { p.x += (q.vx + Math.sin(q.t * 7 + q.w) * 0.25) * dt; p.y = Math.max(on, p.y + q.vy * dt); p.z += q.vz * dt; q.m.rotation.x += q.w * dt; q.m.rotation.y += q.w * 0.6 * dt; } else { q.m.rotation.x = damp(q.m.rotation.x, -PI / 2 + Math.round(q.m.rotation.x / PI + 0.5) * PI, 12, dt); q.m.rotation.y = damp(q.m.rotation.y, 0, 12, dt); }
      q.m.scale.setScalar(q.s * clamp((2 - q.t) / 0.3, 0.001, 1)); if (q.t > 2) { this.end(q); return false; } return true; });
  }
}

// ---------------------------------------------------------------- what each of them does to a cardboard box
const CARD = '#d2a46a', slit = (B, x1, y1, x2, y2, r, open, run) => B.d.cut(V(x1 * B.w, y1 * B.h, 0), V(x2 * B.w, y2 * B.h, 0), r, open, run);
const hole = (B, x, y, r, n = 3, turn = 0) => { const c = slit(B, x, y, x, y, r); for (let i = 0; i < n; i++) { const a = turn + (i / n) * 2 * PI; B.flap(x * B.w + Math.cos(a) * r * 0.92, y * B.h + Math.sin(a) * r * 0.92, a + PI, r * 0.95, r * 1.15); } return c; };
const beat = (t, hz) => Math.abs(Math.sin(t * hz * PI)), jab = (B, k) => clamp(1 - (B.t - B.last) / k, 0, 1);
const pecks = [[-0.08, 0.48], [0.26, 0.7], [0.08, 0.3], [0.54, 0.44], [0.72, 0.74], [-0.1, 0.8]], pricks = [[-0.16, 0.42], [0.2, 0.66], [0.5, 0.34], [0.02, 0.22], [0.78, 0.68], [0.32, 0.16], [0.74, 0.44], [-0.08, 0.76], [0.16, 0.46]];
/** `at`: [how angry, what then happens]. `pose`: lid 0..1, how far it has come up, and what the box itself does, all from the same anger. */
export const RAGE = {
  cat: {
    at: [
      ...[-1, 0, 1].map((i) => [0.2 + (i + 1) * 0.012, (B) => { B.claw ??= []; B.claw[i + 1] = slit(B, i * 0.2 + 0.2, 0.8, i * 0.2 - 0.08, 0.32, 0.016, false, 0.16); }, 'scratch']),
      [0.36, (B) => { B.claw.forEach((c) => (c.r = 0.027)); [-1, 0, 1].forEach((i) => slit(B, i * 0.11 + 0.8, 0.76, i * 0.11 + 0.62, 0.42, 0.013, false, 0.14)); }, 'scratch'],
      [0.5, (B) => { B.claw[1].open = true; B.claw[1].r = 0.045; B.flap(0.0 * B.w, 0.56 * B.h, 0.1, 0.09, 0.14); }, 'cardTear'],
      [0.68, (B) => { B.claw[0].open = B.claw[2].open = true; B.claw[0].r = B.claw[2].r = 0.045; B.claw[1].r = 0.07; B.flap(0.29 * B.w, 0.56 * B.h, PI + 0.1, 0.1, 0.17); }, 'scratch'],
      [0.85, (B) => { B.claw.forEach((c) => (c.r = 0.088)); B.flap(-0.18 * B.w, 0.5 * B.h, 0, 0.11, 0.2); }, 'cardTear'],
    ], pose: (r, B) => { B.d.push(0.24 * B.w, 0.56 * B.h, 0.28 * B.w, 0.28 * B.h, 0.05 * r + 0.05 * jab(B, 0.3)); const heave = beat(B.t, 1.9); return { lid: smooth((r - 0.3) / 0.6) * (0.55 + 0.45 * heave), up: smooth((r - 0.3) / 0.65) * (0.5 + 0.1 * heave) }; }, wreck: { front: 0, left: 0.05, right: 0.05, back: 0.12 },
  },
  goose: {
    at: [[0.2, (B) => (B.peck = [-0.08, 0.48]), 'peck'], ...[0.36, 0.44, 0.5, 0.59, 0.68, 0.77].map((k, i) => [k, (B) => { B.peck = pecks[i]; hole(B, ...pecks[i], 0.05 + (i % 3) * 0.012, 3, i); }, 'peck']), [0.85, (B) => slit(B, -0.08, 0.48, 0.26, 0.7, 0.045), 'cardTear']],
    pose: (r, B) => { const [x, y] = B.peck || [0.1, 0.5]; B.d.push(x * B.w, y * B.h, 0.13 * B.w, 0.25 * B.h, 0.13 * jab(B, 0.26)); B.d.push((0.36 + 0.3 * Math.sin(B.t * 3)) * B.w, 0.5 * B.h, 0.12 * B.w, 0.33 * B.h, 0.055 * smooth(r * 3)); const poke = beat(B.t, 2.6); return { lid: smooth((r - 0.42) / 0.45) * (0.7 + 0.3 * poke), up: smooth((r - 0.42) / 0.5) * (0.42 + 0.1 * poke) }; }, wreck: { left: 0, right: 0, front: 0.1, back: 0.16 },
  },
  frog: {
    at: [[0.2, null, 'thud'], [0.36, null, 'thud'], [0.5, (B) => slit(B, -0.24, 0.94, -0.06, 0.56, 0.03), 'cardTear'], [0.68, (B) => { slit(B, 0.55, 0.92, 0.36, 0.52, 0.034); B.flap(0.4 * B.w, 0.72 * B.h, 0.2, 0.07, 0.12); }, 'cardTear'], [0.85, (B) => { slit(B, -0.06, 0.6, 0.4, 0.66, 0.045); B.flap(0.1 * B.w, 0.76 * B.h, 2.9, 0.08, 0.12); }, 'cardTear']],
    pose: (r, B) => { const u = (B.t * 2.3) % 1, a = u < 0.62 ? Math.sin((u / 0.62) * PI) : 0, crouch = u >= 0.62 ? Math.sin(((u - 0.62) / 0.38) * PI) : 0, k = smooth(r * 1.4); if (u < (B.u ?? 0) && r > 0.1) B.cue('thud'); B.u = u; return { lid: a * k * 0.75, up: a * k * 0.42, y: a * k * 0.24, squash: crouch * k * 0.09 }; }, wreck: { left: 0.22, right: 0.26, back: 0.3, front: 0.24 },
  },
  raccoon: {
    at: [[0.2, (B) => (B.peel = 0.25), 'tape'], [0.36, (B) => (B.peel = 0.5), 'tape'], [0.5, (B) => { B.peel = 0.75; hole(B, 0.06, 0.6, 0.11, 3, 0.6); }, 'cardTear'], [0.68, (B) => { B.peel = 1; B.d.cuts[0].r = 0.17; }, 'tape'], [0.85, (B) => { slit(B, 0.06, 0.6, 0.6, 0.72, 0.07); B.flap(0.42 * B.w, 0.6 * B.h, 1.4, 0.11, 0.2); }, 'cardTear']],
    pose: (r, B) => { const s = Math.sin(B.t * 6.4); B.d.push((0.35 - 0.2 * s) * B.w, 0.5 * B.h, 0.26 * B.w, 0.4 * B.h, 0.06 * r); return { lid: smooth((r - 0.45) / 0.45) * (0.75 + 0.25 * beat(B.t, 1.1)), up: smooth((r - 0.45) / 0.5) * 0.46, roll: s * (0.025 + 0.1 * r) }; }, wreck: { left: 0, right: 0.04, front: 0.1, back: 0.15 },
  },
  hedgehog: {
    at: [...[0.2, 0.28, 0.36, 0.41, 0.46, 0.5, 0.56, 0.6, 0.64].map((k, i) => [k, (B) => hole(B, ...pricks[i], 0.021 + (i % 3) * 0.006, i % 2 ? 2 : 0, i), 'prick']), [0.68, (B) => { slit(B, -0.16, 0.42, 0.16, 0.46, 0.036); slit(B, 0.2, 0.66, 0.16, 0.46, 0.03); }, 'cardTear'], [0.77, (B) => slit(B, 0.16, 0.46, 0.5, 0.34, 0.04), 'cardTear'], [0.85, (B) => { slit(B, 0.5, 0.34, 0.74, 0.44, 0.05); B.d.cuts.slice(9, 12).forEach((c) => (c.r = 0.075)); B.flap(0.06 * B.w, 0.58 * B.h, -1.4, 0.1, 0.18); B.flap(0.26 * B.w, 0.28 * B.h, 1.5, 0.1, 0.2); }, 'cardTear']],
    pose: (r, B) => { for (let i = 0; i < 4; i++) { const [x, y] = pricks[(i * 2 + 1) % 9]; B.d.push(x * B.w, y * B.h, 0.16 * B.w, 0.13 * B.h, 0.07 * smooth(r * 1.5) * (0.6 + 0.4 * Math.sin(B.t * 9 + i * 1.7))); } return { lid: smooth((r - 0.55) / 0.45) * 0.4, up: smooth((r - 0.55) / 0.45) * 0.25 }; }, wreck: { front: 0, back: 0.02, left: 0.03, right: 0.03 },
  },
  crab: {
    at: [...[0.2, 0.36, 0.5].map((k, i) => [k, (B) => { const s = B.side, x = s * (0.78 - i * 0.24), y = 0.16 + (i % 2) * 0.05; slit(B, x - 0.1, y + 0.24, x, y, 0.024, true, 0.09); slit(B, x + 0.1, y + 0.24, x, y, 0.024, true, 0.09); }, 'snip']),
      [0.6, (B) => { slit(B, B.side * 0.2, 0.44, B.side * 0.86, 0.46, 0.024, true, 0.14); }, 'snip'], [0.68, (B) => { slit(B, B.side * 0.5, 0.26, B.side * 0.56, 0.26, 0.115); B.door = B.flap(B.side * 0.5 * B.w, 0.07 * B.h, PI / 2, 0.3 * B.h, 0.52 * B.w); B.door.userData.want = 1.7; }, 'snip'], [0.85, (B) => { B.d.cuts.at(-1).r = 0.165; if (B.door) B.door.userData.want = 2.4; }, 'snip']],
    pose: (r, B) => { B.d.push(B.side * 0.55 * B.w, 0.28 * B.h, 0.3 * B.w, 0.28 * B.h, 0.03 * r + 0.07 * jab(B, 0.24)); return { lid: 0.12 * r * beat(B.t, 2), up: 0.05 * r, shift: B.side * 0.03 * r * Math.sin(B.t * 13) }; }, wreck: { front: 0, left: 0, right: 0, back: 0.2 },
  },
};
RAGE.any = RAGE.cat;
/** The box as its contents see it. Everything follows from how angry they are, so it can be calmed at any point and never disagrees with the rules. */
export class Boxed {
  constructor(crate, id, side, cue) { Object.assign(this, { crate, w: crate.w, h: crate.h, d: crate.damage, side, plan: RAGE[id] || RAGE.any, id, i: 0, t: 0, last: -9, flaps: [], cue, peel: 0, calm: 0 }); }
  flap(x, y, dir, len, wide) { const f = flap(this.crate.front, x, y, 0.004, dir, len, wide, CARD, this.flaps.length); this.flaps.push(f); return f; }
  update(dt, rage, mad, lid = 0) {
    this.t += dt; const { plan } = this; while (mad && this.i < plan.at.length && rage >= plan.at[this.i][0]) { const [, act, sound] = plan.at[this.i++]; act?.(this); this.last = this.t; this.cue(sound, this.i); }
    this.calm = damp(this.calm, mad ? 1 : 0, mad ? 20 : 7, dt); const p = this.calm > 0.01 ? plan.pose(rage, this) : {}; this.d.update(dt); for (const f of this.flaps) f.userData.step(dt, !mad);
    this.crate.light(lid);
    const T = this.crate.tape; if (T) { T.k = damp(T.k, mad ? this.peel : T.k, 8, dt); T.shape(T.k, this.t); }
    const out = this.pose ??= {}; for (const k of ['lid', 'up', 'y', 'squash', 'roll', 'shift']) out[k] = (p[k] || 0) * this.calm; return out;
  }
}
/** Brown parcel tape down the front of a box; it lets go from the top. */
export function boxTape(parent, h, x, z) {
  const N = 18, W = 0.13, g = new THREE.PlaneGeometry(W, h, 1, N), m = new THREE.Mesh(g, (boxTape.m ??= new THREE.MeshStandardMaterial({ color: '#d8b98a', roughness: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))), pos = g.attributes.position; m.position.set(x, 0, z); m.receiveShadow = m.castShadow = true; parent.add(m); const o = { m, k: 0, was: -1 };
  o.shape = (k, t = 0) => { if (Math.abs(k - o.was) < 1e-3 && k < 0.02) return; o.was = k; const from = h * (1 - k * 0.9), seg = h / N; let y = 0, d = 0, a = PI / 2; for (let i = N; i >= 0; i--) { for (const s of [0, 1]) pos.setXYZ(i * 2 + s, (s - 0.5) * W, y, d); const up = (N - i) * seg; if (up >= from) a = Math.min(PI / 2 + 3.6, a) - 0; if (up >= from) a -= 0.34 + 0.03 * Math.sin(t * 9 + i); y += Math.sin(a) * seg; d += Math.cos(a) * seg; } pos.needsUpdate = true; g.computeVertexNormals(); }; o.shape(0); return o;
}

// ---------------------------------------------------------------- what is left behind
/** A box that has been left: its walls fall open round the hole the animal went through, lie there and are cleared away. */
export class Wreck {
  constructor(scene, pkg, parcel, id) {
    this.pkg = pkg; this.parcel = parcel; this.t = 0; this.id = id; pkg.updateMatrixWorld(true); scene.attach(pkg); this.y = pkg.position.y; const c = parcel.crate;
    if (c) { for (const [s, w] of [['cL', 'left'], ['cR', 'right'], ['cF', 'front'], ['cB', 'back']]) if (parcel.panels[s]) c.walls[w].attach(parcel.panels[s].pivot); this.plan = (RAGE[id] || RAGE.any).wreck; this.cards = Object.values(parcel.panels).filter((q) => q.arm).map((q) => [q, q.arm.rotation.z]); }
    else { this.T = Object.fromEntries(Object.entries(parcel.panels).map(([k, q]) => [k, q.t || 0])); parcel.sheet.cut && (this.scale = pkg.scale.clone()); }
    for (const q of Object.values(parcel.panels)) q.edge.visible = false;
  }
  update(dt) {
    const t = (this.t += dt), c = this.parcel.crate, p = this.pkg; p.position.y = damp(p.position.y, 0.03, 14, dt); p.rotation.z = damp(p.rotation.z, 0, 12, dt); p.rotation.x = damp(p.rotation.x, 0, 12, dt);
    if (c) {
      c.light(Math.max(0, 1 - t * 6)); const fall = (w) => 1.52 * easeOutBack(clamp((t - this.plan[w]) / 0.34, 0, 1), 0.5); c.walls.front.rotation.x = fall('front'); c.walls.back.rotation.x = -fall('back'); c.walls.left.rotation.z = fall('left'); c.walls.right.rotation.z = -fall('right');
      const k = smooth(t / 0.16); for (const [q, a] of this.cards) q.arm.rotation.z = lerp(a, 0.1, k); c.damage.update(dt); this.hurt?.flaps.forEach((f) => f.userData.step(dt, false)); if (c.tape) c.tape.shape(damp(c.tape.k, 1, 9, dt), t);
    } else {
      const s = this.parcel.sheet, k = 1 - smooth(t / 0.4), gust = this.id === 'fan' ? 1 : 0.35; for (const [id, q] of Object.entries(this.parcel.panels)) q.shape(this.T[id] * k, 1, 0, Math.sin(t * 26 + id.charCodeAt(id.length - 1)) * gust * Math.max(0, 1 - t * 1.4)); s.flush(); this.parcel.damage?.update(dt);
      if (this.id === 'fan') { p.position.x += dt * 1.1 * Math.max(0, 1 - t); p.position.y += Math.sin(Math.min(1, t * 1.4) * PI) * 0.03; } if (this.id === 'robot' || this.id === 'magnet') p.position.x += Math.round(Math.sin(t * 30)) * 0.02 * Math.max(0, 1 - t * 2.4);
    }
    const e = clamp((t - 0.95) / 0.3, 0, 1); if (e > 0) p.scale.setScalar(Math.max(0.001, 1 - e * e)); if (e < 1) return false; this.end(); return true;
  }
  end() { this.pkg.removeFromParent(); this.parcel.damage?.dispose(); this.pkg.userData.dispose?.(); }
}

// ---------------------------------------------------------------- paper
const seen = new THREE.Vector3();
/** Makes the paper of this parcel cuttable, the first time something gets through it. */
export function paperDamage(parcel, pattern) {
  if (parcel.damage) return parcel.damage; const s = parcel.sheet, d = (parcel.damage = new Damage('#fbf3df', 0.012)); s.a.material = d.material(s.a.material, false); const back = s.b.material; s.b.material = d.material(back, false); if (s.mid?.material === back) s.mid.material = s.b.material; return d;
}
/** The place on the flat sheet of the paper nearest a point of the parcel, and how much print there is to a metre there. */
export function printAt(sheet, x, y, z) {
  sheet.flush(); const p = sheet.g.attributes.position, u = sheet.g.attributes.uv, n = sheet.nv + 1; let k = 0, best = 1e9; for (let i = 0; i < p.count; i++) { const e = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2 + (p.getZ(i) - z) ** 2; if (e < best) { best = e; k = i; } }
  let grain = 1, l = 0; for (const q of [k + 1, k - 1, k + n, k - n]) if (q >= 0 && q < p.count) { const e = P.fromBufferAttribute(p, k).distanceTo(Q.fromBufferAttribute(p, q)); if (e > l && e < 0.6) { l = e; grain = Math.hypot(u.getX(k) - u.getX(q), u.getY(k) - u.getY(q)) / e; } } return { at: V(u.getX(k), u.getY(k), 0), grain, p: seen.fromBufferAttribute(p, k).clone() };
}
/** How each of them goes through paper it was never meant to be in: [cuts from the middle out], scraps. */
const THROUGH = { umbrella: { rays: 9, len: 0.62, r: 0.05, scraps: 9, size: 0.26, up: 2.6 }, jack: { rays: 7, len: 0.34, r: 0.06, hole: 0.2, scraps: 6, up: 3.6 }, teeth: { bites: 7, scraps: 8, size: 0.12 }, basketball: { rays: 3, len: 0.4, r: 0.04, scraps: 3 }, pufferfish: { rays: 6, len: 0.55, r: 0.045, scraps: 7, up: 2.8 }, fan: { rays: 2, len: 0.5, r: 0.03, scraps: 7, size: 0.2, up: 2.4 }, magnet: { rays: 4, len: 0.45, r: 0.04, scraps: 5 }, robot: { rays: 4, len: 0.42, r: 0.05, scraps: 5 }, any: { rays: 4, len: 0.4, r: 0.04, scraps: 5 } };
export function through(parcel, pattern, id) {
  const how = THROUGH[id] || THROUGH.any, d = paperDamage(parcel, pattern), { at, grain } = printAt(parcel.sheet, 0, 0, 0); d.u.cutEdge.value = 0.022 * grain;
  if (how.hole) d.cut(at, at.clone(), how.hole * grain); for (let i = 0; i < (how.rays || 0); i++) { const a = (i / how.rays) * 2 * PI + i * 0.37, l = how.len * grain * (0.8 + ((i * 7) % 4) * 0.12); d.cut(V(at.x + Math.cos(a) * l * 0.1, at.y + Math.sin(a) * l * 0.1), V(at.x + Math.cos(a) * l, at.y + Math.sin(a) * l), how.r * grain, true, 0.18); }
  for (let i = 0; i < (how.bites || 0); i++) { const a = (i / how.bites) * 2 * PI, l = (0.42 + (i % 2) * 0.12) * grain, c = V(at.x + Math.cos(a) * l, at.y + Math.sin(a) * l); d.cut(c, c.clone(), 0.11 * grain).run = 0.05 + i * 0.05; } return how;
}
export const paperPieces = (pattern) => [(paperPieces.m ??= {})[pattern] ??= (() => { const m = smoothFront(pattern).clone(); m.side = THREE.DoubleSide; return m; })(), lift('#eee2c9')];
export const cardPieces = () => [lift('#bd8a54'), lift(CARD)];
/** One of everything, so the shaders are ready before anybody loses their temper. */
export function rehearse(scene, card) { const d = new Damage(CARD, 0.02), g = group(scene); for (const [m, c] of [[card, true], [paperFront(0), false], [paperReverse(), false], [smoothFront(0), false], [smoothReverse(), false]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), d.material(m, c)); q.position.y = -3; q.receiveShadow = true; g.add(q); } return g; }
