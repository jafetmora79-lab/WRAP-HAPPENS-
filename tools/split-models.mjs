// Cuts the moving parts out of models that arrive as one fused surface, and hangs them on pivots:
//   node tools/split-models.mjs <rawDir> <outDir> [names]      reads fan.glb, teeth.glb, jack.glb and robot.glb
// Shape, UVs, normals and textures stay as supplied. Triangles are clipped exactly along the cut, and every cut is closed with
// a flat lid coloured from a spot on the model's own texture. Run the result through optimize-models.mjs --keep-rig.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import path from 'node:path';

const [raw, out] = process.argv.slice(2); if (!out) { console.error('usage: split-models.mjs <rawDir> <outDir>'); process.exit(1); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// a vertex is [x, y, z, nx, ny, nz, u, v]; a surface is a flat list of triangles of them
async function open(file, meshName) {
  const doc = await io.read(path.join(raw, file)), root = doc.getRoot(), node = root.listNodes().find((n) => n.getMesh() && (!meshName || n.getName() === meshName)), prim = node.getMesh().listPrimitives()[0], A = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((s) => prim.getAttribute(s).getArray()), I = prim.getIndices().getArray();
  const v = (i) => [A[0][i * 3], A[0][i * 3 + 1], A[0][i * 3 + 2], A[1][i * 3], A[1][i * 3 + 1], A[1][i * 3 + 2], A[2][i * 2], A[2][i * 2 + 1]], tris = []; for (let i = 0; i < I.length; i += 3) tris.push([v(I[i]), v(I[i + 1]), v(I[i + 2])]);
  const { data, info } = await sharp(prim.getMaterial().getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const colour = (t) => { const u = (t[0][6] + t[1][6] + t[2][6]) / 3, w = (t[0][7] + t[1][7] + t[2][7]) / 3, o = (Math.min(info.height - 1, (w * info.height) | 0) * info.width + Math.min(info.width - 1, (u * info.width) | 0)) * 3; return [data[o], data[o + 1], data[o + 2]]; };
  return { doc, node, prim, tris, colour };
}
const mid = (t) => [0, 1, 2].map((a) => (t[0][a] + t[1][a] + t[2][a]) / 3);
/** Clips along a plane (axis = at), but only the triangles `where` picks. Everything comes back, now lying on one side or the other. */
function slice(tris, axis, at, where) {
  const res = [], edge = []; for (const t of tris) {
    const d = t.map((v) => v[axis] - at); if (!where(mid(t)) || d.every((x) => x >= 0) || d.every((x) => x <= 0)) { res.push(t); continue; }
    const side = [[], []], cut = []; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], da = d[i], db = d[(i + 1) % 3]; if (da >= 0) side[0].push(a); if (da <= 0) side[1].push(a); if (da * db < 0) { const k = da / (da - db), m = a.map((x, q) => x + (b[q] - x) * k); m[axis] = at; side[0].push(m); side[1].push(m); cut.push(m); } }
    for (const p of side) for (let i = 1; i + 1 < p.length; i++) res.push([p[0], p[i], p[i + 1]]); edge.push(...cut);
  }
  return { tris: res, edge };
}
/** Sorts triangles into connected pieces, treating a cut as a gap: two triangles touch only where `joined` allows it. */
function pieces(tris, sideOf) {
  const key = new Map(), par = [], find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, id = (v, s) => { const k = `${Math.round(v[0] * 5e4)},${Math.round(v[1] * 5e4)},${Math.round(v[2] * 5e4)},${s}`; let i = key.get(k); if (i === undefined) { key.set(k, (i = par.length)); par.push(i); } return i; };
  const first = tris.map((t) => { const s = sideOf(mid(t)), q = t.map((v) => id(v, sideOf(v) === 'on' ? s : '')), r = find(q[0]); par[find(q[1])] = r; par[find(q[2])] = r; return q[0]; }), m = new Map(); tris.forEach((t, i) => { const r = find(first[i]); if (!m.has(r)) m.set(r, []); m.get(r).push(t); }); return [...m.values()].sort((a, b) => b.length - a.length);
}
/** A flat lid over a cut: the outline of its edge points, facing `dir` along the axis, coloured like the triangle `like`. */
function lid(edge, axis, at, dir, uv) {
  const [U, V] = [0, 1, 2].filter((a) => a !== axis), pts = edge.map((v) => [v[U], v[V]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, hull = [...half(pts), ...half([...pts].reverse())];
  const vert = ([a, b]) => { const v = [0, 0, 0, 0, 0, 0, ...uv]; v[U] = a; v[V] = b; v[axis] = at; v[3 + axis] = dir; return v; }, flip = (axis === 1 ? -1 : 1) * dir < 0, res = []; for (let i = 1; i + 1 < hull.length; i++) { const t = [vert(hull[0]), vert(hull[i]), vert(hull[i + 1])]; res.push(flip ? t.reverse() : t); } return res;
}
const uvOf = (tris) => { const t = tris[tris.length >> 1]; return [(t[0][6] + t[1][6] + t[2][6]) / 3, (t[0][7] + t[1][7] + t[2][7]) / 3]; };
const box = (tris) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const t of tris) for (const v of t) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); } return { lo, hi, c: lo.map((x, a) => (x + hi[a]) / 2) }; };
/** Adds a part under `parent` with its origin at `pivot` (both in the model's own space). */
function part(s, parent, name, tris, pivot = [0, 0, 0], off = [0, 0, 0]) {
  const { doc, prim } = s, buf = doc.getRoot().listBuffers()[0], seen = new Map(), P = [], N = [], T = [], I = []; for (const t of tris) for (const v of t) { const k = v.map((x) => x.toFixed(6)).join(); let i = seen.get(k); if (i === undefined) { i = seen.size; seen.set(k, i); P.push(v[0] - pivot[0], v[1] - pivot[1], v[2] - pivot[2]); N.push(v[3], v[4], v[5]); T.push(v[6], v[7]); } I.push(i); }
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf), p = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T))).setIndices(acc('SCALAR', new Uint32Array(I))).setMaterial(prim.getMaterial());
  const n = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(p)).setTranslation(off); parent.addChild(n); return n;
}
const pivot = (s, parent, name, at) => { const n = s.doc.createNode(name).setTranslation(at); parent.addChild(n); return n; };
const say = (name, o) => console.log(name, Object.entries(o).map(([k, t]) => { const b = box(t); return `${k} ${t.length}t [${b.lo.map((x) => x.toFixed(2))}] [${b.hi.map((x) => x.toFixed(2))}]`; }).join('\n     '));
const red = (q) => q[0] > 120 && q[1] < 90 && q[2] < 90, sum = (q) => q[0] + q[1] + q[2];

