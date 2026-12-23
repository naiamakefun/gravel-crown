// Every number the race depends on, in one place: the ring road's control points and widths, the
// kart's physics, the three kart classes, the two pickups and the odds each place draws them at.
// The named ones are STEP (the fixed simulation step), LAPS, SHORTCUT (the cut's corridor, its speed
// and its boost), ITEM_ODDS (a boost chance per place), KART, KARTS, CRATES and COLORS.
// Nothing here is read from the network or the clock, so the same seed always races the same race.

export const WORLD = { width: 1280, height: 720 };
export const LAPS = 3;
export const STEP = 1 / 120; // fixed simulation step, seconds
export const RENDER_SCALE = 1; // the ring road fits the screen whole: no camera scroll

// The ring road, clockwise, as Catmull-Rom control points on the 1280x720 screen.
export const TRACK_POINTS = [
  [232, 548], [612, 574], [980, 548], [1116, 462], [1090, 344],
  [936, 282], [700, 258], [468, 274], [292, 322], [188, 412], [172, 498],
];
// Half width at each control point, so the ring pinches into the quarry and opens on the straights.
export const TRACK_HALF_WIDTH = [46, 50, 46, 38, 36, 38, 40, 38, 36, 40, 44];

// The quarry cut: a gravel corridor that leaves the ring near one point of it and rejoins further
// on, trimming the long right-hand sweep. Loose gravel bogs a kart down to a crawl, but a kart that
// arrives already flying skims over it: entered slow it costs you, entered on a boost it pays.
export const SHORTCUT = {
  from: 0.22, to: 0.55, halfWidth: 27,
  speedFactor: 0.36, grip: 0.32,
  boostFactor: 0.62, boostGrip: 0.5,
};

// Lap validity: a lap counts only when the three gates are passed in order before the line.
export const CHECKPOINTS = [0.19, 0.62, 0.85];
export const FINISH_AT = 0.0;

export const KART = {
  radius: 11,
  mass: 1,
  maxSpeed: 240,
  boostSpeed: 300,
  accel: 205,
  brake: 380,
  coastDrag: 78,
  offTrackSpeed: 0.6,
  turnRate: 3.05,
  turnAtSpeed: 0.42, // steering still bites at top speed, a little less
  gripRoad: 9.5, // lateral velocity damping per second on asphalt
  gripDrift: 2.1,
  driftTurn: 1.38,
  driftThrust: 0.93,
  driftCharge: 1.15, // charge per second of a good drift
  driftThreshold: 0.42,
  boostMin: 0.34,
  boostMax: 1.35,
  spinSeconds: 1.0,
};

// Three classes: how a kart feels is a choice, not a costume.
export const KARTS = [
  { name: 'Rook', color: '#f0574a', dark: '#8d221c', maxSpeed: 262, accel: 214, turn: 3.05, grip: 9.8 },
  { name: 'Bramble', color: '#4fbf6a', dark: '#1d5f31', maxSpeed: 236, accel: 222, turn: 3.3, grip: 10.4 },
  { name: 'Vesper', color: '#5b8ef0', dark: '#1e3c8a', maxSpeed: 258, accel: 190, turn: 2.85, grip: 8.6 },
  { name: 'Moth', color: '#e8c04a', dark: '#7d5f10', maxSpeed: 244, accel: 208, turn: 3.1, grip: 9.8 },
];
export const PLAYER_CLASS = 0;

export const ITEMS = {
  crateRadius: 12,
  crateRespawn: 4.5,
  bolt: { speed: 470, life: 1.5, homingRange: 340, homingCone: 0.9, radius: 10 },
  boost: { seconds: 2.1 },
};

// Comeback odds: the further back you are, the likelier the crates hand you a boost rather than a
// bolt. Index 0 is the leader.
export const ITEM_ODDS = [
  { boost: 0.3, bolt: 0.7 },
  { boost: 0.45, bolt: 0.55 },
  { boost: 0.65, bolt: 0.35 },
  { boost: 0.85, bolt: 0.15 },
];

export const CRATES = [0.07, 0.13, 0.3, 0.36, 0.44, 0.56, 0.62, 0.72, 0.84, 0.9, 0.95];
export const CRATE_OFFSET = [-0.34, 0.34, 0.0];

export const COLORS = {
  dirt: '#6b5a44',
  dirtDark: '#54452f',
  gravel: '#8d7c60',
  asphalt: '#3b3f47',
  asphaltDark: '#33373e',
  line: '#e8e4d8',
  kerb: '#c8463a',
  grass: '#4a6b3d',
  water: '#3a6f86',
  hud: '#f6f1e2',
  hudDim: '#b9b09a',
  accent: '#e8c04a',
};

export const GRID_SLOTS = [
  { offset: 26, back: 52 }, { offset: -26, back: 104 },
  { offset: 26, back: 156 }, { offset: -26, back: 208 },
];
export const COUNTDOWN = 3.0;
export const TITLE = 'GRAVEL CROWN';
