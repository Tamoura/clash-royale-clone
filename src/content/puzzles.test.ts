/**
 * The attack puzzles (S39): well-formed data built only from what a
 * challenge can set up (since round 11 also how the battle starts:
 * src/game/setup.ts, checked by setupProblems), words in both editions,
 * and play checked by a scripted player through the same run the game
 * uses (match/puzzleRun.ts):
 * each puzzle is won by its plan, also by a slower child; the same moves
 * always give the same battle; doing nothing or one card alone never wins;
 * and the stars mean something (every one-star puzzle forgives a child who
 * just plays cards down the lane; every harder one needs a plan).
 */
import { describe, expect, it } from "vitest";
import { RIVER_Y } from "../game/arena";
import { createBattle, isValidDeck, type Entity } from "../game/battle";
import { CARDS, getCard, type CardId } from "../game/cards";
import { HAND_SIZE } from "../game/hand";
import { setupProblems } from "../game/setup";
import { createPuzzleBattle } from "../match/puzzleRun";
import { cardNameIn } from "../render/cardNames";
import { longestSentence, WORDS_PER_LINE } from "../ui/wordCount";
import { childLike, naive, playPuzzle, randomChild, runPuzzle, scripted, slowChild, type Move, type Player } from "./puzzleSolver.testkit";
import { PUZZLES, puzzleById, puzzlesByStars, type Puzzle } from "./puzzles";

const L = 3.5;
const R = 14.5;
const mv = (card: CardId, x: number, y: number, at = 0): Move => ({ at, card, x, y });

/** Each puzzle's plan: what its hint says, move by move. */
const PLANS: Record<string, Move[]> = {
  "atk-first-crown": [mv("giant", L, 18), mv("archers", L, 20)],
  "atk-four-cards": [mv("giant", R, 18), mv("musketeer", R, 21), mv("archers", R, 21), mv("knight", R, 18)],
  "atk-tired-king": [mv("giant", L, 18), mv("archers", L, 20)],
  "atk-three-cards": [mv("giant", L, 18), mv("musketeer", L, 21), mv("fireball", L, 8)],
  "atk-break-through": [mv("valkyrie", L, 18), mv("giant", L, 18), mv("arrows", L, 10), mv("musketeer", L, 21)],
  "atk-both-towers": [
    mv("giant", L, 18),
    mv("hog-rider", R, 18),
    mv("musketeer", L, 21),
    mv("archers", R, 21),
    mv("knight", R, 18),
    mv("fireball", R, 6.5),
    mv("valkyrie", L, 18),
    mv("arrows", R, 6.5),
    mv("giant", R, 18),
    mv("hog-rider", R, 18),
    mv("musketeer", R, 21),
    mv("archers", R, 21),
  ],
  "atk-six-cards": [
    mv("giant", L, 18),
    mv("musketeer", L, 21),
    mv("zap", L, 9),
    mv("archers", L, 21),
    mv("fireball", 9, 2.5),
    mv("balloon", L, 20),
  ],
  "atk-defend-strike": [
    mv("mini-pekka", L, 22, 3),
    mv("musketeer", L, 26),
    mv("knight", R, 18),
    mv("giant", R, 18),
    mv("archers", R, 21),
    mv("hog-rider", R, 18),
  ],
  // Round 11: two spells finish the tower that starts nearly down.
  "atk-last-spell": [mv("fireball", R, 6.5), mv("arrows", R, 6.5)],
  // Round 11: the Giant takes the fort's shots, the Fireball breaks the Cannon and the Knight, the rest finish it.
  "atk-the-fort": [
    mv("giant", R, 18),
    mv("musketeer", R, 21),
    mv("fireball", R - 0.5, 11),
    mv("valkyrie", R, 19),
    mv("archers", R, 19),
    mv("arrows", R, 7),
    mv("knight", R, 18),
  ],
};

/** The cards a puzzle puts on the field for the enemy: its waves, its fort (and the troops it sends) and its guards. */
function enemyCards(p: Puzzle): CardId[] {
  const e = p.setup?.enemy;
  const fort = (e?.buildings ?? []).flatMap((b) => {
    const c = CARDS[b.cardId];
    const sent = c.kind === "building" ? [c.unit.spawnUnitId, c.unit.deathSpawnId] : [];
    return [b.cardId, ...sent.filter((id): id is CardId => !!id)];
  });
  return [...(p.waves ?? []).map((w) => w.cardId), ...fort, ...(e?.guards ?? []).map((g) => g.cardId)];
}

