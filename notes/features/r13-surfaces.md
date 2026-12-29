# Round 13, surfaces: bricks, boards, worn metal and glaze you can almost feel

Branch `r13/surfaces`. Drawing only: nothing in `src/game`, `src/net` or `server` changed, no version
number, tape or balance number moved.

## What a child sees

- **Castles built of stones.** Every wall is laid in round-shouldered blocks, each its own quiet tone, with worn
  edges that catch the light. The plinth is a course of small bricks, the deck is boards or slabs, the door is
  planks with nails.
- **Roofs that shine.** Classic roofs are rows of round glazed tiles; the Golden Age's domes are laid in small
  glazed tiles with a soft window of light on them. The light drifts very slowly.
- **A hurt castle chips.** At each step of damage more stones have lost a corner or split, under the cracks, holes
  and boards that were there before.
- **Metal looks like metal.** Helmets, armour, shields, blades and brass take a dark skyline and a bright sky, slide
  as the troop turns, and carry a few fine scratches. Skin, cloth, hair and bone stay clean.
- **The town is built too.** Kerbs are a run of cut stones, the stands and the wall behind the far King are laid
  stone, stalls and benches are boards, cottages and flat-roofed houses are limewashed, with a few bricks showing
  where it has come away.

## How it works

`src/render3d/look/surface.ts` holds all of it.

- **One texture**, eight sheets of 128 px (blocks, planks, metal, worn stone, plaster, roof tiles, small glazed
  tiles, weave), painted in code once and shared by everything. Each texel holds a slope (two channels), wear, and a
  mask (how well a shiny spot shines, or how much damage a stone takes before it chips).
- **A piece says what it is made of** by one number per vertex (`SURF`). Its place on the sheet is worked out when it
  is built, in world units, so a course of stone and a board are one size everywhere. A plain box of stone shows whole
  blocks on every face (`blockUv`): its real edges are the worn edges of the stones.
- **Scenery needs to say nothing.** `sceneSurf` reads the material off a piece's colour and shape: brown boxes and posts
  are wood, bright yellow is brass, pale and grey boxes are cut stone, a pale box the size of a house is plaster. Leaves,
  snow, cloth, painted shadows and thin strips stay plain. A builder that knows better sets `Sculpt.surf`.
- **The shader** tilts the normal (so the toon bands bend round a brick), paints lit and shaded edges with one drawn
  light from the upper left, and lets metal and glaze reflect a small drawn sky. No cube camera, no new draw calls.

For another builder: `Sculpt` and `sculptMaterial()` (views/towerCraft.ts) do it by themselves. For your own merged
geometry, add the attribute `layPiece(geo, placed, sceneSurf(geo, color), n)` as `aSurf` and wrap the material in
`withSurfaces(...)`.

## Choices, and why

- **Sheets instead of flat paint, but drawn like the rest.** Joints, shoulders and boards are as wide as two or three
  screen pixels on a phone. Fine grain was tried and was only noise there.
- **The colour sheet of the walls changed with it**: six courses of four blocks where there were four of three. One
  block was as wide as a round tower, so a tower showed bands and no stones.
- **Nothing shimmers.** Every sheet averages to a flat, plain surface (tested), so its mip maps fade the detail out as
  it gets small.
- **Glaze keeps the team's colour.** The first glint laid a pale veil over the domes and turned the red pink. The light
  now lifts the colour itself; only a small spot is white.
- **No dark middle in a highlight.** The first drawn sky had a dark zenith and gave round helmets a pupil, like an eye.
- **Scratches all lean one way**, so two of them never make a cross, and stones are laid in bond, so four corners never
  meet in one. `src/ui/ornaments.test.ts` holds both.
- **Under the bloom line.** Shine and glint come before the soft roll-off that already keeps lit things from glowing.
- **Calm.** The drawn sky goes round once in 21 seconds and stands still with reduced motion.

## Who gets it

`surfaces` in quality.ts: 2 at L0 and L1. 1 at L2: the castles' stones, boards and tiles (without the bent normal, the
chips and the wandering gleam) and the troops' metal; the scenery stays plain, because it covers the most pixels. 0 at
L3 and L4, where the shaders are the old ones to the letter and the texture is never painted.

A battle that steps down in the middle keeps its shaders and switches the detail off by a uniform, so nothing is built
in a fight. A step up from the lowest levels repaints the walls' colour sheet in place.

## Changed when the round was joined

- No bricks on cloth or in the dark: a backdrop piece's name says what its colour does not (`namedSurf`: awnings, sails,
  tents, straw and sand stay plain, boats are boards), and nothing darker than a doorway shows stones.
