# The Helper and Slower pace (S55, round 10)

Branch `r10/helper`, from ddbfdfe (rounds 1 to 9). Nothing in this track
changes the battle rules: `src/game` and `server` are untouched, SIM_VERSION
and PROTOCOL_VERSION stay 3.

## What it is

For the youngest player in the family, in solo battles only, and only once
a grown-up allows it for that player in the Grown-ups corner:

- **Helper**: a helper on the child's side. It shares the child's hand and
  Sparks and only defends: when an enemy troop is on the child's half and
  the child has not played for 2 seconds (battle time), it shows the card
  it will play for about a second with a small helper hand on that card,
  then plays it in front of the enemy. It never plays a card the child is
  touching, dragging or holding for its info; while the child holds a card
  it keeps that card's Sparks; while a finger is down on a card it waits.
- **Slower pace**: the whole battle at three quarters of normal speed. The
  battle's steps are exactly the same steps; they are only shown for
  longer. Replays play at normal speed.

## Done so far

1. `src/match/helper.ts`: the Helper's choices (BattleHelper): when it steps
   in (an enemy on the child's half that none of the child's troops is
   fighting yet, the child idle for 60 steps), which card (the cheapest
   card in the hand that can fight that enemy, first in the hand on a tie;
   never a spell, a tower-only troop or the Sparks collector), where (2.5
   tiles in front of the enemy toward the child's towers; a building a
   little nearer the middle), the one-second preview (30 steps), the rest
   after a play (2 s), and the touch rules. No randomness.
2. `src/match/assist.ts`: where each one works (helperFits, slowerFits) and
   the clock's rate (clockRate, SLOWER_PACE = 0.75).
3. Tests: `src/match/helper.test.ts` (idle 2 s, enemy on our half, never
   the touched card over a whole battle of random touches, shares Sparks
   and keeps the held card's Sparks, waits while a finger is down, the
   one-second preview, three helped battles taped and played back to the
   same end, the same touches give the same plays), `src/match/assist.test.ts`
   (the where-matrix; Slower pace runs the same steps in the same order
   with the same moves to the same end at 30 to 144 fps, a third longer on
   the clock, and its tape plays back the same at normal speed).

## Still to do

- The grown-up's switch (per player) and the child's two switches.
- main.ts wiring, the helper crest and the helper hand on the card.
- What's new line, browser checks, gates.

## Choices (and why)

- **Which card**: the cheapest that can fight the enemy. The point of the
  Helper is that a 6-year-old can "just attack": a cheap defender leaves
  the most Sparks for the child's own cards.
- **Not when the child's troops already fight that enemy**: the Helper is
  there for an enemy nobody is stopping, not to pile on.
- **A rest of 2 s after each of its plays**: it never empties the Sparks
  bar in a burst.
- **While the child holds a card, it keeps that card's Sparks**, so the
  child's own play never fails with "not enough Sparks" because of the
  Helper (that would cause the same tears as taking the card).
- **While a finger is down on a hand card, it waits** (its card stays
  shown), and plays once the finger lifts, if the child did not play.
- **Idle is counted in battle time** (60 steps): with Slower pace on, the
  Helper waits a little longer on the clock (2.7 s), which suits the
  youngest.
