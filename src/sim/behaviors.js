// Five reusable controllers, one per family. They only touch simulation data; views read gift.pose.
//   enter(g, w)          the gift lands on the bench loose
//   update(g, dt, w)     while loose
//   canApply(g)          is now a good moment for the right tool?
//   tap(g, w)            clicked with an empty hand -> true if it did something
//   secured(g, w)        calmed down
// `w` is the Shift.
import { ROAM, STATIONS, TAPE_HOME, CHUTE } from '../config/layout.js';
import { clamp, dist, damp, angleDamp } from '../core/util.js';

const inRoam = (x, z) => x >= ROAM.x0 && x <= ROAM.x1 && z >= ROAM.z0 && z <= ROAM.z1;

/** Walks toward a point; true on arrival. */
function walk(g, x, z, speed, dt) {
  const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), step = speed * g.speed * dt;
  g.b.face = Math.atan2(dx, dz);
  g.pose.moving = 1;
  if (d <= step || d < 0.04) { g.x = x; g.z = z; g.pose.moving = 0; return true; }
  g.x += (dx / d) * step; g.z += (dz / d) * step;
  return false;
}
function hopTo(g, x, z, w, dur = 0.5, h = 0.6) {
  g.moveTo(x, z, h, dur / Math.sqrt(g.speed), () => w.emit('land', { gift: g }));
  w.emit('hop', { gift: g });
}
/** Leaves the desk entirely and rides the belt round again. */
function maybeEscape(g, w) {
  if (g.age * g.speed < g.def.params.escapeAfter || w.level('rail') || w.tutorial) return false;
  w.leaveDesk(g);
  return true;
}
/** Warn, then strike the paper on a station. Shared by everything with teeth, claws or opinions. */
function attackPaper(g, dt, w, p, kind, reach) {
  const b = g.b;
  b.cd = (b.cd ?? p.period * 0.8) - dt * g.speed;
  if (b.warn > 0) {
    b.warn -= dt * g.speed;
    g.pose.alert = 1;
    if (b.warn <= 0) {
      g.pose.alert = 0; b.cd = p.period * w.rng.range(0.85, 1.25);
      const st = w.exposedStation(g);
      w.emit('attack', { gift: g, kind, station: st?.i });
      if (st) w.damage(st, kind, g);
    }
    return true;
  }
  const st = w.exposedStation(g);
  if (b.cd <= 0 && st) {
    if (reach && !reach(st)) return true;
    b.warn = p.warn; w.emit('warn', { gift: g, kind });
    return true;
  }
  return false;
}

