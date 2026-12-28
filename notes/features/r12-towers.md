# Round 12: towers you are proud to defend

(Joined with the other tracks, then changed again after three reviews: [r12-battle-look.md](r12-battle-look.md).
The fall's dust is the spells' `dustSkirt()` now (no `rollDust`, `tower-cloud`, `collapseDust` or cell 54), and the won crown is cell 56.)

Branch `r12/towers`. Drawing only: nothing in `src/game`, `src/net` or `server` changed, no version
number, tape or balance number moved.

## What a child sees

- **Castles, not brown boxes.** Every tower is four round corner towers from the ground to the roofs, a pale
  front wall between them, a broad gate, lit lamps in the front windows, a team course round the foot and under
  the battlement, and the team's banner over the gate. Classic roofs are four broad tiled steps with a bright lip;
  the Golden Age's are ten-ribbed domes like gourds, over courses of cream and honey stone.
- **Hurt towers look hurt,** in three steps that follow the health bar: a crack, missing bricks and a tipped roof
  (two thirds left); an open roof, two boards nailed over the crack, a torn banner, a dark lamp and a curl of smoke
  (one third); the door hanging open and a hole with a few warm embers (the last sliver).
- **A blow lands where it lands.** The nearest roof hops and rocks away from the attacker, the banner swings,
  chips fly off the struck side, and only the struck corner lights up. Before, the whole tower washed out to
  pale pink for five frames on every hit.
- **Shots have a kick:** the archer rocks back behind a small puff, the King's cannon rolls back under a round cloud.
- **The fall is a moment** (1.5 s, the King's 1.75 s): the walls shudder and sink, all four roofs tumble, bounce
  twice and come to rest, the crew hops clear, a low ring of dust rolls out and is gone, the won crown pops up out of
  the heap, and the team's flag stands up on the broken corner tower.

## Choices, and why

- **One matrix per part instead of more meshes.** Each keep vertex names its part (`aStage.z`, `PART` in
  towerCraft.ts) and the shader moves it by `uPose[part]`. A roof can tip, hop and tumble with no extra draw, in the
  shadow too. `towerMotion.ts` holds the small springs that write the matrices.
- **The heap's pieces fly in; nothing is swapped at the end.** The ruin's heap is built with its roofs and blocks at
  rest, and `towerCollapse.ts` gives each piece a closed-form flight from its place on the tower to that rest. Any
  frame rate, or a hitch, ends in the same tidy heap. The standing roofs hand over to the heap's in one frame, at the
  end of the 0.24 s buckle, with the lean they had. The old five falling chunks (five draws) are gone.
- **Shapes instead of tile pictures.** Roof courses, dome ribs, cracks and holes are geometry with painted shade, so
  nothing shimmers at any size. The wall sheet is four tall courses of three long blocks at low contrast: a course is
  about 7 px on a phone. Two textures fewer than before (the roof tiles and the crack sheet).
- **Cracks are nearly straight splits with splinters.** The first ones were zigzags and read as squiggles, on the
  Golden Age walls even as letters.
- **Boards lie side by side,** never crossed. The Golden Age King's banner was still an eight-point star made of two
  squares: it is a round gold rosette now.
- **Tiles that fly off are big, square-cut and inked.** Small round ones in the enemy's red read as drops.
- **Hit flash:** at most one every 0.36 s per tower (under three a second) however many blows land, and only within
  1.15 units of the blow (`uHit`). animate.ts still owns the flash; the keep's shader masks it.
- **Pale stone, snow and lamps roll off under the bloom threshold** (`litClampGlsl`, as the troops do): the marble and
  snow looks glowed without it.
- **The dust ring draws at its own depth** (no push toward the camera), so troops in front of the tower stand in front
  of it. It lives 0.48 to 0.68 s and fades all the way.
- **The ruin is low** and stays on the tower's own paving, because the lane opens there. The flag stands on the back
  left stub, clear of the red heap and of the King who climbs it after a loss.
- A battle that starts with a hurt tower (puzzles, twists) shows it hurt on the first frame, with no burst.
- Reduced motion: no shake, sway, kick or hop; a damaged roof simply sits tipped. The fall still plays (it is the
  event itself), with a still camera.

## Numbers

12-card fight at 390x844@2, top level (`tools/perf-budget.mjs`):

| | calls | triangles | textures |
|---|---|---|---|
| Classic before / after | 173 / 175 | 637,616 / 638,910 | 71 / 69 |
| Golden Age before / after | 184 / 186 | 664,600 / 673,146 | 70 / 68 |
| Classic, lowest level | 126 / 126 | 213,154 / 215,122 | 58 / 56 |

Empty battle: Classic 97 / 97 calls, 254,592 / 255,684 triangles; Golden Age 94 / 94, 251,764 / 260,112.
Script: +4.8 KB gzip over all chunks. All six towers stay under 60k triangles in every look, flair 2, ink included.

Atlas cells used: 52 brick, 53 roof tile, 54 dust, 55 smoke wisp (56 and 57 are free).

## How it was checked

- Films on a virtual clock, looked at after every change: about ten rounds, both editions, all 22 looks on one sheet
  each, the eight wardrobe trims with eight banner patterns, phone and tablet, top and lowest level, the guest's side,
  reduced motion, troops behind their own towers (the see-through windows still line up), and the King on his ruin
  after a loss.
- Tests: `towerMotion.test.ts` (springs, stages, reduced motion, frame rates), `towerFall.test.ts` (chips from the
  struck side, the flash limit, the stages, the one-frame hand-over, the dust's limits), `towerCollapse.test.ts` (every
  piece of every fall ends at rest in time, low and on its own ground), and the tower style tests, updated where they
  pinned an old look (stage thresholds, dome tessellation, collapse chunks).

## What is left

- On a hit, animate.ts still throws three grey chips from the middle of the tower and the hit sparks still burst at
  the crew's height, not where the blow landed. They belong to the hits track.
- The won crown (fx/pool.ts) is a large plain gold shape for about a second. It could be drawn finer.
- The tan flagstones round each tower are the arena floor's paint.
