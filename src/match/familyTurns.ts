/**
 * Family turns on one tablet (S42): everyone in the family takes one turn
 * against the computer, then the family sees one shared total of crowns
 * and one good moment each. Never a ranking and never a winner: a 6-year-
 * old and a 10-year-old (and a grown-up) are on the same team.
 *
 * Fair turns: every turn plays the SAME deck (no card levels, the way the
 * special battles play), against the SAME computer deck and the same
 * computer seed, in the same arena with the same tower troops and King's
 * abilities. Only the opponent's level is each player's own choice, from
 * the gentle levels (Warm-up to Fair): it is the normal computer opponent
 * at that level, and it plays (match/soloRules.ts botPlays; the test runs
 * every level and counts its cards). A member may also be given a head
 * start (S44, match/twists.ts), chosen on the setup screen and shown on
 * the hand-off card and in the battle: never hidden help.
 *
 * Nothing here is saved and nothing changes anyone's game: no trophies,
 * gold, gifts, quests, Crown Pass, achievements, replays or the automatic
 * opponent level (main.ts settles a family turn the way it settles
 * Sandbox). A reload ends the round.
 */
import type { AbilityId } from "../game/abilities";
import type { BattleState } from "../game/battle";
import type { CardId } from "../game/cards";
import type { TowerTroopId } from "../game/towers";
import { createBot, type BotState } from "../game/bot";
import { PLAYER_CREST_COUNT } from "../meta/players";
import { GAME_MODES, type GameMode } from "./modes";
import { botPlays } from "./soloRules";
import type { TapeSetup } from "./tape";
import { tierProfile, type Tier } from "./difficulty";
import { familyStart, type HeadStart } from "./twists";

/** The levels a family member can pick: the gentle ones, by how they feel (difficulty.ts DIFF_NAMES). */
export const FAMILY_LEVELS: readonly Tier[] = ["practice", "rookie", "easy", "normal"];
/** Where everyone starts: Friendly. */
export const FAMILY_DEFAULT_LEVEL: Tier = "rookie";
/** Up to six take turns (eight badges: the tablet's players' and guests'). */
export const FAMILY_MAX = 6;

export interface FamilyMember {
  /** The badge (ui/playerCrests.ts): a tablet player's own, or a guest's pick. */
  crest: number;
  /** A tablet player (on "Who is playing?"), or a guest without one. */
  guest: boolean;
  tier: Tier;
  /**
   * A head start chosen for this member's turn (S44): more Sparks at the
   * start and a faster bar, shown on the hand-off card and in the battle.
   * Never given by the game on its own. Absent or 0: none.
   */
  headStart?: HeadStart;
}

/** What one turn left behind for the end screen. */
export interface TurnResult {
  crowns: number;
  moment: Moment;
}

/**
 * One good moment of a turn: which kind, and the card it is about
 * (top-card). Never a crown count: side by side in turn order, "the King
 * came down" beside "a brave try" would rank the family. A turn skipped
 * is "rested" (it was not a try at all).
 */
export type Moment = { kind: "held" } | { kind: "top-card"; card: CardId } | { kind: "brave" } | { kind: "rested" };

export interface FamilyRound {
  members: FamilyMember[];
  /** The deck every turn plays (the deck of the player who opened Family turns). */
  deck: CardId[];
  foeDeck: CardId[];
  /** The computer's seed, the same for every turn. */
  seed: number;
  towers: [TowerTroopId, TowerTroopId];
  abilities: [AbilityId | null, AbilityId | null];
  /** The next member to play (members.length: the round is over). */
  turn: number;
  results: (TurnResult | null)[];
}

export function newRound(
  members: readonly FamilyMember[],
  deck: readonly CardId[],
  foeDeck: readonly CardId[],
  seed: number,
  towers: [TowerTroopId, TowerTroopId],
  abilities: [AbilityId | null, AbilityId | null],
): FamilyRound {
  const list = members.slice(0, FAMILY_MAX).map((m) => ({ ...m }));
  return {
    members: list,
    deck: [...deck],
    foeDeck: [...foeDeck],
    seed: seed & 0xffff,
    towers,
    abilities,
    turn: 0,
    results: list.map(() => null),
  };
}

