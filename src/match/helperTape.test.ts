/**
 * Real helped battles (S55): trophy battles played by real touches with
 * Slower pace and the Helper on, kept by the game itself. One on the
 * Helper's own track (fixtures/tape-helped-r10.json: the child's 8 taps,
 * the Helper's 11 plays), one on the integrated round 10 build after the
 * lighter start reworked main.ts (fixtures/tape-helped-r10-integrated.json:
 * 12 and 15, some taps on the very card the Helper showed). Each tape has
 * the child's and the Helper's plays as the same kind of move (nothing
 * marks which was whose).
 *
 * Both were kept under the rules before round 11's update (sim 3), so they
 * read "Older version" now and are never played with the new rules. Their
 * re-recordings under today's rules (tape-v4-helped-*.json) play back
 * exactly: rerecordedTapes.test.ts.
 */
import { describe, expect, it } from "vitest";
import { tapeAge, type Tape } from "./tape";
import track from "./fixtures/tape-helped-r10.json";
import integrated from "./fixtures/tape-helped-r10-integrated.json";

for (const fixture of [track, integrated]) {
  const tape = fixture.tape as unknown as Tape;

  describe(`a helped battle kept on ${fixture.build}`, () => {
    it("reads Older version: it was played under the rules before the update", () => {
      expect(tape.sim).toBe(3);
      expect(tapeAge(tape)).toBe("older");
    });

    it("holds the child's and the Helper's plays alike, as the bottom side's moves before a step", () => {
      const bottom = tape.moves.filter((m) => m[1] === 0);
      expect(bottom).toHaveLength(fixture.childPlays + fixture.helperPlays);
      expect(bottom.every((m) => m[0] % 2 === 0)).toBe(true);
      // The computer's moves come after its step.
      expect(
        tape.moves.filter((m) => m[1] === 1).every((m) => m[0] % 2 === 1),
      ).toBe(true);
    });
  });
}
