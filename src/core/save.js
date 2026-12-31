// Versioned campaign save. Coins earned during a shift are only banked when the shift ends, so refreshing cannot duplicate them.
const KEY = 'wrap-happens.save', VERSION = 1, SETTINGS = 'wrap-happens.settings';
export const fresh = () => ({ v: VERSION, night: 1, retries: 0, coins: 0, up: {}, gifts: {}, tutorial: false, completed: false, rank: null, endlessBest: 0,
  stats: { delivered: 0, perfect: 0, escapes: 0, tears: 0, coins: 0, maxCombo: 0, shifts: 0, fails: 0 }, bankedShift: 0 });
const MIGRATE = {};                                          // { 1: (old) => ({ ...old, v: 2, … }) } when the format changes
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: play on without saving */ } } };

export function load() {
  try {
    let s = JSON.parse(store.get(KEY));
    if (!s || typeof s.v !== 'number' || s.v > VERSION) return null;
    while (s.v < VERSION) s = MIGRATE[s.v](s);
    const d = fresh(); s = { ...d, ...s, stats: { ...d.stats, ...s.stats } };
    s.night = Math.min(5, Math.max(1, s.night | 0)); s.coins = Math.max(0, Math.round(Number(s.coins) || 0));
    return s;
  } catch { return null; }
}
export const persist = (s) => store.set(KEY, JSON.stringify(s));
export const wipe = () => { try { localStorage.removeItem(KEY); } catch { /* nothing to do */ } };
export const giftRecord = (s, id) => (s.gifts[id] ??= { seen: false, wrapped: 0, escapes: 0, mods: [] });

/** Banks a finished shift exactly once. */
export function bank(save, r) {
  save.coins += r.coins; save.stats.shifts++; save.stats.coins += r.coins;
  for (const k of ['delivered', 'perfect', 'escapes', 'tears']) save.stats[k] += r[k];
  save.stats.maxCombo = Math.max(save.stats.maxCombo, r.maxCombo);
  const fresh_ = [];
  for (const id of r.discovered) { const g = giftRecord(save, id); if (!g.seen) { g.seen = true; fresh_.push(id); } }
  for (const [id, n] of Object.entries(r.wrapped)) giftRecord(save, id).wrapped += n;
  for (const [id, n] of Object.entries(r.escaped)) giftRecord(save, id).escapes += n;
  for (const [id, m] of Object.entries(r.mods)) { const g = giftRecord(save, id); g.mods = [...new Set([...g.mods, ...m])]; }
  if (r.endless) save.endlessBest = Math.max(save.endlessBest, r.delivered);
  else if (r.success) { save.retries = 0; if (save.night >= 5) { if (!save.completed) { save.completed = true; save.rank = rank(save); } } else save.night++; }
  else { save.retries++; save.stats.fails++; }
  persist(save);
  return fresh_;
}
export const RANKS = { S: "Santa's Right Hand", A: 'Master Wrapper', B: 'Certified Elf', C: 'Seasonal Employee', D: 'Reindeer Maintenance', F: 'Naughty List' };
export function rank(save) {
  const s = save.stats, n = Math.max(1, s.delivered);
  const score = (s.perfect / n) * 45 + Math.min(1, s.delivered / 170) * 30 + Math.max(0, 1 - (s.escapes * 2 + s.tears) / n) * 25 - s.fails * 6;
  return score >= 84 ? 'S' : score >= 70 ? 'A' : score >= 55 ? 'B' : score >= 40 ? 'C' : score >= 25 ? 'D' : 'F';
}
const PHONE = globalThis.matchMedia?.('(pointer: coarse)').matches;
export const loadSettings = () => { let s = {}; try { s = JSON.parse(store.get(SETTINGS)) || {}; } catch { /* defaults */ } return { master: 0.8, sfx: 0.9, music: 0.45, mute: false, motion: true, quality: PHONE ? 'medium' : 'high', ...s }; };
export const saveSettings = (s) => store.set(SETTINGS, JSON.stringify(s));
