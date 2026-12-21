// The Glasshouse Rain v0.1.0 — smoke tests for the pure sim:
// solver-certified pars, named denials, ranks, fail reasons, and
// binding proofs for the three sealed depth systems (cracked
// gutters, delicate pots, storm gust) that bind live at M4.
import {
  VERSION, LEVELS, SYSTEMS, openingsFor, initialRotations, simulate,
  createRun, rotate, rain, rankFor, failReasons, solve,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

check('version 0.1.0', VERSION === '0.1.0');
check('three glasshouses at M1', LEVELS.length === 3);
check('three sealed systems declared',
  SYSTEMS.length === 3 && SYSTEMS.every((s) => s.sealed));
check('openings rotate clockwise',
  JSON.stringify(openingsFor('elbow', 0)) === '[0,1]' &&
  JSON.stringify(openingsFor('elbow', 1)) === '[1,2]' &&
  JSON.stringify(openingsFor('tee', 1)) === '[0,2,3]' &&
  JSON.stringify(openingsFor('straight', 1)) === '[0,2]');

for (const [i, level] of LEVELS.entries()) {
  const tag = `glasshouse ${i + 1} ${level.name}`;
  check(`${tag}: budget above par`, level.budget > level.par);
  check(`${tag}: has a fixed iron gutter`, level.tiles.some((t) => t.fixed));
  check(`${tag}: no-input rain fails`,
    !simulate(level, initialRotations(level)).clear);
  const sol = solve(level);
  check(`${tag}: solver clears at declared par ${level.par}`,
    sol && sol.hands === level.par, JSON.stringify(sol));
  // solver line through the real run API clears at rank S
  const run = createRun(level);
  for (const idx of sol.path) rotate(run, idx);
  const out = rain(run);
  check(`${tag}: solver line rains clear, rank S`,
    out.ok && out.result.clear && out.result.rank === 'S');
  check(`${tag}: every pot fed exactly once on the solver line`,
    out.result.pots.every((p) => p.feeds === 1));
}

// Named denials cost nothing.
{
  const run = createRun(LEVELS[0]);
  const fixedIdx = LEVELS[0].tiles.findIndex((t) => t.fixed);
  const d1 = rotate(run, fixedIdx);
  check('fixed iron denial named', !d1.ok && /fixed iron/.test(d1.denied));
  check('fixed denial costs no hands', run.handsUsed === 0);
  const d2 = rotate(run, 999);
  check('empty-cell denial named', !d2.ok && /no gutter/.test(d2.denied));
  // rain with hands to spare is allowed; afterwards all is named
  const r = rain(run);
  check('rain with hands left is allowed', r.ok && !r.result.clear);
  const d3 = rotate(run, 0);
  check('rotate after rain denied by name', !d3.ok && /already fallen/.test(d3.denied));
  const d4 = rain(run);
  check('second rain denied by name', !d4.ok && /already fallen/.test(d4.denied));
  const reasons = failReasons(r.result);
  check('fail names the dry pot', reasons.some((s) => /Maidenhair Fern stayed dry/.test(s)),
    reasons.join(' '));
}
{
  const run = createRun(LEVELS[0]);
  for (let k = 0; k < LEVELS[0].budget; k++) rotate(run, 0);
  const d = rotate(run, 1);
  check('hands-exhausted denial named', !d.ok && /hands are spent/.test(d.denied));
  check('hands never exceed budget', run.handsUsed === LEVELS[0].budget);
}
check('ranks S/A/B by hands to spare',
  rankFor(LEVELS[0], LEVELS[0].par) === 'S' &&
  rankFor(LEVELS[0], LEVELS[0].par + 2) === 'A' &&
  rankFor(LEVELS[0], LEVELS[0].budget) === 'B');

// Determinism: same rotations, same outcome, byte for byte.
{
  const a = simulate(LEVELS[2], initialRotations(LEVELS[2]));
  const b = simulate(LEVELS[2], initialRotations(LEVELS[2]));
  check('simulate is deterministic', JSON.stringify(a) === JSON.stringify(b));
}

// --- Depth system (a): cracked gutters leak pressure. A cracked
// merge gutter starves the pot on one feed; a second feed joining
// in the same gutter restores the pressure and clears. Removing
// the crack also clears on one feed, so the crack is the cause.
function crackedLevel({ cracked = true, southOpen = true } = {}) {
  return {
    name: 'Cracked proof', w: 6, h: 5, par: 0, budget: 9, pressure: 13,
    source: { x: 0, y: 2, dir: 1 },
    tiles: [
      { x: 1, y: 2, type: 'tee', rot: 1 }, // west+north+south
      { x: 1, y: 1, type: 'elbow', rot: 1 }, // south+east
      { x: 2, y: 1, type: 'straight', rot: 0 },
      { x: 3, y: 1, type: 'elbow', rot: 2 }, // west+south
      { x: 1, y: 3, type: 'elbow', rot: southOpen ? 0 : 2 }, // north+east / shut
      { x: 2, y: 3, type: 'straight', rot: 0 },
      { x: 3, y: 3, type: 'elbow', rot: 3 }, // west+north
      { x: 3, y: 2, type: 'tee', rot: 3, cracked, name: 'the cracked merge gutter' },
      { x: 4, y: 2, type: 'straight', rot: 0 },
    ],
    pots: [{ x: 5, y: 2, name: 'Proof Fern', plant: 'fern' }],
    drains: [],
  };
}
{
  const twoFeeds = crackedLevel({});
  const r2 = simulate(twoFeeds, initialRotations(twoFeeds));
  check('cracked: second feed restores pressure and clears', r2.clear,
    JSON.stringify(r2.pots));
  check('cracked: merge gutter recorded the boost',
    r2.wetTiles.some((t) => t.index === 7 && t.boosted));
  const oneFeed = crackedLevel({ southOpen: false });
  const r1 = simulate(oneFeed, initialRotations(oneFeed));
  check('cracked: one feed through the crack leaves the pot dry', !r1.clear &&
    r1.dryPots.includes('Proof Fern'));
  check('cracked: fail names the cracked gutter',
    failReasons(r1).some((s) => /cracked merge gutter/.test(s)),
    failReasons(r1).join(' '));
  const noCrack = crackedLevel({ cracked: false, southOpen: false });
  check('cracked: same single feed clears with no crack (crack binds)',
    simulate(noCrack, initialRotations(noCrack)).clear);
}

// --- Depth system (b): delicate pots drown on two feeds. A tee
// split feeding one pot from north and south drowns a delicate
// pot, clears a hardy one, and clears the delicate pot once one
// branch is turned away.
function delicateLevel({ delicate = true, southOpen = true } = {}) {
  return {
    name: 'Delicate proof', w: 5, h: 5, par: 0, budget: 9, pressure: 40,
    source: { x: 0, y: 2, dir: 1 },
    tiles: [
      { x: 1, y: 2, type: 'straight', rot: 0 },
      { x: 2, y: 2, type: 'tee', rot: 1 }, // west+north+south
      { x: 2, y: 1, type: 'elbow', rot: 1 },
      { x: 3, y: 1, type: 'straight', rot: 0 },
      { x: 4, y: 1, type: 'elbow', rot: 2 }, // west+south, feeds pot from north
      { x: 2, y: 3, type: 'elbow', rot: southOpen ? 0 : 2 },
      { x: 3, y: 3, type: 'straight', rot: 0 },
      { x: 4, y: 3, type: 'elbow', rot: 3 }, // west+north, feeds pot from south
    ],
    pots: [{ x: 4, y: 2, name: 'Proof Orchid', plant: 'orchid', delicate }],
    drains: [],
  };
}
{
  const drowned = simulate(delicateLevel({}), initialRotations(delicateLevel({})));
  check('delicate: two feeds drown the pot', !drowned.clear &&
    drowned.drownedPots.includes('Proof Orchid') && drowned.pots[0].feeds === 2);
  check('delicate: fail names the drowning',
    failReasons(drowned).some((s) => /Proof Orchid drowned/.test(s)));
  const hardy = delicateLevel({ delicate: false });
  check('delicate: same two feeds clear a hardy pot (delicacy binds)',
    simulate(hardy, initialRotations(hardy)).clear);
  const one = delicateLevel({ southOpen: false });
  const r = simulate(one, initialRotations(one));
  check('delicate: exactly one feed clears', r.clear && r.pots[0].feeds === 1);
}

// --- Depth system (c): the storm gust turns one loose gutter as
// the rain falls. The compensated line clears only with the gust;
// the naive line is broken by it. The gust is named.
function stormLevel({ storm = true } = {}) {
  return {
    name: 'Storm proof', w: 5, h: 3, par: 0, budget: 9, pressure: 40,
    source: { x: 0, y: 1, dir: 1 },
    tiles: [
      { x: 1, y: 1, type: 'straight', rot: 0 },
      { x: 2, y: 1, type: 'elbow', rot: 3, loose: true, name: 'the loose elbow' }, // west+north
      { x: 2, y: 0, type: 'elbow', rot: 1 }, // south+east
      { x: 3, y: 0, type: 'straight', rot: 0 },
    ],
    pots: [{ x: 4, y: 0, name: 'Proof Azalea', plant: 'azalea' }],
    drains: [],
    storm: storm ? { x: 2, y: 1, name: 'the loose elbow by the azaleas' } : null,
  };
}
{
  // Loose elbow at rot 3 (west+north) is already correct for the
  // run north; the gust turns it to rot 0 (north+east) and breaks it.
  const calm = stormLevel({ storm: false });
  check('storm: naive line clears in calm air',
    simulate(calm, initialRotations(calm)).clear);
  const gusty = stormLevel({});
  const r = simulate(gusty, initialRotations(gusty));
  check('storm: the gust breaks the naive line', !r.clear &&
    r.dryPots.includes('Proof Azalea'));
  check('storm: gust is named in the result',
    r.stormApplied && /loose elbow/.test(r.stormApplied.name));
  // Pre-compensate one turn back (rot 2, west+south): the gust
  // lands it on rot 3 and the line clears — only with the storm.
  const rots = initialRotations(gusty);
  rots[1] = 2;
  check('storm: pre-compensated line clears through the gust',
    simulate(gusty, rots).clear);
  check('storm: pre-compensated line fails without the gust (gust binds)',
    !simulate(calm, rots).clear);
  const sol = solve(gusty);
  // Pre-compensating costs three clockwise turns (rot 3 -> rot 2):
  // the gust is a real hands decision, not a free correction.
  check('storm: solver plans around the gust', sol && sol.hands === 3,
    JSON.stringify(sol));
}

// Drain loss is named when water reaches the grate.
{
  const level = {
    name: 'Drain proof', w: 4, h: 3, par: 0, budget: 4, pressure: 40,
    source: { x: 0, y: 1, dir: 1 },
    tiles: [{ x: 1, y: 1, type: 'straight', rot: 0 }],
    pots: [{ x: 3, y: 0, name: 'Proof Cyclamen', plant: 'cyclamen' }],
    drains: [{ x: 2, y: 1 }],
  };
  const r = simulate(level, initialRotations(level));
  check('drain: water lost to the grate is named',
    !r.clear && failReasons(r).some((s) => /iron drain/.test(s)),
    failReasons(r).join(' '));
}

console.log(`\nsmoke: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
