# Attack puzzles (S39)

## Round 9 (rebuild from 094879b)

Status: in progress. See "Done" and "Left" below; a fresh run continues
from the last commit on `r9/puzzles`.

### Done
- Goal model and checker outside the battle code: `src/meta/goals.ts`
  (tests `src/meta/goals.test.ts`).
- Eight puzzles as data: `src/content/puzzles.ts`; the run shared by the
  game and the tests: `src/match/puzzleRun.ts`; the scripted player:
  `src/content/puzzleSolver.testkit.ts`; tests `src/content/puzzles.test.ts`.

### Left
- Progress key, game wiring, HUD goal chip, Challenges screen section,
  results lines and the hint, What's new, browser checks, gates.
