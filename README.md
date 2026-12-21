# The Glasshouse Rain

A 2D gutter-turning rain puzzle in a Victorian glasshouse at dawn.

**Play:** https://namdev-muse.github.io/glasshouse-rain/

Dawn rain streaks the glass, the copper cistern is full, and the pots
below are thirsty. Turn the brass gutters with the hands you have —
each turn costs one — then let it rain. Water flows tile to tile
through connected gutter openings, and every pot must drink in that
one rain. The channels never lie, but where the water ends up is
yours to work out: there is no flow preview, ever.

## How to play

- **Click / tap a gutter** to turn it 90° clockwise. Each turn spends
  one of your limited **hands** (the droplet pips at the top; the
  ringed drop is par).
- **Arrow keys + Space** move the brass cursor and turn the gutter
  under it.
- **Let it rain** (Enter) releases the cistern. Rain is always
  allowed, even with hands to spare — judging readiness is your call.
- Every thirsty pot must receive water in that one rain. A pot that
  stays dry is named; so is water lost to the iron drain or spilled
  on the floor.
- **R** restarts free and instantly, **P** pauses, **M** mutes.
- Rank **S / A / B** by hands to spare against par.

Fixed iron gutters will not turn — the game tells you so by name,
and denials never cost a hand.

## The glasshouses (v0.1.0)

1. **First Rain** — the Fern House: a straight run from cistern to fern.
2. **The Elbow Bend** — the Orchid House: gutters only turn clockwise;
   count the turns before you spend your hands.
3. **Two Thirsts** — the Azalea House: one tee gutter shares a single
   rain between two pots.

Sealed for later mornings (defined and unit-tested, not yet live):
cracked gutters that leak pressure, delicate pots that drown on two
feeds, and a storm gust that turns one loose gutter mid-rain.

## Screenshots

![Menu over the rainy glasshouse](docs/screenshots/menu-1280x720.png)
![First Rain](docs/screenshots/gameplay-1280x720.png)
![Two Thirsts](docs/screenshots/glasshouse3-1280x720.png)
![The rain falls](docs/screenshots/rain-flow3-1280x720.png)

## Tech

Vanilla Canvas 2D, no build step, no CDN. `physics.js` is the pure
deterministic simulation (no DOM, no randomness): rotation rules,
named denials, pressure flow, and an exact BFS solver that certifies
every glasshouse's par in the test suite. `game.js` is the browser
shell: authored canvas scene, WebAudio rain/plink synth, settings
for shake/flashing/sound/volume.

```sh
npm test            # smoke + bot (no-input / spam / random must fail)
npm run render-check
npm run tail-check
npm run serve       # http://localhost:8982
```

MIT licensed.