/** Where two parts were cast into each other there is no gap to cut along. Certain triangles name their part (`seed`), and the name
 *  spreads over touching triangles of the same `paint` first, over anything left afterwards. */
function spread(tris, seed, paint, apart) {
  const at = new Map(), near = tris.map((t, i) => t.map((v) => { const k = `${Math.round(v[0] * 5e4)},${Math.round(v[1] * 5e4)},${Math.round(v[2] * 5e4)}`; let l = at.get(k); if (!l) at.set(k, (l = [])); l.push(i); return l; })), m = tris.map(mid), name = tris.map((t, i) => seed(m[i], t)), kind = tris.map(paint);
  for (const strict of [true, false]) { let wave = name.flatMap((n, i) => (n ? [i] : [])); while (wave.length) { const next = []; for (const i of wave) for (const l of near[i]) for (const j of l) if (!name[j] && (!strict || kind[i] === kind[j]) && !apart?.(m[i], m[j])) { name[j] = name[i]; next.push(j); } wave = next; } }
  const res = {}; tris.forEach((t, i) => (res[name[i] || 'lost'] ??= []).push(t)); for (const k in res) { const p = pieces(res[k], () => ''); res[k] = p.filter((q, i) => !i || q.length > p[0].length * 0.02).flat(); } return res;      // crumbs left along a break are swept up
}
async function fan() {
  const s = await open('fan.glb'), Z = 0.19, Y = -0.13, shaft = [-0.008, 0.252], hoopAt = 0.245;
  // two cuts: the shaft behind the hub and the post under the motor. The rest is told apart by place and by paint
  const neck = (m) => Math.hypot(m[0] - shaft[0], m[1] - shaft[1]) < 0.2 && Math.abs(m[2] - Z) < 0.06, post = (m) => Math.hypot(m[0], m[2]) < 0.14 && Math.abs(m[1] - Y) < 0.08, a = slice(s.tris, 2, Z, neck), b = slice(a.tris, 1, Y, post), t = b.tris;
  const paint = (q) => { const c = s.colour(q); return red(c) ? 'red' : sum(c) < 230 ? 'dark' : c[1] > c[0] && sum(c) > 330 ? 'mint' : 'worn'; }, R0 = (m) => Math.hypot(m[0] - shaft[0], m[1] - shaft[1]), H = (m) => Math.hypot(m[0], m[1] - hoopAt);
  const seed = (m, q) => { const k = paint(q); if (m[1] < -0.52 && m[2] > 0.36 && Math.abs(m[0]) < 0.12 && k === 'red') return 'knob'; if (m[1] < -0.55) return 'stand'; if (post(m)) return m[1] > Y ? 'motor' : 'stand'; if (neck(m) && R0(m) < 0.19) return m[2] > Z ? 'rotor' : 'motor'; if (m[2] < 0.05 && m[1] > -0.1) return 'motor'; if (m[2] > 0.05 && m[2] < 0.36 && H(m) > 0.56 && (k === 'dark' || H(m) > 0.66 && m[1] > -0.2)) return 'hoop'; if (m[1] > -0.35 && m[2] > 0.18 && H(m) < 0.6 && k === 'red') return 'rotor'; if (k === 'mint' && m[1] < -0.3) return 'stand'; return null; };
  const { rotor, hoop, motor, stand, knob } = spread(t, seed, paint), dark = uvOf(rotor.filter((q) => red(s.colour(q)))), brass = uvOf(stand.filter((q) => Math.hypot(mid(q)[0], mid(q)[2]) < 0.1 && mid(q)[1] > -0.35)), green = uvOf(motor.filter((q) => paint(q) === 'mint'));
  rotor.push(...lid(a.edge, 2, Z, -1, dark)); motor.push(...lid(a.edge, 2, Z, 1, green), ...lid(b.edge, 1, Y, -1, green)); stand.push(...lid(b.edge, 1, Y, 1, brass));
  say('fan ', { rotor, hoop, motor, stand, knob }); const kb = box(knob), root = pivot(s, s.doc.getRoot().listScenes()[0], 'FanRoot', [0, 0, 0]), P = [0, Y, 0], R = [...shaft, Z], sub = (x, y) => x.map((v, i) => v - y[i]);
  part(s, root, 'Base', stand); const head = pivot(s, root, 'HeadPivot', P); part(s, head, 'Motor', motor, P); part(s, head, 'Frame', hoop, P); const spin = pivot(s, head, 'RotorPivot', sub(R, P)); part(s, spin, 'Blades', rotor, R); const press = pivot(s, root, 'PowerButton', kb.c); part(s, press, 'ButtonCap', knob, kb.c);
  s.node.dispose(); await io.write(path.join(out, 'fan.glb'), s.doc);
}
async function teeth() {
  // the jaws are one casting: they are sawn apart level with the corners of the mouth, and the back teeth stay with their own jaw
  const s = await open('teeth.glb'), X = -0.712, Y = 0.045, back = (m) => m[2] < -0.1 && Math.abs(m[1] - Y) < 0.12, shank = (m) => m[0] < -0.66 && Math.hypot(m[1] + 0.137, m[2] + 0.012) < 0.2 && Math.abs(m[0] - X) < 0.06, paint = (q) => (s.colour(q)[1] > 120 ? 'tooth' : 'gum');
  const a = slice(s.tris, 0, X, shank), b = slice(a.tris, 1, Y, back);
  const seed = (m, q) => { const k = paint(q); if (m[0] < X) return 'key'; if (m[0] < -0.62 && m[1] < 0.06) return 'lower'; if (m[1] > 0.12) return 'upper'; if (m[1] < -0.13) return 'lower'; if (k === 'gum') return m[2] < -0.1 || m[0] < 0 ? (m[1] > Y ? 'upper' : 'lower') : null; return m[1] > 0.02 ? 'upper' : m[1] < -0.075 ? 'lower' : null; };
  const { upper, lower, key } = spread(b.tris, seed, paint), gum = uvOf(lower.filter((q) => { const c = s.colour(q); return c[0] < 160 && red(c) && mid(q)[2] < -0.4; })), brass = uvOf(key.filter((q) => s.colour(q)[1] > 80));
  const rear = b.edge.filter((v) => v[2] < -0.12), zones = [(v) => v[2] < -0.42, (v) => v[0] < -0.38, (v) => v[0] > 0.6].map((f) => rear.filter(f)); for (const z of zones) if (z.length > 2) { upper.push(...lid(z, 1, Y, -1, gum)); lower.push(...lid(z, 1, Y, 1, gum)); } lower.push(...lid(a.edge, 0, X, -1, brass)); key.push(...lid(a.edge, 0, X, 1, brass));
  say('teeth', { upper, lower, key }); const hinge = [0, 0.24, -0.31], shaft = [X, -0.137, -0.012], root = pivot(s, s.doc.getRoot().listScenes()[0], 'TeethRoot', [0, 0, 0]); part(s, root, 'LowerJaw', lower); part(s, pivot(s, root, 'UpperJawPivot', hinge), 'UpperJaw', upper, hinge); part(s, pivot(s, root, 'WindingKeyPivot', shaft), 'WindingKey', key, shaft);
  s.node.dispose(); await io.write(path.join(out, 'teeth.glb'), s.doc);
}
/** The box keeps everything it came with; only its little crank is set free, so that it can turn and be folded away. */
async function jack() {
  const s = await open('jack.glb', 'Case'), X = 0.385, near = (m) => m[0] > 0.34, a = slice(s.tris, 0, X, near), crank = a.tris.filter((q) => mid(q)[0] > X), rest = a.tris.filter((q) => mid(q)[0] <= X), hole = box([a.edge.slice(0, 3), ...a.edge.map((v) => [v, v, v])]), at = [X, hole.c[1], hole.c[2]];
  const brass = uvOf(crank.filter((q) => mid(q)[0] < X + 0.04)); crank.push(...lid(a.edge, 0, X, -1, brass)); rest.push(...lid(a.edge, 0, X, 1, brass)); say('jack', { rest, crank });
  const n = part(s, s.doc.getRoot().listScenes()[0], 'CaseBody', rest); const mesh = n.getMesh(); n.dispose(); s.node.setMesh(mesh); part(s, pivot(s, s.node, 'CrankPivot', at), 'Crank', crank, at); s.prim.dispose(); await io.write(path.join(out, 'jack.glb'), s.doc);
}
/** The robot: head, key, arms, forearms, legs and shins. Everything is cut square to its own limb; the elbows run at a slant, so there the
 *  model is turned under the saw and back again. */
