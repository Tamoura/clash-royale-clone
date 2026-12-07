/**
 * The Adventure Trail (S38): well-formed data built only from settings the
 * game already has, words in both editions, the Gatekeepers, and the
 * puzzle battles played by a scripted player through the same run the game
 * uses (each won by its plan, also by a slower child; not a wall; never
 * won by doing nothing or one card). The bot battles' win rates are in
 * adventureBalance*.test.ts and adventureGates.test.ts.
 */
import { describe, expect, it } from "vitest";
import { RIVER_Y } from "../game/arena";
import { createBattle, isValidDeck } from "../game/battle";
import { setupProblems } from "../game/setup";
import { CARDS, getCard, type CardId } from "../game/cards";
import { HAND_SIZE } from "../game/hand";
import { ARENAS } from "../meta/arenas";
import { TIERS, tierProfile } from "../match/difficulty";
import {
  GENTLE_STEP,
  GENTLE_STEPS_MAX,
  PUZZLE_GENTLE,
  STARTER_LOADOUT,
  TrailRun,
  extraMet,
  foeLevel,
  gentlerRules,
  levelProfile,
  trailSetup,
} from "../match/adventureRun";
import { gentleSteps } from "../meta/adventureProgress";
import { longestSentence, WORDS_PER_LINE } from "../ui/wordCount";
import {
  GATEKEEPERS,
  HARD_GOLD,
  TRAIL,
  TRAIL_PARTS,
  TWIST_ICON,
  TYPICAL_DECKS,
  TYPICAL_SKILL,
  battleGold,
  gatekeeperById,
  trailBattle,
  trailPart,
  type Twist,
} from "./adventure";
import { naiveTrail, playBotBattle, playPuzzleBattle, scriptedTrail } from "./adventureBalance.testkit";
import type { Move } from "./puzzleSolver.testkit";

const L = 3.5;
const R = 14.5;
const mv = (card: CardId, x: number, y: number, at = 0): Move => ({ at, card, x, y });

/** Each puzzle battle's plan: what its hint says, move by move. */
const PLANS: Record<string, Move[]> = {
  "adv-big-push": [mv("giant", L, 20, 4), mv("musketeer", L, 19, 6), mv("arrows", L, 6.5, 8), mv("fireball", L, 9, 10), mv("knight", L, 21, 11)],
  "adv-guard-strike": [
    mv("mini-pekka", L, 19),
    mv("musketeer", L, 21),
    mv("archers", R, 26, 4),
    mv("knight", R, 19, 4),
    mv("knight", R, 21, 8),
    mv("fireball", R, 9, 12),
  ],
  "adv-four-cards": [mv("valkyrie", L, 19, 2), mv("fireball", L, 8, 2), mv("musketeer", L, 19, 6), mv("giant", L, 21, 10)],
  "adv-to-the-king": [mv("giant", R, 20, 4), mv("archers", R, 19, 6), mv("valkyrie", R, 18, 8), mv("knight", R, 26, 10), mv("fireball", R, 8, 11)],
};

const late = (plan: Move[], by: number): Move[] => plan.map((m) => ({ ...m, at: m.at + by }));

