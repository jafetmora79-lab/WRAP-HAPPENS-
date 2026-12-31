// Tabletop physics on the XZ plane with a little height. Circles for things that move, circles and oriented boxes for things
// that do not. Small on purpose: fixed step, swept by sub-stepping, impulse for the bounce, projection for the overlap.
import { BENCH, STATIONS, TAPE_HOME, BOW_HOME, TOOL_X, SLOTS, BELT, ROLLS, RIBBON_HOME } from '../config/layout.js';
import { clamp } from '../core/util.js';

export const STEP = 1 / 60;
const REST = 0.004, SHELF_FRONT = -0.88;

/** Fixed equipment for a set of upgrades. box: {x,z,hx,hz,rot}, circle: {x,z,r}. `top` is its height: things above it pass over. */
export function fixtures(up) {
  const box = (name, x, z, hx, hz, top = 0.5, rot = 0) => ({ name, x, z, hx, hz, top, rot, c: Math.cos(rot), s: Math.sin(rot) }), disc = (name, x, z, r, top = 0.5) => ({ name, x, z, r, top });
  const f = [box('shelf', (BENCH.x0 + BENCH.x1) / 2, (BENCH.z0 + SHELF_FRONT) / 2, (BENCH.x1 - BENCH.x0) / 2 + 0.01, (SHELF_FRONT - BENCH.z0) / 2, 0.45), box('tape', TAPE_HOME.x, TAPE_HOME.z, 0.27, 0.22, 0.5), box('bows', BOW_HOME.x, BOW_HOME.z, 0.3, 0.26, 0.5), box('ribbon', RIBBON_HOME.x, RIBBON_HOME.z, 0.2, 0.2, 0.5), box('conveyor', (BELT.x0 + BENCH.x0) / 2, BELT.z, (BENCH.x0 - BELT.x0) / 2 + 0.04, 0.66, 0.4)];
  for (const p of STATIONS.slice(0, up.station ? 2 : 1)) f.push(box('dispenser', p.x, ROLLS.z, 0.92, 0.17, 0.5));
  for (const [id, x] of Object.entries(TOOL_X)) f.push(box(`bin:${id}`, x, -1.12, 0.29, 0.28, 0.45));
  if (up.wrapper) for (const s of [-1, 1]) f.push(box('wrapper', STATIONS[0].x + s * 1.16, STATIONS[0].z - 0.86, 0.1, 0.12, 0.5));
  if (up.taper) f.push(disc('taper', STATIONS[0].x + 1.31, STATIONS[0].z - 0.28, 0.22, 1));
  if (up.snacks) f.push(disc('snacks', -2.98, 1.52, 0.34, 0.6));
  if (up.quality) f.push(disc('quality', 3.92, 1.86, 0.16, 0.8));
  if (up.brake) f.push(box('brake', -3.62, BELT.z - 0.8, 0.18, 0.14, 0.6));
  // everything bolted to the first mat is as solid as it looks
  const A = STATIONS[0];
  if (up.wrapper) for (const s of [-1, 1]) f.push(box('arm', A.x + s * 1.16, A.z - 0.42, 0.08, 0.34, 0.5));
  if (up.corner) for (const s of [-1, 1]) f.push(box('paddle', A.x + s * 0.98, A.z + 0.72, 0.09, 0.22, 0.4));
  if (up.double) for (const s of [-1, 1]) f.push(disc('finger', A.x + s * 1.02, A.z - 0.98, 0.11, 0.5));
  if (up.cutter) f.push(box('cutter', A.x + 1.05, ROLLS.z, 0.11, 0.2, 0.5));
  if (up.measure) f.push(box('rule', A.x - 0.96, A.z + 0.35, 0.08, 0.06, 0.3));
  if (up.ribbon) f.push(disc('reel', RIBBON_HOME.x + 0.36, RIBBON_HOME.z - 0.1, 0.14, 0.9));
  if (up.tape) f.push(disc('weights', TAPE_HOME.x - 0.36, TAPE_HOME.z, 0.13, 0.3));
  if (up.elf) f.push(box('hat', 3.95, -0.92, 0.17, 0.13, 0.5));
  return f;
}
/** Where things may rest: the bench, plus the holding shelves when bought. */
export function areas(up) {
  const a = [{ x0: BENCH.x0 + 0.03, x1: BENCH.x1 - 0.03, z0: SHELF_FRONT, z1: BENCH.z1 - 0.1 }];
  const n = up.holding || 0; if (n) a.push({ x0: (n > 1 ? SLOTS[4].x : SLOTS[3].x) - 0.52, x1: BENCH.x0 + 0.5, z0: SLOTS[3].z - 0.5, z1: SLOTS[3].z + 0.5 });
  return a;
}
/** Pushes a circle out of a fixture. Returns the contact normal or null. */
export function contact(b, f, r = b.r) {
  if (f.r) { const dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz), o = r + f.r - d; return o > 0 ? { nx: d ? dx / d : 0, nz: d ? dz / d : 1, o } : null; }
  const c = f.c ?? 1, s = f.s ?? 0, wx = b.x - f.x, wz = b.z - f.z, lx = wx * c + wz * s, lz = -wx * s + wz * c, qx = clamp(lx, -f.hx, f.hx), qz = clamp(lz, -f.hz, f.hz);
  let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz), o;
  if (d > 1e-6) { o = r - d; if (o <= 0) return null; nx /= d; nz /= d; } else { const ex = f.hx - Math.abs(lx), ez = f.hz - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; o = r + ex; } else { nx = 0; nz = Math.sign(lz) || 1; o = r + ez; } }
  return { nx: nx * c - nz * s, nz: nx * s + nz * c, o };
}
/** The nearest point to (x,z) where a circle can legally stand, inside `spaces` and clear of every collider. */
export function freeSpot(x, z, r, spaces, solids, bodies, self, reach = 3.2) {
  const ok = (px, pz) => spaces.some((a) => px >= a.x0 + r && px <= a.x1 - r && pz >= a.z0 + r && pz <= a.z1 - r) && !solids.some((f) => contact({ x: px, z: pz }, f, r + 0.01)) && !bodies.some((o) => o !== self && Math.hypot(o.x - px, o.z - pz) < o.r + r + 0.01);
  if (ok(x, z)) return { x, z };
  for (let d = 0.12; d <= reach; d += 0.12) { const n = Math.ceil(d * 18); let best = null; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (ok(px, pz)) { best = { x: px, z: pz }; break; } } if (best) return best; }
  return null;
}

