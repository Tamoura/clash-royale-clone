/**
 * The Helper (S55, match/helper.ts): when it steps in, which card it
 * chooses, that it never takes the card the child is touching, that it
 * shares the child's Sparks, its one-second preview, and that its plays
 * go on the tape like the child's own, so Watch again plays a helped
 * battle back exactly.
 */
import { describe, expect, it } from "vitest";
import { RIVER_Y } from "../game/arena";
import { checkDeploy, createBattle, deployCard, effectiveCard, sideState, spawnUnits, type BattleState } from "../game/battle";
import { createBot } from "../game/bot";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { seededRng } from "../game/pilot";
import { tick } from "../game/sim";
import { stateChecksum } from "../net/checksum";
import { tierProfile } from "./difficulty";
import {
  BattleHelper,
  FREE_HAND,
  HELPER_IDLE_STEPS,
  HELPER_LEAD_STEPS,
  HELPER_REST_STEPS,
  alreadyDefended,
  chooseHelperCard,
  helperSpot,
  onHalf,
  sparksForHelper,
  threatOnHalf,
  type HelperTouch,
} from "./helper";
import { SIM_DT, TapeRecorder, battleFromSetup, playTape, runToEnd, soloRun, type SoloRun, type TapeSetup } from "./tape";

/** knight, archers, giant, fireball in the hand; musketeer, mini-pekka, baby-dragon, arrows to come. */
const DECK: CardId[] = DEFAULT_DECK.slice();
const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];

function fresh(deck: CardId[] = DECK): BattleState {
  return createBattle(deck, FOE);
}

/** Put the child's Sparks at `n`. */
function sparks(b: BattleState, n: number): void {
  b.player.elixir = { ...b.player.elixir, amount: n };
}

/** An enemy troop at (x, y), standing still for the test (its deploy wait is long). */
function enemyAt(b: BattleState, card: CardId, x: number, y: number): void {
  for (const e of spawnUnits(b, "enemy", card, x, y)) e.deployTimer = 999;
}

/** Ask the helper before every step from `from` to `to` (no sim steps: the board holds still). */
function ask(h: BattleHelper, b: BattleState, from: number, to: number, touch: HelperTouch = FREE_HAND) {
  const moves: { step: number; card: CardId; x: number; y: number }[] = [];
  for (let s = from; s <= to; s++) {
    const m = h.beforeStep(b, s, touch);
    if (m) {
      expect(deployCard(b, "player", m.card, m.x, m.y)).toBe(true);
      moves.push({ step: s, ...m });
    }
  }
  return moves;
}

