// Whole shifts and shopping trips for simulated elves.
import { Shift } from '../src/sim/shift.js';
import { Bot } from '../src/sim/bot.js';
import { UPGRADES, UPGRADE, upgradeCost } from '../src/config/upgrades.js';
export { Bot };

export function playShift(opts, skill, hook) {
  const s = new Shift(opts); hook?.(s);
  const bot = new Bot(s, skill);
  const dt = 1 / 30;
  while (!s.over) { s.update(dt); bot.update(dt); }
  return s;
}
export const BUILDS = {
  smart: ['nimble', 'nimble', 'bonus', 'restraints', 'double', 'station', 'taper', 'bow', 'wrapper', 'bonus', 'snacks', 'quality', 'holding', 'tape', 'restraints', 'nimble', 'bonus', 'overtime', 'paper'],
  cheap: null,
  random: null,
};
export function shop(save, build, night, rng) {
  const open = () => UPGRADES.filter((u) => (save.up[u.id] || 0) < u.max && (u.night || 1) <= night);
  const price = (id) => upgradeCost(id, save.up[id] || 0);
  const buy = (id) => { save.coins -= price(id); save.up[id] = (save.up[id] || 0) + 1; };
  if (build === 'smart') {
    const bought = { ...save.up };
    for (const id of BUILDS.smart) {
      if (bought[id] > 0) { bought[id]--; continue; }
      if ((UPGRADE[id].night || 1) > night) continue;
      if (price(id) > save.coins) break;
      buy(id);
    }
    return;
  }
  for (;;) {
    const can = open().filter((u) => price(u.id) <= save.coins);
    if (!can.length) return;
    buy(build === 'cheap' ? can.sort((a, b) => price(a.id) - price(b.id))[0].id : rng.pick(can).id);
  }
}
