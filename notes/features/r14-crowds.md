# Round 14: crowds you can tell apart, and nobody hidden

Branch `r14/crowds` from be3b2f5. Drawing only: nothing in `src/game`,
`src/net`, the server, the versions, the tapes or the balance changed.
Judged on an upright phone (390x844) first.

## What a child sees

- **A swarm is fifteen little friends.** Skeletons (Classic) and militia
  (Golden Age) no longer all look the same. Each wears one of three caps, in
  one of three close shades of the team's colour, is a touch smaller or
  bigger than its neighbour, and they bob one after another. Classic: a hood
  with two little round ears (also on the card's picture), a bobble, or a
  round pale crown. Golden Age: a turban with a round crown, a tall felt cap,
  or a flat crown with the cloth's tail at the back. Every head has a dark
  edge of its own, and the hoods sit back so the enemy's faces show.
- **Bats** wear a little team cap in Classic too (the Golden Age ones had
  it), have pale lilac wings and fly at three heights: five bats, not one
  dark ribbon.
- **Castles wear a deeper shade** of red or blue than troops, so your blue
  crowd stands clear of your blue King's roofs. It is always so: nothing
  fades or changes while a troop walks by.
- **A swarm behind your own castle** shows through one window as wide as the
  pack (it was four of the fifteen at most), without specks of dark ink over
  it. When the pack parts round the King, he is whole again between them.
- **Nobody under the gate.** The Marble Run's gate is four low posts with a
  glass marble each and a lit track along both edges. The Golden Age's
  bridges have a lantern on a low post at each side in place of the arch.
- **Health numbers** sit on a plate a third smaller, with digits as big as
  ever. When a troop stands behind one, the plate turns to glass and only
  the digits stay.

## Choices, and why

- *Caps, not only shades.* Shades alone still gave a patch of one shape. A
  pale mark in a dark ring is what the camera, which sees the tops of heads,
  tells one head from the next by.
- *Still plainly red or plainly blue.* A first version with paler marks and
  blacker edges counted as well but took too much of the team's colour away
  (Golden Age 31 to 34 percent of the swarm's picture); the shades, marks
  and edges were drawn back until it was near the old share.
- *The three caps are one bake.* They share the card's geometry and its one
  draw; the shader leaves out the two a mate does not wear
  (`cast/mates.ts`, `teamCode` in `cast/bake.ts`). No texture, no draw, no
  second program.
- *By place in the pack, never by chance* (`mateOf(e.id)`), so replays and
  both players of a friend game see the same crowd.
- *Three beats* (`swarmLeader`): members copy the pose of the first unit on
  their beat, so a swarm poses three skeletons where it posed one.
- *A deeper castle* (`towers.ts` CASTLE_SHADE) *instead of a rim or a fade.*
  A castle that paled whenever its own troops were near was built and looked
  at: it looked ruined, and changed all the time in a real fight.
- *Open gates instead of a gate that turns glassy.* The bridges are where
  the battle is, so a glassy gate would have been glassy nearly always, and
  see-through speckle over heads is not clear sight. `arena.test.ts` now
  holds every sculpted bridge to it: nothing over the deck, posts under a
  head. The timber, stone and ice bridges were already open.
- *Plates stay over their bars.* Below the bar or beside it they would cover
  the ground where troops are placed behind the towers, so they shrank and
  learnt to thin instead (`towerHp.ts` `thin`).

Tried and left out: caps with a flopped tip and a pompom (a red one looked
like a winter holiday hat); a stripe from brow to nape (it bent into an arc
on a round head, too near a crescent); the paling castle; a window that kept
the four likeliest members of a pack (it was what hid the rest).

## Numbers

All from real frames at 390x844@2, before is be3b2f5.

**Heads told apart.** A Bone Swarm of each side, looked at from 1 to 3.5 s
after it lands. Two overlapping heads count as one unless the edge between
them shows (a colour step of 14 or more within 2 px, along 60 percent of the
way). Mean, of 15:

| Scene | Yours before | Yours now | Theirs before | Theirs now |
|---|---|---|---|---|
| Classic, the Marble Run | 3.3 | 14.8 | 9.8 | 13.5 |
| Classic, a green meadow | 3.8 | 15.0 | 8.8 | 13.8 |
| Golden Age, green court | 15.0 | 14.5 | 13.3 | 14.8 |

(Under 15 now is mostly heads out of sight behind others: 14.0 of the 15 were
in sight in the red Classic crowds, 14.5 and 14.8 in the Golden Age's.)

**Blue before blue.** Light contrast of the swarm's hoods against their own
castle's roofs: Classic Marble Run 1.5 before, 2.6 now; Classic meadow 1.6
and 3.2; Golden Age 1.8 and 3.2; red before red 1.5 to 1.6 and 3.0 to 3.1.
The castle's hue moved less than 6 degrees (tested in every look and
palette).

**Team colour's share of the swarm's picture.** Golden Age 50 and 54 percent
before (yours, theirs), 47 and 48 now; Classic meadow 85 and 76 before, 62
and 79 now; Classic Marble Run 87 and 73 before, 88 and 57 now.

**Cost.** One frame of a fight with a Bone Swarm on each side and ten more
cards, the live build and this one taking turns in one browser; measured as
the processor time of the browser's own graphics process (software drawing),
since other work ran on the machine: L4 +0.3 percent, L3 +2.5, L2 +3.3, L0
+2.1 on the Marble Run; Golden Age L4 -2.9, L3 -2.3, L2 +3.5 (L0 not run).
Script a frame: the same within the noise (12 to 18 ms either way). The
shipped script grows by 1.6 kB gzip, the style sheet by nothing. No texture,
no draw call, no second program for the caps.
`tools/perf-budget.mjs`, 12-card fight at 390x844@2: Marble Run 187 calls,
636k triangles, 74 textures; Golden Age (the green court) 187 calls, 673k
triangles, 73 textures; every gate holds.

## Left

- A pack marching two abreast to a bridge still overlaps head over head: it
  reads as heads, but not as bodies. Only standing further apart would
  change that, and where they stand is the battle's.
- Red hoods are seen from the front, where the pale marks sit half behind
  the brow: blue crowds gained more than red ones.
- Classic minions keep their small bandana; on the Marble Run's violet floor
  their grey bodies are the least clear troop left.
- A glass plate still lays its digits over a face now and then.
- The hand-built stand-in skeleton (a battle that starts before the models
  are in) keeps its one old hood.
- Not seen on a real phone yet.