describe("the Adventure Trail's battles", () => {
  it("about thirty battles in six parts, each part ending at its Gatekeeper", () => {
    expect(TRAIL).toHaveLength(30);
    expect(TRAIL_PARTS).toBe(6);
    for (let c = 0; c < TRAIL_PARTS; c++) {
      const part = trailPart(c);
      expect(part, `part ${c + 1}`).toHaveLength(5);
      part.slice(0, -1).forEach((b) => expect(b.gate, b.id).toBeUndefined());
      const gate = part[part.length - 1];
      expect(gate.gate).toBe(GATEKEEPERS[c].id);
      expect(gate.twist).toBe("gate");
      expect(gatekeeperById(gate.gate!).chapter).toBe(c);
    }
    // In trail order, part by part.
    TRAIL.forEach((b, i) => {
      if (i > 0) expect(b.chapter).toBeGreaterThanOrEqual(TRAIL[i - 1].chapter);
    });
    expect(trailBattle("adv-first-steps")?.chapter).toBe(0);
    expect(trailBattle("nope")).toBeUndefined();
  });

  it("ids are stored, so they stay unique and plain", () => {
    const ids = new Set<string>();
    for (const b of TRAIL) {
      expect(b.id).toMatch(/^adv-[a-z0-9-]+$/);
      expect(b.id.length).toBeLessThanOrEqual(40);
      expect(ids.has(b.id), b.id).toBe(false);
      ids.add(b.id);
    }
  });

  it("travels across the arena looks", () => {
    const looks = new Set(TRAIL.map((b) => b.arena));
    for (const a of looks) expect(ARENAS.some((x) => x.id === a), a).toBe(true);
    expect(looks.size).toBe(ARENAS.length);
  });

  it("each battle has one twist made from settings the game already has", () => {
    const used = new Set<Twist>(TRAIL.map((b) => b.twist));
    for (const t of Object.keys(TWIST_ICON) as Twist[]) expect(used.has(t), t).toBe(true);
    expect(TRAIL.filter((b) => b.puzzle).length).toBeGreaterThanOrEqual(4);
    for (const b of TRAIL) {
      // A puzzle or a computer player, never both.
      expect(!!b.puzzle !== !!b.foe, b.id).toBe(true);
      const decks = b.puzzle ? [b.puzzle.deck] : [b.foe!.deck];
      for (const d of decks) expect(isValidDeck([...d]), b.id).toBe(true);
      // spawnUnits throws for buildings and spells: waves are troops on their half.
      for (const w of b.waves ?? []) {
        expect(CARDS[w.cardId].kind, `${b.id} ${w.cardId}`).toBe("troop");
        expect(w.at).toBeGreaterThan(0);
        expect(w.y).toBeLessThan(RIVER_Y);
      }
      if (b.enemyKingHp !== undefined) {
        expect(b.enemyKingHp).toBeGreaterThan(0);
        expect(b.enemyKingHp).toBeLessThan(4008);
      }
      if (b.elixirRate !== undefined) expect([3], b.id).toContain(b.elixirRate);
      if (b.foe) {
        expect(b.foe.level).toBeGreaterThanOrEqual(0);
        expect(b.foe.level).toBeLessThanOrEqual(4);
      }
      // What the twist says is what the battle sets up.
      if (b.twist === "mode") expect(b.elixirRate, b.id).toBe(3);
      if (b.twist === "mirror") expect(b.mirror, b.id).toBe(true);
      if (b.twist === "towers") expect(b.foe?.towerTroop, b.id).toBeDefined();
      if (b.twist === "ability") expect(b.foe?.ability, b.id).toBeDefined();
      if (b.twist === "waves") expect(b.waves?.length, b.id).toBeGreaterThan(0);
      if (b.twist === "king") expect(b.enemyKingHp, b.id).toBeDefined();
      if (b.twist === "puzzle") expect(b.puzzle, b.id).toBeDefined();
      // Round 11 (src/game/setup.ts): a fort stands at the start; they start with less.
      if (b.twist === "fort") expect(b.setup?.enemy?.buildings?.length, b.id).toBeGreaterThan(0);
      if (b.twist === "less") {
        const e = b.setup?.enemy;
        expect((e?.sparks ?? 5) < 5 || (e?.sparksRate ?? 1) < 1, b.id).toBe(true);
      }
      // A start the battle would leave a piece of out is a slip.
      for (const setup of [b.setup, b.hard.setup]) {
        if (setup) expect(setupProblems(setup, createBattle([...(b.foe?.deck ?? b.puzzle!.deck)], [...(b.foe?.deck ?? b.puzzle!.deck)], {}, 1)), b.id).toEqual([]);
      }
    }
  });

  it("round 11: the fort stands and never wears down; they start with no Sparks; the harder battle starts as usual", () => {
    const me = { deck: TYPICAL_DECKS[3], ...STARTER_LOADOUT };
    const fort = new TrailRun(trailSetup(trailBattle("adv-builders")!, "normal", me)).battle;
    const cannons = fort.entities.filter((e) => e.side === "enemy" && e.cardId === "cannon");
    expect(cannons).toHaveLength(2);
    for (const c of cannons) expect(c.decayPerSec).toBe(0);
    // The gentler try keeps the fort (the computer is what gets gentler).
    expect(new TrailRun(trailSetup(trailBattle("adv-builders")!, "gentle", me)).battle.entities.filter((e) => e.cardId === "cannon")).toHaveLength(2);
    const race = trailBattle("adv-race")!;
    expect(new TrailRun(trailSetup(race, "normal", me)).battle.enemy.elixir.amount).toBe(0);
    expect(new TrailRun(trailSetup(race, "gentle", me)).battle.enemy.elixir.amount).toBe(0);
    const hard = trailSetup(race, "hard", me);
    expect(hard.start).toBeNull();
    expect(new TrailRun(hard).battle.enemy.elixir.amount).toBe(5);
  });

  it("a puzzle's card rule opens with every allowed card in hand", () => {
    for (const b of TRAIL) {
      const only = b.puzzle?.goal.rules?.onlyCards;
      if (!only) continue;
      const opening = b.puzzle!.deck.slice(0, HAND_SIZE);
      for (const c of only) expect(opening, `${b.id} ${c}`).toContain(c);
      expect(b.puzzle!.goal.rules?.maxPlays, b.id).toBeLessThanOrEqual(only.length);
    }
  });

  it("extra goals and a harder version on every battle; gold only, a little more each part", () => {
    for (const b of TRAIL) {
      expect(b.extras.length, b.id).toBeGreaterThan(0);
      expect(new Set(b.extras.map((e) => e.kind)).size).toBe(b.extras.length);
      if (b.foe) expect(b.hard.level, b.id).toBeGreaterThan(b.foe.level);
      else expect(b.hard.rules, b.id).toBeDefined();
      expect(b.gold).toBe(battleGold(b.chapter, !!b.gate));
    }
    expect(battleGold(0, false)).toBe(30);
    expect(battleGold(5, true)).toBe(130);
    expect(HARD_GOLD).toBe(25);
  });
});

