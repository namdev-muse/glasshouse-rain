# Devlog

## v1.0.0 — M6: release (2026-12-21)

- The Glasshouse Rain is complete: twelve glasshouses from dawn
  fern to storm-dusk jasmine, one verb (turn the brass gutter,
  then let it rain), and three depth systems that bind in the
  dusk houses — cracked gutters that leak pressure until a second
  feed joins, delicate pots that drown on two feeds, and the
  storm gust that turns a loose gutter mid-rain. Every par is
  solver-certified; no-input, spam and random bots fail.
- Release-only bump from the playtested v0.5.0 build: version
  strings, README and this entry. No gameplay, feel or UI changes.
- Final gate: visual scorecard average 2.7 with no category
  below 2, and a final live playthrough before the v1.0.0 tag.

## v0.5.0 — M5: the PEAK graphics + menu max-out (2026-12-21)

- Display owns this milestone; no sim, par or layout changes.
  The bench is timber now, not checkerboard: one weathered plank
  per row with grain, knots, staggered plank-end seams and nail
  heads, iron corner brackets bolted over the frame, a lit front
  lip. Empty bench cells dress the scene — seedlings, mossy
  stones, fallen leaves, terracotta shards, twine coils, spare
  plant labels. Gutter inserts carry verdigris patina, a lit and
  shadowed groove lip inside every channel, flared brass mouths
  where channels leave the tile, and rust weeping from locked
  hubs. The cistern blooms with verdigris and its gauge gains
  tick marks; pots get kiln speckle and a rain sheen once watered.
- The glasshouse deepens: condensation droplets on every pane, a
  clipped hedge scalloping the garden, stone floor slabs with a
  wet sheen. Portrait earns its height — hanging planters with
  trailing stems above the bench, spare pots and the watering can
  silhouetted on the floor below, the board centred between them.
- Juice is legibility: brass dust off a turning insert, a splash
  and plink the moment water reaches each pot, spray from a
  cracked gutter under pressure, leaves riding the storm gust,
  the wax seal stamping onto the result card, seed packets with
  dawn/morning/dusk spines, and the whole board — all twelve
  packets — fitting a 720p desktop without scrolling.

## v0.4.0 — M4: the depth systems bind live (2026-12-21)

- The three sealed systems unseal one storm-dusk house at a time.
  House 10, **The Cracked Merge** (Heather, par 17): the merge
  gutter is cracked and leaks pressure, so the clean-rain instinct
  to cap a spare branch starves every pot — both branches must
  stay open and join, and the joined stream's boost is what
  carries the rain. House 11, **One Feed Only** (Myrtle, par 18):
  the Variegated Myrtle is delicate and drowns on the tempting
  north+south split, while the cracked merge upstream still wants
  both branches — join early, feed her once. House 12, **The
  Storm Glasshouse** (Jasmine, par 19): cracked merge, delicate
  Star Jasmine, and the gust, which turns the loose elbow by the
  jasmine one quarter clockwise as the rain falls; the winning
  line leaves it one turn shy of true, and the naive true-looking
  line is broken by name. The dusk houses were rebuilt around the
  systems (the M3 Long Dusk / Iron Caps layouts retired); pars
  stay 17/18/19 with two spare hands late.
- Binding is proven on the live houses in `tests/smoke.js`, not
  just in toy proofs: the one-feed attempt leaves pots dry and
  names the cracked merge gutter, and wets every pot with the
  crack removed; the split feed drowns the delicate pot and
  clears a hardy one; the compensated line fails in calm air
  while the naive line clears there. Solver-certified pars,
  random bot 0.00% everywhere, spam/no-input fail.
- Systems read in a still screenshot: branching crack with a rust
  weep and a pre-rain drip, porcelain rim + white twine bow on
  delicate pots (named "(delicate — one feed)" on the label),
  dashed amber ring + wind swirl on the loose gutter, which
  visibly turns under the gust mid-rain with a named toast. Menu
  chips name the house each system arrives in; the plant label
  chips only the systems live in that house.


## v0.3.0 — M3: the full dozen (2026-12-21)

