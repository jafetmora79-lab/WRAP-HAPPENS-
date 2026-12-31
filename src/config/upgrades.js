const pct = (n) => `${Math.round(n)}%`;
// cost(level) = cost * growth^level. `effect(level)` is the text shown in the catalogue.
export const UPGRADES = [
  { id: 'nimble', group: 'Wrapping', name: 'Nimble Fingers', max: 5, cost: 30, growth: 1.55, effect: (l) => (l ? `Folds ${pct(l * 11)} faster, shorter swipes` : 'Regular elf fingers') },
  { id: 'tape', group: 'Wrapping', name: 'Industrial Tape', max: 3, cost: 45, growth: 1.5, effect: (l) => (l ? `Taping ${pct(l * 20)} faster, forgives crooked strips` : 'Office tape') },
  { id: 'paper', group: 'Wrapping', name: 'Reinforced Paper', max: 3, cost: 50, growth: 1.5, effect: (l) => (l ? `Shrugs off ${l} attack${l > 1 ? 's' : ''} per present` : 'Tears on the first attack') },
  { id: 'bow', group: 'Wrapping', name: 'Magnetic Bow', max: 1, cost: 90, growth: 1, effect: (l) => (l ? 'Bows attach themselves' : 'Bows go on by hand') },
  { id: 'measure', group: 'Wrapping', name: 'Measuring Guide', max: 1, cost: 40, growth: 1, effect: (l) => (l ? 'A lit rule shows where to cut' : 'Cut where it feels right') },
  { id: 'double', group: 'Wrapping', name: 'Double Fold', max: 1, cost: 130, growth: 1, effect: (l) => (l ? 'One swipe folds both sides' : 'One swipe, one flap') },
  { id: 'corner', group: 'Wrapping', name: 'Corner Folder', max: 1, cost: 150, growth: 1, night: 2, effect: (l) => (l ? 'Brass paddles fold the ends' : 'You fold the corners') },
  { id: 'ribbon', group: 'Wrapping', name: 'Ribbon Machine', max: 1, cost: 110, growth: 1, night: 2, effect: (l) => (l ? 'Ribbons wind themselves on' : 'Ribbon goes round by hand') },
  { id: 'cutter', group: 'Wrapping', name: 'Automatic Cutter', max: 1, cost: 160, growth: 1, night: 2, effect: (l) => (l ? 'Measures and cuts every sheet' : 'You pull and cut the paper') },
  { id: 'taper', group: 'Wrapping', name: 'Automatic Taper', max: 1, cost: 180, growth: 1, night: 2, effect: (l) => (l ? 'A mechanical arm does the taping' : 'You do the taping') },
  { id: 'wrapper', group: 'Wrapping', name: 'Automatic Wrapper', max: 1, cost: 350, growth: 1, night: 3, effect: (l) => (l ? 'The first station wraps by itself' : 'Paper folds only when bullied') },
  { id: 'rail', group: 'Workstation', name: 'Protective Rail', max: 1, cost: 70, growth: 1, effect: (l) => (l ? 'Nothing gets off the desk' : 'Loose presents can leave the desk') },
  { id: 'brake', group: 'Workstation', name: 'Conveyor Brake', max: 3, cost: 60, growth: 1.5, night: 2, effect: (l) => (l ? `Freezes belt and presents for ${[0, 6, 8, 10][l]}s, every ${[0, 38, 32, 26][l]}s` : 'The belt answers to no one') },
  { id: 'holding', group: 'Workstation', name: 'Additional Holding Space', max: 2, cost: 100, growth: 1.6, night: 2, effect: (l) => (l ? `Room for ${l} more present${l > 1 ? 's' : ''}` : 'A standard elf desk') },
  { id: 'restraints', group: 'Workstation', name: 'Improved Restraints', max: 3, cost: 55, growth: 1.5, effect: (l) => (l ? `Strapping and calming ${pct(l * 25)} faster` : 'One buckle, slightly bent') },
  { id: 'snacks', group: 'Workstation', name: 'Automatic Snack Dispenser', max: 3, cost: 160, growth: 1.5, night: 2, effect: (l) => (l ? `Feeds a creature every ${[0, 13, 9, 6][l]}s` : 'Creatures are fed by hand') },
  { id: 'station', group: 'Workstation', name: 'Second Wrapping Station', max: 1, cost: 450, growth: 1, night: 2, effect: (l) => (l ? 'Wrap two presents at once' : 'One present at a time') },
  { id: 'elf', group: 'Workstation', name: 'Elf Assistant', max: 3, cost: 140, growth: 1.75, night: 2, effect: (l) => ['Nobody to blame but yourself', 'A junior elf ships finished presents', 'It also wraps simple, settled presents', 'A senior elf: quicker, and no job too odd'][l] },
  { id: 'bonus', group: 'Economy', name: 'Christmas Bonus', max: 5, cost: 40, growth: 1.65, effect: (l) => `Presents pay +${l * 10}%` },
  { id: 'quality', group: 'Economy', name: 'Quality Control', max: 3, cost: 60, growth: 1.7, effect: (l) => `Perfect wraps pay +${50 + l * 15}%` },
  { id: 'insurance', group: 'Economy', name: 'Combo Insurance', max: 3, cost: 75, growth: 1.7, effect: (l) => (l ? `Forgives ${l} mistake${l > 1 ? 's' : ''} per shift` : 'One slip ends the combo') },
  { id: 'overtime', group: 'Economy', name: 'Overtime', max: 3, cost: 90, growth: 1.7, effect: (l) => (l ? `Shifts last ${l * 15}s longer` : 'You leave when the bell rings') },
  { id: 'golden', group: 'Economy', name: 'Golden Orders', max: 3, cost: 100, growth: 1.7, night: 2, effect: (l) => (l ? `Golden presents ${l + 1}x as often` : 'Golden presents are rare') },
];
export const UPGRADE = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const upgradeCost = (id, level) => Math.round((UPGRADE[id].cost * UPGRADE[id].growth ** level) / 5) * 5;
