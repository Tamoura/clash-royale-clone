/**
 * Deck links (S21): the game's own address with ?deck=CODE, for the deck
 * code's QR code. Reading one is as forgiving as typing the code, and
 * anything that is not a real deck reads as nothing.
 */
import { describe, expect, it } from "vitest";
import { DECK, isDeckable, type CardId } from "../game/cards";
import { encodeDeck } from "./deckCode";
import { DECK_PARAM, deckFromSearch, deckLinkFor, withoutDeckParam } from "./deckLink";

const DECK8: CardId[] = ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"];
const code = (cards: CardId[]): string => {
  const r = encodeDeck(cards);
  if (!r.ok) throw new Error(r.error);
  return r.code;
};

describe("deck links", () => {
  it("are the game's own address with the code, under any base path", () => {
    const c = code(DECK8);
    expect(deckLinkFor(c, "https://example.github.io", "/banner-lanes-games/")).toBe(`https://example.github.io/banner-lanes-games/?${DECK_PARAM}=${c}`);
    expect(deckLinkFor(c, "http://192.168.1.20:5173", "/")).toBe(`http://192.168.1.20:5173/?deck=${c}`);
  });

  it("read back to the same cards in the same hand order", () => {
    const c = code(DECK8);
    const url = new URL(deckLinkFor(c, "https://x.example", "/"));
    expect(deckFromSearch(url.search)).toEqual({ cards: DECK8, code: c });
  });

  it("round-trip for many decks", () => {
    const pool = DECK.filter((id) => isDeckable(id) && id !== "champion");
    for (let i = 0; i < 50; i++) {
      const cards = Array.from({ length: 8 }, (_, k) => pool[(i * 7 + k * 5) % pool.length]);
      if (new Set(cards).size !== 8) continue;
      const enc = encodeDeck(cards);
      if (!enc.ok) continue;
      expect(deckFromSearch(new URL(deckLinkFor(enc.code, "https://x.example", "/")).search)?.cards).toEqual(cards);
    }
  });

  it("are as forgiving as a typed code: lower case, no dashes, Arabic digits", () => {
    const c = code(DECK8);
    expect(deckFromSearch(`?deck=${c.toLowerCase()}`)?.cards).toEqual(DECK8);
    expect(deckFromSearch(`?deck=${c.replace(/-/g, "")}`)?.cards).toEqual(DECK8);
    const arabic = c.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
    expect(deckFromSearch(`?deck=${encodeURIComponent(arabic)}`)?.cards).toEqual(DECK8);
    expect(deckFromSearch(`?join=LION498&deck=${c}`)?.cards).toEqual(DECK8);
  });

  it("anything that is not a real deck reads as nothing", () => {
    const c = code(DECK8);
    const typo = c.slice(0, 5) + (c[5] === "A" ? "B" : "A") + c.slice(6);
    for (const bad of ["", "?deck=", "?deck=HELLO", `?deck=${typo}`, "?deck=<script>", `?deck=${c}%22`, `?deck=${"A".repeat(60)}`, "?other=1"]) {
      expect(deckFromSearch(bad), bad).toBeNull();
    }
  });

  it("leave the address bar without the deck, keeping everything else", () => {
    expect(withoutDeckParam("/", "?deck=ABCD-EFGH-JKMN", "")).toBe("/");
    expect(withoutDeckParam("/game/", "?quality=low&deck=ABCD&x=1", "#top")).toBe("/game/?quality=low&x=1#top");
  });
});
