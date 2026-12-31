// Renderer, camera and the fixed first-person framing of the bench.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LIGHT } from '../config/palette.js';
import { damp } from '../core/util.js';

const VIEWS = {
  work: { pos: [0.6, 4.72, 5.72], look: [0.6, 0.1, -0.66], fov: 45, half: 5.35 },
  menu: { pos: [1.9, 1.7, 0.4], look: [2.75, 0.1, -5.5], fov: 52, half: 3.6 },
  report: { pos: [1.0, 2.05, 3.3], look: [1.0, 0.6, -2.3], fov: 44, half: 3.4 },
  finale: { pos: [2.55, 2.45, 1.7], look: [2.6, -0.02, -2.9], fov: 50, half: 3.3 },
  shop: { pos: [0.4, 3.3, 6.6], look: [0.6, 0.35, -1.5], fov: 45, half: 5.2 },
};
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
export class Stage {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: import.meta.env.DEV, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = LIGHT.exposure;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#1a1210'); this.scene.fog = new THREE.Fog('#2a1a12', 11, 26);
    const pm = new THREE.PMREMGenerator(r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.environment = this.env; this.scene.environmentIntensity = LIGHT.env;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.45, 60);
    this.pos = new THREE.Vector3(...VIEWS.menu.pos); this.look = new THREE.Vector3(...VIEWS.menu.look); this.fov = VIEWS.menu.fov;
    this.open = false; this.view = 'menu'; this.shake = 0; this.t = 0; this.sway = { x: 0, y: 0 }; this.motion = true; this.quality = 'high';
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 350)); this.resize();
  }
  setQuality(q) {
    this.quality = q; const r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio, { low: 1, medium: 1.5, high: 2 }[q]));
    const on = q !== 'low'; if (r.shadowMap.enabled !== on) { r.shadowMap.enabled = on; this.scene.traverse((m) => m.material && [m.material].flat().forEach((x) => (x.needsUpdate = true))); }
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  go(view, instant) { this.view = view; if (instant) { this.pos.set(...VIEWS[view].pos); this.look.set(...VIEWS[view].look); this.snap = true; } }
  /** Keeps the whole bench in frame on narrow windows by widening the vertical angle. */
  fovFor(v) {
    const d = Math.hypot(v.pos[1] - v.look[1], v.pos[2] - v.look[2]), need = THREE.MathUtils.radToDeg(2 * Math.atan(v.half / this.camera.aspect / d));
    return Math.min(74, Math.max(v === VIEWS.work && innerHeight <= 500 ? 41 : v.fov, need));      // on a phone the bench gets the whole picture
  }
  update(dt, mouse) {
    this.t += dt; const v = VIEWS[this.view], k = this.view === 'work' ? 4 : 2.2;
    for (const [a, b] of [[this.pos, v.pos], [this.look, v.look]]) { a.x = damp(a.x, b[0], k, dt); a.y = damp(a.y, b[1], k, dt); a.z = damp(a.z, b[2], k, dt); }
    this.fov = this.snap ? this.fovFor(v) : damp(this.fov, this.fovFor(v), k, dt); this.snap = false;
    const c = this.camera, m = this.motion ? 1 : 0;
    const idle = this.view === 'work' ? 0 : m; this.sway.x = damp(this.sway.x, Math.sin(this.t * 0.21) * 0.24 * idle, 3, dt); this.sway.y = damp(this.sway.y, Math.sin(this.t * 0.16 + 1) * 0.09 * idle, 3, dt);      // drifts by itself, never with the pointer
    c.position.copy(this.pos); c.position.x += this.sway.x; c.position.y += this.sway.y;
    this.shake = Math.max(0, this.shake - dt * 2.2); const s = this.shake ** 2 * 0.12 * m;
    c.position.x += Math.sin(this.t * 71) * s; c.position.y += Math.sin(this.t * 83) * s;
    c.lookAt(this.look);
    if (Math.abs(c.fov - this.fov) > 0.001) { c.fov = this.fov; c.updateProjectionMatrix(); }
    this.hero?.update(dt, mouse, this.view === 'menu', !this.motion || CALM.matches);
  }
  /** Compiles shaders without holding up the page and uploads the pictures of `obj`, or of everything on show. */
  async warm(obj) {
    const r = this.renderer, tex = new Set(), take = (root) => root.traverse((m) => { for (const x of [m.material].flat()) if (x) for (const v of Object.values(x)) if (v?.isTexture && (v.image?.complete ?? v.image)) tex.add(v); });
    const jobs = obj ? [r.compileAsync(obj, this.camera, this.scene)] : [r.compileAsync(this.scene, this.camera), ...(this.hero && this.view === 'menu' ? [r.compileAsync(this.hero.scene, this.hero.cam)] : [])]; take(obj ?? this.scene); if (!obj && this.hero) take(this.hero.scene);
    let t = performance.now(); for (const x of tex) { r.initTexture(x); if (performance.now() - t > 7) { await new Promise((ok) => setTimeout(ok)); t = performance.now(); } } await Promise.all(jobs).catch(() => {});
  }
  /** Puts the camera where it belongs at once; `approach` then lets it drift the last step in. */
  settle() { this.go(this.view, true); if (this.hero && this.view !== 'menu') this.hero.k = 0; }
  approach() { if (!this.motion || CALM.matches) return; const v = VIEWS[this.view]; this.pos.y += 0.35; this.pos.z += 0.8; this.fov = this.fovFor(v) + 2; }
  render() { if (this.open === false) return; if (this.hero?.k > 0) this.hero.render(this.renderer, this.scene, this.camera); else this.renderer.render(this.scene, this.camera); }
}