describe("when the Helper steps in", () => {
  it("only with an enemy troop on the child's half (past the river's middle)", () => {
    const b = fresh();
    sparks(b, 10);
    expect(threatOnHalf(b, "player")).toBeNull();
    enemyAt(b, "knight", 4, 10); // on the enemy's own half
    expect(threatOnHalf(b, "player")).toBeNull();
    const h = new BattleHelper();
    expect(ask(h, b, 0, 300)).toEqual([]);
    expect(h.plan).toBeNull();
    enemyAt(b, "knight", 4, RIVER_Y + 3);
    expect(threatOnHalf(b, "player")?.y).toBe(RIVER_Y + 3);
    expect(onHalf("player", RIVER_Y)).toBe(false);
    expect(onHalf("player", RIVER_Y + 0.1)).toBe(true);
  });

  it("picks the enemy deepest into the child's half", () => {
    const b = fresh();
    enemyAt(b, "knight", 4, RIVER_Y + 2);
    enemyAt(b, "valkyrie", 14, RIVER_Y + 6);
    expect(threatOnHalf(b, "player")?.cardId).toBe("valkyrie");
  });

  it("only after the child has not played for 2 seconds of battle time", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    h.childPlayed(100);
    // Before 2 s have passed since the child's play: no card is even shown.
    ask(h, b, 100, 100 + HELPER_IDLE_STEPS - 1);
    expect(h.plan).toBeNull();
    // At 2 s it chooses, and shows the card for a second before it plays.
    expect(ask(h, b, 100 + HELPER_IDLE_STEPS, 100 + HELPER_IDLE_STEPS)).toEqual([]);
    expect(h.plan).toMatchObject({ card: "knight", from: 100 + HELPER_IDLE_STEPS, at: 100 + HELPER_IDLE_STEPS + HELPER_LEAD_STEPS });
    const moves = ask(h, b, 100 + HELPER_IDLE_STEPS + 1, 100 + HELPER_IDLE_STEPS + HELPER_LEAD_STEPS);
    expect(moves.map((m) => [m.step, m.card])).toEqual([[100 + HELPER_IDLE_STEPS + HELPER_LEAD_STEPS, "knight"]]);
  });

  it("the battle's start counts as the child's last play", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS - 1);
    expect(h.plan).toBeNull();
    ask(h, b, HELPER_IDLE_STEPS, HELPER_IDLE_STEPS);
    expect(h.preview).toBe("knight");
  });

  it("steps back the moment the child plays: the card it showed is put away", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS + 10);
    expect(h.preview).toBe("knight");
    h.childPlayed(HELPER_IDLE_STEPS + 11);
    expect(h.preview).toBeNull();
    // Nothing for another 2 s.
    expect(ask(h, b, HELPER_IDLE_STEPS + 11, HELPER_IDLE_STEPS * 2 + 10)).toEqual([]);
    expect(h.plan).toBeNull();
  });

  it("does not step in where the child's own troops already defend", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    expect(alreadyDefended(b, "player", threat)).toBe(false);
    spawnUnits(b, "player", "valkyrie", 4, RIVER_Y + 6.5);
    expect(alreadyDefended(b, "player", threat)).toBe(true);
    const h = new BattleHelper();
    expect(ask(h, b, 0, 300)).toEqual([]);
  });

  it("rests 2 seconds after each of its plays, and never plays once the battle is over", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    enemyAt(b, "knight", 14, RIVER_Y + 4);
    const h = new BattleHelper();
    const first = ask(h, b, 0, HELPER_IDLE_STEPS + HELPER_LEAD_STEPS);
    expect(first).toHaveLength(1);
    const at = first[0].step;
    sparks(b, 10);
    // Its own troop now stands by the first knight; the second is still free, and next.
    ask(h, b, at + 1, at + HELPER_REST_STEPS - 1);
    expect(h.plan).toBeNull();
    ask(h, b, at + HELPER_REST_STEPS, at + HELPER_REST_STEPS);
    expect(h.plan).not.toBeNull();
    b.result = { winner: "player", playerCrowns: 3, enemyCrowns: 0 };
    expect(ask(h, b, at + HELPER_REST_STEPS + 1, at + HELPER_REST_STEPS + 200)).toEqual([]);
    expect(h.plan).toBeNull();
  });
});

describe("which card it plays", () => {
  it("the cheapest card in the hand that can fight the enemy, first in the hand on a tie; never a spell or a tower-only troop", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    // Hand: knight 3, archers 3, giant 5 (towers only), fireball (a spell).
    expect(chooseHelperCard(b, "player", threat, FREE_HAND)).toBe("knight");
  });

  it("against a flyer, only a card that hits flyers", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "minions", 9, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    expect(threat.flying).toBe(true);
    expect(chooseHelperCard(b, "player", threat, FREE_HAND)).toBe("archers");
  });

  it("nothing it can afford or nothing that fits: it shows nothing and plays nothing", () => {
    const b = fresh();
    sparks(b, 2);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    expect(ask(h, b, 0, 200)).toEqual([]);
    expect(h.plan).toBeNull();
    const air = createBattle(["giant", "fireball", "arrows", "knight", "musketeer", "mini-pekka", "baby-dragon", "archers"], FOE);
    sparks(air, 10);
    enemyAt(air, "minions", 9, RIVER_Y + 4);
    // Giant (towers only), fireball and arrows (spells), knight (cannot hit flyers).
    expect(chooseHelperCard(air, "player", threatOnHalf(air, "player")!, FREE_HAND)).toBeNull();
  });

  it("drops it between the enemy and the child's towers, on the child's half, where the rules allow", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    const spot = helperSpot(b, "player", "knight", threat)!;
    expect(spot.x).toBe(4);
    expect(spot.y).toBeCloseTo(RIVER_Y + 4 + 2.5);
    expect(checkDeploy(b, "player", "knight", spot.x, spot.y)).toBe("ok");
    expect(onHalf("player", spot.y)).toBe(true);
  });
});

