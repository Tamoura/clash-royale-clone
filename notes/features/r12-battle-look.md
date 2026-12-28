# Round 12: battles that look alive

The owner asked to make the game look better in play. Four tracks redrew
battles, this round joined them, and three reviews (art, child safety,
engineering) were worked through at the end. Drawing only: `src/game`, `src/net` and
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
- Every swing leaves a light stroke in its side's colour and every hit has its
  own burst. Every shot can be followed on a phone. Troops lunge, reel and land
  with weight.
- Spells that burst, freeze, crackle and blow, and get out of the way fast.
  Little troops a big spell beats are tossed up and go in a puff.
- A beaten tower looks beaten: grey, open, its flag torn and leaning.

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

## What the reviews changed

- **Things keep their shape.** A Zap's bolt could draw its dark edge over its
  bright core when the particle ring came round. Layered things now ask for
  their places in one piece (`Ring.reserve`, `VfxPool.layered`).
- **Flashes stay under three a second.** Four Zaps in 0.7 seconds made half of
  the board blink. The screen flash has a gap of 0.5 s, and a body's own flash
  is counted on the drawing clock: 46% of the board (Golden Age 70%) is now
  0.5% (1%).
- **Swings are light.** The strokes hid small fighters. They are thin, clear
  and in the side's colour, wide at the tail and nothing at the blade.
- **Spells clear their own mess.** Arrows that stood on beaten troops go with
  them. The Heal sends hearts only from troops it helps. The Rage is violet
  tongues on the ground round troops in their own colours. The Tornado's far
  side is behind every body: the troop at the back was two thirds covered for a
  second, now under a third after the first moment, then a tenth.
- **Numbers never run together.** They stand side by side, and no digit is
  drawn under 7 screen pixels high.
- **A fallen tower's heap reads as a heap**, not as a small tower: grey stone,
  dull team colour, a torn flag. One shake per fall, not one per part.
- **Birds** fly along the side of the field, off the lanes, with no shadows.
- **Floors**: emblems are printed into the ground, not laid on top. Blown sand
  and snow stay along the walls; the middle, where troops walk, is swept.
- **Less of a stutter the first time a spell is played.** Shaders were compiled
  for the screen, but a battle draws into the composer's own target, which needs
  another set. `warmShaders` (scene/post.ts) compiles the right ones as the
  battle starts, so a spell builds none (the live game built 1 to 4). That was
  not enough: a driver finishes a shader at its first draw. So `drawHiddenOnce`
  draws everything the battle hides once, into one pixel no one sees. First
  Fireball, lowest level, processor slowed 4 times: 159 ms live, 387 ms with the
  shaders only compiled, 198 ms now (a calm frame is 69 ms). It costs about a
  quarter of a second at the start of a battle, on the same slowed processor.
- **Floors are painted faster.** The slow noise is sampled on a coarse grid and
  read a row at a time.

## The last check before publishing

Two fresh checks went over the finished round: one staged every reviewer's case
again, one played the built game (friend games between this version and the
live one, team play, Watch again, a save from the live game, offline).
Everything worked. Three small things were put right:

- the first-spell stutter above;
- **no crescents in the Golden Age**: a spinner's stroke came to a point at both
  ends for a frame or two. Curved strokes there keep a broad tail of loose
  bristles (`OPEN`, fx/ribbons.ts);
- an old slip, not from this round: on a small phone with big text, "Next tower
  wins!" stayed on screen in the battle after an overtime battle.

## Numbers

`tools/perf-budget.mjs`, 390x844@2, top level, e372872 -> now, as calls /
triangles / textures. Gates: fight 450 / 850k / 110, empty 220 / 300k.

| | empty battle | 12-card fight |
| --- | --- | --- |
| Classic, phone | 95 / 254,568 / 36 -> 97 / 254,070 / 34 | 175 / 637,816 / 71 -> 177 / 637,624 / 70 |
| Golden Age, phone | 92 / 251,740 / 36 -> 95 / 259,606 / 34 | 184 / 664,592 / 70 -> 189 / 672,976 / 69 |
| Classic, 1440x900 | 101 / 279,660 -> 101 / 276,994 | 179 / 662,872 / 71 -> 181 / 660,556 / 70 |
| Golden Age, 1440x900 | 100 / 269,944 -> 101 / 279,440 | 192 / 682,968 / 70 -> 195 / 692,810 / 69 |
| Classic, lowest level | 67 / 111,359 / 23 -> 67 / 112,319 / 21 | 125 / 213,170 / 58 -> 128 / 214,436 / 57 |
| Golden Age, lowest level | 65 / 109,195 / 23 -> 65 / 113,647 / 21 | 137 / 228,404 / 57 -> 140 / 233,160 / 56 |

All 22 arena looks pass every gate at the top level (fight 173 to 195 calls,
633k to 674k triangles, 69 or 70 textures).

| | e372872 | before the reviews | now |
| --- | --- | --- | --- |
| Script, all built files, gzip -9 | 801,466 | 825,492 | **829,102** (+27.6 kB, 3.4%) |
| Battle button to first picture, Classic (processor slowed 4 times) | 7.5 s | 8.3 s | 7.5 s |
| The same, Golden Age | 7.4 s | 9.0 s | 7.6 s |
| Painting a floor, mean, Classic | 173 ms | 323 ms | 189 ms |
| The same, Golden Age | 133 ms | 389 ms | 182 ms |

Times are from software drawing on a server: a hint, not a promise.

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
- Tests: 388 files, 5,654 tests, all green; `npx tsc --noEmit` clean; `npm audit`
  finds nothing; `npm run build:all` passes and the relay is byte for byte the
  one that is live. New ones hold one dust colour under the bloom line, dust and
  earth apart, the tower's dust at its own depth, and under three bursts a
  second on one body. `scene/battleWiring.test.ts` plays the reviews' cases
  through the same doors a battle uses; twelve of those behaviours were broken
  on purpose in a copy, and all twelve were noticed.
- After the reviews' fixes everything was filmed again: seven Classic and six
  Golden Age arenas, phone and tablet, the guest's end, the lowest level,
  reduced motion, and the live game beside it frame for frame.

## What is left

- In the heaviest seconds the camera's shake makes the detailed floors shimmer
  at a very fine scale, a little more than before. It is movement, not
  flashing, and reduced motion takes it away. A calmer Comet shake is worth a
  try next time.
- Everything was judged from software drawing on a server. The feel of the
  hits, the shake and the frame rate need a few minutes on a real phone.
- The download is 27.6 kB bigger (3.4%), most of it from the four tracks.
- The Comet hides a friend standing right under it for about 0.27 seconds, a
  hair over our own quarter second. It does no harm to friends.
- The Tornado covers about half of the troop at its back in its first moments.
- The smallest number on a phone has digits 7 pixels high. At 8, small and big
  hits looked the same size.
- Frozen troops in silver armour are pale blue all over: ice on silver has no
  other colour to keep. The ring under their feet tells the side.
- In a tight pack, small troops' strokes overlap.
- The Comet's first two frames still light up white things near it (the
  snowman on the Sledge Hill island).
- Golden Age floors take about 50 ms longer to paint than before the round,
  once per arena.
- After the graphics level steps down, the old level's shaders stay in memory
  until the page is closed.
