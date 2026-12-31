// What each present does while nobody is holding it. Everything moves through the table physics: a behaviour sets a wanted
// velocity (g.want) or an impulse and names what the body is doing (g.anim); it never writes positions.
//   enter(g, w)          the gift has just landed loose        update(g, dt, w)     every frame while loose
//   inside(g, dt, w, st) while on a station but not secured    canApply(g)          is now a good moment for the right tool?
//   tap(g, w)            poked with an empty hand -> true if it did something
//   secured(g, w)        calmed down                           `w` is the Shift
import { ROAM, STATIONS, TAPE_HOME, CHUTE, TOOL_X } from '../config/layout.js';
import { dist, damp, angleDamp } from '../core/util.js';

const STOP = { x: 0, z: 0 }, FRONT = -0.88;
const stop = (g) => { g.want = STOP; g.b.stuck = 0; };
const speedOf = (g) => Math.hypot(g.vx, g.vz);

/** Walks round obstacles toward a point. True on arrival, 'stuck' when there is no way through. */
export function steer(g, w, x, z, speed, dt, gait = 'walk') {
  const b = g.b, dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
  if (d < 0.13) { stop(g); return true; }
  const v = speed * g.speed * Math.min(1, 0.3 + d / 0.45); b.look = (b.look ?? 0) - dt;
  if (b.look <= 0 || dist(g, b.way || g) < 0.12) { b.look = 0.4; b.way = w.clear(g, x, z) ? null : w.route(g, x, z) || 'none'; }
  if (b.way === 'none') { b.way = null; stop(g); b.stuck = 0; return 'stuck'; }
  const to = b.way || { x, z }, a = Math.atan2(to.x - g.x, to.z - g.z);
  b.head = angleDamp(b.head ?? a, a, 9, dt);
  g.want = { x: Math.sin(b.head) * v, z: Math.cos(b.head) * v }; g.accel = 6; g.anim = gait;
  b.face = g.def.sideways ? b.head + (Math.sin(b.head) > 0 ? -Math.PI / 2 : Math.PI / 2) : b.head;
  b.stuck = speedOf(g) < v * 0.2 ? (b.stuck || 0) + dt : 0;
  if (b.stuck > 0.9) { b.stuck = 0; b.look = 0; return 'stuck'; }
  return false;
}
const faceTo = (g, p) => { g.b.face = Math.atan2(p.x - g.x, p.z - g.z); };
/** Off the desk entirely, to ride the belt round again. */
const mayLeave = (g, w) => g.age * g.speed > g.def.params.escapeAfter && !w.level('rail') && !w.tutorial;

/** Go to the paper, warn, strike. Shared by everything with teeth, claws or opinions. Returns true while it is busy with that. */
function attackPaper(g, dt, w, p, kind, move) {
  const b = g.b; b.cd = (b.cd ?? p.period * 0.8) - dt * g.speed;
  const st = w.exposedStation(g);
  if (b.warn > 0) {
    stop(g); b.warn -= dt * g.speed; g.pose.alert = 1; g.anim = kind === 'snip' ? 'snap' : 'swat'; faceTo(g, STATIONS[b.aim]);
    if (b.warn <= 0) { g.pose.alert = 0; b.cd = p.period * w.rng.range(0.85, 1.25); const s = w.stations[b.aim], ok = s === st || (s?.gift?.secured && w.open(s).length); w.emit('attack', { gift: g, kind, station: ok ? s.i : undefined }); if (ok) w.damage(s, kind, g); }
    return true;
  }
  if (b.cd > 0 || !st) return false;
  const q = w.beside(st, g), near = dist(g, q) < 0.2;
  if (!near && !(b.tries > 5)) { const r = move(q); if (r === 'stuck') b.tries = (b.tries || 0) + 1; if (!r || r === 'stuck') return true; }
  if (b.tries > 5 && dist(g, STATIONS[st.i]) > 1.7) { b.tries = 0; b.cd = 3; return false; }
  b.tries = 0; b.warn = p.warn; b.aim = st.i; w.emit('warn', { gift: g, kind });
  return true;
}
/** Small jumps toward a point. */
function hopAlong(g, w, x, z, dt, len = 0.62, every = 0.42) {
  const b = g.b; if (dist(g, { x, z }) < 0.2) { stop(g); return true; }
  if (g.y > 0 || g.vy > 0) return false;
  g.want = STOP; b.hop = (b.hop ?? 0) - dt * g.speed; if (b.hop > 0) return false; b.hop = every;
  const d = dist(g, { x, z }), k = Math.min(1, len / d), a = Math.atan2(x - g.x, z - g.z);
  for (const o of [0, 0.6, -0.6, 1.2, -1.2]) { const tx = g.x + Math.sin(a + o) * d * k, tz = g.z + Math.cos(a + o) * d * k; if (!w.blocked(g, tx, tz) && w.clear(g, tx, tz)) { g.leap(tx, tz, 2.1); w.emit('hop', { gift: g }); return false; } }
  return 'stuck';
}

