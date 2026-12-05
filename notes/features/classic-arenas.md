# Classic arenas (round 9): S06, the Classic half

Branch `r9/classic-arenas`, started on `r9/golden-arenas` (24f670d: S10 and
the Golden Age's landmarks, kept as they are). This is a rebuild: round 9
was built once and lost with the machine before it was published. The
earlier attempt put each Classic landmark in the far set behind the enemy
King, where on a phone the King and his health plate hid most of it; this
time every landmark sits where every screen shows it, and a test pins it.

Status: everything below is built, tested and committed. Numbers and checks
are in "How it was checked"; what is left is in "Still open".

## What changed

### The Classic trail is our own, in our own order

The Classic arenas used to follow another game's arenas, theme by theme and
in the same order. They are now places from our own kites-and-pebbles world,
climbing from the workshop where your first kite is built to the kite
festival at the top:

| Trophies | Arena id (kept) | Before | Now | Its look (internal id) | Far set | Centrepiece on the island | Floor emblem |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | training-camp | Practice Meadow | **Kite Workshop** | workshop | a timber workshop, kites hung to dry, a test kite up on its line | a kite maker's bench: a kite half made, spools, a box kite, paint pots | a diamond kite with a tail of bows |
| 100 | goblin-stadium | Firefly Marsh | **Pebble Lighthouse** | bone (now a dusk sea) | sea cliffs, a striped lighthouse, a keeper's cottage, sailing boats | a striped lighthouse on a heap of pebbles, a rowing boat, lobster pots | a lighthouse on its rock |
| 200 | bone-pit | Fossil Hollow | **Windmill Gate** | meadow | a farm gate between two windmills, wheat fields, hay | a little windmill, flour sacks, hay | a windmill |
| 400 | barbarian-bowl | Snowdrift Fort | **Lavender Fields** | mystic (now a lilac evening, a stream) | rows of lavender, a farmhouse, beehives, olive trees | three beehives among lavender, honey pots | a bee |
| 700 | pekka-playhouse | Ember Forge | **Firefly Marsh** | swamp | reed beds, fishing huts on stilts, a boardwalk, willows, fireflies | a duck house, two ducks, cattails, lily pads, fireflies | a duck |
| 1000 | spell-valley | Starlight Glade | **Treehouse Woods** | jungle (round trees now) | two great trees with treehouses, a rope bridge over a little waterfall, a tyre swing | a little tree holding a treehouse, a rope ladder, a tyre swing | a tree with a little house in it |
| 1300 | builders-workshop | Tinker Yard | **Glass Kilns** | forge (the river is molten glass) | two round brick kilns glowing at the mouth, shelves of coloured glass | a little round kiln, tables of glass, a great glass marble | a glass vase |
| 1600 | royal-arena | Castle Court | **Penguin Bay** | ice | icebergs, two igloos, penguins on the floes | an igloo, penguins, a fishing hole | a penguin |
| 2000 | frozen-peak | Icicle Ridge | **Marble Run** | neon (a toy world by night) | two tall toy marble runs, building blocks | a little marble run, marbles, building blocks | three marbles |
| 2400 | jungle-arena | Vine Valley | **Sledge Hill** | snow | a snowy hill with a sledge run, log cabins, pines, snowmen | a snowman, a sledge with a box kite, snowballs, small pines | a snowman |
| 3000 | legendary-peak | Lantern Summit | **Kite Festival** | royal | festival tents, the judges' stage, kites flying high | the prize kite on a podium, kites on sticks, prize rosettes | a prize rosette |

- Old saves keep their arena: the arena ids, the trophy bands and the card
  each arena opens are unchanged; only names and looks changed. Replays and
  friend games carry the arena id, so they are untouched (each tablet draws
  the arena its own way).
- The order: no place stands where the same look stood before, and no two
  neighbours on the trail were neighbours before, in either order
  (`arenaLooks.test.ts`). The first arena is no longer a green meadow and
  no arena keeps its old theme.
- Gone with the old themes: the bones on the floor (now pebbles), the bone
  lintels over the towers' slits, the crystal flecks (now lavender sprigs),
  the faint crown painted in four floors, the violet chasm (now a stream),
  the neon cage on the lavender court, the castle, bone-pit, crystal,
  jungle and neon-city far sets, and the crystal and spire outer pieces
  (the lavender and lighthouse courts have villages; the Marble Run has
  toy-block towers).
- The look ids (meadow, swamp, bone...) are internal keys only: the floor
  recipes, tower stone and team-blue tables are tuned and tested per id, so
  they kept their ids; a comment over each look names its place.

### One landmark per Classic arena, where every screen shows it

- **The centrepiece**: a small island in the middle of the river, between
  the bridges, exactly as the Golden Age's (same rules, same code:
  `landmarkKit.ts`): in the river, clear of both bridges and lanes, in no
  drop zone (whichever towers have fallen), under the lowest flyer and under
  the camera's sight line to a troop on either bank, still, one draw (two
  with lamps), under 1,800 triangles. The river jumper (the Hog Rider's
  kind) leaps it, as in the Golden Age.
