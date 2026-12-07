/**
 * The Helper (S55): a second pair of hands on the child's side for the
 * youngest players, in solo battles only, and only once a grown-up has
 * allowed it for this player (meta/helperSettings.ts).
 *
 * It shares the child's hand and Sparks, and it only defends: it plays a
 * card when an enemy troop is on the child's half of the field AND the
 * child has not played for 2 seconds of battle time. Before every play it
 * shows its next card for about a second (HELPER_LEAD_STEPS) with a small
 * helper hand on that card (ui/helperHud.ts), so the child always sees what
 * is coming. It never plays the card the child is touching, dragging or
 * holding for its info, and while the child holds a card it keeps the
 * Sparks that card needs. While a finger is down on a card it waits. When
 * the child picks up the very card it is showing, it puts it away and rests
 * two seconds before it shows another: the child's own play comes first.
 *
 * Nothing here is a battle rule: the Helper is one more source of moves
 * for the child's side, outside src/game. main.ts asks it once before each
 * sim step, at the very point where the child's own taps land, and plays
 * its move through the same path as a tap (deployCard, then the tape), so
 * Watch again plays a helped battle back exactly like any other.
 *
 * Every choice is made from the battle state, the step number and what
 * the child is touching, with no randomness: the same battle and the same
 * touches give the same plays (the tests rely on it).
 */
import { ARENA_HEIGHT, ARENA_WIDTH, RIVER_Y, opposite, type Side } from "../game/arena";
import { checkDeploy, distance, effectiveCard, isBurrowed, sideState, type BattleState, type Entity } from "../game/battle";
import type { CardId } from "../game/cards";
import { SIM_DT } from "./tape";

/** Steps per second of battle time. */
const STEPS_PER_SECOND = Math.round(1 / SIM_DT);
/** The child has not played for this long (2 s of battle time) before the Helper may step in. */
export const HELPER_IDLE_STEPS = 2 * STEPS_PER_SECOND;
/** How far ahead the Helper shows its next card (about a second). */
export const HELPER_LEAD_STEPS = STEPS_PER_SECOND;
/** After one of its plays the Helper rests this long (2 s) before it picks another card. */
export const HELPER_REST_STEPS = 2 * STEPS_PER_SECOND;
/** After a play it could not place, it waits a little before it tries again. */
const RETRY_STEPS = Math.round(STEPS_PER_SECOND / 2);
/** One of the child's own troops this close to the enemy (tiles) is already defending. */
export const DEFENDED_WITHIN = 4;

/** What the child is doing with the hand right now (main.ts reads it from the hand tray). */
export interface HelperTouch {
  /** The card the child picked up, is dragging, or holds for its info; null when the hand is free. */
  card: CardId | null;
  /** A finger (or the mouse button) is down on a hand card: the Helper waits. */
  pressing: boolean;
}

export const FREE_HAND: Readonly<HelperTouch> = Object.freeze({ card: null, pressing: false });

/** The card the Helper means to play, and the step it plays at. */
export interface HelperPlan {
  card: CardId;
  /** The step it was chosen at (the preview starts here). */
  from: number;
  /** The step it plays at, HELPER_LEAD_STEPS later. */
  at: number;
}

