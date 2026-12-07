import { describe, expect, it } from "vitest";
import { ARENA_HEIGHT, RIVER_Y } from "./arena";
import { createBattle, spawnUnits } from "./battle";
import { BOT_PROFILE_DEFAULTS, botThink, createBot, plansTankPush, tickBot } from "./bot";
import { createHand } from "./hand";
import { DEFAULT_DECK, type CardId } from "./cards";
import { createPilot, tickPilot } from "./pilot";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "./sim";
import { stateChecksum } from "../net/checksum";
import { DIFFICULTIES, SOLVER_PROFILE } from "../match/difficulty";

function troopsOf(b: ReturnType<typeof createBattle>, side: "player" | "enemy") {
  return b.entities.filter((e) => e.side === side && e.kind === "troop");
}

/** Put specific cards in the bot's hand with full elixir. */
function giveBotHand(b: ReturnType<typeof createBattle>, cards: string[]): void {
  b.enemy.hand = createHand([...cards, "knight", "archers", "giant", "fireball"] as never);
  b.enemy.elixir = { amount: 10 };
}

describe("bot", () => {
  it("saves elixir when there is no threat and no big push available", () => {
    const b = createBattle(); // 5 elixir, below push threshold
    const bot = createBot(42);
    botThink(b, bot);
    expect(troopsOf(b, "enemy")).toHaveLength(0);
  });

  it("defends its own half when a player troop crosses the river", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    spawnUnits(b, "player", "knight", 3.5, RIVER_Y - 2);
    const bot = createBot(42);
    botThink(b, bot);
    const defenders = troopsOf(b, "enemy");
    expect(defenders.length).toBeGreaterThan(0);
    for (const d of defenders) expect(d.y).toBeLessThan(RIVER_Y);
  });

  it("starts a push once elixir is nearly full", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 9 };
    const bot = createBot(42);
    botThink(b, bot);
    expect(troopsOf(b, "enemy").length).toBeGreaterThan(0);
  });

  it("never wastes a spell on a cheap swarm", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    // Three 1-elixir-total skeletons: arrows/fireball would lose elixir.
    spawnUnits(b, "player", "skeletons", 9, RIVER_Y - 3);
    const bot = createBot(42);
    botThink(b, bot);
    expect(b.effects).toHaveLength(0); // no spell cast
  });

  it("spells a cluster of player troops instead of deploying", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    // Three knights stacked on the bot's half: prime fireball target.
    spawnUnits(b, "player", "knight", 9, RIVER_Y - 3);
    spawnUnits(b, "player", "knight", 9.4, RIVER_Y - 3.2);
    spawnUnits(b, "player", "knight", 8.6, RIVER_Y - 2.8);
    const bot = createBot(42);
    botThink(b, bot);
    expect(b.effects.length).toBeGreaterThan(0);
    const hurt = troopsOf(b, "player").filter((e) => e.hp < e.maxHp);
    expect(hurt.length).toBeGreaterThanOrEqual(3);
  });

  it("defends an air invader only with troops that can hit it", () => {
    for (const seed of [1, 7, 42, 99]) {
      const b = createBattle();
      giveBotHand(b, ["knight", "mini-pekka", "valkyrie", "musketeer"]);
      spawnUnits(b, "player", "balloon", 3.5, RIVER_Y - 2);
      botThink(b, createBot(seed));
      const defenders = troopsOf(b, "enemy");
      expect(defenders.length).toBeGreaterThan(0);
      for (const d of defenders) expect(d.targetsAir).toBe(true);
    }
  });

  it("never defends with troops that ignore the invader", () => {
    for (const seed of [1, 7, 42, 99]) {
      const b = createBattle();
      giveBotHand(b, ["giant", "hog-rider", "balloon", "knight"]);
      spawnUnits(b, "player", "knight", 3.5, RIVER_Y - 2);
      botThink(b, createBot(seed));
      const defenders = troopsOf(b, "enemy");
      expect(defenders.length).toBeGreaterThan(0);
      for (const d of defenders) expect(d.targetsBuildingsOnly).toBe(false);
    }
  });

  it("zaps a valuable cluster when zap is the spell in hand", () => {
    const b = createBattle();
    giveBotHand(b, ["zap", "knight", "giant", "hog-rider"]);
    spawnUnits(b, "player", "knight", 9, RIVER_Y - 3);
    spawnUnits(b, "player", "knight", 9.4, RIVER_Y - 3.2);
    spawnUnits(b, "player", "knight", 8.6, RIVER_Y - 2.8);
    botThink(b, createBot(42));
    const stunned = troopsOf(b, "player").filter((e) => e.stunTimer > 0);
    expect(stunned.length).toBeGreaterThanOrEqual(3);
  });

  it("only thinks at its decision interval", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    const bot = createBot(42);
    tickBot(b, bot, 0.05); // far below the think interval
    expect(troopsOf(b, "enemy")).toHaveLength(0);
    tickBot(b, bot, 2); // crosses the interval
    expect(troopsOf(b, "enemy").length).toBeGreaterThan(0);
  });

  it("is deterministic for a given seed", () => {
    const positions = () => {
      const b = createBattle();
      const bot = createBot(7);
      for (let i = 0; i < 200; i++) {
        b.enemy.elixir = { amount: 10 };
        tickBot(b, bot, 0.5);
      }
      return troopsOf(b, "enemy").map((e) => [e.cardId, e.x, e.y]);
    };
    expect(positions()).toEqual(positions());
  });
});

