/**
 * Round 11's three new cards (sim v4, S44): the Lamp Keeper (the
 * astronomer in the Golden Age), the Toymaker (the engineer) and her
 * wind-up beetles, and the Kite Flyer (the falconer). Each mechanic they
 * add has a test here, and so does the rule that every older card fights
 * exactly as before.
 */
import { describe, expect, it } from "vitest";
import { createBattle, deployCard, levelMultiplier, spawnUnits, type BattleState, type Entity } from "./battle";
import { createHand } from "./hand";
import { CARDS, DECK, TOKEN_IDS, getCard, isDeckable, type CardId } from "./cards";
import { createDraft } from "./draft";
import { dailyDeck } from "./daily";
import { createBot, tickBot } from "./bot";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "./sim";
import { V3_CARDS, V4, V4_NEW_CARDS } from "../net/gameVersions";
import { playableCardIds } from "../net/validate";
import { CODE_CARDS } from "../meta/deckCode";

const DT = 1 / 30;
const NEW: readonly CardId[] = ["lamp-keeper", "toymaker", "kite-flyer"];

function run(b: BattleState, seconds: number): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) tick(b, DT);
}

/** A battle with only the units a test puts down: every tower far away is asleep or out of reach. */
function quiet(): BattleState {
  return createBattle();
}

/** Ready at once: skip the deploy pop-up. */
function ready(units: Entity[]): Entity[] {
  for (const u of units) u.deployTimer = 0;
  return units;
}

describe("the three new cards", () => {
  it("are deck cards in both editions' one list, with a token for the beetle", () => {
    for (const id of NEW) {
      expect(isDeckable(id), id).toBe(true);
      expect(DECK, id).toContain(id);
    }
    expect(TOKEN_IDS).toContain("wind-up-beetle");
    expect(isDeckable("wind-up-beetle")).toBe(false);
    expect(DECK).not.toContain("wind-up-beetle");
  });

  it("are version 4's new cards: the server's list is exactly the game's deck cards", () => {
    expect([...V4_NEW_CARDS]).toEqual([...NEW]);
    expect([...V4.cards].sort()).toEqual([...playableCardIds()].sort());
    for (const id of NEW) expect(V3_CARDS, id).not.toContain(id);
  });

  it("get the next deck-code numbers (old codes keep their cards)", () => {
    expect(CODE_CARDS.slice(-3)).toEqual([...NEW]);
  });

  it("never reach a deck as the beetle: drafts and the daily deck draw only deck cards", () => {
    for (let s = 1; s <= 40; s++) {
      const d = createDraft(s);
      expect([...d.offers, ...d.remaining]).not.toContain("wind-up-beetle");
      expect(dailyDeck(`2026-12-${String((s % 28) + 1).padStart(2, "0")}`)).not.toContain("wind-up-beetle");
    }
  });

  it("stay inside today's level cap and add no special-unit system: plain troops with one cost each", () => {
    for (const id of NEW) {
      const c = getCard(id);
      expect(c.kind, id).toBe("troop");
      expect(c.cost, id).toBeGreaterThanOrEqual(3);
      expect(c.cost, id).toBeLessThanOrEqual(4);
    }
  });
});

