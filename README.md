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
- Every thirsty pot must receive water in that one rain, and the
  rain must be **clean**: not a drop lost to the floor or the iron
  drain. A pot that stays dry is named; so is every loss.
- **R** restarts free and instantly, **P** pauses, **M** mutes.
- Rank **S / A / B** by hands to spare against par.

Fixed iron gutters will not turn, and a cross gutter is open every
way so turning it changes nothing — the game tells you so by name,
and denials never cost a hand. Cap spouts plug a spare branch: a
tee or cross pours down every opening it has, so cap the branches
you do not mean to water.

## The glasshouses (v0.3.0)

The day relights the scene as you go: dawn houses, morning houses,
then storm dusk with the lanterns burning brighter.

**The dawn houses**

1. **First Rain** — the Fern House: a straight run from cistern to fern.
2. **The Elbow Bend** — the Orchid House: gutters only turn clockwise;
   count the turns before you spend your hands.
3. **Two Thirsts** — the Azalea House: one tee gutter shares a single
   rain between two pots.

**The morning houses**

4. **The Crossways** — the Palm House: a cross gutter pours every way
   at once; plug the spare branch with a cap spout.
5. **The Drain Decoy** — the Citrus House: one tee branch runs
   straight to the iron drain; turn the tee and cap it instead.
6. **The Morning Round** — the Rose House: three roses, cross and tee
   together, every spare branch capped.
7. **The Iron Maze** — the Camellia House: fixed iron gutters make the
   maze; read it, and turn only the brass.
8. **Counted Turns** — the Fig House: some elbows want three clockwise
   turns; count the whole journey first.
9. **The Cap Garden** — the Vine House: two crosses, four vines, every
   spare branch capped.

**The storm-dusk houses**

10. **The Long Dusk** — the Heather House: the cistern pours south,
    and one fixed branch runs to the drain.
11. **Iron Caps** — the Myrtle House: three crosses in a row, the iron
    caps already set, two spare hands only.
12. **The Storm Glasshouse** — the Jasmine House: every lesson at
    once — iron maze, crosses, caps, a drain south of the first tee,
    five pots, par 19.

Sealed for later mornings (defined and unit-tested, not yet live):
cracked gutters that leak pressure, delicate pots that drown on two
feeds, and a storm gust that turns one loose gutter mid-rain.

## Screenshots

![Menu over the rainy glasshouse](docs/screenshots/menu-1280x720.png)
![First Rain](docs/screenshots/gameplay-1280x720.png)
![Two Thirsts](docs/screenshots/glasshouse3-1280x720.png)
![The Morning Round](docs/screenshots/glasshouse6-1280x720.png)
![The Storm Glasshouse at dusk](docs/screenshots/glasshouse12-1280x720.png)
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