- **The floor emblem**: the same place as a quiet two-tone picture in the
  middle of each half's court, between the river's banks and the towers
  (4.5 tiles from the river's middle, at most 1.96 tiles across), a little
  lighter than the floor (darker on the pale snow and ice floors), its
  details a step further. It is flat on the floor: troops walk over it and
  nothing stands on it. Both halves' emblems are upright for whoever plays,
  host or friend-game guest (they turn with the surround).
- Neither costs a draw: the island and the emblems ride in the scenery's
  mesh; the lamps (the lighthouse lamp, the fireflies, the kiln's mouth, the
  marble run's rails) are one glow draw.
- **Where they sit, against problem 1**: on the two phones (390x844, and
  320x640 at the biggest text), from the player's end and the guest's, the
  island and both emblems sit wholly between the scoreboard band and the
  hand tray, clear of the far King with his canopy and plate, the near King
  with his plate and the princess towers' plates, and big enough to read
  (the island at least 80 px across, an emblem at least 25 by 30 px, on a
  320 px phone). `landmarkScreen.test.ts` checks every landmark of both
  editions (22 islands, 22 emblems) against the game's own frame
  (`layout.ts`, `fit.ts`) with the predicted, a taller and the measured
  bands; the guest's picture is computed with the guest's camera and the
  surround turned, and matches the host's.

### The Trophy Trail shows every arena as a picture, both editions

- Each arena's gate banner on the Trail now has a drawn picture above its
  name: the place's own sky and far hills, the place itself, and the court
  with its river and two bridges, in the colours of its 3D look
  (`src/ui/arenaArt.ts`). Classic: the kite workshop, the lighthouse, the
  windmills, the lavender farm, the marsh huts, the treehouses, the kilns,
  the igloo and penguins, the marble runs, the snowy hill, the festival
  tents and kites. Golden Age: the fountain court, the palms and well, the
  dunes and the trader's scale, the souk's spice cones and lanterns at night,
  the copper pot, the orange tree and cypresses, the dyers' vats, the
  palace arcade with roses, the Atlas peaks and the loom, the fruit cart and
  orchard, the lantern stall.
- Every arena shows its picture, reached or not (a happy preview; nothing
  waits on it). The pictures are still and are not read out (the name under
  each is the text).
- No crescent, star, moon, building of worship or writing: circles are
  whole circles and ellipses (no path arcs), no two round shapes of
  different colours overlap off-centre except small dots (fruit, blooms),
  and the star guard (`ornaments.test.ts`) reads every picture.

### What's new (round 9)

The round 9 update (`2026-12-round-9`) now has, besides the Golden Age's
landmark line:

- Classic only: "Every arena is a new place" / "Look for its landmark in
  the river." with three of the new places drawn across the row (the Kite
  Workshop, the Pebble Lighthouse, the Kite Festival).
- Both editions, a small tile: "Arena pictures on the Trophy Trail" /
  «صور الساحات في سلّم الكؤوس», with one arena's picture (Classic: the Kite
  Festival; Golden Age: the Training Ground).

Round 9 is now the newest update in both editions (it was the Golden Age's
only).

### The speed check

`tools/perf-budget.mjs --matrix` (`npm run perf:budget`) now also measures
Classic once per arena on the Trophy Trail (each stages its own place, far
set and landmark), beside the Golden Age's: every arena look of both
editions at 390x844@2 against the same gates.

## What stayed the same

- The battle: `git diff 81b23b6 -- src/game` and `-- server` are empty.
  SIM_VERSION 3, PROTOCOL_VERSION 3. The landmarks and emblems are drawn
  only; the jumper's leap is drawn only.
- Arena ids, trophy bands, card unlocks, save keys, save codes, cache
  names. No new saved key, no new setting, no new dependency, nothing
  fetched.
- The Golden Age's arenas (names, looks, landmarks), except that their
  Trail banners now have pictures.
- The Classic court's surround (the stands, pavilions and the outer
  village), the towers and bridges.

## Choices made (easy to change; the file is named)

- Landmark place: a centrepiece on an island in the river and a floor
  emblem in each half (`classicLandmarks.ts`). The card asked for "an
  emblem in the centre court and a centrepiece in the far backdrop"; the far
  backdrop is under the scoreboard and the far King on a phone (problem 1),
  so the centrepiece went to the river's middle, as the Golden Age's did,
  and the far backdrop got the place's own set instead.
