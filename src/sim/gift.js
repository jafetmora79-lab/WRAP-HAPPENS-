import { GIFTS } from '../config/gifts.js';
import { MODIFIERS } from '../config/modifiers.js';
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
  ESCAPING: ['ACTIVE', 'QUEUED'],
  ON_WRAPPING_STATION: ['FOLDING', 'ESCAPING', 'HELD', 'NEUTRALIZING'],
  FOLDING: ['SEALED', 'ON_WRAPPING_STATION', 'ESCAPING'],
  SEALED: ['DECORATED', 'FOLDING'],
  DECORATED: ['DISPATCHED', 'FOLDING'],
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
    this.pose = { alert: 0, open: 0, inflate: 0, moving: 0, spikes: 0, on: 1, unwind: 0 };
    this.b = {};                   // behaviour scratch space
    this.method = this.def.method;
    this.usesNeeded = this.def.toolUses || 1;
    this.tapeNeeded = mods.includes('giant') ? MODIFIERS.giant.tape : 1;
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
    this.y = lerp(w.y0, 0, k) + Math.sin(Math.PI * w.t) * w.h;
    if (w.t >= 1) { this.tween = null; this.y = 0; this.pose.moving = 0; w.then?.(); }
  }
}
