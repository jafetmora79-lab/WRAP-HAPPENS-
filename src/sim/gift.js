import { GIFTS } from '../config/gifts.js';
import { MODIFIERS } from '../config/modifiers.js';
import { HANDLING, planOf } from '../config/handling.js';
import { freshMarks } from './quality.js';
import { smooth, lerp } from '../core/util.js';

// The one authoritative state machine. Any transition not listed here is refused.
export const S = Object.freeze({
  QUEUED: 'QUEUED', ARRIVING: 'ARRIVING', AVAILABLE: 'AVAILABLE', ACTIVE: 'ACTIVE', HELD: 'HELD', ESCAPING: 'ESCAPING',
  NEUTRALIZING: 'NEUTRALIZING', SECURED: 'SECURED', ON_STATION: 'ON_WRAPPING_STATION', FOLDING: 'FOLDING', SEALED: 'SEALED',
  DECORATED: 'DECORATED', DISPATCHED: 'DISPATCHED',
});
const NEXT = {
  QUEUED: ['ARRIVING'],
  ARRIVING: ['AVAILABLE'],
  AVAILABLE: ['ACTIVE'],
  ACTIVE: ['HELD', 'NEUTRALIZING', 'ESCAPING', 'SECURED', 'ON_WRAPPING_STATION'],
  HELD: ['ACTIVE', 'SECURED', 'ON_WRAPPING_STATION'],
  NEUTRALIZING: ['ACTIVE', 'SECURED', 'ON_WRAPPING_STATION'],
  SECURED: ['HELD', 'ACTIVE', 'ON_WRAPPING_STATION'],
  ESCAPING: ['ACTIVE', 'QUEUED', 'NEUTRALIZING'],
  ON_WRAPPING_STATION: ['FOLDING', 'ESCAPING', 'HELD', 'NEUTRALIZING'],
  FOLDING: ['HELD', 'SEALED', 'ON_WRAPPING_STATION', 'ESCAPING', 'NEUTRALIZING'],
  SEALED: ['DECORATED', 'FOLDING'],
  DECORATED: ['DISPATCHED', 'FOLDING', 'SEALED'],
  DISPATCHED: [],
};
let nextId = 1;

export class Gift {
  constructor(id, mods = []) {
    this.uid = nextId++;
    this.id = id;
    this.def = GIFTS[id];
    this.mods = mods;
    this.state = S.QUEUED;
    this.x = 0; this.y = 0; this.z = 0; this.rot = 0;
    this.secured = false;
    this.uses = 0;                 // how many times the right tool has been applied
    this.mistakes = 0;
    this.speed = mods.reduce((s, m) => s * (MODIFIERS[m].speed || 1), 1);
    this.thaw = mods.includes('frozen') ? MODIFIERS.frozen.thaw : 0;
    this.expressT = null;
    this.calmT = 0;
    this.slot = -1;
    this.station = null;
    this.tween = null;
    this.t = 0;                    // seconds in the current state
    this.age = 0;                  // seconds loose on the bench
    // what the views read, whatever the behaviour is
    this.pose = { alert: 0, open: 0, inflate: 0, moving: 0, spikes: 0, on: 1, fall: 0 };
    this.b = {};                   // behaviour scratch space
    this.method = this.def.method;
    // body on the table
    const h = this.h = HANDLING[id], k = this.scale = mods.includes('giant') ? MODIFIERS.giant.scale : 1;
    this.r = h.body.r * k; this.m = h.body.m * k ** 3; this.bounce = h.body.bounce || 0; this.drag = 5;
    this.vx = this.vy = this.vz = 0; this.want = null; this.kin = false; this.odo = 0;
    this.anim = 'idle';            // what the body is doing: idle look clean walk run swat reach eat calm crouch jump struggle startled snap sniff
    this.covered = {};             // sharp regions that have been padded
    this.contained = false;        // shut in its cardboard box for good
    this.usesNeeded = h.regions ? Object.keys(h.regions).length : this.def.toolUses || 1;
    this.plan = planOf(h.wrap, mods.includes('giant') ? MODIFIERS.giant.tape - 1 : 0); this.tapeNeeded = this.plan.at(-1).tapes; this.marks = freshMarks();
  }
  has(mod) { return this.mods.includes(mod); }
  can(state) { return NEXT[this.state].includes(state); }
  to(state) {
    if (this.state === state) return true;
    if (!this.can(state)) return false;
    this.state = state; this.t = 0;
    return true;
  }
  get loose() { return this.state === S.ACTIVE && !this.tween; }
  get onBench() { return this.state === S.ACTIVE || this.state === S.HELD || this.state === S.NEUTRALIZING || this.state === S.SECURED || this.state === S.ESCAPING; }

  /** Sharp regions still uncovered. */
  get bare() { return this.secured || !this.h.regions ? [] : Object.keys(this.h.regions).filter((k) => !this.covered[k]); }
  /** Is this just air beside it? */
  misses(at) { const f = this.h.flesh; return !!f && !!at && !this.secured && !f.some(([a, b, c, d]) => at.x >= a && at.x <= b && at.y >= c && at.y <= d); }
  /** Would holding it here hurt? `at` is in units of the model's box: x -0.5..0.5, y 0..1. */
  hurts(at) {
    const h = this.h; if (this.secured || !h.grip || !at || at.y <= h.grip[1]) return null;
    if (h.regions) { const hit = Object.entries(h.regions).filter(([, r]) => Math.hypot(r.at[0] - at.x, r.at[1] - at.y) < r.r * 1.7).sort((a, b) => Math.hypot(a[1].at[0] - at.x, a[1].at[1] - at.y) - Math.hypot(b[1].at[0] - at.x, b[1].at[1] - at.y))[0]; if (hit && this.covered[hit[0]]) return null; }
    return h.hurt;
  }
  get body() { return !this.tween && (this.state === S.ACTIVE || this.state === S.SECURED || this.state === S.ESCAPING || (this.state === S.NEUTRALIZING && !this.station)); }
  /** Ballistic jump that comes down at (x, z). */
  leap(x, z, vy = 3.4) { const t = (2 * vy) / 15 + 0.01; this.vy = vy; this.y = Math.max(this.y, 0.01); this.vx = ((x - this.x) / t) * 1.06; this.vz = ((z - this.z) / t) * 1.06; this.want = null; if (Math.hypot(this.vx, this.vz) > 0.1) this.b.face = Math.atan2(this.vx, this.vz); }
  moveTo(x, z, height, dur, then) {
    this.tween = { x0: this.x, z0: this.z, y0: this.y, x, z, h: height, t: 0, dur: Math.max(dur, 0.01), then };
    this.pose.moving = 1;
    if (Math.hypot(x - this.x, z - this.z) > 0.05) this.b.face = Math.atan2(x - this.x, z - this.z);
  }
  stepTween(dt) {
    const w = this.tween;
    if (!w) return;
    w.t = Math.min(1, w.t + dt / w.dur);
    const k = w.h > 0.05 ? w.t : smooth(w.t);
    this.x = lerp(w.x0, w.x, k); this.z = lerp(w.z0, w.z, k);
    this.y = lerp(w.y0, w.y1 ?? 0, k) + Math.sin(Math.PI * w.t) * w.h;
    if (w.t >= 1) { this.tween = null; this.y = w.y1 ?? 0; this.pose.moving = 0; w.then?.(); }
  }
}
