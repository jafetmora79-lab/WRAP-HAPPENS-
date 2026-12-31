// What a sensible pair of hands would do next, as a path through the workshop. The lesson's ghost hand acts it out and the
// browser tests follow it with a real mouse, so the demonstration can never teach a gesture that does not work.
import * as THREE from 'three';
import { STATIONS, TOOL_X, TOOL_Z, TAPE_HOME, BOW_HOME, RIBBON_HOME, ROLLS, CHUTE } from './config/layout.js';
import { BY_HAND } from './config/gifts.js';
import { isCard } from './config/handling.js';
import { S } from './sim/gift.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), TREAT = ['fish', 'bread', 'cookie'];
const line = (a, b, n = 8, arc = 0) => Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).add(V(0, Math.sin((i / n) * Math.PI) * arc, 0)));
const bin = (id) => V(TOOL_X[id], 0.28, TOOL_Z - 0.1), drag = (what, path, o = {}) => ({ do: 'drag', what, path, ...o });
/** Middle of a present, or the part of it that is safe to hold. */
export const grip = (floor, g) => { const s = floor.view(g).size; return V(g.x, g.y + s.y * (g.h.grip ? g.h.grip[1] * 0.45 : 0.45), g.z); };

export function calm(sh, floor, g) {
  if (g.state === S.NEUTRALIZING || g.tween) return null; const at = grip(floor, g), tap = (what) => ({ do: 'tap', what, path: [at], g });
  if (g.thaw) return tap('ice'); if (BY_HAND.includes(g.method)) { const hot = floor.view(g).hotSpot?.(); return g.b.phase === 'warn' ? null : hot ? { ...tap(g.method), path: [hot] } : tap(g.method); } if (g.id === 'umbrella' && g.b.phase === 'big') return tap('close');
  if (g.b.phase === 'big' || g.b.spook > 0 || g.def.tame) return null;
  const r = g.h.regions && g.bare[0], to = r ? floor.view(g).region(r) : TREAT.includes(g.method) ? V(g.x + Math.sin(g.rot) * 0.2, g.y + floor.view(g).size.y * 0.6, g.z + 0.1) : at;
  return drag('tool', line(bin(g.method), to, 8, 0.25), { tool: g.method, g, region: r, slow: g.id === 'hedgehog' });
}
export function next(sh, floor) {
  if (!sh || sh.over) return null; const auto = (st, k) => (sh.level('wrapper') && st.i === 0) || (k && sh.level(k)); let first = null;
  for (const st of sh.stations) if (sh.stage(st) === 'done' && sh.jam <= 0) { const sv = floor.stations[st.i], a = V(STATIONS[st.i].x, 0.03 + sv.dim.h * 0.5, STATIONS[st.i].z); return drag('ship', line(a, V(CHUTE.x - 0.2, 0.75, CHUTE.z), 8, 0.2), { st }); }
  for (const st of sh.stations) {
    const g = st.gift, sv = floor.stations[st.i]; if (!g || g.tween || st.block > 0 || !sv.parcel || sv.open < 1) continue;
    const need = !g.secured && (sh.stage(st) !== 'lid' || !g.h.regions || g.bare.length) ? calm(sh, floor, g) : null; if (!g.secured && !(g.id === 'cat' && g.state === S.NEUTRALIZING)) { if (need) return need; continue; } if (g.state === S.NEUTRALIZING) continue;
    const torn = Object.keys(st.torn).find((k) => st.torn[k]);
    if (torn && sv.tears[torn] && !sh.tape.holder) { const p = sv.tears[torn].getWorldPosition(V()); return drag('patch', line(V(TAPE_HOME.x, 0.24, TAPE_HOME.z), p, 8, 0.2), { st, dwell: 0.6 }); }
    const stage = sh.stage(st), at = V(STATIONS[st.i].x, 0.03, STATIONS[st.i].z); if (!sv.still) return null;
    if (stage === 'paper') { if (auto(st, 'cutter') || !sh.canPull(st)) continue; const D = sv.rolls; if (D.r < 0.95) { const a = V(0.3, 0.06, D.end(D.r) - 0.04).add(at); return drag('pull', line(a, V(0.3, 0.06, a.z - at.z + (1.02 - D.r) * ROLLS.reach).add(at), 10), { st }); } const a = D.cutter.add(at); return drag('cut', line(a, a.clone().add(V(-1.66, 0, 0)), 8), { st }); }
    const id = sh.open(st).find((k) => !st.torn[k] && (sv.fresh[k] ?? 0) >= 1);
    if (id && !auto(st, stage === 'ends' ? 'corner' : null)) return drag(stage, sv.path(id), { st, id, card: isCard(id) });
    if (stage === 'tape' && !st.taping && !auto(st, 'taper') && Object.values(st.flaps).every((f) => !f.on || f.t > 0.9)) { if (sh.tape.holder) { first ??= calm(sh, floor, sh.tape.holder); continue; } const home = V(TAPE_HOME.x, 0.24, TAPE_HOME.z), q = (v) => sv.seam(st.tapes, 0.5, v, V()), s = Math.abs(sv.parcel.seams[Math.min(st.tapes, sv.parcel.seams.length - 1)].across.y) > 0.5 ? -1 : 1; return drag('tape', [...line(home, q(s * 1.05), 6, 0.1), ...[0.6, 0.2, -0.2, -0.6, -1.05].map((v) => q(v * s))], { st }); }
    if (stage === 'ribbon' && !st.ribboning && !auto(st, 'ribbon')) return drag('ribbon', [...line(V(RIBBON_HOME.x, 0.2, RIBBON_HOME.z), sv.around(1.04, V()), 6, 0.1), ...Array.from({ length: 8 }, (_, i) => sv.around(1 - (i + 1) / 7.7, V()))], { st });
    if (stage === 'bow' && !st.bowing && !auto(st, 'bow')) return drag('bow', line(V(BOW_HOME.x, 0.18, BOW_HOME.z), sv.bowSpot, 8, 0.15), { st });
  }
  if (first) return first;
  const free = sh.freeStation(), ready = sh.gifts.find((g) => g.state === S.SECURED && !g.tween); if (ready && free) return drag('place', line(grip(floor, ready), V(STATIONS[free.i].x, 0.55, STATIONS[free.i].z), 8, 0.25), { g: ready });
  for (const g of sh.gifts.filter((x) => x.state === S.ACTIVE && x.onBench && !x.tween).sort((a, b) => (sh.tape.holder === b) - (sh.tape.holder === a) || b.age - a.age)) { const c = calm(sh, floor, g); if (c) return c; }
  return null;
}
