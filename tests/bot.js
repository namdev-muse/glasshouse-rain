// The Glasshouse Rain v0.4.0 — anti-slop bots: no-input,
// rotate-one-tile spam and seeded random play must fail every
// glasshouse; only deliberate turning clears. Random win rate
// must stay under 8% per glasshouse (measured, seeded, exact).
import {
  LEVELS, initialRotations, simulate, createRun, rotate, rain, solve,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

// Deterministic PRNG for the random bot (tests only; the sim
// itself has no randomness).
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

for (const [i, level] of LEVELS.entries()) {
  const tag = `glasshouse ${i + 1} ${level.name}`;
  check(`${tag}: no-input bot fails`,
    !simulate(level, initialRotations(level)).clear);

  // Spam: spend the whole budget turning one single gutter.
  let spamClears = 0;
  for (let t = 0; t < level.tiles.length; t++) {
    if (level.tiles[t].fixed) continue;
    for (let turns = 1; turns <= level.budget; turns++) {
      const rots = initialRotations(level);
      rots[t] = (rots[t] + turns) % 4;
      if (simulate(level, rots).clear) spamClears++;
    }
  }
  check(`${tag}: rotate-one-tile spam never clears`, spamClears === 0,
    `spamClears=${spamClears}`);

  // Random bot: budget-many uniformly random turns, then rain.
  const rotatable = level.tiles.map((t, idx) => (t.fixed ? -1 : idx)).filter((x) => x >= 0);
  const rand = mulberry32(0x61a55 + i * 7919);
  const trials = 2000;
  let wins = 0;
  for (let trial = 0; trial < trials; trial++) {
    const rots = initialRotations(level);
    for (let h = 0; h < level.budget; h++) {
      const idx = rotatable[Math.floor(rand() * rotatable.length)];
      rots[idx] = (rots[idx] + 1) % 4;
    }
    if (simulate(level, rots).clear) wins++;
  }
  const rate = wins / trials;
  console.log(`  ${tag}: random bot ${wins}/${trials} = ${(rate * 100).toFixed(2)}%`);
  check(`${tag}: random bot win rate < 8%`, rate < 0.08, `${(rate * 100).toFixed(2)}%`);

  // Deliberate play: the solver line through the run API clears.
  const sol = solve(level);
  const run = createRun(level);
  for (const idx of sol.path) rotate(run, idx);
  check(`${tag}: deliberate solver line clears at par`,
    rain(run).result.clear && run.handsUsed === level.par);
}

console.log(`\nbot: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