describe("the Lamp Keeper's beam", () => {
  it("runs down the line and slows every enemy it crosses", () => {
    const b = quiet();
    const [lamp] = ready(spawnUnits(b, "player", "lamp-keeper", 9, 22));
    const front = ready(spawnUnits(b, "enemy", "knight", 9, 17.5))[0];
    const back = ready(spawnUnits(b, "enemy", "knight", 9, 16.6))[0];
    front.speed = 0;
    back.speed = 0;
    const hp = [front.hp, back.hp];
    run(b, 1.2);
    expect(lamp.hp).toBeGreaterThan(0);
    expect(front.hp).toBeLessThan(hp[0]);
    expect(back.hp).toBeLessThan(hp[1]);
    expect(front.slowTimer).toBeGreaterThan(0);
    expect(back.slowTimer).toBeGreaterThan(0);
  });

  it("hits flyers too", () => {
    const b = quiet();
    ready(spawnUnits(b, "player", "lamp-keeper", 9, 22));
    const [bat] = ready(spawnUnits(b, "enemy", "baby-dragon", 9, 17));
    bat.speed = 0;
    const hp = bat.hp;
    run(b, 1.2);
    expect(bat.hp).toBeLessThan(hp);
    expect(bat.slowTimer).toBeGreaterThan(0);
  });

  it("is the only piercing shot that slows: the Arrow Mage and the Axe Bearer pierce without slowing, as before", () => {
    for (const id of ["magic-archer", "executioner"] as CardId[]) {
      const b = quiet();
      ready(spawnUnits(b, "player", id, 9, 21));
      const [k] = ready(spawnUnits(b, "enemy", "knight", 9, 17));
      k.speed = 0;
      const hp = k.hp;
      run(b, 2.6);
      expect(k.hp, id).toBeLessThan(hp);
      expect(k.slowTimer, id).toBe(0);
    }
  });
});

describe("the Toymaker's wind-up beetles", () => {
  it("winds up a beetle soon after landing, then one every 5 seconds", () => {
    const b = quiet();
    deployGive(b, "toymaker", 9, 24);
    const count = (): number => b.entities.filter((e) => e.cardId === "wind-up-beetle").length;
    run(b, 2.2); // the 1 s pop-up, then the first wind-up a second later
    expect(count()).toBe(1);
    run(b, 5.2);
    expect(count()).toBe(2);
  });

  it("each beetle takes the Toymaker's level, credits its bites to her, and is a little troop", () => {
    const b = createBattle(undefined, undefined, { player: { toymaker: 5 } });
    deployGive(b, "toymaker", 9, 24);
    run(b, 2.2);
    const beetle = b.entities.find((e) => e.cardId === "wind-up-beetle")!;
    expect(beetle).toBeDefined();
    expect(beetle.sourceCardId).toBe("toymaker");
    const base = CARDS["wind-up-beetle"];
    if (base.kind !== "troop") throw new Error("beetle is a troop");
    const mult = levelMultiplier({ toymaker: 5 }, "toymaker");
    expect(beetle.maxHp).toBeCloseTo(base.unit.maxHp * mult, 9);
    expect(beetle.flying).toBe(false);
  });
});

describe("the Kite Flyer", () => {
  it("looks up first: a flyer in her sight before a nearer ground troop", () => {
    const b = quiet();
    const [kite] = ready(spawnUnits(b, "player", "kite-flyer", 9, 21));
    const [knight] = ready(spawnUnits(b, "enemy", "knight", 9, 18.5));
    const imps = ready(spawnUnits(b, "enemy", "minions", 11, 17.5));
    knight.speed = 0;
    for (const m of imps) m.speed = 0;
    tick(b, DT);
    expect(imps.map((m) => m.id)).toContain(kite.targetId);
  });

  it("leaves a ground foe for a flyer that comes into sight", () => {
    const b = quiet();
    const [kite] = ready(spawnUnits(b, "player", "kite-flyer", 9, 21));
    const [knight] = ready(spawnUnits(b, "enemy", "knight", 9, 18));
    knight.speed = 0;
    run(b, 0.5);
    expect(kite.targetId).toBe(knight.id);
    const [bird] = ready(spawnUnits(b, "enemy", "baby-dragon", 12, 18));
    bird.speed = 0;
    tick(b, DT);
    expect(kite.targetId).toBe(bird.id);
  });

  it("hits a flyer three times as hard, and a ground troop or a tower at her usual damage", () => {
    const c = CARDS["kite-flyer"];
    if (c.kind !== "troop") throw new Error("kite flyer is a troop");
    const base = c.unit.damage;
    expect(c.unit.airDamageFactor).toBe(3);

    const b = quiet();
    ready(spawnUnits(b, "player", "kite-flyer", 9, 21));
    const [dragon] = ready(spawnUnits(b, "enemy", "baby-dragon", 9, 17));
    dragon.speed = 0;
    const hp = dragon.hp;
    run(b, 0.9); // one shot lands
    expect(hp - dragon.hp).toBeCloseTo(base * 3, 6);

    const g = quiet();
    ready(spawnUnits(g, "player", "kite-flyer", 9, 21));
    const [knight] = ready(spawnUnits(g, "enemy", "knight", 9, 17));
    knight.speed = 0;
    const khp = knight.hp;
    run(g, 0.9);
    expect(khp - knight.hp).toBeCloseTo(base, 6);
  });

  it("every older card hits flyers exactly as before (no hidden air bonus)", () => {
    for (const id of DECK) {
      const c = CARDS[id];
      if (c.kind === "spell" || id === "kite-flyer") continue;
      expect(c.unit.airDamageFactor ?? 1, id).toBe(1);
    }
  });
});

