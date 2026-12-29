# Round 13: a lit street, glowing lamps, castles that gleam

Drawing only: `src/game`, `src/net` and `server` are untouched; no version, tape or balance number moved. This page
replaces the notes of the four tracks the round began with (they stay on their branches, `r13/*`).

A phone held upright comes first. It shows the floor, the castles, the troops, and one band behind the far King, so
that is where the round's beauty went, and everything that clouded the floor came out. Two judges then compared unlabelled
pairs of round 12 and round 13: round 13 won every night picture and lost nearly every day picture, because the new houses
hid the palms, the tents and the windmills, and the drawn bricks and scratches read as speckle. This is what came of it.

## What a child sees

- **By night a lit street stands behind the far King** (Spice Souk, Medina, Marble Run). A phone shows two gaps of it, one
  each side of him, so each gap holds one big thing: a shop with its picture sign on the left; on the right a house with its
  windows lit or, on the Marble Run, a marble run that goes to and fro into a basket. On a tablet the town goes on down both
  sides.
- **By day the place itself stands there, open and bright.** Palms with real leaves round a blue pool, striped tents on a
  green meadow with a kite over them, the sea with sailing boats behind the lighthouse, a turquoise palace gate, a farmhouse
  you can see whole, copper pots, penguins with white fronts. Nothing pokes through the crowd in the far stands any more.
- **Castles gleam.** Every dome and roof carries one clean window of light, like a glazed toy; the stones of the walls have a
  lit top edge and a shaded foot. Helmets, armour and blades reflect a small sky as the troop turns.
- **Lamps, windows and signs glow**, small and warm. In a night place half of them burn as the battle opens and the rest come
  on in the first three seconds; elsewhere they come on one by one as evening falls. The lighthouse has its light.
- **The night sky is blue**, the moon full, with grey seas on its face; warm air round it over the kilns.
- **A calmer Comet**: the ground shakes a third less, and the King's health number stands still while it does.

## What was left out, and why

| Left out | Why |
| --- | --- |
| Puddles, wet floor, mirror (`r13/reflect`) | clutter where children look for troops; a mirrored troop looked like a second one |
| Lamps shining in the river | on an upright phone a few pixels beside the foam |
| Houses behind the far King by day | they hid what makes each place itself |
| Drawn bricks, boards, wear and scratches (a texture of eight sheets), on scenery, castles and armour | speckle at phone size, brick on brick, and cracks were harder to see |
| Cobbles round the day towns, sun rays | noise; hardly seen and a little milky |
| The film colours, cones of light, lit dust, wide halos | a milky veil over the court |

## The court is round 12's

Same frame in both builds, 390x844@2, over the court (0,380 to 780,1420), all 22 arenas, opening and evening:

| Place | Opening: colour strength | darkest 5% | floor edges | Evening: colour strength | darkest 5% | floor edges |
| --- | --- | --- | --- | --- | --- | --- |
| Spice Souk | 46.9 > 46.9 | 47 > 45 | 11.6 > 11.6 | 53.8 > 53.9 | 37 > 36 | 10.3 > 10.3 |
| Medina | 54.5 > 54.5 | 36 > 37 | 9.3 > 9.3 | 59.9 > 59.8 | 29 > 29 | 8.3 > 8.3 |
| Marble Run | 42.8 > 42.3 | 30 > 29 | 5.3 > 5.3 | 48.8 > 48.5 | 25 > 25 | 5.6 > 5.6 |
| Glass Kilns | 68.4 > 68.4 | 18 > 19 | 8.3 > 8.2 | 65.8 > 65.6 | 13 > 13 | 7.3 > 7.3 |
| Golden courtyard | 52.5 > 52.5 | 78 > 77 | 9.0 > 9.0 | 54.7 > 54.8 | 63 > 63 | 8.8 > 8.8 |
| Windmill Gate | 63.2 > 63.1 | 72 > 72 | 6.1 > 6.2 | 65.2 > 65.2 | 59 > 59 | 6.3 > 6.3 |
| Kite Festival | 43.4 > 43.4 | 84 > 83 | 4.8 > 4.7 | 44.7 > 44.5 | 70 > 69 | 5.3 > 5.3 |

