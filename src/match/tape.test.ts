import { afterEach, describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, RIVER_Y } from "../game/arena";
import { checkDeploy, deployCard, effectiveCard, sideState, type CardLevels } from "../game/battle";
import { createBot } from "../game/bot";
import { DEFAULT_DECK, setCardOverrides, type CardId } from "../game/cards";
import { applyChampion, DEFAULT_CHAMPION, loadChampion } from "../game/customcard";
import { CHALLENGES, TUTORIAL_CHALLENGE } from "../game/challenges";
import { dailyDeck } from "../game/daily";
import { useAbility } from "../game/abilities";
import { seededRng } from "../game/pilot";
import { prepareTutorialBattle } from "../game/tutorial";
import { applySetup } from "../game/setup";
import { SIM_VERSION } from "../game/version";
import { SANDBOX_ELIXIR_RATE } from "../game/sim";
import { tierProfile, type Tier } from "./difficulty";
import {
  BOT_RULES,
  battleFromSetup,
  enterTapeWorld,
  playTape,
  runToEnd,
  sameStart,
  soloRun,
  tapeAge,
  TapeRecorder,
  type SoloRun,
  type Tape,
  type TapeKind,
  type TapeSetup,
} from "./tape";

/**
 * A stand-in for the child: every 2.5-4.5 s a random affordable card on a
 * random legal tile, and now and then the King's ability, all made BEFORE
 * the sim step and taped the way main.ts tapes a touch.
 */
function kid(seed: number): (r: SoloRun) => void {
  const rng = seededRng(seed);
  let wait = 60 + Math.floor(rng() * 60);
  return (r) => {
    const b = r.battle;
    if (b.result) return;
    if (b.player.ability && b.player.abilityCharge >= 1 && rng() < 0.02 && useAbility(b, "player")) {
      r.rec?.ability(r.steps, "player");
    }
    if (--wait > 0) return;
    wait = 75 + Math.floor(rng() * 60);
    const me = sideState(b, "player");
    const ready = me.hand.cards.filter((id) => {
      const eff = effectiveCard(b, "player", id);
      return eff !== null && eff.cost <= me.elixir.amount;
    });
    if (ready.length === 0) return;
    const id = ready[Math.floor(rng() * ready.length)];
    const spell = effectiveCard(b, "player", id)!.card.kind === "spell";
    for (let tries = 0; tries < 8; tries++) {
      const x = 0.5 + rng() * (ARENA_WIDTH - 1);
      const y = spell ? 0.5 + rng() * (ARENA_HEIGHT - 1) : ARENA_HEIGHT - (1.5 + rng() * (RIVER_Y - 3));
      if (checkDeploy(b, "player", id, x, y) !== "ok") continue;
      // Through the same call main.ts makes for a touch, then taped.
      if (deployCard(b, "player", id, x, y)) r.rec?.deploy(r.steps, "player", id, x, y);
      return;
    }
  };
}

const L1: CardLevels = {};
const lv = (n: number, deck: readonly CardId[]): CardLevels => Object.fromEntries(deck.map((id) => [id, n]));
const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];

interface Case {
  name: string;
  kind: TapeKind;
  setup: TapeSetup;
  /** The top side's bot tier; null = it sleeps (Sandbox) or the challenge waves play. */
  tier: Tier | null;
  seed: number;
}

function setupOf(
  decks: [CardId[], CardId[]],
  extra: Partial<TapeSetup> = {},
): TapeSetup {
  return {
    decks,
    levels: [L1, L1],
    elixirRate: 1,
    towers: ["princess", "princess"],
    abilities: [null, null],
    ...extra,
  };
}