describe("it never takes the card the child is touching", () => {
  it("chooses another card when the child holds the one it would have played", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    expect(chooseHelperCard(b, "player", threat, { card: "knight", pressing: false })).toBe("archers");
  });

  // Round 10 review: a child who picked up the card the Helper showed saw the
  // sign jump to another card within 250 ms, and was led from card to card.
  it("puts the card it was showing away as soon as the child picks it up, and rests 2 seconds so the child plays first", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS + 20);
    expect(h.preview).toBe("knight");
    const touch: HelperTouch = { card: "knight", pressing: false };
    const t = HELPER_IDLE_STEPS + 21;
    expect(h.beforeStep(b, t, touch)).toBeNull();
    expect(h.preview).toBeNull();
    // Nothing else is shown or played for its whole rest while the child holds the knight.
    const shown = new Set<string>();
    for (let s = t + 1; s < t + HELPER_REST_STEPS; s++) {
      expect(h.beforeStep(b, s, touch)).toBeNull();
      if (h.preview) shown.add(h.preview);
    }
    expect([...shown]).toEqual([]);
    // The rest over and the child still holding it: another card, shown a full second, never the knight.
    const after = t + HELPER_REST_STEPS;
    const moves = ask(h, b, after, after + HELPER_LEAD_STEPS, touch);
    expect(moves.map((m) => m.card)).toEqual(["archers"]);
    expect(moves[0].step).toBe(after + HELPER_LEAD_STEPS);
    expect(sideState(b, "player").hand.cards).toContain("knight");
  });

  it("touching another card than the one it shows changes nothing: it plays its card a second after it chose it", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS);
    const due = h.plan!.at;
    expect(h.preview).toBe("knight");
    const moves = ask(h, b, HELPER_IDLE_STEPS + 1, due, { card: "giant", pressing: false });
    expect(moves.map((m) => [m.card, m.step])).toEqual([["knight", due]]);
  });

  it("waits while a finger is down on a card, and plays only once it lifts", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS);
    const due = h.plan!.at;
    const pressing: HelperTouch = { card: "giant", pressing: true };
    expect(ask(h, b, HELPER_IDLE_STEPS + 1, due + 90, pressing)).toEqual([]);
    expect(h.preview).toBe("knight"); // still shown while it waits
    const moves = ask(h, b, due + 91, due + 91);
    expect(moves.map((m) => m.card)).toEqual(["knight"]);
  });

  it("never in any of the random touches over a whole battle (one every 0.2 s)", () => {
    const rng = seededRng(55);
    const r = soloRun({ battle: fresh(), bot: createBot(7, tierProfile("normal")) });
    const h = new BattleHelper();
    let touch: HelperTouch = FREE_HAND;
    let plays = 0;
    let checks = 0;
    r.before = (run) => {
      if (run.steps % 6 === 0) {
        const hand = sideState(run.battle, "player").hand.cards;
        touch = rng() < 0.6 ? { card: hand[Math.floor(rng() * hand.length)], pressing: rng() < 0.3 } : FREE_HAND;
        checks++;
      }
      const m = h.beforeStep(run.battle, run.steps, touch);
      if (!m) return;
      expect(m.card).not.toBe(touch.card);
      expect(touch.pressing).toBe(false);
      expect(deployCard(run.battle, "player", m.card, m.x, m.y)).toBe(true);
      plays++;
    };
    runToEnd(r);
    expect(checks).toBeGreaterThan(800);
    expect(plays).toBeGreaterThan(3);
  });
});

