/**
 * Where the Helper and Slower pace work (S55, match/assist.ts), and that
 * Slower pace only runs the same steps more slowly: the same moves at the
 * same step numbers give the same battle at either speed.
 */
import { describe, expect, it } from "vitest";
import type { BattleKind } from "../app/hooks";
import { createBot } from "../game/bot";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { stateChecksum } from "../net/checksum";
import { SLOWER_PACE, clockRate, helperFits, slowerFits, type AssistBattle } from "./assist";
import { tierProfile } from "./difficulty";
import { BattleHelper, FREE_HAND } from "./helper";
import { SIM_DT, TapeRecorder, battleFromSetup, playTape, soloRun, stepSolo, type TapeSetup } from "./tape";
import { deployCard } from "../game/battle";
import { RIVER_Y } from "../game/arena";

const solo = (kind: BattleKind, more: Partial<AssistBattle> = {}): AssistBattle => ({
  kind,
  guest: false,
  trailPuzzle: kind === "adventure" ? false : null,
  online: false,
  tutorial: false,
  watching: false,
  ...more,
});

describe("where the Helper and Slower pace work", () => {
  it("both, in every battle against the computer", () => {
    for (const kind of ["ladder", "daily", "draft", "warmup", "adventure", "banners"] as const) {
      expect(helperFits(solo(kind)), kind).toBe(true);
      expect(slowerFits(solo(kind)), kind).toBe(true);
    }
  });

  it("only Slower pace in puzzles and challenges (the Helper would solve them)", () => {
    expect(helperFits(solo("challenge"))).toBe(false);
    expect(slowerFits(solo("challenge"))).toBe(true);
    expect(helperFits(solo("adventure", { trailPuzzle: true }))).toBe(false);
    expect(slowerFits(solo("adventure", { trailPuzzle: true }))).toBe(true);
  });

  it("never in a friend game", () => {
    for (const kind of ["ladder", "daily", "adventure", "banners", "challenge"] as const) {
      expect(helperFits(solo(kind, { online: true }))).toBe(false);
      expect(slowerFits(solo(kind, { online: true }))).toBe(false);
    }
  });

  it("never in Family turns or Teach a grown-up (they count for nobody: guest battles)", () => {
    // A Family turn is a ladder-kind guest battle; Teach a grown-up is the guided battle as a guest.
    for (const kind of ["ladder", "challenge"] as const) {
      expect(helperFits(solo(kind, { guest: true }))).toBe(false);
      expect(slowerFits(solo(kind, { guest: true }))).toBe(false);
    }
  });

  it("never in the guided first battle, and never while watching a replay or a clip", () => {
    expect(helperFits(solo("challenge", { tutorial: true }))).toBe(false);
    expect(slowerFits(solo("challenge", { tutorial: true }))).toBe(false);
    for (const kind of ["ladder", "adventure", "banners"] as const) {
      expect(helperFits(solo(kind, { watching: true }))).toBe(false);
      expect(slowerFits(solo(kind, { watching: true }))).toBe(false);
    }
  });
});

describe("how fast the clock runs", () => {
  it("three quarters with Slower pace, until the battle ends", () => {
    expect(SLOWER_PACE).toBe(0.75);
    expect(clockRate({ watching: false, watchSpeed: 1, slower: true, ended: false })).toBe(0.75);
    expect(clockRate({ watching: false, watchSpeed: 1, slower: true, ended: true })).toBe(1);
    expect(clockRate({ watching: false, watchSpeed: 1, slower: false, ended: false })).toBe(1);
  });

  it("a replay plays at its own speed (normal, or the 2x and 4x the pill shows), never slower", () => {
    for (const speed of [1, 2, 4]) {
      expect(clockRate({ watching: true, watchSpeed: speed, slower: true, ended: false })).toBe(speed);
    }
  });
});

// ---- Slower pace: the same steps, only slower ---------------------------------------------

const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];
const SETUP: TapeSetup = {
  decks: [DEFAULT_DECK.slice(), FOE],
  levels: [{}, {}],
  elixirRate: 1,
  towers: ["princess", "princess"],
  abilities: [null, null],
};

/**
 * Wall-clock seconds of a battle the way main.ts's frame loop runs it:
 * frames of `frameDt` seconds, the clock scaled by `rate`, whole sim steps
 * when due (the Helper asked before each one).
 */
