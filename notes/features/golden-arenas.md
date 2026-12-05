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
  | Training Ground, ساحة التدريب (courtyard) | a tiled fountain between clipped hedges and two potted lemon trees |
  | Palm Oasis, واحة النخيل (oasis) | a stone well with its crossbar and bucket, clay water jars, baskets of dates, two young date palms |
  | Valley of Sands, وادي الرمال (dunes) | a trader's brass scale (weights on one pan, saffron on the other) among striped cloth bales, grain sacks and jars |
  | Spice Souk, سوق التوابل (souk, night) | cones of spice on a brass tray (saffron, paprika, turmeric, sumac, a green herb), open spice sacks, two lamps |
  | Copper Citadel, قلعة النحاس (copper, night, on the molten channel) | a coppersmith's great pot over glowing coals, stacked trays, jugs, a coffee pot (dallah) and an anvil, on dark basalt |
  | Gardens of Andalus, حدائق الأندلس (andalus) | an orange tree in a blue tiled planter between two myrtle beds, two small orange trees in pots |
  | House of Artisans, دار الصنّاع (artisans) | a honeycomb of nine dyers' vats, each its own dye colour, and dyed cloth drying on two poles |
  | the palace, قصر الحمراء (alhambra) | rose beds (red, pink, cream) between two clipped cypress cones |
  | Atlas Peaks, قمم الأطلس (atlas, on the ice) | a weaver's loom with a red rug half made (cream bands, indigo lozenges), rolled rugs and a folded stack, snow on top |
  | Ghouta Orchards, بساتين الغوطة (ghouta) | a wooden hand cart of fruit baskets (apricots, pomegranates, figs) and crates of fruit |
  | the top arena, مدينة الأهلّة (medina, night) | a lantern maker's stall: a great lantern among small ones in the look's lantern colours, all glowing |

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

- The Golden far set behind the enemy King (on the Spice Souk, Training
  Ground, House of Artisans and top arena looks) had two minarets either side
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

## How it was checked

All on this machine (4 CPUs shared with other work, software GL; there is
no real older tablet here).

- Where the Golden Age's extra cost sits: one battle frame counted piece by
  piece (every object's draws in the main and the shadow pass, wrapped
  around Battle3D.render), empty and in the standard 12-card fight, both
  editions, top and lowest level, on a hook build of 094879b served by the
  production relay. That is how the slab's six faces, the per-colour glow,
  the four shadow buckets, the separate decks and the war elephant's 16
  draws were found.
- Before and after, every arena on the Trophy Trail in both editions, top
  and lowest level, 390x844 at DPR 2: `tools/perf-budget.mjs --looks all
  --quality low|high` against hook builds of 094879b and of this branch
  (88 runs, every one within every gate; the after build is 590b7db, the
  leap and the bigger medina lanterns came after and add no draw):

#### Lowest level (L4), 390x844 at DPR 2: draw calls / triangles, live build (094879b) -> this branch