const CASES: Case[] = [
  {
    name: "a trophy battle (levels, tower troops, King's abilities)",
    kind: "ladder",
    setup: setupOf([DEFAULT_DECK.slice(), FOE], {
      levels: [lv(3, DEFAULT_DECK), lv(2, FOE)],
      towers: ["cannoneer", "duchess"],
      abilities: ["salvo", "restore"],
    }),
    tier: "normal",
    seed: 11,
  },
  {
    name: "a trophy battle against the Tough bot with Royal Rally",
    kind: "ladder",
    setup: setupOf([DEFAULT_DECK.slice(), ["hog-rider", "mirror", "zap", "tombstone", "minions", "wizard", "rage", "comet"]], {
      abilities: ["rally", "rally"],
    }),
    tier: "hard",
    seed: 12,
  },
  { name: "Triple Sparks (party)", kind: "ladder", setup: setupOf([DEFAULT_DECK.slice(), FOE], { elixirRate: 3 }), tier: "easy", seed: 13 },
  { name: "Mega Sparks (party)", kind: "ladder", setup: setupOf([DEFAULT_DECK.slice(), FOE], { elixirRate: 7 }), tier: "rookie", seed: 14 },
  { name: "Mirror Match (party)", kind: "ladder", setup: setupOf([FOE.slice(), FOE.slice()]), tier: "normal", seed: 15 },
  { name: "Crazy (party): the scramble's seed on the tape", kind: "ladder", setup: setupOf([DEFAULT_DECK.slice(), FOE], { crazySeed: 4242 }), tier: "normal", seed: 16 },
  { name: "Sandbox: the bot sleeps", kind: "ladder", setup: setupOf([DEFAULT_DECK.slice(), FOE], { elixirRate: SANDBOX_ELIXIR_RATE }), tier: null, seed: 17 },
  { name: "the daily battle", kind: "daily", setup: setupOf([dailyDeck("2026-12-05"), dailyDeck("2026-12-05")]), tier: "normal", seed: 18 },
  {
    name: "a draft",
    kind: "draft",
    setup: setupOf([["prince", "bats", "zap", "giant", "witch", "cannon", "arrows", "valkyrie"], FOE]),
    tier: "easy",
    seed: 19,
  },
  { name: "the warm-up", kind: "warmup", setup: setupOf([DEFAULT_DECK.slice(), FOE]), tier: "practice", seed: 20 },
  {
    name: "a deck with the Studio champion",
    kind: "ladder",
    setup: setupOf([["champion", "knight", "archers", "giant", "fireball", "musketeer", "arrows", "zap"], FOE], {
      champion: { ...DEFAULT_CHAMPION, name: "Tester", count: 2, hp: 900 },
    }),
    tier: "normal",
    seed: 21,
  },
  {
    // S44: a battle that starts differently (src/game/setup.ts) is taped too,
    // its start setup on the tape.
    name: "a battle with a start setup (a head start, a standing fort, a damaged tower, guards)",
    kind: "adventure",
    setup: setupOf([DEFAULT_DECK.slice(), FOE], {
      start: {
        player: { sparks: 7, sparksRate: 1.25 },
        enemy: {
          sparks: 4,
          towerHp: { left: 1200, king: 2600 },
          buildings: [{ cardId: "cannon", x: 4, y: 10, wears: false }],
          guards: [{ cardId: "valkyrie", x: 14, y: 9 }],
        },
      },
    }),
    tier: "normal",
    seed: 22,
  },
];

for (const ch of CHALLENGES.slice(0, 6)) {
  CASES.push({
    name: `the challenge "${ch.name}"`,
    kind: "challenge",
    setup: setupOf([ch.deck.slice(), ch.deck.slice()], { challenge: ch }),
    tier: null,
    seed: 30 + CASES.length,
  });
}

/** Play `c` live (a kid below, the bot or the waves above), taping it as main.ts does. */
function record(c: Case): Tape {
  const undo = enterTapeWorld(c.setup);
  try {
    const rec = new TapeRecorder({ kind: c.kind, arena: "training-camp", setup: c.setup });
    const r = soloRun({
      battle: battleFromSetup(c.setup),
      bot: c.tier ? createBot(c.seed * 977, tierProfile(c.tier)) : null,
      challenge: c.setup.challenge ?? null,
      rec,
      before: kid(c.seed),
    });
    runToEnd(r);
    expect(r.battle.result, `${c.name} ends`).not.toBeNull();
    return rec.finish(r.battle, r.steps);
  } finally {
    undo();
  }
}

afterEach(() => {
  setCardOverrides(null);
  applyChampion(loadChampion());
});

