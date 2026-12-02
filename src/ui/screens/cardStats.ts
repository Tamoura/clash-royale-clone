/**
 * Card info told in pictures: each stat gets a picture, a five-step bar
 * that compares the card with the other cards of its kind (troops with
 * troops, buildings with buildings, spells with spells), and the exact
 * number in small type underneath. Also the deck's pace: a slow, medium or
 * fast picture for the deck's average Sparks cost.
 *
 * Pure: no DOM. cardInfo.ts and home.ts draw what these return.
 */
import { DECK, getCard, type CardId } from "../../game/cards";
import { cardStatsAtLevel, type CardLevelStats, type CardTargets } from "../../render/cardinfo";
import type { IconName } from "../icons";

export type StatKey = "hp" | "damage" | "speed" | "range";

/** Steps on a stat bar. */
export const STAT_STEPS = 5;

type Kind = CardLevelStats["kind"];

/** A stat's raw value for comparing, or null when the card has none. */
function statValue(s: CardLevelStats, key: StatKey): number | null {
  switch (key) {
    case "hp":
      return s.hp;
    case "damage":
      return s.damage;
    case "speed":
      return s.tilesPerSec;
    case "range":
      return s.range;
  }
}

// Level-1 values of every card, by kind and stat, sorted. The Studio
// champion is the player's own design, so it is measured but not a peer.
let peers: Map<string, number[]> | null = null;
function peerValues(kind: Kind, key: StatKey): number[] {
  if (!peers) {
    peers = new Map();
    for (const id of DECK) {
      if (id === "champion") continue;
      const s = cardStatsAtLevel(id, 1);
      for (const k of ["hp", "damage", "speed", "range"] as StatKey[]) {
        const v = statValue(s, k);
        if (v === null) continue;
        const list = peers.get(`${s.kind}|${k}`) ?? [];
        list.push(v);
        peers.set(`${s.kind}|${k}`, list);
      }
    }
    for (const list of peers.values()) list.sort((a, b) => a - b);
  }
  return peers.get(`${kind}|${key}`) ?? [];
}

/**
 * Speed has three words, and its bar shows them the same way on every card:
 * slow 1, medium 3, fast 5 (counting the cards below put slow and medium
 * both on 1, as so many troops are slow).
 */
export const SPEED_STEP: Readonly<Record<NonNullable<CardLevelStats["speed"]>, number>> = Object.freeze({ slow: 1, medium: 3, fast: 5 });

/**
 * How the card's stat compares with its kind at level 1: 1 (among the
 * lowest) to 5 (among the highest). It counts how many cards of the kind
 * are lower, so cards that tie (every close-up fighter's range) share a
 * step. Speed follows its word (SPEED_STEP). null: the card has no such stat.
 */
export function statStep(id: CardId, key: StatKey): number | null {
  const s = cardStatsAtLevel(id, 1);
  const v = statValue(s, key);
  if (v === null) return null;
  if (key === "speed" && s.speed) return SPEED_STEP[s.speed];
  const list = peerValues(s.kind, key);
  if (list.length === 0) return null;
  const below = list.filter((x) => x < v).length;
  return Math.min(STAT_STEPS, Math.max(1, 1 + Math.floor((STAT_STEPS * below) / list.length)));
}

/** What the "Targets" picture shows: who the card can hit. */
export const TARGET_ICONS: Readonly<Record<CardTargets, readonly IconName[]>> = Object.freeze({
  ground: ["feet"],
  "air-ground": ["wing", "feet"],
  buildings: ["tower"],
  area: ["burst"],
});

/** Which stat pictures a card shows, in order. Targets is its own row. */
export function statKeysFor(id: CardId): StatKey[] {
  const s = cardStatsAtLevel(id, 1);
  return (["hp", "damage", "speed", "range"] as StatKey[]).filter((k) => statValue(s, k) !== null);
}

/** The picture for each stat: heart, sword, boot, bow (a spell's area: a target). */
export function statIcon(key: StatKey, kind: Kind): IconName {
  if (key === "hp") return "heart";
  if (key === "damage") return "sword";
  if (key === "speed") return "boot";
  return kind === "spell" ? "target" : "bow";
}

// ---- The deck's pace ----------------------------------------------------------

export type DeckPace = "fast" | "medium" | "slow";

/**
 * A deck's pace from its average Sparks cost (one decimal, as shown):
 * up to 3.0 is fast (cheap cards come round again quickly), up to 4.0
 * medium, above that slow (big cards that take a while to afford).
 */
export function deckPace(avg: number): DeckPace {
  const a = Math.round(avg * 10) / 10;
  if (a <= 3) return "fast";
  if (a <= 4) return "medium";
  return "slow";
}

/** The deck's average Sparks cost (0 for an empty deck). */
export function averageCost(deck: readonly CardId[]): number {
  if (deck.length === 0) return 0;
  return deck.reduce((sum, id) => sum + getCard(id).cost, 0) / deck.length;
}

export const PACE_ICON: Readonly<Record<DeckPace, IconName>> = Object.freeze({
  fast: "rabbit",
  medium: "boot",
  slow: "turtle",
});