const moving = {
  enter(g, w) {
    const a = w.rng.range(-0.7, 0.7);
    Object.assign(g.b, { cd: 0.7, vx: Math.cos(a), vz: Math.sin(a) || 0.3, v: g.def.params.speed, dir: w.rng.pick([0, 1]) });
  },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'hop') {
      b.cd -= dt * g.speed;
      g.pose.alert = b.cd < 0.4 ? 1 : 0;
      if (b.cd > 0) return;
      b.cd = p.interval * w.rng.range(0.8, 1.3); g.pose.alert = 0;
      if (maybeEscape(g, w)) return;
      for (let i = 0; i < 12; i++) {
        const a = w.rng.range(0, Math.PI * 2), r = w.rng.range(0.8, 1.7), x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r * 0.75;
        if (inRoam(x, z) && !w.crowded(x, z, g)) { b.target = { x, z }; hopTo(g, x, z, w); return; }
      }
    } else if (p.mode === 'roll') {
      b.v = Math.min(p.max, b.v + p.accel * dt);
      const v = b.v * g.speed;
      g.x += b.vx * v * dt; g.z += b.vz * v * dt; g.pose.moving = 1;
      b.bounce = (b.bounce || 0) + dt * 4.4;
      g.y = Math.abs(Math.sin(b.bounce)) * 0.24;
      b.face = Math.atan2(b.vx, b.vz);
      const hit = () => { w.emit('land', { gift: g }); return maybeEscape(g, w); };
      if ((g.x < ROAM.x0 && b.vx < 0) || (g.x > ROAM.x1 && b.vx > 0)) { b.vx *= -1; if (hit()) return; }
      if ((g.z < ROAM.z0 && b.vz < 0) || (g.z > ROAM.z1 && b.vz > 0)) { b.vz *= -1; if (hit()) return; }
      const o = w.touching(g, 0.75);
      if (o) { const dx = g.x - o.x, dz = g.z - o.z, d = Math.hypot(dx, dz) || 1; b.vx = dx / d; b.vz = dz / d || 0.2; }
    } else {
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]], v = p.speed * g.speed * (1 - g.pose.unwind);
      const [dx, dz] = dirs[b.dir % 4];
      const nx = g.x + dx * 0.25, nz = g.z + dz * 0.25;
      b.face = Math.atan2(dx, dz); g.pose.moving = 1;
      if (!inRoam(nx, nz) && ((dx > 0 && g.x > 0) || (dx < 0 && g.x < 0) || (dz > 0 && g.z > 0.4) || (dz < 0 && g.z < 0.4))) {
        if (maybeEscape(g, w)) return;
        b.dir += w.rng.pick([1, 3]); w.emit('bonk', { gift: g }); return;
      }
      g.x += dx * v * dt; g.z += dz * v * dt;
      const o = w.touching(g, 0.8);
      if (o) { if (!o.loose) { g.x -= dx * v * dt; g.z -= dz * v * dt; b.push = 9; } else { o.x = clamp(o.x + dx * v * dt * 1.2, ROAM.x0, ROAM.x1); o.z = clamp(o.z + dz * v * dt * 1.2, ROAM.z0, ROAM.z1); } b.push = (b.push || 0) + dt; if (b.push > 1.4) { b.push = 0; b.dir += 1; w.emit('bonk', { gift: g }); } }
    }
  },
  tap(g, w) {
    if (!g.def.tapsToSecure) return false;
    g.b.taps = (g.b.taps || 0) + 1;
    g.pose.unwind = g.b.taps / g.def.tapsToSecure;
    w.emit('unwind', { gift: g, n: g.b.taps });
    if (g.b.taps >= g.def.tapsToSecure) w.secure(g);
    return true;
  },
};

const destructive = {
  enter(g) { g.b.cd = 3.2; },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'snap') {
      const slot = w.slotPos(g);
      if (!attackPaper(g, dt, w, p, 'snip', (st) => walk(g, STATIONS[st.i].x - 1.25, STATIONS[st.i].z + 0.3, 0.95, dt))) {
        if (dist(g, slot) > 0.1) walk(g, slot.x, slot.z, 0.6, dt); else g.pose.moving = 0;
      }
      b.face = 0;                                             // crabs face you while they sidle
    } else if (p.mode === 'startle') {
      const c = w.cursor;
      if (b.spook > 0) b.spook -= dt / g.speed;
      else if (c.speed > p.speed && dist(c, g) < p.radius && !w.tutorial) { b.spook = p.hold; w.emit('startle', { gift: g }); }
      g.pose.spikes = damp(g.pose.spikes, b.spook > 0 ? 1 : 0, b.spook > 0 ? 22 : 7, dt);
      g.pose.alert = b.spook > 0 ? 1 : 0;
    }
  },
  canApply: (g) => !(g.b.spook > 0),
};

