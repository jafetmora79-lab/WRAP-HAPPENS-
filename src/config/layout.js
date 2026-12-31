// Workbench coordinates. The bench top is y = 0; x runs left to right, +z is toward the player.
export const BENCH = { x0: -3.05, x1: 4.12, z0: -1.62, z1: 2.2 };
export const ROAM = { x0: -2.7, x1: 3.55, z0: -0.45, z1: 1.6 };            // where loose presents may wander
export const STATIONS = [{ x: 0.2, z: 0.42 }, { x: 2.8, z: 0.42 }];
export const SLOTS = [                                                      // resting places for presents waiting to be wrapped
  { x: -1.6, z: 1.22 }, { x: -1.62, z: -0.1 }, { x: -2.55, z: 1.3 },
  { x: -3.85, z: 1.06 }, { x: -5.0, z: 1.06 },                              // these two come with Additional Holding Space
  { x: -2.5, z: 0.3 }, { x: 1.5, z: 1.0 }, { x: 1.5, z: -0.3 },       // overflow: only when a present is thrown back onto a full bench
];
export const BASE_SLOTS = 3, HOLDING_SLOTS = 2;
export const BELT = { z: -0.2, y: 0.02, x0: -7.4, x1: -3.05, half: 0.5, waits: [-3.62, -4.66, -5.7] };
export const CHUTE = { x: 4.95, z: 0.42 };
export const LEVER = { x: 4.26, z: -0.62 };
// tape and bows sit in front of the mats, on the player's side, so nothing being wrapped is ever in the way
export const TAPE_HOME = { x: 1.18, z: 1.86 };
export const BOW_HOME = { x: 1.84, z: 1.86 };
export const RIBBON_HOME = { x: 2.44, z: 1.86 };
/** The paper dispenser behind each mat: its z, where the lip is, and how far toward the player an ideal sheet is pulled. */
export const ROLLS = { z: -0.68, lip: -0.5, reach: 1.75 };
export const TOOL_Z = -1.08;
export const TOOL_X = { strap: -2.55, pad: -1.76, fish: -0.97, band: -0.18, bread: 0.61, cookie: 1.4, shield: 3.0 };
/** The slide from the bench end to Santa's sack: a point for every 0..1, and the way it is heading there. */
const slide = [[4.42, 0.0, 0.42], [5.35, -0.05, 0.36], [6.05, 0.0, -0.75]];
export const SLIDE = {
  at(u) { const v = 1 - u, [a, b, c] = slide, q = (k) => v * v * a[k] + 2 * u * v * b[k] + u * u * c[k]; return { x: q(0), y: 0.02 + 0.06 * Math.sin(u * 3.1) - 0.0 * u, z: q(2) }; },
  yaw(u) { const a = this.at(u), b = this.at(Math.min(1, u + 0.02)); return Math.atan2(-(b.z - a.z), b.x - a.x); },
};
