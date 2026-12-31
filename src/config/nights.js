// quota / time are tuned with `npm run test:sim` (tests/balance.mjs).
/** How lively everything is, night by night; every shift also speeds up by RUSH from the first bell to the last. */
export const PACE = [1, 1.05, 1.12, 1.2, 1.28], RUSH = 0.18;
export const NIGHTS = [
  { date: 'December 20', title: 'First Day on the Job', quota: 8, time: 180, bench: 2, interval: 3.4, hazards: 1, modifiers: 0, maxMods: 0, events: [],
    unlocks: ['teddy', 'cat', 'cactus', 'basketball'] },
  { date: 'December 21', title: 'Things Are Moving', quota: 10, time: 180, bench: 3, interval: 3.0, hazards: 1, modifiers: 0.16, maxMods: 1, events: ['golden'],
    unlocks: ['frog', 'robot', 'pufferfish'] },
  { date: 'December 22', title: 'Workplace Hazards', quota: 13, time: 210, bench: 3, interval: 2.6, hazards: 2, modifiers: 0.24, maxMods: 1, events: ['golden', 'double', 'flicker', 'rush'],
    unlocks: ['crab', 'fan', 'teeth'] },
  { date: 'December 23', title: 'Santa Has Lost Control', quota: 20, time: 240, bench: 3, interval: 2.2, hazards: 2, modifiers: 0.3, maxMods: 2, events: ['golden', 'double', 'flicker', 'rush', 'batch'],
    unlocks: ['hedgehog', 'goose', 'jack'] },
  { date: 'December 24', title: 'Christmas Eve', quota: 34, time: 300, bench: 3, interval: 1.8, hazards: 2, modifiers: 0.36, maxMods: 2, events: ['golden', 'double', 'flicker', 'rush', 'batch'],
    unlocks: ['umbrella', 'magnet', 'raccoon'] },
];
export const ENDLESS = { date: 'December 25', title: 'Endless Christmas', quota: 0, time: 120, bench: 3, interval: 1.6, hazards: 3, modifiers: 0.42, maxMods: 2,
  events: ['golden', 'double', 'flicker', 'rush', 'batch'], unlocks: [], endless: true, timePerDelivery: 6, timeDecay: 0.09, timeFloor: 1.5 };