| Arena (Golden look) | Golden empty | Golden fight | Classic empty | Classic fight | Golden over Classic, fight calls |
| --- | --- | --- | --- | --- | --- |
| Training Ground, ساحة التدريب (courtyard) | 74 / 108,133 -> 65 / 109,323 | 146 / 225,910 -> 137 / 227,190 | 65 / 107,053 -> 61 / 107,051 | 125 / 208,888 -> 122 / 208,864 | +21 -> +15 |
| Palm Oasis, واحة النخيل (oasis) | 72 / 104,097 -> 63 / 105,767 | 146 / 221,988 -> 138 / 223,672 | 73 / 107,187 -> 67 / 107,185 | 131 / 208,998 -> 126 / 209,010 | +15 -> +12 |
| Valley of Sands, وادي الرمال (dunes) | 73 / 104,317 -> 65 / 105,647 | 146 / 222,196 -> 138 / 223,528 | 71 / 112,501 -> 65 / 112,499 | 132 / 214,350 -> 126 / 214,348 | +14 -> +12 |
| Spice Souk (night) (souk) | 79 / 108,295 -> 69 / 109,737 | 154 / 226,200 -> 144 / 227,606 | 74 / 123,773 -> 67 / 123,771 | 133 / 225,598 -> 125 / 225,582 | +21 -> +19 |
| Copper Citadel (night) (copper) | 77 / 105,653 -> 71 / 107,097 | 152 / 223,558 -> 144 / 224,978 | 74 / 108,245 -> 65 / 108,243 | 135 / 210,094 -> 125 / 209,982 | +17 -> +19 |
| Gardens of Andalus, حدائق الأندلس (andalus) | 74 / 107,895 -> 64 / 109,137 | 147 / 225,776 -> 138 / 227,030 | 74 / 106,909 -> 67 / 106,931 | 134 / 208,744 -> 126 / 208,756 | +13 -> +12 |
| House of Artisans, دار الصنّاع (artisans) | 71 / 108,007 -> 62 / 109,285 | 145 / 225,898 -> 136 / 227,176 | 74 / 106,645 -> 65 / 106,643 | 135 / 208,494 -> 125 / 208,478 | +10 -> +11 |
| the palace (alhambra) | 72 / 107,871 -> 64 / 109,469 | 146 / 225,762 -> 137 / 227,348 | 73 / 114,261 -> 67 / 114,283 | 134 / 216,110 -> 126 / 216,108 | +12 -> +11 |
| Atlas Peaks (atlas) | 72 / 109,719 -> 63 / 110,497 | 147 / 227,624 -> 137 / 228,298 | 71 / 117,253 -> 67 / 117,275 | 132 / 219,102 -> 126 / 219,100 | +15 -> +11 |
| Ghouta Orchards, بساتين الغوطة (ghouta) | 74 / 106,539 -> 65 / 108,129 | 146 / 224,406 -> 137 / 225,996 | 72 / 109,675 -> 67 / 109,697 | 132 / 211,510 -> 126 / 211,522 | +14 -> +11 |
| top arena (night) (medina) | 81 / 108,295 -> 69 / 109,553 | 155 / 226,186 -> 143 / 227,444 | 75 / 104,821 -> 65 / 104,819 | 135 / 206,656 -> 125 / 206,654 | +20 -> +18 |

#### Top level (L0), 390x844 at DPR 2: draw calls / triangles, live build (094879b) -> this branch

| Arena (Golden look) | Golden empty | Golden fight | Classic empty | Classic fight | Golden over Classic, fight calls |
| --- | --- | --- | --- | --- | --- |
| Training Ground, ساحة التدريب (courtyard) | 103 / 250,118 -> 92 / 252,444 | 195 / 660,150 -> 186 / 662,684 | 98 / 251,234 -> 94 / 251,232 | 174 / 634,254 -> 171 / 634,380 | +21 -> +15 |
| Palm Oasis, واحة النخيل (oasis) | 103 / 246,106 -> 92 / 249,448 | 197 / 656,338 -> 186 / 659,676 | 102 / 250,600 -> 96 / 250,598 | 180 / 633,644 -> 174 / 633,642 | +17 -> +12 |
| Valley of Sands, وادي الرمال (dunes) | 103 / 246,314 -> 92 / 248,952 | 195 / 656,350 -> 186 / 659,180 | 101 / 261,198 -> 95 / 261,196 | 179 / 644,242 -> 173 / 644,240 | +16 -> +13 |
| Spice Souk (night) (souk) | 110 / 250,304 -> 100 / 253,086 | 203 / 660,464 -> 190 / 663,090 | 104 / 276,942 -> 95 / 276,916 | 181 / 660,086 -> 175 / 660,156 | +22 -> +15 |
| Copper Citadel (night) (copper) | 108 / 249,102 -> 100 / 251,916 | 200 / 659,134 -> 192 / 662,120 | 104 / 253,006 -> 95 / 253,004 | 183 / 636,174 -> 174 / 636,180 | +17 -> +18 |
| Gardens of Andalus, حدائق الأندلس (andalus) | 103 / 249,880 -> 92 / 252,390 | 195 / 659,912 -> 183 / 662,288 | 105 / 251,310 -> 96 / 251,308 | 183 / 634,350 -> 176 / 634,552 | +12 -> +7 |
| House of Artisans, دار الصنّاع (artisans) | 102 / 250,016 -> 91 / 252,518 | 195 / 660,180 -> 184 / 662,682 | 104 / 249,002 -> 95 / 249,000 | 183 / 632,174 -> 173 / 632,044 | +12 -> +11 |
| the palace (alhambra) | 103 / 249,880 -> 92 / 253,054 | 196 / 660,048 -> 184 / 663,090 | 104 / 259,382 -> 96 / 259,380 | 182 / 642,426 -> 175 / 642,548 | +14 -> +9 |
| Atlas Peaks (atlas) | 103 / 257,488 -> 92 / 259,046 | 196 / 667,652 -> 185 / 669,206 | 101 / 270,422 -> 95 / 270,420 | 180 / 653,590 -> 174 / 653,592 | +16 -> +11 |
| Ghouta Orchards, بساتين الغوطة (ghouta) | 103 / 251,044 -> 92 / 254,226 | 196 / 661,200 -> 185 / 664,402 | 103 / 256,352 -> 96 / 256,350 | 183 / 639,588 -> 175 / 639,534 | +13 -> +10 |
| top arena (night) (medina) | 112 / 250,304 -> 98 / 252,370 | 205 / 660,452 -> 190 / 662,402 | 105 / 246,714 -> 95 / 246,712 | 183 / 629,758 -> 173 / 629,760 | +22 -> +17 |