const expanding = {
  enter(g, w) {
    g.b.phase = g.def.params.startBig ? 'big' : 'small'; g.b.pt = 0;
    if (g.b.phase === 'big') w.emit('expand', { gift: g });
  },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    b.pt += dt * g.speed;
    if (b.phase === 'small' && b.pt > p.small) { b.phase = 'warn'; b.pt = 0; w.emit('warn', { gift: g, kind: 'expand' }); }
    else if (b.phase === 'warn' && b.pt > p.warn) {
      b.phase = 'big'; b.pt = 0; w.emit('expand', { gift: g });
      if (p.push) for (const o of w.gifts) if (o !== g && (o.loose || (o.state === 'SECURED' && !o.tween)) && dist(o, g) < p.push) {
        const d = dist(o, g) || 1;
        o.moveTo(clamp(o.x + ((o.x - g.x) / d) * 0.7, ROAM.x0, ROAM.x1), clamp(o.z + ((o.z - g.z) / d) * 0.7, ROAM.z0, ROAM.z1), 0.3, 0.35, () => o.state === 'SECURED' && w.settle(o));
      }
    } else if (b.phase === 'big' && b.pt > p.big && p.auto) { b.phase = 'small'; b.pt = 0; w.emit('shrink', { gift: g }); }
    g.pose.alert = b.phase === 'warn' ? 1 : 0;
    const open = b.phase === 'big' ? 1 : 0;
    g.pose.open = damp(g.pose.open, open, open ? 16 : 9, dt);
    g.pose.inflate = g.pose.open * (p.grow - 1);
  },
  canApply: (g) => g.b.phase !== 'big',
  tap(g, w) {
    const p = g.def.params, b = g.b;
    if (!p.tapCloses) return false;
    if (b.phase === 'big') { b.phase = 'small'; b.pt = 0; w.emit('shrink', { gift: g, pressed: true }); return true; }
    if (g.method === 'latch') { w.secure(g); return true; }
    return false;
  },
  secured(g) { g.b.phase = 'small'; g.b.closing = true; },
};

const saboteur = {
  enter(g) { g.b.cd = g.def.params.period ?? 0; g.b.t = 0; },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'blow') {
      b.face = 0.9;
      for (const o of w.gifts) if (o !== g && o.loose && !o.thaw && dist(o, g) < 2.6) o.x = Math.min(ROAM.x1, o.x + p.force * dt * g.speed);
      b.cd -= dt * g.speed;
      g.pose.alert = b.cd < 1.2 ? 1 : 0;
      if (b.cd <= 0) { b.cd = p.period; const st = w.exposedStation(g); if (st) { w.emit('attack', { gift: g, kind: 'blow', station: st.i }); w.damage(st, 'blow', g); } }
    } else if (p.mode === 'attract') {
      b.t += dt * g.speed;
      g.pose.alert = Math.min(1, b.t / p.delay);
      if (b.t > p.delay && !w.tape.holder && !w.level('taper')) w.takeTape(g);
    } else {
      const slot = w.slotPos(g);
      if (!g.tween && !attackPaper(g, dt, w, p, 'bite', (st) => {
        const x = STATIONS[st.i].x + 0.2, z = STATIONS[st.i].z - 1.25;
        if (dist(g, { x, z }) < 0.2) return true;
        const d = dist(g, { x, z }), k = Math.min(1, 0.8 / d);
        hopTo(g, g.x + (x - g.x) * k, g.z + (z - g.z) * k, w, 0.36, 0.3); return false;
      })) {
        b.idle = (b.idle || 0) + dt * g.speed;
        const goal = w.exposedStation(g) ? null : { x: TAPE_HOME.x - 0.55, z: -0.4 };
        if (goal && b.idle > 0.55 && dist(g, goal) > 0.15) { b.idle = 0; const d = dist(g, goal), k = Math.min(1, 0.75 / d); hopTo(g, g.x + (goal.x - g.x) * k, g.z + (goal.z - g.z) * k, w, 0.36, 0.3); }
        else if (!goal && b.idle > 6 && dist(g, slot) > 1.4) { b.idle = 0; hopTo(g, slot.x, slot.z, w); }
      }
    }
  },
  tap(g, w) {
    if (g.method === 'switch') { g.pose.on = 0; w.emit('switch', { gift: g }); w.secure(g); return true; }
    if (w.tape.holder === g) { g.b.t = -4; w.returnTape(); return true; }
    return false;
  },
  secured(g) { g.pose.on = 0; g.pose.alert = 0; },
};