const won = (p: Puzzle, moves: Move[]): boolean => playPuzzle(p, moves).status.state === "won";

/** The lanes a naive child would push: the goal's own lane, or either for a crowns goal. */
function lanesFor(p: Puzzle): ("left" | "right")[] {
  const aim = p.goal.aim;
  return aim.kind === "tower" && aim.lane !== "any" ? [aim.lane] : ["left", "right"];
}

describe("the puzzle list", () => {
  it("eight to ten puzzles, one to three stars, easiest first", () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(8);
    expect(PUZZLES.length).toBeLessThanOrEqual(10);
    for (const s of [1, 2, 3]) expect(PUZZLES.some((p) => p.stars === s), `${s} stars`).toBe(true);
    const sorted = puzzlesByStars();
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].stars).toBeGreaterThanOrEqual(sorted[i - 1].stars);
    expect(puzzleById("atk-first-crown")?.stars).toBe(1);
    expect(puzzleById("nope")).toBeNull();
  });

  it("covers every new goal: a tower, two and three crowns, a weakened King, exactly these cards", () => {
    const aims = PUZZLES.map((p) => p.goal.aim);
    expect(aims.some((a) => a.kind === "tower")).toBe(true);
    expect(aims.some((a) => a.kind === "crowns" && a.count === 2)).toBe(true);
    expect(aims.some((a) => a.kind === "crowns" && a.count === 3)).toBe(true);
    expect(PUZZLES.some((p) => p.enemyKingHp === 600)).toBe(true);
    expect(PUZZLES.some((p) => p.goal.rules?.onlyCards?.length === 3 && p.goal.rules.maxPlays === 3)).toBe(true);
  });

  it("round 11: a fort to break through, a side tower to finish with a spell, a defence that holds its spot", () => {
    // Buildings standing at the start, one of them never wearing down.
    expect(PUZZLES.filter((p) => p.setup?.enemy?.buildings?.length).length).toBeGreaterThanOrEqual(2);
    expect(PUZZLES.some((p) => p.setup?.enemy?.buildings?.some((b) => b.wears === false))).toBe(true);
    // A side tower that starts damaged, low enough that two spells finish it.
    const spell = puzzleById("atk-last-spell")!;
    const hp = spell.setup?.enemy?.towerHp?.right ?? 0;
    expect(hp).toBeGreaterThan(0);
    expect(hp).toBeLessThan(2534);
    // Troops that hold their spot.
    expect(PUZZLES.filter((p) => p.setup?.enemy?.guards?.length).length).toBeGreaterThanOrEqual(3);
    // In the battle: the fort stands, the guards hold, the tower starts damaged.
    const fort = createPuzzleBattle(puzzleById("atk-the-fort")!);
    const cannon = fort.entities.find((e: Entity) => e.side === "enemy" && e.cardId === "cannon")!;
    expect(cannon.decayPerSec).toBe(0);
    expect(fort.entities.some((e: Entity) => e.side === "enemy" && e.cardId === "knight" && e.holdAt)).toBe(true);
    const tower = createPuzzleBattle(spell).entities.find((e: Entity) => e.side === "enemy" && e.kind === "princess-tower" && e.x > 9)!;
    expect(tower.hp).toBe(hp);
    expect(tower.maxHp).toBe(2534);
    // Your Sparks can start full.
    expect(createPuzzleBattle(puzzleById("atk-three-cards")!).player.elixir.amount).toBe(10);
  });

  it("is data a challenge can set up: a fixed deck, troop waves on their half, a King's health, a start setup", () => {
    const ids = new Set<string>();
    for (const p of PUZZLES) {
      expect(p.id, p.id).toMatch(/^atk-[a-z-]+$/);
      expect(ids.has(p.id), p.id).toBe(false);
      ids.add(p.id);
      expect(isValidDeck([...p.deck]), p.id).toBe(true);
      for (const w of p.waves ?? []) {
        // spawnUnits throws for buildings and spells.
        expect(CARDS[w.cardId].kind, `${p.id} ${w.cardId}`).toBe("troop");
        expect(w.at).toBeGreaterThan(0);
        expect(w.y).toBeLessThan(RIVER_Y);
      }
      if (p.enemyKingHp !== undefined) {
        expect(p.enemyKingHp).toBeGreaterThan(0);
        expect(p.enemyKingHp).toBeLessThan(4008);
      }
      // Its start (src/game/setup.ts) has nothing the battle would leave out.
      if (p.setup) expect(setupProblems(p.setup, createBattle([...p.deck], [...p.deck], {}, 1)), p.id).toEqual([]);
      expect(p.goldReward).toBeGreaterThanOrEqual(30);
      expect(p.goldReward).toBeLessThanOrEqual(50);
    }
  });

  it("a card rule opens with every allowed card in hand, and allows at most as many plays as cards", () => {
    for (const p of PUZZLES) {
      const only = p.goal.rules?.onlyCards;
      if (!only) continue;
      const opening = p.deck.slice(0, HAND_SIZE);
      for (const c of only) expect(opening, `${p.id} ${c}`).toContain(c);
      // More plays than allowed cards could leave a hand of resting cards only.
      expect(p.goal.rules?.maxPlays, p.id).toBeLessThanOrEqual(only.length);
    }
  });

  it("no countdown: the clock is off on every one-star puzzle and wherever cards are the limit", () => {
    for (const p of PUZZLES) {
      if (p.stars === 1) expect(p.clock, p.id).toBe(false);
      if (p.goal.rules?.maxPlays !== undefined) expect(p.clock, p.id).toBe(false);
      expect(p.goal.rules?.withinSeconds, p.id).toBeUndefined();
    }
  });
});

