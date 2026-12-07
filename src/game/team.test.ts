/**
 * Team play (S44) in the sim: two players on one side, each with their own
 * hand and Sparks, against a computer that plays for two.
 */
import { describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH } from "./arena";
import { checkDeploy, createBattle, deployCard, effectiveCard, seatState, type BattleState } from "./battle";
import { createBot, tickBot, type BotProfile } from "./bot";
import { DEFAULT_DECK, type CardId } from "./cards";
import { ELIXIR_MAX } from "./elixir";
import { createPilot, tickPilot } from "./pilot";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "./sim";
import {
  TEAM_FOE_DECKS,
  TEAM_FOE_SPARKS,
  TEAM_FOE_THINK,
  addTeammate,
  createTeamBattle,
  isTeamBattle,
  teamFoeAlone,
  teamFoeDeck,
  teamFoeProfile,
} from "./team";
import { DIFFICULTIES } from "../match/difficulty";
import { stateChecksum } from "../net/checksum";

const DT = 1 / 30;
const HOST: CardId[] = ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"];
const GUEST: CardId[] = ["valkyrie", "hog-rider", "skeletons", "zap", "cannon", "elixir-collector", "wizard", "mirror"];
/** A spot on the player's own half, in the left lane. */
const MINE = { x: 4.5, y: ARENA_HEIGHT - 8 };

function teamBattle(): BattleState {
  const b = createBattle(HOST, DEFAULT_DECK);
  addTeammate(b, "player", GUEST);
  return b;
}

function run(b: BattleState, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) {
    tick(b, DT);
    b.events.length = 0;
  }
}

