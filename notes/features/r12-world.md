# Round 12, track "world": the field looks like a place

(Joined with the other tracks, then changed again after three reviews: [r12-battle-look.md](r12-battle-look.md).
Doves cross less often now, and never start over a crowded fight.)

Branch `r12/world`, from a9759dd. Drawing only: `git diff a9759dd -- src/game
src/net server` is empty; no version, tape or balance number moved.

## What a child sees

- **The floor is painted.** Every arena lies half in warm sun and half in
  cool shade, in large soft shapes. Classic: ragged mown bands, blades,
  tufts and flowers; ripples in the beach sand; carved snow drifts with
  sledge tracks; cracked ice with skate marks; warm stone with smouldering
  seams; lavender in loose rows; sun spots under the great trees; puddles
  with the sky in them. The Kite Workshop's yard has a real boardwalk
  between its towers instead of loose planks lying about.
- **Eleven different Golden Age floors** instead of one paving in eleven
  colours: sand blown over honey flags, grass in the oasis joints, big
  terracotta slabs under dunes, small souk bricks, veined marble with rose
  petals, olive-wood boards, crazy slate with snow in its cracks, petals on
  the rose court, glazed tiles in the medina.
- **Paths are worn into the ground**: the sunny edge throws a cool shade in,
  the other catches light, grass leans over it, stones lie along it, and the
  turf is bare where feet gather (bridge heads, tower fronts).
- **Shadows have a shape.** A troop's or a tower's shadow has a clear edge
  and is cool and see-through; under feet and round tower walls it is dark
  and short.
- **The river has depth**: dark in the middle, clear at the shores, foam
  that washes out from every bank, pier and island, small glints, the shade
  and mirror image of the bridges and the island. The kilns' molten glass is
  crust and cracks round a hot current, and it warms the stone beside it;
  the bay's ice is deep and clear with bubbles.
- **Behind the far king**: three soft lines of hills with sunlit crests, a
  painted sky with round toy clouds that slide by, two little workshops with
  gables and trees between them (one long red roof read as a stripe), wheat
  hills behind the windmills, a paved forecourt with clipped trees in the
  Golden Age towns. The dark smear behind the scoreboard is a light veil now.
- **It is alive**: cloud shadows drift over the field, grass sways, team
  pennants stream on the far stands and the kerb, butterflies wander over
  the flower looks, and now and then three doves fly along the side of
  the field, clear of the lanes and without shadows. The stands rise together at a big spell; when a tower
  falls, the winners' fans jump high and the others clap along.

## Choices, and why

- **Mean brightness did not move.** The painter tints and carves freely, then
  `calmFloor` puts the open court's mean back on the look's own value, so
  troops stand off every floor as the older tests asked (they now measure
  every open tile instead of six spots). A new test holds each floor's
  sunniest and shadiest fifth: clearly different, no tile far from the mean,
  shade bluer than sun, both teams' colours clear of either. On screen the
  courts are 0.94 to 1.06 of what they were; only the Glass Kilns changed on
  purpose (1.19: its dark floor under a night sky tired the eye).
- **One small shader patch, `fieldLight.ts`**, lights everything flat (court,
  apron, far ground): cool shade, clouds, the flock's shadows, soft patches
  on the plain ground, the glow of a molten river. No extra pass, texture or
  render target. The clouds are one uniform shared with the river; troops and
  towers never darken under them.
- **Nothing recompiles when quality steps down.** Clouds, wings and sway stop
  through uniforms and `visible`, so the governor's prepared light state
  (post.ts) still fits.
- **Kite Workshop, Windmill Gate and the Golden towns** may use up to 2,700
  triangles for their far set (was 2,000); the arenas as a whole draw fewer
  than before (the old overlapping ground discs and the half-sphere sky are
  gone).
- **Overtime lightning**: it flickered about six times a second over the whole
  board. It is one soft swell now, tested. (Still none with reduced motion.)
