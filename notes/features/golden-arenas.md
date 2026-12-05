# Golden arenas (round 9): S10 and S06, the Golden Age half

Branch `r9/golden-arenas`, started on 094879b (rounds 1 to 8, the
published build). This is a rebuild: round 9 was built once and lost with
the machine before it was published. The Classic half of S06 (re-themed
Classic arenas, S63) is another track's.

Status: everything below is built, tested and committed. Numbers and checks
are in "How it was checked".

## What changed

### Every Golden Age arena has its own landmark (S06)

- One landmark per Golden arena look, on a small stone island in the middle
  of the canal, between the two bridges. Up the Trophy Trail:

  | Arena (look) | Landmark |
  | --- | --- |
  | Training Ground (courtyard) | a tiled fountain between clipped hedges and two potted lemon trees |
  | Palm Oasis (oasis) | a stone well with its crossbar and bucket, clay water jars, baskets of dates, two young date palms |
  | Valley of Sands (dunes) | a trader's brass scale (weights on one pan, saffron on the other) among striped cloth bales, grain sacks and jars |
  | the night souk (souk) | cones of spice on a brass tray (saffron, paprika, turmeric, sumac, a green herb), open spice sacks, two lamps |
  | Copper Citadel (copper, on the molten channel) | a coppersmith's great pot over glowing coals, stacked trays, jugs, a coffee pot (dallah) and an anvil, on dark basalt |
  | Gardens of Andalus (andalus) | an orange tree in a blue tiled planter between two myrtle beds, two small orange trees in pots |
  | House of Artisans (artisans) | a honeycomb of nine dyers' vats, each its own dye colour, and dyed cloth drying on two poles |
  | the palace (alhambra) | rose beds (red, pink, cream) between two clipped cypress cones |
  | Atlas Peaks (atlas, on the ice) | a weaver's loom with a red rug half made (cream bands, indigo lozenges), rolled rugs and a folded stack, snow on top |
  | Ghouta Orchards (ghouta) | a wooden hand cart of fruit baskets (apricots, pomegranates, figs) and crates of fruit |
  | Moonlit Medina (medina) | a lantern maker's stall: a great lantern among small ones in the look's lantern colours, all glowing |

- Where it sits, and why there: on a phone the far end of the board sits
  under the scoreboard and the far King with his health plate, and the
  sides are off the screen, so a landmark behind the King would be hidden
  (the earlier, lost attempt's Classic landmarks were). The canal's middle
  is in the centre of every screen, phone or tablet, from the player's
  view and from a friend game's guest view, and nothing is ever placed or
  walks there.
- It is never in the way: it sits in the canal, about a tile and three quarters
  clear of both bridges and their lanes, where no troop can be dropped
  (whichever towers have fallen) and no troop walks. It is low (never over
  0.8, under the lowest flyer) and lower toward the banks, so a troop
  standing on the far bank is never hidden behind it, from either end of
  the board. Health plates are drawn over the picture, so it never covers
  one. It never moves.
- The one troop that crosses the canal off the bridges, the river jumper
  (the Hog Rider's kind), leaps the island when its path crosses it: it
  rises over the island and lands on the far bank, so it is never inside
  or behind the landmark. This is drawn only (the battle does not change),
  only by a landmark, only in the Golden Age; on the bridges, on the rest
  of the canal and in Classic it crosses as before.
- It turns with the surround for a friend game's guest, so the guest sees
  its front too.
- Nothing in it is a building of worship, a tower, a crescent, a star,
  writing or the sign of any faith: souk, garden, craft, trade and water
  life only. Every round shape is a whole ring or a bowl (no part ring that
  could read as a crescent; a test reads the source).

### The far palace gate has wind towers, not minarets

- The Golden far set behind the enemy King (on the souk, Training Ground,
  House of Artisans and Moonlit Medina looks) had two minarets either side
  of its gate. They are now two Gulf wind towers (barjeel): a square shaft,
  a head with tall dark vents, crossed timber poles, corner posts and a
  band in the look's dome colour. The far skyline's minaret spikes are
  square wind towers among the domes. On today's screens that set is mostly
  above the top edge in battle; this keeps the owner's rule (no tower of
  worship anywhere) wherever it does show.

### Older tablets keep the full Golden Age look (S10)

There is no real older tablet here. The stand-in: the lowest graphics level
(?quality=low, L4) and, for frame time, Chromium's CPU throttling (CDP
Emulation.setCPUThrottlingRate, 4 times slower) on software GL.

What the Golden Age cost against Classic, and where (measured piece by
piece in one frame, see "How it was checked"):

- Empty battle, phone (390x844 at DPR 2): Golden 102-112 draw calls
  against Classic 98-105 at the top level, 71-81 against 65-75 at the
  lowest. The extra was all in the arena set: its lantern glow in
  two to four colours (each colour one draw, in each group: the strings,
  each end string), four kinds of Golden prop by shadow setting (casts and
  receives, casts only, receives only, neither: four draws where Classic
  has two), and the Golden bridge decks kept as their own mesh (one draw
  and one shadow draw). The playfield slab drew its six faces as six draws
  in both editions.
- Night looks (souk, copper, medina): 5 to 9 more, the moon and the stars
  and the light pools, halos and tower windows. They change with the light
  every frame (they are not still), so they stay as they are.
- Tower domes and their tops: no extra draws. Each Golden keep (domes,
  drums, brass tops) is already one draw plus one shadow draw, as in
  Classic; a Golden side tower has about 450 more triangles. Crumbling
  towers are left as they are.
