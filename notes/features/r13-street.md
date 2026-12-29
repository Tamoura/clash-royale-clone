# Round 13, track "street": a whole street made from code

The Golden Age Spice Souk (look `souk`) and the Classic Marble Run (look
`neon`) stood on bare dark ground. Now both stand in a lit evening street, and
every other arena has houses worth looking at round its court. Drawing only:
nothing in `src/game`, `src/net` or `server` changed.

## What a child sees

- **The souk by night.** Plastered and striped-stone houses wall to wall:
  shops under striped awnings, netted windows with somebody at home (a cat, a
  plant, a friend who waves), wooden bays, balconies, flat roofs with rugs,
  washing, pots and domes, brass lamps, a cart, neighbours out in twos and
  threes, a boat with a lamp on the canal. A gate and a wind tower rise behind
  the far King.
- **The Marble Run by night.** A toy town of brick and painted boards, tiled
  roofs, dormers, chimneys, shop fronts with a row of bulbs and a clock tower.
  Marble runs wind down between the roofs and glass marbles roll along them;
  one crosses the street under the clock and zigzags down a house front beside
  the far King, where a phone shows it.
- **Signs are pictures**: a loaf, a fish, a kite, a lamp, a shoe, a teapot, a
  bowl of spices (or a cake), a jar (or a marble). Nothing is written.
- **Behind the far King in every arena.** That band is what a phone held upright shows. Where no whole street runs there,
  two or three bright houses and shops stand between the set's own landmarks (`FAR_HOUSES`), and roofs look over the
  stands' awnings. Not in the marsh, which keeps its huts on stilts.
- **By day too.** All eleven Golden Age arenas have their own town down the
  sides (sand, copper, snow roofs...). The Pebble Lighthouse is a harbour town
  and the Kite Festival has streets. The other Classic arenas keep their woods,
  with the same houses in the clearings.

## How it is made

- `scene/arena/street.ts` lays it out from a seed and a recipe
  (`streetRecipe(look)`). `scene/arena/streetAtlas.ts` paints one 512 x 576
  sheet per edition, once, shared by every street.
- **The camera decides the plan.** It stands in the south and looks steeply
  down, so a house front that faced the court from the side would be a line on
  the screen. Every house faces south; the long sides hold rows of houses one
  behind the other, each with its own bit of street between a roof and the next
  door.
- **House by house.** Each house's windows, shop, lamps and their wash come on at one moment of the evening (`home` in the
  cards' shader), on the clock every lamp shares (`lamplight.ts`). By day the panes are pale.
- **Two draws a street.** The walls are one merged mesh; the lights (windows,
  shops, signs, lamps, and the glow they lay on wall and wet ground) are one
  set of instanced cards. Each card has its glow colour and its switch in one
  attribute, `iGlow` = r, g, b, on.
- **Painted light.** All light on the walls is in the vertices: warm at the
  doors, cool at the roofs, times what the arena's own light rig gives a front
  and a roof (`rigLight`). A pixel costs one texture read, not a toon shader
  with four lamps. The walls still follow the living sky: `updateStreets`
  tints them by how the rig has changed since the start.
- `ArenaLook.street = { night, far }` says which looks have one: `far` puts it
  behind the far King too, `night` lights it from the first second.

## Choices, and why

- The old souk houses stood scattered and mostly showed their roofs. Rows with
  a fixed pitch show the doors, shops and signs.
- The stands' striped pavilions are left out where a street stands: they were
  in the same place as the houses. The stands, crowd, banners and rails stay.
- The apron (the ground round the souk) went from brown to a dusky plum. The
  court itself is untouched.
- The glow stays off team colours: no red and no blue in any sign, window,
  wall or roof (tested against both teams). The loudest colours on the board
  are still the teams'.
- Signs breathe once in 5 seconds, by 14%. A marble takes 26 seconds to roll
  down. With reduced motion everything stands still.
- The old scattered town (`house`, `townLots`), the palace gate kit, the old
  marble kit and the Classic cottages and stalls are gone; the street's houses
  took their place.

## Graphics levels

L0 to L2 draw everything. L3 and L4 keep every house, window and sign and leave
out only the light washed over walls and ground. The far ground and the apron
are now drawn after what stands on them, so what is covered is never shaded:
that paid for the street.

