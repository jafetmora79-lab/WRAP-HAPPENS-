// Central GLB loader: cached, normalised, never fatal. A missing file simply means the procedural fallback stays.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODELS, PEOPLE, DECOR } from '../config/models.js';
import { KIT_GRADE } from '../config/palette.js';
import { grade } from './kit.js';
import { AUTO, autoRig, Rig, POSES } from './rigs.js';
import { ADAPT, PREPARE, adapt } from './adapters.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const ready = new Map();
const listeners = new Set();
export const onModel = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const hasModel = (id) => ready.has(id);
export const modelIds = () => [...ready.keys()].filter((id) => MODELS[id]);
export const model = (id) => ready.get(id);

/** Bytes of model that have arrived so far, for the loading screen. */
export const traffic = { bytes: 0 };
async function fetchGltf(url) {
  const res = await fetch(url);
  // dev servers answer unknown paths with index.html, so check that this really is a GLB
  if (!res.ok) throw new Error(`${res.status}`);
  let blob = res; if (res.body) blob = new Response(res.body.pipeThrough(new TransformStream({ transform(c, out) { traffic.bytes += c.byteLength; out.enqueue(c); } })));
  const buf = await blob.arrayBuffer();
  if (new DataView(buf).getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  return loader.parseAsync(buf, '');
}
/** Centres on x/z, stands it on y = 0 and scales its longest side to 1. */
function normalise(scene, cfg = {}) {
  const inner = new THREE.Group(); inner.add(scene);
  scene.rotation.y += THREE.MathUtils.degToRad(cfg.rotation || 0);
  scene.updateMatrixWorld(true);
  const aside = cfg.aside && scene.getObjectByName(cfg.aside), up = aside?.parent; aside?.removeFromParent();
  const box = new THREE.Box3().setFromObject(scene, true); up?.add(aside); const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = (cfg.scale || 1) / Math.max(size.x, size.y, size.z);
  const [ox, oy, oz] = cfg.offset || [0, 0, 0];
  scene.position.x -= c.x; scene.position.y -= box.min.y; scene.position.z -= c.z;
  inner.scale.setScalar(k); inner.position.set(ox, oy, oz);
  return { inner, size: size.multiplyScalar(k) };
}
export async function loadModel(id) {
  const cfg = MODELS[id] || PEOPLE[id];
  try {
    const gltf = await fetchGltf(`${import.meta.env.BASE_URL}assets/models/${cfg.file}`);
    PREPARE[id]?.(gltf.scene, gltf.animations); const { inner, size } = normalise(gltf.scene, cfg);
    let skinned = false; const made = AUTO[id] && autoRig(new THREE.Group().add(inner), size, AUTO[id]); if (made) { inner.removeFromParent(); inner.clear(); inner.scale.setScalar(1); inner.position.set(0, 0, 0); inner.add(...made.children); }
    inner.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; skinned ||= m.isSkinnedMesh; m.frustumCulled = !m.isSkinnedMesh; m.material.roughness = Math.max(0.7, m.material.roughness); m.material.metalness = 0; m.material.envMapIntensity = 0.6; } });
    ready.set(id, { root: inner, size, skinned, clips: gltf.animations, cfg });
    listeners.forEach((f) => f(id));
    return true;
  } catch (e) {
    console.info(`[models] ${cfg.file} not available (${e.message}); using the procedural stand-in`);
    return false;
  }
}
export function instance(id) {
  const m = ready.get(id);
  if (!m) return null;
  const root = m.skinned ? cloneRig(m.root) : m.root.clone(true);
  if (ADAPT[id]) return { size: m.size, ...adapt(id, root, m.size, m.clips, m.cfg.attach) };
  let mixer = null, walk = null;
  if (m.cfg.walk) { const clip = m.clips.find((c) => c.name === m.cfg.walk); if (clip) { mixer = new THREE.AnimationMixer(root); walk = mixer.clipAction(clip); walk.play(); } }
  const run = mixer && m.clips.find((c) => c.name === 'Running'), rig = m.skinned && POSES[id] ? new Rig(id, root) : null;
  return { root, size: m.size, mixer, walk, run: run ? mixer.clipAction(run) : null, rig, attach: m.cfg.attach || {} };
}
const env = new Map();
/** House-kit piece, graded for this scene. Resolves to null if missing. */
export function loadEnv(name) {
  if (!env.has(name)) env.set(name, fetchGltf(`${import.meta.env.BASE_URL}assets/environment/${name}.glb`).then((g) => {
    const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    let mesh; g.scene.traverse((m) => { if (m.isMesh) mesh = m; });
    mesh.updateMatrixWorld(true);
    const material = grade(new THREE.MeshStandardMaterial({ map: mesh.material.map, color: KIT_GRADE.tint, roughness: KIT_GRADE.roughness }), KIT_GRADE.saturation);
    return { geometry: mesh.geometry, matrix: mesh.matrixWorld.clone().premultiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)), material, size };
  }).catch((e) => { console.info(`[environment] ${name} skipped (${e.message})`); return null; }));
  return env.get(name);
}
const decor = new Map();
/** A finished prop in its own colours: stood on y = 0 at its registered height. Clones share geometry and material. Null if missing. */
export async function loadDecor(name) {
  if (!decor.has(name)) decor.set(name, fetchGltf(`${import.meta.env.BASE_URL}assets/environment/${name}.glb`).then((g) => {
    const cfg = DECOR[name], { inner, size } = normalise(g.scene, cfg), k = cfg.height / size.y; inner.scale.multiplyScalar(k); size.multiplyScalar(k);
    inner.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material.roughness = Math.max(0.6, m.material.roughness); m.material.metalness = Math.min(0.2, m.material.metalness); m.material.envMapIntensity = 0.6; } });
    return { inner, size };
  }).catch((e) => { console.info(`[environment] ${name} skipped (${e.message})`); return null; }));
  const d = await decor.get(name); if (!d) return null; const root = new THREE.Group(); root.add(d.inner.clone(true)); return { root, size: d.size };
}
/** Stretches a kit piece to size [w,h,d] (0 = keep proportion) and stands it at pos. */
export function kitMesh(piece, pos, size, rotY = 0) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(piece.geometry, piece.material); m.matrixAutoUpdate = false; m.matrix.copy(piece.matrix); m.castShadow = m.receiveShadow = true;
  g.add(m);
  const s = piece.size, k = size[0] ? size[0] / s.x : size[1] / s.y;
  g.scale.set(size[0] ? size[0] / s.x : k, size[1] ? size[1] / s.y : k, size[2] ? size[2] / s.z : k);
  g.position.set(...pos); g.rotation.y = rotY;
  return g;
}
export const loadTexture = (name, repeat) => {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/environment/textures/${name}`);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (repeat) t.repeat.set(...repeat);
  return t;
};
