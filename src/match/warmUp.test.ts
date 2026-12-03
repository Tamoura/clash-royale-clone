/**
 * The Welcome back sheet's warm-up match (S37): a special battle of its own
 * kind. It never moves trophies, never brings a gift or gold, and leaves no
 * marker that would count a reload as a loss; it still counts as a battle
 * played for the quests.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import type { BattleState } from "../game/battle";
import { DEFAULT_DECK } from "../game/cards";
import { freshAchievements } from "../meta/achievements";
import { loadGifts } from "../meta/gifts";
import { memoryKV } from "../meta/kv";
import { loadProfile } from "../meta/progress";
import { loadQuests } from "../meta/quests";
import { marksLeftMatch } from "./leftMatch";
import { settleMatch } from "./rewards";

function memStorage(): Storage {
  const data: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage;
}

afterEach(() => vi.unstubAllGlobals());

function ctxAt(trophies: number) {
  const profile = { ...loadProfile(memoryKV()), trophies, gold: 100, deck: DEFAULT_DECK.slice(), owned: DEFAULT_DECK.slice() };
  const hud = { setReward: vi.fn(), setRewardGift: vi.fn() };
  const ctx = {
    tr: (en: string) => en,
    hud,
    meta: {
      profile,
      playerDeck: DEFAULT_DECK.slice(),
      cardLevels: {},
      quests: loadQuests("2026-12-24"),
      achievements: freshAchievements(),
      season: { key: "2026-12", best: trophies, history: [] },
    },
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  return { ctx, hud };
}

const battle = {
  time: 120,
  player: { crowns: 2, stats: { damageDealt: 900 } },
  enemy: { crowns: 0, stats: { damageDealt: 100 } },
} as unknown as BattleState;

describe("the warm-up match", () => {
  it("moves no trophies and brings no gift or gold, win or lose", () => {
    vi.stubGlobal("localStorage", memStorage());
    for (const winner of ["player", "enemy", "draw"] as const) {
      const { ctx, hud } = ctxAt(800);
      const res = settleMatch(ctx, {
        winner,
        kind: "warmup",
        online: false,
        sandbox: false,
        replaying: false,
        championBotMatch: false,
        activeChallenge: null,
        battle,
        mySide: "player",
        cardsPlayed: 6,
      });
      expect(res.ladder, winner).toBe(false);
      expect(res.trophyDelta, winner).toBe(0);
      expect(ctx.meta.profile.trophies, winner).toBe(800);
      expect(ctx.meta.profile.gold, winner).toBe(100);
      expect(loadGifts().shelf, winner).toEqual([]);
      expect(hud.setReward, winner).not.toHaveBeenCalled();
      expect(hud.setRewardGift, winner).not.toHaveBeenCalled();
      // A battle played: the quests and achievements count it.
      expect(res.recorded, winner).toBe(true);
    }
  });

  it("leaves no left-match marker: a reload is never a loss", () => {
    expect(marksLeftMatch({ kind: "warmup", online: false, replay: false, sandbox: false, tutorial: false })).toBe(false);
    expect(marksLeftMatch({ kind: "ladder", online: false, replay: false, sandbox: false, tutorial: false })).toBe(true);
  });
});