const moving = {
  enter(g, w) {
    Object.assign(g.b, { cd: 0.8, idle: 0.9, dir: w.rng.int(4) }); g.drag = g.def.params.mode === 'roll' ? 0.42 : 5;
    g.edge = (to) => { if (!mayLeave(g, w) || (to.z > g.z && to.x >= g.x)) return false; w.leaveDesk(g); return true; };
  },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'hop') {
      if (g.y > 0 || g.vy > 0) { g.anim = 'jump'; return; }
      if (b.air) { b.air = false; w.emit('land', { gift: g }); }
      g.want = STOP; b.cd -= dt * g.speed; g.pose.alert = b.cd < 0.3 ? 1 : 0; g.anim = b.cd < 0.3 ? 'crouch' : 'look';
      if (b.cd < 0.3 && !b.goal) { b.goal = w.landing(g, 0.9, 2); if (b.goal) faceTo(g, b.goal); }
      if (b.cd > 0) return;
      b.cd = p.interval * Math.max(0.5, 1 - g.age * 0.035) * w.rng.range(0.75, 1.2); g.pose.alert = 0;                  // the longer it is left, the less it sits still
      if (mayLeave(g, w)) { w.leaveDesk(g); return; }
      if (b.goal && !w.blocked(g, b.goal.x, b.goal.z) && w.clear(g, b.goal.x, b.goal.z)) { g.leap(b.goal.x, b.goal.z, 3.7); b.air = true; w.emit('hop', { gift: g }); } b.goal = null;
    } else if (p.mode === 'roll') {
      // rolls until friction wins, sits, then thinks of somewhere better to be
      g.want = null; g.anim = 'roll'; if (speedOf(g) > 0.1) { b.idle = w.rng.range(0.9, 1.9); b.face = Math.atan2(g.vx, g.vz); return; }
      b.idle -= dt * g.speed; g.pose.alert = b.idle < 0.35 ? 1 : 0; if (b.idle > 0) return;
      const a = mayLeave(g, w) ? w.rng.range(-0.4, 0.4) : w.rng.range(0, Math.PI * 2), v = Math.min(p.max, p.kick + g.age * p.accel) * g.speed; g.pose.alert = 0;
      g.vx = Math.sin(a) * v; g.vz = Math.cos(a) * v; g.vy = 1.5; g.y = 0.01; b.idle = 1; w.emit('nudge', { gift: g });
    } else {
      // straight on until something solid says otherwise; flat on its face it can only kick, until it manages to get up
      if (b.down) { g.want = STOP; g.anim = 'floored'; b.floor -= dt * g.speed; g.pose.alert = b.floor < 1 ? 1 : 0; if (b.floor <= 0) { b.down = false; b.turn = 0.4; g.pose.alert = 0; w.emit('gotUp', { gift: g }); } return; }
      const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]], v = p.speed * g.speed * (1 + Math.min(0.8, g.age * 0.03));
      if (b.turn > 0) { b.turn -= dt * g.speed; g.want = STOP; g.anim = 'turn'; if (b.turn <= 0) g.hitN = null; return; }
      const [dx, dz] = dirs[b.dir]; b.face = Math.atan2(dx, dz); g.want = { x: dx * v, z: dz * v }; g.accel = 5; g.anim = 'walk';
      const hit = g.hitN && g.hitN.x * dx + g.hitN.z * dz < -0.4; g.hitN = null;
      b.stuck = speedOf(g) < v * 0.3 ? (b.stuck || 0) + dt : 0;
      if (hit || b.stuck > 0.7) { b.stuck = 0; b.turn = 0.45; b.dir = mayLeave(g, w) && w.rng() < 0.5 ? 0 : (b.dir + w.rng.pick([1, 3, 1, 3, 2])) % 4; b.face = Math.atan2(...dirs[b.dir]); w.emit('bonk', { gift: g }); }
    }
  },
  tap(g, w) {
    if (g.method !== 'battery') return false;
    if (!g.b.down) { g.b.down = true; g.b.floor = g.def.params.floored; w.emit('toppled', { gift: g }); return true; }     // first click: over it goes
    if (g.pose.fall > 0.8) { w.emit('batteries', { gift: g }); w.secure(g); }                                             // second: the hatch is on top now
    return true;
  },
};

