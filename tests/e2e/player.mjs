// Plays with a real mouse at a human pace. What to do next comes from the same guide the lesson's ghost hand uses; everything
// that happens, happens because of pointer events. The simulation is only ever advanced, never told what to do.
const read = () => {
  const s = __WH.shift; if (!s) return {}; if (s.over) return { over: true }; const met = s.quota > 0 && s.stats.delivered >= s.quota, a = __WH.guide(); if (!a) return { met };
  return { met, do: a.do, what: a.what, id: a.id, tool: a.tool, slow: a.slow, dwell: a.dwell, uid: a.g?.uid, path: a.path.map((v) => __WH.screen(v)) };
};
const SPEED = 1150;                                            // pixels per second while pulling something: a comfortable drag
export const log = { time: {}, n: {} };
const len = (p) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
/** Real mouse along a path, the game running meanwhile. */
export async function pull(t, path, { speed = SPEED, dwell = 0, reach = 0.24, up = true, stop = 1, before } = {}) {
  const m = t.page.mouse, total = Math.max(0.12, len(path) / speed); await m.move(path[0].x, path[0].y); await t.run(reach); await m.down(); const n = Math.max(1, Math.round((path.length - 1) * stop));
  for (let i = 1; i <= n; i++) { await m.move(path[i].x, path[i].y, { steps: i === 1 ? 2 : 1 }); await t.run(total / (path.length - 1)); } if (before) await before(); if (dwell) await t.run(dwell); if (up) await m.up(); return reach + total + dwell;
}
/** One human-sized action. Returns what was attempted. */
export async function act(t, pace = 1) {
  const a = await t.ev(read); if (a.over || !a.path) { await t.run(0.12); return a; } let time = 0; const think = 0.2 * pace;
  if (a.do === 'tap') { await t.page.mouse.move(a.path[0].x, a.path[0].y); await t.run(0.22 * pace); await t.page.mouse.down(); await t.run(0.05); await t.page.mouse.up(); time = 0.27; }
  else time = await pull(t, a.path, { speed: (a.slow ? 420 : SPEED) / pace, dwell: a.dwell || 0, reach: 0.24 * pace });
  await t.run(think); log.time[a.what] = (log.time[a.what] || 0) + time + think; log.n[a.what] = (log.n[a.what] || 0) + 1; return a;
}