describe("piloting", () => {
  const buildingsOf = (b: ReturnType<typeof createBattle>) =>
    b.entities.filter((e) => e.side === "enemy" && e.kind === "building");

  it("pushes with a win-condition as the spearhead, not a cheap troop", () => {
    const b = createBattle();
    giveBotHand(b, ["giant", "skeletons", "archers", "wizard"]); // 10 elixir
    botThink(b, createBot(42));
    const troops = troopsOf(b, "enemy");
    expect(troops.length).toBeGreaterThan(0);
    // The single play should be the giant, not the 1-elixir skeletons.
    expect(troops.every((t) => t.cardId === "giant")).toBe(true);
  });

  it("sends support to the lane where its tank is already pushing", () => {
    const b = createBattle();
    spawnUnits(b, "enemy", "giant", 3.5, RIVER_Y - 3); // tank on the left lane
    b.enemy.hand = createHand([
      "musketeer", "knight", "archers", "skeletons",
      "wizard", "valkyrie", "bats", "minions",
    ] as never);
    b.enemy.elixir = { amount: 10 };
    botThink(b, createBot(42));
    const support = troopsOf(b, "enemy").filter((t) => t.cardId !== "giant");
    expect(support.length).toBeGreaterThan(0);
    for (const s of support) expect(Math.abs(s.x - 3.5)).toBeLessThan(2.5);
  });

  it("drops an elixir collector in the back when flush and unthreatened", () => {
    const b = createBattle();
    b.enemy.hand = createHand([
      "elixir-collector", "knight", "archers", "skeletons",
      "giant", "musketeer", "valkyrie", "bats",
    ] as never);
    b.enemy.elixir = { amount: 10 };
    botThink(b, createBot(42));
    const buildings = buildingsOf(b);
    expect(buildings.map((x) => x.cardId)).toEqual(["elixir-collector"]);
    expect(buildings[0].y).toBeLessThan(8); // deep on its own side, not at the bridge
  });

  it("answers a ground tank with a defensive building when it has one", () => {
    const b = createBattle();
    spawnUnits(b, "player", "giant", 3.5, RIVER_Y - 2); // ground tank invading
    b.enemy.hand = createHand([
      "cannon", "knight", "archers", "skeletons",
      "musketeer", "valkyrie", "bats", "minions",
    ] as never);
    b.enemy.elixir = { amount: 10 };
    botThink(b, createBot(42));
    expect(buildingsOf(b).some((x) => x.cardId === "cannon")).toBe(true);
  });

  it("rages its own win-condition push when flush with elixir", () => {
    const b = createBattle();
    spawnUnits(b, "enemy", "giant", 3.5, RIVER_Y - 2);
    spawnUnits(b, "enemy", "musketeer", 3.8, RIVER_Y - 3);
    giveBotHand(b, ["rage", "knight", "archers", "skeletons"]);
    botThink(b, createBot(42));
    expect(b.effects.some((e) => e.cardId === "rage")).toBe(true);
  });

  it("freezes a dense cluster of invaders on its half", () => {
    const b = createBattle();
    spawnUnits(b, "player", "knight", 9, RIVER_Y - 3);
    spawnUnits(b, "player", "knight", 9.4, RIVER_Y - 3.2);
    spawnUnits(b, "player", "knight", 8.6, RIVER_Y - 2.8);
    giveBotHand(b, ["freeze", "knight", "archers", "skeletons"]);
    botThink(b, createBot(42));
    expect(b.effects.some((e) => e.cardId === "freeze")).toBe(true);
  });

  it("escorts a leading tank with a flying win-con (giant + balloon)", () => {
    for (const seed of [1, 7, 42, 99]) {
      const b = createBattle();
      spawnUnits(b, "enemy", "giant", 3.5, RIVER_Y - 3); // tank already pushing
      giveBotHand(b, ["balloon", "musketeer", "skeletons", "bats"]);
      botThink(b, createBot(seed));
      const balloons = troopsOf(b, "enemy").filter((e) => e.cardId === "balloon");
      expect(balloons.length).toBe(1);
      // It joins the tank's lane, not the other one.
      for (const x of balloons) expect(Math.abs(x.x - 3.5)).toBeLessThan(2.5);
    }
  });

  it("does not always break a win-con cost tie the same way", () => {
    // Giant and balloon both cost 5. With both in hand, different seeds
    // must sometimes lead with each — a fixed tie-break leaves one card
    // rotting in hand for entire matches.
    const leads = new Set<string>();
    for (const seed of [1, 2, 3, 5, 7, 11, 42, 99]) {
      const b = createBattle();
      giveBotHand(b, ["balloon", "giant", "skeletons", "bats"]);
      botThink(b, createBot(seed));
      const t = troopsOf(b, "enemy")[0];
      if (t?.cardId) leads.add(t.cardId);
    }
    expect(leads.has("giant")).toBe(true);
    expect(leads.has("balloon")).toBe(true);
  });
});

