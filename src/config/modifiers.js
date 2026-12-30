// Modifiers are layered on top of a gift; no gift knows about them.
export const MODIFIERS = {
  golden: { name: 'Golden', color: '#e8b53a', reward: 2, night: 2, weight: 0.7, note: 'Pays double' },
  giant: { name: 'Giant', color: '#b8543a', reward: 1.5, scale: 1.26, tape: 2, night: 3, weight: 1, note: 'Needs two strips of tape' },
  hyper: { name: 'Hyper', color: '#e2622d', reward: 1.4, speed: 1.45, night: 3, weight: 1, note: 'Faster, pays more' },
  frozen: { name: 'Frozen', color: '#7fc4de', reward: 1.25, thaw: 3, night: 2, weight: 1, note: 'Tap the ice to crack it' },
  sleepy: { name: 'Sleepy', color: '#8a80b8', reward: 1, speed: 0.6, night: 2, weight: 1.1, note: 'Slow and dozy' },
  express: { name: 'Express', color: '#c23a35', reward: 1.6, timed: true, night: 2, weight: 1, note: 'Bonus if it ships in time' },
};
const CLASH = [['hyper', 'sleepy'], ['frozen', 'express'], ['frozen', 'hyper']];
export function compatible(a, b) {
  return a !== b && !CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}
export const modAllowed = (gift, mod) => !(gift.noMods || []).includes(mod);