/** A move for the child's side: main.ts plays it exactly as it plays a tap. */
export interface HelperMove {
  card: CardId;
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Board y in `side`'s own frame: 0 at its back line, growing toward the river (its own inverse). */
function own(side: Side, y: number): number {
  return side === "enemy" ? y : ARENA_HEIGHT - y;
}

/** Is this point on `side`'s half of the field (past the river's middle line)? */
export function onHalf(side: Side, y: number): boolean {
  return side === "player" ? y > RIVER_Y : y < RIVER_Y;
}

/**
 * The enemy troops on `side`'s half, deepest first (nearest the child's
 * towers). A Digger still under the ground is not seen (nobody can hit it yet).
 */
export function threatsOnHalf(battle: BattleState, side: Side): Entity[] {
  const foe = opposite(side);
  return battle.entities
    .filter((e) => e.side === foe && e.kind === "troop" && e.hp > 0 && !isBurrowed(e) && onHalf(side, e.y))
    .sort((a, b) => own(side, a.y) - own(side, b.y) || a.id - b.id);
}

/** The enemy troop deepest into `side`'s half, or null when none is there. */
export function threatOnHalf(battle: BattleState, side: Side): Entity | null {
  return threatsOnHalf(battle, side)[0] ?? null;
}

/** One of `side`'s own troops or buildings that can hit `threat` is already close to it. */
export function alreadyDefended(battle: BattleState, side: Side, threat: Entity): boolean {
  return battle.entities.some(
    (e) =>
      e.side === side &&
      (e.kind === "troop" || e.kind === "building") &&
      e.hp > 0 &&
      !e.targetsBuildingsOnly &&
      (e.targetsAir || !threat.flying) &&
      e.damage > 0 &&
      distance(e, threat) <= DEFENDED_WITHIN,
  );
}

/** What a card costs `side` now (the Mirror costs what it copies, plus one), or null when it cannot be played. */
function costOf(battle: BattleState, side: Side, id: CardId): number | null {
  return effectiveCard(battle, side, id)?.cost ?? null;
}

/**
 * Can `id` fight `threat`? A troop or a building that hits troops (not one
 * that walks past them to the towers, not the Sparks collector), and one
 * that hits flyers when the threat flies. Spells are never the Helper's.
 */
export function canFight(battle: BattleState, side: Side, id: CardId, threat: Entity): boolean {
  const eff = effectiveCard(battle, side, id);
  if (!eff) return false;
  const c = eff.card;
  if (c.kind === "spell") return false;
  if (c.unit.targetsBuildingsOnly) return false;
  if (c.kind === "building" && c.unit.elixirInterval > 0) return false;
  if (threat.flying && !c.unit.targetsAir) return false;
  return true;
}

/**
 * Sparks the Helper may spend now: all of them, less what the card the
 * child is holding needs (so the child's card can still be played).
 */
export function sparksForHelper(battle: BattleState, side: Side, touch: HelperTouch): number {
  const have = sideState(battle, side).elixir.amount;
  const held = touch.card === null ? 0 : (costOf(battle, side, touch.card) ?? 0);
  return have - held;
}

/**
 * The card the Helper would play against `threat`, or null: of the hand's
 * cards that can fight it, the cheapest it can afford (leaving the Sparks
 * for the most of the child's own attacks), first in the hand on a tie.
 * Never the card the child is touching.
 */
export function chooseHelperCard(battle: BattleState, side: Side, threat: Entity, touch: HelperTouch): CardId | null {
  const budget = sparksForHelper(battle, side, touch);
  let best: { id: CardId; cost: number } | null = null;
  for (const id of sideState(battle, side).hand.cards) {
    if (id === touch.card || !canFight(battle, side, id, threat)) continue;
    const cost = costOf(battle, side, id);
    if (cost === null || cost > budget) continue;
    if (!best || cost < best.cost) best = { id, cost };
  }
  return best?.id ?? null;
}

/**
 * Where the Helper drops `id` against `threat`: in front of the threat,
 * between it and the child's towers (2.5 tiles back from it, on the
 * child's half), a building a little nearer the middle so it pulls the
 * threat in. A few nearby spots are tried if that one is refused; null if
 * none is allowed.
 */
export function helperSpot(battle: BattleState, side: Side, id: CardId, threat: Entity): { x: number; y: number } | null {
  const building = effectiveCard(battle, side, id)?.card.kind === "building";
  const x = building ? clamp(threat.x, 4, ARENA_WIDTH - 4) : clamp(threat.x, 1, ARENA_WIDTH - 1);
  const back = clamp(own(side, threat.y) - 2.5, 3, RIVER_Y - 1.5);
  const tries: [number, number][] = [
    [x, back],
    [x, back - 1.5],
    [clamp(x + (x < ARENA_WIDTH / 2 ? 1.5 : -1.5), 1, ARENA_WIDTH - 1), back],
    [ARENA_WIDTH / 2, clamp(back, 3, RIVER_Y - 3)],
  ];
  for (const [tx, ty] of tries) {
    const y = own(side, ty);
    if (checkDeploy(battle, side, id, tx, y) === "ok") return { x: tx, y };
  }
  return null;
}

/**
 * One battle's Helper. main.ts makes a new one at each start of a battle
 * it is on for, tells it about each of the child's own plays
 * (childPlayed), and asks it before every sim step (beforeStep).
 */
export class BattleHelper {
  /** The step of the child's last own play; the battle's start counts as one. */
  private childAt = 0;
  /** No new card is chosen before this step (a rest after a play). */
  private restUntil = 0;
  /** The card being shown before it is played, or null. */
  plan: HelperPlan | null = null;
  /** The Helper's plays this battle (for the hooks and tests; never shown as a count). */
  plays = 0;