const creature = {
  enter(g) { g.b.cd = 4; g.b.t = 0; g.b.plan = 1.2; },
  update(g, dt, w) {
    const p = g.def.params, b = g.b, slot = w.slotPos(g);
    if (p.mode === 'scratch') {
      const near = dist(w.cursor, g) < 0.8;
      b.near = near ? (b.near || 0) + dt : 0;
      if (b.near > 0.3 && !(b.hiss > 0)) { b.hiss = 5; w.emit('hiss', { gift: g }); }
      b.hiss = Math.max(0, (b.hiss || 0) - dt);
      attackPaper(g, dt, w, p, 'scratch');
      if (!(b.warn > 0)) g.pose.alert = b.hiss > 4.1 ? 0.8 : 0;
      b.lunge = (b.lunge ?? w.rng.range(6, 11)) - dt;
      if (b.lunge < 0) { b.lunge = w.rng.range(13, 20); w.emit('lunge', { gift: g }); }
    } else if (p.mode === 'steal') {
      const has = w.tape.holder === g;
      if (has) {
        b.wp = b.wp || { x: w.rng.range(-2.4, 2.8), z: w.rng.range(-0.3, 1.2) };
        if (walk(g, b.wp.x, b.wp.z, p.speed * 0.8, dt)) b.wp = null;
      } else if ((b.plan -= dt * g.speed) <= 0 && !w.tape.holder && !w.level('taper')) {
        g.pose.alert = 1;
        if (walk(g, TAPE_HOME.x, -0.42, p.speed, dt)) { g.pose.alert = 0; w.takeTape(g); w.emit('steal', { gift: g }); }
      } else if (dist(g, slot) > 0.1) walk(g, slot.x, slot.z, p.speed * 0.6, dt); else { g.pose.moving = 0; b.face = 0; }
    } else {                                                   // the raccoon
      const st = w.stations.find((s) => s.gift && s.gift.secured && s.tapes > 0);
      b.plan -= dt * g.speed;
      if (b.plan > 0) { if (dist(g, slot) > 0.1) walk(g, slot.x, slot.z, p.speed * 0.7, dt); else { g.pose.moving = 0; b.face = 0; } return; }
      const goal = st ? { x: STATIONS[st.i].x + 0.55, z: STATIONS[st.i].z + 0.85 } : { x: CHUTE.x - 1.05, z: CHUTE.z + 0.5 };
      if (!walk(g, goal.x, Math.min(goal.z, 1.3), p.speed, dt)) { b.open = 0; return; }
      b.open = (b.open || 0) + dt * g.speed; g.pose.alert = 1; b.face = st ? -2.4 : 1.4;
      if (b.open > p.warn) {
        b.open = 0; g.pose.alert = 0; b.plan = 6;
        if (st) w.reopen(st, g); else w.jamChute(g);
      }
    }
  },
  tap(g, w) {
    if (w.tape.holder === g) { g.b.plan = 5; w.returnTape(); w.emit('snatch', { gift: g }); return true; }
    if (g.def.params.mode === 'reopen' && g.b.plan <= 0) { g.b.plan = 3.5; g.b.open = 0; g.pose.alert = 0; w.emit('shoo', { gift: g }); return true; }
    return false;
  },
  secured(g, w) { g.calmT = w.calmTime; g.pose.alert = 0; g.b.warn = 0; },
};

export const CONTROLLERS = { moving, destructive, expanding, saboteur, creature };

/** Shared by every gift: turn to face where it is going. */
export function faceStep(g, dt) {
  const face = g.state === 'ACTIVE' || g.state === 'ESCAPING' ? g.b.face ?? 0 : 0;
  g.rot = angleDamp(g.rot, face, 9, dt);
}