const destructive = {
  enter(g) { g.b.cd = 3.2; },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'snap') {
      const paws = (q) => steer(g, w, q.x, q.z, 0.95, dt);
      if (attackPaper(g, dt, w, p, 'snip', paws)) return;
      // nothing to sue: patrols sideways, facing whoever is watching
      b.rest = (b.rest ?? 1.5) - dt; if (b.rest > 0) { stop(g); g.anim = 'idle'; b.face = 0; return; }
      b.goal ??= w.landing(g, 0.6, 1.4); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, 0.7, dt)) { b.goal = null; b.rest = w.rng.range(1.2, 3); }
    } else if (p.mode === 'startle') {
      this.nerves(g, dt, w);
      if (b.spook > 0) { stop(g); g.anim = 'startled'; return; }
      b.rest = (b.rest ?? 1) - dt * g.speed; if (b.rest > 0) { stop(g); g.anim = b.rest > 1.4 ? 'sniff' : 'look'; return; }
      b.goal ??= w.landing(g, 0.5, 1.2); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, 0.42, dt)) { b.goal = null; b.rest = w.rng.range(1.5, 3.4); }
    }
  },
  nerves(g, dt, w) {
    const p = g.def.params, b = g.b, c = w.cursor;
    if (b.spook > 0) b.spook -= dt / g.speed; else if (c.speed > p.speed && dist(c, g) < p.radius && !w.tutorial) { b.spook = p.hold; w.emit('startle', { gift: g }); }
    g.pose.spikes = damp(g.pose.spikes, b.spook > 0 ? 1 : 0, b.spook > 0 ? 22 : 7, dt); g.pose.alert = b.spook > 0 ? 1 : 0;
  },
  inside(g, dt, w) { if (g.def.params.mode === 'startle') this.nerves(g, dt, w); },
  canApply: (g) => !(g.b.spook > 0),
};

const expanding = {
  enter(g, w) { g.b.phase = g.def.params.startBig ? 'big' : 'small'; g.b.pt = 0; if (g.b.phase === 'big') w.emit('expand', { gift: g }); },
  update(g, dt, w) {
    const b = g.b; this.breathe(g, dt, w);
    if (g.id !== 'pufferfish') { g.want = STOP; return; }
    if (b.phase === 'big') { g.want = STOP; return; }                       // drifts about between tantrums
    b.rest = (b.rest ?? 1) - dt * g.speed; if (b.rest > 0) { stop(g); return; }
    b.goal ??= w.landing(g, 0.4, 1); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, 0.4, dt)) { b.goal = null; b.rest = w.rng.range(0.6, 1.6); }
  },
  breathe(g, dt, w) {
    const p = g.def.params, b = g.b; b.phase ??= 'small'; b.pt = (b.pt || 0) + dt * g.speed;
    if (b.phase === 'small' && b.pt > p.small) { b.phase = 'warn'; b.pt = 0; w.emit('warn', { gift: g, kind: 'expand' }); }
    else if (b.phase === 'warn' && b.pt > p.warn) {
      b.phase = 'big'; b.pt = 0; w.emit('expand', { gift: g });
      if (g.station) w.stretch(g.station, g);
      if (p.push) for (const o of w.gifts) if (o !== g && o.body && dist(o, g) < p.push) { const d = dist(o, g) || 1, k = 3.2 / Math.max(0.5, o.m); o.vx += ((o.x - g.x) / d) * k; o.vz += ((o.z - g.z) / d) * k; o.vy = Math.max(o.vy, 1.2); }
    } else if (b.phase === 'big' && b.pt > p.big && p.auto) { b.phase = 'small'; b.pt = 0; w.emit('shrink', { gift: g }); }
    g.pose.alert = b.phase === 'warn' ? 1 : 0; const open = b.phase === 'big' ? 1 : 0;
    g.pose.open = damp(g.pose.open, open, open ? 16 : 9, dt); g.pose.inflate = g.pose.open * (p.grow - 1);
    g.r = g.h.body.r * g.scale * (1 + g.pose.inflate * 0.8);
  },
  inside(g, dt, w) { this.breathe(g, dt, w); },
  canApply: (g) => g.b.phase !== 'big',
  tap(g, w) {
    const p = g.def.params, b = g.b; if (!p.tapCloses) return false;
    if (b.phase === 'big') { b.phase = 'small'; b.pt = 0; w.emit('shrink', { gift: g, pressed: true }); return true; }
    if (g.method === 'latch') { w.secure(g); return true; }
    return false;
  },
  secured(g) { g.b.phase = 'small'; g.r = g.h.body.r * g.scale; },
};

