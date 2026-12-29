# Round 14: crowds you can tell apart, and nobody hidden

Branch `r14/crowds` from be3b2f5. Drawing only: nothing in `src/game`,
`src/net`, the server, the versions, the tapes or the balance changed.
Judged on an upright phone (390x844) first.

## What a child sees

- **A swarm is fifteen little friends.** Skeletons (Classic) and militia
  (Golden Age) no longer all look the same. Each wears one of three caps, in
  one of three close shades of the team's colour, is a touch smaller or
  bigger than its neighbour, and they bob one after another. Classic: a hood
  with two little round ears, a bobble, or a broad pale crown. Golden Age: a
  turban with a round crown, a tall felt cap, or a pale crown with the
  cloth's tail at the back. Every head has a dark edge of its own.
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
- **Health numbers** sit on a plate a third smaller. When a troop stands
  behind one, the plate turns to glass and only the digits stay.

## Choices, and why

- *Caps, not only shades.* Shades alone still gave a patch of one shape. A
  pale mark in a dark ring is what the camera, which sees the tops of heads,
  tells one head from the next by.
- *The three caps are one bake.* They share the card's geometry and its one
  draw; the shader leaves out the two a mate does not wear
  (`cast/mates.ts`, `teamCode` in `cast/bake.ts`). No texture, no draw, no
  second program.
- *By place in the pack, never by chance* (`mateOf(e.id)`), so replays and
  both players of a friend game see the same crowd.
- *Three beats* (`swarmLeader`): members copy the pose of the first unit on
  their beat, so a swarm poses three skeletons where it posed one.
- *A deeper castle instead of a rim or a fade.* Both others were built and
  looked at: a castle that paled whenever its own troops were near looked
  ruined, and changed all the time in a real fight.
- *Open gates instead of a gate that turns glassy.* The bridges are where
  the battle is, so a glassy gate would have been glassy nearly always, and
  see-through speckle over heads is not clear sight. `arena.test.ts` now
  holds every bridge to it: nothing over the deck, posts under a head.

Tried and left out: caps with a flopped tip and a pompom (a red one looked
like a winter holiday hat); a stripe from brow to nape (it bent into an arc
on a round head: too near a crescent); the paling castle; brighter ground
rings (the heads cover them, as in round 5).

## Numbers

NUMBERS

## Left

- A pack marching two abreast to a bridge still overlaps head over head: it
  reads as heads, but not as bodies. Only standing further apart would
  change that, and where they stand is the battle's.
- Red caps are seen from the front, where the pale marks sit half behind the
  brow: blue crowds gained more than red ones.
- Classic minions keep their small bandana; on the Marble Run's violet floor
  their grey bodies are the least clear troop left.
- The glass plate still lays its digits over a face now and then.
