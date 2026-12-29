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

## Numbers

NUMBERS

## How it was checked

CHECKED

## What is left

LEFT