describe("the Gatekeepers", () => {
  it("six of them, one per part, each with a name, a title, a line and a look in both editions", () => {
    expect(GATEKEEPERS).toHaveLength(6);
    GATEKEEPERS.forEach((g, i) => {
      expect(g.chapter).toBe(i);
      for (const w of [g.name, g.title, g.line]) {
        expect(w[0].trim().length, g.id).toBeGreaterThan(0);
        expect(w[1], g.id).toMatch(/[؀-ۿ]/);
      }
    });
    expect(new Set(GATEKEEPERS.map((g) => g.name[0])).size).toBe(6);
    expect(new Set(GATEKEEPERS.map((g) => g.name[1])).size).toBe(6);
  });

  it("no ruler's, religious or historical title: ordinary work titles only", () => {
    const words = GATEKEEPERS.flatMap((g) => [...g.name, ...g.title, ...g.line]).join(" ");
    expect(words).not.toMatch(/caliph|sultan|imam|sheikh|prophet|saint|emir|king|queen|prince|princess|lord|lady/i);
    expect(words).not.toMatch(/خليف|سلطان|إمام|شيخ|نبي|صحاب|أمير|ملك|ولي|سيد/);
  });

  it("each Gatekeeper's battle is named after them", () => {
    for (const g of GATEKEEPERS) {
      const b = TRAIL.find((x) => x.gate === g.id)!;
      expect(b.name[0]).toContain(g.name[0]);
      expect(b.name[1]).toContain(g.name[1]);
    }
  });
});

