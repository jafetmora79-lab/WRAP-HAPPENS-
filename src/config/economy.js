// Every balance number lives here, in upgrades.js, in nights.js or in gifts.js.
export const ECONOMY = {
  reward: { easy: 10, medium: 15, hard: 20 },
  perfectBonus: 0.25,
  perfectPar: 10, perfectFlap: 1.6,   // seconds on the station that still count as an efficient wrap: a base plus so much per flap
  combo: [[20, 2.5], [10, 2], [6, 1.5], [3, 1.25], [0, 1]],
  comboTimeout: 26,               // seconds without a delivery before the combo starts to melt (paused in transitions)
  expressTime: 24,
  overQuotaBonus: 1.0,
};
export const TIMING = {
  neutralize: 0.75,
  fold: 0.34,
  tape: 0.42,
  bow: 0.4,
  autoFold: 0.5, autoTape: 0.75, autoBow: 0.55,
  calm: 20,                       // how long a treat keeps a creature happy while it waits
  beltSpeed: 2.3,
  brakeFreeze: [0, 6, 8, 10], brakeCooldown: [0, 38, 32, 26],
  // the hired elf, by level: seconds a finished present waits, seconds per fold, tape or bow, and how long it keeps off after you touch the paper
  elfShip: [0, 1.6, 1.4, 0.9], elfWork: [0, 0, 1.5, 0.95], elfShy: 1.2,
  snackCooldown: [0, 13, 9, 6],
};
export const comboMultiplier = (n) => ECONOMY.combo.find(([min]) => n >= min)[1];
