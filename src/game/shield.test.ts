/**
 * Round 11's party twists in the sim (S44): the lane shield of Rookie
 * battles (src/game/shield.ts) and the Big Finish's triple Sparks in the
 * last regular minute (setup rules). Both are off in every other battle,
 * bit for bit.
 */
import { describe, expect, it } from "vitest";
import { createBattle, deployCard, spawnUnits, type BattleState, type Entity } from "./battle";
import { createBot, tickBot } from "./bot";
import { createPilot, tickPilot } from "./pilot";
import { DIFFICULTIES } from "../match/difficulty";
import { DEFAULT_DECK, type CardId } from "./cards";
import { SECONDS_PER_ELIXIR } from "./elixir";
import { applySetup, isEmptySetup, setupProblems, type BattleSetup } from "./setup";
import { canRaiseShield, raiseShield, SHIELD_SECONDS, shieldUp, wallHolds, wallY } from "./shield";
import { BATTLE_DURATION, DOUBLE_ELIXIR_AT, elixirMultiplier, tick } from "./sim";
import { stateChecksum } from "../net/checksum";

const DT = 1 / 30;
const ENEMY_DECK: CardId[] = ["skeleton-army", "hog-rider", "valkyrie", "bats", "zap", "fireball", "musketeer", "giant"];
const SHIELDS: BattleSetup = { rules: { laneShields: true } };

function fresh(setup?: BattleSetup): BattleState {
  const b = createBattle(DEFAULT_DECK, ENEMY_DECK, {}, 1);
  applySetup(b, setup);
  return b;
}

function run(b: BattleState, seconds: number, each?: (b: BattleState) => void): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    tick(b, DT);
    each?.(b);
    b.events.length = 0;
  }
}

const unitOf = (b: BattleState, card: CardId, side: "player" | "enemy"): Entity | undefined =>
  b.entities.find((e) => e.cardId === card && e.side === side && e.hp > 0);

