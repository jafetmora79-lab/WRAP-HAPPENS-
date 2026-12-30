// Pooled scraps, confetti, puffs and coins in one instanced mesh.
import * as THREE from 'three';
const N = 320, o = new THREE.Object3D(), c = new THREE.Color();
export class Particles {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.7), new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true }), N); this.mesh.frustumCulled = false; this.i = 0;
    this.p = Array.from({ length: N }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0, g: 0, max: 1 })); o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) { this.mesh.setMatrixAt(i, o.matrix); this.mesh.setColorAt(i, c.set('#fff')); } scene.add(this.mesh);
  }
  burst(x, y, z, colors, n = 14, { speed = 2.4, up = 2.6, size = 0.07, gravity = 7, life = 0.9, spread = 0.2 } = {}) {
    for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % N, q = this.p[i], a = Math.random() * 6.28, v = speed * (0.3 + Math.random() * 0.7); Object.assign(q, { x: x + (Math.random() - 0.5) * spread, y, z: z + (Math.random() - 0.5) * spread, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.5 + Math.random() * 0.7), life: life * (0.6 + Math.random() * 0.5), max: life, r: Math.random() * 6, s: size * (0.6 + Math.random() * 0.8), g: gravity }); this.mesh.setColorAt(i, c.set(colors[k % colors.length])); }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    this.p.forEach((q, i) => { if (q.life <= 0 && !q.on) return; any = true; q.life -= dt; q.on = q.life > 0; q.vy -= q.g * dt; const f = 1 - dt * 1.6; q.vx *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.03 && q.x > -3 && q.x < 3.7 && q.z < 1.7 && q.vy < 0) { q.y = 0.03; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; } q.r += dt * 9; o.position.set(q.x, q.y, q.z); o.rotation.set(q.r, q.r * 0.7, q.r * 0.4); o.scale.setScalar(q.on ? q.s * Math.min(1, (q.life / q.max) * 3) : 0); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