- Twelve glasshouses: six new houses (Iron Maze, Counted Turns, Cap
  Garden, Long Dusk, Iron Caps, Storm Glasshouse) across camellia,
  fig, vine, heather, myrtle and jasmine, each plant authored on the
  canvas. Escalation is by composition — fixed-iron mazes, counted
  three-turn elbows, cross-and-cap rows, a south-pouring cistern, a
  drain decoy in fixed iron — with solver-certified pars climbing
  14 -> 19 and spare hands shrinking from three to two in the last
  two houses (the rank A band narrows with the budget, so B stays
  reachable).
- The scene relights with the day: dawn (houses 1-3), brighter
  morning (4-9), storm dusk (10-12) with deeper sky, heavier rain
  streaks and lanterns burning brighter. The seed-packet menu groups
  the houses by light and relights with the furthest house opened;
  wax-seal ranks keep their irregular hand-pressed edge.
- Fixed iron caps and elbows are now denied by their own name.
- Solver stays fast on the big houses by design: the iron maze is
  literal — many gutters are fixed iron, so the exact BFS certifies
  par 19 in well under a second. Random bot 0.00% on all twelve;
  spam and no-input fail everywhere.

— The Glasshouse Rain

## v0.2.0 — M2 the morning houses (2026-12-21)

- Three new glasshouses (six total): The Crossways (Palm House,
  par 10) teaches cross gutters + cap spouts; The Drain Decoy
  (Citrus House, par 12) makes a tee branch to the iron drain the
  tempting wrong answer; The Morning Round (Rose House, par 12)
  combines cross + tee for three pots. Palm fronds, citrus fruit
  and spiral roses drawn for the new pots; cap stopper balls and
  cross rivets mark the new inserts.
- **Clean rain rule**: a clear now requires every pot fed AND not
  a drop lost to the floor or drain. M1's solver lines were
  already spill-free, so pars 5/6/8 are unchanged; the rule is
  what makes cross/cap/decoy branches real decisions. Spill-only
  fails are named as such on the result card. Cross gutters get a
  named, free denial ("open every way — turning it changes
  nothing") instead of silently eating a hand.
- Solver rebuilt exact-but-fast: BFS over rotation states of only
  the tiles water can reach, with a precomputed-array clear
  checker whose equivalence to `simulate()` is asserted over
  2,400 seeded random rotations. Par-12 houses certify in ~1s
  (the naive BFS over all tiles did not finish). Random bot:
  0.00% on all three new houses; spam and no-input fail everywhere.
- Fixed a spill-accounting bug the clean rule exposed: backflow
  into an already-wet cracked gutter counted as a pressure loss.
  A wet reciprocal neighbour is the inlet, not a spill. Pressure
  fails downstream of a wet cracked gutter now name the crack.
- Locked seed-packet copy fixed ("Water the glasshouse before
  this one to open its door.").

## v0.1.0 — M1 core (2026-12-21)

First playable build, made locally ahead of the sprint's first
milestone run (repo creation + first push happen there).

- One readable verb: **turn the gutter**. Click/tap or arrow-key
  cursor + Space rotates a brass gutter 90° clockwise for one of a
  limited hands budget; **Let it rain** (Enter) releases the
  cistern and water flows through connected openings. Every pot
  must drink in one rain. No flow preview — openings are truthful,
  the outcome is the player's to work out.
- Three glasshouses teaching one thing each: straight run (First
  Rain, par 5), elbow turns counted clockwise (The Elbow Bend,
  par 6), tee split to two pots (Two Thirsts, par 8). Pars are
  certified by an exact BFS solver in the test suite.
- Named denials that cost nothing (fixed iron gutter, hands spent,
  rain already fallen), named fails (dry pot by name, drain loss,
  floor spill), free instant restart, S/A/B ranks by hands to spare.
- Depth systems defined and unit-tested in `physics.js`, sealed as
  "?" chips in the UI, binding at M4: cracked gutters leak pressure
  (a second feed restores it), delicate pots drown on two feeds,
  the storm gust turns one named loose gutter mid-rain. Binding
  proofs in `tests/smoke.js`; anti-slop bots (no-input, one-tile
  spam, seeded random <8%) in `tests/bot.js`.
- Authored Canvas 2D scene: dawn gradient through rain-streaked
  panes, arched teal ironwork with rivets, swaying amber lanterns,
  fern silhouettes, copper cistern with gauge, terracotta pots with
  drooping/lifting plants and twine name tags, seed-packet menu
  over the live scene, WebAudio rain/plink/chime synth, settings
  for shake/flashing/sound/volume.
