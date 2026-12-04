# Round 7: Golden floors (S02, floor part)

Branch `r7/golden-floors`, on 81b23b6. The troop half of S02 (a team piece
in the top third of every Golden troop, the thicker team circle rim, the
squint sheet) is another track's.

## What changed for children

- Every Golden Age court is a step darker. The day courts painted 0.62-0.63
  luma and showed 173-184 of 255 on a phone; now they paint 0.53-0.55 and
  show 145-158 (median of the audit's patch between the near towers,
  390x844, top graphics level), inside the 108-170 most Classic floors
  show. The night courts (souk, copper, medina) went from 0.50-0.51 to
  0.44 (on screen 117, 94, 103 to 91, 77, 82), so they stay about 30%
  darker than the day ones. Cream robes and white turbans now stand off
  the floor instead of melting into it.
- Every court has its own hue, so climbing one arena always changes the
  floor. Up the trophy ladder:

  | Arena | Look | Court | Plaster (was) | Painted luma (was) |
  | --- | --- | --- | --- | --- |
  | 1 Training Ground | courtyard | honey sandstone | #9e8a5d (#b7a17c) | 0.533 (0.625) |
  | 2 | oasis | green tile | #7f9266 (#aea380) | 0.534 (0.626) |
  | 3 | dunes | terracotta | #a6836b (#c19c6b) | 0.532 (0.624) |
  | 4 (night) | souk | aubergine | #88687c (#a27e66) | 0.437 (0.514) |
  | 5 (night) | copper | copper brown | #936c45 (#9c7d59) | 0.440 (0.500) |
  | 6 | andalus | warm stone | #978a7d (#aba18a) | 0.540 (0.624) |
  | 7 | artisans | olive wood | #8f8f5b (#b9a179) | 0.534 (0.626) |
  | 8 | alhambra | rose | #a48489 (#b49c8b) | 0.545 (0.627) |
  | 9 | atlas | slate | #878b94 (#97a2af) | 0.539 (0.624) |
  | 10 | ghouta | mauve | #a7819c (#b19d93) | 0.543 (0.626) |
  | 11 (night) | medina | indigo tile | #746b94 (#857d9a) | 0.440 (0.507) |

  The colours are our own, picked from plaster and glazed-tile tones. The
  zellige border bands keep their per-look star and diamond tiles and the
  gold strapwork (their ivory ground and the rosette inlay are mixed from
  the court colour, so they follow it); domes and towers are unchanged.
- The lanes went down with the courts (about 15% darker sand) so they still
  read as paths, about 0.1 darker than the court. The Atlas lanes are
  trodden slate now instead of white snow: white lanes were the palest
  thing on any Golden board. The medina keeps its moonlit pale lanes.
- The town outside the court does not change: the houses keep their sandy
  limewash (each look now carries its own `town` tones, the old court
  plaster and lane sand).
- Nothing else moves: no battle rule, number, word or stored key changed.

## Why these hues

- Neighbours on the ladder must differ: every neighbouring pair is at least
  13.9 apart (CIEDE2000), and no two courts anywhere are closer than 6.6
  (oasis and artisans, arenas 2 and 7).
- The red team, your blue and the colour-blind pair must stay readable. The
  rule: no court may be less clear of a team colour than the weakest court
  already was at 81b23b6. The weakest then: red 21.9 (souk), your blue 27.9
  (medina, with its tuned blue), colour-blind orange 16.7 (dunes), and seen
  with protan, deutan or tritan vision, orange 11.6 (dunes) and blue 18.5
  (medina). Every new court meets all five. This ruled out a strong
  terracotta (red sat too close), a blue-green tile (the colour-blind blue
  vanished for tritan eyes) and a strong rose; it is why the slate is
  greyer and the green leans yellow.
- Calm floor, loud actors: the night grade lifts saturation a lot, so the
  night courts (aubergine, indigo) are kept at low saturation.

## How it was checked

