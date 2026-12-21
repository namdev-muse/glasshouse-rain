// The Glasshouse Rain v1.0.0 — pure deterministic simulation.
// No DOM, no canvas, no Math.random: gutter rotation rules, named
// denials, the rain flow, the exact BFS solver, and the three depth
// systems (cracked gutters, delicate pots, the storm gust) bound
// live in the storm-dusk houses at M4: the cracked merge (10), the
// delicate pot (11), and the gust on the loose elbow (12).
//
// One readable verb: TURN THE GUTTER. Clicking a gutter tile rotates
// it 90 degrees clockwise and spends one of a limited "hands" budget.
// Pressing RAIN releases water from the cistern; it flows tile to
// tile through connected gutter openings. Every thirsty pot must
// receive water in that one rain, and the rain must be CLEAN: not
// a drop lost to the floor or the iron drain (M2 — this is what
// makes cross gutters, cap spouts and drain decoys decisions).
// There is no oracle: openings are
// drawn truthfully, but the flow path is never shown before the rain.

export const VERSION = '1.0.0';

// Directions: 0 north, 1 east, 2 south, 3 west.
export const DIRS = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];
export const opposite = (d) => (d + 2) % 4;

// Base openings at rotation 0; rotation turns them clockwise.
export const TILE_SHAPES = {
  straight: [3, 1], // west + east
  elbow: [0, 1], // north + east
  tee: [3, 1, 2], // west + east + south (missing north)
  cross: [0, 1, 2, 3],
  cap: [1], // east only: a dead-end spout
};
export const TILE_PERIOD = { straight: 2, elbow: 4, tee: 4, cross: 1, cap: 4 };

export function openingsFor(type, rot) {
  return TILE_SHAPES[type].map((d) => (d + rot) % 4).sort((a, b) => a - b);
}

// Depth-system constants (bound live in houses 10-12 at M4).
export const CRACK_COST = 6; // pressure lost entering a cracked gutter
export const FEED_BOOST = 6; // pressure gained where two feeds meet
export const DEFAULT_PRESSURE = 40;