- The places and their order (`src/meta/arenas.ts` names,
  `src/render3d/arenaLooks.ts` ARENA_TO_LOOK): a story a child can follow,
  build a kite, fly it on the windy coast, cross the farms and fields, the
  marsh and the woods, the kilns at night, the icy north, a toy world, the
  snowy hill, then the kite festival. The card's four examples (kite
  workshop, pebble lighthouse, windmill gate, kite-festival meadow) are all
  in it.
- Firefly Marsh kept its round 7 name (it was ours already); it moved from
  100 trophies to 700 and has its own new far set.
- Windmill sails cross on a slant, each beside its stock (four sails
  standing upright would be a plain cross). Kites are plain diamonds with a
  smaller diamond on them and no spars drawn (crossed sticks would draw a
  cross).
- Emblem size and place: `EMBLEM_Z` 4.5, `EMBLEM_SCALE` 1.4,
  `EMBLEM_CONTRAST` 0.2 (`classicLandmarks.ts`). Nearer the kings, the near
  King's canopy would cover the emblem on a phone.
- The Trail pictures (`src/ui/arenaArt.ts`, one function per place) show
  for every arena, reached or not.

## For the integrator

- `build.ts` `placeLandmark` now runs in both editions (it joins the
  landmark into the Golden galleries or the Classic scenery mesh).
  `landmarks.ts` keeps the Golden Age's eleven and builds either edition's
  (`buildLandmark`); the shared rules and primitives moved to
  `landmarkKit.ts`; `landmarks.ts` re-exports the constants it exported.
- `kits.ts`: five old Classic far sets went, eleven new ones came; `ice` and
  `forge` stay (the Atlas peaks and the copper citadel use them).
- What's new: two items join `2026-12-round-9`; the What's new tests expect
  round 9 as the newest in both editions now.
- `tools/perf-budget.mjs --matrix` runs 4 + 22 runs now (about 20 minutes
  here).

## How it was checked

All on this machine (4 CPUs shared with other work, software GL).

- Tests: `classicLandmarks.test.ts` (one landmark per Classic look and none
  shared with the Golden Age; every centrepiece vertex in the river, in no
  drop zone even with both lanes open, clear of bridges, lanes and towers,
  under the sight line and the lowest flyer; the jumper leaps every part;
  budgets; every emblem flat, twice, within 1.96 of its middle, off the
  river, lanes and towers; its tones close to the floor; no part ring,
  hole or arc; no word of worship, star or writing),
  `landmarkScreen.test.ts` (problem 1, both editions, above),
  `arenaLooks.test.ts` (ids kept, the new names and order, every arena its
  own place and far set, no old place or run kept), `arenaArt.test.ts` and
  `ornaments.test.ts` (the Trail pictures), the What's new tests.
- Measured in the browser (hook build of this branch on the production
  relay, Classic, Kite Workshop): at 390x844 the band ends at 82.75 px
  (69.9 over the far King), the canvas at 725 px (the tray takes 119); the
  island's box is 137-253 px across and 412-446 px down, the far emblem's
  336-380, the near emblem's 489-533. At 320x640 with the biggest text the
  band ends at 58 px, the canvas at 539; the island 115-205 across and
  305-331 down, the emblems 246-280 and 364-398. The test pins these.
- Screenshots looked at (no page or console error in any):
  every Classic arena at 390x844 (touch), before and after, close-ups at 3x
  of every island, every far set from a raised camera; Classic and Golden
  Age at 1024x768 and Classic at 1440x900 (mouse); the Trail in both
  editions at 390x844 and at 320x640 with the biggest text; What's new in
  both editions at 390x844 and 320x640 with the biggest text (one screen).
- Real friend games on the production relay (hook builds): this build with
  itself on Firefly Marsh, host and guest at 390x844: the same picture at
  both ends, ducks upright, nothing over the island or the emblems. This
  build hosting (390x844, Treehouse Woods) with the live 094879b build
  joining (320x640, biggest text), and the live build hosting (1024x768)
  with this build joining at 320x640 with the biggest text (Penguin Bay):
  both pairs reached the battle and played, no error. The live build draws
  its own old look for the same arena id, as expected.
- The shipped build (`npm run build:all`, no test hooks, `window.__cr`
  absent) on the production relay: a bot battle started by a tap, Classic
  at 390x844 (700 trophies: Firefly Marsh) and the Golden Age at 1024x768
  (2400: Ghouta Orchards).
- Gates: `npx tsc --noEmit` clean; `npx vitest run` 298 files, 4,397
  tests, all passing, no unhandled errors; `npm run build:all` passes (no
  `window.__cr` in the shipped bundle); `npm audit` 0 vulnerabilities;
  `git diff 81b23b6 -- src/game` and `-- server` empty.
