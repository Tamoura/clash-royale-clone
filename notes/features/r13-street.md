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
- **Every light is listed** for the reflections and the beams, in
  `arenaGroup.userData.lights`: `{ x, y, z, color, size, kind }`, kind lamp,
  window, sign or door. Host's view: for a guest (`viewSide === "enemy"`) turn
  x and z round, as the sets themselves turn. Missing where there is no street.
- `STREET_GAIN` (a shared uniform) turns all street light up or down.

## Choices, and why

- Three-quarters of the old souk houses were hidden by their own roofs or by
  the next house. Rows with a fixed pitch show every door.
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

PERF_TABLE

## How it was checked

- Filmed at 390x844@2 and 1024x768 (1.5 and 2), both editions, seven rounds of
  film, look, change: the two streets, all eleven Golden Age arenas, eight
  Classic ones; the guest's end; the lowest level; the home screen's slow
  swing; a fight on the court.
- Eight arena changes in one page: the same geometries, textures and shaders
  every time. Losing the graphics context in the middle of a battle recovers.
- `street.test.ts`: same seed, same street; at most 6 draws and 20,000
  triangles; nothing on the court or standing in the river; most windows lit, a
  few dark; no light like a team's colour; no wall bright enough to bloom;
  slow breathing; still with reduced motion; low levels lose only the washes.
- `ornaments.test.ts` reads the whole painted sheet in both editions: no star,
  no cross, nothing written. It caught two: shop shelves crossing posts, and
  joints in the striped stone.

## What is left

- The script grew more than this track's share (see the numbers). The first
  things to drop would be the washing, the rugs and the boat.
- On wide screens the final pass still darkens the outer 22% (`setEdgeShade`,
  post.ts). That was for bare ground; over a street it could be half as strong.
- The canal beside the souk's court is painted water: it does not flow like
  the river it continues.
- Houses throw no shadows on each other.
