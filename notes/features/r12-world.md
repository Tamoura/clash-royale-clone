# Round 12, track "world": the field looks like a place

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
  the flower looks, and now and then three doves cross with their shadows
  gliding under them. The stands rise together at a big spell; when a tower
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

@@NUMBERS@@

## How it was checked

@@CHECKED@@

## Left as it is

- The floor is 48 px a tile, as before. On a very large screen the blades
  soften.
- The clouds shade the ground and the water, not the stands and houses.
- The sky shows most on tall phones; on a wide tablet the stands fill the top.
- The pennants' cloth has no shadow.
