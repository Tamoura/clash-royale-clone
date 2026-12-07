# Round 11: Team up (S44, team play with a parent or buddy)

Track `r11/team-play`, from `r11/rules-core` (b9ae4b0). Part of round 11's
one battle-rules update (S44): SIM_VERSION 4 and PROTOCOL_VERSION 4 stay as
the foundation set them.

## Status

- [x] The sim: two players on one side (`src/game/team.ts`, seats in
  `src/game/battle.ts`), the computer that plays for two, tests.
- [ ] The server change on its own branch (`r11/team-relay`), merged.
- [ ] The session (lockstep with the computer inside), leaving and
  reconnecting.
- [ ] Screens: Team up in Play a friend, the guided first time, the
  battle's badges, results, the calm Play again, What's new, read-aloud.
- [ ] Gates, browser checks, owner pictures.

## The fair split (decided)

Each player has their own hand (their own deck of 8) and their own Sparks
bar. The side's towers, crowns and King's power are shared. Why: a shared
bar lets the quicker player (often the grown-up) spend everything first;
split hands let neither play the other's cards. The King's power belongs
to the team: either player may fire it when it is ready.

The computer plays for two: its Sparks fill twice as fast, and it thinks
0.6 times as long between plays (nearly twice as often). Its level is the
one the two choose.

### Measured (two near-random players against each level)

Near-random players (`src/game/pilot.ts`: a random affordable card on a
random legal tile every 3 to 5 s), 60 seeds, the Default deck:

| Level | One player alone | Team, think x0.5 | Team, think x0.6 (chosen) |
|---|---|---|---|
| Warm-up | 0.98 | 0.95 | 0.90 |
| Friendly | 0.63 | 0.60 | 0.78 |
| Steady | 0.38 | 0.27 | 0.42 |
| Fair | 0.18 | 0.13 | 0.17 |
| Tough | 0.00 | 0.02 | 0.02 |

(40 seeds: x0.75 made the team win 0.97 / 0.72 / 0.45 at Friendly / Steady
/ Fair, and x1 0.95 / 0.93 / 0.78; 60 seeds, x0.55: 1.00 / 0.60 / 0.27 /
0.13 / 0.02.) x0.6 keeps
each level close to what it means for one child, a little kinder at
Friendly. `src/game/team.test.ts` pins the bands on 20 seeds.