describe("two players on one side", () => {
  it("each has their own hand and their own Sparks", () => {
    const b = teamBattle();
    expect(isTeamBattle(b)).toBe(true);
    expect(isTeamBattle(createBattle())).toBe(false);
    const mate = seatState(b, "player", 1)!;
    expect(mate).not.toBe(b.player);
    expect(mate.elixir.amount).toBe(b.player.elixir.amount);
    expect(mate.hand.cards.every((id) => GUEST.includes(id))).toBe(true);
    expect(b.player.hand.cards.every((id) => HOST.includes(id))).toBe(true);
    // Seat 1 has no seat on a side without a teammate.
    expect(seatState(b, "enemy", 1)).toBeNull();
    expect(checkDeploy(b, "enemy", DEFAULT_DECK[0], 9, 8, 1)).toBe("not-in-hand");
  });

  it("a teammate's play spends only their own Sparks and turns only their own hand", () => {
    const b = teamBattle();
    const mate = b.player.mate!;
    const card = mate.hand.cards.find((id) => id !== "mirror" && effectiveCard(b, "player", id, 1)!.cost <= 5)!;
    const cost = effectiveCard(b, "player", card, 1)!.cost;
    const hostHand = [...b.player.hand.cards];
    expect(deployCard(b, "player", card, MINE.x, MINE.y, 1)).toBe(true);
    expect(mate.elixir.amount).toBe(5 - cost);
    expect(b.player.elixir.amount).toBe(5);
    expect(mate.hand.cards).not.toContain(card);
    expect(b.player.hand.cards).toEqual(hostHand);
    expect(mate.stats.elixirSpent).toBe(cost);
    expect(b.player.stats.elixirSpent).toBe(0);
    // The units are the side's (they fight for the team), marked as the teammate's.
    const placed = b.entities.filter((e) => e.cardId === card || e.sourceCardId === card);
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.every((e) => e.side === "player" && e.seat === 1)).toBe(true);
    expect(b.events.some((e) => (e.type === "deploy" || e.type === "spell") && e.seat === 1)).toBe(true);
  });

  it("nobody plays the other player's cards", () => {
    const b = teamBattle();
    const hostOnly = b.player.hand.cards.find((id) => !GUEST.includes(id))!;
    const guestOnly = b.player.mate!.hand.cards.find((id) => !HOST.includes(id))!;
    expect(checkDeploy(b, "player", hostOnly, MINE.x, MINE.y, 1)).toBe("not-in-hand");
    expect(checkDeploy(b, "player", guestOnly, MINE.x, MINE.y, 0)).toBe("not-in-hand");
    expect(deployCard(b, "player", hostOnly, MINE.x, MINE.y, 1)).toBe(false);
  });

  it("a seat cannot spend Sparks it does not have, even when the other seat has plenty", () => {
    const b = teamBattle();
    const mate = b.player.mate!;
    mate.elixir = { amount: 0 };
    b.player.elixir = { amount: ELIXIR_MAX };
    const card = mate.hand.cards.find((id) => id !== "mirror")!;
    expect(checkDeploy(b, "player", card, MINE.x, MINE.y, 1)).toBe("no-elixir");
  });

  it("both bars fill at the same pace, and a full bar's leak is the seat's own", () => {
    const b = teamBattle();
    b.player.mate!.elixir = { amount: 1 };
    run(b, 2.8);
    expect(b.player.mate!.elixir.amount).toBeCloseTo(2, 5);
    expect(b.player.elixir.amount).toBeCloseTo(6, 5);
    run(b, 30);
    expect(b.player.elixir.amount).toBe(ELIXIR_MAX);
    expect(b.player.mate!.elixir.amount).toBe(ELIXIR_MAX);
    expect(b.player.stats.elixirLeaked).toBeGreaterThan(b.player.mate!.stats.elixirLeaked);
  });

  it("each seat's Mirror copies that seat's own last card", () => {
    const b = teamBattle();
    const mate = b.player.mate!;
    mate.hand = { cards: ["mirror", "valkyrie", "skeletons", "zap"], queue: ["hog-rider", "cannon", "wizard", "elixir-collector"] };
    b.player.lastPlayed = "giant";
    mate.lastPlayed = null;
    // Nothing of the teammate's to copy yet: the host's Giant does not count.
    expect(effectiveCard(b, "player", "mirror", 1)).toBeNull();
    expect(deployCard(b, "player", "skeletons", MINE.x, MINE.y, 1)).toBe(true);
    expect(mate.lastPlayed).toBe("skeletons");
    expect(b.player.lastPlayed).toBe("giant");
    expect(effectiveCard(b, "player", "mirror", 1)!.card.id).toBe("skeletons");
    expect(effectiveCard(b, "player", "mirror", 0)!.card.id).toBe("giant");
  });

  it("an Elixir Collector pays the player who placed it", () => {
    const b = teamBattle();
    const mate = b.player.mate!;
    mate.hand = { cards: ["elixir-collector", "valkyrie", "skeletons", "zap"], queue: ["hog-rider", "cannon", "wizard", "mirror"] };
    mate.elixir = { amount: ELIXIR_MAX };
    expect(deployCard(b, "player", "elixir-collector", ARENA_WIDTH / 2, ARENA_HEIGHT - 3, 1)).toBe(true);
    // Keep both bars low so a payout shows.
    let mateCollected = 0;
    for (let t = 0; t < 20; t += DT) {
      mate.elixir = { amount: 0 };
      b.player.elixir = { amount: 0 };
      tick(b, DT);
      b.events.length = 0;
      mateCollected = mate.stats.elixirCollected;
    }
    expect(mateCollected).toBeGreaterThan(0);
    expect(b.player.stats.elixirCollected).toBe(0);
  });

  it("crowns, towers and the King's power stay the side's", () => {
    const b = createBattle(HOST, DEFAULT_DECK, {}, 1, {}, { player: "rally" });
    addTeammate(b, "player", GUEST);
    expect(b.player.mate).not.toHaveProperty("crowns");
    expect(b.player.mate).not.toHaveProperty("ability");
    expect(b.player.ability).toBe("rally");
  });

  it("an ordinary battle's digest does not change; a team battle's covers the teammate", () => {
    const plain = createBattle(HOST, DEFAULT_DECK);
    const before = stateChecksum(plain);
    const team = createBattle(HOST, DEFAULT_DECK);
    expect(stateChecksum(team)).toBe(before);
    addTeammate(team, "player", GUEST);
    const withMate = stateChecksum(team);
    expect(withMate).not.toBe(before);
    team.player.mate!.elixir = { amount: 4 };
    expect(stateChecksum(team)).not.toBe(withMate);
  });
});

