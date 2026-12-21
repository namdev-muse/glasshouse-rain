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
you do not mean to water. Late houses add cracked gutters (a
branching crack and a rust weep — feed them twice), delicate pots
(a porcelain rim and a white twine bow — exactly one feed), and a
loose gutter in a dashed amber ring that the gust will turn.

## The glasshouses (v0.5.0)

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

10. **The Cracked Merge** — the Heather House: the merge gutter is
    cracked and leaks pressure. One feed starves the heather; keep
    both branches open so the streams join and restore it.
11. **One Feed Only** — the Myrtle House: the Variegated Myrtle is
    delicate and drowns on two feeds, while the cracked merge still
    wants both of its branches. Join early, then feed her once.
12. **The Storm Glasshouse** — the Jasmine House: every system at
    once, and the gust turns the loose elbow by the jasmine one
    quarter clockwise as the rain falls — leave it one turn shy of
    true. Five pots, par 19.

The three depth systems arrive one house at a time in the
storm-dusk houses and then combine: cracked gutters that leak
pressure until a second feed joins, delicate pots that want
exactly one feed, and the storm gust on a loose gutter. Each is
named on the plant label of the house where it binds, and every
fail names the crack, the drowned pot, or the gust.

At v0.5.0 the presentation got its max-out pass: a plank bench
with grain, knots and moss, verdigris-patined brass gutters with
flared mouths, condensation on the panes, hanging planters and
spare pots in portrait, splash-and-plink as each pot drinks, and
a seed-packet board that fits a 720p screen whole.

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
