// Procedural presents. Each builder returns { root, size, anim(pose, t, dt, gift), attach } standing on y = 0, facing +z, longest side about 1.
// The eight non-animal gifts are final art; the seven animals here are cheap stand-ins for missing GLBs.
import * as THREE from 'three';
import { geo, put, group, mat, glow, eyes, shadows, canvasTexture } from './kit.js';

const done = (root, size, anim, attach = {}) => { shadows(root); return { root, size: new THREE.Vector3(...size), anim, attach }; };

const BUILD = {
  basketball() {
    const r = group(), b = group(r, 0, 0.5, 0);
    const tex = canvasTexture(512, 256, (x, w, h) => {
      x.fillStyle = '#c8622a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { x.fillStyle = i % 2 ? '#a94e1f' : '#db7a3d'; x.globalAlpha = 0.4; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); } x.globalAlpha = 1;
      x.strokeStyle = '#2b1a14'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); for (const q of [0, 0.5, 1]) { x.moveTo(q * w, 0); x.lineTo(q * w, h); } x.stroke();
      for (const q of [0.25, 0.75]) { x.beginPath(); x.ellipse(q * w, h / 2, w * 0.115, h * 0.36, 0, 0, 7); x.stroke(); }
    });
    put(b, new THREE.SphereGeometry(0.5, 14, 10), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, flatShading: true }));
    const face = group(r, 0, 0.55, 0.36); eyes(face, 0.06, 0.05, 0.15, 0.1, 0.35); put(face, geo.torus(0.09, 0.02, 4, 8, 3), 'black', [0, -0.1, 0.1]);
    return done(r, [1, 1, 1], (p, t, dt, g) => { if (p.moving && !g.secured) { b.rotation.x += dt * 5 * g.speed; } face.position.y = 0.55 + Math.sin(t * 9) * 0.012; });
  },
  robot() {
    const r = group(), body = group(r, 0, 0.3, 0);
    put(body, geo.box(0.5, 0.42, 0.36, 0.05), '#4e8f8a', [0, 0.2, 0]); put(body, geo.box(0.34, 0.2, 0.03, 0.01), 'cream', [0, 0.22, 0.19]);
    for (let i = 0; i < 3; i++) put(body, geo.cyl(0.035, 0.035, 0.04, 8), ['red', 'gold', 'green'][i], [-0.1 + i * 0.1, 0.22, 0.21], [Math.PI / 2, 0, 0]);
    const head = group(body, 0, 0.45, 0); put(head, geo.cyl(0.08, 0.1, 0.08, 8), 'iron', [0, 0, 0]); put(head, geo.box(0.42, 0.26, 0.32, 0.05), '#5da39d', [0, 0.17, 0]);
    for (const s of [-1, 1]) { put(head, geo.cyl(0.07, 0.07, 0.05, 10), glow('#ffd36b', 1.1), [s * 0.1, 0.19, 0.16], [Math.PI / 2, 0, 0]); put(head, geo.cyl(0.05, 0.05, 0.1, 8), 'brass', [s * 0.24, 0.17, 0], [0, 0, Math.PI / 2]); put(head, geo.box(0.14, 0.03, 0.03, 0), 'black', [s * 0.1, 0.28, 0.17], [0, 0, -s * 0.35]); }
    put(head, geo.box(0.2, 0.05, 0.02, 0), 'black', [0, 0.08, 0.165]); put(head, geo.cyl(0.015, 0.015, 0.14, 5), 'brass', [0, 0.36, 0]); put(head, geo.ball(0.04), 'red', [0, 0.45, 0]);
    const legs = [-1, 1].map((s) => { const l = group(r, s * 0.13, 0.3, 0); put(l, geo.cyl(0.05, 0.05, 0.22, 7), 'iron', [0, -0.12, 0]); put(l, geo.box(0.18, 0.1, 0.28, 0.03), 'red', [0, -0.25, 0.04]); return l; });
    const arms = [-1, 1].map((s) => { const a = group(body, s * 0.3, 0.34, 0); put(a, geo.ball(0.07), 'brass'); put(a, geo.cyl(0.045, 0.045, 0.26, 7), 'iron', [s * 0.03, -0.14, 0]); put(a, geo.torus(0.06, 0.025, 4, 8, 4.4), 'red', [s * 0.03, -0.31, 0], [0, 0, 2]); return a; });
    const key = group(body, 0, 0.24, -0.24); put(key, geo.cyl(0.025, 0.025, 0.16, 6), 'brass', [0, 0, 0], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) put(key, geo.torus(0.085, 0.028, 5, 10), 'brass', [s * 0.1, 0, -0.08]);
    let ph = 0;
    return done(r, [0.7, 1, 0.55], (p, t, dt, g) => { const v = g.secured ? 0 : p.moving * (1 - p.unwind); ph += dt * 9 * v * g.speed; legs.forEach((l, i) => (l.rotation.x = Math.sin(ph + i * Math.PI) * 0.55 * Math.min(1, v * 2))); arms.forEach((l, i) => (l.rotation.x = -Math.sin(ph + i * Math.PI) * 0.6)); body.rotation.z = Math.sin(ph) * 0.07; key.rotation.z += dt * (6 * v + 0.0); head.rotation.y = Math.sin(t * 1.3) * 0.12; head.rotation.x = g.secured ? 0.22 : 0; });
  },
  cactus() {
    const r = group(), g0 = group(r, 0, 0.3, 0);
    put(r, geo.cyl(0.29, 0.2, 0.3, 9), '#b4633a', [0, 0.15, 0]); put(r, geo.cyl(0.32, 0.31, 0.08, 9), '#c4744a', [0, 0.3, 0]); put(r, geo.cyl(0.27, 0.27, 0.02, 9), '#4a3021', [0, 0.34, 0]);
    const green = '#5c8f48', limb = (par, x, y, h, rad, z = 0) => { put(par, geo.cyl(rad, rad * 0.95, h, 8), green, [x, y + h / 2, z]); put(par, geo.ball(rad, 1), green, [x, y + h, z]); };
    limb(g0, 0, 0.02, 0.42, 0.2); for (const s of [-1, 1]) { put(g0, geo.cyl(0.08, 0.08, 0.2, 7), green, [s * 0.25, 0.2 + s * 0.05, 0], [0, 0, 1.57]); limb(g0, s * 0.35, 0.18 + s * 0.05, 0.16, 0.09); }
    const spike = geo.cone(0.018, 0.13, 4), n = 46; const im = new THREE.InstancedMesh(spike, mat('cream'), n), m = new THREE.Object3D(); im.castShadow = true;
    for (let i = 0; i < n; i++) { const a = i * 2.4, y = 0.05 + (i / n) * 0.5, arm = i % 4 === 0 ? (i % 8 ? 1 : -1) : 0, R = arm ? 0.12 : 0.24; m.position.set(arm * 0.35 + Math.cos(a) * R, arm ? 0.2 + (i % 5) * 0.05 : y, Math.sin(a) * R); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize()); m.updateMatrix(); im.setMatrixAt(i, m.matrix); } g0.add(im);
    eyes(g0, 0.36, 0.17, 0.085, 0.05, 0.0); put(g0, geo.torus(0.05, 0.013, 4, 8, 3.1), 'black', [0, 0.27, 0.2], [0, 0, Math.PI]); put(g0, geo.ball(0.075, 0), '#d9677e', [0.04, 0.66, 0]); put(g0, geo.ball(0.04, 0), 'gold', [0.04, 0.72, 0]);
    return done(r, [0.88, 1, 0.64], (p, t, dt, g) => { g0.rotation.z = Math.sin(t * 2.1) * (g.secured ? 0.02 : 0.07); g0.scale.y = 1 + Math.sin(t * 4.2) * 0.012; }, { pads: [[0, 0.98, 0], [-0.4, 0.66, 0.05], [0.4, 0.76, 0.05]], padSize: 0.25 });
  },
  jack() {
    const r = group(); const S = 0.62;
    const face = canvasTexture(128, 128, (x) => { x.fillStyle = '#35598c'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#e9c766'; x.lineWidth = 9; x.strokeRect(7, 7, 114, 114); x.fillStyle = '#c33f33'; x.beginPath(); x.moveTo(64, 22); x.lineTo(106, 64); x.lineTo(64, 106); x.lineTo(22, 64); x.fill(); x.fillStyle = '#f1e3c6'; x.font = '900 52px Georgia'; x.textAlign = 'center'; x.fillText('J', 64, 82); });
    put(r, geo.box(S, S * 0.92, S, 0.02), new THREE.MeshStandardMaterial({ map: face, roughness: 0.75 }), [0, S * 0.46, 0]);
    const lid = group(r, 0, S * 0.93, -S / 2); put(lid, geo.box(S + 0.04, 0.07, S + 0.04, 0.02), 'red', [0, 0.03, S / 2]); const latch = put(lid, geo.box(0.12, 0.12, 0.05, 0.01), 'brass', [0, -0.02, S + 0.02]);
    const crank = group(r, S / 2, S * 0.45, 0); put(crank, geo.cyl(0.03, 0.03, 0.12, 6), 'brass', [0.05, 0, 0], [0, 0, 1.57]); put(crank, geo.box(0.03, 0.18, 0.04, 0), 'brass', [0.11, 0.07, 0]); put(crank, geo.ball(0.04), 'red', [0.15, 0.15, 0]);
    const pop = group(r, 0, S * 0.9, 0), coil = []; for (let i = 0; i < 7; i++) coil.push(put(pop, geo.torus(0.13, 0.022, 4, 10), 'steel', [0, 0, 0], [Math.PI / 2 + 0.12, 0, 0]));
    const head = group(pop); put(head, geo.ball(0.17, 1), '#f0d2b0', [0, 0.14, 0]); eyes(head, 0.18, 0.13, 0.065, 0.045, -0.25); put(head, geo.ball(0.045), 'red', [0, 0.12, 0.17]); put(head, geo.torus(0.075, 0.02, 4, 8, 3.1), 'red', [0, 0.08, 0.14], [0, 0, Math.PI]);
    for (const s of [-1, 1]) { put(head, geo.cone(0.09, 0.32, 6), s < 0 ? 'green' : 'red', [s * 0.14, 0.33, 0], [0, 0, -s * 0.8]); put(head, geo.ball(0.04), 'gold', [s * 0.26, 0.42, 0]); } for (let i = 0; i < 8; i++) put(head, geo.cone(0.05, 0.12, 4), i % 2 ? 'cream' : 'gold', [Math.cos(i * 0.785) * 0.12, -0.02, Math.sin(i * 0.785) * 0.12], [Math.sin(i * 0.785) * 1.2, 0, -Math.cos(i * 0.785) * 1.2]);
    let wob = 0;
    return done(r, [0.8, 0.68, 0.66], (p, t, dt) => { const o = p.open, h = o * 0.62; wob += dt; pop.visible = o > 0.05; coil.forEach((c, i) => (c.position.y = (i / 7) * h)); head.position.y = h; head.position.x = Math.sin(t * 9) * 0.06 * o; head.rotation.z = -Math.sin(t * 9) * 0.25 * o; head.rotation.y = Math.sin(t * 3.4) * 0.5 * o; head.scale.setScalar(0.4 + 0.6 * Math.min(1, o * 1.4)); lid.rotation.x = -o * 1.9 - (p.alert ? Math.abs(Math.sin(t * 34)) * 0.2 : 0); latch.position.z = S + 0.02; crank.rotation.x += dt * (p.alert ? 14 : 1.2); }, { bands: false });
  },
  umbrella() {
    const r = group(), tilt = group(r, 0, 0.06, 0), panels = [], colors = ['red', 'cream'];
    put(tilt, geo.cyl(0.024, 0.024, 0.92, 7), 'woodDark', [0, 0.46, 0]); put(tilt, geo.torus(0.09, 0.026, 6, 10, 3.3), 'wood', [0.09, 0.03, 0], [0, 0, Math.PI]); put(tilt, geo.cone(0.03, 0.12, 6), 'brass', [0, 0.97, 0]);
    const shape = new THREE.BufferGeometry(); // one gore, hinged at the tip
    shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.215, -0.52, 0.03, 0, -0.5, 0.1, 0, 0, 0, 0, -0.5, 0.1, 0.215, -0.52, 0.03], 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)); shape.computeVertexNormals();
    for (let i = 0; i < 8; i++) { const y = group(tilt, 0, 0.93, 0); y.rotation.y = (i * Math.PI) / 4; const h = group(y); put(h, shape, mat(colors[i % 2], { side: THREE.DoubleSide })); put(h, geo.cyl(0.008, 0.008, 0.5, 4), 'iron', [0, -0.26, 0.05], [-0.12, 0, 0]); panels.push(h); }
    const f = group(tilt, 0, 0.42, 0.13); eyes(f, 0.04, 0, 0.06, 0.05, 0.4);
    return done(r, [0.62, 1.05, 0.5], (p, t, dt, g) => { panels.forEach((h) => { h.rotation.x = -(0.04 + p.open * 1.02) ; h.scale.x = 0.42 + p.open * 0.6; }); tilt.rotation.z = 0.12 * Math.sin(t * 2) * (g.secured ? 0.1 : 1) + (p.alert ? Math.sin(t * 40) * 0.07 : 0); tilt.position.y = 0.06 + p.open * 0.05; f.position.z = 0.13 + p.open * 0.02; });
  },
  fan() {
    const r = group(); put(r, geo.cyl(0.27, 0.31, 0.09, 12), '#4b7d86', [0, 0.05, 0]); const sw = put(r, geo.box(0.12, 0.07, 0.1, 0.02), glow('#ff3b2a', 1.3), [0, 0.12, 0.2]); put(r, geo.cyl(0.05, 0.06, 0.24, 8), 'steel', [0, 0.2, 0]);
    const head = group(r, 0, 0.62, 0); put(head, geo.cyl(0.13, 0.1, 0.24, 10), '#4b7d86', [0, 0, -0.14], [Math.PI / 2, 0, 0]);
    for (const z of [0.12, -0.02]) { put(head, geo.torus(0.4, 0.018, 5, 20), 'brass', [0, 0, z]); } for (let i = 0; i < 12; i++) put(head, geo.box(0.39, 0.011, 0.011, 0), 'brass', [Math.cos(i * 0.5236) * 0.2, Math.sin(i * 0.5236) * 0.2, 0.14], [0, 0, i * 0.5236]);
    const blades = group(head, 0, 0, 0.04); for (let i = 0; i < 4; i++) { const b = group(blades); b.rotation.z = (i * Math.PI) / 2; put(b, geo.box(0.15, 0.3, 0.02, 0.01), 'cream', [0, 0.2, 0], [0, 0.45, 0]); }
    put(head, geo.cyl(0.09, 0.09, 0.05, 10), 'red', [0, 0, 0.16], [Math.PI / 2, 0, 0]); const f = group(head, 0, 0.02, 0.18); eyes(f, 0.02, 0, 0.055, 0.045, 0.5);
    let spin = 20; return done(r, [0.84, 1.03, 0.62], (p, t, dt, g) => { spin += ((p.on ? 26 + p.alert * 14 : 0) - spin) * Math.min(1, dt * 2.4); blades.rotation.z += spin * dt; head.rotation.y = p.on ? Math.sin(t * 1.6) * 0.22 : 0; head.rotation.x = p.on ? 0 : 0.35; sw.material = p.on ? glow('#ff3b2a', 1.3) : mat('#5a2420'); r.position.x = p.on ? Math.sin(t * 60) * 0.004 : 0; });
  },
  magnet() {
    const r = group(), m = group(r, 0, 0.52, 0); const arc = 9, R = 0.3;
    for (let i = 0; i < arc; i++) { const a = (i / (arc - 1)) * Math.PI; put(m, geo.box(0.2, 0.15, 0.24, 0.02), 'red', [Math.cos(a) * R, Math.sin(a) * R, 0], [0, 0, a]); }
    for (const s of [-1, 1]) { put(m, geo.box(0.2, 0.26, 0.24, 0.02), 'red', [s * R, -0.12, 0]); put(m, geo.box(0.21, 0.2, 0.25, 0.02), 'steel', [s * R, -0.34, 0]); }
    eyes(m, 0.3, 0.12, 0.09, 0.06, 0.45); put(m, geo.box(0.12, 0.025, 0.02, 0), 'black', [0, 0.2, 0.13]);
    const rings = [0, 1, 2].map(() => { const q = new THREE.Mesh(geo.torus(0.42, 0.012, 4, 20), new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, depthWrite: false })); q.rotation.x = Math.PI / 2; r.add(q); return q; });
    return done(r, [0.82, 0.98, 0.3], (p, t, dt, g) => { m.position.y = 0.52 + (g.secured ? 0 : Math.sin(t * 5) * 0.03); m.rotation.z = p.alert * Math.sin(t * 18) * 0.05; rings.forEach((q, i) => { const k = (t * 0.7 + i / 3) % 1; q.visible = !g.secured && p.alert > 0.05; q.scale.setScalar(2.6 - k * 2.2); q.position.y = 0.1 + k * 0.2; q.material.opacity = Math.sin(k * Math.PI) * 0.7 * p.alert; }); }, { shield: true });
  },
  teeth() {
    const r = group(), gum = '#c9546a'; const jaw = (par, dir) => { put(par, geo.box(0.72, 0.17, 0.5, 0.06), gum, [0, dir * 0.13, 0]); for (let i = 0; i < 6; i++) put(par, geo.box(0.095, 0.15, 0.09, 0.025), 'white', [-0.27 + i * 0.108, dir * 0.03, 0.22]); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(par, geo.box(0.09, 0.13, 0.1, 0.025), 'white', [s * 0.32, dir * 0.03, 0.11 - i * 0.12]); };
    const low = group(r, 0, 0.26, 0), top = group(r, 0, 0.36, -0.2), t2 = group(top, 0, 0, 0.2); jaw(low, -1); jaw(t2, 1); eyes(t2, 0.3, 0.12, 0.14, 0.1, 0.3);
    const feet = [-1, 1].map((s) => put(r, geo.box(0.2, 0.09, 0.34, 0.04), 'gold', [s * 0.18, 0.045, 0.08])); const key = group(r, 0.42, 0.25, -0.05); put(key, geo.cyl(0.02, 0.02, 0.12, 5), 'brass', [0, 0, 0], [0, 0, 1.57]); put(key, geo.torus(0.07, 0.022, 4, 8), 'brass', [0.12, 0, 0], [0, 1.57, 0]);
    return done(r, [0.95, 0.8, 0.58], (p, t, dt, g) => { const o = g.secured ? 0 : p.alert ? 0.75 : Math.abs(Math.sin(t * 13)) * 0.32; top.rotation.x += (-o - top.rotation.x) * Math.min(1, dt * 30); key.rotation.x += g.secured ? 0 : dt * 5; feet.forEach((f, i) => (f.position.y = 0.045 + (g.secured ? 0 : Math.max(0, Math.sin(t * 13 + i * Math.PI)) * 0.05))); }, { bands: false, rubber: true });
  },
};
const blobAnimal = (color, belly, extras, size = [0.9, 1, 0.8]) => () => {
  const r = group(); put(r, geo.ball(0.4, 1), color, [0, 0.38, 0], [0, 0, 0], [1, 0.92, 0.95]); put(r, geo.ball(0.28, 1), belly, [0, 0.32, 0.17], [0, 0, 0], [0.9, 0.95, 0.8]); extras(r, color); return done(r, size, () => {});
};
const ears = (r, c) => { for (const s of [-1, 1]) put(r, geo.cone(0.1, 0.2, 4), c, [s * 0.2, 0.98, 0]); };
const head = (r, c, z = 0.16) => { put(r, geo.ball(0.27, 1), c, [0, 0.76, z]); eyes(r, 0.82, z + 0.2, 0.11, 0.06, 0.5); };
const STAND_IN = {
  cat: blobAnimal('#d9772e', 'cream', (r, c) => { head(r, c); ears(r, c); }), raccoon: blobAnimal('#77787c', 'cream', (r, c) => { head(r, c); ears(r, c); }),
  goose: blobAnimal('white', 'white', (r, c) => { put(r, geo.cyl(0.08, 0.11, 0.5, 7), c, [0, 0.8, 0.2]); put(r, geo.ball(0.14, 1), c, [0, 1.1, 0.22]); put(r, geo.cone(0.07, 0.2, 5), 'gold', [0, 1.08, 0.42], [1.57, 0, 0]); eyes(r, 1.14, 0.3, 0.07, 0.03, 0.5); }),
  frog: blobAnimal('#6da83c', '#cfe08e', (r) => eyes(r, 0.72, 0.18, 0.18, 0.11)), pufferfish: blobAnimal('#eab038', 'cream', (r) => eyes(r, 0.48, 0.32, 0.16, 0.09)),
  crab: blobAnimal('#cf4632', 'cream', (r, c) => { eyes(r, 0.76, 0.14, 0.12, 0.07, 0.4); for (const s of [-1, 1]) put(r, geo.ball(0.17, 1), c, [s * 0.45, 0.66, 0.1]); }),
  hedgehog: blobAnimal('#6e3f2a', 'cream', (r) => { eyes(r, 0.42, 0.34, 0.12, 0.05, 0.4); for (let i = 0; i < 14; i++) put(r, geo.cone(0.06, 0.24, 4), '#4a2a1e', [Math.cos(i) * 0.3, 0.66 + (i % 3) * 0.08, -0.05 - (i % 4) * 0.08], [-0.6, 0, -Math.cos(i) * 0.7]); }),
};
export const buildGift = (id) => (BUILD[id] || STAND_IN[id] || BUILD.basketball)();
