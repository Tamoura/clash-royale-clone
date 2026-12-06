/**
 * Watch again (S43) for round 9's own battles: which of them a tape can
 * rebuild exactly, and the tape setup that does. A tape holds a battle's
 * start and both sides' moves; anything else that changes a battle while
 * it is played (marching troops, a goal that ends it, a King weakened after
 * the start) is not on it, so such a battle is never kept: Watch again
 * never shows a battle that would play out differently.
 *
 * - Four Banners (S41): always. Two decks, plain rules; the computer's
 *   moves are on the tape. main.ts tapes it like any special battle.
 * - Adventure Trail (S38): a battle against its computer with no marching
 *   troops and a full King (most of the trail: special decks, faster
 *   Sparks, other towers, the King's power, Mirror Match, Gatekeepers).
 *   trailTapeSetup below. Not kept: its puzzle battles, its battles with
 *   marching troops, and those with a weaker enemy King.
 * - Attack puzzles (S39): never. The goal checker (src/meta/goals.ts) ends
 *   a try outside the battle rules, and the puzzle's King starts weaker.
 * - Family turns and Teach a grown-up (S42): never. They count for nobody,
 *   and a guest's turn touches no child's replays.
 */
import type { ChampionDef } from "../game/customcard";
import type { CardId } from "../game/cards";
import { trailChallenge, type TrailSetup } from "./adventureRun";
import type { TapeSetup } from "./tape";

/** The tape setup that rebuilds a trail battle exactly, or null when it cannot be kept. */
export function trailTapeSetup(s: TrailSetup, champion?: ChampionDef): TapeSetup | null {
  if (s.battle.puzzle || s.profile === null) return null;
  if (trailChallenge(s).waves.length > 0) return null;
  if (s.enemyKingHp !== null) return null;
  const decks: [CardId[], CardId[]] = [[...s.myDeck], [...s.foeDeck]];
  return {
    decks,
    levels: [{}, {}],
    elixirRate: s.elixirRate,
    towers: [s.towers.player, s.towers.enemy],
    abilities: [s.abilities.player, s.abilities.enemy],
    ...(champion && decks.some((d) => d.includes("champion")) ? { champion } : {}),
  };
}