/** What main.ts starts for a member's turn: the same battle for everyone, and their own level. */
export interface TurnPlan {
  /** A normal bot battle (never Sandbox, whatever the saved Battle setup says). */
  kind: "ladder";
  modeId: "classic";
  setup: TapeSetup;
  seed: number;
  tier: Tier;
  member: FamilyMember;
}

export function turnPlan(r: FamilyRound, i: number = r.turn): TurnPlan {
  const member = r.members[i];
  return {
    kind: "ladder",
    modeId: "classic",
    setup: {
      decks: [[...r.deck], [...r.foeDeck]],
      levels: [{}, {}],
      elixirRate: 1,
      towers: [...r.towers],
      abilities: [...r.abilities],
      // This member's head start, if one was chosen for them (S44).
      ...(member.headStart ? { start: familyStart(member.headStart) } : {}),
    },
    seed: r.seed,
    tier: member.tier,
    member,
  };
}

/** What main.ts sets up for a turn, all from its plan (never from the saved Battle setup). */
export interface TurnStart {
  kind: TurnPlan["kind"];
  /** The turn's own ruleset (the party mode main.ts plays it in). */
  mode: GameMode;
  deck: CardId[];
  bot: BotState;
}

export function turnStart(p: TurnPlan): TurnStart {
  const mode = GAME_MODES.find((m) => m.id === p.modeId);
  if (!mode) throw new Error(`[family] no ruleset ${p.modeId}`);
  return { kind: p.kind, mode, deck: [...p.setup.decks[0]], bot: turnBot(p) };
}

/** The computer opponent of a turn: the normal bot at the member's level, from the round's seed. */
export function turnBot(p: Pick<TurnPlan, "seed" | "tier">): BotState {
  return createBot(p.seed, tierProfile(p.tier));
}

/** The opponent of a plan takes its turns (the review's check, in one line main.ts shares). */
export function opponentPlays(p: Pick<TurnPlan, "kind" | "modeId">): boolean {
  return botPlays(p.kind, p.modeId);
}

/** Record how turn `i` went and move on. */
export function noteTurn(r: FamilyRound, i: number, result: TurnResult): FamilyRound {
  const results = r.results.slice();
  results[i] = result;
  return { ...r, results, turn: Math.max(r.turn, i + 1) };
}

/** The family's crowns so far: one shared number. */
export function familyTotal(r: FamilyRound): number {
  return r.results.reduce((n, t) => n + (t?.crowns ?? 0), 0);
}

export function roundOver(r: FamilyRound): boolean {
  return r.turn >= r.members.length;
}

/**
 * One good moment from a finished turn, always a kind one and never about
 * crowns (the family total holds those, for everyone): every tower kept,
 * else the card that did the most damage, else a brave try.
 * `damageByCard` is the battle's own count.
 */
export function goodMoment(b: BattleState, side: "player" | "enemy" = "player"): Moment {
  const me = side === "player" ? b.player : b.enemy;
  const lost = b.entities.filter((e) => e.side === side && (e.kind === "princess-tower" || e.kind === "king-tower")).length < 3;
  const damage = me.stats.damageDealt;
  if (!lost && damage > 0) return { kind: "held" };
  let top: CardId | null = null;
  let best = 0;
  for (const [id, d] of Object.entries(me.stats.damageByCard) as [CardId, number][]) {
    if (d > best) {
      best = d;
      top = id;
    }
  }
  if (top) return { kind: "top-card", card: top };
  return { kind: "brave" };
}

/** Badges free for guests: none a tablet player has, none another guest took. */
export function freeGuestCrests(taken: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < PLAYER_CREST_COUNT; i++) if (!taken.includes(i)) out.push(i);
  return out;
}
