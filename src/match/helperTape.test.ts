/**
 * Real helped battles (S55): trophy battles played by real touches with
 * Slower pace and the Helper on, kept by the game itself. One on the
 * Helper's own track (fixtures/tape-helped-r10.json: the child's 8 taps,
 * the Helper's 11 plays), one on the integrated round 10 build after the
 * lighter start reworked main.ts (fixtures/tape-helped-r10-integrated.json:
 * 12 and 15, some taps on the very card the Helper showed). Each tape has
 * the child's and the Helper's plays as the same kind of move (nothing
 * marks which was whose), and plays back to the same end: every move
 * accepted, the same winner, crowns, steps and checksum. A later change
 * that would break a helped battle's Watch again fails here.
 */
import { describe, expect, it } from "vitest";
import { playTape, tapeAge, type Tape } from "./tape";
import track from "./fixtures/tape-helped-r10.json";
import integrated from "./fixtures/tape-helped-r10-integrated.json";

for (const fixture of [track, integrated]) {
  const tape = fixture.tape as unknown as Tape;

  describe(`a helped battle kept on ${fixture.build} plays back exactly`, () => {
    it("is a current tape: the battle rules it was played under are this build's", () => {
      expect(tapeAge(tape)).toBe("current");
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

    it("ends the same: every move accepted, the same winner, crowns and checksum", () => {
      const back = playTape(tape);
      expect(back.refused).toBe(0);
      expect(back.matched).toBe(true);
      expect(back.battle.result?.winner).toBe(tape.end.winner);
      expect([back.battle.player.crowns, back.battle.enemy.crowns]).toEqual(
        tape.end.crowns,
      );
    });
  });
}