- Shipped size (`npm run build:all`): JavaScript 2,129,750 bytes (gzip -9
  677,680), against 2,089,067 (661,096) on `r9/golden-arenas`: +40,683
  (+16,584 gzipped), the eleven far sets, the landmarks and emblems and the
  22 pictures; stylesheets 286,403 (+490).
- The speed check: `tools/perf-budget.mjs --matrix` pointed with `--url` at
  a hook build of this branch on the production relay on this track's own
  port (the npm script opens its own server on a port outside it): 26 runs,
  all within every gate. Top level (L0), draw calls / triangles:

  | Arena (Classic look) | Empty | 12-card fight |
  | --- | --- | --- |
  | Kite Workshop (workshop) | 95 / 254,568 | 175 / 637,804 |
  | Pebble Lighthouse (bone) | 96 / 254,912 | 174 / 637,956 |
  | Windmill Gate (meadow) | 92 / 251,004 | 171 / 634,180 |
  | Lavender Fields (mystic) | 96 / 259,744 | 175 / 642,908 |
  | Firefly Marsh (swamp) | 97 / 253,962 | 175 / 637,006 |
  | Treehouse Woods (jungle) | 97 / 259,364 | 177 / 642,616 |
  | Glass Kilns (forge) | 96 / 256,032 | 176 / 639,272 |
  | Penguin Bay (ice) | 94 / 274,518 | 174 / 657,758 |
  | Marble Run (neon) | 96 / 250,736 | 176 / 633,972 |
  | Sledge Hill (snow) | 95 / 274,196 | 175 / 657,444 |
  | Kite Festival (royal) | 95 / 258,896 | 175 / 642,128 |

  On `r9/golden-arenas` Classic's arenas drew 94-96 calls and 249,000 to
  276,942 triangles empty, 171-176 calls and 629,758 to 660,156 in the
  fight: the new places cost about the same (the landmarks add no draw).
  Penguin Bay and Sledge Hill are over the 260,000-triangle empty target
  (not a gate), as the old snowy arenas were. 1440x900: Classic 99 /
  279,636 empty, 178 / 662,796 fight (over the empty target, as before);
  the Golden Age's eleven looks unchanged (91-98 calls empty, 183-192 in the
  fight).

Owner pictures at DPR 2 are in the round's scratch folder
`r9/owner-shots/classic-arenas/`: each Classic arena before and after at
390x844 (`00`-`10`), the Trail pictures of both editions (`20`), the
Trail screen in both editions (`21`), and Treehouse Woods and the Kite
Festival on a 1024x768 tablet (`30`).

## Still open

- The Classic surround (the striped stands and round pavilions on the long
  sides, the outer village) is the same in every Classic arena, as before.
- On a phone the far sets show only their tops under the scoreboard; they
  show fully on tall tablets and in the Home diorama.
- No real older tablet has been tried for speed (software GL only).

## For the family's Arabic reader

New words (round 9, this track):

1. «صور الساحات في سلّم الكؤوس» (What's new tile: arena pictures on the
   Trophy Trail). سلّم الكؤوس is the Trail's name already. No verb, so no
   masculine or feminine form to choose. Alternatives: «لكل ساحة صورة في
   سلّم الكؤوس» (each arena has a picture), «صور الساحات على سلّم الكؤوس»
   (على for في), «ساحاتك مرسومة في سلّم الكؤوس» (your arenas, drawn).
2. Classic only (never shown in the Golden Age, kept because every line has
   both languages): «كل ساحة مكان جديد» (every arena is a new place) and
   «ابحث عن معلَمها في النهر.» (look for its landmark in the river; ابحث
   in the masculine the game uses; معلَم with its fatha). Alternatives:
   «لكل ساحة مكانها الجديد», «انظر إلى معلَمها في النهر.».

Looks (pictures in the owner folder):

3. The Golden Age's Trail pictures: the fountain court; palms and a well;
   dunes and a trader's scale; the spice souk at night with spice cones
   and two lanterns (no moon, no stars); a copper pot over coals; an orange
   tree between cypresses; dyers' vats and drying cloth; the palace: an
   arcade of round arches with rose beds and cypresses; the Atlas peaks and a
   loom; a fruit cart in the orchard; a lantern stall at night. Does any
   read as a place of worship (the palace arcade in particular) or as
   unwelcome?
4. Not changed here, for the reader's eye: the Golden Age's top arena is
   named «مدينة الأهلّة» (the city of crescents) since round 7. Nothing
   draws a crescent there; is the name itself welcome?

## Needs the rules release (round 10, S44)

Nothing: the landmarks, emblems, far sets and pictures are drawn only.
