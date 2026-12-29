# Round 13, track "reflect": a floor like a mirror after rain

Branch `r13/reflect`, from 982a169. Drawing only: nothing in `src/game`,
`src/net` or `server` changed, and no version, tape or balance number.

## What a child sees

- **The two night streets are wet.** In the Spice Souk and the Marble Run the
  rain has just stopped. Puddles lie on the paving, and in them stand the
  King's castle upside down, the troops who walk past, and the lamps. The big
  puddle is in front of the far King, for either player.
- **Lamplight runs down the stones.** Every lamp, lit window and door, and every
  garland of lights over the street, leaves a long soft streak on the wet
  paving. Round the puddles the stone is damp and deep in colour; further off it
  has dried pale. Each brick catches the light a little its own way.
- **After the rain, not in it.** Now and then a drop falls from a lamp at the
  edge, and a ring opens in a puddle. No rain falls over the fight.
- **The river shows the lamps too**, and in every arena with water or ice the
  bridges, the island and the banks.
- **Ice and marble shine.** The penguins' ice, the high peaks' slate, the
  palaces' marble and the medina's tiles hold a faint picture of the castles and
  the troops on them.
- When a tower cracks or falls, so does its picture.

## How it works, and why so

**The mirror is a map of the floor, not of the screen** (`arena/mirror.ts`). Our
camera is orthographic and never turns in a battle; it only slides (the shake)
and zooms (the final blow). So the ray that bounces off the floor has the same
direction everywhere, and what a spot of floor mirrors never depends on the
camera. Everything that stands still can be mirrored once and kept, like the
shadow map. That is what makes a true reflection affordable:

| map | what | when it is drawn |
| --- | --- | --- |
| still | towers, bridges, lamps, stands, the far band | when a tower changes, or night has come on by 4% (then five times a second while a tower falls) |
| glow | the same, dragged out toward the viewer, and a streak under every light | with the still map |
| live | troops near a puddle, without ink; shots in flight | every frame at L0, every other at L1 |

- **No jitter.** The shake and the last-blow zoom move the floor and its picture
  as one. The guest's view turns the map; tests hold both ends.
- **A little lower than the truth.** A true mirror under our steep camera shows
  soles and the undersides of roofs. `SLOPE` (1.2 instead of 0.87) looks a bit
  lower: walls, windows and faces show, and reflections are longer, as wet
  ground draws them anyway. Feet still meet feet.
- **Garlands.** The camera looks down so steeply that most puddles would show
  only empty sky. So strings of lights "hang" over the street, above the frame:
  they are drawn in the water and on the stones only, never over a lane.
- **Water the colour of glass, not of a team.** First it was a clear blue and
  read as the player's marks, then it was shaded and read as boulders. It is flat
  dark slate now, with a bright rim on its far side. A test holds it away from
  both team colours. In a reflection colours are 30% quieter, so a red tower's
  picture is no spell mark.
- **Calm under the fight.** Lanes are 60% drier, the middle of the court 25%.
  Puddles only touch the lanes' edges, and bridge heads are dry (tested).
- **Nobody plays in the dark.** What damp takes from the stone, dry stone and
  lamplight give back: the open court's mean brightness on screen went from 100
  to 115 in the souk and from 142 to 134 in the Marble Run (of 255).
- **No new shader sets.** The mirror draws with the battle's own programs: same
  target type, and the lights are in its layers. The levels switch through
  uniforms, so stepping down builds nothing.
- **One paving, one shore.** `puddles.ts` is the layout; the painted floor and the
  shader both read it. Water stands in the joints first, because the shader reads
  how far a stone rises out of its own paint.

## Quality levels (`QualityLevel.mirror`)

| | L0 `full` | L1 `half` | L2 `glow` | L3, L4 `paint` |
| --- | --- | --- | --- | --- |
| Puddles with sky, lamps, streaks | yes | yes | yes | painted into the floor |
| Castles and bridges in the water, marble, ice | yes | smaller | no | a painted hint of the castle |
| Troops in the water | every frame | every other frame | no | no |

## Numbers

`tools/perf-budget.mjs`, 390x844@2, top level, 982a169 -> now, as calls /
triangles / textures. Gates: fight 450 / 850k / 110, empty 220 / 300k; every
run passed.

| | empty battle | 12-card fight |
| --- | --- | --- |
| Spice Souk | 100 / 260,140 / 41 -> 100 / 260,140 / 46 | 192 / 672,966 / 73 -> 195 / 684,316 / 78 |
| Marble Run | 99 / 249,934 / 41 -> 99 / 249,934 / 46 | 178 / 633,358 / 74 -> 189 / 665,194 / 79 |
| Palace (day, marble) | 95 / 260,114 / 41 -> 95 / 260,114 / 44 | 188 / 673,346 / 73 -> 204 / 710,503 / 76 |
| Penguins' bay (day, ice) | 96 / 264,886 / 41 -> 96 / 264,886 / 44 | 174 / 647,900 / 74 -> 187 / 692,404 / 77 |
| Moonlit Medina | 100 / 259,448 / 44 | 211 / 710,611 / 76 |
| Windmill Gate (day, river only) | 95 / 250,248 / 43 | 175 / 633,802 / 76 |

The live mirror may add at most 45,000 triangles and 16 draws, whatever stands
in the water (`LIVE_TRIANGLES`, `LIVE_DRAWS`, tested): the troops nearest to a
puddle come first. L2 to L4 draw exactly as many calls and triangles as before.

FRAMES_HERE

Script: 829,319 -> SIZE_HERE bytes, all built files, gzip -9.

## How it was checked

- Filmed on a clock stepped by hand, in both editions, phone (390x844@2) and
  tablet (1024x768@1.5), seventeen rounds: a calm board, a crowded fight,
  spells over puddles, a falling tower, the guest's end, L0, L1, L2, L4. Before
  and after pictures use the same scene and frame.
- Seven arena changes in a row, ten changes of level and a lost graphics context
  in one page: textures, geometries and shaders come back to the same numbers.
  This found one slip: a new arena has no shadow map for a frame, and drawing
  the mirror then upset the graphics driver. It waits now (tested).
- The built game, where shader text is packed: both editions, L0 and L2, no
  shader or page error.
- New tests: `arena/mirror.test.ts` (geometry from both ends, where water may lie,
  what is drawn when, budgets, stepping down, reduced motion), the painted
  puddles in `arena.test.ts`, and in `ui/ornaments.test.ts` a guard that no
  puddle is a crescent. The tests that measure a court's own value now measure
  its stone, clear of the puddles.

## What is left

- Until the street track is merged, the far band behind the King has few lights,
  so the far stones are quieter than they will be. The mirror reads
  `arenaGroup.userData.lights` ({ x, y, z, color, size, kind }) as soon as it is
  there, and takes those lights to turn with the stands for the guest. (Tried in
  a scratch merge with that track: its windows and signs run down the far stones
  as they should; many of them at once level off instead of washing out.)
- Outside the court (tablets) the ground is only damp: lamplight lies on it, but
  it has no puddles or paving of its own.
- On the home screen's little arena the mirror does not follow its slow sway.
- A shot shows in puddles as itself; the light of a spell's blast does not.
- Everything was judged from software drawing on a server. A few minutes on a
  real phone are needed for the shimmer of the ripples and the frame rate.
