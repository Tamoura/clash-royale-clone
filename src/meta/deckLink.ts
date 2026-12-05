/**
 * Deck links (S21): a link that opens the game with a friend's deck, for the
 * deck code's QR code. The other tablet's own camera app reads the QR and
 * opens the link; the game then shows the deck and asks before using it
 * (ui/deckLinkWire.ts). Nothing is fetched and nothing is sent anywhere: the
 * deck is the code in the link (meta/deckCode.ts), and the link is just the
 * game's own address with ?deck=K7Q2-M9XA-3FB1.
 *
 * Typing or pasting a deck code in the deck editor (Enter code) works as
 * before.
 */
import type { CardId } from "../game/cards";
import { parseDeckCode } from "./deckCode";

/** The page parameter that carries a shared deck. */
export const DECK_PARAM = "deck";

/** The link to the game at `origin` + `base` that opens with this deck code. */
export function deckLinkFor(code: string, origin: string, base: string): string {
  const url = new URL(`${origin}${base.startsWith("/") ? base : `/${base}`}`);
  url.searchParams.set(DECK_PARAM, code);
  return url.toString();
}

/**
 * The deck a page address carries (?deck=…), or null: none, too long, with
 * markup or script characters, or not a real deck code (a typo, a newer
 * game's code, cards this game lacks). Cards come back in hand order.
 */
export function deckFromSearch(search: string): { cards: CardId[]; code: string } | null {
  let raw: string | null;
  try {
    raw = new URLSearchParams(search).get(DECK_PARAM);
  } catch {
    return null;
  }
  if (raw === null || raw.length > 40 || /[<>"'`&\\/=;(){}]/.test(raw)) return null;
  const r = parseDeckCode(raw);
  return r.ok ? { cards: r.cards, code: r.code } : null;
}

/** The address without its deck parameter (so a reload does not ask again). */
export function withoutDeckParam(pathname: string, search: string, hash: string): string {
  const params = new URLSearchParams(search);
  params.delete(DECK_PARAM);
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ""}${hash}`;
}