describe("the lane shield", () => {
  it("is not there in an ordinary battle", () => {
    const b = fresh();
    expect(b.shields).toBeUndefined();
    expect(canRaiseShield(b, "player")).toBe(false);
    expect(raiseShield(b, "player", "left")).toBe(false);
    expect(wallHolds(b)).toBeNull();
  });

  it("each side has one, raised once, in one lane", () => {
    const b = fresh(SHIELDS);
    expect(canRaiseShield(b, "player")).toBe(true);
    expect(canRaiseShield(b, "enemy")).toBe(true);
    expect(raiseShield(b, "player", "left")).toBe(true);
    expect(b.events.some((e) => e.type === "shield" && e.side === "player" && e.lane === "left")).toBe(true);
    expect(raiseShield(b, "player", "right")).toBe(false); // once
    expect(canRaiseShield(b, "enemy")).toBe(true); // the other side's own
    expect(shieldUp(b, "player")).toBe(true);
    run(b, SHIELD_SECONDS + 0.1);
    expect(shieldUp(b, "player")).toBe(false);
    expect(raiseShield(b, "player", "left")).toBe(false); // gone for good
  });

  it("holds the other side's troops in front of it while it stands, then lets them on", () => {
    const b = fresh(SHIELDS);
    raiseShield(b, "player", "left");
    spawnUnits(b, "enemy", "giant", 3.5, 13);
    const giant = unitOf(b, "giant", "enemy")!;
    let furthest = 0;
    run(b, SHIELD_SECONDS - 0.5, () => {
      furthest = Math.max(furthest, giant.y);
    });
    // It reached the wall and waited there.
    expect(furthest).toBeLessThanOrEqual(wallY("player") - giant.radius + 1e-9);
    expect(furthest).toBeGreaterThan(wallY("player") - giant.radius - 0.5);
    run(b, 4);
    expect(giant.hp > 0 ? giant.y : Infinity).toBeGreaterThan(wallY("player"));
  });

  it("holds flyers too, but not in the other lane, and never its own side's troops", () => {
    const b = fresh(SHIELDS);
    raiseShield(b, "player", "left");
    spawnUnits(b, "enemy", "balloon", 3.5, 12);
    spawnUnits(b, "enemy", "giant", 14.5, 14);
    spawnUnits(b, "player", "knight", 3.5, 20);
    const balloon = unitOf(b, "balloon", "enemy")!;
    const giant = unitOf(b, "giant", "enemy")!;
    const knight = unitOf(b, "knight", "player")!;
    let balloonMax = 0;
    let giantMax = 0;
    let knightMin = Infinity;
    run(b, SHIELD_SECONDS - 1, () => {
      if (balloon.hp > 0) balloonMax = Math.max(balloonMax, balloon.y);
      if (giant.hp > 0) giantMax = Math.max(giantMax, giant.y);
      if (knight.hp > 0) knightMin = Math.min(knightMin, knight.y);
    });
    expect(balloonMax).toBeLessThanOrEqual(wallY("player"));
    expect(giantMax).toBeGreaterThan(wallY("player")); // the right lane has no wall
    expect(knightMin).toBeLessThan(wallY("player")); // the owner's troops walk through
  });

  it("the enemy's wall holds the player's troops on the far half", () => {
    const b = fresh(SHIELDS);
    raiseShield(b, "enemy", "right");
    spawnUnits(b, "player", "giant", 14.5, 19);
    const giant = unitOf(b, "giant", "player")!;
    let nearest = Infinity;
    run(b, SHIELD_SECONDS - 0.5, () => {
      nearest = Math.min(nearest, giant.y);
    });
    expect(nearest).toBeGreaterThanOrEqual(wallY("enemy") + giant.radius - 1e-9);
  });

  it("a troop already past the wall when it rises is not pulled back", () => {
    const b = fresh(SHIELDS);
    spawnUnits(b, "enemy", "giant", 3.5, 19);
    const giant = unitOf(b, "giant", "enemy")!;
    raiseShield(b, "player", "left");
    const y0 = giant.y;
    run(b, 2);
    expect(giant.y).toBeGreaterThanOrEqual(y0);
  });

  it("plays the same on every run (lockstep and Watch again)", () => {
    const sums = (): number[] => {
      const b = fresh(SHIELDS);
      const bot = createBot(42, { thinkInterval: 1, pushAt: 7 });
      const out: number[] = [];
      for (let i = 0; i < 2400; i++) {
        if (i === 30) deployCard(b, "player", "giant", 3.5, 24);
        if (i === 400) raiseShield(b, "player", "left");
        tick(b, DT);
        tickBot(b, bot, DT);
        b.events.length = 0;
        if ((i + 1) % 400 === 0) out.push(stateChecksum(b));
      }
      return out;
    };
    expect(sums()).toEqual(sums());
  });

  it("the computer raises its shield only for a big push at a tower that is nearly down", () => {
    // Its right tower is nearly down and a Giant with a Musketeer crosses at it.
    const b = fresh(SHIELDS);
    const tower = b.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower" && e.x > 9)!;
    tower.hp = tower.maxHp * 0.25;
    spawnUnits(b, "player", "giant", 14.5, 18.5);
    spawnUnits(b, "player", "musketeer", 14.5, 20.5);
    const bot = createBot(7, { thinkInterval: 1, pushAt: 10 });
    let raised: string | null = null;
    run(b, 1.1, (s) => {
      tickBot(s, bot, DT);
      const ev = s.events.find((e) => e.type === "shield");
      if (ev && ev.type === "shield") raised = `${ev.side}:${ev.lane}`;
    });
    expect(raised).toBe("enemy:right");
  });

  it("round 11 review: the computer keeps its shield for a tower at half health, and for a fallen tower while its King is well", () => {
    for (const hurt of ["half", "fallen"] as const) {
      const b = fresh(SHIELDS);
      const tower = b.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower" && e.x > 9)!;
      if (hurt === "half") tower.hp = tower.maxHp * 0.5;
      else b.entities = b.entities.filter((e) => e !== tower);
      spawnUnits(b, "player", "giant", 14.5, 18.5);
      spawnUnits(b, "player", "musketeer", 14.5, 20.5);
      const bot = createBot(7, { thinkInterval: 1, pushAt: 10 });
      let raised = false;
      run(b, 3, (s) => {
        tickBot(s, bot, DT);
        if (s.events.some((e) => e.type === "shield")) raised = true;
      });
      expect(raised, hurt).toBe(false);
    }
  });

  it("round 11 review: in Rookie battles a near-random child's computer raises its shield in a few battles, not nearly all", () => {
    // At 60% (or any fallen tower) it rose in about 9 battles in 10.
    let raises = 0;
    const N = 20;
    for (let i = 0; i < N; i++) {
      const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
      applySetup(b, SHIELDS);
      const bot = createBot(100 + i, DIFFICULTIES.rookie);
      const pilot = createPilot(7000 + i);
      while (!b.result && b.time < BATTLE_DURATION + 61) {
        tickPilot(b, pilot, DT);
        tick(b, DT);
        tickBot(b, bot, DT);
        if (b.events.some((e) => e.type === "shield" && e.side === "enemy")) raises++;
        b.events.length = 0;
      }
    }
    expect(raises / N).toBeLessThanOrEqual(0.5);
  }, 120_000);

  it("the computer keeps its shield while its tower is healthy, or in a battle without shields", () => {
    for (const setup of [SHIELDS, undefined]) {
      const b = fresh(setup);
      if (!setup) b.entities.filter((e) => e.side === "enemy" && e.kind === "princess-tower").forEach((t) => (t.hp = t.maxHp * 0.3));
      spawnUnits(b, "player", "giant", 14.5, 18.5);
      spawnUnits(b, "player", "musketeer", 14.5, 20.5);
      const bot = createBot(7, { thinkInterval: 1, pushAt: 10 });
      let raised = false;
      run(b, 3, (s) => {
        tickBot(s, bot, DT);
        if (s.events.some((e) => e.type === "shield")) raised = true;
      });
      expect(raised).toBe(false);
    }
  });

  it("is part of the battle's fingerprint only when the battle has shields", () => {
    const plain = fresh();
    const empty = fresh({});
    expect(stateChecksum(empty)).toBe(stateChecksum(plain));
    const a = fresh(SHIELDS);
    const b = fresh(SHIELDS);
    raiseShield(b, "player", "left");
    expect(stateChecksum(a)).not.toBe(stateChecksum(b));
  });
});

