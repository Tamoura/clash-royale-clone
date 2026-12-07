/**
 * Watch again with round 11's twists (S44): a battle with lane shields (the
 * child's raise and the computer's, both on the tape) and a Big Finish
 * battle play back exactly from their tapes, and a shield move a battle
 * refuses is counted, never replayed late.
 */
import { describe, expect, it } from "vitest";
import { createBot } from "../game/bot";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import type { BattleSetup } from "../game/setup";
import { raiseShield } from "../game/shield";
import { battleFromSetup, playTape, runToEnd, SHIELD_MOVE, soloRun, TapeRecorder, type TapeSetup } from "./tape";

const FOE: CardId[] = ["giant", "musketeer", "knight", "archers", "valkyrie", "fireball", "zap", "skeletons"];

function setup(start: BattleSetup): TapeSetup {
  return {
    decks: [[...DEFAULT_DECK], [...FOE]],
    levels: [{}, {}],
    elixirRate: 1,
    towers: ["princess", "princess"],
    abilities: ["rally", "rally"],
    start,
  };
}

function record(s: TapeSetup, childShieldAt: number | null): ReturnType<TapeRecorder["finish"]> {
  const rec = new TapeRecorder({ kind: "ladder", arena: "arena1", setup: s });
  const r = soloRun({
    battle: battleFromSetup(s),
    bot: createBot(321, { thinkInterval: 1, pushAt: 8 }),
    bottomBot: createBot(654, { thinkInterval: 1.5, pushAt: 9, side: "player" }),
    rec,
    before: (run) => {
      if (childShieldAt !== null && run.steps === childShieldAt && raiseShield(run.battle, "player", "left")) {
        rec.shield(run.steps, "player", "left");
      }
    },
  });
  runToEnd(r);
  return rec.finish(r.battle, r.steps);
}

describe("tapes with round 11's twists", () => {
  it("a lane shield battle plays back exactly, both sides' shields included", () => {
    const tape = record(setup({ rules: { laneShields: true } }), 900);
    const shields = tape.moves.filter((m) => m[2] === SHIELD_MOVE);
    expect(shields.some((m) => m[1] === 0)).toBe(true); // the child's
    const back = playTape(tape);
    expect(back.refused).toBe(0);
    expect(back.matched).toBe(true);
    expect(back.battle.result?.winner).toBe(tape.end.winner);
  }, 60_000);

  it("a Big Finish battle plays back exactly", () => {
    const tape = record(setup({ rules: { finalMinuteRate: 3 } }), null);
    const back = playTape(tape);
    expect(back.matched).toBe(true);
  }, 60_000);

  it("a shield move in a battle without shields is refused and counted", () => {
    const tape = record(setup({}), null);
    const bad = { ...tape, moves: [[20, 0, SHIELD_MOVE, 0, 0] as [number, 0, string, number, number], ...tape.moves] };
    const back = playTape(bad);
    expect(back.refused).toBe(1);
    expect(back.matched).toBe(false);
  }, 60_000);
});
