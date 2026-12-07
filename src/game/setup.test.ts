/**
 * The battle setup options (S44, src/game/setup.ts): how a puzzle, a trail
 * battle or a chosen head start can begin. An empty setup is an ordinary
 * battle bit for bit; every option is deterministic (the same setup, the
 * same battle, on every device).
 */
import { describe, expect, it } from "vitest";
import { createBattle, deployCard, distance, type BattleState, type Entity } from "./battle";
import { createBot, tickBot } from "./bot";
import { DEFAULT_DECK, type CardId } from "./cards";
import { ELIXIR_START } from "./elixir";
import { applySetup, holdSpot, isEmptySetup, MAX_SPARKS_RATE, setupProblems, type BattleSetup } from "./setup";
import { DOUBLE_ELIXIR_AT, HOLD_SLACK, sideSparksMultiplier, tick } from "./sim";
import { stateChecksum } from "../net/checksum";

const DT = 1 / 30;
const ENEMY_DECK: CardId[] = ["skeleton-army", "hog-rider", "valkyrie", "bats", "zap", "fireball", "musketeer", "tornado"];

function fresh(setup?: BattleSetup): BattleState {
  const b = createBattle(DEFAULT_DECK, ENEMY_DECK, {}, 1);
  applySetup(b, setup);
  return b;
}

function run(b: BattleState, seconds: number, each?: (b: BattleState, step: number) => void): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    each?.(b, i);
    tick(b, DT);
    b.events.length = 0;
  }
}

/** A minute of a scripted player against a seeded bot: the checksum every 10 s. */
function playMinute(setup?: BattleSetup): number[] {
  const b = fresh(setup);
  const bot = createBot(777, { thinkInterval: 1.1, pushAt: 7 });
  const sums: number[] = [];
  const plays: [number, CardId, number, number][] = [
    [60, "knight", 4, 22],
    [300, "archers", 14, 23],
    [600, "giant", 4, 24],
    [900, "musketeer", 14, 23],
    [1300, "fireball", 9, 10],
  ];
  for (let i = 0; i < 1800; i++) {
    for (const [at, c, x, y] of plays) if (at === i) deployCard(b, "player", c, x, y);
    tick(b, DT);
    tickBot(b, bot, DT);
    b.events.length = 0;
    if ((i + 1) % 300 === 0) sums.push(stateChecksum(b));
  }
  return sums;
}

const tower = (b: BattleState, side: "player" | "enemy", kind: Entity["kind"], left?: boolean): Entity =>
  b.entities.find((e) => e.side === side && e.kind === kind && (left === undefined || e.x < 9 === left))!;

describe("an empty setup is an ordinary battle", () => {
  it("changes nothing at all, bit for bit", () => {
    const plain = createBattle(DEFAULT_DECK, ENEMY_DECK, {}, 1);
    for (const empty of [undefined, null, {}, { player: {}, enemy: {} }, { enemy: { buildings: [], guards: [], towerHp: {} } }] as BattleSetup[]) {
      expect(isEmptySetup(empty)).toBe(true);
      expect(JSON.stringify(fresh(empty))).toBe(JSON.stringify(plain));
    }
    expect(playMinute({})).toEqual(playMinute());
  });

  it("a side's own Sparks pace of exactly 1 plays the very same battle", () => {
    expect(playMinute({ player: { sparksRate: 1 }, enemy: { sparksRate: 1 } })).toEqual(playMinute());
  });
});

describe("each side's own Sparks", () => {
  it("start: a side can begin with more or fewer Sparks (kept within 0 to 10)", () => {
    const b = fresh({ player: { sparks: 8 }, enemy: { sparks: 2 } });
    expect(b.player.elixir.amount).toBe(8);
    expect(b.enemy.elixir.amount).toBe(2);
    const c = fresh({ player: { sparks: 99 }, enemy: { sparks: -3 } });
    expect(c.player.elixir.amount).toBe(10);
    expect(c.enemy.elixir.amount).toBe(0);
    expect(fresh().player.elixir.amount).toBe(ELIXIR_START);
  });

  it("pace: a head start fills that side's bar faster, the other side's as usual; the clock's double still applies on top", () => {
    const b = fresh({ player: { sparks: 0, sparksRate: 1.5 }, enemy: { sparks: 0 } });
    run(b, 2.8 * 2);
    expect(b.player.elixir.amount).toBeCloseTo(3, 6);
    expect(b.enemy.elixir.amount).toBeCloseTo(2, 6);
    expect(sideSparksMultiplier(b, "player")).toBe(1.5);
    expect(sideSparksMultiplier(b, "enemy")).toBe(1);
    b.time = DOUBLE_ELIXIR_AT;
    expect(sideSparksMultiplier(b, "player")).toBe(3);
    expect(sideSparksMultiplier(b, "enemy")).toBe(2);
  });

  it("they start with less: a slower side fills slower; the pace is kept between above 0 and the most", () => {
    const b = fresh({ enemy: { sparks: 0, sparksRate: 0.5 } });
    run(b, 2.8 * 2);
    expect(b.enemy.elixir.amount).toBeCloseTo(1, 6);
    expect(fresh({ player: { sparksRate: 20 } }).player.sparksRate).toBe(MAX_SPARKS_RATE);
    for (const bad of [0, -1, Number.NaN]) expect(fresh({ player: { sparksRate: bad } }).player.sparksRate).toBeUndefined();
  });
});

