# Round 13, track "light": lamps, light in the air, and the look of a film

Branch `r13/light`, from 982a169. Drawing only: `src/game`, `src/net` and
`server` are untouched; no version, tape or balance number moved. The owner's
list, items 4, 5 and 6: every sign and window lit, light you can see in the
air, and a picture that looks like a film.

## What a child sees

- **Every lamp is lit.** Lanterns, windows, tube light and the castles' own
  windows have a small bright core and a soft halo in their own colour. Each
  lights what is round it: the bricks under it, the wall beside it, the edge of
  the court. On a phone, where the side lamps hang out of the picture, their
  light still comes in from both edges.
- **A street that wakes up.** In a night place half of the lamps burn when the
  battle opens, and the rest come on one after another from the far end in the
  first three seconds. In a day arena the same happens as evening falls: homes
  first, then the street.
- **Light in the air.** Soft cones under the lamps, light falling out of
  windows, lit dust that drifts through it. Long low sun between the big trees,
  the workshops, the palms and in the artisans' yard; pale moonlight over the
  night street. A Comet, a Fireball or a Zap throws a short glow upward.
- **Evenings are blue and gold.** Sand, stone and grass turn moonlit, lamps
  stay warm. By day each arena has its own two tones, one for the shade and one
  for the light. Red stays red and blue stays blue.
- **The moon has a face** (grey seas on a pale round), and no longer looks like
  a small sun.
- **A calmer Comet.** The ground shakes a third less, and the health numbers
  stay still while it does.

## How it works, and why

- **One film table** (`look/film.ts`). Exposure, ACES, sRGB and the arena's
  grade are baked into a 24 x 24 x 24 table, read once a pixel by the fused
  final pass; no extra pass. It took the place of the tone-map and grade maths,
  so the pass costs about the same (10.3 against 9.8 ms in software drawing).
  A table can think in OKLab: contrast that never clips, black opened into the
  shade's colour, a soft shoulder, and two chosen tones. Two tables a look, the
  opening's and the evening's, are baked once (about 7 ms each) and mixed in 64
  steps as night falls.
- **Team colours are guarded.** The tones, the moonlight and the white balance
  keep off team red, team blue, the colour-blind pair's orange and skin.
  `film.test.ts` holds every look, opening and evening, plain and Ramadan's:
  no team colour moves more than `TEAM_DRIFT` (0.025 in OKLab; 0.02 is just
  visible side by side). It also holds green health bars, clean white, and that
  no floor gets darker.
- **Lamps are found, not listed** (`arena/lamplight.ts`). `harvestLamps` reads
  the finished set: every clump of glow geometry is one lamp, with its colour,
  size and kind. So nothing that glows is left without its light, whoever built
  it. Lights a set exports as data (`userData.lights`) and the ones builders
  name come first; a clump beside one of those belongs to it.
- **The bloom contract stands.** The threshold is still 0.92 and only a lamp's
  own core crosses it (`lampGlass`). By night the same bloom is a little
  stronger and reaches further (`NIGHT_BLOOM`).
- **A pool shows the floor.** One blend lifts what lies under the pool and lays
  a little of the lamp's colour on it (`LIT_BLEND`), instead of a flat disc.
- **Beams are one draw** (`arena/beams.ts`): a card a beam, turned to the
  camera; no ray marching, no depth read. Over the lanes they drop to 0.3 of
  their strength (`CALM`).
- **Nothing flickers.** A lamp fades up once and breathes by 6 % over four and
  a half seconds or more. Spell glows start at most every 0.45 s. With reduced
  motion lamps burn from the start, nothing breathes or drifts, and spells
  throw no glow.

## By graphics level

| | beams | halos, pools, lamp glass, film table | grain |
| --- | --- | --- | --- |
| L0, L1 | full: haze and lit dust | yes, with bloom | L0 only |
| L2 | plain | yes, halos stronger (no bloom) | no |
| L3, L4 | none | the plain set: no halos on castles or tube light, smaller pools, no small far clouds | no |

New fields on `QualityLevel`: `beams` and `grain`.

## Numbers

Twelve-card fight, 390x844 at twice the pixels, graphics level L0, as today and
now (drawing calls / triangles / textures; the budget is 450 / 850k / 110 in a
fight and 220 / 300k empty):

| | empty | fight, usual cards | fight, newest cards |
| --- | --- | --- | --- |
| Neon street, today | 99 / 249,934 / 41 | 179 / 633,496 / 74 | 264 / 607,058 |
| Neon street, now | 105 / 250,504 / 41 | 183 / 633,522 / 74 | 272 / 609,460 |
| Golden souk, today | 100 / 260,140 / 41 | 193 / 673,376 / 73 | 266 / 646,700 / 72 |
| Golden souk, now | 100 / 260,566 / 41 | 192 / 673,400 / 73 | 265 / 644,970 / 72 |
| Treehouse Woods, today | 100 / 256,196 / 41 | 178 / 639,218 / 74 | |
| Treehouse Woods, now | 101 / 256,290 / 41 | 179 / 639,308 / 74 | |
| Golden courtyard, today | 95 / 259,606 / 41 | 187 / 672,436 / 73 | |
| Golden courtyard, now | 95 / 259,720 / 41 | 189 / 673,090 / 73 | |

Frame time, now against today: both builds in one browser, drawing the same
frame in turn, the middle of the paired ratios (software drawing, a shared and
busy machine: read it to about one per cent):

| | L4 | L3 | L2 | L0 |
| --- | --- | --- | --- | --- |
| Neon street | +1.5 % | +2.2 % | +3.4 % | +2.6 % |
| Golden souk | -0.7 % | +1.4 % | +1.0 % | +2.8 % |
| Treehouse Woods | +1.5 % | | -1.6 % | +2.4 % |
| Allowed | 3 % | 3 % | 8 % | 30 % |

Final pass alone: 9.8 to 10.3 ms. Baking a film table: about 7 ms, two a look.
Finding the lamps: under 1 ms, 26 ms the very first time. Script: 829.4 to
836.9 kB gzip (+7.5 kB). Battle start at a quarter of the speed: no difference
that stands out of the noise (1.4 to 3.5 s now, 1.7 to 4.2 s today).

## How it was checked

- Filmed on a clock stepped by hand, eight rounds of look, change, look again:
  every Classic and Golden Age arena on a phone, the two streets and the sunlit
  arenas on a tablet, dusk at five moments, Ramadan, the guest's end, every
  graphics level, five spells in both streets.
- Three rounds of arenas in one page: the same geometries, textures and shaders
  after each. Twenty-five quality changes and a lost graphics context in a
  battle: no black or stale picture, and the same counts as today's build after
  every step (one shader more).
- Reduced motion in both streets: every lamp lit from the first frame, nothing
  moving.
- Tests: `film.test.ts` (274 cases), `lamplight.test.ts`, and new cases in the
  post, quality, shake, festoon and ornament tests. The ornament guard now
  covers the moon (always full, no side in shadow) and the shape of every halo.

## What is left

- The souk's town is still lit like a town, not like a night street: that is
  the street track's. The lamps there will be found as soon as they are built.
- In a day arena at full night the ground stays pale on purpose (nothing may be
  dark for small children), so lamps stand out less there than in the night
  places.
- The script grew by 7.5 kB, a little over the six a track was given.
- Everything was judged from software drawing on a server. The glow and the
  evening's colours want a look on a real phone, in a dark room and outdoors.