  constructor(readonly side: Side = "player") {}

  /** The child played (a card or the King's power) before step `step`: the Helper steps back. */
  childPlayed(step: number): void {
    this.childAt = step;
    this.plan = null;
  }

  /** The card shown with the helper hand now, or null. */
  get preview(): CardId | null {
    return this.plan?.card ?? null;
  }

  /** How far the preview has run toward its play at `step`, 0 to 1. */
  previewProgress(step: number): number {
    const p = this.plan;
    if (!p) return 0;
    return clamp((step - p.from) / Math.max(1, p.at - p.from), 0, 1);
  }

  /** True while the child has not played for HELPER_IDLE_STEPS. */
  idle(step: number): boolean {
    return step - this.childAt >= HELPER_IDLE_STEPS;
  }

  /**
   * Before sim step `step`: update the plan, and return the move to make
   * now, if any (the caller plays it through deployCard, as a tap). A move
   * is returned only at the end of its preview and only when every rule
   * still holds: an enemy on the child's half that none of the child's
   * troops is fighting yet, the child idle, the card in the hand, not
   * touched and affordable, and no finger down.
   */
  beforeStep(battle: BattleState, step: number, touch: HelperTouch = FREE_HAND): HelperMove | null {
    const side = this.side;
    const threats = battle.result ? [] : threatsOnHalf(battle, side);
    // The deepest enemy nobody of the child's is fighting yet.
    const threat = threats.find((t) => !alreadyDefended(battle, side, t)) ?? null;
    if (!threat || !this.idle(step) || step < this.restUntil) {
      this.plan = null;
      return null;
    }
    const plan = this.plan;
    if (plan && plan.card === touch.card) {
      // The child picked up the very card the Helper was showing: the
      // child's own play comes first. The Helper puts it away and rests its
      // two seconds before it shows another, so a child who follows its sign
      // is never led on from card to card (round 10 review).
      this.plan = null;
      this.restUntil = step + HELPER_REST_STEPS;
      return null;
    }
    if (plan) {
      const inHand = sideState(battle, side).hand.cards.includes(plan.card);
      const cost = costOf(battle, side, plan.card);
      const stillGood =
        inHand &&
        plan.card !== touch.card &&
        cost !== null &&
        cost <= sparksForHelper(battle, side, touch) &&
        canFight(battle, side, plan.card, threat);
      if (!stillGood) this.plan = null;
    }
    if (!this.plan) {
      const card = chooseHelperCard(battle, side, threat, touch);
      if (card) this.plan = { card, from: step, at: step + HELPER_LEAD_STEPS };
      return null;
    }
    const p = this.plan;
    if (step < p.at || touch.pressing) return null;
    const spot = helperSpot(battle, side, p.card, threat);
    this.plan = null;
    if (!spot) {
      this.restUntil = step + RETRY_STEPS;
      return null;
    }
    this.restUntil = step + HELPER_REST_STEPS;
    this.plays++;
    return { card: p.card, x: spot.x, y: spot.y };
  }
}