describe("the computer plays for two", () => {
  it("fills its Sparks twice as fast and thinks nearly twice as often, at the chosen level", () => {
    const level = DIFFICULTIES.rookie;
    const { battle, bot } = createTeamBattle({ hostDeck: HOST, guestDeck: GUEST, foe: level, seed: 5 });
    expect(battle.enemy.sparksRate).toBe(TEAM_FOE_SPARKS);
    expect(battle.player.sparksRate).toBeUndefined();
    expect(battle.player.mate!.sparksRate).toBeUndefined();
    expect(bot.thinkInterval).toBeCloseTo(level.thinkInterval * TEAM_FOE_THINK, 9);
    expect(bot.mistakeRate).toBe(level.mistakeRate);
    expect(bot.side).toBe("enemy");
    expect(teamFoeProfile(level).pushAt).toBe(level.pushAt);
    run(battle, 2.8);
    expect(battle.enemy.elixir.amount).toBeCloseTo(7, 5);
    expect(battle.player.elixir.amount).toBeCloseTo(6, 5);
  });

  it("goes back to one player's pace when one friend plays on alone", () => {
    const level = DIFFICULTIES.rookie;
    const { battle, bot } = createTeamBattle({ hostDeck: HOST, guestDeck: GUEST, foe: level, seed: 5 });
    teamFoeAlone(battle, bot, level);
    expect(battle.enemy.sparksRate).toBeUndefined();
    expect(bot.thinkInterval).toBe(level.thinkInterval);
    // Everything else about the level stays.
    expect(bot.mistakeRate).toBe(level.mistakeRate);
    expect(bot.pushAt).toBe(level.pushAt);
    run(battle, 2.8);
    expect(battle.enemy.elixir.amount).toBeCloseTo(battle.player.elixir.amount, 5);
  });

  it("picks its deck from the match seed, the same on every tablet", () => {
    expect(teamFoeDeck(0)).toEqual([...TEAM_FOE_DECKS[0]]);
    expect(teamFoeDeck(4)).toEqual([...TEAM_FOE_DECKS[1]]);
    expect(teamFoeDeck(2 ** 31 - 1)).toEqual([...TEAM_FOE_DECKS[(2 ** 31 - 1) % TEAM_FOE_DECKS.length]]);
    for (const deck of TEAM_FOE_DECKS) expect(new Set(deck).size).toBe(8);
  });

  it("the same team battle with the same plays ends the same way, step for step", () => {
    const play = (): number[] => {
      const { battle, bot } = createTeamBattle({ hostDeck: HOST, guestDeck: GUEST, foe: DIFFICULTIES.normal, seed: 77, tower: "cannoneer", ability: "salvo" });
      const p0 = createPilot(11);
      const p1 = createPilot(12, "player", { min: 3, max: 5 }, 1);
      const sums: number[] = [];
      for (let step = 0; step < 30 * 60 && !battle.result; step++) {
        tickPilot(battle, p0, DT);
        tickPilot(battle, p1, DT);
        tick(battle, DT);
        tickBot(battle, bot, DT);
        battle.events.length = 0;
        if (step % 30 === 0) sums.push(stateChecksum(battle));
      }
      return sums;
    };
    const a = play();
    expect(a.length).toBeGreaterThan(30);
    expect(play()).toEqual(a);
  });
});

/**
 * Two near-random players (pilot.ts) against each level, against one such
 * player alone: a level should mean about the same for a team as for one
 * child. The full table (60 seeds) is in notes/features/team-play.md.
 */