const saboteur = {
  enter(g) { g.b.cd = g.def.params.period ?? 0; g.b.t = 0; },
  update(g, dt, w) {
    const p = g.def.params, b = g.b;
    if (p.mode === 'blow') {
      // a cone of wind: weaker with distance, stopped by anything solid, useless against machinery
      g.want = STOP; const aim = w.exposedStation(g), to = aim ? STATIONS[aim.i] : null; b.face = to ? Math.atan2(to.x - g.x, to.z - g.z) : 1.2; const fx = Math.sin(g.rot), fz = Math.cos(g.rot);
      for (const o of w.gifts) if (o !== g && o.body && !o.thaw && o.y < 0.5) { const f = w.wind(g, o.x, o.z, fx, fz); if (f) { const a = (p.force * f * g.speed) / Math.max(0.35, o.m); o.vx += fx * a * dt; o.vz += fz * a * dt; o.blown = f; } }
      for (const st of w.stations) st.wind = st.gift ? w.wind(g, STATIONS[st.i].x, STATIONS[st.i].z, fx, fz, st) : 0;
      b.cd -= dt * g.speed; g.pose.alert = b.cd < 1.2 ? 1 : 0;
      if (b.cd <= 0) { b.cd = p.period; const st = aim && aim.wind > 0.12 ? aim : null; if (st) { w.emit('attack', { gift: g, kind: 'blow', station: st.i }); w.damage(st, 'blow', g); } }
    } else if (p.mode === 'attract') {
      g.want = STOP; b.t += dt * g.speed; g.pose.alert = Math.min(1, b.t / p.delay);
      if (b.t > p.delay && !w.tape.holder && !w.level('taper') && !w.tape.held) w.takeTape(g);
    } else {
      if (attackPaper(g, dt, w, p, 'bite', (q) => hopAlong(g, w, q.x, q.z, dt))) return;
      b.rest = (b.rest ?? 0.6) - dt * g.speed; if (b.rest > 0) { g.want = STOP; return; }
      b.goal ??= w.exposedStation(g) ? w.landing(g, 0.4, 0.9) : { x: TAPE_HOME.x - 0.7, z: -0.3 };
      if (!b.goal || hopAlong(g, w, b.goal.x, b.goal.z, dt)) { b.goal = null; b.rest = w.rng.range(1, 2.4); }
    }
  },
  tap(g, w) {
    if (g.method === 'switch') { g.pose.on = 0; w.emit('switch', { gift: g }); w.secure(g); return true; }
    if (w.tape.holder === g) { g.b.t = -4; w.returnTape(); return true; }
    return false;
  },
  secured(g, w) { g.pose.on = 0; g.pose.alert = 0; if (g.def.params.mode === 'blow') w.stations.forEach((s) => (s.wind = 0)); },
};

// ---------------------------------------------------------------------------------------------- animals with opinions
const set = (g, mode, t = 0) => { g.b.mode = mode; g.b.mt = t; g.b.goal = null; g.b.tried = 0; };
/** Somebody has food. */
function tempted(g, dt, w) {
  const o = w.offer; if (!o || o.tool !== g.method || dist(o, g) > 2) return false;
  g.b.warn = 0; g.pose.alert = 0; faceTo(g, o); if (dist(o, g) > 0.62) { const r = steer(g, w, o.x, o.z, 0.8, dt); if (r) stop(g); } else stop(g);
  faceTo(g, o); if (speedOf(g) < 0.15) g.anim = 'sniff';
  return true;
}
/** Runs from grabbing hands, now and then. */
function spooked(g, dt, w, reach = 0.85) {
  const b = g.b, c = w.cursor; b.fled = Math.max(0, (b.fled ?? 2.5) - dt);
  if (b.mode === 'flee') { b.mt -= dt; if (b.mt > 1.35) { stop(g); g.anim = 'startled'; return true; } b.goal ??= w.farFrom(g, c); if (b.mt <= 0 || !b.goal || steer(g, w, b.goal.x, b.goal.z, 2.1, dt, 'run') === true) { set(g, 'sit', 0.6); b.fled = w.rng.range(4, 7); } return true; }
  if (b.fled > 0 || w.tutorial || c.speed < 7 || dist(c, g) > reach || c.z > 2.4) return false;
  set(g, 'flee', 1.55); w.emit('startle', { gift: g }); return true;
}
export const flee = (g, w) => { set(g, 'flee', 1.9); g.b.goal = w.farFrom(g, g); g.b.fled = 6; g.b.ready = true; };