describe("the Big Finish: triple Sparks in the last regular minute", () => {
  it("is a setup rule, checked like the others", () => {
    expect(isEmptySetup({ rules: { finalMinuteRate: 3 } })).toBe(false);
    expect(isEmptySetup({ rules: {} })).toBe(true);
    expect(setupProblems({ rules: { finalMinuteRate: 3, laneShields: true } })).toEqual([]);
    expect(setupProblems({ rules: { finalMinuteRate: 4 as 3 } })).toHaveLength(1);
  });

  it("fills three times as fast in the last minute, and overtime stays triple", () => {
    const b = fresh({ rules: { finalMinuteRate: 3 } });
    expect(elixirMultiplier(b)).toBe(1);
    b.time = DOUBLE_ELIXIR_AT;
    expect(elixirMultiplier(b)).toBe(3);
    b.overtime = true;
    expect(elixirMultiplier(b)).toBe(3);
    const plain = fresh();
    plain.time = DOUBLE_ELIXIR_AT;
    expect(elixirMultiplier(plain)).toBe(2);
  });

  it("the bar really fills that fast in the battle", () => {
    const fill = (setup?: BattleSetup): number => {
      const b = fresh(setup);
      b.time = DOUBLE_ELIXIR_AT + 1;
      b.player.elixir = { amount: 0 };
      run(b, 1.2);
      return b.player.elixir.amount;
    };
    expect(fill({ rules: { finalMinuteRate: 3 } })).toBeCloseTo((3 * 1.2) / SECONDS_PER_ELIXIR, 5);
    expect(fill()).toBeCloseTo((2 * 1.2) / SECONDS_PER_ELIXIR, 5);
  });

  it("changes nothing before the last minute", () => {
    const sums = (setup?: BattleSetup): number => {
      const b = fresh(setup);
      run(b, 60);
      return stateChecksum(b);
    };
    expect(sums({ rules: { finalMinuteRate: 3 } })).toBe(sums());
    expect(BATTLE_DURATION - DOUBLE_ELIXIR_AT).toBe(60);
  });
});