describe("difficulty", () => {
  it("a slower thinker waits longer between plays", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    const lazy = createBot(42, { thinkInterval: 3, pushAt: 8 });
    tickBot(b, lazy, 1.5); // under its interval: no move yet
    expect(troopsOf(b, "enemy")).toHaveLength(0);
    tickBot(b, lazy, 2); // crosses 3s total
    expect(troopsOf(b, "enemy").length).toBeGreaterThan(0);
  });

  it("an aggressive bot pushes on less elixir", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 6 };
    const aggro = createBot(42, { thinkInterval: 1, pushAt: 5 });
    botThink(b, aggro);
    expect(troopsOf(b, "enemy").length).toBeGreaterThan(0);
    const c = createBattle();
    c.enemy.elixir = { amount: 6 };
    botThink(c, createBot(42)); // default waits for 8
    expect(troopsOf(c, "enemy")).toHaveLength(0);
  });
});

describe("side-aware bot", () => {
  /** Mirror of giveBotHand for a bot playing the bottom half. */
  function givePlayerHand(b: ReturnType<typeof createBattle>, cards: string[]): void {
    b.player.hand = createHand([...cards, "knight", "archers", "giant", "fireball"] as never);
    b.player.elixir = { amount: 10 };
  }

  it("fills every optional knob with the classic default", () => {
    const bot = createBot(1, { thinkInterval: 1, pushAt: 8 });
    expect(bot.side).toBe("enemy");
    expect(bot.reactionDelay).toBe(0);
    expect(bot.mistakeRate).toBe(0);
    expect(bot.spellIQ).toBe(1);
    expect(bot.allowFinisher).toBe(true);
    expect(BOT_PROFILE_DEFAULTS.side).toBe("enemy");
  });

  it("defends its own (bottom) half when piloting the player side", () => {
    const b = createBattle();
    b.player.elixir = { amount: 10 };
    spawnUnits(b, "enemy", "knight", 3.5, RIVER_Y + 2);
    botThink(b, createBot(42, { side: "player" }));
    const defenders = troopsOf(b, "player");
    expect(defenders.length).toBeGreaterThan(0);
    for (const d of defenders) expect(d.y).toBeGreaterThan(RIVER_Y);
  });

  it("pushes from its own bridge when piloting the player side", () => {
    const b = createBattle();
    givePlayerHand(b, ["giant", "skeletons", "archers", "wizard"]);
    botThink(b, createBot(42, { side: "player" }));
    const troops = troopsOf(b, "player");
    expect(troops.map((t) => t.cardId)).toEqual(["giant"]);
    expect(troops[0].y).toBeCloseTo(ARENA_HEIGHT - (RIVER_Y - 4));
  });

  it("plays the mirror image of the enemy-side bot", () => {
    const top = createBattle();
    const bottom = createBattle();
    spawnUnits(top, "player", "knight", 5, RIVER_Y - 2);
    spawnUnits(bottom, "enemy", "knight", 5, ARENA_HEIGHT - (RIVER_Y - 2));
    top.enemy.elixir = { amount: 10 };
    bottom.player.elixir = { amount: 10 };
    botThink(top, createBot(9));
    botThink(bottom, createBot(9, { side: "player" }));
    const a = troopsOf(top, "enemy").map((e) => [e.cardId, e.x, e.y]);
    const m = troopsOf(bottom, "player").map((e) => [e.cardId, e.x, ARENA_HEIGHT - e.y]);
    expect(a.length).toBeGreaterThan(0);
    expect(m).toEqual(a);
  });

  it("waits reactionDelay seconds before answering an invader", () => {
    const b = createBattle();
    b.enemy.elixir = { amount: 6 }; // enough to defend, short of a push
    b.enemy.hand = createHand(["knight", "archers", "musketeer", "valkyrie", "giant", "fireball", "arrows", "zap"]);
    spawnUnits(b, "player", "knight", 3.5, RIVER_Y - 2);
    const slow = createBot(42, { reactionDelay: 2 });
    botThink(b, slow); // first sight: no reaction yet
    expect(troopsOf(b, "enemy")).toHaveLength(0);
    b.time += 1;
    botThink(b, slow);
    expect(troopsOf(b, "enemy")).toHaveLength(0);
    b.time += 1.5;
    botThink(b, slow);
    expect(troopsOf(b, "enemy").length).toBeGreaterThan(0);
  });

  it("a high spellIQ ignores a cluster the default bot would spell", () => {
    const setup = () => {
      const b = createBattle();
      giveBotHand(b, ["arrows", "giant", "hog-rider", "balloon"]);
      // Archers plus Skeletons, 4 elixir of value: enough for arrows (3),
      // not for 2x (an exactly even 2x trade would be taken).
      spawnUnits(b, "player", "archers", 9, RIVER_Y - 3);
      spawnUnits(b, "player", "skeletons", 9.4, RIVER_Y - 3.2);
      return b;
    };
    const plain = setup();
    botThink(plain, createBot(42));
    expect(plain.effects.some((e) => e.cardId === "arrows")).toBe(true);
    const picky = setup();
    botThink(picky, createBot(42, { spellIQ: 2 }));
    expect(picky.effects.some((e) => e.cardId === "arrows")).toBe(false);
  });

  it("never finishes a tower with a spell when allowFinisher is off", () => {
    const setup = () => {
      const b = createBattle();
      giveBotHand(b, ["fireball", "skeletons", "bats", "knight"]);
      const tower = b.entities.find((e) => e.side === "player" && e.kind === "princess-tower")!;
      tower.hp = 50;
      return b;
    };
    const rude = setup();
    botThink(rude, createBot(1));
    expect(rude.events.some((e) => e.type === "spell" && e.cardId === "fireball")).toBe(true);
    const kind = setup();
    botThink(kind, createBot(1, { allowFinisher: false }));
    expect(kind.events.some((e) => e.type === "spell" && e.cardId === "fireball")).toBe(false);
  });

  it("slips up only within the rules: every mistake is still a legal play", () => {
    for (const side of ["enemy", "player"] as const) {
      const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
      const bot = createBot(5, { side, mistakeRate: 1, thinkInterval: 0.5, pushAt: 4 });
      let plays = 0;
      for (let t = 0; t < 30 * 120 && !b.result; t++) {
        tick(b, 1 / 30);
        tickBot(b, bot, 1 / 30);
        for (const ev of b.events) {
          if (ev.type !== "deploy" || ev.side !== side) continue;
          plays++;
          // Troops and buildings land on the bot's own half (no tower has fallen).
          if (b.player.crowns + b.enemy.crowns === 0) {
            expect(side === "enemy" ? ev.y < RIVER_Y : ev.y > RIVER_Y).toBe(true);
          }
        }
        b.events.length = 0;
      }
      // Five or more: against a side that plays nothing, the computer (its
      // Giant now going in with support) can win the whole battle in under a minute.
      expect(plays, side).toBeGreaterThanOrEqual(5);
    }
  });
});