- The islands in the river and the Marble Run's bridge plates are plain: they lie in the middle of the fight.
- Roof tiles take a third of the white glint they had: on the King's flat roof it made a parasol's stripes.
- A stone's lower edge no longer catches the rim light.
- The Golden Age kerb keeps round 12's gold.

## Numbers

`tools/perf-budget.mjs`, 390x844@2, top level, 982a169 -> now, as calls / triangles / textures (gates: fight
450 / 850k / 110, empty 220 / 300k). All pass.

| | empty battle | 12-card fight |
|---|---|---|
| Marble Run (Classic) | 99 / 249,934 / 41 -> 99 / 249,934 / 42 | 177 / 633,056 / 74 -> 179 / 633,484 / 75 |
| Spice Souk (Golden Age) | 100 / 260,140 / 41 -> 100 / 260,140 / 42 | 194 / 673,510 / 73 -> 193 / 673,364 / 74 |
| Kite Festival (Classic, day) | 98 / 257,610 / 41 -> 98 / 257,610 / 42 | 178 / 641,180 / 74 -> 177 / 641,042 / 75 |
| Training court (Golden Age, day) | 95 / 259,606 / 41 -> 95 / 259,606 / 42 | 189 / 672,976 / 73 -> 189 / 672,968 / 74 |

Frame time, the same staged fight in both builds, taken in turns on software drawing (390x844 at 1x; milliseconds,
today -> now). The machine was busy with other work, so the fast eighth of the frames says more than the middle one.

| | middle frame | fast eighth |
|---|---|---|
| L0 Spice Souk | 271 -> 302 (+11%) | 229 -> 249 (+9%) |
| L0 Marble Run | 301 -> 354 (+17%) | 249 -> 267 (+7%) |
| L2 Spice Souk | 151 -> 154 (+2%) | 145 -> 147 (+1%) |
| L2 Marble Run | 164 -> 161 (-2%) | 144 -> 146 (+1.5%) |
| L4 Spice Souk | 85.3 -> 86.6 (+1.5%) | 80.7 -> 80.7 (0) |
| L4 Marble Run | 78.3 -> 78.1 (0) | 76.0 -> 74.9 (-1%) |

L3 was not timed: it compiles the same shaders as today (tested), like L4.

Script: 829,364 -> 836,292 bytes gzip -9 over all chunks (+6.9 kB).

Start of a battle: whole-start timings on this machine swung by several seconds between two runs of the same build
(9.6 to 14.4 s), too much to say anything. Timed alone with the processor slowed 4 times: six castles take 431 ms where
they took 488 (first go, Classic) and 538 where they took 495 (Golden Age); painting the sheets takes 80 to 150 ms, once
a page, when the arena behind the menus is first drawn and not when Battle is pressed. The integrated build should
be timed again on a quiet machine.

## How it was checked

- Nine rounds of filming and looking, both editions, phone (390x844@2) and tablet (1024x768@1.5), the same staged
  fight with whole, hurt and nearly beaten towers. Six final pairs stand next to today's build.
- 18 of the 22 arena looks were seen. Not seen: Classic `bone-pit` and `spell-valley`, Golden Age `builders-workshop`
  and `jungle-arena`. The scenery behind the far King got its surfaces after most of those films, so with it only four
  looks were seen: both street arenas, the Kite Festival and the training court.
- Medium and lowest level; a battle started at the lowest level, taken up to high, down to low, to medium and back, and
  a lost graphics context in the middle of it: every picture came back whole. Program and texture counts settle.
- An empty arena, three stills over four seconds: the light drifts, the stones stay put. That nothing crawls while the
  camera shakes rests on the mip maps and the test that every sheet averages to plain; it was not filmed.
- The built game (shader text is packed only there) in both editions at high, medium and low: no shader or page error.
- Tests: `look/surface.test.ts` (the sheets are the same everywhere, average to plain, tile; who gets what; the old
  shader to the letter at the lowest levels; no new shader on a step down; glint before roll-off; what is wood, brass,
  stone, armour and what never is, both team colours among them), and the ornament guard. `npx tsc --noEmit` clean; both
  halves of the suite green (195 + 194 files, 5,674 tests).

## What is left

- Judged from software drawing on a server. The glint and the frame rate need a look on a real phone.
- The online guest's view was not filmed; the code has no side in it.
- Not three battles in a row this time: nothing is made per battle beyond what was, but the joined build should check.
- A game that steps down from the top level keeps the bigger shaders until the page is opened again (their detail is
  switched off by one test per pixel).
- Things built from plain `toon()` meshes stay flat: the Golden Age bridges' arches and rails, and the brown forecourt
  behind the far King, which is one painted picture.
- Creatures and buildings shine only where they are bright steel or brass: the cannon's dark iron barrel does not.
- The street's houses in the two night arenas are painted cards of their own and do not use this.
- Script is 0.9 kB over the 6 kB a track was given.