describe("a team against each level", () => {
  const SEEDS = 20;
  function teamWins(level: BotProfile): number {
    let wins = 0;
    for (let i = 0; i < SEEDS; i++) {
      const { battle, bot } = createTeamBattle({ hostDeck: DEFAULT_DECK, guestDeck: DEFAULT_DECK, foe: level, seed: 100 + i });
      const p0 = createPilot(7000 + i);
      const p1 = createPilot(9000 + i, "player", { min: 3, max: 5 }, 1);
      while (!battle.result && battle.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
        tickPilot(battle, p0, DT);
        tickPilot(battle, p1, DT);
        tick(battle, DT);
        tickBot(battle, bot, DT);
        battle.events.length = 0;
      }
      if (battle.result?.winner === "player") wins++;
    }
    return wins / SEEDS;
  }

  it("wins most games against Warm-up and Friendly", () => {
    expect(teamWins(DIFFICULTIES.practice)).toBeGreaterThanOrEqual(0.8);
    expect(teamWins(DIFFICULTIES.rookie)).toBeGreaterThanOrEqual(0.55);
  }, 120_000);

  it("wins some against Steady, a few against Fair, almost none against Tough", () => {
    const steady = teamWins(DIFFICULTIES.easy);
    expect(steady).toBeGreaterThanOrEqual(0.2);
    expect(steady).toBeLessThanOrEqual(0.6);
    const fair = teamWins(DIFFICULTIES.normal);
    expect(fair).toBeGreaterThanOrEqual(0.05);
    expect(fair).toBeLessThanOrEqual(0.35);
    expect(teamWins(DIFFICULTIES.hard)).toBeLessThanOrEqual(0.1);
  }, 120_000);

  /**
   * One friend plays on alone from 60 s (the other had to go): the computer
   * plays for one from then on, so the child left behind wins about as often
   * as one child does against that level, not almost never.
   */
  function aloneWins(level: BotProfile, slowDown: boolean): number {
    let wins = 0;
    for (let i = 0; i < SEEDS; i++) {
      const { battle, bot } = createTeamBattle({ hostDeck: DEFAULT_DECK, guestDeck: DEFAULT_DECK, foe: level, seed: 100 + i });
      const p0 = createPilot(7000 + i);
      const p1 = createPilot(9000 + i, "player", { min: 3, max: 5 }, 1);
      let alone = false;
      while (!battle.result && battle.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
        if (!alone && battle.time >= 60) {
          alone = true;
          if (slowDown) teamFoeAlone(battle, bot, level);
        }
        tickPilot(battle, p0, DT);
        if (!alone) tickPilot(battle, p1, DT);
        tick(battle, DT);
        tickBot(battle, bot, DT);
        battle.events.length = 0;
      }
      if (battle.result?.winner === "player") wins++;
    }
    return wins / SEEDS;
  }

  function soloWins(level: BotProfile): number {
    let wins = 0;
    for (let i = 0; i < SEEDS; i++) {
      const battle = createBattle(DEFAULT_DECK, teamFoeDeck(100 + i));
      const bot = createBot(100 + i, { ...level, side: "enemy" });
      const p0 = createPilot(7000 + i);
      while (!battle.result && battle.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
        tickPilot(battle, p0, DT);
        tick(battle, DT);
        tickBot(battle, bot, DT);
        battle.events.length = 0;
      }
      if (battle.result?.winner === "player") wins++;
    }
    return wins / SEEDS;
  }

  it("a friend left alone faces one player's computer: about one child's chances, not a computer still playing for two", () => {
    for (const level of [DIFFICULTIES.practice, DIFFICULTIES.rookie]) {
      const slowed = aloneWins(level, true);
      const kept = aloneWins(level, false);
      const solo = soloWins(level);
      // Far better than against a computer that kept playing for two…
      expect(slowed).toBeGreaterThanOrEqual(kept + 0.25);
      // …and about what one child gets against that level from the start.
      expect(slowed).toBeGreaterThanOrEqual(solo - 0.2);
    }
  }, 240_000);

  it("a computer that did not play for two would be far easier for a team", () => {
    // The same Friendly computer at one player's pace: the team wins nearly every game.
    let wins = 0;
    for (let i = 0; i < SEEDS; i++) {
      const battle = createBattle(DEFAULT_DECK, teamFoeDeck(100 + i));
      addTeammate(battle, "player", DEFAULT_DECK);
      const bot = createBot(100 + i, DIFFICULTIES.easy);
      const p0 = createPilot(7000 + i);
      const p1 = createPilot(9000 + i, "player", { min: 3, max: 5 }, 1);
      while (!battle.result && battle.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
        tickPilot(battle, p0, DT);
        tickPilot(battle, p1, DT);
        tick(battle, DT);
        tickBot(battle, bot, DT);
        battle.events.length = 0;
      }
      if (battle.result?.winner === "player") wins++;
    }
    expect(wins / SEEDS).toBeGreaterThan(teamWins(DIFFICULTIES.easy) + 0.25);
  }, 120_000);
});
