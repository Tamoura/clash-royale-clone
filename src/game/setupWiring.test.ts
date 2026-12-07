/**
 * Where the setup options (src/game/setup.ts) meet the rest of the rules:
 * a challenge's own setup and its waves that hold a spot (what the attack
 * puzzles and the Adventure Trail build on), and a computer opponent that
 * leads with its theme cards.
 */
import { describe, expect, it } from "vitest";
import { createBattle, deployCard, distance, type BattleState } from "./battle";
import { BOT_PROFILE_DEFAULTS, botThink, createBot, tickBot } from "./bot";
import type { CardId } from "./cards";
import { applyWaves, CHALLENGES, TUTORIAL_CHALLENGE, type Challenge } from "./challenges";
import { HOLD_SLACK, tick } from "./sim";
import { prepareTutorialBattle } from "./tutorial";
import { stateChecksum } from "../net/checksum";

const DT = 1 / 30;
const DECK: CardId[] = ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"];

/** An attack puzzle with everything round 9 asked for. */
const FORT: Challenge = {
  id: "test-fort",
  name: "Break the Fort",
  nameAr: "اكسر الحصن",
  blurb: "Break the fort!",
  blurbAr: "اكسر الحصن!",
  deck: DECK,
  surviveFor: 60,
  waves: [{ at: 1, cardId: "valkyrie", x: 4, y: 9, hold: true }, { at: 2, cardId: "knight", x: 14, y: 11 }],
  goldReward: 0,
  enemyKingHp: 1500,
  setup: {
    player: { sparks: 8 },
    enemy: {
      towerHp: { right: 500 },
      buildings: [{ cardId: "cannon", x: 4, y: 10, wears: false }],
      guards: [{ cardId: "musketeer", x: 14, y: 8 }],
    },
  },
};

function puzzleBattle(ch: Challenge): BattleState {
  const b = createBattle(ch.deck, ch.deck, {}, 1);
  prepareTutorialBattle(b, ch);
  return b;
}

describe("a challenge's own setup", () => {
  it("prepareTutorialBattle applies the setup and the weakened King together", () => {
    const b = puzzleBattle(FORT);
    const king = b.entities.find((e) => e.side === "enemy" && e.kind === "king-tower")!;
    expect([king.hp, king.maxHp]).toEqual([1500, 1500]);
    const right = b.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower" && e.x > 9)!;
    expect(right.hp).toBe(500);
    expect(b.entities.find((e) => e.cardId === "cannon")).toMatchObject({ side: "enemy", decayPerSec: 0 });
    expect(b.entities.find((e) => e.cardId === "musketeer")!.holdAt).toBeDefined();
    expect(b.player.elixir.amount).toBe(8);
  });

  it("a challenge without a setup starts as before (the guided battle, every listed challenge)", () => {
    for (const ch of [TUTORIAL_CHALLENGE, ...CHALLENGES]) {
      expect(ch.setup, ch.id).toBeUndefined();
      const a = createBattle(ch.deck, ch.deck, {}, 1);
      prepareTutorialBattle(a, ch);
      const b = createBattle(ch.deck, ch.deck, {}, 1);
      if (ch.enemyKingHp !== undefined) {
        const k = b.entities.find((e) => e.side === "enemy" && e.kind === "king-tower")!;
        k.hp = ch.enemyKingHp;
        k.maxHp = ch.enemyKingHp;
      }
      expect(JSON.stringify(a), ch.id).toBe(JSON.stringify(b));
    }
  });

  it("a wave can hold the spot it lands on; the others march as before", () => {
    const b = puzzleBattle(FORT);
    const cursor = { next: 0 };
    for (let i = 0; i < 30 * 12; i++) {
      tick(b, DT);
      applyWaves(b, FORT, cursor);
      b.events.length = 0;
    }
    const valk = b.entities.find((e) => e.cardId === "valkyrie")!;
    expect(valk.holdAt).toBeDefined();
    expect(distance(valk, valk.holdAt!)).toBeLessThanOrEqual(HOLD_SLACK + 1e-9);
    // The knight that does not hold has crossed toward the player's towers.
    const knight = b.entities.find((e) => e.cardId === "knight" && e.side === "enemy");
    if (knight) expect(knight.y).toBeGreaterThan(11);
  });

  it("is deterministic: the same puzzle, the same battle", () => {
    const play = (): number => {
      const b = puzzleBattle(FORT);
      const cursor = { next: 0 };
      for (let i = 0; i < 30 * 30; i++) {
        if (i === 30) deployCard(b, "player", "giant", 14, 20);
        if (i === 90) deployCard(b, "player", "archers", 14, 22);
        tick(b, DT);
        applyWaves(b, FORT, cursor);
        b.events.length = 0;
      }
      return stateChecksum(b);
    };
    expect(play()).toBe(play());
  });
});

describe("a computer opponent that leads with its theme cards", () => {
  /** The bot's first push card, given its hand and theme. */
  function firstPush(leadWith: CardId[] | undefined, seed = 5): CardId | null {
    const deck: CardId[] = ["giant", "balloon", "minions", "bats", "knight", "archers", "zap", "arrows"];
    const b = createBattle(deck, deck, {}, 1);
    b.enemy.elixir = { amount: 10 };
    const bot = createBot(seed, { thinkInterval: 1, pushAt: 7, leadWith });
    botThink(b, bot);
    const played = b.enemy.hand.queue[b.enemy.hand.queue.length - 1];
    return b.enemy.hand.cards.length === 4 && b.enemy.elixir.amount < 10 ? played : null;
  }

  it("with a theme, a new push leads with a theme card it holds", () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(["minions", "bats"], `seed ${seed}`).toContain(firstPush(["minions", "bats"], seed));
    }
  });

  it("without one (the default), it leads as before: with a win-condition (the Giant or the Balloon here)", () => {
    expect(BOT_PROFILE_DEFAULTS.leadWith).toEqual([]);
    for (let seed = 1; seed <= 12; seed++) expect(["giant", "balloon"], `seed ${seed}`).toContain(firstPush(undefined, seed));
    // Exactly as before: an empty theme makes no other choice and draws nothing extra from the bot's dice.
    for (let seed = 1; seed <= 12; seed++) expect(firstPush([], seed)).toBe(firstPush(undefined, seed));
  });

  it("a theme card it does not hold leaves the usual choice", () => {
    for (let seed = 1; seed <= 12; seed++) expect(firstPush(["pekka"], seed)).toBe(firstPush(undefined, seed));
  });

  it("a whole battle with a themed bot is the same every time", () => {
    const play = (): number => {
      const deck: CardId[] = ["giant", "balloon", "minions", "bats", "knight", "archers", "zap", "arrows"];
      const b = createBattle(deck, deck, {}, 1);
      const bot = createBot(42, { leadWith: ["balloon", "minions"] });
      for (let i = 0; i < 30 * 90; i++) {
        tick(b, DT);
        tickBot(b, bot, DT);
        b.events.length = 0;
      }
      return stateChecksum(b);
    };
    expect(play()).toBe(play());
  });
});
