// Re-records the replay fixtures under the current battle rules (S44) and
// writes src/match/fixtures/tape-v4-*.json. Run it whenever the battle rules
// change (src/match/rerecordedTapes.test.ts says when):
//
//   npm run tapes
//
// Each one is a real battle kept by the game on an earlier build (the
// fixtures in src/match/fixtures/), played again off screen with today's
// rules: the same child's taps at the same steps, and the computer
// opponent re-run from its seed (the older Last battle tapes) or its moves
// at their steps (the helped battles). See src/match/rerecord.ts.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { REPLAY_SOURCES, rerecordSource } from "../src/match/rerecordSources";

const dir = resolve(import.meta.dirname ?? ".", "../src/match/fixtures");
for (const src of REPLAY_SOURCES) {
  const tape = rerecordSource(src);
  const out = resolve(dir, src.out);
  const file = {
    from: src.from,
    about:
      `${src.about} Re-recorded by tools/record-tapes.ts (npm run tapes) under sim ${tape.sim}: ` +
      "the same taps at the same steps, every move these rules accept, and how it ends now.",
    tape,
  };
  writeFileSync(out, JSON.stringify(file, null, 1) + "\n");
  const mine = tape.moves.filter((m) => m[1] === 0).length;
  const theirs = tape.moves.filter((m) => m[1] === 1).length;
  console.log(`${src.out}: ${tape.end.steps} steps, ${mine} + ${theirs} moves, ${tape.end.winner ?? "no winner"}, crowns ${tape.end.crowns.join("-")}`);
}