- In a busy fight the rest of the gap is the troops, not the arena: the
  Golden war elephant (فيل الحرب, the giant's card) is built from moving
  parts (legs, trunk, ears, head, about 13 of them) and costs 16 draws
  against 3 for Classic's giant; the Golden P.E.K.K.A. one more. They move,
  so merging them would freeze them; they stay as they are.

What was merged (nothing looks different):

- The playfield slab draws as two pieces: the painted floor, and one stone
  for its four sides (the bottom, never seen, is left out). Six draws
  became two, in both editions.
- Lantern glow of every colour merges into one draw per group (the colour
  moves into the vertices) and still dims and brightens with the living
  sky exactly as before, in both editions (Classic's lantern looks gain
  too).
- The Golden set's still props all receive shadows, so its props merge
  into two draws (those that cast and those that do not) instead of four.
- The Golden bridge decks ride in the galleries' mesh (they look the same
  from either end, so turning with the surround for the guest changes
  nothing): one draw and one shadow draw fewer.
- The landmark itself rides in the galleries' mesh too, so it adds no draw;
  only the three landmarks with lamps or coals (souk, copper, medina) add
  one glow draw.

Before and after, every arena on the trail, phone at DPR 2 (full tables in
"How it was checked"): the Golden Age's empty battle went from 71-81 draw
calls to 62-71 at the lowest level and from 102-112 to 91-100 at the top,
now under what Classic drew before (65-75, 98-105). Its 12-card fight went
from 145-155 to 136-144 at the lowest level and from 195-205 to 183-192 at
the top. Classic gained too (the slab and the lantern glow): empty 61-67
and 94-96, fight 122-126 and 171-176. In a fight the Golden Age now draws
7 to 19 more calls than Classic on the same arena (it was 10 to 22 more);
that rest is the war elephant and, on the three night looks, the moon,
stars and light pools. Triangles rose by 1,000 to 3,300 an arena (the
landmark, and its share of the shadow pass at the top level), far inside
every gate; textures did not change.

A speed check for each Golden arena look: `tools/perf-budget.mjs --matrix`
(`npm run perf:budget`) now also measures the Golden Age once per arena on
the Trophy Trail (each stages its own look) at 390x844@2 against the same
gates, and lists them by arena. `--looks golden|classic|all` measures only
the looks, `--looks off` leaves them out of the matrix, and `--frame-time N`
(report only) reports the median CPU time of one Battle3D.render() and the
median frame gap with the page's CPU slowed N times.

### What's new

- Golden Age only, one line with a drawn picture (the canal between two
  bridges, a fountain on its island): "لكل ساحة معلَمها" / "Each arena has
  its own landmark", "في القناة بين الجسرين." / "In the canal, between the
  bridges." Classic shows nothing for it.

## What stayed the same

- The battle: `git diff 81b23b6 -- src/game` and `-- server` are empty.
  SIM_VERSION 3, PROTOCOL_VERSION 3. The leap over a landmark is drawn
  only (views/animate.ts), the sim still moves the jumper straight across.
- No new saved key, no new setting, no new dependency, nothing fetched.
- Card ids, cache names, `data-edition`, every cr-clone-* key.

## Choices made (easy to change; the file is named)

- Landmark place: the canal's middle, one island per look
  (`src/render3d/scene/arena/landmarks.ts`). The card offered "an emblem in
  the centre court and a centrepiece in the far backdrop"; the far
  backdrop is hidden on phones (see above) and the court floor is where
  troops are dropped, so the one landmark per look is in the centre of the
  board, in the canal. The existing floor rosettes are not touched.
- The eleven landmarks (table above), each from souk, garden, craft, trade
  or water life, matched to the look's name and colours: the Training
  Ground's fountain court, the oasis well, the valley's trading scale, the
  souk's spices, the citadel's coppersmith, Andalus's orange garden, the
  artisans' dyers' vats, the palace roses, the Atlas weavers, the Ghouta
  fruit harvest and the medina's lantern makers. Any can be swapped for
  another theme in the same file (`GOLDEN_LANDMARKS`).
- Sizes: the island is 5.5 long and 1.4 deep (world units; a tile is 1),
  at most 0.8 high in the middle and lower toward the banks
  (`landmarkHeightLimit`), under 1,800 triangles each.
- The island stone is the look's town limewash, a mid tone darker than the
  bridges (the bridges stay the easiest thing to read); the Atlas island
  is darker so it reads on white ice, the copper one is dark basalt on the
  molten channel.
- The landmarks never cast a shadow (it would fall on water, which takes
  none); once in the galleries' mesh they cast with it at the top level,
  which costs a few hundred triangles in the shadow pass and no draw.
- River jumpers leap the island (height 0.9, full height while any part of
  a jumper is over the island, back on the ground 2.2 from the canal's
  middle and 1.3 beyond the island's ends): `landmarkLeap`.
- Wind towers in place of the far set's minarets (`kits.ts`, the backdrop
  kind keeps its old id "minaret" so no other file changes).
- Some landmarks use red and blue (paprika and indigo dye, cloth bales):
  they are small, still and in the canal, never near a troop's team colour.

## For the integrator

- What's new: this track adds the round 9 update `2026-12-round-9` with one
  Golden item (`pic: "landmark"`). Other round 9 tracks' items belong in the
  same update; the What's new and festive sheet tests now expect
  `2026-12-round-9` as the Golden Age's newest (Classic's newest is still
  round 8 until another track adds a Classic item).
- `build.ts` changed in `buildArena` (the field slab, the landmark, the
  batching passes) and in `finishArena` (the Golden bridge decks). The
  Classic half of S06 may touch the same function; the landmark call is one
  line, `if (arabic) placeLandmark(...)`.
- `tools/perf-budget.mjs` gained `--looks` and `--frame-time`; the matrix
  now also runs the 11 Golden looks (about 15 runs, 12 to 15 minutes here).

## Needs the rules release (round 10, S44)

Nothing: every landmark is drawn only and the river jumper's leap is drawn
only.