/**
 * Snapshot: whole seeded matches against the normal and hard bot profiles,
 * sampled with stateChecksum every 300 ticks. The fixture was captured
 * BEFORE the bot learned to play either side and to make mistakes, so it
 * proves the default profiles (and every saved replay, which re-creates
 * its bot from seed + profile) still make exactly the same plays.
 */
describe("bot snapshot", () => {
  const DT = 1 / 30;
  const SAMPLE = 300;
  const MAX_TICKS = 30 * (BATTLE_DURATION + OVERTIME_DURATION) + 30;
  const DECKS: CardId[][] = [
    DEFAULT_DECK,
    ["cannon", "freeze", "rage", "mirror", "giant", "musketeer", "skeletons", "arrows"],
    ["heal", "skeleton-barrel", "elixir-collector", "tornado", "balloon", "valkyrie", "zap", "bats"],
  ];
  const PROFILES = {
    normal: { thinkInterval: 1.0, pushAt: 8 },
    hard: { thinkInterval: 0.55, pushAt: 6 },
  } as const;

  function trace(i: number, tier: keyof typeof PROFILES): { sums: number[]; winner: string; ticks: number } {
    const b = createBattle(DEFAULT_DECK, DECKS[i], {}, 1, {}, { player: "rally", enemy: (["rally", "restore", "salvo"] as const)[i] });
    const bot = createBot(9000 + i, PROFILES[tier]);
    const pilot = createPilot(500 + i);
    const sums: number[] = [];
    let t = 0;
    for (; t < MAX_TICKS && !b.result; t++) {
      tickPilot(b, pilot, DT);
      tick(b, DT);
      tickBot(b, bot, DT);
      b.events.length = 0;
      if ((t + 1) % SAMPLE === 0) sums.push(stateChecksum(b));
    }
    sums.push(stateChecksum(b));
    return { sums, winner: b.result?.winner ?? "none", ticks: t };
  }

  // Re-captured for sim v3 (src/game/version.ts): the death-loop and
  // spawner-level fixes, even spell trades, the rebalance and the pacing
  // (including overtime's 3x troop hits on crown towers). Re-captured for
  // sim v4 (round 11, the Giant pass): a slow tank with too few Sparks to
  // follow it starts at the back, and its support goes down behind it.
  const FIXTURE: Record<string, { sums: number[]; winner: string; ticks: number }> = {
    "normal-0": {
      sums: [
        1029307406, 2831811955, 2923548150, 1701563393, 187634357, 2531653221,
        2074594472, 2721343019, 544378387, 3559806215, 2008283980, 3730181343,
        3132328664, 216164059, 1552432962, 734822409, 308728128, 1610510225,
        3932688329,
      ],
      winner: "enemy",
      ticks: 5401,
    },
    "normal-1": {
      sums: [
        2448010963, 1877996088, 2529490378, 2321973024, 1431561360, 3669234127,
        3594277811, 2364683366, 2639969420, 3096320692, 2436482101, 2048052058,
        2940912463, 254377897, 1465798246, 3164631210,
      ],
      winner: "player",
      ticks: 4665,
    },
    "normal-2": {
      sums: [
        3056678999, 1970182563, 4269521102, 1431794788, 3778354635, 2843896421,
        2891572274, 2867414782, 1524823875, 2474094695, 4123142628, 989893305,
        1157609873, 2087661920, 1016482607, 1507049677, 4072592097, 3011001229,
        2350666057,
      ],
      winner: "enemy",
      ticks: 5401,
    },
    "hard-0": {
      sums: [
        404857901, 2420579017, 662905802, 3528783223, 966373714, 1014517428,
        4194662299, 1839746983, 1615946661, 3497571902, 3383988796, 2928115097,
        1279290498, 460377270, 2119997709, 2610566129, 2001446150, 1948386596,
        1950618326,
      ],
      winner: "enemy",
      ticks: 5401,
    },
    "hard-1": {
      sums: [
        283912332, 3673641312, 487548353, 1029376233, 4129826565, 1931570748,
        2682587066, 1359447943, 2781080475, 3370303512, 3392907736, 2862891435,
        2234859866, 4267394903, 2454854520, 3399509693,
      ],
      winner: "player",
      ticks: 4711,
    },
    "hard-2": {
      sums: [
        3566870118, 2865887304, 2625259941, 2474570881, 3583054752, 1097602027,
        109385077, 3239760958, 3962016646, 2266529273, 2685944542, 2578608226,
        1770240729, 4227000937, 2384115531, 842573208, 237836737, 3687040627,
        1632097385,
      ],
      winner: "enemy",
      ticks: 5401,
    },
  };

  it("default profiles replay the pre-refactor matches exactly", () => {
    const got: typeof FIXTURE = {};
    for (const tier of ["normal", "hard"] as const) {
      for (let i = 0; i < 3; i++) got[`${tier}-${i}`] = trace(i, tier);
    }
    expect(got).toEqual(FIXTURE);
  });
});

