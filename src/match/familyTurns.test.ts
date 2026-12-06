import { describe, expect, it } from "vitest";
import { tickBot } from "../game/bot";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { tick } from "../game/sim";
import { TIERS } from "./difficulty";
import {
  FAMILY_DEFAULT_LEVEL,
  FAMILY_LEVELS,
  FAMILY_MAX,
  familyTotal,
  freeGuestCrests,
  goodMoment,
  newRound,
  noteTurn,
  opponentPlays,
  roundOver,
  turnBot,
  turnPlan,
  type FamilyMember,
} from "./familyTurns";
import { botPlays } from "./soloRules";
import { battleFromSetup, SIM_DT } from "./tape";

const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];
const member = (crest: number, tier = FAMILY_DEFAULT_LEVEL, guest = false): FamilyMember => ({ crest, tier, guest });

function round(members: FamilyMember[]) {
  return newRound(members, DEFAULT_DECK, FOE, 4321, ["princess", "cannoneer"], ["rally", "salvo"]);
}

/**
 * Run a turn the way main.ts's frame loop does (the sim step, then the
 * computer when botPlays says it plays), with nobody playing the bottom
 * side, and count the cards the computer puts down.
 */
function opponentCards(plan: ReturnType<typeof turnPlan>, seconds: number): number {
  const battle = battleFromSetup(plan.setup);
  const bot = turnBot(plan);
  let cards = 0;
  for (let i = 0; i < seconds * 30 && !battle.result; i++) {
    tick(battle, SIM_DT);
    if (botPlays(plan.kind, plan.modeId)) tickBot(battle, bot, SIM_DT);
    cards += battle.events.filter((e) => (e.type === "deploy" || e.type === "spell") && e.side === "enemy").length;
    battle.events.length = 0;
  }
  return cards;
}

describe("Family turns: every turn meets a real, playing opponent (review problem 2)", () => {
  it("the opponent takes its turns: never the sleeping Sandbox bot, never a challenge's", () => {
    const plan = turnPlan(round([member(0)]));
    expect(opponentPlays(plan)).toBe(true);
    // The check this test relies on does catch a still opponent.
    expect(botPlays("ladder", "sandbox")).toBe(false);
    expect(botPlays("challenge", "classic")).toBe(false);
  });

  for (const tier of FAMILY_LEVELS) {
    it(`at ${tier}, the computer places cards (at least 4 in 90 seconds)`, () => {
      const plan = turnPlan(round([member(1, tier)]));
      expect(plan.tier).toBe(tier);
      expect(opponentCards(plan, 90)).toBeGreaterThanOrEqual(4);
    });
  }

  it("the gentle levels only: Warm-up, Friendly, Steady, Fair; Friendly to start", () => {
    expect(FAMILY_LEVELS).toEqual(["practice", "rookie", "easy", "normal"]);
    expect(FAMILY_LEVELS.every((t) => TIERS.includes(t))).toBe(true);
    expect(FAMILY_DEFAULT_LEVEL).toBe("rookie");
  });
});

describe("fair turns: the same deck, the same opponent deck and seed for everyone", () => {
  it("only each member's level differs", () => {
    const r = round([member(0, "practice"), member(3, "normal", true), member(5, "rookie", true)]);
    const plans = r.members.map((_, i) => turnPlan(r, i));
    for (const p of plans) {
      expect(p.setup).toEqual(plans[0].setup);
      expect(p.seed).toBe(plans[0].seed);
      expect(p.kind).toBe("ladder");
      expect(p.modeId).toBe("classic");
    }
    expect(plans.map((p) => p.tier)).toEqual(["practice", "normal", "rookie"]);
    // No card levels on either side: the youngest's deck is as strong as anyone's.
    expect(plans[0].setup.levels).toEqual([{}, {}]);
    expect(plans[0].setup.decks).toEqual([DEFAULT_DECK, FOE]);
  });

  it("the same level and seed give the very same computer play", () => {
    const r = round([member(0), member(1, FAMILY_DEFAULT_LEVEL, true)]);
    expect(opponentCards(turnPlan(r, 0), 60)).toBe(opponentCards(turnPlan(r, 1), 60));
  });

  it("at most six take turns", () => {
    const r = round(Array.from({ length: 8 }, (_, i) => member(i)));
    expect(r.members).toHaveLength(FAMILY_MAX);
  });
});

describe("the shared family total, with no ranking", () => {
  it("adds every turn's crowns into one number", () => {
    let r = round([member(0), member(1), member(2)]);
    expect(familyTotal(r)).toBe(0);
    r = noteTurn(r, 0, { crowns: 2, moment: { kind: "held" } });
    r = noteTurn(r, 1, { crowns: 0, moment: { kind: "brave" } });
    expect(roundOver(r)).toBe(false);
    r = noteTurn(r, 2, { crowns: 3, moment: { kind: "top-card", card: "giant" } });
    expect(familyTotal(r)).toBe(5);
    expect(roundOver(r)).toBe(true);
  });

  it("a good moment is always a kind one, and never a crown count (no ranking side by side)", () => {
    const b = battleFromSetup(turnPlan(round([member(0)])).setup);
    expect(goodMoment(b).kind).toBe("brave");
    b.player.stats.damageByCard = { knight: 300, archers: 500 };
    expect(goodMoment(b)).toEqual({ kind: "top-card", card: "archers" });
    b.player.stats.damageDealt = 800;
    expect(goodMoment(b)).toEqual({ kind: "held" });
    // Crowns change nothing: the moment is the same at 0, 1 or 3 crowns.
    for (const crowns of [1, 2, 3]) {
      b.player.crowns = crowns;
      expect(goodMoment(b), String(crowns)).toEqual({ kind: "held" });
    }
    b.entities = b.entities.filter((e) => !(e.side === "player" && e.kind === "princess-tower"));
    expect(goodMoment(b)).toEqual({ kind: "top-card", card: "archers" });
  });

  it("guests pick from the badges nobody has", () => {
    expect(freeGuestCrests([0, 3])).toEqual([1, 2, 4, 5, 6, 7]);
  });
});
