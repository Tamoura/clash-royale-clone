import { describe, expect, it } from "vitest";
import { CARDS, DECK, DEFAULT_DECK, getCard, type CardId } from "../game/cards";
import { isValidDeck } from "../game/battle";
import { MIX_MAX_BUILDINGS, MIX_MAX_SPELLS, PARTY_IDS, metCards, mixedDeck, partyFeature, partyGameMode } from "./party";

const kinds = (deck: CardId[]) => deck.map((id) => getCard(id).kind);
const count = (deck: CardId[], kind: string) => kinds(deck).filter((k) => k === kind).length;

describe("the Mixed-up deck is made only of cards the child has met", () => {
  it("met means the collection: real cards, once each, never the Studio champion", () => {
    expect(metCards(["knight", "knight", "champion", "nope" as CardId, "zap"])).toEqual(["knight", "zap"]);
  });

  it("takes eight different cards, all from the collection", () => {
    const owned = DECK.filter((id) => id !== "champion").slice(0, 20);
    for (let seed = 1; seed <= 200; seed++) {
      const deck = mixedDeck(owned, seed);
      expect(isValidDeck(deck), `seed ${seed}`).toBe(true);
      for (const id of deck) expect(owned).toContain(id);
    }
  });

  it("the starter collection gives the starter cards back, mixed up", () => {
    const deck = mixedDeck(DEFAULT_DECK, 7);
    expect([...deck].sort()).toEqual([...DEFAULT_DECK].sort());
  });

  it("keeps to two spells and one building while troops can take their place", () => {
    const all = DECK.filter((id) => id !== "champion" && id in CARDS);
    for (let seed = 1; seed <= 300; seed++) {
      const deck = mixedDeck(all, seed);
      expect(count(deck, "spell"), `seed ${seed}`).toBeLessThanOrEqual(MIX_MAX_SPELLS);
      expect(count(deck, "building"), `seed ${seed}`).toBeLessThanOrEqual(MIX_MAX_BUILDINGS);
      expect(count(deck, "troop")).toBeGreaterThanOrEqual(5);
    }
  });

  it("a collection short of troops still makes a full deck from what it has", () => {
    const spells = DECK.filter((id) => getCard(id).kind === "spell");
    const buildings = DECK.filter((id) => getCard(id).kind === "building");
    const troops = DECK.filter((id) => getCard(id).kind === "troop" && id !== "champion").slice(0, 2);
    const owned = [...spells.slice(0, 4), ...buildings.slice(0, 3), ...troops];
    const deck = mixedDeck(owned, 3);
    expect(isValidDeck(deck)).toBe(true);
    for (const id of deck) expect(owned).toContain(id);
  });

  it("the same seed mixes the same deck, another seed usually another", () => {
    const owned = DECK.filter((id) => id !== "champion");
    expect(mixedDeck(owned, 42)).toEqual(mixedDeck(owned, 42));
    const decks = new Set(Array.from({ length: 20 }, (_, i) => mixedDeck(owned, i + 1).join(",")));
    expect(decks.size).toBeGreaterThan(15);
  });

  it("fewer than eight met cards fills from the starter deck the tutorial taught", () => {
    const deck = mixedDeck(["knight", "zap"], 1);
    expect(isValidDeck(deck)).toBe(true);
    expect(deck).toContain("knight");
    expect(deck).toContain("zap");
    for (const id of deck) expect(["knight", "zap", ...DEFAULT_DECK]).toContain(id);
  });
});

describe("the party list", () => {
  it("lists every fun mode once: Triple, the Big Finish, Mega, Mirror, Crazy, Draft and the Mixed-up deck", () => {
    expect([...PARTY_IDS]).toEqual(["triple", "finale", "mega", "mirror", "crazy", "draft", "mixed"]);
  });

  it("the Big Finish (round 11) is open from the start and plays the saved deck with a triple last minute", () => {
    expect(partyFeature("finale")).toBeNull();
    expect(partyGameMode("finale")).toMatchObject({ id: "finale", elixirRate: 1, mirror: false, finale: true });
  });

  it("each mode waits for the same unlock as everywhere else; the Mixed-up deck is open from the start", () => {
    expect(partyFeature("triple")).toBe("triple");
    expect(partyFeature("mirror")).toBe("mirror");
    expect(partyFeature("draft")).toBe("draft");
    expect(partyFeature("mixed")).toBeNull();
  });

  it("Mirror here is the game mode (both sides get one random deck), not the Mirror card", () => {
    const m = partyGameMode("mirror");
    expect(m?.id).toBe("mirror");
    expect(m?.mirror).toBe(true);
  });

  it("the Mixed-up deck plays Normal Sparks; Draft has its own screen", () => {
    expect(partyGameMode("mixed")?.id).toBe("classic");
    expect(partyGameMode("draft")).toBeNull();
    expect(partyGameMode("triple")?.elixirRate).toBe(3);
    expect(partyGameMode("mega")?.elixirRate).toBe(7);
  });
});
