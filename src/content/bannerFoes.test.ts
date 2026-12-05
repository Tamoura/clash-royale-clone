/**
 * Every Four Banners battle, played to its end by two stand-ins with the
 * decks Auto-fill builds from a typical collection at that point:
 *
 * - a capable child: the puzzle solver (match/difficulty.ts SOLVER_PROFILE,
 *   a steady bot on our side) must win most games, so every battle can be
 *   won;
 * - a beginner: the near-random player of game/pilot.ts (a random card on
 *   a random tile every 3-5 s) must win some games, so no battle is a wall,
 *   and must lose some, so none is a walkover;
 * - and along each run the last bot is no easier for the beginner than the
 *   first, so the run rises.
 *
 * Typical collections: Two Banners opens at 16 cards and a child has 19 by
 * the fourth arena; Four Banners opens at 32 cards (the eighth arena at
 * the earliest) and ends with all 41. The sim is deterministic, so the
 * same seeds always give the same games (the numbers are in
 * notes/features/four-banners.md).
 */
import { describe, expect, it } from "vitest";
import { createBattle } from "../game/battle";
import { createBot, tickBot } from "../game/bot";
import type { CardId } from "../game/cards";
import { createPilot, tickPilot } from "../game/pilot";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "../game/sim";
import { SOLVER_PROFILE, TIERS, tierProfile } from "../match/difficulty";
import { ARENAS } from "../meta/arenas";
import { autoFillDecks, bannerPool, type RunSize } from "../meta/fourBanners";
import {
  FOUR_BANNER_FOES,
  TWO_BANNER_FOES,
  foesFor,
  orderForFoes,
  suitScore,
  type BannerFoe,
} from "./bannerFoes";

const DT = 1 / 30;
/** Games per battle: the beginner varies more, so it plays more of them. */
const SEEDS = { capable: 10, beginner: 20 } as const;

const cardsUpTo = (arena: number): CardId[] => ARENAS.slice(0, arena + 1).flatMap((a) => a.unlocks);
const arenaOf = (id: CardId): number => ARENAS.findIndex((a) => a.unlocks.includes(id));

/** One battle with no card levels, as every special battle is played. */
function play(mine: readonly CardId[], f: BannerFoe, who: "beginner" | "capable", seed: number): boolean {
  const b = createBattle([...mine], [...f.deck], {}, 1);
  const bot = createBot(100 + seed, tierProfile(f.tier));
  const pilot = who === "beginner" ? createPilot(7000 + seed) : null;
  const me = who === "capable" ? createBot(500 + seed, { ...SOLVER_PROFILE, side: "player" }) : null;
  while (!b.result && b.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
    if (pilot) tickPilot(b, pilot, DT);
    tick(b, DT);
    if (me) tickBot(b, me, DT);
    tickBot(b, bot, DT);
    b.events.length = 0;
  }
  return b.result?.winner === "player";
}

function wins(deck: readonly CardId[], f: BannerFoe, who: "beginner" | "capable"): number {
  let n = 0;
  for (let s = 0; s < SEEDS[who]; s++) if (play(deck, f, who, s)) n++;
  return n;
}

/** The decks a new run builds from `owned`, each against its bot. */
function runDecks(owned: CardId[], size: RunSize): CardId[][] {
  const made = autoFillDecks(bannerPool(owned), size);
  if (!made) throw new Error("too few cards");
  return orderForFoes(made, foesFor(size));
}

/**
 * Each battle of a run from `owned`: winnable, no wall, no walkover. Returns
 * the beginner's wins against each bot, in order.
 */
function checkRun(label: string, owned: CardId[], size: RunSize): number[] {
  const foes = foesFor(size);
  const decks = runDecks(owned, size);
  const beginner: number[] = [];
  const log: string[] = [];
  foes.forEach((f, i) => {
    const capable = wins(decks[i], f, "capable");
    const novice = wins(decks[i], f, "beginner");
    beginner.push(novice);
    log.push(`${f.id} beginner ${novice}/${SEEDS.beginner} capable ${capable}/${SEEDS.capable}`);
    const where = `${label}: banner ${i + 1} against ${f.id}`;
    // Out of 10: the capable child wins 6 or more.
    expect(capable, `${where} can be won`).toBeGreaterThanOrEqual(6);
    // Out of 20: the beginner wins at least 2 (10%) and at most 18 (90%).
    expect(novice, `${where} is not a wall`).toBeGreaterThanOrEqual(2);
    expect(novice, `${where} is not a walkover`).toBeLessThanOrEqual(18);
  });
  if (LOG) console.log(label, log.join("; "));
  return beginner;
}

/** Print each battle's numbers (`BANNERS_LOG=1`), for the notes. */
const LOG = typeof process !== "undefined" && process.env?.BANNERS_LOG === "1";
declare const process: { env?: Record<string, string | undefined> } | undefined;

/**
 * Both typical collections of a run: every battle checked, and the last
 * bot no easier for the beginner than the first, over the two together.
 */
function checkRuns(size: RunSize, runs: readonly [string, CardId[]][]): void {
  const totals = runs.map(([label, owned]) => checkRun(label, owned, size));
  const first = totals.reduce((s, t) => s + t[0], 0);
  const last = totals.reduce((s, t) => s + t[t.length - 1], 0);
  expect(last, `${size} banners: the last bot is no easier than the first`).toBeLessThanOrEqual(first);
}

describe("Four Banners opponents", () => {
  it("only bring cards a child at that point can find", () => {
    for (const f of TWO_BANNER_FOES) for (const id of f.deck) expect(arenaOf(id), `${f.id} ${id}`).toBeLessThanOrEqual(3);
    for (const f of FOUR_BANNER_FOES) for (const id of f.deck) expect(arenaOf(id), `${f.id} ${id}`).toBeLessThanOrEqual(7);
  });

  it("play eight different cards each, at a level the game already has", () => {
    for (const f of [...TWO_BANNER_FOES, ...FOUR_BANNER_FOES]) {
      expect(new Set(f.deck).size).toBe(8);
      expect(TIERS).toContain(f.tier);
    }
  });

  it("rise along each run: the last bot plays at the highest level", () => {
    for (const foes of [TWO_BANNER_FOES, FOUR_BANNER_FOES]) {
      const at = foes.map((f) => TIERS.indexOf(f.tier));
      expect(Math.max(...at)).toBe(at[at.length - 1]);
    }
  });

  it("each deck meets the bot it suits best", () => {
    const air: CardId[] = ["archers", "musketeer", "bats", "minions", "wizard", "baby-dragon", "arrows", "zap"];
    const ground: CardId[] = ["knight", "giant", "valkyrie", "mini-pekka", "skeletons", "cannon", "hog-rider", "fireball"];
    expect(suitScore(air, "sky")).toBeGreaterThan(suitScore(ground, "sky"));
    const order = orderForFoes([ground, air], TWO_BANNER_FOES);
    expect(order[1]).toEqual(air); // the sky bot is second
  });

  it("Two Banners, at 16 cards and at the fourth arena (19): winnable, no wall, no walkover, rising", () => {
    checkRuns(2, [
      ["16 cards", cardsUpTo(3).slice(0, 16)],
      ["19 cards", cardsUpTo(3)],
    ]);
  }, 240_000);

  it("Four Banners, at 32 cards and with all 41: winnable, no wall, no walkover, rising", () => {
    checkRuns(4, [
      ["32 cards", cardsUpTo(7).slice(0, 32)],
      ["41 cards", cardsUpTo(10)],
    ]);
  }, 360_000);
});