describe("tower health at the start", () => {
  it("a side tower starts damaged (its bar shows what is missing); left and right as the board reads from the bottom", () => {
    const b = fresh({ enemy: { towerHp: { left: 600 } }, player: { towerHp: { right: 1000 } } });
    const left = tower(b, "enemy", "princess-tower", true);
    expect(left.hp).toBe(600);
    expect(left.maxHp).toBeGreaterThan(600);
    expect(tower(b, "enemy", "princess-tower", false).hp).toBe(left.maxHp);
    expect(tower(b, "player", "princess-tower", false).hp).toBe(1000);
    expect(tower(b, "player", "princess-tower", true).hp).toBe(left.maxHp);
  });

  it("a smaller King reads full and stays asleep, as a puzzle's weakened King", () => {
    const b = fresh({ enemy: { towerHp: { king: 1400 } } });
    const king = tower(b, "enemy", "king-tower");
    expect([king.hp, king.maxHp, king.active]).toEqual([1400, 1400, false]);
    run(b, 2);
    expect(king.active).toBe(false);
  });

  it("health is kept above 0 and at most full", () => {
    const b = fresh({ enemy: { towerHp: { left: -5, right: 1e9 } } });
    expect(tower(b, "enemy", "princess-tower", true).hp).toBe(1);
    expect(tower(b, "enemy", "princess-tower", false).hp).toBe(tower(b, "enemy", "princess-tower", false).maxHp);
  });
});

describe("buildings standing at the start", () => {
  it("an enemy Cannon guards a tower from the start: ready at once, at the enemy's card level, firing at a troop that comes near", () => {
    const b = createBattle(DEFAULT_DECK, ENEMY_DECK, { enemy: { cannon: 3 } }, 1);
    applySetup(b, { enemy: { buildings: [{ cardId: "cannon", x: 4, y: 10 }] } });
    const cannon = b.entities.find((e) => e.cardId === "cannon")!;
    expect(cannon).toMatchObject({ side: "enemy", kind: "building", deployTimer: 0 });
    const plain = createBattle(DEFAULT_DECK, ENEMY_DECK, {}, 1);
    applySetup(plain, { enemy: { buildings: [{ cardId: "cannon", x: 4, y: 10 }] } });
    expect(cannon.maxHp).toBeCloseTo(plain.entities.find((e) => e.cardId === "cannon")!.maxHp * 1.2, 6);
    b.player.elixir = { amount: 10 };
    expect(deployCard(b, "player", "knight", 4, 18)).toBe(true);
    const knight = b.entities.find((e) => e.cardId === "knight")!;
    const start = knight.hp;
    run(b, 8);
    expect(knight.hp).toBeLessThan(start);
  });

  it("wears down like a played card, or stands until broken with wears: false", () => {
    const b = fresh({ enemy: { buildings: [{ cardId: "cannon", x: 4, y: 10 }, { cardId: "tombstone", x: 14, y: 10, wears: false }] } });
    const cannon = b.entities.find((e) => e.cardId === "cannon")!;
    const stone = b.entities.find((e) => e.cardId === "tombstone")!;
    const [c0, s0] = [cannon.hp, stone.hp];
    run(b, 5);
    expect(cannon.hp).toBeLessThan(c0);
    expect(stone.hp).toBe(s0);
    // A spawner that stands keeps summoning (its skeletons march as usual).
    expect(b.entities.filter((e) => e.cardId === "skeletons" && e.side === "enemy").length).toBeGreaterThan(0);
  });

  it("a piece that cannot stand there is left out, and setupProblems names it", () => {
    const setup: BattleSetup = {
      enemy: {
        buildings: [
          { cardId: "knight", x: 4, y: 10 }, // not a building
          { cardId: "cannon", x: 4, y: 24 }, // the other side's half
          { cardId: "cannon", x: 3.5, y: 6.5 }, // on a tower
          { cardId: "cannon", x: 9, y: 16 }, // in the river
          { cardId: "cannon", x: 14, y: 10 }, // fine
        ],
        guards: [{ cardId: "cannon", x: 4, y: 10 }],
        sparks: 12,
        towerHp: { king: 9999 },
      },
    };
    const b = fresh(setup);
    expect(b.entities.filter((e) => e.kind === "building")).toHaveLength(1);
    expect(b.entities.filter((e) => e.kind === "troop")).toHaveLength(0);
    const problems = setupProblems(setup, createBattle(DEFAULT_DECK, ENEMY_DECK, {}, 1));
    expect(problems).toHaveLength(7);
    expect(problems.join("\n")).toMatch(/knight is not a building card/);
    expect(problems.join("\n")).toMatch(/not on its own half/);
    expect(problems.join("\n")).toMatch(/has no room/);
    expect(problems.join("\n")).toMatch(/cannon is not a troop card/);
    expect(setupProblems({ enemy: { buildings: [{ cardId: "cannon", x: 14, y: 10 }], guards: [{ cardId: "knight", x: 9, y: 9 }] } })).toEqual([]);
  });
});

