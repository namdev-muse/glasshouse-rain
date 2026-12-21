// The Glasshouse Rain v0.1.0 — pure deterministic simulation.
// No DOM, no canvas, no Math.random: gutter rotation rules, named
// denials, the rain flow, the exact BFS solver, and the three depth
// systems (cracked gutters, delicate pots, the storm gust) defined
// and unit-tested here, sealed in the UI at M1 and bound live at M4.
//
// One readable verb: TURN THE GUTTER. Clicking a gutter tile rotates
// it 90 degrees clockwise and spends one of a limited "hands" budget.
// Pressing RAIN releases water from the cistern; it flows tile to
// tile through connected gutter openings. Every thirsty pot must
// receive water in that one rain. There is no oracle: openings are
// drawn truthfully, but the flow path is never shown before the rain.

export const VERSION = '0.1.0';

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

// Depth-system constants (bound live at M4, proven in tests at M1).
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
    name: 'First Rain', house: 'The Fern House', w: 8, h: 5,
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
    name: 'The Elbow Bend', house: 'The Orchid House', w: 8, h: 6,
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
    name: 'Two Thirsts', house: 'The Azalea House', w: 9, h: 7,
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
];

export const SYSTEMS = [
  { id: 'cracked', name: 'Cracked gutters', sealed: true,
    blurb: 'A cracked gutter leaks pressure — feed it twice, or find a shorter run.' },
  { id: 'delicate', name: 'Delicate pots', sealed: true,
    blurb: 'Some pots want exactly one feed. Two will drown them.' },
  { id: 'storm', name: 'The storm gust', sealed: true,
    blurb: 'Mid-rain, a gust turns one loose gutter. Plan for the turn.' },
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
    clear: dryPots.length === 0 && drownedPots.length === 0,
    pots, dryPots, drownedPots, wetTiles, spills, stormApplied,
    rotationsAfterStorm: rots,
  };
}

export function rankFor(level, handsUsed) {
  if (handsUsed <= level.par) return 'S';
  if (handsUsed <= level.par + 2) return 'A';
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
    return { ok: false, denied: `That gutter is fixed iron — it will not turn.` };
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
  for (const name of result.dryPots) reasons.push(`The ${name} stayed dry.`);
  for (const name of result.drownedPots) reasons.push(`The ${name} drowned — it wanted exactly one feed.`);
  const kinds = new Set(result.spills.map((s) => s.kind));
  if (kinds.has('cracked')) {
    const s = result.spills.find((sp) => sp.kind === 'cracked');
    reasons.push(`Water lost its pressure in ${s.tileName}.`);
  } else if (kinds.has('pressure')) {
    reasons.push('The water ran out of pressure before it arrived.');
  }
  if (kinds.has('drain')) reasons.push('Water was lost to the iron drain.');
  else if (kinds.has('floor') || kinds.has('blocked')) {
    reasons.push('Water spilled onto the glasshouse floor.');
  }
  return reasons;
}

// Exact BFS solver over legal turns (tests only, never shown to the
// player): fewest hands that clear the glasshouse, or null.
export function solve(level, fromRotations = null, maxHands = null) {
  const start = fromRotations ? fromRotations.slice() : initialRotations(level);
  const limit = maxHands ?? level.budget;
  const norm = (rots) => rots.map((r, i) => r % TILE_PERIOD[level.tiles[i].type]).join(',');
  const seen = new Map([[norm(start), { rots: start, path: [] }]]);
  let frontier = [{ rots: start, path: [] }];
  if (simulate(level, start).clear) return { hands: 0, path: [] };
  for (let depth = 1; depth <= limit; depth++) {
    const next = [];
    for (const node of frontier) {
      for (let i = 0; i < level.tiles.length; i++) {
        if (level.tiles[i].fixed) continue;
        const rots = node.rots.slice();
        rots[i] = (rots[i] + 1) % 4;
        const k = norm(rots);
        if (seen.has(k)) continue;
        const path = [...node.path, i];
        if (simulate(level, rots).clear) return { hands: depth, path };
        seen.set(k, { rots, path });
        next.push({ rots, path });
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return null;
}
