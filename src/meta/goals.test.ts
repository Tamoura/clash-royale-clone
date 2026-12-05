import { describe, expect, it } from "vitest";
import { createBattle, deployCard, spawnUnits, type BattleState } from "../game/battle";
import { tick } from "../game/sim";
import {
  GoalTracker,
  QUIET_SECONDS,
  aimReached,
  crownsNeeded,
  laneOf,
  sideTowerStanding,
  stillWorking,
  towersStanding,
  type Goal,
} from "./goals";

const DECK = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "mini-pekka", "valkyrie"] as const;
const fresh = (): BattleState => createBattle([...DECK], [...DECK], {}, 1, {}, { player: null, enemy: null });

/** Knock a tower over the way the sim does it: no HP, then one step to settle the death. */
function fell(b: BattleState, side: "player" | "enemy", kind: "princess-tower" | "king-tower", lowX?: boolean): void {
  const t = b.entities.find((e) => e.side === side && e.kind === kind && (lowX === undefined || e.x < 9 === lowX))!;
  t.hp = 0;
  tick(b, 1 / 30);
}

describe("lanes as each side sees the board", () => {
  it("the player's left is the low x; the guest's board is turned round", () => {
    expect(laneOf(3.5, "player")).toBe("left");
    expect(laneOf(14.5, "player")).toBe("right");
    expect(laneOf(3.5, "enemy")).toBe("right");
    expect(laneOf(14.5, "enemy")).toBe("left");
  });

  it("reads which side tower still stands", () => {
    const b = fresh();
    expect(sideTowerStanding(b, "enemy", "left", "player")).toBe(true);
    fell(b, "enemy", "princess-tower", true);
    expect(sideTowerStanding(b, "enemy", "left", "player")).toBe(false);
    expect(sideTowerStanding(b, "enemy", "right", "player")).toBe(true);
    expect(towersStanding(b, "enemy")).toBe(2);
    expect(towersStanding(b, "player")).toBe(3);
  });
});

describe("aims", () => {
  it("a lane's tower: only that one counts, and the King falling takes every tower", () => {
    const b = fresh();
    const left = { kind: "tower", lane: "left" } as const;
    fell(b, "enemy", "princess-tower", false);
    expect(aimReached(b, left)).toBe(false);
    expect(aimReached(b, { kind: "tower", lane: "right" })).toBe(true);
    expect(aimReached(b, { kind: "tower", lane: "any" })).toBe(true);
    const k = fresh();
    fell(k, "enemy", "king-tower");
    expect(aimReached(k, left)).toBe(true);
  });

  it("crowns: two side towers, or the King for three", () => {
    const b = fresh();
    fell(b, "enemy", "princess-tower", true);
    expect(aimReached(b, { kind: "crowns", count: 1 })).toBe(true);
    expect(aimReached(b, { kind: "crowns", count: 2 })).toBe(false);
    fell(b, "enemy", "princess-tower", false);
    expect(aimReached(b, { kind: "crowns", count: 2 })).toBe(true);
    expect(aimReached(b, { kind: "crowns", count: 3 })).toBe(false);
    fell(b, "enemy", "king-tower");
    expect(aimReached(b, { kind: "crowns", count: 3 })).toBe(true);
  });

  it("survive: the time, with every tower standing", () => {
    const b = fresh();
    const aim = { kind: "survive", seconds: 5 } as const;
    expect(aimReached(b, aim)).toBe(false);
    b.time = 5;
    expect(aimReached(b, aim)).toBe(true);
    fell(b, "player", "princess-tower", true);
    expect(aimReached(b, aim)).toBe(false);
  });

  it("the crowns a goal chip shows", () => {
    expect(crownsNeeded({ kind: "tower", lane: "left" })).toBe(1);
    expect(crownsNeeded({ kind: "crowns", count: 3 })).toBe(3);
    expect(crownsNeeded({ kind: "survive", seconds: 30 })).toBeNull();
  });

  it("works for the other side too (a friend game's guest)", () => {
    const b = fresh();
    fell(b, "player", "princess-tower", false); // the guest's left
    expect(aimReached(b, { kind: "tower", lane: "left" }, "enemy")).toBe(true);
    expect(aimReached(b, { kind: "tower", lane: "right" }, "enemy")).toBe(false);
  });
});