describe("it shares the child's hand and Sparks", () => {
  it("its play spends the child's Sparks and turns the child's hand like a tap", () => {
    const b = fresh();
    sparks(b, 7);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    const [m] = ask(h, b, 0, HELPER_IDLE_STEPS + HELPER_LEAD_STEPS);
    expect(m.card).toBe("knight");
    expect(sideState(b, "player").elixir.amount).toBeCloseTo(4);
    expect(sideState(b, "player").hand.cards).toEqual(["musketeer", "archers", "giant", "fireball"]);
    expect(sideState(b, "player").hand.queue.at(-1)).toBe("knight");
    expect(b.player.stats.elixirSpent).toBe(3);
  });

  it("keeps the Sparks the card the child holds needs", () => {
    const b = fresh();
    sparks(b, 7);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const threat = threatOnHalf(b, "player")!;
    // Holding the giant (5): 2 Sparks are left for the Helper, too few for a 3.
    const holdGiant: HelperTouch = { card: "giant", pressing: false };
    expect(sparksForHelper(b, "player", holdGiant)).toBeCloseTo(2);
    expect(chooseHelperCard(b, "player", threat, holdGiant)).toBeNull();
    sparks(b, 8);
    expect(chooseHelperCard(b, "player", threat, holdGiant)).toBe("knight");
    const h = new BattleHelper();
    sparks(b, 7);
    expect(ask(h, b, 0, 200, holdGiant)).toEqual([]);
  });

  it("puts its card away if the child spends the Sparks while it is showing", () => {
    const b = fresh();
    sparks(b, 4);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS);
    expect(h.preview).toBe("knight");
    sparks(b, 1);
    expect(ask(h, b, HELPER_IDLE_STEPS + 1, HELPER_IDLE_STEPS + HELPER_LEAD_STEPS + 5)).toEqual([]);
    expect(h.preview).toBeNull();
  });
});

describe("the one-second preview", () => {
  it("shows the card it will play for HELPER_LEAD_STEPS (one second) before it plays it", () => {
    expect(HELPER_LEAD_STEPS * SIM_DT).toBeCloseTo(1);
    expect(HELPER_IDLE_STEPS * SIM_DT).toBeCloseTo(2);
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    const seen: (CardId | null)[] = [];
    let played: number | null = null;
    for (let s = 0; s <= HELPER_IDLE_STEPS + HELPER_LEAD_STEPS; s++) {
      const m = h.beforeStep(b, s);
      if (m) played = s;
      else seen.push(h.preview);
    }
    const shown = seen.filter((c) => c === "knight").length;
    expect(shown).toBe(HELPER_LEAD_STEPS);
    expect(played).toBe(HELPER_IDLE_STEPS + HELPER_LEAD_STEPS);
  });

  it("its progress runs from 0 to 1 over the second", () => {
    const b = fresh();
    sparks(b, 10);
    enemyAt(b, "knight", 4, RIVER_Y + 4);
    const h = new BattleHelper();
    ask(h, b, 0, HELPER_IDLE_STEPS);
    expect(h.previewProgress(HELPER_IDLE_STEPS)).toBe(0);
    expect(h.previewProgress(HELPER_IDLE_STEPS + HELPER_LEAD_STEPS / 2)).toBeCloseTo(0.5);
    expect(h.previewProgress(HELPER_IDLE_STEPS + HELPER_LEAD_STEPS)).toBe(1);
  });
});

// ---- Watch again: a helped battle plays back exactly ----------------------------------

/**
 * A stand-in for a young child: plays an attacker now and then (and long
 * gaps between), never defends; taped as main.ts tapes a tap, and told to
 * the Helper. The Helper's plays go through the same deployCard and the
 * same rec.deploy, before the same sim step.
 */