describe("the puzzles' words", () => {
  /** Card names read as one word (wordsPerLine.test.ts does the same). */
  function oneWordNames(text: string): string {
    let out = text;
    const names = (Object.keys(CARDS) as CardId[])
      .flatMap((id) => [cardNameIn(id, false), cardNameIn(id, true)])
      .sort((a, b) => b.length - a.length);
    for (const n of names) out = out.split(n).join("X");
    return out;
  }

  it("both editions, eight words or fewer per sentence", () => {
    for (const p of PUZZLES) {
      for (const [en, ar] of [p.name, p.blurb, p.hint]) {
        expect(en.trim().length, p.id).toBeGreaterThan(0);
        expect(ar, p.id).toMatch(/[؀-ۿ]/);
        expect(en, p.id).not.toMatch(/[؀-ۿ]/);
        expect(longestSentence(oneWordNames(en)), `${p.id}: ${en}`).toBeLessThanOrEqual(WORDS_PER_LINE);
        expect(longestSentence(oneWordNames(ar)), `${p.id}: ${ar}`).toBeLessThanOrEqual(WORDS_PER_LINE);
      }
    }
  });

  it("the Arabic uses Golden Age names: no witches, skeletons or giants", () => {
    const CLASSIC_WORDS = /ساحر|سحر|هيكل|هياكل|عملاق|عمالقة|دبابة|منطاد|مناطيد|تنين|تنانين|توابع|بيكا|صاعقة/;
    for (const p of PUZZLES) for (const [, ar] of [p.name, p.blurb, p.hint]) expect(ar, p.id).not.toMatch(CLASSIC_WORDS);
  });

  it("a hint names only cards in the puzzle (its deck, the troops coming, their fort and guards), in the edition's words", () => {
    for (const p of PUZZLES) {
      const inPuzzle = [...p.deck, ...enemyCards(p)];
      for (const id of CARD_IDS_IN(p.hint[0], false)) expect(inPuzzle, `${p.id}: ${id}`).toContain(id);
      for (const id of CARD_IDS_IN(p.hint[1], true)) expect(inPuzzle, `${p.id}: ${id}`).toContain(id);
    }
  });
});

/** The cards a line names (the longest names first, so "Little Steel Guard" is not "Steel Guard"). */
function CARD_IDS_IN(text: string, arabic: boolean): CardId[] {
  const out: CardId[] = [];
  let rest = text;
  const ids = (Object.keys(CARDS) as CardId[]).sort((a, b) => cardNameIn(b, arabic).length - cardNameIn(a, arabic).length);
  for (const id of ids) {
    const n = cardNameIn(id, arabic);
    if (n.length > 2 && rest.includes(n)) {
      out.push(id);
      rest = rest.split(n).join(" ");
    }
  }
  return out;
}

