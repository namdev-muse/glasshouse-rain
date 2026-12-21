# Devlog — The Glasshouse Rain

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
