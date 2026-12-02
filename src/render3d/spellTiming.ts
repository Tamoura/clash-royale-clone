/**
 * How long a spell's picture takes to land after its cast. Drawing only:
 * the battle applies a Fireball's, Arrows' and Zap's damage on the tick
 * they are cast (and the Comet's when it lands), so the damage number, the
 * health-bar drop, the hit flash and the sound all come at the cast. The
 * pictures that travel (the falling fireball, the arrow volley) are kept
 * this short so they land almost as those show.
 *
 * No Three.js here: the sound engine reads it too.
 */
import type { CardId } from "../game/cards";

/** Seconds the fireball takes to fall before it bursts (it was 0.32). */
export const FIREBALL_FALL = 0.13;
/** Seconds one arrow of the volley flies, give or take 8% (it was 0.55). */
export const ARROW_FLIGHT = 0.13;
/** Seconds between two arrows of the volley leaving (it was 0.022). */
export const ARROW_STAGGER = 0.006;
/** The longest any travelling spell picture may take to land. */
export const SPELL_LAND_MAX = 0.15;

/**
 * Seconds from a spell's cast until its picture lands (0: it lands where and
 * when it is cast). The Comet is not here: the battle itself delays its
 * blast, and the picture follows the battle's 'spell-land'.
 */
export function spellLandDelay(cardId: CardId): number {
  if (cardId === "fireball") return FIREBALL_FALL;
  if (cardId === "arrows") return ARROW_FLIGHT;
  return 0;
}