describe("playing the puzzles", () => {
  it("every puzzle has a plan", () => {
    expect(Object.keys(PLANS).sort()).toEqual(PUZZLES.map((p) => p.id).sort());
  });

  for (const p of PUZZLES) {
    describe(p.id, () => {
      const plan = PLANS[p.id];

      it("is won by its plan, also by a child who is up to 4 seconds slower", () => {
        for (const late of [0, 2, 4]) {
          const out = playPuzzle(p, plan.map((m) => ({ ...m, at: m.at + late })));
          expect(out.status, `${p.id} +${late}s`).toEqual({ state: "won" });
          expect(out.time).toBeLessThan(179);
        }
      });

      it("plays out the same way every time", () => {
        const a = playPuzzle(p, plan);
        const b = playPuzzle(p, plan);
        expect(b.sum).toBe(a.sum);
        expect(b.time).toBe(a.time);
      });

      it("is not a walkover: doing nothing, or one card alone, never wins", () => {
        expect(runPuzzle(p, () => {}).status.state).toBe("lost");
        const allowed = p.goal.rules?.onlyCards ?? p.deck;
        for (const c of allowed) {
          for (const x of [L, R]) {
            const spell = getCard(c).kind === "spell";
            const out = runPuzzle(p, (run) => {
              run.play(c, x, spell ? 6.5 : 18.5);
            });
            expect(out.status.state, `${p.id}: ${c} alone at x=${x}`).toBe("lost");
          }
        }
      });

      it("keeps to its card rules: a resting card never goes down", () => {
        const only = p.goal.rules?.onlyCards;
        if (!only) return;
        const out = runPuzzle(p, (run) => {
          for (const c of run.battle.player.hand.cards) {
            if (!only.includes(c)) expect(run.play(c, L, 20)).toBe(false);
          }
        }, 5);
        expect(out.played).toBe(0);
      });

      it(p.stars === 1 ? "forgives a child who just plays cards down the lane" : "needs a plan: some naive play misses", () => {
        const results: boolean[] = [];
        for (const lane of lanesFor(p)) {
          for (const style of ["hand", "cheap", "big"] as const) {
            results.push(runPuzzle(p, naive(style, lane)).status.state === "won");
          }
        }
        const wins = results.filter(Boolean).length;
        if (p.stars === 1) expect(wins, `${p.id}: ${wins}/${results.length}`).toBeGreaterThanOrEqual(Math.ceil((results.length * 2) / 3));
        else {
          // Some naive play misses, or a near-random child mostly does (Four Cards: the right order matters).
          let random = 0;
          for (let s = 0; s < 10; s++) if (runPuzzle(p, randomChild(s)).status.state === "won") random++;
          expect(wins < results.length || random < 5, `${p.id}: naive ${wins}/${results.length}, random ${random}/10`).toBe(true);
        }
      });
    });
  }

  it("round 11 review: a three-star puzzle is never won by every child who just plays cards down its own lane", () => {
    for (const p of PUZZLES.filter((q) => q.stars === 3)) {
      const wins = lanesFor(p).flatMap((lane) => (["hand", "cheap", "big"] as const).map((style) => runPuzzle(p, naive(style, lane)).status.state === "won"));
      expect(wins.filter(Boolean).length, `${p.id}: naive down its lane`).toBeLessThan(wins.length);
    }
  });

  it("round 11 review: Just Three Cards needs a plan and its Fireball (a child who plays cards down the lane, or never the Fireball, misses)", () => {
    const p = puzzleById("atk-three-cards")!;
    for (const style of ["hand", "cheap", "big"] as const) expect(runPuzzle(p, naive(style, "left")).status.state, style).toBe("lost");
    // A child who never plays the Fireball misses too.
    const noSpell = (run: Parameters<Player>[0]): void => {
      for (const c of run.battle.player.hand.cards) if (run.allows(c) && getCard(c).kind !== "spell" && run.play(c, L, 18.5)) return;
    };
    expect(runPuzzle(p, noSpell).status.state).toBe("lost");
  });

  it("round 11 review: The Final Blow forgives a child who never plays a spell, so its words never promise a spell lesson", () => {
    const p = puzzleById("atk-last-spell")!;
    // Troops only, down the right lane, as they come to hand.
    const troops = (run: Parameters<Player>[0]): void => {
      for (const c of run.battle.player.hand.cards) if (getCard(c).kind !== "spell" && run.play(c, R, 18.5)) return;
    };
    expect(runPuzzle(p, troops).status.state).toBe("won");
    for (const w of [...p.name, ...p.blurb]) expect(w).not.toMatch(/spell|الحيل|حيلة/i);
  });

  it("a lane puzzle that needs a plan is solved in its own lane: pushing the other lane to the King never counts", () => {
    for (const p of PUZZLES) {
      const aim = p.goal.aim;
      if (p.stars === 1 || aim.kind !== "tower" || aim.lane === "any") continue;
      const other = aim.lane === "left" ? "right" : "left";
      for (const style of ["hand", "cheap", "big"] as const) {
        expect(runPuzzle(p, naive(style, other)).status.state, `${p.id}: ${style} down the ${other}`).toBe("lost");
      }
    }
  });

  it("the stars are honest for a near-random child who keeps to the card rule (20 seeds)", () => {
    const rates = PUZZLES.map((p) => {
      let wins = 0;
      for (let s = 0; s < 20; s++) if (runPuzzle(p, randomChild(s)).status.state === "won") wins++;
      return { p, rate: wins / 20 };
    });
    for (const { p, rate } of rates) {
      const line = `${p.id} (${p.stars}): ${Math.round(rate * 100)}%`;
      // One star: a child who just plays cards wins most tries.
      if (p.stars === 1) expect(rate, line).toBeGreaterThanOrEqual(0.6);
      // Two or three: playing anything rarely does it.
      else expect(rate, line).toBeLessThan(0.5);
      if (p.stars === 3) expect(rate, line).toBeLessThanOrEqual(0.25);
    }
  }, 120_000);

  it("each plan forgives a child's own timing and aim: won in at least 70% of 30 tries (round 11)", () => {
    // A child follows the hint, but looks at the start card for a while,
    // waits between cards and drops each one a little off the spot.
    const rates = PUZZLES.map((p) => {
      let wins = 0;
      for (let s = 0; s < 30; s++) if (runPuzzle(p, childLike(PLANS[p.id], s)).status.state === "won") wins++;
      return { p, rate: wins / 30 };
    });
    for (const { p, rate } of rates) expect(rate, `${p.id}: ${Math.round(rate * 100)}%`).toBeGreaterThanOrEqual(0.7);
    // The round 11 puzzles are at least as forgiving as the round 9 ones were.
    for (const { p, rate } of rates.filter((r) => ["atk-last-spell", "atk-the-fort", "atk-break-through", "atk-three-cards"].includes(r.p.id))) {
      expect(rate, `${p.id}: ${Math.round(rate * 100)}%`).toBeGreaterThanOrEqual(0.9);
    }
  }, 120_000);

  it("round 11's puzzles forgive a slower child too: each card up to 5 s after it could go down, won in at least 70% of 30 tries", () => {
    // A child who watches the Giant walk before the next card. Before round
    // 11, Break Through lost most such tries (its Skeletons marched out at
    // set times); with the Musketeer guarding too, Just Three Cards did.
    for (const id of ["atk-last-spell", "atk-the-fort", "atk-break-through", "atk-three-cards"]) {
      const p = puzzleById(id)!;
      let wins = 0;
      for (let s = 0; s < 30; s++) if (runPuzzle(p, slowChild(PLANS[id], s)).status.state === "won") wins++;
      expect(wins, `${id}: ${wins}/30`).toBeGreaterThanOrEqual(21);
    }
  }, 120_000);

  it("the scripted player is the game's own run: a won puzzle ended the battle for the player", () => {
    const p = PUZZLES[0];
    const out = runPuzzle(p, scripted(PLANS[p.id]));
    expect(out.status).toEqual({ state: "won" });
    expect(out.run.battle.result?.winner).toBe("player");
    const miss = runPuzzle(p, () => {});
    expect(miss.run.battle.result?.winner).toBe("enemy");
    expect(won(p, [])).toBe(false);
  });
});
