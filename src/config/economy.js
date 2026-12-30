// Every balance number lives here, in upgrades.js, in nights.js or in gifts.js.
export const ECONOMY = {
  reward: { easy: 10, medium: 15, hard: 20 },
  perfectBonus: 0.25,
  perfectPar: 14,                 // seconds on the station (from placing to the bow) that still count as an efficient wrap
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
  calm: 26,                       // how long a treat keeps a creature happy while it waits
  beltSpeed: 2.3,
  brakeFreeze: [0, 6, 8, 10], brakeCooldown: [0, 38, 32, 26],
  snackCooldown: [0, 13, 9, 6],
};
export const comboMultiplier = (n) => ECONOMY.combo.find(([min]) => n >= min)[1];
