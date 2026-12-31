// Imported models. Drop a GLB with the right name into public/assets/models and refresh: scale, centring and floor contact
// are automatic. Use these numbers only to nudge.   rotation is in degrees about y; a model should end up facing +z.
//   size    longest side in bench units is set per gift (config/gifts.js); `scale` multiplies it
//   attach  where accessories go, in units of the model's own bounding box (x,z: -0.5..0.5, y: 0..1)
export const MODELS = {
  cat: { file: 'cat.glb', scale: 1, rotation: 0, offset: [0, 0, 0], attach: { treat: [0, 0, 0.72] } },
  goose: { file: 'goose.glb', scale: 1, rotation: 0, offset: [0, 0, 0], walk: 'Walking', attach: { treat: [0.62, 0, 0.42], mouth: [0, 0.76, 0.62] } },
  frog: { file: 'frog.glb', scale: 1, rotation: 0, offset: [0, 0, 0] },
  pufferfish: { file: 'pufferfish.glb', scale: 1, rotation: 0, offset: [0, 0, 0] },
  crab: { file: 'crab.glb', scale: 1, rotation: 0, offset: [0, 0, 0], attach: { pads: [[-0.4, 0.8, 0.12], [0.37, 0.76, 0.14]], padSize: 0.3 } },
  hedgehog: { file: 'hedgehog.glb', scale: 1, rotation: 0, offset: [0, 0, 0], attach: { pads: [[0, 0.86, -0.12], [-0.4, 0.62, -0.2], [0.4, 0.62, -0.2], [0, 0.6, -0.48]], padSize: 0.27 } },
  raccoon: { file: 'raccoon.glb', scale: 1, rotation: 0, offset: [0, 0, 0], attach: { treat: [0, 0, 0.75] } },
  teddy: { file: 'teddy.glb', scale: 1, rotation: 0, offset: [0, 0, 0] },
};
// Everyone who works here. Heights are shares of Santa's; the poses live in view/actor.js, the jobs in view/crew.js.
export const PEOPLE = {
  santa: { file: 'santa.glb', height: 1, girth: 0.3 },
  supervisor: { file: 'supervisor.glb', height: 0.7, girth: 0.22 },
  elf: { file: 'elf.glb', height: 0.6, girth: 0.05 },
  elf_female: { file: 'elf_female.glb', height: 0.6, girth: 0.05 },
};
export const SANTA_HEIGHT = 2.9;
// Set dressing, shown in its own colours. `height` is in bench units; `rotation` as above.
export const DECOR = {
  christmas_tree: { height: 3.15 }, gift_sack: { height: 1.5 }, rocking_horse: { height: 1.5 }, nutcracker: { height: 2.2 }, wreath: { height: 0.95 }, toy_train: { height: 0.52 },
};
