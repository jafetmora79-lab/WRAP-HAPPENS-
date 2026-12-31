// Global art direction. Change these to re-grade everything procedural in one go.
export const PALETTE = {
  wood: '#9a6238', woodDark: '#5d3820', woodLight: '#bf8850', woodMid: '#83502d', bench: '#b07a48',
  red: '#a8322a', redDeep: '#7c211d', green: '#3f6b3f', greenDeep: '#274a33', cream: '#f1e3c6', gold: '#d9a441',
  brass: '#c08a35', iron: '#3c3a40', steel: '#9aa3ab', snow: '#e9f1f6', ice: '#a9dcee',
  black: '#24201f', white: '#f6f1e6', rubber: '#d6703a', leather: '#7d4a28', foam: '#e8c6c9', skin: '#e0ae88', night: '#1c2f4d',
};
export const LIGHT = {
  key: { color: '#ffd9a8', intensity: 2.5 }, sky: { color: '#8fa6cc', ground: '#7a4c2c', intensity: 0.95 },
  lantern: { color: '#ffab55', intensity: 19 }, moon: { color: '#7fa8ff', intensity: 1.0 }, fire: { color: '#ff7a2e', intensity: 26 },
  exposure: 1.12, env: 0.32,
};
// How imported house-kit textures are pulled into this scene's grade (the source games do this in Godot).
export const KIT_GRADE = { tint: '#e6d6c0', roughness: 0.86, saturation: 0.62 };
// `file`: a picture of that name in public/assets/textures/wrapping replaces the drawn pattern
export const PAPERS = [
  { base: '#a62c27', ink: '#f3e4c8', ribbon: '#e9d5a4', motif: 'flake', file: 'north_pole' },
  { base: '#2f5d3c', ink: '#e8d9a8', ribbon: '#b5342c', motif: 'tree', file: 'evergreen' },
  { base: '#2d4f7c', ink: '#f0dfb0', ribbon: '#e6e2d6', motif: 'star', file: 'midnight_delivery' },
  { base: '#efdfc0', ink: '#b1332b', ribbon: '#2f6a43', motif: 'cane', file: 'candy_factory' },
  { base: '#c8923a', ink: '#f6e2b0', ribbon: '#8c2622', motif: 'stripe', file: 'golden_christmas' },
  { base: '#7a2433', ink: '#f0cf86', ribbon: '#e8c979', motif: 'bell', file: 'santas_workshop' },
];
