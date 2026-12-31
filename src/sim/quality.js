// How well a present was wrapped, 0 to 100, from what the hands really did. Steps a profile does not have, and steps a machine
// did, are left out and the rest is weighed again, so buying a machine never costs marks.
const WEIGHT = { paper: 20, cover: 25, folds: 20, tape: 15, care: 10, finish: 10 };
export const GRADES = [[95, 'Perfect', 1.5], [85, 'Excellent', 1.3], [70, 'Neat', 1.15], [50, 'Acceptable', 1], [0, 'Poor', 0.75]];
export const freshMarks = () => ({ paper: null, folds: {}, tapes: [], patches: 0, finish: [] });
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), unit = (v) => Math.max(0, Math.min(1, v));
/** Paper length against the ideal: anything close counts as right, waste costs a little at a time. */
export const paperMark = (r) => unit(r <= 1.12 ? 1 : 1 - (r - 1.12) * 1.7);
export function judge(g) {
  const m = g.marks, part = { paper: m.paper === null ? null : paperMark(m.paper), cover: unit(1 - m.patches * 0.3), folds: mean(Object.values(m.folds)), tape: mean(m.tapes), care: unit(1 - g.mistakes * 0.5), finish: mean(m.finish) };
  let sum = 0, all = 0; for (const k in WEIGHT) if (part[k] !== null) { sum += WEIGHT[k] * part[k]; all += WEIGHT[k]; }
  let score = Math.round((sum / all) * 100); if (g.mistakes) score = Math.min(score, 94);
  const [, grade, pay] = GRADES.find(([min]) => score >= min), low = Object.entries(part).filter(([, v]) => v !== null).sort((a, b) => a[1] - b[1])[0];
  const say = score >= 95 ? ['Santa approves!', 'Perfect corners!', 'Flawless!'][g.uid % 3] : low[0] === 'paper' && low[1] < 0.9 ? 'Too much paper' : low[0] === 'tape' && low[1] < 0.8 ? 'Crooked tape' : low[0] === 'cover' && low[1] < 0.9 ? 'A patched parcel' : low[0] === 'finish' && low[1] < 0.75 ? 'Lopsided bow' : score >= 70 ? 'Neatly wrapped!' : score >= 50 ? 'Good enough' : 'A bit of a mess';
  return { score, grade, pay, say, part };
}