function youngChild(seed: number, h: BattleHelper, touchAt?: (step: number) => HelperTouch): (r: SoloRun) => void {
  const rng = seededRng(seed);
  let wait = 200;
  return (r) => {
    const b = r.battle;
    if (b.result) return;
    if (--wait <= 0) {
      wait = 240 + Math.floor(rng() * 240);
      const me = sideState(b, "player");
      const ready = me.hand.cards.filter((id) => {
        const eff = effectiveCard(b, "player", id);
        return eff !== null && eff.card.kind !== "spell" && eff.cost <= me.elixir.amount;
      });
      if (ready.length > 0) {
        const id = ready[Math.floor(rng() * ready.length)];
        const x = rng() < 0.5 ? 3.5 : 14.5;
        if (deployCard(b, "player", id, x, RIVER_Y + 2)) {
          r.rec?.deploy(r.steps, "player", id, x, RIVER_Y + 2);
          h.childPlayed(r.steps);
        }
      }
    }
    const m = h.beforeStep(b, r.steps, touchAt?.(r.steps) ?? FREE_HAND);
    if (m && deployCard(b, "player", m.card, m.x, m.y)) r.rec?.deploy(r.steps, "player", m.card, m.x, m.y);
  };
}

function setupOf(decks: [CardId[], CardId[]]): TapeSetup {
  return { decks, levels: [{}, {}], elixirRate: 1, towers: ["princess", "princess"], abilities: [null, null] };
}

describe("Watch again: the Helper's plays are on the tape like the child's", () => {
  for (const [name, seed, tier] of [
    ["a trophy battle against Steady", 1, "easy"],
    ["a trophy battle against Fair", 2, "normal"],
    ["an Adventure-like battle against Friendly", 3, "rookie"],
  ] as const) {
    it(`${name}: played with the Helper, taped, and played back to the same end`, () => {
      const setup = setupOf([DECK.slice(), FOE.slice()]);
      const h = new BattleHelper();
      const rec = new TapeRecorder({ kind: "ladder", arena: "a1", setup });
      const r = soloRun({ battle: battleFromSetup(setup), bot: createBot(seed, tierProfile(tier)), rec });
      r.before = youngChild(seed * 31, h, (s) => (s % 400 < 40 ? { card: sideState(r.battle, "player").hand.cards[0], pressing: s % 400 < 10 } : FREE_HAND));
      runToEnd(r);
      expect(r.battle.result).not.toBeNull();
      expect(h.plays).toBeGreaterThan(2);
      const tape = rec.finish(r.battle, r.steps);
      // The child's and the Helper's plays are all bottom-side moves before a step: nothing marks which was whose.
      expect(tape.moves.filter((m) => m[1] === 0).every((m) => m[0] % 2 === 0)).toBe(true);
      const back = playTape(tape);
      expect(back.refused).toBe(0);
      expect(back.matched).toBe(true);
      expect(back.battle.result).toEqual(r.battle.result);
      expect(stateChecksum(back.battle)).toBe(tape.end.sum);
    });
  }

  it("the same battle and the same touches give the same Helper plays (no randomness of its own)", () => {
    const run = () => {
      const setup = setupOf([DECK.slice(), FOE.slice()]);
      const h = new BattleHelper();
      const rec = new TapeRecorder({ kind: "ladder", arena: "a1", setup });
      const r = soloRun({ battle: battleFromSetup(setup), bot: createBot(9, tierProfile("easy")), rec });
      r.before = youngChild(99, h);
      runToEnd(r);
      return rec.finish(r.battle, r.steps);
    };
    expect(run()).toEqual(run());
  });
});

describe("the Helper is one more source of moves, not a rule", () => {
  it("a battle where it never steps in is step for step the battle without it", () => {
    const a = fresh();
    const b2 = fresh();
    const h = new BattleHelper();
    for (let s = 0; s < 600; s++) {
      // No enemy ever crosses in the first 20 s here (no computer plays).
      expect(h.beforeStep(b2, s)).toBeNull();
      tick(a, SIM_DT);
      tick(b2, SIM_DT);
    }
    expect(stateChecksum(b2)).toBe(stateChecksum(a));
  });
});