describe("the tracker", () => {
  it("plays: only the allowed cards, and no more than the limit", () => {
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { onlyCards: ["giant", "musketeer", "fireball"], maxPlays: 3 } });
    expect(g.allows("knight")).toBe(false);
    expect(g.allows("giant")).toBe(true);
    expect(g.playsLeft()).toBe(3);
    g.notePlay("giant");
    g.notePlay("musketeer");
    g.notePlay("fireball");
    expect(g.playsLeft()).toBe(0);
    expect(g.allows("giant")).toBe(false);
    expect(g.plays).toEqual(["giant", "musketeer", "fireball"]);
    const open = new GoalTracker({ aim: { kind: "tower", lane: "any" } });
    expect(open.playsLeft()).toBeNull();
    expect(open.allows("knight")).toBe(true);
  });

  it("wins the moment the aim is reached, and keeps saying so", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" } });
    expect(g.check(b)).toEqual({ state: "playing" });
    fell(b, "enemy", "princess-tower", true);
    expect(g.check(b)).toEqual({ state: "won" });
    expect(g.settled).toEqual({ state: "won" });
    b.entities.length = 0;
    expect(g.check(b)).toEqual({ state: "won" });
    expect(g.allows("knight")).toBe(false);
  });

  it("keepTowers: a fallen tower of yours misses the goal", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "crowns", count: 3 }, rules: { keepTowers: true } });
    fell(b, "player", "princess-tower", true);
    expect(g.check(b)).toEqual({ state: "lost", why: "tower-fell" });
  });

  it("reaching the aim on the step a tower of yours fell still wins", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { keepTowers: true } });
    b.entities.find((e) => e.side === "player" && e.kind === "princess-tower")!.hp = 0;
    b.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower" && e.x < 9)!.hp = 0;
    tick(b, 1 / 30);
    expect(g.check(b)).toEqual({ state: "won" });
  });

  it("out of cards: only once nothing of yours is still working, after a quiet moment", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { maxPlays: 1 } });
    b.player.elixir = { amount: 10 };
    expect(deployCard(b, "player", "knight", 3.5, 20)).toBe(true);
    g.notePlay("knight");
    expect(stillWorking(b, "player")).toBe(true);
    tick(b, 1 / 30);
    expect(g.check(b).state).toBe("playing");
    // The knight is gone: a quiet moment first, then the verdict.
    for (const e of b.entities) if (e.side === "player" && e.cardId) e.hp = 0;
    tick(b, 1 / 30);
    expect(stillWorking(b, "player")).toBe(false);
    expect(g.check(b).state).toBe("playing");
    const until = b.time + QUIET_SECONDS + 0.05;
    while (b.time < until) tick(b, 1 / 30);
    expect(g.check(b)).toEqual({ state: "lost", why: "out-of-cards" });
  });

  it("a wrong card or one too many misses the goal (the screens never let one through)", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { onlyCards: ["giant"] } });
    g.notePlay("knight");
    expect(g.check(b)).toEqual({ state: "lost", why: "wrong-card" });
    const h = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { maxPlays: 1 } });
    h.notePlay("giant");
    h.notePlay("giant");
    expect(h.check(b)).toEqual({ state: "lost", why: "wrong-card" });
  });

  it("the time rule, and a battle that ended by its own rules", () => {
    const b = fresh();
    const g = new GoalTracker({ aim: { kind: "tower", lane: "left" }, rules: { withinSeconds: 10 } });
    b.time = 10;
    expect(g.check(b)).toEqual({ state: "lost", why: "time" });
    const c = fresh();
    const h = new GoalTracker({ aim: { kind: "crowns", count: 3 } });
    c.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(h.check(c)).toEqual({ state: "lost", why: "battle-over" });
  });

  it("a survive aim: lost when a tower falls, won at the time", () => {
    const goal: Goal = { aim: { kind: "survive", seconds: 3 } };
    const b = fresh();
    const g = new GoalTracker(goal);
    b.time = 3;
    expect(g.check(b)).toEqual({ state: "won" });
    const c = fresh();
    const h = new GoalTracker(goal);
    spawnUnits(c, "enemy", "knight", 3.5, 12);
    fell(c, "player", "princess-tower", true);
    expect(h.check(c)).toEqual({ state: "lost", why: "tower-fell" });
  });
});