- Frame time, the older-tablet stand-in: lowest level, 390x844 at DPR 2,
  the 12-card fight held, the page's CPU slowed 4 times (`--frame-time 4`),
  60 frames, three rounds alternating the two builds. Medians, the CPU's
  share of one frame (one Battle3D.render) and the gap between frames
  (mostly software raster), 094879b then this branch:

  | Battle (fight draw calls before -> after) | Render, ms | Frame gap, ms |
  | --- | --- | --- |
  | Golden, Training Ground (146 -> 137) | 16.2 -> 16.7 (rounds 21.8, 14.2, 16.2 -> 16.7, 17.7, 16.5) | 175 -> 176 |
  | Golden, top arena (medina; 156 -> 143) | 18.1 -> 18.6 (16.3, 18.1, 18.1 -> 18.6, 21.4, 15.1) | 187 -> 184 |
  | Classic, Training Ground (125 -> 121) | 15.0 -> 18.2 (18.7, 14.6, 15.0 -> 19.2, 18.2, 14.2) | 191 -> 195 |

  On this stand-in the Golden Age was not measurably slower than Classic
  before the change, and the 9 to 13 fewer draws do not show above the
  noise of a shared machine (runs of the same build differ by up to 7 ms).
  The draw counts above are the reliable measure; a real older tablet is
  still the test that matters.
