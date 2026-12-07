/**
 * Party modes (S40): every fun mode in one place, always open, no monthly
 * rotation, no reward track and no clock. A party battle is a normal bot
 * battle with one mode (or one deck) for this battle only: it pays what a
 * battle in that mode pays from Battle setup, and the saved Battle setup
 * choice is left as it is, so the Home Battle button still plays the
 * child's own setup.
 *
 * The Mixed-up deck is eight cards the child has already MET: cards in
 * their collection (found in a chest, on the Trophy Trail or at the start).
 * Those are the cards they have seen opened, can read about on the Cards
 * tab, and have a level for. Cards only seen in an enemy's hand are not in
 * it: that list lives on this tablet only (match/foeHelp.ts), and the
 * child has never played them. The Studio champion is left out too (it is
 * the child's own design, not a card to mix).
 */
import { CARDS, DEFAULT_DECK, getCard, type CardId } from "../game/cards";
import { GAME_MODES, type GameMode } from "./modes";
import type { Feature } from "../meta/unlocks";

/** What a party battle plays: one mode, and the deck when it is not the saved one. */
export interface PartyPlay {
  mode: GameMode;
  /** The Mixed-up deck; null plays the saved deck (or Mirror's shared deck). */
  deck: CardId[] | null;
}

/**
 * The party modes in the order the sheet lists them. "mixed" is the
 * Mixed-up deck; "finale" is round 11's Big Finish (triple Sparks in the
 * last minute), open from the start like Triple.
 */
export const PARTY_IDS = ["triple", "finale", "mega", "mirror", "crazy", "draft", "mixed"] as const;
export type PartyId = (typeof PARTY_IDS)[number];

/** The unlock (meta/unlocks.ts) each party mode waits for; null = open from the start. */
export function partyFeature(id: PartyId): Feature | null {
  switch (id) {
    case "triple":
    case "mega":
    case "mirror":
    case "crazy":
    case "draft":
      return id;
    default:
      return null;
  }
}

/** The in-match ruleset of a party mode (Draft has its own screen; the Mixed-up deck plays Normal). */
export function partyGameMode(id: PartyId): GameMode | null {
  if (id === "draft") return null;
  const want = id === "mixed" ? "classic" : id;
  return GAME_MODES.find((m) => m.id === want) ?? null;
}

/** A small seeded generator (mulberry32): the same seed mixes the same deck. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cards the child has met: their collection, real cards only, no champion, each once. */
export function metCards(owned: readonly CardId[]): CardId[] {
  const out: CardId[] = [];
  for (const id of owned) {
    if (id === "champion" || !(id in CARDS) || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

/** At most this many spells and buildings in a Mixed-up deck, so it always has troops to send. */
export const MIX_MAX_SPELLS = 2;
export const MIX_MAX_BUILDINGS = 1;

/**
 * Eight different cards from the ones the child has met, mixed with `seed`:
 * at most two spells and one building while there are troops to take their
 * place. With fewer than eight met cards (not possible from the starter
 * collection on), the starter deck the tutorial taught fills the rest.
 */
export function mixedDeck(owned: readonly CardId[], seed: number): CardId[] {
  const pool = metCards(owned);
  const next = rng(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const deck: CardId[] = [];
  const held: CardId[] = [];
  let spells = 0;
  let buildings = 0;
  for (const id of pool) {
    if (deck.length >= 8) break;
    const kind = getCard(id).kind;
    if (kind === "spell" && spells >= MIX_MAX_SPELLS) {
      held.push(id);
      continue;
    }
    if (kind === "building" && buildings >= MIX_MAX_BUILDINGS) {
      held.push(id);
      continue;
    }
    if (kind === "spell") spells++;
    if (kind === "building") buildings++;
    deck.push(id);
  }
  // Too few troops to keep to the limits: the held cards come back in.
  for (const id of [...held, ...DEFAULT_DECK]) {
    if (deck.length >= 8) break;
    if (!deck.includes(id)) deck.push(id);
  }
  return deck;
}