async function robot() {
  const s = await open('robot.glb'), KEY = 0.745, NECK = 0.3, SX = 0.288, HIP = -0.372, KNEE = -0.553, TILT = 0.72, side = (m) => (m[0] < 0 ? 'L' : 'R'), paint = (t) => { const c = s.colour(t); return red(c) ? 'red' : c[1] > c[0] ? 'teal' : 'brass'; };
  const turn = (t, a) => { const c = Math.cos(a), n = Math.sin(a); return t.map((v) => [v[0], v[1] * c - v[2] * n, v[1] * n + v[2] * c, v[3], v[4] * c - v[5] * n, v[4] * n + v[5] * c, v[6], v[7]]); };
  let k = slice(s.tris, 1, KEY, (m) => m[1] > 0.7), n = slice(k.tris, 1, NECK, (m) => Math.abs(m[1] - NECK) < 0.04 && Math.abs(m[0]) < 0.2), t = n.tris; const sh = {}, hip = {}, knee = {}, elbow = {};
  for (const q of [-1, 1]) { const id = q < 0 ? 'L' : 'R', a = slice(t, 0, q * SX, (m) => Math.abs(m[0] - q * SX) < 0.05 && m[1] > 0.04 && m[1] < 0.29); sh[id] = a.edge; const b = slice(a.tris, 1, HIP, (m) => m[0] * q > 0.06 && m[0] * q < 0.3 && Math.abs(m[1] - HIP) < 0.05 && m[2] < 0.06); hip[id] = b.edge; const c = slice(b.tris, 1, KNEE, (m) => m[0] * q > 0 && Math.abs(m[0]) < 0.3 && Math.abs(m[1] - KNEE) < 0.05); knee[id] = c.edge; t = c.tris; }
  // the forearm hangs forward and down: turned by TILT it hangs straight, and is cut just below the brass ball
  const E0 = [0.53, -0.1, -0.05], cutAt = Number(process.env.ELBOW || -0.075), low = turn([[...E0, 0, 0, 0, 0, 0]], TILT)[0][1] + cutAt, arm = (m) => Math.abs(m[0]) > 0.33 && m[1] < 0.25;
  const isArm = t.map((q) => { const m = mid(q); return Math.abs(m[0]) >= SX - 1e-6 && m[1] > -0.5 && m[1] < 0.29; }), arms = t.filter((q, i) => isArm[i]), rest = t.filter((q, i) => !isArm[i]), e = slice(arms.map((q) => turn(q, TILT)), 1, low, () => true), P = { Body: rest.filter((q) => { const m = mid(q); return m[1] < NECK && m[1] > HIP || m[1] <= HIP && m[1] > -0.5 && Math.abs(m[0]) < 0.06 || m[1] <= HIP && m[1] > -0.42 && m[2] > 0.045; }) }, used = new Set(P.Body);
  P.Key = rest.filter((q) => mid(q)[1] >= KEY); P.Head = rest.filter((q) => mid(q)[1] >= NECK && mid(q)[1] < KEY); for (const id of ['L', 'R']) { const own = rest.filter((q) => !used.has(q) && mid(q)[1] <= HIP && side(mid(q)) === id); P[`Leg${id}`] = own.filter((q) => mid(q)[1] > KNEE); P[`Shin${id}`] = own.filter((q) => mid(q)[1] <= KNEE); elbow[id] = e.edge.filter((v) => (v[0] < 0) === (id === 'L')); const mine = e.tris.filter((q) => side(mid(q)) === id); P[`Arm${id}`] = mine.filter((q) => mid(q)[1] > low); P[`Fore${id}`] = mine.filter((q) => mid(q)[1] <= low); }
  const tone = (list, f) => uvOf(list.filter((q) => paint(q) === f)), brass = tone(P.Key, 'brass'), teal = tone(P.Body, 'teal'), scarlet = tone(P.Head, 'red');
  P.Key.push(...lid(k.edge, 1, KEY, -1, brass)); P.Head.push(...lid(k.edge, 1, KEY, 1, brass), ...lid(n.edge, 1, NECK, -1, brass)); P.Body.push(...lid(n.edge, 1, NECK, 1, brass));
  for (const id of ['L', 'R']) { const q = id === 'L' ? -1 : 1; P.Body.push(...lid(sh[id], 0, q * SX, q, brass), ...lid(hip[id], 1, HIP, -1, teal)); P[`Arm${id}`].push(...lid(elbow[id], 1, low, -1, brass)); P[`Fore${id}`].push(...lid(elbow[id], 1, low, 1, brass)); P[`Leg${id}`].push(...lid(hip[id], 1, HIP, 1, teal), ...lid(knee[id], 1, KNEE, -1, brass)); P[`Shin${id}`].push(...lid(knee[id], 1, KNEE, 1, brass)); for (const w of ['Arm', 'Fore']) P[w + id] = P[w + id].map((x) => turn(x, -TILT)); P[`Arm${id}`].push(...lid(sh[id], 0, q * SX, -q, brass)); }
  say('robot', P); const root = pivot(s, s.doc.getRoot().listScenes()[0], 'RobotRoot', [0, 0, 0]), sub = (x, y) => x.map((v, i) => v - y[i]), hang = (parent, from, name, at) => { const o = pivot(s, parent, `${name}Pivot`, sub(at, from)); part(s, o, name, P[name], at); return o; }, O = [0, 0, 0], neck = [0, NECK, -0.06];
  part(s, root, 'Body', P.Body); const head = hang(root, O, 'Head', neck); hang(head, neck, 'Key', [box([k.edge.slice(0, 3), ...k.edge.map((v) => [v, v, v])]).c[0], KEY, -0.065]);
  for (const [id, q] of [['L', -1], ['R', 1]]) { const A = [q * SX, 0.17, -0.06], E = [q * E0[0], E0[1], E0[2]], H = [q * 0.16, HIP, -0.058], K = [q * 0.16, -0.5, -0.063]; hang(hang(root, O, `Arm${id}`, A), A, `Fore${id}`, E); hang(hang(root, O, `Leg${id}`, H), H, `Shin${id}`, K); }
  s.node.dispose(); await io.write(path.join(out, 'robot.glb'), s.doc);
}
const jobs = { fan, teeth, jack, robot }, only = process.argv.slice(4); await Promise.all(Object.keys(jobs).filter((n) => !only.length || only.includes(n)).map((n) => jobs[n]()));
