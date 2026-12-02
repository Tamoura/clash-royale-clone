# Overtime rules

These are the rules the game plays today (battle rules version 3,
`src/game/sim.ts`). The battle code calls Sparks "elixir"; players only
ever see "Sparks".

- A battle is 3 minutes (`BATTLE_DURATION` 180 s). The first two minutes
  run Sparks at the normal rate; the last regular minute runs them twice
  as fast (`DOUBLE_ELIXIR_AT` 120 s).
- The King's tower falling ends the battle at once. Otherwise, when the 3
  minutes are up, the player with more crowns wins.
- Crowns tied after 3 minutes: overtime. It is 1 minute
  (`OVERTIME_DURATION` 60 s) of sudden death: the first crown taken wins.
- All of overtime runs Sparks three times as fast (`elixirMultiplier`
  returns 3 whenever `state.overtime` is set).
- In overtime, troop and building attacks, and death blasts, hit crown
  towers three times harder (`OVERTIME_TOWER_DAMAGE` 3). Spells keep
  their usual tower damage and are not tripled.
- Still tied when overtime ends: the player whose most-damaged crown tower
  has more health left wins; equal health is a draw (`tiebreaker.md`).
- A mode with its own flat Sparks rate (Triple, Mega) keeps that rate the
  whole battle; overtime does not change it.
- Sparks: 2.8 s each at the normal rate, 5 at the start, 10 at most. The
  King's tower wakes when it is hit or a side tower falls.

What players see in overtime (`src/ui/phaseCalls.ts`, checked in both
languages):

- Banner: "OVERTIME!", "Next tower to fall wins!", "x3 Sparks", "Troops
  and buildings hit towers 3x", "Spells hit the same as before". A
  flat-rate mode leaves out the Sparks line.
- Chip under the clock: "x3 Sparks" and "Next tower wins!".

Checked against the same rules in round 4 (S64): the kids' guide and
slides in both languages (`Kids-Presentation/`) say only that a match is
3 minutes and give no overtime numbers; the README says "sudden-death
overtime on a tie, then a lowest-tower-HP tiebreak". Neither is wrong.
Older notes (`card-wave-3.md`, `sim-card-wave.md`) record the change from
the earlier 2-minute overtime (double Sparks, then triple) to these
rules.