describe("the computer opponent and the new cards", () => {
  it("answers a flyer with the Kite Flyer when it holds one", () => {
    const b = createBattle();
    b.enemy.hand = createHand(["kite-flyer", "knight", "musketeer", "archers", "giant", "fireball", "zap", "arrows"]);
    b.enemy.elixir = { amount: 10 };
    const [dragon] = spawnUnits(b, "player", "baby-dragon", 9, 13);
    dragon.speed = 0;
    const bot = createBot(3);
    tickBot(b, bot, 1.01);
    const played = b.entities.filter((e) => e.side === "enemy" && e.kind === "troop").map((e) => e.cardId);
    expect(played).toEqual(["kite-flyer"]);
  });

  it("without one, it answers the flyer exactly as before (the same single draw)", () => {
    const run = (): (string | null)[] => {
      const b = createBattle();
      b.enemy.hand = createHand(["knight", "musketeer", "archers", "giant", "fireball", "zap", "arrows", "wizard"]);
      b.enemy.elixir = { amount: 10 };
      const [dragon] = spawnUnits(b, "player", "baby-dragon", 9, 13);
      dragon.speed = 0;
      tickBot(b, createBot(3), 1.01);
      return b.entities.filter((e) => e.side === "enemy" && e.kind === "troop").map((e) => e.cardId);
    };
    const played = run();
    expect(played.length).toBeGreaterThanOrEqual(1);
    for (const id of played) expect(["musketeer", "archers", "wizard"]).toContain(id);
    expect(run()).toEqual(played);
  });
});

describe("a whole battle with the new cards on both sides", () => {
  it("plays to a result, deterministically", () => {
    const deck: CardId[] = ["lamp-keeper", "toymaker", "kite-flyer", "giant", "knight", "fireball", "minions", "zap"];
    const one = (): string => {
      const b = createBattle(deck, deck);
      const bp = createBot(7, { side: "player" });
      const be = createBot(8);
      const played = new Set<string>();
      while (!b.result && b.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
        tick(b, DT);
        tickBot(b, be, DT);
        tickBot(b, bp, DT);
        for (const ev of b.events) if (ev.type === "deploy") played.add(ev.cardId);
        b.events.length = 0;
      }
      expect(b.result).not.toBeNull();
      for (const id of NEW) expect(played, id).toContain(id);
      return JSON.stringify([b.result, b.time.toFixed(4), b.player.stats.damageDealt, b.enemy.stats.damageDealt]);
    };
    expect(one()).toBe(one());
  });
});

/** Put the card in the player's hand with a full bar and play it. */
function deployGive(b: BattleState, id: CardId, x: number, y: number): void {
  b.player.hand = createHand([id, "knight", "archers", "giant", "fireball", "musketeer", "zap", "bats"]);
  b.player.elixir = { amount: 10 };
  expect(deployCard(b, "player", id, x, y)).toBe(true);
}
