# Round 12: battles that look alive

The owner asked to make the game look better in play. Four tracks redrew
battles and this round joined them. Drawing only: `src/game`, `src/net` and
`server` are untouched since e372872, and so are the versions, tapes and
balance. Replays and friend games stay the same.

The tracks' own notes hold the detail:

- [r12-world.md](r12-world.md): painted floors, living water, hills and sky,
  pennants, doves, fans.
- [r12-towers.md](r12-towers.md): the new castles, three steps of damage, the
  fall.
- [r12-spells.md](r12-spells.md): every spell, the Comet, the lane shield.
- [r12-hits.md](r12-hits.md): swings, blows, shots, landings, bodies that react.

## What a child sees

- Every arena is a painted place: sun and shade, worn paths, deep water, a
  breeze.
- Bright castles in the team's colour. They crack, get boarded up, and come
  down with roofs tumbling, one ring of dust and a gold crown over the heap.
- Every swing leaves a stroke and every hit has its own burst. Every shot can
  be followed on a phone. Troops lunge, reel and land with weight.
- Spells that burst, freeze, crackle and blow, and get out of the way fast.

## What joining them changed

Each track had drawn its own dust, and some pieces fought each other.

- **One dust.** `VfxPool.dustColor()` is the only colour for dust in the air:
  the floor's own hue with light in it (`airDust`, pool.ts). Snow throws up
  pale blue, sand a sandy cream. Landings, blows, spells, the digger, the lane
  shield, a building breaking up and a falling tower all use it. Big dust is
  one recipe, `dustSkirt()` (spells.ts), and the towers' own ring and cloud are
  gone. Small puffs are three cells of the particle sheet with no ink rim:
  things that burst have ink, things that drift do not.
- **Dust never glows.** Its lit side stays under the bloom line (tested), and
  it dims with the board at night, because it is not lit by the scene. Dust
  crumbles from its rim in: eaten from the middle, a ball could look like a
  little skull.
- **Marks in the floor's colour.** Craters and cracks take the arena's colour
  too, so there is no brown hole in the snow.
- **Whose troop is it?** Frozen troops were white shapes and enraged ones
  pink. Both keep their own colours now, under a cold or a warm light. The
  whirlwind is a thinner veil.
- **A blow lands on the one it strikes.** When the attacker has his back to
  us, the burst sits higher, on the target that shows over his head. It used
  to cover the attacker.
- **Calmer.** Doves cross less often and never set off over a crowded fight.
  The Comet's light is softer. However many fighters are round one body, it
  shows under three bursts a second, and a beaten swarm raises one scuff each.
- **The won crown** is a drawn, inked crown (one quad in place of eighteen
  small meshes), behind whoever stands at the ruin. A beaten troop goes in a
  puff of dust; a building breaks into pieces.

What's new has one line for the round, in both languages, with this edition's
own castle as its picture. It says the rules are the same.

## Numbers

`tools/perf-budget.mjs`, 390x844@2, top level, e372872 -> now, as calls /
triangles / textures. Gates: fight 450 / 850k / 110, empty 220 / 300k.

| | empty battle | 12-card fight |
| --- | --- | --- |
| Classic, phone | 95 / 254,568 / 36 -> 97 / 254,144 / 34 | 175 / 637,816 / 71 -> 175 / 637,502 / 70 |
| Golden Age, phone | 92 / 251,740 / 36 -> 95 / 259,660 / 34 | 184 / 664,592 / 70 -> 187 / 672,822 / 69 |
| Classic, 1440x900 | 101 / 279,660 -> 101 / 277,068 | 179 / 662,872 / 71 -> 178 / 660,032 / 70 |
| Golden Age, 1440x900 | 100 / 269,944 -> 101 / 279,494 | 192 / 682,968 / 70 -> 194 / 692,814 / 69 |
| Classic, lowest level | 67 / 111,359 / 23 -> 66 / 112,319 / 21 | 125 / 213,170 / 58 -> 127 / 214,436 / 57 |
| Golden Age, lowest level | 65 / 109,195 / 23 -> 64 / 113,647 / 21 | 137 / 228,404 / 57 -> 139 / 233,162 / 56 |

All 22 arena looks pass every gate at the top level (fight 172 to 194 calls,
633k to 674k triangles, 69 or 70 textures).

Script, all built files under gzip -9: 801,466 -> 825,463 bytes, **+24.0 kB**
(3%), about the sum of the four tracks. At the lowest level the fight's frame
took 127 ms where it took 143 to 172 before (two runs each, processor slowed
four times, software drawing: a hint, not a promise).

## How it was checked

- The same scenes filmed on a clock stepped by hand, with everything on, in
  both editions: phone, 1024x768 and 1440x900; grass, sand, snow, lava,
  neon, marble, night; the guest's end; top, middle and lowest level; reduced
  motion; a fight with five spells at once.
- **Same battle.** One scripted battle in a build of e372872 and in this one:
  every health number and place the same for 14 seconds.
- **Nothing leaks.** Three battles in one page, each with every spell, the
  enemy's three towers falling and Play again: the second and third start with the same
  geometries, textures and shaders. Changing the graphics level five times and
  losing the graphics context in the middle of a battle both recover.
- **The built game** (shader text is packed only there): every layer on
  screen, both editions, top and lowest level, no shader or page error.
- Tests: 387 files, 5,636 tests, all green; `npx tsc --noEmit` clean; `npm audit`
  finds nothing; `npm run build:all` passes. New ones hold one dust colour
  under the bloom line, dust and earth apart, the tower's dust at its own
  depth, and under three bursts a second on one body.

## What is left

- Everything was judged from software drawing on a server. The feel of the
  hits, the shake and the frame rate need a few minutes on a real phone.
- More shaders compile while an arena loads (r12-spells.md), and floors take
  longer to paint, once per arena (r12-world.md). Neither was timed on a weak
  tablet.
- The Comet's first two frames still light up white things near it (the
  snowman on the Sledge Hill island).
- In a tight pack, small troops' chops overlap.
