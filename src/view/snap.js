// Renders little pictures with the main renderer (no extra WebGL contexts): icons, silhouettes and the turning preview.
import * as THREE from 'three';
export class Snap {
  constructor(stage) {
    this.stage = stage; const s = this.scene = new THREE.Scene(); s.environment = stage.env; s.environmentIntensity = 0.32;
    s.add(new THREE.HemisphereLight('#ffeeda', '#6e4630', 1.05)); const d = new THREE.DirectionalLight('#ffdfb4', 2.35); d.position.set(-2, 4, 5); s.add(d); const b = new THREE.DirectionalLight('#8fb4ff', 1.5); b.position.set(3, 2, -4); s.add(b);
    this.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); this.cache = new Map(); this.box = new THREE.Box3(); this.c = new THREE.Vector3(); this.r = new THREE.Vector3();
  }
  /** Draws `obj` into a 2D canvas. fit = {center, radius} can be reused for steady live views. */
  draw(obj, canvas, { yaw = 0.45, tilt = 0.28, fit, silhouette } = {}) {
    const r = this.stage.renderer, px = Math.min(canvas.width, r.domElement.width, r.domElement.height), pr = r.getPixelRatio(), s = px / pr;
    const holder = obj.parent; this.scene.add(obj);
    if (!fit) { this.box.setFromObject(obj, true); fit = { center: this.box.getCenter(new THREE.Vector3()), radius: this.box.getSize(this.r).length() / 2 }; }
    const D = (fit.radius * 1.02) / Math.sin(THREE.MathUtils.degToRad(14)); this.cam.position.set(fit.center.x + Math.sin(yaw) * Math.cos(tilt) * D, fit.center.y + Math.sin(tilt) * D, fit.center.z + Math.cos(yaw) * Math.cos(tilt) * D); this.cam.lookAt(fit.center);
    const sh = r.shadowMap.enabled; r.shadowMap.autoUpdate = false; this.scene.overrideMaterial = silhouette ? (this.dark ??= new THREE.MeshBasicMaterial({ color: '#3a2618' })) : null;
    r.setScissorTest(true); r.setViewport(0, 0, s, s); r.setScissor(0, 0, s, s); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam);
    const x = canvas.getContext('2d'); x.clearRect(0, 0, canvas.width, canvas.height); x.drawImage(r.domElement, 0, r.domElement.height - px, px, px, 0, 0, canvas.width, canvas.height);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); r.shadowMap.autoUpdate = true; r.shadowMap.enabled = sh;
    this.scene.remove(obj); holder?.add(obj);
    return fit;
  }
  /** Cached data URL. */
  url(key, make, size = 192, opt) {
    if (!this.cache.has(key)) { const c = document.createElement('canvas'); c.width = c.height = size; this.draw(make(), c, opt); this.cache.set(key, c); c.url = c.toDataURL(); }
    return this.cache.get(key).url;
  }
  canvas(key, make, size, opt) { this.url(key, make, size, opt); return this.cache.get(key); }
  forget(prefix) { for (const k of [...this.cache.keys()]) if (k.startsWith(prefix)) this.cache.delete(k); }
}
