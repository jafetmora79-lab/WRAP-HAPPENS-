// How each present is handled, wrapped and bumped into. One row per gift; shapes and rules live in PROFILES.
//   wrap     which profile below; `fit` is its parcel (half width, height, half depth) before the size modifier. The paper itself is cut to the
//            model that is really on the mat; `fit` sizes the cardboard boxes and tells the rules how much paper is needed
//   body     table collider radius, mass, and how bouncy it is
//   restless seconds an uncooperative present stays put on the mat (Infinity: it just sits there)
//   struggle seconds you can hold it before it breaks free
//   regions  spots that hurt until covered. `at` is in units of the model's own box (x, z -0.5..0.5, y 0..1); `flap` is the paper it ruins
//   live     an animal: its parcel gets breathing holes and a stamp on the paper
//   grip     where it is safe to hold, as a height range of the model
//   flesh    the outline of something spindly, as [x0, x1, y0, y1] boxes: a hand between them touches nothing at all
const boxed = (a, b, f, k) => [['sides', [a, b]], ['tape', 1], ['ends', [f]], ['tape', 1], ['ends', [k]], ['tape', 1]];
/** What happens to each kind of parcel, in order. ['tape', n] is n short strips. Paper comes first, ribbon and bow last, always. */
export const PROFILES = {
  box: { stages: boxed('L', 'R', 'F', 'B') },
  wide: { stages: boxed('L', 'R', 'F', 'B') },
  strips: { stages: boxed('S0', 'S1', 'S2', 'S3') },
  crate: { stages: [['lid', ['cL', 'cR', 'cF', 'cB']], ...boxed('L', 'R', 'F', 'B')] },
  round: { stages: [['gather', ['G0', 'G1', 'G2', 'G3']]] },
  roll: { stages: [['roll', ['O']], ['tape', 1], ['twist', ['TL', 'TR']]] },
  tall: { stages: [['sides', ['L', 'R']], ['tape', 1], ['neck', ['T']]], fold: { snap: 0.82, enough: 0.7 } },
  soft: { stages: [['sides', ['L', 'R']], ['neck', ['T']]], fold: { snap: 0.78, enough: 0.65 } },       // the ribbon alone holds a pouch
};
const plans = {};
/** The same list with a running count of strips: [{ name, ids, tapes }]. A giant takes `extra` more strips on its first seam. */
export function planOf(wrap, extra = 0) {
  return (plans[wrap + extra] ??= (() => { let n = 0; return PROFILES[wrap].stages.map(([name, ids]) => { if (name !== 'tape') return { name, ids, tapes: n }; n += ids + (n ? 0 : extra); return { name, ids: [], tapes: n }; }); })());
}
/** How much paper comes off the roll for a present, from its parcel's half width, height and half depth. */
export function paperFor(h, k = 1) {
  const [w, H, d] = h.fit.map((v) => v * k); return h.wrap === 'round' ? 5.4 * w + 0.4 : h.wrap === 'roll' ? 8.5 * d + 0.3 : h.wrap === 'tall' || h.wrap === 'soft' ? 2 * (w + H) + 0.3 : 4.2 * w + 2 * H;
}
export const PAPER = { short: 0.93, snap: [0.93, 1.1], max: 1.5 };          // shares of the ideal length
export const OPPOSITE = { L: 'R', R: 'L', F: 'B', B: 'F', cL: 'cR', cR: 'cL', cF: 'cB', cB: 'cF', G0: 'G2', G2: 'G0', G1: 'G3', G3: 'G1', TL: 'TR', TR: 'TL', S0: 'S1', S1: 'S0', S2: 'S3', S3: 'S2' };
const I = Infinity;
export const HANDLING = {
  teddy: { wrap: 'soft', fit: [0.41, 1.01, 0.28], body: { r: 0.38, m: 0.8 }, restless: I },
  cat: { wrap: 'crate', live: true, fit: [0.56, 0.62, 0.46], body: { r: 0.44, m: 1.3 }, struggle: 2.8, rage: 3.6 },
  goose: { wrap: 'crate', live: true, fit: [0.44, 0.86, 0.46], body: { r: 0.32, m: 1.1 }, struggle: 2.6, rage: 3.4 },
  frog: { wrap: 'crate', live: true, fit: [0.44, 0.42, 0.4], body: { r: 0.32, m: 0.6 }, struggle: 2.2, rage: 2.2 },
  raccoon: { wrap: 'crate', live: true, fit: [0.6, 0.72, 0.48], reinforced: true, body: { r: 0.38, m: 1.3 }, struggle: 2.8, rage: 4.2 },
  hedgehog: { wrap: 'crate', live: true, fit: [0.46, 0.54, 0.5], padded: true, body: { r: 0.34, m: 0.8 }, struggle: 3, rage: 5 },
  basketball: { wrap: 'round', fit: [0.43, 0.87, 0.43], body: { r: 0.4, m: 0.5, bounce: 0.62 }, restless: 0.8 },
  pufferfish: { wrap: 'round', live: true, fit: [0.42, 0.76, 0.39], body: { r: 0.36, m: 0.5, bounce: 0.45 }, restless: 4 },
  umbrella: { wrap: 'roll', fit: [0.4, 0.19, 0.1], body: { r: 0.24, m: 0.5 }, restless: 4 },
  cactus: { wrap: 'tall', fit: [0.41, 1.03, 0.25], body: { r: 0.33, m: 2.2 }, restless: I, grip: [0, 0.4], hurt: 'prick', flesh: [[-0.32, 0.32, -0.1, 0.42], [-0.26, 0.22, 0.38, 1.02], [-0.54, -0.2, 0.6, 0.95], [0.18, 0.54, 0.48, 0.86]],
    regions: { top: { at: [-0.03, 0.82, 0], r: 0.19, flap: 'T' }, left: { at: [-0.388, 0.8, 0], r: 0.13, flap: 'L' }, right: { at: [0.376, 0.69, 0], r: 0.13, flap: 'R' } } },
  crab: { wrap: 'crate', live: true, fit: [0.58, 0.56, 0.46], body: { r: 0.4, m: 0.9 }, struggle: 3, rage: 5.5, grip: [0, 0.6], hurt: 'pinch',
    regions: { left: { at: [-0.34, 0.8, 0.1], r: 0.3, flap: 'L' }, right: { at: [0.34, 0.8, 0.1], r: 0.3, flap: 'R' } } },
  teeth: { wrap: 'wide', fit: [0.37, 0.68, 0.34], body: { r: 0.36, m: 0.7 }, restless: 3 },
  robot: { wrap: 'box', fit: [0.35, 1.05, 0.2], body: { r: 0.32, m: 1.4 }, restless: 1.6 },
  jack: { wrap: 'box', fit: [0.33, 0.66, 0.37], body: { r: 0.34, m: 1.2 }, restless: 4 },
  magnet: { wrap: 'strips', shape: 'arch', fit: [0.47, 1.04, 0.17], body: { r: 0.34, m: 2 }, restless: I },
  fan: { wrap: 'strips', shape: 'disc', fit: [0.41, 1.09, 0.34], body: { r: 0.36, m: 2 }, restless: I },
};
/** Every flap of a profile, in folding order. */
export const flapsOf = (wrap) => PROFILES[wrap].stages.flatMap(([, f]) => (Array.isArray(f) ? f : []));
export const isCard = (id) => id[0] === 'c';
/** Tape: how close to the seam the strip catches and how far a full strip is pulled (pixels on a 720 high screen), and the share that holds. */
export const TAPE = { near: 34, pull: 44, enough: 0.25 };
export const FOLD = { snap: 0.95, enough: 0.85, ribbon: 0.8 };       // how far a drag must go: snaps by itself, counts on release, share of the way round
/** The same for one parcel: loose paper round odd shapes asks for less. */
export const foldOf = (wrap) => PROFILES[wrap]?.fold || FOLD;