function frameLoop(rate: number, frameDt: number, seconds: number) {
  const battle = battleFromSetup(SETUP);
  const r = soloRun({ battle, bot: createBot(21, tierProfile("easy")) });
  const h = new BattleHelper();
  r.before = (run) => {
    const m = h.beforeStep(run.battle, run.steps, FREE_HAND);
    if (m) deployCard(run.battle, "player", m.card, m.x, m.y);
  };
  let acc = 0;
  let frames = 0;
  for (let wall = 0; wall < seconds - 1e-9 && !battle.result; wall += frameDt) {
    frames++;
    acc += frameDt * rate;
    while (acc >= SIM_DT) {
      stepSolo(r);
      acc -= SIM_DT;
    }
  }
  return { r, frames };
}

/**
 * The child's taps are tied to the battle's steps (what the child sees on
 * the board), so the test plays them at fixed step numbers: Slower pace
 * shows each step for longer, and the child taps at the same moment of the
 * battle, only later on the clock.
 */
function scripted(rate: number, frameDt: number) {
  const battle = battleFromSetup(SETUP);
  const rec = new TapeRecorder({ kind: "ladder", arena: "a1", setup: SETUP });
  const script: [number, CardId, number, number][] = [
    [90, "knight", 3.5, RIVER_Y + 2],
    [400, "archers", 14.5, RIVER_Y + 3],
    [900, "giant", 9, RIVER_Y + 6],
    [1500, "musketeer", 4, RIVER_Y + 5],
  ];
  const r = soloRun({ battle, bot: createBot(21, tierProfile("easy")), rec, script });
  const h = new BattleHelper();
  const stepsRun: number[] = [];
  r.before = (run) => {
    if (script.some(([at]) => at === run.steps)) h.childPlayed(run.steps);
    const m = h.beforeStep(run.battle, run.steps, FREE_HAND);
    if (m && deployCard(run.battle, "player", m.card, m.x, m.y)) run.rec?.deploy(run.steps, "player", m.card, m.x, m.y);
  };
  let acc = 0;
  let frames = 0;
  while (!battle.result && frames < 200_000) {
    frames++;
    acc += frameDt * rate;
    while (acc >= SIM_DT && !battle.result) {
      stepsRun.push(r.steps);
      stepSolo(r);
      acc -= SIM_DT;
    }
  }
  return { r, frames, tape: rec.finish(battle, r.steps), stepsRun, helped: h.plays };
}

describe("Slower pace runs the same steps, only slower", () => {
  it("the same steps in the same order, the same moves at the same steps, the same end", () => {
    const normal = scripted(1, 1 / 60);
    const slower = scripted(SLOWER_PACE, 1 / 60);
    expect(normal.r.battle.result).not.toBeNull();
    expect(slower.stepsRun).toEqual(normal.stepsRun);
    expect(slower.tape.moves).toEqual(normal.tape.moves);
    expect(slower.tape.end).toEqual(normal.tape.end);
    expect(stateChecksum(slower.r.battle)).toBe(stateChecksum(normal.r.battle));
    expect(normal.helped).toBeGreaterThan(0);
  });

  it("it takes a third longer on the clock (4 frames for every 3)", () => {
    const normal = scripted(1, 1 / 60);
    const slower = scripted(SLOWER_PACE, 1 / 60);
    expect(slower.frames / normal.frames).toBeCloseTo(1 / SLOWER_PACE, 2);
  });

  it("whatever the screen's frame rate", () => {
    const base = scripted(1, 1 / 60);
    for (const fps of [30, 50, 90, 120, 144]) {
      const s = scripted(SLOWER_PACE, 1 / fps);
      expect(s.tape.end, `${fps} fps`).toEqual(base.tape.end);
      expect(s.stepsRun.length).toBe(base.stepsRun.length);
    }
  });

  it("its replay, played at normal speed, is the same battle", () => {
    const slower = scripted(SLOWER_PACE, 1 / 60);
    const back = playTape(slower.tape);
    expect(back.matched).toBe(true);
    expect(back.battle.result).toEqual(slower.r.battle.result);
  });

  it("a frame loop at three quarters runs three steps for every four", () => {
    const n = frameLoop(1, 1 / 60, 20);
    const s = frameLoop(SLOWER_PACE, 1 / 60, 20);
    expect(s.r.steps / n.r.steps).toBeCloseTo(SLOWER_PACE, 2);
    expect(s.frames).toBe(n.frames);
  });
});