describe("the Giant pass (round 11): a slow tank is not sent alone", () => {
  it("a Giant that would leave too few Sparks for support starts at the back, beside its King's tower", () => {
    const b = createBattle();
    b.enemy.hand = createHand(["giant", "knight", "archers", "musketeer", "arrows", "fireball", "zap", "valkyrie"] as CardId[]);
    b.enemy.elixir = { amount: 8 };
    const bot = createBot(42, { pushAt: 8, mistakeRate: 0 });
    botThink(b, bot);
    const giant = troopsOf(b, "enemy").find((e) => e.cardId === "giant")!;
    expect(giant).toBeDefined();
    // The enemy's own back line is y 0; the bridge is at RIVER_Y - 4.
    expect(giant.y).toBeLessThan(6);
  });

  it("with Sparks to follow it, the Giant still goes to the bridge", () => {
    const b = createBattle();
    b.enemy.hand = createHand(["giant", "knight", "archers", "musketeer", "arrows", "fireball", "zap", "valkyrie"] as CardId[]);
    b.enemy.elixir = { amount: 10 };
    const bot = createBot(42, { pushAt: 8, mistakeRate: 0 });
    botThink(b, bot);
    const giant = troopsOf(b, "enemy").find((e) => e.cardId === "giant")!;
    expect(giant.y).toBeGreaterThan(RIVER_Y - 6);
  });

  it("its support goes down just behind it while it walks up its own half, so the two arrive together", () => {
    const b = createBattle();
    b.enemy.hand = createHand(["giant", "knight", "archers", "musketeer", "arrows", "fireball", "zap", "valkyrie"] as CardId[]);
    b.enemy.elixir = { amount: 8 };
    const bot = createBot(42, { pushAt: 8, mistakeRate: 0 });
    botThink(b, bot);
    const giant = troopsOf(b, "enemy").find((e) => e.cardId === "giant")!;
    b.enemy.elixir = { amount: 8 };
    botThink(b, bot);
    const support = troopsOf(b, "enemy").find((e) => e.cardId !== "giant")!;
    expect(support).toBeDefined();
    // Behind the Giant (nearer its own King), in its lane.
    expect(support.y).toBeLessThan(giant.y);
    expect(Math.abs(support.x - giant.x)).toBeLessThan(1.5);
  });

  it("only a careful computer plans it: Warm-up, Friendly and Steady keep the bridge drop", () => {
    for (const tier of ["practice", "rookie", "easy"]) expect(plansTankPush(createBot(1, DIFFICULTIES[tier])), tier).toBe(false);
    for (const tier of ["normal", "hard"]) expect(plansTankPush(createBot(1, DIFFICULTIES[tier])), tier).toBe(true);
    expect(plansTankPush(createBot(1))).toBe(true);
    expect(plansTankPush(createBot(1, SOLVER_PROFILE))).toBe(true);
    // A sleepy bot short of Sparks never starts its Giant at the back (a
    // slip moves it at most 4 tiles from the bridge).
    for (let seed = 0; seed < 30; seed++) {
      const b = createBattle();
      b.enemy.hand = createHand(["giant", "knight", "archers", "musketeer", "arrows", "fireball", "zap", "valkyrie"] as CardId[]);
      b.enemy.elixir = { amount: 8 };
      botThink(b, createBot(seed, { pushAt: 8, mistakeRate: 0.45 }));
      const giant = troopsOf(b, "enemy").find((e) => e.cardId === "giant");
      if (giant) expect(giant.y, `seed ${seed}`).toBeGreaterThan(6);
    }
  });
});