- Tests (all pinned to the new values):
  - `src/render3d/scene/arena/arena.test.ts`: the floor-brightness test
    caps Golden courts at 0.56 by day and 0.46 by night (the 0.65 cap
    still holds for all 22 looks); a new test pins each court's painted
    luma (to 0.005) and hue family, that neighbouring arenas differ (>= 12)
    and no two courts look alike (>= 6); the town palette ignores the
    court's colours.
  - `src/render3d/teamColors.test.ts`: every court keeps red, your blue,
    the colour-blind orange and blue (and those two seen with each colour
    deficiency) at least as clear as the weakest court was before (the
    "before" is computed from the old plaster the towns still wear), and
    the S01 tuned blues sit on exactly the slate and indigo courts.
  - Unchanged and green: the night-floor test (3/4 as bright at night),
    the night courts 30% darker, the deploy overlay rules (ink stripes on
    every court, night hairlines on souk, copper and medina only, the lit
    pocket lighter than every court), the rosette inlay, fx dust and scorch.
  - Mutation: putting the old pale courtyard back fails the cap and the pin;
    a red alhambra (#b04048) fails the team-colour test, the night gap and
    the pin.
- Before and after pictures of all 11 Golden arenas at 390x844 on a hook
  build (81b23b6 and this branch), with troops of both sides staged by the
  same script, in the default and the colour-blind palette. Looked at by
  eye: red rings, blue rings, cream turbans, pink veils, the orange and blue
  colour-blind rings, the placement map and spells all read on every court.
- Browser checks on the shipped build (no test hook, seeded player, real
  touch on phones and tablets, a mouse at 1440x900), each a bot battle in
  a chosen court: hold a troop (placement map up), drop it, cast a
  Fireball. Golden Age: courtyard, oasis and andalus at 390x844; dunes and
  medina (colour-blind palette) at 320x640; souk, copper and artisans in
  the colour-blind palette at 390x844; alhambra on a portrait tablet
  (820x1180); atlas on a landscape tablet (1024x768); ghouta at 1440x900
  with a mouse. Classic: meadow at 390x844, royal and jungle at
  1440x900 (unchanged, as expected). No console errors. The placement
  map's ink stripes and lit pocket, the damage numbers and the spell
  flash read on every court.
- perf:budget (draw calls and triangles do not depend on a floor colour,
  so the numbers match 81b23b6 within the usual one or two calls of
  ambient wobble). Matrix, empty / 12-card fight:

  | Level | View | Edition | 81b23b6 calls, tris | this branch calls, tris |
  | --- | --- | --- | --- | --- |
  | top | 390x844@2 | Classic | 96 / 174, 251,210 / 634,258 | 96 / 174, 251,210 / 634,184 |
  | top | 1440x900@1 | Classic | 102 / 178, 276,302 / 659,322 | 102 / 178, 276,302 / 659,318 |
  | top | 390x844@2 | Golden | 105 / 196, 254,582 / 655,834 | 105 / 195, 254,582 / 655,706 |
  | top | 1440x900@1 | Golden | 111 / 202, 272,762 / 674,018 | 111 / 202, 272,762 / 674,010 |
  | lowest | 390x844@2 | Classic | 65 / 127, 107,053 / 208,978 | 65 / 126, 107,053 / 208,874 |
  | lowest | 1440x900@1 | Classic | 69 / 130, 127,597 / 229,566 | 69 / 128, 127,597 / 229,394 |
  | lowest | 390x844@2 | Golden | 74 / 147, 110,173 / 225,672 | 74 / 147, 110,173 / 225,672 |
  | lowest | 1440x900@1 | Golden | 76 / 150, 113,241 / 228,844 | 76 / 149, 113,241 / 228,740 |

  The other ten Golden courts, one by one at 390x844@2 (empty calls /
  tris, fight calls / tris):

  | Court | Top level | Lowest level |
  | --- | --- | --- |
  | oasis | 105 / 250,570, 195 / 651,694 | 72 / 106,137, 147 / 221,660 |
  | dunes | 103 / 250,754, 196 / 652,026 | 72 / 106,345, 149 / 222,040 |
  | souk | 110 / 254,744, 202 / 655,892 | 79 / 110,335, 154 / 225,858 |
  | copper | 110 / 253,566, 201 / 654,834 | 79 / 107,717, 152 / 223,216 |
  | andalus | 103 / 254,320, 196 / 655,588 | 72 / 109,911, 148 / 225,536 |
  | artisans | 102 / 254,456, 194 / 655,600 | 71 / 110,047, 147 / 225,674 |
  | alhambra | 105 / 254,344, 195 / 655,468 | 72 / 109,911, 147 / 225,434 |
  | atlas | 103 / 261,928, 195 / 663,068 | 72 / 111,759, 147 / 227,280 |
  | ghouta | 105 / 255,508, 196 / 656,764 | 72 / 108,555, 149 / 224,250 |
  | medina | 114 / 254,768, 205 / 656,024 | 81 / 110,335, 156 / 225,858 |

  Spot check against 81b23b6 at the top level: atlas 103 / 261,928,
  197 / 663,272 and medina 112 / 254,744, 205 / 656,024 (the same within
  the wobble). Every run within every gate (the atlas empty board was
  already over the 260k target before, under the 300k gate).
- Shipped bundle: JavaScript 1,958,585 bytes (+670 against 81b23b6),
  614,762 gzipped (+210), the town tones; dist 3,259,135 bytes (+670).

## Hand-off for the Ramadan and Eid track (dusk sky, lantern strings)

Where each Golden look lives:

- Look data: `src/render3d/arenaLooks.ts`, `ISLAMIC_LOOKS` (the souk is
  `ARABIC_LOOK`, the shared base every other look spreads from).
  - Floor: `look.islamic` (`plaster` court, `lane`, `laneWear`, `star`,
    `diamond`, `strap`, `emblem`); `look.islamic.town` is the town's own
    sand. Painted by `paintIslamic` in `scene/arena/groundPaint.ts`
    (flagstones, zellige bands, lanes), tower aprons from the plaster in
    `groundPainter.paint`, the rosette inlay `makeRosetteEmblem` in
    `scene/arena/build.ts`. The floor is cached per look id
    (`groundImage`, 4 entries): a festive floor would need its own key.
  - Sky: `sky`, `skyTop`, `skyHorizon`, `nightSky`, `fogNear`, `fogFar`,
    `nightPools`. Drawn by `scene/sky.ts` (`applyLookSky`, `gradeSky`:
    the dome lerps `skyTop`/`skyHorizon` toward `nightSky` as the match's
    day phase runs) and the far band in `scene/arena/backdrop.ts`.
    `?sky=0..1` pins the day phase for pictures.
  - Light: `hemiSky`, `hemiGround`, `hemiIntensity`, `sun`, `fill`,
    `grade`. The rig is `rigAt` / `buildLights` in `scene/sky.ts`
    (`NIGHT_RIG`, `NIGHT_NATIVE_LIGHT` for the night-native looks); the
    tests in `arena.test.ts` hold the board to 3/4 of its day brightness
    at full night, so a dusk sky must not darken the court further.
  - Lanterns: `lanterns` (colours) and `torch` (bridge lamps).
    `decorate` in `scene/arena/build.ts` hangs the string lights round
    the field (`FestoonCurve`, `LANTERN_X`, `END_STRING_Y`,
    `applyEndStrings`); the town's street lanterns are `streetLantern` in
    `scene/arena/golden.ts` (glow mesh per side, dressing tier "outer",
    hidden below graphics level 2); the light pools under lamps are
    `scene/arena/lightPools.ts` (`poolIntensity`, `NIGHT_NATIVE_FLOOR`);
    the bridge lamps' point lights are in `buildLights`.
- Whatever is hung must stay off the field (arena.test.ts "keeps every
  prop off the field") and carry no crescent, star, writing or religious
  mark (the ornament guard test).

## Open

- The troop half of S02 (top-third team piece, thicker team circle rim,
  squint sheet) is the troops track's.
- Classic green floors (meadow, jungle) have the same colour-blind orange
  weakness the Golden green would have had (orange and green look alike to
  deutan eyes); not touched here.

## Golden Age looks to check (family's native reader)

No Arabic words changed. Looks worth a glance:

- Do the eleven court colours feel right for their places (honey
  sandstone courtyard, green tile oasis, terracotta dunes, aubergine souk
  at night, copper citadel, warm stone Andalusian garden, olive-wood
  artisans' house, rose palace, slate snow peaks, mauve orchards, indigo
  moonlit medina)?
- The souk's aubergine and the medina's indigo floors at night: calm
  enough?
- The Atlas lanes are grey trodden paths now, not white snow.
