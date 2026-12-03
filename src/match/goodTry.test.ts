/**
 * The Good try bonus (S31): every ladder loss played to its end pays it; a
 * forfeit from the battle menu does not, so leaving battle after battle at
 * an arena floor (where a loss costs no trophies) is not a gold farm. The
 * plain loss gold is the same either way.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import type { BattleState } from "../game/battle";
import { DEFAULT_DECK } from "../game/cards";
import { freshAchievements } from "../meta/achievements";
import { LOSS_BONUS_GOLD } from "../meta/gifts";
import { memoryKV } from "../meta/kv";
import { loadProfile } from "../meta/progress";
import { loadQuests } from "../meta/quests";
import { applyMatchResult, settleMatch } from "./rewards";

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

/** At 1,000 trophies: an arena floor, so a loss costs no trophies. */
function ctxAt(trophies = 1000) {
  const profile = { ...loadProfile(memoryKV()), trophies, gold: 500, deck: DEFAULT_DECK.slice(), owned: DEFAULT_DECK.slice() };
  const hud = { setReward: vi.fn(), setRewardGift: vi.fn() };
  const ctx = {
    tr: (en: string) => en,
    hud,
    meta: {
      profile,
      playerDeck: DEFAULT_DECK.slice(),
      cardLevels: {},
      quests: loadQuests("2026-12-03"),
      achievements: freshAchievements(),
      season: { key: "2026-12", best: trophies, history: [] },
    },
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  return { ctx, hud };
}

const battle = {
  time: 9,
  player: { crowns: 0, stats: { damageDealt: 0 } },
  enemy: { crowns: 0, stats: { damageDealt: 0 } },
} as unknown as BattleState;

function lose(forfeit: boolean): { gold: number; bonus: number; trophies: number } {
  const { ctx, hud } = ctxAt();
  settleMatch(ctx, {
    winner: "enemy",
    kind: "ladder",
    online: false,
    sandbox: false,
    replaying: false,
    championBotMatch: false,
    activeChallenge: null,
    battle,
    mySide: "player",
    cardsPlayed: 0,
    forfeit,
  });
  return { gold: ctx.meta.profile.gold - 500, bonus: hud.setRewardGift.mock.calls[0][1] as number, trophies: ctx.meta.profile.trophies };
}

describe("the Good try bonus", () => {
  it("a loss played to its end pays it; a forfeit pays only the plain loss gold", () => {
    vi.stubGlobal("localStorage", memStorage());
    const played = lose(false);
    const given = lose(true);
    expect(played.bonus).toBe(LOSS_BONUS_GOLD);
    expect(given.bonus).toBe(0);
    expect(played.gold - given.gold).toBe(LOSS_BONUS_GOLD);
    expect(given.gold).toBeGreaterThanOrEqual(0);
    expect(played.trophies).toBe(given.trophies); // trophies are the same either way
  });

  it("five forfeits in a row pay no more than five plain losses", () => {
    vi.stubGlobal("localStorage", memStorage());
    const { ctx } = ctxAt();
    const start = ctx.meta.profile.gold;
    for (let i = 0; i < 5; i++) {
      settleMatch(ctx, {
        winner: "enemy",
        kind: "ladder",
        online: false,
        sandbox: false,
        replaying: false,
        championBotMatch: false,
        activeChallenge: null,
        battle,
        mySide: "player",
        cardsPlayed: 0,
        forfeit: true,
      });
    }
    expect(ctx.meta.profile.gold - start).toBe(5 * lose(true).gold);
  });

  it("a match left by a reload (settled at the next start) pays no bonus either", () => {
    vi.stubGlobal("localStorage", memStorage());
    const { ctx, hud } = ctxAt();
    applyMatchResult(ctx, "enemy", false);
    expect(hud.setRewardGift).toHaveBeenCalledWith(null, 0);
    const { ctx: c2, hud: h2 } = ctxAt();
    applyMatchResult(c2, "enemy");
    expect(h2.setRewardGift).toHaveBeenCalledWith(null, LOSS_BONUS_GOLD);
    expect(c2.meta.profile.gold - ctx.meta.profile.gold).toBe(LOSS_BONUS_GOLD);
  });
});