Over all 44 pictures colour strength moves by 0.5 of a point at most, and the floor's edges by 1.2 percent. The darkest 5
percent is as dark or darker in 42 of them; in two (Medina and Glass Kilns, opening) it reads one step of 255 lighter, from
the lit windows and lamp posts, too little to see.

## What it costs

| | Round 12 | Round 13 | Gate |
| --- | --- | --- | --- |
| Script, whole game, gzip | 822,751 bytes | 839,634 bytes (+16.5 KB) | +25 KB |
| Frame time, Spice Souk, L0 / L2 / L4 | | -1.2% / -2.5% / -1.6% | +30% / +8% / +3% |
| Frame time, Marble Run, L0 / L2 / L3 / L4 | | -0.3% / +0.8% / -0.2% / 0.0% | +30% / +8% / +3% / +3% |

Twelve-card fight at L0 (gate 450 calls, 850,000 triangles, 110 textures): Spice Souk 195 / 675,130 / 73, Marble Run 187 /
630,266 / 74, Windmill Gate 175 / 634,014 / 74. Empty court (gate 220 calls, 300,000 triangles): 101 / 261,764, 107 / 246,700,
95 / 250,460. The frame times are from software drawing on a server, one frame of each build in turn; no real phone was
measured. Three rounds of arenas, twelve changes of graphics level and a lost picture context in both editions: the counts
settle, everything comes back, and the browser's messages are round 12's.

## How it works

- `arena/street.ts`: the street from a seed and a recipe, two draws (walls with their light painted in; lit cards).
  `farStreet` is the band behind the far King, `sideStreet` a long side, `village` the houses in the Classic woods.
  `streetAtlas.ts` paints the one sheet they share. `ArenaLook.street = { night, far }`.
- `arena/kits.ts`: the set behind the far King by day. `Kit.clearStands` leaves out what would stand among the crowd.
- `views/towerCraft.ts`: `paintStone` (the walls' sheet), `glazeAt` (where the light lies on a roof: a point's UV is its place
  in that window, so it costs one line of shader and nothing moves).
- `look/metal.ts`: the drawn sky on steel and brass, at L0 to L2 (`metal` in quality.ts); below, the shaders are the old ones.
  Which of the two a page builds is settled as a battle starts (`Battle3D.reset`), so Auto's one try a level up, from L3 to
  L2, builds nothing in the middle of a fight: the shine comes with the next battle.
- `arena/lamplight.ts`: lamp glass, `harvestLamps` (finds every lamp in the finished set), `eveningAt` (which burn now),
  `dayGlass` (an unlit lamp is never duller than it was). `lightPools.ts`: pools at the rim, halos, castle windows.
- `arena/beams.ts`: a few slender rays of moonlight over the night streets, at L0 and L1. `offCourtGlsl` keeps all of it off
  the court.
- Nothing flickers: a lamp fades up once and breathes by 6 percent over 4.5 seconds or more, signs by 14 percent in 5
  seconds. With reduced motion the street, signs, lamps and moon stand still (round 12's drifting sparks still drift).

**What's new** has one line for the round, "Lights on!" (`nightstreet` in `ui/whatsNew.ts`), over a small drawn street.

## Guards

`street.test.ts` (at most 6 draws and 20,000 triangles; nothing on the court or in the river; no light, wall or roof like a
team's colour; a far street by night only; no two bars, hooks or washing lines of a Golden Age street stand across each
other; houses the low levels leave out take their lamps with them), `lamplight.test.ts` (nothing lies over the court; rays only in night places),
`metal.test.ts` (what shines and what never does; the old shader at the lowest levels; a step down or up in a fight builds
nothing), `battleWiring.test.ts` (the lamps' evening, reduced motion, the guest's side, the rays' levels, warm shaders),
`shake.test.ts` and `fx.test.ts` (the King's number stands still; the Comet's calmer kick),
`ornaments.test.ts` (a full moon, plain round halos, the street's sheet, stones laid in bond: no star, no cross, nothing
written), `arena.test.ts` (each kit's triangle budget).

## What is left

- A crowd of blue troops right in front of the blue King's roofs still runs together, and the number plates still lie over the
  fronts of the near castles. Both are as in round 12.
- On the Marble Run the bridge gates cover the heads of troops that walk under them, as in round 12.
- On an upright phone the badges and the clock hide much of the far band, so the street is seen best on a tablet.
- In Glass Kilns, the frozen places and the woods little is new beyond the castles, lamps and sky.