describe("the words", () => {
  it("every line in both editions, eight words or fewer", () => {
    const lines: [string, string][] = [];
    for (const b of TRAIL) {
      lines.push([...b.name], [...b.blurb]);
      if (b.puzzle) lines.push([...b.puzzle.hint]);
    }
    for (const g of GATEKEEPERS) lines.push([...g.name], [...g.title], [...g.line]);
    for (const [en, ar] of lines) {
      expect(en.trim().length).toBeGreaterThan(0);
      expect(en).not.toMatch(/[؀-ۿ]/);
      expect(ar).toMatch(/[؀-ۿ]/);
      expect(ar).not.toMatch(/[A-Za-z]/);
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("never names a crescent or a star, or another game's resource word", () => {
    const all = TRAIL.flatMap((b) => [...b.name, ...b.blurb, ...(b.puzzle?.hint ?? [])]).join(" ");
    expect(all).not.toMatch(/crescent|moon|\bstars?\b|elixir/i);
    expect(all).not.toMatch(/هلال|أهل[ةّ]|قمر|نجم|نجوم|إكسير/);
  });
});

describe("the computer's level", () => {
  it("a whole level is the ladder's own tier; a fraction sits between two", () => {
    TIERS.forEach((t, i) => {
      const want = tierProfile(t);
      const got = levelProfile(i);
      expect(got.thinkInterval).toBe(want.thinkInterval);
      expect(got.mistakeRate).toBe(want.mistakeRate);
      expect(got.reactionDelay).toBe(want.reactionDelay);
      expect(got.spellIQ).toBe(want.spellIQ);
      expect(got.allowFinisher).toBe(want.allowFinisher);
    });
    const mid = levelProfile(1.5);
    expect(mid.thinkInterval).toBeLessThan(tierProfile("rookie").thinkInterval);
    expect(mid.thinkInterval).toBeGreaterThan(tierProfile("easy").thinkInterval);
    expect(levelProfile(-3)).toEqual(levelProfile(0));
    expect(levelProfile(99)).toEqual(levelProfile(4));
  });

  it("the harder version plays above the battle, a gentler try a step below it", () => {
    const b = trailBattle("adv-little-ones")!;
    expect(foeLevel(b, "normal")).toBe(b.foe!.level);
    expect(foeLevel(b, "hard")).toBe(b.hard.level);
    expect(foeLevel(b, "gentle")).toBeCloseTo(Math.max(0, b.foe!.level - GENTLE_STEP));
    expect(foeLevel(trailBattle("adv-big-push")!, "hard")).toBeNull();
  });

  it("a gentler try takes a second step after two more misses, never below the Warm-up computer", () => {
    const b = trailBattle("adv-gate-6")!;
    expect(foeLevel(b, "gentle", 1)).toBeCloseTo(b.foe!.level - GENTLE_STEP);
    expect(foeLevel(b, "gentle", 2)).toBeCloseTo(b.foe!.level - 2 * GENTLE_STEP);
    expect(foeLevel(b, "gentle", 9)).toBeCloseTo(b.foe!.level - GENTLE_STEPS_MAX * GENTLE_STEP);
    expect(foeLevel(trailBattle("adv-little-ones")!, "gentle", 2)).toBe(0);
    expect(trailSetup(b, "gentle", { deck: TYPICAL_DECKS[5], ...STARTER_LOADOUT }, 2).level).toBeCloseTo(b.foe!.level - 2 * GENTLE_STEP);
    // The steps follow the misses: none, one after two, two after four.
    const p = (n: number) => ({ won: [], hard: [], marks: {}, misses: n ? { [b.id]: n } : {} });
    expect([0, 1, 2, 3, 4, 7].map((n) => gentleSteps(b.id, p(n)))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(gentleSteps(b.id, { ...p(5), won: [b.id] })).toBe(0);
  });

  it("the typical child for the tests gets a little better each part, and has a deck at each", () => {
    expect(TYPICAL_SKILL).toHaveLength(TRAIL_PARTS);
    expect(TYPICAL_DECKS).toHaveLength(TRAIL_PARTS);
    for (let i = 1; i < TRAIL_PARTS; i++) expect(TYPICAL_SKILL[i]).toBeGreaterThan(TYPICAL_SKILL[i - 1]);
    for (const d of TYPICAL_DECKS) expect(isValidDeck([...d])).toBe(true);
  });
});

describe("a battle's setup", () => {
  const me = { deck: TYPICAL_DECKS[2], ...STARTER_LOADOUT };

  it("is the child's own deck and loadout against the computer's, card levels left out", () => {
    const b = trailBattle("adv-cannon-towers")!;
    const s = trailSetup(b, "normal", me);
    expect(s.myDeck).toEqual([...me.deck]);
    expect(s.foeDeck).toEqual([...b.foe!.deck]);
    expect(s.towers).toEqual({ player: "princess", enemy: "cannoneer" });
    expect(s.abilities).toEqual({ player: "rally", enemy: "rally" });
    const run = new TrailRun(s);
    expect(run.battle.player.levels).toEqual({});
    expect(run.battle.enemy.levels).toEqual({});
  });

  it("a Mirror Match gives both sides the computer's deck", () => {
    const b = trailBattle("adv-mirror")!;
    const s = trailSetup(b, "normal", me);
    expect(s.myDeck).toEqual([...b.foe!.deck]);
  });

  it("the weaker King starts weak (a full King in a harder version that asks for one)", () => {
    const b = trailBattle("adv-first-steps")!;
    const king = (v: "normal" | "hard"): number =>
      new TrailRun(trailSetup(b, v, me)).battle.entities.find((e) => e.side === "enemy" && e.kind === "king-tower")!.hp;
    expect(king("normal")).toBe(b.enemyKingHp);
    expect(king("hard")).toBe(4008);
  });

  it("a gentler try sends no extra troops; the battle itself does", () => {
    const b = trailBattle("adv-help-coming")!;
    const count = (v: "normal" | "gentle"): number => {
      const run = new TrailRun(trailSetup(b, v, me));
      run.battle.time = 200;
      run.afterStep();
      return run.battle.entities.filter((e) => e.side === "enemy" && e.kind === "troop").length;
    };
    expect(count("normal")).toBeGreaterThan(0);
    expect(count("gentle")).toBe(0);
  });

  it("a puzzle plays the same for every child: its own deck, plain towers, no King's ability", () => {
    const b = trailBattle("adv-four-cards")!;
    const s = trailSetup(b, "normal", { deck: TYPICAL_DECKS[5], towerTroop: "duchess", ability: "salvo" });
    expect(s.myDeck).toEqual([...b.puzzle!.deck]);
    expect(s.towers).toEqual({ player: "princess", enemy: "princess" });
    expect(s.abilities).toEqual({ player: null, enemy: null });
    expect(s.profile).toBeNull();
    const hard = trailSetup(b, "hard", me);
    expect(hard.rules?.keepTowers).toBe(true);
    expect(hard.rules?.onlyCards).toEqual(b.puzzle!.goal.rules?.onlyCards);
  });

  it("a puzzle's gentler try is gentler: any of its cards, two more of them, no tower that must stand, a weaker King", () => {
    const king = trailSetup(trailBattle("adv-to-the-king")!, "gentle", me);
    expect(king.rules).toEqual({ maxPlays: 8 + PUZZLE_GENTLE.extraPlays });
    expect(king.enemyKingHp).toBe(PUZZLE_GENTLE.kingHp);
    expect(trailSetup(trailBattle("adv-to-the-king")!, "normal", me).enemyKingHp).toBe(1400);
    const four = trailSetup(trailBattle("adv-four-cards")!, "gentle", me);
    expect(four.rules?.onlyCards).toBeUndefined();
    expect(four.rules?.maxPlays).toBe(6);
    expect(trailSetup(trailBattle("adv-guard-strike")!, "gentle", me).rules?.keepTowers).toBeUndefined();
    expect(gentlerRules(undefined)).toBeUndefined();
  });

  it("the same seed gives the same battle", () => {
    const b = trailBattle("adv-gate-1")!;
    const a = playBotBattle(b, "normal", TYPICAL_DECKS[0], TYPICAL_SKILL[0], 3);
    const c = playBotBattle(b, "normal", TYPICAL_DECKS[0], TYPICAL_SKILL[0], 3);
    expect(c).toEqual(a);
  }, 30_000);
});

describe("Guard, Then Strike asks for the right tower (review PZ-1)", () => {
  it("pushing only the left lane to their King never counts: six cards are too few", () => {
    const b = trailBattle("adv-guard-strike")!;
    expect(b.puzzle!.goal.rules?.maxPlays).toBe(6);
    for (const s of ["hand", "cheap", "big"] as const) expect(playPuzzleBattle(b, "normal", naiveTrail(s, "left")).won, s).toBe(false);
  });
});

describe("banner marks", () => {
  it("are read from the battle at its end, and only a won battle earns them", () => {
    const b = trailBattle("adv-first-steps")!;
    const run = new TrailRun(trailSetup(b, "normal", { deck: TYPICAL_DECKS[0], ...STARTER_LOADOUT }));
    expect(extraMet({ kind: "towers" }, run.battle, 0)).toBe(true);
    expect(extraMet({ kind: "crowns" }, run.battle, 0)).toBe(false);
    expect(extraMet({ kind: "cards", max: 3 }, run.battle, 4)).toBe(false);
    expect(run.marks()).toEqual([]);
    run.battle.player.crowns = 3;
    run.battle.result = { winner: "player", playerCrowns: 3, enemyCrowns: 0 };
    expect(run.won).toBe(true);
    expect(run.marks()).toEqual(["towers", "crowns"]);
    const hard = new TrailRun(trailSetup(b, "hard", { deck: TYPICAL_DECKS[0], ...STARTER_LOADOUT }));
    hard.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(hard.marks()).toEqual(["towers", "hard"]);
  });

  it("a won bot battle can earn marks (some seed keeps every tower)", () => {
    const b = trailBattle("adv-help-coming")!;
    const outs = [0, 1, 2, 3, 4, 5].map((s) => playBotBattle(b, "normal", TYPICAL_DECKS[0], TYPICAL_SKILL[0], s));
    expect(outs.some((o) => o.won)).toBe(true);
    for (const o of outs) if (!o.won) expect(o.marks).toEqual([]);
    expect(outs.some((o) => o.marks.length > 0)).toBe(true);
  }, 60_000);
});

describe("the puzzle battles", () => {
  const puzzles = TRAIL.filter((b) => b.puzzle);

  it("every puzzle battle has a plan here", () => {
    expect(Object.keys(PLANS).sort()).toEqual(puzzles.map((b) => b.id).sort());
  });

  for (const b of puzzles) {
    it(`${b.id}: won by its plan, also 2 and 4 seconds late, in both versions; the same every time`, () => {
      for (const v of ["normal", "hard"] as const) {
        for (const by of [0, 2, 4]) {
          const out = playPuzzleBattle(b, v, scriptedTrail(late(PLANS[b.id], by)));
          expect(out.won, `${b.id} ${v} +${by}s`).toBe(true);
          if (v === "hard") expect(out.marks).toContain("hard");
        }
      }
      const a = playPuzzleBattle(b, "normal", scriptedTrail(PLANS[b.id]));
      expect(playPuzzleBattle(b, "normal", scriptedTrail(PLANS[b.id]))).toEqual(a);
    }, 60_000);

    it(`${b.id}: its gentler try is really gentler for a child playing down a lane`, () => {
      const wins = (v: "normal" | "gentle"): number =>
        (["hand", "cheap", "big"] as const).flatMap((s) => (["left", "right"] as const).map((l) => playPuzzleBattle(b, v, naiveTrail(s, l)).won)).filter(Boolean).length;
      const [normal, gentle] = [wins("normal"), wins("gentle")];
      expect(gentle, `${b.id}: normal ${normal}/6, gentle ${gentle}/6`).toBeGreaterThanOrEqual(normal);
      if (normal < 6) expect(gentle, `${b.id}: normal ${normal}/6, gentle ${gentle}/6`).toBeGreaterThan(normal);
    }, 120_000);

    it(`${b.id}: not a wall (a child playing down a lane can win it), not a walkover (nothing or one card never wins)`, () => {
      const lanes = ["left", "right"] as const;
      const naiveWins = (["hand", "cheap", "big"] as const).some((s) => lanes.some((l) => playPuzzleBattle(b, "normal", naiveTrail(s, l)).won));
      expect(naiveWins, b.id).toBe(true);
      expect(playPuzzleBattle(b, "normal", () => undefined).won).toBe(false);
      const deck = (b.puzzle!.goal.rules?.onlyCards ?? b.puzzle!.deck) as readonly CardId[];
      for (const c of deck) {
        const spell = getCard(c).kind === "spell";
        expect(playPuzzleBattle(b, "normal", scriptedTrail([mv(c, L, spell ? 6.5 : 18)])).won, `${b.id} ${c} alone`).toBe(false);
      }
    }, 120_000);
  }
});
