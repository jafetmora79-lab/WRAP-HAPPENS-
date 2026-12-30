// Plays the game the way a person does: looks at the bench, moves a real mouse, clicks. It never calls the simulation directly.
export function plan() { const a = next(), s = __WH.shift; if (s && s.stats.delivered >= s.quota) a.met = true; return a; }
function next() {                                       // runs in the page; returns the next thing to click
  const s = __WH.shift, P = [{ x: 0.12, z: 0.42 }, { x: 2.42, z: 0.42 }], f = __WH.game.floor;
  const station = (st) => __WH.screen({ x: P[st.i].x, y: 0.3, z: P[st.i].z }), gift = (g) => { const v = f.view(g); return __WH.screen({ x: g.x, y: g.y + v.size.y * 0.45, z: g.z }); };
  const calm = (g) => {
    if (g.state === 'NEUTRALIZING' || g.tween) return null; if (g.thaw) return { why: 'ice', uid: g.uid, p: gift(g) };
    if (g.method === 'latch' || g.method === 'switch') return g.b.phase === 'warn' ? null : { why: g.method, uid: g.uid, p: gift(g) };
    if (g.id === 'umbrella' && g.b.phase === 'big') return { why: 'close', uid: g.uid, p: gift(g) };
    if (g.b.phase === 'big' || g.b.spook > 0) return null;
    const b = f.tools[g.method].bin.position; return { why: g.method, uid: g.uid, slow: g.id === 'hedgehog', tool: __WH.screen({ x: b.x, y: 0.3, z: b.z }), p: gift(g) };
  };
  if (!s || s.over) return { over: true };
  const own = (st, k) => (s.level('wrapper') && st.i === 0) || (k && s.level(k));
  for (const st of s.stations) if (s.stage(st) === 'done' && s.jam <= 0) return { why: 'ship', p: station(st) };
  for (const st of s.stations) {
    const g = st.gift; if (!g || g.tween) continue; if (!g.secured) { const c = calm(g); if (c) return c; continue; }
    const stage = s.stage(st); if (stage === 'bow' && !st.bowing && !own(st, 'bow')) return { why: 'bow', p: station(st) };
    if (stage === 'tape' && !st.taping && !own(st, 'taper')) { if (s.tape.holder) { const c = calm(s.tape.holder); if (c) return c; continue; } return { why: 'tape', p: station(st) }; }
    if ((stage === 'sides' || stage === 'ends') && !own(st)) return { why: stage, p: station(st) };
  }
  const ready = s.gifts.find((g) => g.state === 'SECURED'); if (ready && s.freeStation()) return { why: 'place', uid: ready.uid, p: gift(ready) };
  for (const g of s.gifts.filter((x) => x.state === 'ACTIVE' && !x.tween).sort((a, b) => (s.tape.holder === b) - (s.tape.holder === a) || b.age - a.age)) { const c = calm(g); if (c) return c; }
  return {};
}
const where = (uid) => { const g = __WH.shift.gifts.find((x) => x.uid === uid), v = g && __WH.game.floor.view(g); return g ? { ...__WH.screen({ x: g.x, y: g.y + v.size.y * 0.45, z: g.z }), spook: g.b.spook > 0, big: g.b.phase === 'big' } : null; };
const step = (t, s, uid) => t.ev(([x, id, f]) => { __WH.run(x); return new Function('uid', `return (${f})(uid)`)(id); }, [s, uid, where.toString()]);
const PLAN = `(() => { ${next}; return (${plan})(); })()`;
/** One human-sized action. Returns what was attempted. */
export async function act(t, pace = 1) {
  const a = await t.ev(PLAN); if (a.over) { await t.run(0.2); return a; } if (!a.p) { await t.run(0.2); return a; }
  if (a.tool) {
    await t.click(a.tool); let p = await step(t, 0.3 * pace, a.uid);
    if (a.slow && p) { await t.page.mouse.move(p.x, p.y); p = await step(t, 1.6, a.uid); }   // no sudden movements near the hedgehog
    if (p && !p.spook && !p.big) await t.click(p);
    if (await t.ev(() => !!__WH.game.input.tool)) await t.page.mouse.click(8, 400, { button: 'right' });
  } else await t.click(a.p);
  await t.run(0.4 * pace); return a;
}