export class Table {
  constructor(up, emit) { this.emit = emit; this.setup(up); this.acc = 0; this.solids = []; }
  setup(up) { this.fixed = fixtures(up); this.spaces = areas(up); this.rail = !!up.rail; }
  /** bodies: {x,z,y,vx,vz,vy,r,m,bounce,drag,want:{x,z}|null,accel}. dynamic: extra colliders that change (stations). */
  update(dt, bodies, dynamic) {
    this.solids = [...this.fixed, ...dynamic]; this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= STEP - 1e-9) { this.acc -= STEP; this.step(STEP, bodies); }
  }
  step(dt, bodies) {
    let fast = 0;
    for (const b of bodies) {
      if (b.kin) { b.vx = b.vz = 0; continue; }                          // carried along by a tween: shoves others, is never shoved
      const w = b.want;
      if (w) { const k = Math.min(1, (b.accel ?? 7) * dt); b.vx += (w.x - b.vx) * k; b.vz += (w.z - b.vz) * k; }
      else { const k = Math.exp(-(b.y > 0.02 ? 0.3 : b.drag ?? 5) * dt); b.vx *= k; b.vz *= k; if (Math.hypot(b.vx, b.vz) < 0.02) b.vx = b.vz = 0; }
      if (b.y > 0 || b.vy > 0) { b.vy -= 15 * dt; b.y += b.vy * dt; if (b.y <= 0) { b.y = 0; const v = -b.vy * (b.bounce || 0); if (v > 0.55) { b.vy = v; this.emit?.('bounce', { body: b, force: v }); } else b.vy = 0; } }
      const v = Math.hypot(b.vx, b.vz), max = 9; if (v > max) { b.vx *= max / v; b.vz *= max / v; }
      fast = Math.max(fast, Math.min(v, max) / b.r);
    }
    const n = Math.max(1, Math.ceil((fast * dt) / 0.45));                  // nothing travels more than half its radius between checks
    for (let i = 0; i < n; i++) this.sub(dt / n, bodies);
  }
  sub(dt, bodies) {
    for (const b of bodies) { b.x += b.vx * dt; b.z += b.vz * dt; }
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j]; if (Math.abs(a.y - b.y) > 0.6) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), o = a.r + b.r - d; if (o <= REST) continue;
        if (a.kin && b.kin) continue; const nx = d ? dx / d : 1, nz = d ? dz / d : 0, ia = a.kin ? 0 : 1 / a.m, ib = b.kin ? 0 : 1 / b.m, sum = ia + ib, push = (o - REST * 0.5) / sum;
        a.x -= nx * push * ia; a.z -= nz * push * ia; b.x += nx * push * ib; b.z += nz * push * ib;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rel < 0) { const e = Math.max(a.bounce || 0, b.bounce || 0) * (rel < -0.4 ? 1 : 0), p = (-(1 + e) * rel) / sum; a.vx -= nx * p * ia; a.vz -= nz * p * ia; b.vx += nx * p * ib; b.vz += nz * p * ib; if (it === 0 && rel < -0.35) this.emit?.('knock', { a, b, force: -rel }); }
      }
      for (const b of bodies) {
        if (b.kin) continue;
        for (const f of this.solids) { if (b.y > f.top || f.owner === b) continue; const c = contact(b, f); if (!c || c.o <= REST) continue; if (f.gentle) c.o = Math.min(c.o, 0.03); b.x += c.nx * (c.o - REST * 0.5); b.z += c.nz * (c.o - REST * 0.5); this.reflect(b, c.nx, c.nz, f.name, it); }
        this.bounds(b, it);
      }
    }
  }
  reflect(b, nx, nz, name, it) { const v = b.vx * nx + b.vz * nz; if (v < 0) { const k = 1 + (v < -0.4 ? b.bounce || 0 : 0); b.vx -= k * v * nx; b.vz -= k * v * nz; if (it === 0) { b.hitN = { x: nx, z: nz }; b.hitName = name; if (v < -0.35) this.emit?.('knock', { a: b, name, force: -v }); } } }
  bounds(b, it) {
    const r = b.r, inside = (a) => b.x >= a.x0 + r - 1e-6 && b.x <= a.x1 - r + 1e-6 && b.z >= a.z0 + r - 1e-6 && b.z <= a.z1 - r + 1e-6;
    if (this.spaces.some(inside)) return;
    let best = null; for (const a of this.spaces) { const x = clamp(b.x, a.x0 + r, a.x1 - r), z = clamp(b.z, a.z0 + r, a.z1 - r), d = Math.hypot(x - b.x, z - b.z); if (!best || d < best.d) best = { x, z, d }; }
    if (b.edge && b.edge(best)) return;
    const nx = (best.x - b.x) / (best.d || 1), nz = (best.z - b.z) / (best.d || 1); b.x = best.x; b.z = best.z; this.reflect(b, nx, nz, 'edge', it);
  }
  free(x, z, r, bodies, self, reach) { return freeSpot(x, z, r, this.spaces, this.solids, bodies, self, reach); }
}
