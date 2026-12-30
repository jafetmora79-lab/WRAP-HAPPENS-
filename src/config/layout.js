// Workbench coordinates. The bench top is y = 0; x runs left to right, +z is toward the player.
export const BENCH = { x0: -3.05, x1: 3.72, z0: -1.62, z1: 1.7 };
export const ROAM = { x0: -2.7, x1: 3.2, z0: -0.45, z1: 1.3 };            // where loose presents may wander
export const STATIONS = [{ x: 0.12, z: 0.42 }, { x: 2.42, z: 0.42 }];
export const SLOTS = [                                                      // resting places for presents waiting to be wrapped
  { x: -1.62, z: 0.95 }, { x: -2.5, z: -0.02 }, { x: -2.62, z: 1.12 },
  { x: -3.85, z: 0.98 }, { x: -5.0, z: 0.98 },                              // these two come with Additional Holding Space
  { x: -1.42, z: -0.24 }, { x: -3.2, z: 0.3 }, { x: -0.95, z: 1.28 },       // overflow: only when a present is thrown back onto a full bench
];
export const BASE_SLOTS = 3, HOLDING_SLOTS = 2;
export const BELT = { z: -0.95, y: 0.16, x0: -7.4, x1: -3.05, waits: [-3.55, -4.6, -5.65] };
export const CHUTE = { x: 4.55, z: 0.42 };
export const TAPE_HOME = { x: 1.27, z: -1.05 };
export const BOW_HOME = { x: 2.1, z: -1.05 };
export const TOOL_Z = -1.08;
export const TOOL_X = { strap: -2.62, pad: -2.0, fish: -1.38, band: -0.76, bread: -0.14, cookie: 0.48, shield: 2.86 };
