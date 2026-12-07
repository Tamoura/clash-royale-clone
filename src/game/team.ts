/**
 * Team play (S44): two players on one side against the computer, "Team up"
 * in Play a friend. Both tablets build this same battle and run it in
 * lockstep (src/net/session.ts), so it must stay deterministic.
 *
 * The fair split: each player has their own hand and their own Sparks
 * (`SideState.mate` is the second player's seat, src/game/battle.ts
 * SeatState); the side's towers, crowns and King's power are shared. A
 * deploy names its seat (deployCard's `seat`), so nobody can spend the
 * other player's Sparks or play their cards, and neither can go first
 * and empty a shared bar. An Elixir Collector pays the player who placed
 * it.
 *
 * Two players with a full bar each have twice the Sparks of one, so the
 * computer plays for two as well, and the game says so: its Sparks fill
 * twice as fast (TEAM_FOE_SPARKS, the side's own pace) and it thinks
 * nearly twice as often (TEAM_FOE_THINK). Measured with two near-random
 * players (pilot.ts) against each level, the team wins about as often as
 * one such player does alone against the same level (team.test.ts; the
 * numbers are in notes/features/team-play.md). Its level is the one the
 * two chose together. When one friend has to go, the other plays on
 * against one player's computer (teamFoeAlone).
 */
import type { Side } from "./arena";
import { createBattle, sideState, type BattleState, type SeatState } from "./battle";
import { createBot, type BotProfile, type BotState } from "./bot";
import type { CardId } from "./cards";
import { createElixir } from "./elixir";
import { createHand } from "./hand";
import type { TowerTroopId } from "./towers";
import type { AbilityId } from "./abilities";

/** The computer's Sparks pace in a team battle: it plays for two. */
export const TEAM_FOE_SPARKS = 2;
/**
 * The computer's time between decisions in a team battle, times its
 * level's. 0.5 (twice as often) made two players win less than one alone
 * at Friendly and Steady; 0.75 made them win far more.
 */
export const TEAM_FOE_THINK = 0.6;

/**
 * The computer's decks in a team battle, at level 1 like every friend game:
 * one is picked from the match seed, the same on both tablets. Plain cards
 * every computer already plays well.
 */
export const TEAM_FOE_DECKS: readonly (readonly CardId[])[] = Object.freeze([
  Object.freeze(["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"] as CardId[]),
  Object.freeze(["valkyrie", "musketeer", "hog-rider", "skeletons", "fireball", "zap", "cannon", "archers"] as CardId[]),
  Object.freeze(["giant", "wizard", "minions", "knight", "arrows", "tombstone", "baby-dragon", "zap"] as CardId[]),
]);

/** The deck the computer plays in a team battle with this seed. */
export function teamFoeDeck(seed: number): CardId[] {
  const i = Math.abs(Math.floor(seed)) % TEAM_FOE_DECKS.length;
  return [...TEAM_FOE_DECKS[i]];
}

/**
 * A computer that plays for two: a level's own profile, thinking nearly
 * twice as often (it has twice the Sparks to spend). Everything else about
 * the level stays: its slips, its reaction time, how it uses spells.
 */
export function teamFoeProfile(level: BotProfile): BotProfile {
  return { ...level, thinkInterval: level.thinkInterval * TEAM_FOE_THINK };
}

/**
 * The teammate has gone for good (they left, their link is gone, or the two
 * tablets fell out of step) and one child plays on: the computer goes back
 * to one player's pace, its Sparks at the battle's own rate and its time
 * between decisions its level's own. Only this tablet plays on from here
 * (nothing is compared with the other tablet any more), so the two never
 * need to agree on when it happens.
 */
export function teamFoeAlone(state: BattleState, bot: BotState, level: BotProfile): void {
  delete state.enemy.sparksRate;
  bot.thinkInterval = level.thinkInterval;
}

/**
 * Give `side` a second player with their own hand (from `deck`) and their
 * own Sparks, starting like the side's first player's (5 Sparks).
 */
export function addTeammate(state: BattleState, side: Side, deck: readonly CardId[]): SeatState {
  const s = sideState(state, side);
  const mate: SeatState = {
    elixir: createElixir(),
    hand: createHand([...deck]),
    stats: { damageDealt: 0, elixirSpent: 0, elixirLeaked: 0, elixirCollected: 0, damageByCard: {} },
    levels: s.levels,
    lastPlayed: null,
  };
  s.mate = mate;
  return mate;
}

/** Whether a battle is a team battle (its player side has a second player). */
export function isTeamBattle(state: BattleState): boolean {
  return state.player.mate !== undefined;
}

export interface TeamBattleSpec {
  /** The room maker's deck (seat 0) and the friend's (seat 1). */
  hostDeck: CardId[];
  guestDeck: CardId[];
  /** The team's tower troop and King's power (the room maker's). */
  tower?: TowerTroopId;
  ability?: AbilityId | null;
  /** The level the two chose (a ladder tier's profile, src/match/difficulty.ts). */
  foe: BotProfile;
  /** The match seed: the computer's deck and its dice. */
  seed: number;
}

/**
 * The team battle both tablets build: the two friends on the player side
 * (seat 0 the room maker, seat 1 the friend), the computer on the enemy
 * side with its double pace, and the computer itself, seeded from the
 * match seed so it makes the same plays on both tablets.
 */
export function createTeamBattle(spec: TeamBattleSpec): { battle: BattleState; bot: BotState } {
  const battle = createBattle(
    spec.hostDeck,
    teamFoeDeck(spec.seed),
    {},
    1,
    { player: spec.tower },
    { player: spec.ability ?? null, enemy: null },
  );
  addTeammate(battle, "player", spec.guestDeck);
  battle.enemy.sparksRate = TEAM_FOE_SPARKS;
  const bot = createBot(spec.seed, { ...teamFoeProfile(spec.foe), side: "enemy" });
  return { battle, bot };
}
