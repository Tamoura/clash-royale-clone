/**
 * A real helped battle (S55, fixtures/tape-helped-r10.json): a trophy
 * battle played by real touches on this round's build with Slower pace and
 * the Helper on, kept by the game itself. Its tape has the child's 8 taps
 * and the Helper's 11 plays as the same kind of move (nothing marks which
 * was whose), and it plays back to the same end: every move accepted, the
 * same winner, crowns, steps and checksum. A later change that would break
 * a helped battle's Watch again fails here.
 */
import { describe, expect, it } from "vitest";
import { playTape, tapeAge, type Tape } from "./tape";
import fixture from "./fixtures/tape-helped-r10.json";

const tape = fixture.tape as unknown as Tape;

describe("a helped battle kept on this build plays back exactly", () => {
  it("is a current tape: the battle rules it was played under are this build's", () => {
    expect(tapeAge(tape)).toBe("current");
  });

  it("holds the child's and the Helper's plays alike, as the bottom side's moves before a step", () => {
    const bottom = tape.moves.filter((m) => m[1] === 0);
    expect(bottom).toHaveLength(fixture.childPlays + fixture.helperPlays);
    expect(bottom.every((m) => m[0] % 2 === 0)).toBe(true);
    // The computer's moves come after its step.
    expect(tape.moves.filter((m) => m[1] === 1).every((m) => m[0] % 2 === 1)).toBe(true);
  });

  it("ends the same: every move accepted, the same winner, crowns and checksum", () => {
    const back = playTape(tape);
    expect(back.refused).toBe(0);
    expect(back.matched).toBe(true);
    expect(back.battle.result?.winner).toBe(tape.end.winner);
    expect([back.battle.player.crowns, back.battle.enemy.crowns]).toEqual(tape.end.crowns);
  });
});
