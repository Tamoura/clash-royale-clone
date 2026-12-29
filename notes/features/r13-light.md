# Round 13, lamps, windows, a moonlit sky (the smaller round)

Drawing only: `src/game`, `src/net` and `server` are untouched; no version, tape or balance number moved.

The owner looked at the first light track on a phone held upright and was not convinced: it laid a pale veil over the
court. This is what stayed after the cuts, and what was cut and why.

## What a child sees

- **Lamps, windows and signs glow** in their own colour, small and warm. In a night place half of them burn when the
  battle opens and the rest come on, one after another, in the first three seconds. In a day arena the same happens as
  evening falls, house by house.
- **The night sky is blue**, and the moon is bright, with grey seas on its face and a round of blue light about it.
- **A few slender rays**: low sun between the trees, the workshops and the palms; moonlight over the roofs of the night
  streets. Never over the court.
- **A calmer Comet.** The ground shakes a third less, and the health numbers stand still while it does.

## The court is round 12's

Measured on the same frame, 390x844@2, over the court (0,380 to 780,1420): in all 22 arenas, opening and evening, the
mean saturation is within 0.6 of a point of round 12 and the bare floor as calm (its edge measure from 2.4 percent below
to 1.2 percent above). The darkest 5 percent is as dark or darker in 40 of the 44 pictures. In four it reads one step of
255 lighter, 0.1 to 0.6 of a step when measured finely: Pebble Lighthouse, the Glass Kilns and the Medina at the opening,
the Marble Run in the evening. What had made the haze, each found by switching one thing off at a time:

| Cause | What became of it |
| --- | --- |
| A film table that lifted black into colour, turned sand and stone moonlit and rolled off the highlights | gone: the final pass is round 12's |
| Cones of light under every lamp, lit dust, a column of light over each big spell | gone |
| Halos 2 units wide with a lift of what lay behind, one for each of a street's 200 windows | halos are hardly wider than their lamp, and the street's cards need none |
| Pools of 3.5 units reaching in over the kerb, brightening the floor by three quarters | pools end 0.8 of a tile inside the edge (`RIM_REACH`), and are weaker |
| Stronger, wider bloom by night, and lamp cores at 1.7 | round 12's bloom; cores at 1.15, only just over the line |
| A stone's lower edge caught the rim light: a pale line under every block of the kerb | the normal never bends toward the ground (look/surface.ts) |

## What it costs

On an upright phone, twelve of the newest cards fighting: 266 calls and 647k triangles in the souk, 272 and 604k in the
Marble Run, 262 and 608k in the Windmill Gate, all inside the budget. Against round 12, drawn in software: from 2 percent
faster to 6.4 percent slower a frame (the slowest is the Marble Run at L2). The script grew by 21.9 kB gzipped, all of
round 13 together. No real phone was measured.

## How it works

- `arena/lamplight.ts`: `lampGlass` (the lit glass of the glow material), `harvestLamps` (finds every lamp in the
  finished set, so a new builder's lamp is lit without asking), `eveningAt` (which burn now). The street's cards
  (`street.ts`) hang on the same clock, `LAMP_UNIFORMS.uEve`.
- `arena/lightPools.ts`: pools, halos and the castles' windows, one instanced draw each.
- `arena/beams.ts`: the rays, one draw, in eight looks. `offCourtGlsl` is what keeps light off the court: 0 over it and
  its kerb. The pools use it too, turned a little inward.
- `beams` in quality.ts: the rays at L0 and L1. The castles' windows have halos down to L2; below, they are painted lit.
- Nothing flickers: a lamp fades up once and breathes by 6 percent over four and a half seconds or more. With reduced
  motion lamps burn from the start and nothing breathes.

## Tried and left out

- **Lamps in the river** (a broken warm streak under each lantern by the bridges, in the river's own shader). On an
  upright phone it was a few pixels of glint beside the bridge's foam: nobody would notice. The river is round 12's.
- **Broad shafts of light** outside the court. On a tablet they read as milky bars over the stands.
- **Puddles, wet floor and mirror** (branch `r13/reflect`): not merged. The floor is dry and calm.

## Guards

`lamplight.test.ts` holds that nothing lies over the court: the pools' reach, the rays' mask, the halos' size, no lamp
found in the middle of the river (the street's cards share one unit quad there). `ornaments.test.ts` holds a full moon and
plain round halos.
