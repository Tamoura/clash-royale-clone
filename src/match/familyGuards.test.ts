/**
 * Family turns (S42), played the way main.ts plays them: the computer
 * moves whatever the saved Battle setup says (review problem 2: a Family
 * Bot that never moved), and a turn counts for nobody (no trophies, gold,
 * quests or automatic level change). main.ts asks match/soloRules.ts both
 * questions through one soloNow(); the last test checks that it does.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { emit, type MatchEndPayload } from "../app/hooks";
import { tickBot } from "../game/bot";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { tick } from "../game/sim";
import { freshAchievements } from "../meta/achievements";
import { memoryKV } from "../meta/kv";
import { loadProfile } from "../meta/progress";
import { loadQuests } from "../meta/quests";
import { AUTO_KEY, installAutoDifficulty, loadAutoState, tierProfile } from "./difficulty";
import { FAMILY_LEVELS, newRound, turnBot, turnPlan, turnStart, type FamilyMember, type TurnPlan } from "./familyTurns";
import { settleMatch } from "./rewards";
import { computerMoves, countsForNobody, type SoloNow } from "./soloRules";
import { battleFromSetup, SIM_DT } from "./tape";

const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];

function planFor(tier: FamilyMember["tier"] = "rookie"): TurnPlan {
  const r = newRound([{ crest: 0, guest: false, tier }], DEFAULT_DECK, FOE, 777, ["princess", "princess"], [null, null]);
  return turnPlan(r);
}

/**
 * main.ts's soloNow() during a family turn, with `saved` as the saved Battle
 * setup: the turn plays in its own party mode (start.mode), so the saved
 * setup only shows through if that were ever lost (`lost`).
 */
function familyNow(plan: TurnPlan, saved: string, lost = false): SoloNow {
  const start = turnStart(plan);
  return { kind: start.kind, modeId: lost ? saved : start.mode.id, guest: true, family: plan, trailPuzzle: null };
}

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

describe("a Family turn's computer plays, whatever the saved Battle setup", () => {
  it("the turn's own ruleset is the plan's (Normal), never the saved Sandbox", () => {
    const plan = planFor();
    const start = turnStart(plan);
    expect(start.kind).toBe("ladder");
    expect(start.mode.id).toBe(plan.modeId);
    expect(start.mode.id).toBe("classic");
    expect(start.deck).toEqual(plan.setup.decks[0]);
  });

  it("with Sandbox saved, the computer still moves and puts cards down", () => {
    const plan = planFor();
    for (const saved of ["sandbox", "classic"]) {
      expect(computerMoves(familyNow(plan, saved)), saved).toBe(true);
      // Even if the turn's party mode were lost (the saved Sandbox read
      // instead), the plan still says the computer plays.
      expect(computerMoves(familyNow(plan, saved, true)), saved).toBe(true);
    }
    // The frame loop's order: the sim step, then the computer when it moves.
    const battle = battleFromSetup(plan.setup);
    const bot = turnStart(plan).bot;
    const now = familyNow(plan, "sandbox", true);
    let cards = 0;
    for (let i = 0; i < 90 * 30 && !battle.result; i++) {
      tick(battle, SIM_DT);
      if (computerMoves(now)) tickBot(battle, bot, SIM_DT);
      cards += battle.events.filter((e) => (e.type === "deploy" || e.type === "spell") && e.side === "enemy").length;
      battle.events.length = 0;
    }
    expect(cards).toBeGreaterThanOrEqual(4);
  });

  it("without a family plan, the older rules hold: Sandbox sleeps, a guided battle's waves are the opponent", () => {
    expect(computerMoves({ kind: "ladder", modeId: "sandbox", guest: false, family: null, trailPuzzle: null })).toBe(false);
    // Teach a grown-up: a guest battle that is a challenge, with no computer.
    expect(computerMoves({ kind: "challenge", modeId: "classic", guest: true, family: null, trailPuzzle: null })).toBe(false);
    // A trail puzzle has no computer; a trail battle always has one.
    expect(computerMoves({ kind: "adventure", modeId: "sandbox", guest: false, family: null, trailPuzzle: true })).toBe(false);
    expect(computerMoves({ kind: "adventure", modeId: "sandbox", guest: false, family: null, trailPuzzle: false })).toBe(true);
  });

  it("each player meets the computer at their own level", () => {
    for (const tier of FAMILY_LEVELS) {
      const plan = planFor(tier);
      const bot = turnBot(plan);
      const want = tierProfile(plan.member.tier);
      for (const [k, v] of Object.entries(want)) expect(bot[k as keyof typeof bot], `${tier} ${k}`).toEqual(v);
      expect(turnStart(plan).bot).toMatchObject(want);
    }
    // The levels really differ, so the check above can tell them apart.
    expect(tierProfile("practice")).not.toEqual(tierProfile("normal"));
  });
});