- Doves and gulls are pale and the flock is three: dark birds from above read
  as bats.
- The lavender arena's light turned from violet to a warm evening, so its
  floor is lilac, not neon, and your blue stands off it.

## Quality levels and reduced motion

| | L0 | L1-L2 | L3 | L4 |
| --- | --- | --- | --- | --- |
| Painted floor, river, backdrop | yes | yes | yes | yes |
| Cloud shadows, pennants, wings, sliding clouds | yes | yes | yes | still / none |
| Swaying tufts | yes | yes | no tufts | no tufts |
| Crowd gasp and tower wave | yes | L1 | no | no |

Reduced motion: clouds and sky at 30%, grass and pennants at a quarter of the
pace, butterflies slow, no flock, no lightning. Night (and the night sets):
wings sleep and clouds barely shade.

## Numbers

`tools/perf-budget.mjs`, 390x844@2, before -> after (gates: fight 450 calls,
850k triangles, 110 textures; empty 220 calls, 300k):

| | empty calls | empty triangles | 12-card fight calls | fight triangles | textures |
| --- | --- | --- | --- | --- | --- |
| Classic, L0 | 97 -> 96 | 254,592 -> 252,998 | 175 -> 177 | 637,824 -> 636,284 | 71 -> 71 |
| Golden Age, L0 | 92 -> 95 | 251,740 -> 251,312 | 184 -> 187 | 664,592 -> 664,168 | 70 -> 70 |
| Classic, L4 | 67 -> 66 | 111,359 -> 110,353 | 126 -> 127 | 213,184 -> 212,202 | 58 -> 58 |
| Golden Age, L4 | 65 -> 64 | 109,195 -> 108,605 | 137 -> 138 | 228,404 -> 227,748 | 57 -> 57 |

- All 22 looks at L0 pass every gate (`--looks all`): fight 173 to 193 calls,
  632k to 670k triangles, 70 to 72 textures; empty 93 to 100 calls, 247k to
  272k triangles. The two winter fields (272k) are over the soft 260k target,
  as they were (ice 274,518 before), and under the 300k gate.
- The tool's second fight (round 11 cards) reads about 260 or about 295 calls
  on both builds: the second when a frame lands on the beetles hatching.
- Frame time in the fight on the software renderer (`--frame-time 1`, where every
  pixel costs CPU): L4 111 -> 112 ms (mean of three runs each), L0 446 -> 461 ms.
- Script, sum of all built files under gzip -9: 801,438 -> 807,366 bytes,
  **+5,928**.
- Floor paint: about 1.1 times the old time in Classic and 1.4 times in the
  Golden Age (189 and 182 ms, mean of the looks), once per arena, then cached.
  It was 1.7 times before the slow noise moved to a coarse grid.
- Rebuilding the arena ten times over leaves the renderer's geometry, texture
  and shader counts where they were after the second time (61, 36, 72).

## How it was checked

- `npx tsc --noEmit` clean; the whole suite green in three parts: 381 files,
  5,587 tests (`src/render3d` once more after the last edit).
- New tests: life.test.ts (clouds, sway, wings, flock, the shader patch, one
  swell of lightning, fans and gasp) and, in arena.test.ts, the sun and shade
  test above for all 22 floors.
- Looked at, before and after: all 22 looks at 390x844; tablets 1024x768 and
  820x1180 in both editions; night; the guest's end; the Home pictures; the
  lowest level; reduced motion. No page errors.
- Same scene, same frames, before and after with `tools/filmstrip.mjs`: a
  melee at Windmill Gate, a tower falling on Sledge Hill, a ranged fight in
  the dunes, a quiet court in the palace on a tablet.

## Left as it is

- The floor is 48 px a tile, as before. On a very large screen the blades
  soften.
- The clouds shade the ground and the water, not the stands and houses.
- The sky shows most on tall phones; on a wide tablet the stands fill the top.
- The pennants' cloth has no shadow.
