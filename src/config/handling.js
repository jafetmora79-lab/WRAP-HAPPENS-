// How each present is handled, wrapped and bumped into. One row per gift; shapes and rules live in PROFILES.
//   wrap     which profile below; `fit` is the finished parcel (half width, height, half depth) before the size modifier
//   body     table collider radius, mass, and how bouncy it is
//   restless seconds an uncooperative present stays put on the mat (Infinity: it just sits there)
//   struggle seconds you can hold it before it breaks free
//   regions  spots that hurt until covered. `at` is in units of the model's own box (x, z -0.5..0.5, y 0..1); `flap` is the paper it ruins
//   live     an animal: its parcel gets breathing holes and a stamp on the paper
//   grip     where it is safe to hold, as a height range of the model
export const PROFILES = {
  box: { stages: [['sides', ['L', 'R']], ['ends', ['F', 'B']]] },
  round: { stages: [['gather', ['G0', 'G1', 'G2', 'G3']]] },
  roll: { stages: [['roll', ['O']], ['twist', ['TL', 'TR']]] },
  tall: { stages: [['sides', ['L', 'R']], ['neck', ['T']]] },
  wide: { stages: [['sides', ['L', 'R']], ['ends', ['F', 'B']]] },
  soft: { stages: [['sides', ['L', 'R']], ['neck', ['T']]] },
  strips: { stages: [['strips', ['S0', 'S1', 'S2', 'S3']]] },
  crate: { stages: [['lid', ['cL', 'cR', 'cF', 'cB']], ['sides', ['L', 'R']]] },
};
export const OPPOSITE = { L: 'R', R: 'L', F: 'B', B: 'F', cL: 'cR', cR: 'cL', cF: 'cB', cB: 'cF', G0: 'G2', G2: 'G0', G1: 'G3', G3: 'G1', TL: 'TR', TR: 'TL', S0: 'S1', S1: 'S0', S2: 'S3', S3: 'S2' };
const I = Infinity;
export const HANDLING = {
  teddy: { wrap: 'soft', fit: [0.45, 1.06, 0.36], body: { r: 0.38, m: 0.8 }, restless: I },
  cat: { wrap: 'crate', live: true, fit: [0.56, 0.62, 0.46], body: { r: 0.44, m: 1.3 }, struggle: 2.8, rage: 3.6 },
  goose: { wrap: 'crate', live: true, fit: [0.44, 0.86, 0.46], body: { r: 0.32, m: 1.1 }, struggle: 2.6, rage: 3.4 },
  frog: { wrap: 'crate', live: true, fit: [0.44, 0.42, 0.4], body: { r: 0.32, m: 0.6 }, struggle: 2.2, rage: 2.2 },
  raccoon: { wrap: 'crate', live: true, fit: [0.6, 0.72, 0.48], reinforced: true, body: { r: 0.38, m: 1.3 }, struggle: 2.8, rage: 4.2 },
  hedgehog: { wrap: 'crate', live: true, fit: [0.46, 0.54, 0.5], padded: true, body: { r: 0.34, m: 0.8 }, struggle: 3, rage: 5 },
  basketball: { wrap: 'round', fit: [0.43, 0.83, 0.43], body: { r: 0.4, m: 0.5, bounce: 0.62 }, restless: 0.8 },
  pufferfish: { wrap: 'round', live: true, fit: [0.45, 0.8, 0.43], body: { r: 0.36, m: 0.5, bounce: 0.45 }, restless: 4 },
  umbrella: { wrap: 'roll', fit: [0.62, 0.3, 0.16], body: { r: 0.24, m: 0.5 }, restless: 4 },
  cactus: { wrap: 'tall', fit: [0.6, 1.2, 0.42], body: { r: 0.33, m: 2.2 }, restless: I, grip: [0, 0.36], hurt: 'prick',
    regions: { top: { at: [0, 0.9, 0], r: 0.27, flap: 'T' }, left: { at: [-0.41, 0.66, 0.04], r: 0.25, flap: 'L' }, right: { at: [0.41, 0.74, 0.04], r: 0.25, flap: 'R' } } },
  crab: { wrap: 'crate', live: true, fit: [0.58, 0.56, 0.46], body: { r: 0.4, m: 0.9 }, struggle: 3, rage: 5.5, grip: [0, 0.6], hurt: 'pinch',
    regions: { left: { at: [-0.34, 0.8, 0.1], r: 0.3, flap: 'L' }, right: { at: [0.34, 0.8, 0.1], r: 0.3, flap: 'R' } } },
  teeth: { wrap: 'wide', fit: [0.46, 0.62, 0.32], body: { r: 0.36, m: 0.7 }, restless: 3 },
  robot: { wrap: 'box', fit: [0.42, 0.56, 0.54], body: { r: 0.32, m: 1.4 }, restless: 1.6 },
  jack: { wrap: 'box', fit: [0.37, 0.66, 0.34], body: { r: 0.34, m: 1.2 }, restless: 4 },
  magnet: { wrap: 'strips', shape: 'arch', fit: [0.47, 0.96, 0.22], body: { r: 0.34, m: 2 }, restless: I },
  fan: { wrap: 'strips', shape: 'disc', fit: [0.47, 1.08, 0.33], body: { r: 0.36, m: 2 }, restless: I },
};
/** Every flap of a profile, in folding order. */
export const flapsOf = (wrap) => PROFILES[wrap].stages.flatMap(([, f]) => f);
export const isCard = (id) => id[0] === 'c';
export const FOLD = { snap: 0.94, enough: 0.7, tape: 0.66 };       // how far a drag must go: snaps by itself, counts on release, share of the seam
