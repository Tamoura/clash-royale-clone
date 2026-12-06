/**
 * Settling an attack puzzle (S39): the first solve pays its gold once and is
 * kept in the puzzles' own progress key; a miss costs nothing (no gold, no
 * trophies) and never marks a survive challenge as done.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import type { BattleState } from "../game/battle";
import { DEFAULT_DECK } from "../game/cards";
import { puzzleById } from "../content/puzzles";
import { freshAchievements } from "../meta/achievements";
import { memoryKV } from "../meta/kv";
import { loadProfile } from "../meta/progress";
import { loadQuests } from "../meta/quests";
import { puzzleChallenge } from "./puzzleRun";
import { challengesDone, settleMatch } from "./rewards";

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const store = memoryKV();
  vi.stubGlobal("localStorage", store);
  const profile = { ...loadProfile(memoryKV()), trophies: 600, gold: 100, deck: DEFAULT_DECK.slice(), owned: DEFAULT_DECK.slice() };
  const hud = { setReward: vi.fn(), setRewardGift: vi.fn() };
  const ctx = {
    tr: (en: string) => en,
    hud,
    meta: {
      profile,
      playerDeck: DEFAULT_DECK.slice(),
      cardLevels: {},
      quests: loadQuests("2026-12-05"),
      achievements: freshAchievements(),
      season: { key: "2026-12", best: 600, history: [] },
    },
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  return { store, ctx, hud };
}

const battle = {
  time: 30,
  player: { crowns: 1, stats: { damageDealt: 2534 } },
  enemy: { crowns: 0, stats: { damageDealt: 0 } },
} as unknown as BattleState;

function settle(ctx: AppCtx, winner: "player" | "enemy", id = "atk-three-cards"): void {
  settleMatch(ctx, {
    winner,
    kind: "challenge",
    online: false,
    sandbox: false,
    replaying: false,
    championBotMatch: false,
    activeChallenge: puzzleChallenge(puzzleById(id)!),
    battle,
    mySide: "player",
    cardsPlayed: 3,
  });
}

describe("settling an attack puzzle", () => {
  it("a miss costs nothing: no gold, no trophies, nothing marked", () => {
    const { store, ctx, hud } = setup();
    settle(ctx, "enemy");
    expect(ctx.meta.profile.gold).toBe(100);
    expect(ctx.meta.profile.trophies).toBe(600);
    expect(hud.setReward).not.toHaveBeenCalled();
    expect(store.data["cr-clone-puzzles"]).toBeUndefined();
  });

  it("the first solve pays its gold once, in the puzzles' own key, never as a survive challenge", () => {
    const { store, ctx, hud } = setup();
    const gold = puzzleById("atk-three-cards")!.goldReward;
    settle(ctx, "player");
    expect(ctx.meta.profile.gold).toBe(100 + gold);
    expect(hud.setReward).toHaveBeenCalledTimes(1);
    expect(String(hud.setReward.mock.calls[0][0])).toContain("First win bonus!");
    expect(JSON.parse(store.data["cr-clone-puzzles"]).solved).toEqual(["atk-three-cards"]);
    expect(challengesDone().size).toBe(0);
    // Solved again: no more gold.
    settle(ctx, "player");
    expect(ctx.meta.profile.gold).toBe(100 + gold);
    expect(ctx.meta.profile.trophies).toBe(600);
  });
});
