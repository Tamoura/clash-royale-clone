# Defenders behind your towers (S05) (2026-12-02)

Branch `r4/defenders-visible` (base db75fc8), round 4 "battle feel". The
battle rules did not change: `src/game` is untouched, SIM_VERSION and
PROTOCOL_VERSION stay 3, no new saved key, no new words on screen.

## The problem

The camera looks over your own towers. Their back turrets, the crew on
top and the King's canopy hid 2-3 tiles just past them on a phone, which
is where children place defenders. A Knight placed there showed only its
helmet, Archers only their hair, and a Wizard behind the King was gone.

## What changed

When one of YOUR troops stands behind one of YOUR towers, the part of the
tower that covers it thins out in a soft window the shape of the troop
(a capsule from its feet to over its head, a little wider than it). The
troop shows through in its own colours, face and all.

- At the heart of the window the tower keeps a quarter of its pixels in a
  fine, even weave; the edge is soft. Outside the window the tower is
  untouched, outline included, so it still reads as a solid tower.
- Only the parts of the tower nearer the camera than the troop thin out.
- The window covers the keep, the King's cannon and the crew on top (the
  cast crew; the hand-built crew used when the character pack fails to
  load stays solid).
- It opens and closes over 0.2 s, at once with reduced motion. A troop
  opens it once a fifth of it is hidden and keeps it until less than a
  tenth is (no flicker at the edge). A falling tower shuts its windows.
- Enemy towers never thin out and the opponent's troops never open a
  window. "Yours" is the side at the bottom of the screen, so in a friend
  game the guest's own towers and troops work the same on the turned
  board.
- Up to 4 troops show through one tower at once.

## How it works

