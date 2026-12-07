/**
 * The replay fixtures re-recorded under today's battle rules (S44): each a
 * real battle the game kept on an earlier build (fixtures/), played again
 * with the same taps at the same steps (match/rerecord.ts), and kept as an
 * ordinary tape of this build (fixtures/tape-v4-*.json).
 *
 * Each is a current tape and plays back exactly: every move accepted, the
 * same winner, crowns and checksum. If a rules change moves one, this test
 * fails and says how to re-record them: `npm run tapes`.
 */
import { describe, expect, it } from "vitest";
import { SIM_VERSION } from "../game/version";
import { REPLAY_SOURCES, rerecordSource } from "./rerecordSources";
import { playTape, tapeAge, type Tape } from "./tape";

const stored = import.meta.glob<{ from: string; about: string; tape: Tape }>("./fixtures/tape-v4-*.json", { eager: true, import: "default" });
const fixture = (out: string) => stored[`./fixtures/${out}`];

describe("replay fixtures re-recorded under today's rules", () => {
  it("one for each real battle kept on an earlier build", () => {
    expect(REPLAY_SOURCES.map((s) => s.out).sort()).toEqual(Object.keys(stored).map((k) => k.slice("./fixtures/".length)).sort());
    expect(REPLAY_SOURCES).toHaveLength(4);
  });

  for (const src of REPLAY_SOURCES) {
    describe(src.out, () => {
      it("is a current tape of this build's rules", () => {
        const f = fixture(src.out);
        expect(f, `${src.out} is missing: run npm run tapes`).toBeDefined();
        expect(f.from).toBe(src.from);
        expect(f.tape.v).toBe(4);
        expect(f.tape.sim, "the battle rules changed: run npm run tapes").toBe(SIM_VERSION);
        expect(tapeAge(f.tape)).toBe("current");
      });

      it("is what re-recording it today gives (else the rules moved it: run npm run tapes)", () => {
        expect(JSON.stringify(rerecordSource(src)), "the battle rules changed: run npm run tapes").toBe(JSON.stringify(fixture(src.out).tape));
      }, 30_000);

      it("plays back exactly: every move accepted, the same winner, crowns and checksum", () => {
        const tape = fixture(src.out).tape;
        const back = playTape(tape);
        expect(back.refused).toBe(0);
        expect(back.matched).toBe(true);
        expect(back.battle.result?.winner ?? null).toBe(tape.end.winner);
        expect([back.battle.player.crowns, back.battle.enemy.crowns]).toEqual(tape.end.crowns);
        // A real battle: a natural end, many moves from both sides.
        expect(tape.end.steps).toBeGreaterThanOrEqual(180 * 30);
        expect(tape.moves.filter((m) => m[1] === 0).length).toBeGreaterThan(15);
        expect(tape.moves.filter((m) => m[1] === 1).length).toBeGreaterThan(10);
      }, 30_000);
    });
  }
});