describe("guards that hold a spot", () => {
  it("with nobody near, a guard stays at its post instead of marching on the towers", () => {
    const b = fresh({ enemy: { guards: [{ cardId: "knight", x: 4, y: 9 }, { cardId: "giant", x: 14, y: 9 }] } });
    const guards = b.entities.filter((e) => e.kind === "troop");
    expect(guards).toHaveLength(2);
    for (const g of guards) expect(g.holdAt).toEqual({ x: g.x, y: g.y });
    run(b, 20);
    for (const g of guards) expect(distance(g, g.holdAt!)).toBeLessThanOrEqual(HOLD_SLACK + 1e-9);
    // Not one step toward the player's towers.
    expect(b.entities.filter((e) => e.side === "player").every((e) => e.hp === e.maxHp)).toBe(true);
  });

  it("fights a troop that comes within its sight of the post, then walks back to its post", () => {
    const b = fresh({ enemy: { guards: [{ cardId: "knight", x: 4, y: 11 }] } });
    const guard = b.entities.find((e) => e.cardId === "knight" && e.side === "enemy")!;
    b.player.elixir = { amount: 10 };
    expect(deployCard(b, "player", "archers", 4, 18)).toBe(true);
    let moved = 0;
    run(b, 25, () => (moved = Math.max(moved, distance(guard, guard.holdAt!))));
    // It left its post to fight...
    expect(moved).toBeGreaterThan(1);
    expect(b.entities.some((e) => e.cardId === "archers")).toBe(false);
    // ...and stood at its post again once nobody was left near.
    expect(distance(guard, guard.holdAt!)).toBeLessThanOrEqual(HOLD_SLACK + 1e-9);
  });

  it("never chases past its post's reach: a troop marching by out of sight is left alone", () => {
    const b = fresh({ enemy: { guards: [{ cardId: "knight", x: 3, y: 9 }] } });
    const guard = b.entities.find((e) => e.cardId === "knight" && e.side === "enemy")!;
    b.player.elixir = { amount: 10 };
    // The Giant walks at the far tower down the other lane.
    expect(deployCard(b, "player", "giant", 15, 18)).toBe(true);
    let moved = 0;
    run(b, 12, () => (moved = Math.max(moved, distance(guard, guard.holdAt!))));
    expect(moved).toBeLessThanOrEqual(HOLD_SLACK + 1e-9);
  });

  it("a group's units each hold their own spot, all on the field", () => {
    const b = fresh({ enemy: { guards: [{ cardId: "skeleton-army", x: 1, y: 3 }] } });
    const army = b.entities.filter((e) => e.cardId === "skeleton-army");
    expect(army.length).toBeGreaterThan(5);
    for (const u of army) {
      expect(u.holdAt).toEqual({ x: u.x, y: u.y });
      expect(u.x).toBeGreaterThanOrEqual(u.radius);
      expect(u.y).toBeGreaterThanOrEqual(u.radius);
    }
    const units = [{ ...army[0], x: -4, y: 40 }];
    holdSpot(units);
    expect(units[0].holdAt!.x).toBe(units[0].radius);
  });
});

describe("determinism", () => {
  const SETUP: BattleSetup = {
    player: { sparks: 7, sparksRate: 1.25 },
    enemy: {
      sparks: 3,
      sparksRate: 0.8,
      towerHp: { left: 900, king: 2000 },
      buildings: [{ cardId: "cannon", x: 4, y: 10 }, { cardId: "tombstone", x: 14, y: 11, wears: false }],
      guards: [{ cardId: "valkyrie", x: 9, y: 8 }, { cardId: "musketeer", x: 14, y: 7 }],
    },
  };

  it("the same setup plays the same battle, every time", () => {
    const a = playMinute(SETUP);
    expect(a).toEqual(playMinute(SETUP));
    expect(a).not.toEqual(playMinute());
  });

  it("applies in a fixed order: entity ids follow the lists, the player's side first", () => {
    const b = fresh({ player: { guards: [{ cardId: "knight", x: 9, y: 24 }] }, enemy: { buildings: [{ cardId: "cannon", x: 4, y: 10 }], guards: [{ cardId: "knight", x: 9, y: 9 }] } });
    expect(b.entities.slice(6).map((e) => `${e.side}:${e.cardId}`)).toEqual(["enemy:cannon", "player:knight", "enemy:knight"]);
  });
});