- `render3d/seeThroughShader.ts`: the window in GLSL. Each material that
  carries it has up to 4 windows (feet and head in CSS px from the canvas
  centre, a radius, the troop's depth, a strength). A pixel inside a
  window, and nearer the camera than the troop, is dropped by a 4 x 4
  ordered-dither threshold. Dropped pixels write no depth, so every layer
  of the tower drops the same pixels and the troop, drawn as usual, shows.
  With no window open the shader returns at once.
- `towerCraft.ts` (keep material) and `cast/bake.ts` (a tower crew's cast
  material only: `castMaterial(map, side, { see: true })`, asked for by
  the crew provider) install it. Program keys: `tower-keep-v2`,
  `cast-v4-see` for crews; field troops, portraits and the ghost compile
  `cast-v4` with no window and no discard, so tile-based tablet GPUs keep
  their early depth test for every troop draw (round 4 review). The
  shadow pass is unchanged.
- `scene/views/seeThrough.ts`: "is it hidden". Each of your towers keeps
  its outline on the screen plane (rows of screen-up height with their
  screen-right extent), made once from the keep's own triangles, the
  cannon and a box where the crew stands. `hiddenShare` says how much of a
  troop's screen box that outline covers, for a troop behind the tower's
  axis. `updateSeeThrough` eases each troop's window and writes the
  uniforms.
- `scene/views/seeCollect.ts`: picks YOUR standing towers and YOUR troops
  on stage each frame. `towers.ts` builds the outline for your own towers
  only (`seeTowerOf` is null for an enemy tower or a falling one).
- `scene3d.ts` runs it each frame just before drawing, through
  `seeFrame()` in `seeCollect.ts` (collect, then open, fade or shut).
  `scene.seeThrough.on` (internal) switches it off for staging. Tests pin
  both the frame (your Knight behind your left tower opens that tower's
  window and only that one) and that `render()` calls it before it draws.

## Window or see-through outline: tried both, measured

Both were built and staged on the same frames: 390x844, Classic
(Practice Meadow) and Golden Age (the souk look of `barbarian-bowl`), a
Knight, a Wizard and Archers behind your left tower, the King and your
right tower, in three turns so each troop stands behind each tower (6
frames). Each frame was drawn four
ways in one go, so the pose is the same. "Shown" is the share of the
troop's own pixels that show; "look" is the mean colour error against the
same troop with the tower taken away (0-255, lower is truer); "tower
changed" is the share of your towers' pixels that change.

| | shown (side towers) | shown (King) | look (side) | look (King) | tower changed |
|---|---|---|---|---|---|
| Before | 0.48 | 0.14 | 40 | 67 | 0% |
| Window (shipped) | 0.76 | 0.64 | 21 | 33 | 1.2% |
| Team-colour outline | 0.75 | 0.64 | 51 | 67 | 0.3% |
| Both | 0.81 | 0.72 | 35 | 50 | 1.2% |

Over the full staged set (48 frames: both editions, phone and tablet,
host and guest, two looks each) the window takes a side-tower troop from
0.48 to 0.77 shown and a troop behind the King from 0.16 to 0.66, with
the look error about halved (40 to 20, 68 to 31).

Cost, the same 4 troops behind towers:

| | draw calls | triangles (L0) | triangles (L4) | frame time at L4 |
|---|---|---|---|---|
| Window | +0 | +0 | +0 | same as off, within noise |
| Outline | +4 (one per troop) | +42,000 | +21,000 | within noise |

Frame times were taken in software rendering (Classic 218 ms off, 211 ms
with the window; Golden Age 418 and 414 ms): only "no measurable
change" means anything there, not the numbers themselves.

The window was chosen: it shows the real troop (its colours and face,
which is what a child recognises), costs no draw call and no triangle,
and does not look like the see-through card preview a child sees before
placing (a ghost would say "not placed yet"). The outline turned your
troops into pale ghosts and, on your own team-colour roofs, a team-colour
shape had little contrast. The outline prototype lived in the staging
script only and is not in the game.

## Not done

- Lowering your own towers' roofs (optional on the card). The window
  already shows the troop, and lower roofs on your side only would make
  your towers look different from the opponent's.
- The window covers troops only. Your own buildings (a cannon placed
  behind a tower) and the drag preview stay as they were.
- The guest view was checked by staging (turning the board in a bot
  battle), not in a real two-tablet friend game.
- Frame times come from software rendering; a real low-end tablet would
  give the true cost (expected tiny: a few uniform reads per tower pixel
  while a window is open, nothing otherwise).

## How it was checked

- `npx tsc --noEmit`: clean. `npx vitest run`: 212 files, 3,150 tests,
  all passing (base 210 / 3,127). New: `seeThrough.test.ts` (is it hidden
  on a plain block and on the real towers, host and guest; enemy towers
  never get a window; only your towers and troops are collected, in
  either view; windows open, fade, close, cap at 4, shut when a tower
  falls) and `seeThroughShader.test.ts` (the shader parts and the
  dither).
- `git diff db75fc8 -- src/game`: empty.
- `npm run perf:budget` (dev build with the test hook, served by the
  production relay), base db75fc8 then this branch, every run within
  every gate. Empty battle: the same (98 / 102 / 105 / 111 calls,
  251,234 / 276,302 / 254,582 / 272,762 triangles). 12-card fight:
  174 / 178 / 196 / 203 calls before, 175 / 178 / 196 / 202 after;
  triangles within 132 of the base (ambient effects).
- Staged frames at DPR 1 (390x844 and 1024x768, both editions; Classic
  Practice Meadow and Lantern Summit, Golden Age `training-camp` and
  `barbarian-bowl` looks; day and night; host and the guest's turned
  board), a Knight, a Wizard and Archers behind each of your towers, each
  troop behind each tower, before (db75fc8) and after: 96 frames each.
  Looked at side by side: every troop shows through, the towers keep
  their outline and colours, enemy towers never change. The troops were
  stopped (speed 0, staging only) and both sides kept without Sparks.
  The guest board was staged with `setViewpoint("enemy")` after the
  battle starts, then rebuilding the views (the dev `?viewpoint=` aid is
  reset when a battle starts).
- The shipped production build (`npm run build:all`, `NODE_ENV=production
  node dist-server/relay.mjs`, no test hook): a bot battle in each
  edition at 390x844, a Knight dragged from the hand to just behind your
  left side tower. In Classic the Knight's body showed through the crew
  as it landed; it then walked out toward the bridge and the window
  closed. No page or console errors in either edition.

## Arabic

No new or changed words.