## Numbers

One frame at the top level, phone 390x844@2 (`tools/perf-budget.mjs`), as
draw calls / triangles / textures, before -> after:

| Arena | Empty court | 12-card fight |
| --- | --- | --- |
| Golden, Spice Souk | 100 / 260,140 / 41 -> 101 / 262,218 / 42 | 194 / 673,518 / 73 -> 193 / 675,044 / 74 |
| Classic, Marble Run | 99 / 249,934 / 41 -> 104 / 247,048 / 42 | 179 / 633,500 / 74 -> 184 / 630,598 / 75 |
| Golden day arena (`training-camp`) | 95 / 259,606 / 41 -> 96 / 261,086 / 42 | 187 / 672,440 / 73 -> 188 / 673,916 / 74 |
| Classic day arena (`legendary-peak`) | 98 / 257,610 / 41 -> 98 / 251,754 / 42 | 177 / 641,034 / 74 -> 176 / 634,772 / 75 |

At 1440x900, after only: souk 107 / 273,649 / 42 empty and 200 / 686,881 / 74
in the fight; Marble Run 108 / 256,102 / 42 and 186 / 639,116 / 75. Every gate
holds, the second fight (`newFight`) too. A whole set is 6 draws and about
12,500 triangles.

Time for one frame at 1024x768, old -> new, both builds in one browser, taking
turns (median; then the mean of the fastest third). Software drawing on a busy
machine, so read them to within a few per cent:

| Level | Souk | Marble Run |
| --- | --- | --- |
| high (L0) | 342 -> 320 ms (-6.5%; -7.6%) | 356 -> 330 ms (-7.3%; -5.9%) |
| medium (L2) | 247 -> 229 ms (-7.2%; -6.6%) | 275 -> 272 ms (-1.1%; -7.4%) |
| low (L4) | 106 -> 108 ms (+1.7%; +1.1%) | 119 -> 116 ms (-2.2%; -0.4%) |

L1 and L3 were not timed on their own: they draw the same street as L0 and L4.

Battle button to the Home screen gone and frames running, built files, 4 times
slower processor, low level, four starts each: souk 4.08-4.56 s before,
4.16-4.63 s after; Marble Run 4.34-5.35 s before, 4.05-4.63 s after.

Script, all built files, gzip: 822.8 KB -> 834.3 KB, **+11.5 KB**. This track's
share was about 6 KB. The drawing of the sheet is about 6 KB of it and the
street plan about 9 KB, less what the old scenery gave back.

## How it was checked

- Filmed at 390x844@2 and 1024x768 (1.5 and 2), both editions, seven rounds of
  film, look, change: the two streets, then all eleven arenas of each edition;
  the guest's end; the lowest level; a phone held sideways (844x390) and a
  1920x1080 screen; the home screen's slow swing; a fight on the court.
- Never on a real phone or tablet: every picture and every time here comes from
  software drawing.
- Eight arena changes in one page: the same geometries, textures and shaders
  every time. Losing the graphics context in the middle of a battle recovers.
- `street.test.ts`: same seed, same street; at most 6 draws and 20,000
  triangles; nothing on the court or standing in the river; most windows lit, a
  few dark; no light like a team's colour; no wall bright enough to bloom;
  slow breathing; still with reduced motion; low levels lose only the washes.
- `ornaments.test.ts` reads the whole painted sheet in both editions: no star,
  no cross, nothing written. It caught two: shop shelves crossing posts, and
  joints in the striped stone.

## Changed when the round was joined

- The upper walls and roofs are darker by night, so the lit windows stand out; lanterns glow less (they veiled the court).
- Day houses are limewashed in honey, rose and mint (Golden Age) or brightly painted under honey, teal and lilac roofs
  (Classic).
- The list of every light (`Street.lights`, for reflections and beams) is gone with what read it.

## What is left

- The script grew more than this track's share (see the numbers). The first
  things to drop would be the washing, the rugs and the boat.
- On wide screens the final pass still darkens the outer 22% (`setEdgeShade`,
  post.ts). That was for bare ground; over a street it could be half as strong.
- The canal beside the souk's court is painted water: it does not flow like
  the river it continues.
- Houses throw no shadows on each other.
