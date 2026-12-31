// What a plain GLB cannot say about itself: which parts move, where the middle of a ball is, what to press, where a belt may go.
// `prepare` runs once per file, an adapter once per present. Adapters return the same interface as the models drawn in code
// (anim, ball, reach, attach) plus `hot`, the one spot that has to be pressed. All motion is read from the simulation's own pose;
// nothing here keeps a clock that decides anything.
import * as THREE from 'three';
import { geo, put, group, shadows } from './kit.js';
import { reach } from './giftmodels.js';
import { clamp, damp, easeOutBack } from '../core/util.js';

const PI = Math.PI, HALF = PI / 2, V = new THREE.Vector3(), M = new THREE.Matrix4();
const find = (root, name) => root.getObjectByName(name), quiet = (o) => { if (o) o.userData.noBelt = true; return o; };

/** Folds many small still parts into one mesh per material. `parts` = [[object, matrix]]. */
function weld(parent, parts) {
  const by = new Map(); parts.forEach(([o]) => { const list = by.get(o.material) || []; list.push(o); by.set(o.material, list); }); const at = new Map(parts);
  for (const [material, list] of by) { const pos = []; for (const o of list) { const ix = o.geometry.index, n = ix ? ix.count : o.geometry.attributes.position.count; for (let i = 0; i < n; i++) { o.getVertexPosition(ix ? ix.getX(i) : i, V).applyMatrix4(at.get(o)); pos.push(V.x, V.y, V.z); } o.removeFromParent(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.name = `${parent.name}Parts`; parent.add(m); }
}
const meshesUnder = (node, stop) => { const list = []; node.updateWorldMatrix(true, true); const inv = node.matrixWorld.clone().invert(); node.traverse((m) => { if (m.isMesh && m !== stop) list.push([m, inv.clone().multiply(m.matrixWorld)]); }); return list; };
export const PREPARE = {
  // the lid's gilding is forty little plates that never part company
  jack(scene) { const lid = find(scene, 'Lid'); weld(lid, meshesUnder(lid)); [...lid.children].forEach((c) => c.name !== 'LidParts' && c.removeFromParent()); },
  // canopy, ribs, trims and stars all follow one and the same track: one of them carries the rest
  umbrella(scene, clips) {
    const key = (c, n) => ['position', 'scale'].map((k) => { const t = c.tracks.find((q) => q.name === `${n}.${k}`); return t ? [...t.times, ...t.values].map((x) => x.toFixed(3)).join() : ''; }).join('|'), main = find(scene, 'Canopy'), names = scene.children.flatMap((o) => (o.children.length === 1 && !o.isMesh && o !== main ? [o.name] : [])).concat(scene.children.filter((o) => o.isMesh).map((o) => o.name)), same = names.filter((n) => n !== 'Canopy' && clips.every((c) => key(c, n) === key(c, 'Canopy') && key(c, n) !== '|'));
    const parts = []; for (const o of [main, ...same.map((n) => find(scene, n))]) o.traverse((m) => { if (!m.isMesh) return; m.updateMatrix(); parts.push([m, m === o ? new THREE.Matrix4() : m.matrix.clone()]); }); weld(main, parts); same.forEach((n) => find(scene, n)?.removeFromParent()); clips.forEach((c) => (c.tracks = c.tracks.filter((t) => !same.includes(t.name.split('.')[0]))));
  },
};

/** Shows a clip at a chosen moment instead of letting it run. */
const sampler = (root, clips, name) => { const clip = clips.find((c) => c.name === name), mixer = new THREE.AnimationMixer(root), a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); a.paused = true; return (k) => { a.paused = true; a.enabled = true; a.time = clamp(k, 0, 1) * clip.duration * 0.9999; mixer.update(0); }; };
const settled = (g, dt) => dt === 0 && g.secured;      // measuring for a belt: go straight to the closed pose

export const ADAPT = {
  basketball(root, inner, size) {
    const ball = group(root, 0, size.y / 2, 0); ball.add(inner); inner.position.y -= size.y / 2; return { ball, anim() {} };
  },
  cactus(root) { return { anim(p, t, dt, g) { root.rotation.z = Math.sin(t * 2.1) * (g.secured ? 0.003 : 0.014); } }; },
  magnet(root, inner) {
    const rings = [0, 1, 2].map(() => { const q = new THREE.Mesh(geo.torus(0.42, 0.012, 4, 20), new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, depthWrite: false })); q.rotation.x = HALF; q.visible = false; root.add(q); return q; }), base = inner.position.y;
    return { anim(p, t, dt, g) { const on = !g.secured && p.alert > 0.05; inner.position.y = base + (on ? (Math.sin(t * 5) * 0.5 + 0.5) * 0.04 * p.alert : 0); inner.rotation.z = p.alert * Math.sin(t * 18) * 0.03; rings.forEach((q, i) => { const k = (t * 0.7 + i / 3) % 1; q.visible = on; q.scale.setScalar(on ? 2.6 - k * 2.2 : 0.1); q.position.y = 0.1 + k * 0.2; q.material.opacity = Math.sin(k * PI) * 0.7 * p.alert; }); } };
  },
  teeth(root, inner) {
    const jaw = find(inner, 'UpperJawPivot'), key = quiet(find(inner, 'WindingKeyPivot')), home = key.position.x, SHUT = 0.1; let was = 0, kick = 0, tuck = 0;
    return { tuck: key, anim(p, t, dt, g) {
      // it never chatters evenly: two rhythms run against each other. Before a bite it gapes, and then it snaps
      const shut = g.secured, idle = Math.abs(Math.sin(t * 13)) * (0.16 + 0.12 * Math.sin(t * 3.7) * Math.sin(t * 2.3)), goal = shut ? SHUT : p.alert ? -0.4 - Math.sin(t * 30) * 0.03 : SHUT - 0.06 - idle; if (was && !p.alert && !shut) kick = 1; was = p.alert; kick = Math.max(0, kick - dt * 5);
      jaw.rotation.x = settled(g, dt) ? SHUT : damp(jaw.rotation.x, kick > 0.6 ? SHUT : goal, kick > 0.6 ? 60 : 32, dt); inner.position.y = (shut ? 0 : Math.abs(Math.sin(t * 13)) * 0.016) + Math.sin(kick * PI) * 0.05; root.rotation.x = -Math.sin(kick * PI) * 0.1; key.rotation.x += shut ? 0 : dt * (p.alert ? 2 : 6);
      tuck = damp(tuck, shut && g.station ? 1 : 0, 9, dt); key.position.x = home + tuck * 0.21;
    } };
  },
  fan(root, inner) {
    const head = find(inner, 'HeadPivot'), rotor = find(inner, 'RotorPivot'), press = find(inner, 'PowerButton'), home = press.position.clone(), IN = new THREE.Vector3(0, -0.66, -0.75), hot = group(press, 0, 0.03, 0.05); let cap; press.traverse((m) => { if (m.isMesh) { cap = m; m.material = m.material.clone(); m.material.emissive = new THREE.Color('#ff2a12'); m.material.emissiveIntensity = 0.5; } });
    find(rotor, 'Blades')?.scale.multiply(V.set(0.965, 0.965, 1)); let spin = 20, down = 0, warm = 0.5;      // a hair of air between the tips and the hoop
    return { hot, anim(p, t, dt, g) {
      spin = damp(spin, p.on ? 26 + p.alert * 14 : 0, p.on ? 2.4 : 1.7, dt); rotor.rotation.z = (rotor.rotation.z + spin * dt) % (PI * 2); head.rotation.y = damp(head.rotation.y, p.on ? Math.sin(t * 1.6) * 0.12 : 0, 6, dt); root.position.x = p.on ? Math.sin(t * 60) * 0.003 : 0;
      down = damp(down, p.on ? (this.over ? 0.3 : 0) : 1, 26, dt); press.position.copy(home).addScaledVector(IN, down * 0.05); warm = damp(warm, p.on ? (this.over ? 1.5 : 0.45 + Math.sin(t * 4) * 0.12) : 0, 14, dt); cap.material.emissiveIntensity = warm; cap.material.color.setScalar(p.on ? 1 : 0.4);
    } };
  },
  robot(root, inner) {
    const P = (n) => find(inner, `${n}Pivot`), head = P('Head'), key = quiet(P('Key')), home = key.position.clone(), arms = ['L', 'R'].map((s) => P(`Arm${s}`)), fore = ['L', 'R'].map((s) => P(`Fore${s}`)), legs = ['L', 'R'].map((s) => P(`Leg${s}`)), shins = ['L', 'R'].map((s) => P(`Shin${s}`)), base = inner.position.y, unit = inner.scale.y, big = key.scale.clone(); let ph = 0, out = 0, go = 0, limp = 0, jolt = 0, was = '', look = 0;
    // how far below the hip a foot reaches, heel or toe, whichever is lower: the body rides on it, so the soles never sink or float
    const sole = (a, b) => Math.min(...[-0.23, 0.38].map((z) => { const y = -0.45 * Math.cos(b) - z * Math.sin(b) - 0.128, w = -0.45 * Math.sin(b) + z * Math.cos(b); return y * Math.cos(a) - w * Math.sin(a); }));
    return { tuck: key, anim(p, t, dt, g) {
      const off = g.secured, still = settled(g, dt), lying = !off && p.fall > 0.4, wild = lying || (!off && g.anim === 'struggle'); go = still ? 0 : damp(go, off ? 0 : wild ? 1 : Math.min(1, p.moving * 2), 10, dt); limp = still ? 1 : damp(limp, off ? 1 : 0, 5, dt); ph += dt * (wild ? 17 + p.alert * 8 : 8.5) * go * (g.speed || 1);
      if (g.anim === 'turn' && was !== 'turn') jolt = 1; was = g.anim; jolt = Math.max(0, jolt - dt * 2.4); const s = [Math.sin(ph), -Math.sin(ph)], kick = Math.sin(jolt * PI * 3) * jolt;
      s.forEach((v, i) => { const lift = Math.max(0, Math.cos(ph + i * PI)) * go, q = i ? 1 : -1; legs[i].rotation.x = -v * 0.4 * go - lift * 0.12; shins[i].rotation.x = lift * 0.5; arms[i].rotation.x = v * (wild ? 0.9 : 0.55) * go - (wild ? 0.5 : 0.12) * go + kick * 0.3; arms[i].rotation.z = -q * limp * 0.24; fore[i].rotation.x = -(0.25 + 0.25 * v) * go + limp * 0.35; });
      inner.position.y = base + (p.fall > 0.3 || p.fall && off ? 0 : (-0.578 - Math.min(sole(legs[0].rotation.x, shins[0].rotation.x), sole(legs[1].rotation.x, shins[1].rotation.x))) * unit); inner.rotation.z = Math.sin(ph) * 0.05 * go; inner.rotation.x = kick * 0.08;
      // the head turns in little clockwork steps, and drops when the spring is spent
      look = damp(look, off ? 0 : Math.round(Math.sin(t * 0.9) * 2) * 0.14 + kick * 0.5, 14, dt); head.rotation.set(limp * 0.16, look, wild ? Math.sin(t * 31) * 0.05 : 0);
      // the key winds down while it runs. Pulled out, it spins up out of its socket and drops away
      out = still ? 1 : off ? Math.min(1, out + dt * 1.9) : 0; key.visible = out < 1; key.rotation.y += dt * (off ? 26 : 2 + go * 3.5); key.position.set(home.x + out * out * 0.5, home.y + Math.sin(Math.min(1, out * 1.6) * HALF) * 0.62, home.z - Math.sin(out * PI * 0.8) * 0.55 + out * out * 0.5); key.rotation.x = out * out * 3; key.scale.copy(big).multiplyScalar(1 - clamp((out - 0.75) * 4, 0, 0.99));
    } };
  },
  jack(root, inner, size, clips) {
    const pose = sampler(inner, clips, 'Open'), lid = find(inner, 'Lid'), jester = quiet(find(inner, 'Jester')), crank = quiet(find(inner, 'CrankPivot')), home = crank.position.x, box = find(inner, 'Case'); let tuck = 0, lock = 0, locked = false; const wag = group(null); [...jester.children].forEach((c) => wag.add(c)); jester.add(wag);      // the clip owns the jester itself, so he sways inside it
    // the latch the toy came without: a hasp on the lid's front lip, a staple on the case below it
    const hasp = quiet(group(lid, 0, 0.012, 0.935)), flap = group(hasp); for (const s of [-1, 1]) put(hasp, geo.cyl(0.02, 0.02, 0.05, 8), 'brass', [s * 0.068, 0, 0], [0, 0, HALF]); put(hasp, geo.cyl(0.013, 0.013, 0.2, 8), 'gold', [0, 0, 0], [0, 0, HALF]);
    put(flap, geo.box(0.085, 0.05, 0.026, 0.008), 'brass', [0, -0.02, 0.004]); for (const s of [-1, 1]) put(flap, geo.box(0.032, 0.12, 0.026, 0.008), 'brass', [s * 0.036, -0.09, 0.004]); put(flap, geo.cyl(0.052, 0.052, 0.026, 14), 'brass', [0, -0.158, 0.004], [HALF, 0, 0]); put(flap, geo.ball(0.022, 1), 'gold', [0, -0.16, 0.024]);
    const keep = quiet(group(box, -0.08, -0.283, 0.722)); put(keep, geo.box(0.15, 0.085, 0.024, 0.01), 'brass'); for (const s of [-1, 1]) put(keep, geo.ball(0.011, 1), 'gold', [s * 0.058, 0.025, 0.014]); const turn = group(keep, 0, 0.012, 0.03); put(turn, geo.cyl(0.013, 0.013, 0.05, 8), 'gold', [0, 0, 0], [HALF, 0, 0]); put(turn, geo.box(0.066, 0.024, 0.02, 0.007), 'gold', [0, 0, 0.026]); shadows(hasp); shadows(keep);
    const hot = group(keep, 0, 0.02, 0.05);
    return { hot, tuck: crank, anim(p, t, dt, g) {
      const o = clamp(p.open, 0, 1); pose(Math.max(o, p.alert ? Math.abs(Math.sin(t * 34)) * 0.022 : 0)); jester.visible = o > 0.04;
      const sway = Math.sin(t * 7) * 0.05 * o; wag.rotation.set(0, Math.sin(t * 2.6) * 0.14 * o, sway);
      if (settled(g, dt)) lock = 1; if (g.secured && !locked) lock = 0; locked = !!g.secured; lock = damp(lock, g.secured ? 1 : 0, 15, dt);
      flap.rotation.x = -2.15 * (1 - (g.secured ? easeOutBack(clamp(lock * 1.5, 0, 1), 1.2) : 0)) * (g.secured ? 1 : 0.62 + (this.over && o < 0.3 ? -0.14 : 0)); turn.rotation.z = HALF * clamp(lock * 2 - 1, 0, 1);
      crank.rotation.x += g.secured ? 0 : dt * (p.alert ? 14 : 1.2); tuck = damp(tuck, g.secured && g.station ? 1 : 0, 9, dt); if (tuck > 0.01) crank.rotation.x = damp(crank.rotation.x, 0, 9, dt); crank.position.x = home - tuck * 0.31;
    } };
  },
  umbrella(root, inner, size, clips) {
    // supplied standing on its tip; here it stands on its hook, so that it opens over the bench like a roof
    const tilt = group(root), turn = group(tilt, 0, size.y / 2, 0); turn.add(inner); inner.position.y -= size.y / 2; turn.rotation.z = PI; const pose = sampler(inner, clips, 'Open'), canopy = quiet(find(inner, 'Canopy')), cloth = find(inner, 'Pleated'); for (const n of ['Handle', 'Shaft', 'Finial']) quiet(find(inner, n));
    return { hold: tilt, anim(p, t, dt, g) { const o = clamp(p.open, 0, 1); pose(o < 0.02 ? 0 : o); canopy.visible = o > 0.13; cloth.visible = o < 0.43; tilt.rotation.z = 0.07 * Math.sin(t * 2) * (g.secured ? 0.05 : 1) + (p.alert ? Math.sin(t * 40) * 0.07 : 0); tilt.position.y = Math.sin(o * PI) * 0.05; } };
  },
};
/** Dresses an imported model for work. `size` is its box in the resting pose, without the parts that fold away. */
export function adapt(id, inner, size, clips, attach) {
  const root = new THREE.Group(); root.add(inner); const m = ADAPT[id](root, inner, size, clips); m.anim({ open: 0, alert: 0, on: 1 }, 0, 0, { secured: true });
  const at = { ...attach }; if (m.hold) at.hold = m.hold; const shy = m.tuck; if (shy) shy.visible = false; m.reach = reach(root); if (shy) shy.visible = true; return Object.assign(m, { root, attach: at });
}