// A level: grid w x h; source = cistern cell + spout direction;
// tiles = gutters {x,y,type,rot,fixed?,cracked?,loose?,name?};
// pots = {x,y,name,plant,delicate?} — a pot is an open rim: any
// adjacent wet gutter whose opening points at it feeds it. A
// delicate pot drowns on two feeds. drains = iron grates that
// swallow water. storm = {x,y,name} a loose tile the gust turns
// one quarter clockwise as the rain falls.
export const LEVELS = [
  {
    name: 'First Rain', house: 'The Fern House', light: 'dawn', w: 8, h: 5,
    par: 5, budget: 8, pressure: DEFAULT_PRESSURE,
    hint: 'Turn each gutter so its channel runs from the cistern to the fern, then let it rain.',
    source: { x: 0, y: 2, dir: 1 },
    tiles: [
      { x: 1, y: 2, type: 'straight', rot: 1 },
      { x: 2, y: 2, type: 'straight', rot: 1 },
      { x: 3, y: 2, type: 'straight', rot: 1 },
      { x: 4, y: 2, type: 'straight', rot: 1 },
      { x: 5, y: 2, type: 'straight', rot: 1 },
      { x: 2, y: 0, type: 'elbow', rot: 0 },
      { x: 5, y: 4, type: 'elbow', rot: 2 },
      { x: 3, y: 4, type: 'straight', rot: 0 },
      { x: 1, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [{ x: 6, y: 2, name: 'Maidenhair Fern', plant: 'fern' }],
    drains: [{ x: 7, y: 4 }],
  },
  {
    name: 'The Elbow Bend', house: 'The Orchid House', light: 'dawn', w: 8, h: 6,
    par: 6, budget: 9, pressure: DEFAULT_PRESSURE,
    hint: 'Gutters only turn clockwise — count the turns before you spend your hands.',
    source: { x: 0, y: 1, dir: 1 },
    tiles: [
      { x: 1, y: 1, type: 'straight', rot: 1 },
      { x: 2, y: 1, type: 'elbow', rot: 0 },
      { x: 2, y: 2, type: 'straight', rot: 0 },
      { x: 2, y: 3, type: 'straight', rot: 1 },
      { x: 2, y: 4, type: 'elbow', rot: 3 },
      { x: 3, y: 4, type: 'straight', rot: 1 },
      { x: 4, y: 4, type: 'straight', rot: 0 },
      { x: 5, y: 1, type: 'elbow', rot: 1 },
      { x: 6, y: 3, type: 'tee', rot: 0 },
      { x: 6, y: 1, type: 'elbow', rot: 2, fixed: true, name: 'the fixed iron elbow' },
    ],
    pots: [{ x: 5, y: 4, name: 'Moth Orchid', plant: 'orchid' }],
    drains: [{ x: 7, y: 5 }],
  },
  {
    name: 'Two Thirsts', house: 'The Azalea House', light: 'dawn', w: 9, h: 7,
    par: 8, budget: 11, pressure: DEFAULT_PRESSURE,
    hint: 'A tee gutter can share one rain between two pots — turn it to split north and south.',
    source: { x: 0, y: 3, dir: 1 },
    tiles: [
      { x: 1, y: 3, type: 'straight', rot: 1 },
      { x: 2, y: 3, type: 'straight', rot: 0 },
      { x: 3, y: 3, type: 'tee', rot: 3 },
      { x: 3, y: 2, type: 'straight', rot: 0 },
      { x: 3, y: 1, type: 'elbow', rot: 0 },
      { x: 4, y: 1, type: 'straight', rot: 1 },
      { x: 3, y: 4, type: 'straight', rot: 1 },
      { x: 3, y: 5, type: 'elbow', rot: 2 },
      { x: 4, y: 5, type: 'straight', rot: 0 },
      { x: 6, y: 3, type: 'elbow', rot: 1 },
      { x: 7, y: 1, type: 'tee', rot: 2 },
      { x: 7, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 5, y: 1, name: 'Cyclamen', plant: 'cyclamen' },
      { x: 5, y: 5, name: 'Azalea', plant: 'azalea' },
    ],
    drains: [{ x: 8, y: 6 }],
  },
  {
    name: 'The Crossways', house: 'The Palm House', light: 'morning', w: 9, h: 7,
    par: 10, budget: 13, pressure: DEFAULT_PRESSURE,
    hint: 'A cross gutter pours every way at once — plug the spare branch with a cap spout, and lose not a drop.',
    source: { x: 0, y: 3, dir: 1 },
    tiles: [
      { x: 1, y: 3, type: 'straight', rot: 1 },
      { x: 2, y: 3, type: 'straight', rot: 1 },
      { x: 3, y: 3, type: 'cross', rot: 0 },
      { x: 3, y: 2, type: 'straight', rot: 0 },
      { x: 3, y: 1, type: 'elbow', rot: 0 },
      { x: 4, y: 1, type: 'straight', rot: 1 },
      { x: 3, y: 4, type: 'straight', rot: 1 },
      { x: 3, y: 5, type: 'elbow', rot: 2 },
      { x: 4, y: 5, type: 'straight', rot: 1 },
      { x: 4, y: 3, type: 'cap', rot: 0 },
      { x: 6, y: 3, type: 'elbow', rot: 0 },
      { x: 7, y: 5, type: 'tee', rot: 1 },
      { x: 6, y: 1, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 7, y: 2, type: 'elbow', rot: 2 },
      { x: 6, y: 5, type: 'straight', rot: 1 },
    ],
    pots: [
      { x: 5, y: 1, name: 'Kentia Palm', plant: 'palm' },
      { x: 5, y: 5, name: 'Parlour Palm', plant: 'palm' },
    ],
    drains: [{ x: 8, y: 6 }],
  },
  {
    name: 'The Drain Decoy', house: 'The Citrus House', light: 'morning', w: 10, h: 7,
    par: 12, budget: 15, pressure: DEFAULT_PRESSURE,
    hint: 'One branch of the first tee runs straight to the iron drain — turn the tee and cap that branch instead.',
    source: { x: 0, y: 3, dir: 1 },
    tiles: [
      { x: 1, y: 3, type: 'straight', rot: 1 },
      { x: 2, y: 3, type: 'tee', rot: 0 },
      { x: 2, y: 2, type: 'cap', rot: 0 },
      { x: 2, y: 4, type: 'straight', rot: 1 },
      { x: 3, y: 3, type: 'straight', rot: 1 },
      { x: 4, y: 3, type: 'elbow', rot: 2 },
      { x: 4, y: 2, type: 'straight', rot: 0 },
      { x: 4, y: 1, type: 'elbow', rot: 0 },
      { x: 5, y: 1, type: 'straight', rot: 0 },
      { x: 6, y: 1, type: 'tee', rot: 3 },
      { x: 6, y: 2, type: 'straight', rot: 0 },
      { x: 6, y: 3, type: 'elbow', rot: 3 },
      { x: 7, y: 3, type: 'straight', rot: 1 },
      { x: 8, y: 5, type: 'elbow', rot: 1 },
      { x: 5, y: 5, type: 'straight', rot: 1 },
      { x: 7, y: 5, type: 'elbow', rot: 2 },
      { x: 8, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 9, y: 1, type: 'tee', rot: 2 },
    ],
    pots: [
      { x: 7, y: 1, name: 'Meyer Lemon', plant: 'citrus' },
      { x: 8, y: 3, name: 'Kumquat', plant: 'citrus' },
    ],
    drains: [{ x: 2, y: 5 }, { x: 9, y: 6 }],
  },
  {
    name: 'The Morning Round', house: 'The Rose House', light: 'morning', w: 10, h: 8,
    par: 12, budget: 15, pressure: DEFAULT_PRESSURE,
    hint: 'Three roses, one rain: cross and tee together — every spare branch capped, none to the drain.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 1 },
      { x: 2, y: 4, type: 'straight', rot: 0 },
      { x: 3, y: 4, type: 'cross', rot: 0 },
      { x: 3, y: 3, type: 'straight', rot: 0 },
      { x: 3, y: 2, type: 'elbow', rot: 0 },
      { x: 4, y: 2, type: 'straight', rot: 1 },
      { x: 3, y: 5, type: 'straight', rot: 1 },
      { x: 3, y: 6, type: 'elbow', rot: 3 },
      { x: 4, y: 6, type: 'straight', rot: 1 },
      { x: 4, y: 4, type: 'tee', rot: 0 },
      { x: 4, y: 3, type: 'cap', rot: 0 },
      { x: 5, y: 4, type: 'straight', rot: 1 },
      { x: 6, y: 4, type: 'elbow', rot: 1 },
      { x: 6, y: 5, type: 'straight', rot: 1 },
      { x: 6, y: 6, type: 'elbow', rot: 3 },
      { x: 7, y: 6, type: 'straight', rot: 0 },
      { x: 7, y: 2, type: 'tee', rot: 1 },
      { x: 8, y: 4, type: 'elbow', rot: 2 },
      { x: 8, y: 7, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 1, y: 1, type: 'elbow', rot: 1 },
      { x: 8, y: 1, type: 'straight', rot: 1 },
    ],
    pots: [
      { x: 5, y: 2, name: 'Damask Rose', plant: 'rose' },
      { x: 5, y: 6, name: 'Musk Rose', plant: 'rose' },
      { x: 8, y: 6, name: 'Bourbon Rose', plant: 'rose' },
    ],
    drains: [{ x: 4, y: 5 }, { x: 9, y: 7 }],
  },
  {
    name: 'The Iron Maze', house: 'The Camellia House', light: 'morning', w: 10, h: 8,
    par: 14, budget: 17, pressure: DEFAULT_PRESSURE,
    hint: 'Fixed iron gutters will not turn — read the maze they make, and turn only the brass.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 1 }, { x: 2, y: 4, type: 'tee', rot: 0 }, { x: 2, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' }, { x: 3, y: 2, type: 'straight', rot: 1 }, { x: 3, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 4, type: 'elbow', rot: 0 }, { x: 4, y: 5, type: 'straight', rot: 0 }, { x: 4, y: 6, type: 'tee', rot: 0 },
      { x: 3, y: 6, type: 'cap', rot: 2 }, { x: 5, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 6, y: 6, type: 'elbow', rot: 3, fixed: true, name: 'the fixed iron elbow' },
      { x: 6, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 6, y: 4, type: 'tee', rot: 1 }, { x: 6, y: 3, type: 'straight', rot: 0 },
      { x: 6, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' }, { x: 7, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 8, y: 4, type: 'elbow', rot: 2, fixed: true, name: 'the fixed iron elbow' }, { x: 8, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 9, y: 1, type: 'tee', rot: 0 },
      { x: 1, y: 1, type: 'elbow', rot: 1 }, { x: 9, y: 6, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 4, y: 2, name: 'Winter Camellia', plant: 'camellia' },
      { x: 8, y: 2, name: 'Alba Camellia', plant: 'camellia' },
      { x: 8, y: 6, name: 'Rose Camellia', plant: 'camellia' },
    ],
    drains: [{ x: 9, y: 7 }, { x: 0, y: 7 }],
  },
  {
    name: 'Counted Turns', house: 'The Fig House', light: 'morning', w: 10, h: 7,
    par: 15, budget: 18, pressure: DEFAULT_PRESSURE,
    hint: 'Some elbows want three clockwise turns. Count the whole journey before you spend a hand.',
    source: { x: 0, y: 1, dir: 1 },
    tiles: [
      { x: 1, y: 1, type: 'straight', rot: 1 }, { x: 2, y: 1, type: 'elbow', rot: 3 }, { x: 2, y: 2, type: 'straight', rot: 0 },
      { x: 2, y: 3, type: 'tee', rot: 2 }, { x: 3, y: 3, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 4, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 5, type: 'elbow', rot: 0, fixed: true, name: 'the fixed iron elbow' }, { x: 3, y: 5, type: 'straight', rot: 1 }, { x: 4, y: 5, type: 'tee', rot: 0 },
      { x: 4, y: 4, type: 'cap', rot: 0 }, { x: 5, y: 5, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 6, y: 5, type: 'elbow', rot: 0 },
      { x: 6, y: 4, type: 'straight', rot: 0 }, { x: 6, y: 3, type: 'tee', rot: 2 }, { x: 6, y: 2, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 7, y: 3, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 9, y: 1, type: 'elbow', rot: 2 }, { x: 1, y: 5, type: 'tee', rot: 0 },
      { x: 9, y: 5, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 4, y: 3, name: 'Brown Turkey Fig', plant: 'fig' },
      { x: 6, y: 1, name: 'Fiddle Fig', plant: 'fig' },
      { x: 8, y: 3, name: 'Weeping Fig', plant: 'fig' },
    ],
    drains: [{ x: 9, y: 6 }, { x: 0, y: 6 }],
  },
  {
    name: 'The Cap Garden', house: 'The Vine House', light: 'morning', w: 10, h: 8,
    par: 16, budget: 19, pressure: DEFAULT_PRESSURE,
    hint: 'Two crosses pour every way at once — every spare branch wants a cap, and every cap its count.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 1 }, { x: 2, y: 4, type: 'cross', rot: 0 }, { x: 2, y: 3, type: 'straight', rot: 0 },
      { x: 2, y: 2, type: 'elbow', rot: 3 }, { x: 3, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 6, type: 'elbow', rot: 2 }, { x: 3, y: 6, type: 'straight', rot: 1 }, { x: 3, y: 4, type: 'tee', rot: 0 },
      { x: 3, y: 3, type: 'cap', rot: 2 }, { x: 4, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 5, y: 4, type: 'cross', rot: 0 },
      { x: 5, y: 3, type: 'straight', rot: 0 }, { x: 5, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' }, { x: 6, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 5, y: 5, type: 'cap', rot: 0 }, { x: 6, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 4, type: 'elbow', rot: 2, fixed: true, name: 'the fixed iron elbow' },
      { x: 7, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 9, y: 1, type: 'tee', rot: 0 }, { x: 1, y: 1, type: 'elbow', rot: 1 },
      { x: 9, y: 7, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 4, y: 2, name: 'Muscat Vine', plant: 'vine' },
      { x: 4, y: 6, name: 'Chasselas Vine', plant: 'vine' },
      { x: 7, y: 2, name: 'Black Hamburg Vine', plant: 'vine' },
      { x: 7, y: 6, name: 'Madeleine Vine', plant: 'vine' },
    ],
    drains: [{ x: 9, y: 0 }, { x: 0, y: 7 }],
  },
  {
    name: 'The Cracked Merge', house: 'The Heather House', light: 'dusk', w: 10, h: 8,
    par: 17, budget: 20, pressure: 18, systems: ['cracked'],
    hint: 'The merge gutter is cracked and leaks pressure — one feed will starve the heather. Keep both branches open so the streams join and restore it.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 4, type: 'tee', rot: 3 }, { x: 3, y: 4, type: 'cap', rot: 2, fixed: true, name: 'the fixed iron cap' },
      { x: 2, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 2, type: 'elbow', rot: 3 }, { x: 3, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 5, y: 2, type: 'elbow', rot: 0 }, { x: 5, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 6, type: 'elbow', rot: 2 }, { x: 3, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 5, y: 6, type: 'elbow', rot: 2 }, { x: 5, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 5, y: 4, type: 'tee', rot: 0, cracked: true, name: 'the cracked merge gutter' }, { x: 6, y: 4, type: 'tee', rot: 0 }, { x: 6, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 7, y: 4, type: 'tee', rot: 3 }, { x: 7, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' },
      { x: 8, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 6, type: 'elbow', rot: 3 },
      { x: 8, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 6, y: 2, name: 'Winter Heather', plant: 'heather' },
      { x: 9, y: 2, name: 'Bell Heather', plant: 'heather' },
      { x: 9, y: 6, name: 'Cornish Heather', plant: 'heather' },
    ],
    drains: [{ x: 9, y: 0 }, { x: 0, y: 7 }],
  },
  {
    name: 'One Feed Only', house: 'The Myrtle House', light: 'dusk', w: 11, h: 9,
    par: 18, budget: 20, pressure: 18, systems: ['cracked', 'delicate'],
    hint: 'The Variegated Myrtle is delicate — exactly one feed, or she drowns. The cracked merge still wants both branches: join early, then feed her once.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 4, type: 'tee', rot: 2 }, { x: 3, y: 4, type: 'cap', rot: 2, fixed: true, name: 'the fixed iron cap' },
      { x: 2, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 2, type: 'elbow', rot: 2 }, { x: 3, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 2, type: 'tee', rot: 1 }, { x: 5, y: 2, type: 'elbow', rot: 0 }, { x: 5, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 6, type: 'elbow', rot: 1 }, { x: 3, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 6, type: 'tee', rot: 0, fixed: true, name: 'the fixed iron tee' }, { x: 5, y: 6, type: 'elbow', rot: 1 }, { x: 5, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 5, y: 4, type: 'tee', rot: 0, cracked: true, name: 'the cracked merge gutter' }, { x: 6, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 4, type: 'tee', rot: 1 },
      { x: 8, y: 4, type: 'cap', rot: 2, fixed: true, name: 'the fixed iron cap' }, { x: 7, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' },
      { x: 8, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 9, y: 2, type: 'elbow', rot: 2, fixed: true, name: 'the fixed iron elbow' }, { x: 9, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 7, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 6, type: 'elbow', rot: 0, fixed: true, name: 'the fixed iron elbow' }, { x: 8, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 9, y: 6, type: 'elbow', rot: 3, fixed: true, name: 'the fixed iron elbow' }, { x: 9, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 4, y: 1, name: 'Common Myrtle', plant: 'myrtle' },
      { x: 4, y: 7, name: 'Tarentina Myrtle', plant: 'myrtle' },
      { x: 9, y: 4, name: 'Variegated Myrtle', plant: 'myrtle', delicate: true },
    ],
    drains: [{ x: 10, y: 0 }, { x: 0, y: 8 }],
  },
  {
    name: 'The Storm Glasshouse', house: 'The Jasmine House', light: 'dusk', w: 12, h: 9,
    par: 19, budget: 21, pressure: 19, systems: ['cracked', 'delicate', 'storm'],
    hint: 'Storm dusk: the gust will turn the loose elbow by the jasmine one quarter clockwise as the rain falls — leave it one turn shy of true. The cracked merge wants both branches; the Star Jasmine wants one feed only.',
    source: { x: 0, y: 4, dir: 1 },
    tiles: [
      { x: 1, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 4, type: 'tee', rot: 3 }, { x: 3, y: 4, type: 'cap', rot: 2, fixed: true, name: 'the fixed iron cap' },
      { x: 2, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 6, type: 'elbow', rot: 2 }, { x: 3, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 6, type: 'tee', rot: 1 }, { x: 5, y: 6, type: 'elbow', rot: 0, loose: true, name: 'the loose elbow by the jasmine' }, { x: 5, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 2, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 2, y: 2, type: 'elbow', rot: 3 }, { x: 3, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 4, y: 2, type: 'tee', rot: 2, fixed: true, name: 'the fixed iron tee' }, { x: 5, y: 2, type: 'elbow', rot: 0 }, { x: 5, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' },
      { x: 5, y: 4, type: 'tee', rot: 1, cracked: true, name: 'the cracked merge gutter' }, { x: 6, y: 4, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 4, type: 'tee', rot: 1 },
      { x: 8, y: 4, type: 'cap', rot: 2, fixed: true, name: 'the fixed iron cap' }, { x: 7, y: 5, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 6, type: 'tee', rot: 2 },
      { x: 8, y: 6, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' }, { x: 9, y: 6, type: 'elbow', rot: 3, fixed: true, name: 'the fixed iron elbow' }, { x: 9, y: 5, type: 'tee', rot: 3, fixed: true, name: 'the fixed iron tee' },
      { x: 7, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 7, y: 2, type: 'elbow', rot: 1, fixed: true, name: 'the fixed iron elbow' }, { x: 8, y: 2, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
      { x: 9, y: 2, type: 'elbow', rot: 2, fixed: true, name: 'the fixed iron elbow' }, { x: 9, y: 3, type: 'straight', rot: 1, fixed: true, name: 'the fixed iron gutter' }, { x: 10, y: 5, type: 'straight', rot: 0, fixed: true, name: 'the fixed iron gutter' },
    ],
    pots: [
      { x: 4, y: 7, name: 'Night Jasmine', plant: 'jasmine' },
      { x: 4, y: 1, name: 'Common Jasmine', plant: 'jasmine' },
      { x: 7, y: 7, name: 'Winter Jasmine', plant: 'jasmine' },
      { x: 11, y: 5, name: 'Arabian Jasmine', plant: 'jasmine' },
      { x: 9, y: 4, name: 'Star Jasmine', plant: 'jasmine', delicate: true },
    ],
    drains: [{ x: 11, y: 0 }, { x: 0, y: 8 }],
    storm: { x: 5, y: 6, name: 'the loose elbow by the jasmine' },
  },
];

export const SYSTEMS = [
  { id: 'cracked', name: 'Cracked gutters', sealed: false, house: 10,
    blurb: 'A cracked gutter leaks pressure — feed it twice so the streams join and restore it.' },
  { id: 'delicate', name: 'Delicate pots', sealed: false, house: 11,
    blurb: 'Some pots want exactly one feed. Two will drown them.' },
  { id: 'storm', name: 'The storm gust', sealed: false, house: 12,
    blurb: 'Mid-rain, a gust turns the loose gutter one quarter clockwise. Leave it one turn shy of true.' },
];

const key = (x, y) => x + ',' + y;

export function initialRotations(level) {
  return level.tiles.map((t) => t.rot % 4);
}

// Simulate one rain. rotations aligns with level.tiles. Pure:
// returns the full outcome; the browser only animates it.
export function simulate(level, rotations) {
  const rots = rotations.slice();
  let stormApplied = null;
  if (level.storm) {
    const i = level.tiles.findIndex((t) => t.x === level.storm.x && t.y === level.storm.y);
    if (i >= 0) {
      rots[i] = (rots[i] + 1) % 4;
      stormApplied = { index: i, name: level.storm.name || 'the loose gutter' };
    }
  }
  const tileAt = new Map(level.tiles.map((t, i) => [key(t.x, t.y), i]));
  const potAt = new Map(level.pots.map((p, i) => [key(p.x, p.y), i]));
  const drainAt = new Set((level.drains || []).map((d) => key(d.x, d.y)));
  const pressure0 = level.pressure ?? DEFAULT_PRESSURE;

  // wet: cellKey -> {pressure, steps, incoming:Set<cellKey>, boosted}
  const wet = new Map();
  const srcKey = key(level.source.x, level.source.y);
  wet.set(srcKey, { pressure: pressure0, steps: 0, incoming: new Set(), boosted: false });

  const openingsOfCell = (k) => {
    if (k === srcKey) return [level.source.dir];
    const i = tileAt.get(k);
    if (i === undefined) return [];
    return openingsFor(level.tiles[i].type, rots[i]);
  };
  const parse = (k) => k.split(',').map(Number);

  // A feed only counts from upstream: a wet neighbour one step
  // closer to the cistern whose opening points here. Downstream
  // backflow (water that arrived through this very gutter) is
  // never a second feed and never boosts pressure.
  const upstreamFeeds = (k) => {
    const cell = wet.get(k);
    if (!cell) return [];
    const [x, y] = parse(k);
    const feeds = [];
    for (let d = 0; d < 4; d++) {
      const nk = key(x + DIRS[d].dx, y + DIRS[d].dy);
      const n = wet.get(nk);
      if (!n || n.steps !== cell.steps - 1) continue;
      if (!openingsOfCell(nk).includes(opposite(d))) continue;
      const ti = tileAt.get(k);
      const cracked = ti !== undefined && level.tiles[ti].cracked;
      if (n.pressure - 1 - (cracked ? CRACK_COST : 0) > 0) feeds.push(nk);
    }
    return feeds;
  };

  // Max-pressure propagation; where two feeds meet in one gutter the
  // joined stream gains FEED_BOOST pressure, once per gutter.
  for (let round = 0; round < 64; round++) {
    let changed = false;
    for (const [k, cell] of [...wet.entries()]) {
      const [x, y] = parse(k);
      for (const d of openingsOfCell(k)) {
        const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
        const nk = key(nx, ny);
        const ti = tileAt.get(nk);
        const isPot = potAt.has(nk);
        if (ti === undefined && !isPot) continue; // spill / drain, judged below
        if (ti !== undefined &&
            !openingsFor(level.tiles[ti].type, rots[ti]).includes(opposite(d))) continue;
        const cracked = ti !== undefined && level.tiles[ti].cracked;
        const delivered = cell.pressure - 1 - (cracked ? CRACK_COST : 0);
        if (delivered <= 0) continue;
        let target = wet.get(nk);
        if (!target) {
          target = { pressure: delivered, steps: cell.steps + 1, incoming: new Set(), boosted: false };
          wet.set(nk, target);
          changed = true;
        }
        if (delivered > target.pressure) { target.pressure = delivered; changed = true; }
        if (cell.steps + 1 < target.steps) { target.steps = cell.steps + 1; changed = true; }
      }
    }
    // second-feed boost
    for (const [k, cell] of wet.entries()) {
      if (k !== srcKey && !potAt.has(k) && !cell.boosted && upstreamFeeds(k).length >= 2) {
        cell.pressure += FEED_BOOST;
        cell.boosted = true;
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Judge spills and pressure losses from every wet gutter.
  const spills = [];
  for (const [k, cell] of wet.entries()) {
    if (potAt.has(k)) continue;
    const [x, y] = parse(k);
    for (const d of openingsOfCell(k)) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      const nk = key(nx, ny);
      if (nk === srcKey) continue;
      const ti = tileAt.get(nk);
      if (drainAt.has(nk)) { spills.push({ x, y, dir: d, kind: 'drain' }); continue; }
      if (potAt.has(nk)) {
        if (cell.pressure - 1 <= 0) spills.push({ x, y, dir: d, kind: 'pressure' });
        continue;
      }
      if (ti === undefined) { spills.push({ x, y, dir: d, kind: 'floor' }); continue; }
      if (!openingsFor(level.tiles[ti].type, rots[ti]).includes(opposite(d))) {
        spills.push({ x, y, dir: d, kind: 'blocked' });
        continue;
      }
      if (wet.has(nk)) continue; // already wet: the inlet, not a loss
      const cracked = level.tiles[ti].cracked;
      if (cell.pressure - 1 - (cracked ? CRACK_COST : 0) <= 0) {
        spills.push({ x, y, dir: d, kind: cracked ? 'cracked' : 'pressure',
          tileName: level.tiles[ti].name || 'the cracked gutter' });
      }
    }
  }
  spills.sort((a, b) => a.y - b.y || a.x - b.x || a.dir - b.dir);

  const pots = level.pots.map((p, i) => {
    const cell = wet.get(key(p.x, p.y));
    const feeds = cell ? upstreamFeeds(key(p.x, p.y)).length : 0;
    return {
      index: i, name: p.name, feeds,
      wet: feeds >= 1,
      drowned: !!p.delicate && feeds >= 2,
      steps: cell ? cell.steps : null,
    };
  });
  const dryPots = pots.filter((p) => !p.wet).map((p) => p.name);
  const drownedPots = pots.filter((p) => p.drowned).map((p) => p.name);
  const wetTiles = [...wet.entries()]
    .filter(([k]) => tileAt.has(k))
    .map(([k, cell]) => ({
      index: tileAt.get(k), steps: cell.steps, pressure: cell.pressure,
      boosted: cell.boosted,
    }))
    .sort((a, b) => a.steps - b.steps || a.index - b.index);

  return {
    // Clean rain (M2): every pot drinks AND not a drop is lost.
    clear: dryPots.length === 0 && drownedPots.length === 0 && spills.length === 0,
    clean: spills.length === 0,
    pots, dryPots, drownedPots, wetTiles, spills, stormApplied,
    crackedWet: wetTiles.filter((w) => level.tiles[w.index].cracked)
      .map((w) => level.tiles[w.index].name || 'the cracked gutter'),
    rotationsAfterStorm: rots,
  };
}

export function rankFor(level, handsUsed) {
  if (handsUsed <= level.par) return 'S';
  // Late houses carry only two spare hands, so the A band narrows
  // with the budget: B is always reachable, never free.
  const aSlack = Math.min(2, Math.max(1, level.budget - level.par - 1));
  if (handsUsed <= level.par + aSlack) return 'A';
  return 'B';
}

// One attempt at a glasshouse. Denials are named and cost nothing.
export function createRun(level) {
  return {
    level,
    rotations: initialRotations(level),
    handsUsed: 0,
    rained: false,
    result: null,
  };
}

export function rotate(run, index) {
  const tile = run.level.tiles[index];
  if (!tile) return { ok: false, denied: 'There is no gutter there to turn.' };
  if (run.rained) {
    return { ok: false, denied: 'The rain has already fallen — press R to try the glasshouse again.' };
  }
  if (tile.fixed) {
    return { ok: false, denied: `That is ${tile.name || 'a fixed iron gutter'} — it will not turn.` };
  }
  if (tile.type === 'cross') {
    return { ok: false, denied: 'A cross gutter is open every way — turning it changes nothing.' };
  }
  if (run.handsUsed >= run.level.budget) {
    return { ok: false, denied: 'Your hands are spent — let it rain, or press R to begin again.' };
  }
  run.rotations[index] = (run.rotations[index] + 1) % 4;
  run.handsUsed += 1;
  return { ok: true, handsUsed: run.handsUsed };
}

// Rain is always allowed, even with hands to spare: judging when
// the channels are ready is the player's call.
export function rain(run) {
  if (run.rained) {
    return { ok: false, denied: 'The rain has already fallen — press R to try the glasshouse again.' };
  }
  run.rained = true;
  run.result = simulate(run.level, run.rotations);
  run.result.rank = run.result.clear ? rankFor(run.level, run.handsUsed) : null;
  run.result.handsUsed = run.handsUsed;
  return { ok: true, result: run.result };
}

export function failReasons(result) {
  const reasons = [];
  if (result.stormApplied) {
    reasons.push(`The gust turned ${result.stormApplied.name} as the rain fell.`);
  }
  for (const name of result.dryPots) reasons.push(`The ${name} stayed dry.`);
  for (const name of result.drownedPots) reasons.push(`The ${name} drowned — it wanted exactly one feed.`);
  const kinds = new Set(result.spills.map((s) => s.kind));
  if (kinds.has('cracked')) {
    const s = result.spills.find((sp) => sp.kind === 'cracked');
    reasons.push(`Water lost its pressure in ${s.tileName}.`);
  } else if (kinds.has('pressure') && result.crackedWet && result.crackedWet.length) {
    // The stream died downstream, but the pressure was lost in the crack.
    reasons.push(`Water lost its pressure in ${result.crackedWet[0]}.`);
  } else if (kinds.has('pressure')) {
    reasons.push('The water ran out of pressure before it arrived.');
  }
  if (kinds.has('drain')) reasons.push('Water was lost to the iron drain.');
  else if (kinds.has('floor') || kinds.has('blocked')) {
    reasons.push('Water spilled onto the glasshouse floor.');
  }
  return reasons;
}

// Fast exact clear-checker: the same semantics as simulate()
// (pressure, second-feed boost, cracked/delicate/storm, clean
// rain) over precomputed arrays, so the solver can test hundreds
// of thousands of rotation states. Equivalence with simulate() is
// asserted in tests/smoke.js over seeded random rotations.
function makeClearChecker(level) {
  const nT = level.tiles.length, nP = level.pots.length;
  const SRC = nT + nP, nC = SRC + 1;
  const tileAt = new Map(level.tiles.map((t, i) => [key(t.x, t.y), i]));
  const potAt = new Map(level.pots.map((pt, i) => [key(pt.x, pt.y), nT + i]));
  const drainAt = new Set((level.drains || []).map((d) => key(d.x, d.y)));
  const pos = [];
  for (const t of level.tiles) pos.push([t.x, t.y]);
  for (const pt of level.pots) pos.push([pt.x, pt.y]);
  pos.push([level.source.x, level.source.y]);
  // neighbour[cell*4+dir]: cell index, -1 floor, -2 drain
  const neighbour = new Int16Array(nC * 4).fill(-1);
  for (let c = 0; c < nC; c++) {
    for (let d = 0; d < 4; d++) {
      const k = key(pos[c][0] + DIRS[d].dx, pos[c][1] + DIRS[d].dy);
      if (tileAt.has(k)) neighbour[c * 4 + d] = tileAt.get(k);
      else if (potAt.has(k)) neighbour[c * 4 + d] = potAt.get(k);
      else if (k === key(level.source.x, level.source.y)) neighbour[c * 4 + d] = SRC;
      else if (drainAt.has(k)) neighbour[c * 4 + d] = -2;
    }
  }
  const openMask = level.tiles.map((t) => [0, 1, 2, 3].map((r) =>
    openingsFor(t.type, r).reduce((m, d) => m | (1 << d), 0)));
  const stormIdx = level.storm
    ? level.tiles.findIndex((t) => t.x === level.storm.x && t.y === level.storm.y) : -1;
  const pressure0 = level.pressure ?? DEFAULT_PRESSURE;
  const masks = new Int16Array(nC);
  const pressure = new Float64Array(nC);
  const steps = new Int16Array(nC);
  const wet = new Uint8Array(nC);
  const boosted = new Uint8Array(nC);
  const wetList = new Int16Array(nC);

  return function clears(rotations) {
    for (let i = 0; i < nT; i++) {
      let r = ((rotations[i] % 4) + 4) % 4;
      if (i === stormIdx) r = (r + 1) % 4;
      masks[i] = openMask[i][r];
    }
    for (let i = 0; i < nP; i++) masks[nT + i] = 0;
    masks[SRC] = 1 << level.source.dir;
    pressure.fill(0); steps.fill(32767); wet.fill(0); boosted.fill(0);
    let nWet = 0;
    wet[SRC] = 1; pressure[SRC] = pressure0; steps[SRC] = 0;
    wetList[nWet++] = SRC;
    const upstreamFeeds = (c) => {
      let feeds = 0;
      for (let d = 0; d < 4; d++) {
        const nb = neighbour[c * 4 + d];
        if (nb < 0 || !wet[nb] || steps[nb] !== steps[c] - 1) continue;
        if (!(masks[nb] & (1 << opposite(d)))) continue;
        const cracked = c < nT && level.tiles[c].cracked;
        if (pressure[nb] - 1 - (cracked ? CRACK_COST : 0) > 0) feeds++;
      }
      return feeds;
    };
    for (let round = 0; round < 64; round++) {
      let changed = false;
      for (let wi = 0; wi < nWet; wi++) {
        const c = wetList[wi];
        for (let d = 0; d < 4; d++) {
          if (!(masks[c] & (1 << d))) continue;
          const nb = neighbour[c * 4 + d];
          if (nb < 0 || nb === SRC) continue;
          if (nb < nT && !(masks[nb] & (1 << opposite(d)))) continue;
          const cracked = nb < nT && level.tiles[nb].cracked;
          const delivered = pressure[c] - 1 - (cracked ? CRACK_COST : 0);
          if (delivered <= 0) continue;
          if (!wet[nb]) { wet[nb] = 1; wetList[nWet++] = nb; changed = true; }
          if (delivered > pressure[nb]) { pressure[nb] = delivered; changed = true; }
          if (steps[c] + 1 < steps[nb]) { steps[nb] = steps[c] + 1; changed = true; }
        }
      }
      for (let wi = 0; wi < nWet; wi++) {
        const c = wetList[wi];
        if (c < nT && !boosted[c] && upstreamFeeds(c) >= 2) {
          pressure[c] += FEED_BOOST; boosted[c] = 1; changed = true;
        }
      }
      if (!changed) break;
    }
    // clean rain: no spill from any wet gutter (or the cistern)
    for (let wi = 0; wi < nWet; wi++) {
      const c = wetList[wi];
      if (c >= nT && c !== SRC) continue; // pots do not spill
      for (let d = 0; d < 4; d++) {
        if (!(masks[c] & (1 << d))) continue;
        const nb = neighbour[c * 4 + d];
        if (nb === SRC) continue;
        if (nb < 0) return false; // floor or drain
        if (nb >= nT) { if (pressure[c] - 1 <= 0) return false; continue; }
        if (!(masks[nb] & (1 << opposite(d)))) return false; // blocked
        if (wet[nb]) continue; // already wet: the inlet, not a loss
        const cracked = level.tiles[nb].cracked;
        if (pressure[c] - 1 - (cracked ? CRACK_COST : 0) <= 0) return false;
      }
    }
    for (let i = 0; i < nP; i++) {
      const c = nT + i;
      const feeds = wet[c] ? upstreamFeeds(c) : 0;
      if (feeds < 1) return false;
      if (level.pots[i].delicate && feeds >= 2) return false;
    }
    return true;
  };
}

export function clears(level, rotations) {
  return makeClearChecker(level)(rotations);
}

// Exact solver over legal turns (tests only, never shown to the
// player): fewest hands that clear the glasshouse cleanly, or
// null. BFS over rotation states of the tiles that can ever get
// wet (the cistern's tile-adjacency component — a dry decoy far
// from the run can never change the outcome, and fixed/cross
// gutters cannot turn), states encoded as small integers.
export function solve(level, fromRotations = null, maxHands = null) {
  const start = fromRotations ? fromRotations.slice() : initialRotations(level);
  const limit = maxHands ?? level.budget;
  const check = makeClearChecker(level);
  if (check(start)) return { hands: 0, path: [] };
  const tileAt = new Map(level.tiles.map((t, i) => [key(t.x, t.y), i]));
  const relevant = new Set();
  const stack = [];
  // Component of every tile adjacent (through tiles) to the source
  // cell: water can only ever reach these.
  for (let d = 0; d < 4; d++) {
    const i = tileAt.get(key(level.source.x + DIRS[d].dx, level.source.y + DIRS[d].dy));
    if (i !== undefined && !relevant.has(i)) { relevant.add(i); stack.push(i); }
  }
  while (stack.length) {
    const i = stack.pop(), t = level.tiles[i];
    for (let d = 0; d < 4; d++) {
      const j = tileAt.get(key(t.x + DIRS[d].dx, t.y + DIRS[d].dy));
      if (j !== undefined && !relevant.has(j)) { relevant.add(j); stack.push(j); }
    }
  }
  const vars = [...relevant].filter((i) =>
    !level.tiles[i].fixed && level.tiles[i].type !== 'cross').sort((a, b) => a - b);
  const periods = vars.map((i) => TILE_PERIOD[level.tiles[i].type]);
  const rots = start.slice();
  const encode = () => {
    let k = 0;
    for (let v = vars.length - 1; v >= 0; v--) k = k * 4 + (((rots[vars[v]] % periods[v]) + periods[v]) % periods[v]);
    return k;
  };
  const startKey = encode();
  const parent = new Map([[startKey, -1]]); // key -> prevKey * 64 + varIndex
  let frontier = [startKey];
  for (let depth = 1; depth <= limit; depth++) {
    const next = [];
    for (const nodeKey of frontier) {
      // decode into rots
      let k = nodeKey;
      for (let v = 0; v < vars.length; v++) { rots[vars[v]] = k % 4; k = Math.floor(k / 4); }
      for (let v = 0; v < vars.length; v++) {
        const i = vars[v];
        const before = rots[i];
        rots[i] = (before + 1) % periods[v];
        const nk = encode();
        if (!parent.has(nk)) {
          parent.set(nk, nodeKey * 64 + v);
          if (check(rots)) {
            const path = [];
            let at = nk;
            while (parent.get(at) !== -1) {
              const p = parent.get(at);
              path.unshift(vars[p % 64]);
              at = Math.floor(p / 64);
            }
            return { hands: depth, path };
          }
          next.push(nk);
        }
        rots[i] = before;
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return null;
}