describe("tapes play back exactly (both sides' moves, every solo kind)", () => {
  for (const c of CASES) {
    it(c.name, () => {
      const tape = record(c);
      // Stored as text (the replay store and save codes), read back.
      const back = JSON.parse(JSON.stringify(tape)) as Tape;
      const kidMoves = back.moves.filter((m) => m[1] === 0).length;
      const foeMoves = back.moves.filter((m) => m[1] === 1).length;
      expect(kidMoves).toBeGreaterThan(3);
      if (c.tier) expect(foeMoves, "the computer's moves are on the tape").toBeGreaterThan(2);
      const played = playTape(back);
      expect(played.refused).toBe(0);
      expect(played.matched).toBe(true);
      expect(played.battle.result?.winner ?? null).toBe(tape.end.winner);
      expect([played.battle.player.crowns, played.battle.enemy.crowns]).toEqual(tape.end.crowns);
    });
  }

  it("a tape plays the same without the computer opponent: its moves are on the tape", () => {
    const tape = record(CASES[0]);
    const foeOnly = tape.moves.filter((m) => m[1] === 1);
    // Every computer move is an after-step move (odd half step).
    expect(foeOnly.every((m) => m[0] % 2 === 1)).toBe(true);
    // The child's are before-step moves (even), as main.ts tapes a touch.
    expect(tape.moves.filter((m) => m[1] === 0).every((m) => m[0] % 2 === 0)).toBe(true);
  });

  it("a mismatched tape is caught, not shown as the same battle", () => {
    const tape = record(CASES[2]);
    const bent = JSON.parse(JSON.stringify(tape)) as Tape;
    bent.setup.towers = ["duchess", "duchess"];
    expect(playTape(bent).matched).toBe(false);
  });
});

describe("what a tape can be made of", () => {
  it("sameStart: a battle made from the setup, yes; a weakened King (the guided battle), no", () => {
    const s = setupOf([TUTORIAL_CHALLENGE.deck.slice(), TUTORIAL_CHALLENGE.deck.slice()], { challenge: TUTORIAL_CHALLENGE });
    const plain = battleFromSetup(s);
    expect(sameStart(s, plain)).toBe(true);
    const weak = battleFromSetup(s);
    prepareTutorialBattle(weak, TUTORIAL_CHALLENGE);
    expect(sameStart(s, weak)).toBe(false);
  });

  it("sameStart with a start setup (S44): the setup on the tape rebuilds it; without it, it does not", () => {
    const start = { enemy: { buildings: [{ cardId: "cannon" as CardId, x: 4, y: 10 }], towerHp: { right: 900 } } };
    const s = setupOf([DEFAULT_DECK.slice(), FOE], { start });
    const live = battleFromSetup(setupOf([DEFAULT_DECK.slice(), FOE]));
    applySetup(live, start);
    expect(sameStart(s, live)).toBe(true);
    expect(sameStart(setupOf([DEFAULT_DECK.slice(), FOE]), live)).toBe(false);
  });

  it("a small amount of space: a whole 3-minute battle is a few KB", () => {
    const tape = record(CASES[0]);
    expect(JSON.stringify(tape).length).toBeLessThan(12_000);
  });
});

describe("tapeAge: old tapes are labelled, never played wrong (the S44 seam)", () => {
  it("format 4 follows the battle rules only", () => {
    expect(tapeAge({ v: 4, sim: SIM_VERSION })).toBe("current");
    expect(tapeAge({ v: 4, sim: SIM_VERSION - 1 })).toBe("older");
    expect(tapeAge({ v: 4, sim: SIM_VERSION + 1 })).toBe("older");
  });

  it("format 3 (the older Last battle tape) follows the rules and the computer opponent", () => {
    // Format 3 tapes were all made under sim 3: since the rules update (sim 4) they are older.
    expect(tapeAge({ v: 3 })).toBe("older");
    expect(tapeAge({ v: 3, sim: SIM_VERSION, bot: BOT_RULES })).toBe("current");
    expect(tapeAge({ v: 3, sim: 3, bot: BOT_RULES + 1 })).toBe("older");
  });

  it("anything else reads as older", () => {
    expect(tapeAge({ v: 2 })).toBe("older");
    expect(tapeAge({})).toBe("older");
  });
});
