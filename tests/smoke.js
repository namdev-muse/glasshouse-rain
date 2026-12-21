// The Glasshouse Rain v0.4.0 — smoke tests for the pure sim:
// solver-certified pars, named denials, ranks, fail reasons, and
// binding proofs for the three depth systems (cracked gutters,
// delicate pots, storm gust), live in houses 10-12 since M4.
import {
  VERSION, LEVELS, SYSTEMS, openingsFor, initialRotations, simulate,
  createRun, rotate, rain, rankFor, failReasons, solve, clears,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

check('version 0.4.0', VERSION === '0.4.0');
check('twelve glasshouses', LEVELS.length === 12);
check('day relights dawn -> morning -> storm dusk',
  LEVELS.slice(0, 3).every((l) => l.light === 'dawn') &&
  LEVELS.slice(3, 9).every((l) => l.light === 'morning') &&
  LEVELS.slice(9).every((l) => l.light === 'dusk'));
check('pars climb and spare hands shrink late',
  LEVELS[11].par === 19 && LEVELS[11].budget - LEVELS[11].par === 2 &&
  LEVELS[10].budget - LEVELS[10].par === 2 &&
  LEVELS[0].budget - LEVELS[0].par === 3);
check('three systems unsealed, arriving at houses 10/11/12',
  SYSTEMS.length === 3 && SYSTEMS.every((s) => !s.sealed) &&
  SYSTEMS.map((s) => s.house).join(',') === '10,11,12');
check('dusk houses carry the systems in order',
  JSON.stringify(LEVELS[9].systems) === '["cracked"]' &&
  JSON.stringify(LEVELS[10].systems) === '["cracked","delicate"]' &&
  JSON.stringify(LEVELS[11].systems) === '["cracked","delicate","storm"]' &&
  LEVELS.slice(0, 9).every((l) => !l.systems));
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
  check(`${tag}: solver line rains clean (no spill, no drain loss)`,
    out.result.clean && out.result.spills.length === 0);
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
check('late-house A band narrows with the budget, B still reachable',
  rankFor(LEVELS[11], LEVELS[11].par + 1) === 'A' &&
  rankFor(LEVELS[11], LEVELS[11].budget) === 'B');
{
  // Fixed iron caps/elboes are denied by their own name (M3).
  const run = createRun(LEVELS[10]);
  const capIdx = LEVELS[10].tiles.findIndex((t) => t.fixed && t.type === 'cap');
  const d = rotate(run, capIdx);
  check('fixed iron cap denial named', !d.ok && /fixed iron cap/.test(d.denied));
  check('fixed cap denial costs no hands', run.handsUsed === 0);
}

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
      // southOpen=false plugs both ends of the south branch with
      // cap spouts, so the single north feed is judged on pressure
      // alone under the clean-rain rule
      southOpen
        ? { x: 1, y: 3, type: 'elbow', rot: 0 } // north+east
        : { x: 1, y: 3, type: 'cap', rot: 3 }, // cap opening north: plugs the tee
      { x: 2, y: 3, type: 'straight', rot: 0 },
      southOpen
        ? { x: 3, y: 3, type: 'elbow', rot: 3 } // west+north
        : { x: 3, y: 3, type: 'cap', rot: 3 }, // cap opening north: plugs the merge // west+north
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
      // southOpen=false plugs the tee's south branch with a cap
      southOpen
        ? { x: 2, y: 3, type: 'elbow', rot: 0 }
        : { x: 2, y: 3, type: 'cap', rot: 3 },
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

// --- M2: cross gutters cannot turn (named denial, free), and the
// rain must be clean — feeding every pot while losing water to the
// drain or floor is a named fail, not a clear.
{
  const run = createRun(LEVELS[3]); // The Crossways
  const crossIdx = LEVELS[3].tiles.findIndex((t) => t.type === 'cross');
  const d = rotate(run, crossIdx);
  check('cross denial named', !d.ok && /open every way/.test(d.denied));
  check('cross denial costs no hands', run.handsUsed === 0);
}
{
  // Drain Decoy with the tee left pointing at the drain: solve the
  // rest of the house, then turn the tee back to its drain branch.
  const level = LEVELS[4];
  const sol = solve(level);
  const run = createRun(level);
  for (const idx of sol.path) rotate(run, idx);
  // tee at index 1 is now capped-branch north; two more turns put
  // its spare branch south into the decoy straight and the drain,
  // and the cap branch is left open to the floor.
  rotate(run, 1); rotate(run, 1);
  const out = rain(run);
  check('unclean rain does not clear', out.ok && !out.result.clear && !out.result.clean);
  check('unclean fail names the drain or the floor spill',
    failReasons(out.result).some((r) => /iron drain|spilled onto/.test(r)),
    failReasons(out.result).join(' '));
}
{
  // Spill-only fail: every pot drinks, one branch spills to floor.
  const level = {
    name: 'Spill proof', w: 5, h: 3, par: 0, budget: 4, pressure: 40,
    source: { x: 0, y: 1, dir: 1 },
    tiles: [
      { x: 1, y: 1, type: 'tee', rot: 0 }, // west+east+south (south spills)
      { x: 2, y: 1, type: 'straight', rot: 0 },
    ],
    pots: [{ x: 3, y: 1, name: 'Proof Fern', plant: 'fern' }],
    drains: [],
  };
  const r = simulate(level, initialRotations(level));
  check('spill-only: pot drinks but rain is not clean',
    r.pots[0].wet && !r.clean && !r.clear);
  check('spill-only fail names the floor spill',
    failReasons(r).some((x) => /spilled onto the glasshouse floor/.test(x)));
  check('spill-only: no dry pot is named', r.dryPots.length === 0);
}
// Fast checker equivalence: clears() must agree with simulate()
// on seeded random rotations of every glasshouse.
{
  let a = 0x5eed;
  const rand = () => { a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let agree = 0, total = 0;
  for (const level of LEVELS) {
    for (let trial = 0; trial < 400; trial++) {
      const rots = level.tiles.map(() => Math.floor(rand() * 4));
      total++;
      if (clears(level, rots) === simulate(level, rots).clear) agree++;
    }
  }
  check(`clears() agrees with simulate() (${agree}/${total})`, agree === total);
}

// --- M4: the systems bind in the live houses, not just in proofs.
// Solver line of each dusk house, then one decision undone.
function solverRots(level) {
  const rots = initialRotations(level);
  for (const i of solve(level).path) rots[i] = (rots[i] + 1) % 4;
  return rots;
}
for (const li of [9, 10, 11]) {
  const level = LEVELS[li];
  const rots = solverRots(level);
  const r = simulate(level, rots);
  check(`house ${li + 1}: cracked merge records the second-feed boost`,
    r.clear && r.wetTiles.some((w) => w.boosted && level.tiles[w.index].cracked));
  // One-feed attempt: split tee turned east into the iron cap,
  // south branch only — the crack starves the far pots by name.
  const one = rots.slice();
  one[level.tiles.findIndex((t) => t.x === 2 && t.y === 4)] = 0;
  const rOne = simulate(level, one);
  check(`house ${li + 1}: one feed through the crack leaves pots dry, named`,
    !rOne.clear && rOne.dryPots.length > 0 &&
    failReasons(rOne).some((x) => /cracked merge gutter/.test(x)),
    failReasons(rOne).join(' '));
  const noCrack = JSON.parse(JSON.stringify(level));
  noCrack.tiles.forEach((t) => delete t.cracked);
  check(`house ${li + 1}: same one feed wets every pot with no crack (crack binds)`,
    simulate(noCrack, one).dryPots.length === 0);
}
for (const li of [10, 11]) {
  const level = LEVELS[li];
  const rots = solverRots(level);
  const delicate = level.pots.find((p) => p.delicate);
  check(`house ${li + 1}: delicate ${delicate.name} fed exactly once on the solver line`,
    simulate(level, rots).pots.find((p) => p.name === delicate.name).feeds === 1);
  // The tempting split: delicate tee opened north+south drowns her.
  const split = rots.slice();
  split[level.tiles.findIndex((t) => t.x === 7 && t.y === 4)] = 1;
  const rSplit = simulate(level, split);
  check(`house ${li + 1}: split feed drowns the delicate pot, named`,
    !rSplit.clear && rSplit.drownedPots.includes(delicate.name) &&
    failReasons(rSplit).some((x) => /drowned/.test(x)));
  const hardy = JSON.parse(JSON.stringify(level));
  hardy.pots.forEach((p) => delete p.delicate);
  check(`house ${li + 1}: same split clears a hardy pot (delicacy binds)`,
    simulate(hardy, split).clear);
}
{
  const level = LEVELS[11];
  const rots = solverRots(level);
  const looseIdx = level.tiles.findIndex((t) => t.loose);
  check('house 12: gust is named and the compensated line clears',
    simulate(level, rots).clear &&
    /loose elbow/.test(simulate(level, rots).stormApplied.name));
  // Naive: turn the loose elbow to look true (rot 3) before the rain.
  const naive = rots.slice(); naive[looseIdx] = 3;
  const rNaive = simulate(level, naive);
  check('house 12: naive true-looking loose elbow is broken by the gust',
    !rNaive.clear && rNaive.dryPots.length > 0 &&
    failReasons(rNaive).some((x) => /gust turned the loose elbow/.test(x)),
    failReasons(rNaive).join(' '));
  const calm = JSON.parse(JSON.stringify(level)); delete calm.storm;
  check('house 12: compensated line fails in calm air, naive clears (gust binds)',
    !simulate(calm, rots).clear && simulate(calm, naive).clear);
}

console.log(`\nsmoke: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