describe("a Family turn counts for nobody", () => {
  it("settles like Sandbox, whatever the saved setup", () => {
    const plan = planFor();
    for (const saved of ["classic", "sandbox", "triple"]) {
      expect(countsForNobody(familyNow(plan, saved)), saved).toBe(true);
      expect(countsForNobody(familyNow(plan, saved, true)), saved).toBe(true);
    }
    // A trophy battle on the saved Normal does count (the check can tell).
    expect(countsForNobody({ kind: "ladder", modeId: "classic", guest: false })).toBe(false);
    expect(countsForNobody({ kind: "ladder", modeId: "sandbox", guest: false })).toBe(true);
  });

  it("moves no trophies, gold, quests or achievements", () => {
    vi.stubGlobal("localStorage", memStorage());
    const plan = planFor();
    const now = familyNow(plan, "classic");
    const profile = { ...loadProfile(memoryKV()), trophies: 400, gold: 100, deck: DEFAULT_DECK.slice(), owned: DEFAULT_DECK.slice() };
    const quests = loadQuests("2026-12-24");
    const ctx = {
      tr: (en: string) => en,
      hud: { setReward: vi.fn(), setRewardGift: vi.fn() },
      meta: { profile, playerDeck: DEFAULT_DECK.slice(), cardLevels: {}, quests, achievements: freshAchievements(), season: { key: "2026-12", best: 400, history: [] } },
      persistProfile: vi.fn(),
    } as unknown as AppCtx;
    const battle = battleFromSetup(plan.setup);
    battle.player.crowns = 3;
    const res = settleMatch(ctx, {
      winner: "player",
      kind: now.kind,
      online: false,
      sandbox: countsForNobody(now),
      replaying: false,
      championBotMatch: false,
      activeChallenge: null,
      battle,
      mySide: "player",
      cardsPlayed: 12,
    });
    expect(res).toEqual({ recorded: false, ladder: false, trophyDelta: 0 });
    expect(ctx.meta.profile.trophies).toBe(400);
    expect(ctx.meta.profile.gold).toBe(100);
    expect(ctx.meta.quests).toBe(quests);
  });

  it("never moves the automatic opponent level", () => {
    const mem = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    vi.stubGlobal("document", { createElement: () => ({ setAttribute() {}, appendChild() {}, append() {}, insertAdjacentHTML() {}, dataset: {}, style: {} }), createTextNode: (t: string) => t });
    const off = installAutoDifficulty(() => 400);
    try {
      const plan = planFor();
      const before = JSON.stringify({ v: 1, ladderMatches: 12, tier: "easy", history: [] });
      mem.set(AUTO_KEY, before);
      const end: MatchEndPayload = {
        kind: turnStart(plan).kind,
        winner: "player",
        mySide: "player",
        myCrowns: 3,
        theirCrowns: 0,
        trophyDelta: 0,
        online: false,
        battle: battleFromSetup(plan.setup),
        replay: false,
        sandbox: countsForNobody(familyNow(plan, "classic")),
      };
      emit("matchEnd", end);
      expect(mem.get(AUTO_KEY)).toBe(before);
      expect(loadAutoState(400).ladderMatches).toBe(12);
    } finally {
      off();
    }
  });
});

describe("main.ts plays and settles a Family turn through these rules", () => {
  const main = readFileSync(decodeURIComponent(new URL("../main.ts", import.meta.url).pathname), "utf8") as string;
  const body = (name: string): string => {
    const at = main.indexOf(`function ${name}(`);
    expect(at, name).toBeGreaterThan(0);
    return main.slice(at, main.indexOf("\n}\n", at));
  };

  it("a turn starts from its plan: its kind, its own ruleset, its deck, its own level's computer", () => {
    const start = body("startFamilyTurn");
    expect(start).toContain("const start = turnStart(plan);");
    expect(start).toContain("battleKind = start.kind;");
    expect(start).toContain("party = { mode: start.mode, deck: start.deck };");
    expect(start).toContain("bot = start.bot;");
    expect(start).toContain("guestBattle = true;");
    expect(start).toContain("familyPlan = plan;");
  });

  it("the frame loop and both settle flags ask soloNow(), which carries the guest flag and the plan", () => {
    const now = body("soloNow");
    expect(now).toContain("guest: guestBattle,");
    expect(now).toContain("family: guestBattle ? familyPlan : null,");
    expect(main).toContain("else if (computerMoves(soloNow())) {");
    const finish = body("finishMatch");
    expect(finish).toContain("sandbox: countsForNobody(soloNow()),");
    expect(finish).toContain("sandbox: !online && countsForNobody(soloNow()),");
  });

  it("every other battle start forgets the plan", () => {
    const resets = main.split("\n").filter((l) => /^\s*guestBattle = (false|pendingGuest);/.test(l)).length;
    expect(resets).toBeGreaterThanOrEqual(5);
    expect(main.match(/^\s*guestBattle = (false|pendingGuest);\n(\s*pendingGuest = false;\n)?\s*familyPlan = null;/gm)?.length ?? 0).toBe(resets);
  });
});
