# Family turns and Watch again (round 9: S42, S43)

Track `family-replays`, branch `r9/family-replays`, started from
094879b (rounds 1 to 8). This is a rebuild: the first round 9 build was
lost with its machine.

## Round 9

### Status

- [x] S43 tapes: both sides' moves, setup, end check (`src/match/tape.ts`)
- [x] S43 store: `cr-clone-replays`, progress, 5 battles, about 48 KB (`src/meta/replays.ts`)
- [ ] S43 wiring in main.ts, Watch again on results, the Watch screen
- [ ] S43 show-me clips, their tool and playback test
- [ ] S42 Family turns
- [ ] S42 Teach a grown-up
- [ ] What's new lines, gates, browser checks

### How a tape works

A tape (format 4) holds the setup (decks, levels, Sparks rate, tower
troops, King's abilities, a Crazy scramble's seed, the Studio champion as
it was, a challenge's own data) and both sides' moves at their exact sim
step: the child's before the step (as a touch lands between frames), the
computer's after it (as main.ts runs the bot). Playback never runs the
bot, so a bot change cannot change a saved battle; only a rules change
(SIM_VERSION) makes a tape "older version". `tapeAge` is the seam for
S44.