const cat = {
  choose(g, w) {
    const b = g.b, cool = (k) => (b.cds[k] || 0) <= w.clock, list = [['clean', 1.4], ['look', 1], ['stroll', 1.3]];
    const ball = w.gifts.find((o) => o.id === 'basketball' && o.body && o.y < 0.3 && dist(o, g) < 2.6);
    if (ball && cool('swat')) list.push(['swat', 4]); if (cool('knock')) list.push(['knock', 1.1]); if (cool('fish')) list.push(['fish', 1.3]);
    const m = w.rng.weighted(list, (q) => q[1])[0]; b.cds[m] = w.clock + { swat: 5, knock: 16, fish: 14 }[m] || 0;
    set(g, m, { clean: 2.6, look: 1.8, stroll: 4, swat: 4, knock: 5, fish: 6 }[m] * w.rng.range(0.8, 1.2)); b.ball = ball; if (m === 'knock') b.item = w.rng.pick(['strap', 'pad', 'fish']);
  },
  update(g, dt, w) {
    const p = g.def.params, b = g.b; b.cds ??= {}; b.act = Math.max(0, (b.act || 0) - dt);
    if (tempted(g, dt, w)) return; if (!(b.warn > 0) && spooked(g, dt, w)) return;
    if (b.act <= 0 && attackPaper(g, dt, w, p, 'scratch', (q) => steer(g, w, q.x, q.z, 0.95, dt))) return;
    if (!b.mode) set(g, 'look', 1.1); b.mt -= dt;
    const go = (x, z, v = 0.85) => steer(g, w, x, z, v, dt), done = () => { b.act = 0; this.choose(g, w); };
    const paw = (at, then) => { stop(g); faceTo(g, at); g.anim = 'swat'; if (!(b.act > 0)) { if (b.pawed) { b.pawed = false; then(); done(); } else { b.pawed = true; b.act = 0.55; } } };
    if (b.mode === 'swat' && b.ball?.body && b.mt > 0) {
      const o = b.ball, near = dist(o, g) < o.r + g.r + 0.16;
      if (near || b.pawed) paw(o, () => { if (dist(o, g) < 1.15) { const d = dist(o, g) || 1; o.vx += ((o.x - g.x) / d) * 2.6; o.vz += ((o.z - g.z) / d) * 2.6; o.vy = 1.6; w.emit('swat', { gift: g, target: o }); } });
      else go(o.x, o.z, 1.15);
    } else if ((b.mode === 'knock' || b.mode === 'fish') && b.mt > 0) {
      const x = TOOL_X[b.mode === 'fish' ? 'fish' : b.item], at = { x, z: FRONT - 0.3 };
      if (b.pawed || Math.hypot(g.x - x, g.z - (FRONT + g.r + 0.08)) < 0.25) { if (b.mode === 'fish' && !b.pawed && b.mt > 1.4) { stop(g); faceTo(g, at); g.anim = 'sniff'; } else paw(at, () => w.emit('toolKnocked', { gift: g, tool: b.mode === 'fish' ? 'fish' : b.item })); }
      else if (go(x, FRONT + g.r + 0.08) === 'stuck') done();
    } else if (b.mode === 'stroll' && b.mt > 0) { b.goal ??= w.landing(g, 0.8, 2.2); if (!b.goal || go(b.goal.x, b.goal.z, 0.7)) done(); }
    else if (b.mt > 0) { stop(g); g.anim = b.mode === 'clean' ? 'clean' : 'look'; if (b.mode !== 'clean') b.face = 0; }
    else done();
  },
};
const goose = {
  update(g, dt, w) {
    const p = g.def.params, b = g.b, near = w.cursor.speed > 1 && dist(w.cursor, g) < 1.5;
    if (tempted(g, dt, w)) return;
    if (w.tape.holder === g) {
      b.goal ??= w.farFrom(g, near ? w.cursor : g); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, p.speed * (near ? 1.75 : 0.8), dt, near ? 'run' : 'walk')) b.goal = null; return;
    }
    if ((b.plan -= dt * g.speed) <= 0 && !w.tape.holder && !w.level('taper') && !w.tape.held) {
      g.pose.alert = 1; const r = steer(g, w, TAPE_HOME.x, TAPE_HOME.z - 0.28 - g.r, p.speed, dt);
      if (r === true || dist(g, { x: TAPE_HOME.x, z: TAPE_HOME.z - 0.22 - g.r }) < 0.35) { stop(g); g.anim = 'reach'; faceTo(g, TAPE_HOME); b.reach = (b.reach || 0) + dt; if (b.reach > 0.35) { b.reach = 0; g.pose.alert = 0; b.goal = null; w.takeTape(g); w.emit('steal', { gift: g }); } }
      else if (r === 'stuck') b.plan = 1.2;
      return;
    }
    if (spooked(g, dt, w)) return;
    b.mt = (b.mt ?? 1) - dt; if (b.mt > 0) { stop(g); g.anim = 'look'; return; }
    b.goal ??= w.landing(g, 0.6, 1.6); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, p.speed * 0.6, dt)) { b.goal = null; b.mt = w.rng.range(1, 2.4); }
  },
};
const raccoon = {
  update(g, dt, w) {
    const p = g.def.params, b = g.b; if (tempted(g, dt, w)) return; if (b.plan > 0 && spooked(g, dt, w)) return;
    b.plan -= dt * g.speed;
    if (b.plan > 0) { b.mt = (b.mt ?? 0.5) - dt; if (b.mt > 0) { stop(g); g.anim = 'look'; return; } b.goal ??= w.landing(g, 0.6, 1.4); if (!b.goal || steer(g, w, b.goal.x, b.goal.z, 0.6, dt)) { b.goal = null; b.mt = w.rng.range(0.8, 2); } return; }
    const st = w.stations.find((s) => s.gift && s.gift.secured && s.tapes > 0 && !s.carried), goal = st ? w.beside(st, g) : { x: 3.6, z: CHUTE.z + 0.6 };
    if (dist(g, goal) > 0.22) { b.open = 0; if (steer(g, w, goal.x, goal.z, p.speed, dt) === 'stuck' && ++b.tried > 4) { b.tried = 0; b.plan = 2; } return; }
    stop(g); b.open = (b.open || 0) + dt * g.speed; g.pose.alert = 1; g.anim = 'reach'; faceTo(g, st ? STATIONS[st.i] : CHUTE);
    if (!b.told) { b.told = true; w.emit('warn', { gift: g, kind: 'untie' }); }
    if (b.open > p.warn) { b.open = 0; b.told = false; g.pose.alert = 0; if (st) { b.plan = st.bowed ? 0.4 : 5; w.loosen(st, g); } else { b.plan = 6; w.jamChute(g); } }
  },
};
const KIND = { scratch: cat, steal: goose, reopen: raccoon };
const creature = {
  enter(g) { Object.assign(g.b, { cd: 4, plan: 1.6 }); },
  update(g, dt, w) { KIND[g.def.params.mode].update(g, dt, w); },
  tap(g, w) {
    if (w.tape.holder === g) { g.b.plan = 5; w.returnTape(); w.emit('snatch', { gift: g }); set(g, 'flee', 1.2); return true; }
    if (g.def.params.mode === 'reopen' && g.b.plan <= 0) { g.b.plan = 3.5; g.b.open = 0; g.b.told = false; g.pose.alert = 0; w.emit('shoo', { gift: g }); flee(g, w); return true; }
    return false;
  },
  secured(g, w) { g.calmT = w.calmTime; g.pose.alert = 0; g.b.warn = 0; g.b.mode = null; g.anim = 'calm'; },
};

/** Sits where it is put and lets you get on with it: settled the moment it lands. */
const still = { enter: (g, w) => w.secure(g), update: (g) => stop(g), inside: (g, dt, w) => w.secure(g), secured: (g) => { g.anim = 'calm'; } };
export const CONTROLLERS = { moving, destructive, expanding, saboteur, creature, still };

/** Shared by every gift: turn to face where it is going, or the player when it is at rest. */
export function faceStep(g, dt) {
  const face = g.state === 'ACTIVE' || g.state === 'ESCAPING' || g.state === 'NEUTRALIZING' ? g.b.face ?? 0 : 0;
  g.rot = angleDamp(g.rot, face, 8, dt);
}
export { ROAM };
