# Round 13: a lit street, glowing lamps, castles that gleam

Drawing only: `src/game`, `src/net` and `server` are untouched; no version, tape or balance number moved. This page
replaces the notes of the four tracks the round began with (they stay on their branches, `r13/*`).

The owner plays on a phone held upright. It shows the floor, the castles, the troops, and one band behind the far King, so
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

NUMBERS_COURT

## What it costs

NUMBERS_COST

## How it works

- `arena/street.ts`: the street from a seed and a recipe, two draws (walls with their light painted in; lit cards).
  `farStreet` is the band behind the far King, `sideStreet` a long side, `village` the houses in the Classic woods.
  `streetAtlas.ts` paints the one sheet they share. `ArenaLook.street = { night, far }`.
- `arena/kits.ts`: the set behind the far King by day. `Kit.clearStands` leaves out what would stand among the crowd.
- `views/towerCraft.ts`: `paintStone` (the walls' sheet), `glazeAt` (where the light lies on a roof: a point's UV is its place
  in that window, so it costs one line of shader and nothing moves).
- `look/metal.ts`: the drawn sky on steel and brass, at L0 to L2 (`metal` in quality.ts); below, the shaders are the old ones.
- `arena/lamplight.ts`: lamp glass, `harvestLamps` (finds every lamp in the finished set), `eveningAt` (which burn now),
  `dayGlass` (an unlit lamp is never duller than it was). `lightPools.ts`: pools at the rim, halos, castle windows.
- `arena/beams.ts`: a few slender rays of moonlight over the night streets, at L0 and L1. `offCourtGlsl` keeps all of it off
  the court.
- Nothing flickers: a lamp fades up once and breathes by 6 percent over 4.5 seconds or more, signs by 14 percent in 5
  seconds. With reduced motion everything stands still.

## Guards

`street.test.ts` (at most 6 draws and 20,000 triangles; nothing on the court or in the river; no light, wall or roof like a
team's colour; a far street by night only), `lamplight.test.ts` (nothing lies over the court; rays only in night places),
`metal.test.ts` (what shines and what never does; the old shader at the lowest levels; a step down builds nothing),
`ornaments.test.ts` (a full moon, plain round halos, the street's sheet, stones laid in bond: no star, no cross, nothing
written), `arena.test.ts` (each kit's triangle budget).

## What is left

LEFT