- `npx vitest run`: all files and tests pass, no unhandled errors (the
  numbers are in the round's report). New tests:
  `src/render3d/scene/arena/landmarks.test.ts` (exactly one landmark per
  Golden look and none in Classic, every arena on the trail has one; every
  vertex in the canal, in no drop zone for either side even with both
  lanes open, clear of both bridges and lanes and of every tower; under the
  camera's sight line to a troop on either bank and under the lowest flyer;
  the river jumper's leap clears every part of every island and stays 0 on
  the bridges, the banks and in Classic; at most two draws and 1,800
  triangles each; nothing animates; no part ring, cut circle or shape that
  could become a crescent, and no word of worship, tower or sign in their
  names) and `arenaDraws.test.ts` (the slab's two groups and its paint
  orientation, the Golden shadow setting, the glow merge keeping each
  colour and handing the sky the merged material, the decks the same from
  either end and joined into one mesh). What's new and the festive sheet
  tests follow round 9's update.
- `npx tsc --noEmit` clean; `npm run build:all` passes, no `window.__cr` in
  the shipped bundle, the relay bundle byte for byte the one 094879b
  builds; `npm audit` 0 vulnerabilities; `git diff 81b23b6 -- src/game` and
  `-- server` empty.
- The perf gate: `tools/perf-budget.mjs --matrix` (what `npm run
  perf:budget` runs, pointed with `--url` at a hook build of this branch's
  end on the production relay on this track's own port, since the npm
  script opens its own server on a port outside it): 15 runs, all within
  every gate. Top level: Classic 92 / 251,208 empty and 170 / 634,252
  fight at 390x844@2, 98 / 276,300 and 175 / 659,452 at 1440x900; Golden
  92 / 252,444 and 185 / 662,608, 100 / 270,648 and 192 / 680,848; the 11
  Golden looks at 390x844@2 91-98 calls / 248,952-259,046 triangles empty
  and 184-191 / 659,180-669,078 in the fight, 70 or 71 textures. Both
  editions' empty battle at 1440x900 stays over the 260,000-triangle target
  (not a gate), as on 094879b.
- Shipped size (`npm run build:all`): 3,401,795 bytes on 094879b, 3,417,029
  here (+15,234); JavaScript 2,073,939 to 2,089,067 (gzip -9 655,703 to
  661,096, +5,393); stylesheet 285,809 to 285,913.

Browser checks (screenshots looked at, no page or console error in any):

- Every Golden arena in battle at 390x844 (touch), before and after, and
  close-ups at 3x of every landmark: each reads at a glance (fountain, well,
  scale, spice cones, copper pot, orange tree, dye vats, roses, loom, fruit
  cart, lanterns) and none touches a bridge, a lane, a tower or a plate.
- 320x640 at the biggest text: Training Ground and House of Artisans; the
  island is in the middle of the screen, clear of the plates and the hand.
- 1024x768 tablet (touch) and 1440x900 (mouse): Training Ground, House of
  Artisans, the top arena (medina); the island sits between the bridges, the town
  and galleries unchanged; the far set's wind towers (1440x900) are mostly
  above the top edge in battle, as the minarets were.
- Real friend games on the production relay (hook builds): this build with
  itself, host 390x844 and guest 390x844 on Atlas Peaks (the guest sees
  the loom's front, nothing over it); this build hosting at 390x844 with the
  live 094879b build joining, and the live build hosting at 1024x768 with
  this build joining at 320x640 at the biggest text, on House of Artisans:
  both pairs reached the battle and played, no error; this build's guest
  shows the dye vats in the middle of its screen.
- A river jumper pinned over the island on two arenas: it is drawn above
  the island, team circle and all, nothing of it hidden.
- Classic at 320x640 at the biggest text (Training Ground, legendary arena)
  and at 1024x768 before and after (the swamp's lanterns, the neon arena's
  neon caps): the same picture, the lantern and neon colours kept.
- The shipped build on the production relay, no test hooks: a Golden bot
  battle started by taps at 390x844 (Gardens of Andalus) and 1024x768
  (the top arena, medina) shows the landmark.
- Ramadan staged (`?festive=ramadan`), the top arena at 1440x900, top
  level: the empty battle drew 140 calls on 094879b and 112 here, the fight
  230 and 206 (gates 220 and 450); the lantern strings and Ramadan's
  lanterns show the same colours side by side.
- What's new at 390x844 and 320x640 at the biggest text: one item, its
  picture and two lines, smallest text 16 px.

Owner pictures at DPR 2, each Golden arena before (094879b) and after at
390x844 and 1024x768, with a caption each, are in the round's scratch
folder `r9/owner-shots/golden-arenas/`.

## Still open

- The floor's ten-point rosettes and the zellige bands' eight-point stars
  (round 7's owner list) are not touched; the far gate keeps its two domes.
- The war elephant's 16 draws (moving parts) and the night looks' moon,
  stars and light pools are the rest of the Golden Age's extra in a fight;
  merging them would stop them moving.
- A real older tablet has not been tried: the numbers are from software GL
  with a slowed CPU.
- Trophy Trail pictures of each arena (the card's "later") are not made.

## For the family's Arabic reader

Words (the only new words; nothing else in this track is shown as text):

1. «لكل ساحة معلَمها» (What's new title: each arena has its own
   landmark). Chosen to match round 7's «لكل ساحة لونها الخاص.»; معلَم
   carries its fatha so it is never read as مُعلِّم (a teacher).
   Alternatives: «معلَم جديد في كل ساحة» (a new landmark in every arena),
   «لكل ساحة تحفتها» (each arena has its treasure), «في كل ساحة شيء
   مميّز» (something special in every arena).
2. «في القناة بين الجسرين.» (What's new line: in the canal, between the two
   bridges). القناة rather than الماء or النهر because two arenas have a
   channel of molten copper and of ice. No verb, so no masculine or
   feminine form to choose. Alternatives: «وسط القناة بين الجسرين.», «انظر
   بين الجسرين.» (an order, in the masculine the game uses).

Looks (for the family to judge; pictures in the owner folder):

3. The eleven landmarks: a tiled fountain with hedges and lemon trees; a
   well with jars, dates and young date palms; a trader's brass scale with
   cloth bales and grain sacks; spice cones and spice sacks with two lamps;
   a coppersmith's pot over coals with trays, jugs, a dallah and an anvil;
   an orange tree in a blue tiled planter with myrtle beds; dyers' vats and
   drying cloth; rose beds and cypress cones; a loom with a red rug
   (cream bands, indigo lozenges) and rolled rugs; a fruit cart; a lantern
   maker's stall. Does any read as a sign of faith, or as unwelcome? Is
   the lantern stall too close to Ramadan's own lanterns?
4. The far palace gate's two wind towers (barjeel) where minarets stood,
   and square wind towers in the far skyline. The gate keeps two domes
   either side of it: with the minarets gone, does it read as a palace
   gate and not a place of worship?
5. The What's new picture: a canal between two bridges, a fountain between
   two hedges on its island.

## Needs the rules release (round 10, S44)

Nothing: every landmark is drawn only and the river jumper's leap is drawn
only.
