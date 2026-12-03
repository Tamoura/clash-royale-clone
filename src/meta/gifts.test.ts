import { describe, expect, it } from "vitest";
import { ARENAS, cardsAvailableAt } from "./arenas";
import { DEFAULT_DECK, getCard, type CardId } from "../game/cards";
import {
  CARD_DUP_SHARDS,
  CARD_EVERY,
  GIFTS_KEY,
  GIFT_GOLD,
  LOSS_BONUS_GOLD,
  earnGift,
  freshGifts,
  giftShards,
  loadGifts,
  makeGift,
  matchGift,
  newWinDay,
  nextTrailCard,
  payGift,
  readGifts,
  saveGifts,
  takeGift,
  trailGoal,
  type GiftProfile,
  type GiftState,
} from "./gifts";
import { memoryKV } from "./kv";

const DECK = [...DEFAULT_DECK];
/** A player in the second arena (Skeletons, Zap and Cannon are findable there). */
const P: GiftProfile = { trophies: 150, owned: [...DECK], deck: DECK };

describe("gifts: what is inside is decided when a gift is earned", () => {
  it("a gift holds a fixed amount of gold by size", () => {
    expect(GIFT_GOLD).toEqual({ small: 60, big: 120 });
    expect(makeGift(freshGifts(), "small", "win", P).gift.gold).toBe(60);
    expect(makeGift(freshGifts(), "big", "win", P).gift.gold).toBe(120);
  });

  it("the same state and profile always make the same gift: nothing is random", () => {
    const s = { ...freshGifts(), made: 7, steps: 1 };
    expect(makeGift(s, "big", "win", P)).toEqual(makeGift(s, "big", "win", P));
    expect(earnGift(s, "small", "trail", P)).toEqual(earnGift(s, "small", "trail", P));
  });

  it("shards go round the deck in a fixed order; a big gift adds a card from the rest", () => {
    const owned: CardId[] = [...DECK, "zap", "cannon"];
    const p = { trophies: 150, owned, deck: DECK };
    const small = giftShards(0, "small", p);
    expect(Object.keys(small)).toEqual([DECK[0], DECK[1]]);
    const next = giftShards(1, "small", p);
    expect(Object.keys(next)).toEqual([DECK[2], DECK[3]]);
    const big = giftShards(0, "big", p);
    expect(Object.keys(big)).toEqual([DECK[0], DECK[1], "zap"]);
    // A big gift doubles a small gift's shards (common 4 -> 8).
    for (const id of Object.keys(small) as CardId[]) expect(big[id]).toBe(small[id]! * 2);
  });

  it("never puts legendary shards (or the Studio champion) in the round", () => {
    const deck: CardId[] = ["mega-knight", "princess", "knight", "archers", "giant", "musketeer", "fireball", "arrows"];
    const p = { trophies: 3000, owned: [...deck, "champion" as CardId], deck };
    for (let n = 0; n < 12; n++) {
      for (const id of Object.keys(giftShards(n, "big", p)) as CardId[]) {
        expect(getCard(id).rarity, `gift ${n}: ${id}`).not.toBe("legendary");
        expect(id).not.toBe("champion");
      }
    }
  });
});

describe("gifts: the card trail (no odds, no hidden counter)", () => {
  it("the very first gift always brings a card, then every third gift brings the next one", () => {
    let s = freshGifts();
    const cards: (CardId | null)[] = [];
    let owned = [...DECK];
    for (let i = 0; i < 7; i++) {
      const r = makeGift(s, "small", "win", { trophies: 3000, owned, deck: DECK });
      s = r.state;
      cards.push(r.gift.card);
      if (r.gift.card) owned = [...owned, r.gift.card];
    }
    expect(CARD_EVERY).toBe(3);
    expect(cards.map((c) => c !== null)).toEqual([true, false, false, true, false, false, true]);
  });

  it("the trail follows unlock order: the first card the arena opened that is not owned", () => {
    const order = ARENAS.flatMap((a) => a.unlocks);
    const open = new Set(cardsAvailableAt(150));
    const first = order.find((id) => open.has(id) && !DECK.includes(id))!;
    expect(nextTrailCard(freshGifts(), 150, DECK)).toBe(first);
    expect(makeGift(freshGifts(), "small", "win", P).gift.card).toBe(first);
  });

  it("a card already waiting in a saved gift is never promised twice", () => {
    const a = earnGift(freshGifts(), "small", "win", P);
    expect(a.gift.card).not.toBeNull();
    expect(nextTrailCard(a.state, 150, DECK)).not.toBe(a.gift.card);
  });

  it("in Practice Meadow the first gift still brings a card: the first one the next arena opens", () => {
    const g = makeGift(freshGifts(), "small", "win", { trophies: 0, owned: DECK, deck: DECK }).gift;
    expect(g.card).toBe(ARENAS[1].unlocks[0]);
    // Later gifts there wait (the step stays full) until a card can be found.
    let s: GiftState = { ...freshGifts(), made: 5, steps: 2 };
    const r = makeGift(s, "small", "win", { trophies: 0, owned: DECK, deck: DECK });
    expect(r.gift.card).toBeNull();
    expect(r.state.steps).toBe(2);
    s = r.state;
    const reached = makeGift(s, "small", "win", { trophies: 100, owned: DECK, deck: DECK });
    expect(reached.gift.card).toBe(ARENAS[1].unlocks[0]);
    expect(reached.state.steps).toBe(0);
  });

  it("Home's goal says which card comes next and in how many gifts, or the trophies that open it", () => {
    expect(trailGoal(freshGifts(), 150, DECK)).toEqual({ card: nextTrailCard(freshGifts(), 150, DECK), gifts: 1 });
    const s = { ...freshGifts(), made: 4, steps: 1 };
    expect(trailGoal(s, 150, DECK)).toMatchObject({ gifts: 2 });
    // Nothing left to find here: the goal names the next arena's card and its trophies.
    const all = cardsAvailableAt(150);
    expect(trailGoal(s, 150, all)).toEqual({ card: ARENAS[2].unlocks[0], trophies: ARENAS[2].trophies });
    // Every card found: no goal.
    expect(trailGoal(s, 3000, ARENAS.flatMap((a) => a.unlocks))).toBeNull();
  });
});

describe("gifts: what a match pays", () => {
  it("a win makes a gift on the shelf; the first win of the day makes a big one", () => {
    const first = matchGift(freshGifts(), true, "2026-12-03", P);
    expect(first.gift?.size).toBe("big");
    expect(first.gift?.from).toBe("first-win");
    expect(first.state.shelf.map((g) => g.id)).toEqual([first.gift!.id]);
    expect(first.bonusGold).toBe(0);
    const second = matchGift(first.state, true, "2026-12-03", P);
    expect(second.gift?.size).toBe("small");
    expect(second.state.shelf).toHaveLength(2);
    // The next day's first win is big again; nothing on the shelf ever expires.
    const nextDay = matchGift(second.state, true, "2026-12-04", P);
    expect(nextDay.gift?.size).toBe("big");
    expect(nextDay.state.shelf).toHaveLength(3);
  });

  it("changing the tablet's date back and forth never makes win after win a big gift", () => {
    const d3 = matchGift(freshGifts(), true, "2026-12-03", P);
    expect(d3.gift?.size).toBe("big");
    // A day back, then today again, then a day back: small gifts (the reviewer's flip).
    const back = matchGift(d3.state, true, "2026-12-02", P);
    expect(back.gift?.size).toBe("small");
    const again = matchGift(back.state, true, "2026-12-03", P);
    expect(again.gift?.size).toBe("small");
    const back2 = matchGift(again.state, true, "2026-12-02", P);
    expect(back2.gift?.size).toBe("small");
    // The real next day brings the big gift as ever.
    expect(matchGift(back2.state, true, "2026-12-04", P).gift?.size).toBe("big");
    // A clock that was set far ahead (a win on 1 Jan 2099) does not hold the big gift back until then.
    const ahead = matchGift(d3.state, true, "2099-01-01", P);
    expect(matchGift(ahead.state, true, "2026-12-05", P).gift?.size).toBe("big");
    expect(newWinDay("", "2026-12-03")).toBe(true);
    expect(newWinDay("2026-12-03", "2026-12-03")).toBe(false);
    expect(newWinDay("2026-12-03", "2026-12-01")).toBe(true);
    expect(newWinDay("2026-12-31", "2027-01-01")).toBe(true);
  });

  it("a match given up or left by a reload pays no Good try bonus (it cannot be collected by leaving)", () => {
    const r = matchGift(freshGifts(), false, "2026-12-03", P, false);
    expect(r).toEqual({ state: freshGifts(), gift: null, bonusGold: 0 });
    // A win is a win, however it ended.
    expect(matchGift(freshGifts(), true, "2026-12-03", P, false).gift).not.toBeNull();
  });

  it("every loss (or draw) pays the same small fixed reward, never a chance of one", () => {
    expect(LOSS_BONUS_GOLD).toBe(20);
    for (let i = 0; i < 5; i++) {
      const r = matchGift(freshGifts(), false, "2026-12-03", P);
      expect(r.gift).toBeNull();
      expect(r.bonusGold).toBe(LOSS_BONUS_GOLD);
      expect(r.state).toEqual(freshGifts());
    }
  });
});

describe("gifts: opening", () => {
  it("pays gold, the new card (at the deck's level less two) and the shards", () => {
    const g = makeGift(freshGifts(), "small", "win", P).gift;
    const profile = { gold: 10, owned: [...DECK], shards: {} as Partial<Record<CardId, number>>, levels: {}, deck: [...DECK] };
    const { profile: next, paid } = payGift(profile, g);
    expect(next.gold).toBe(10 + g.gold);
    expect(next.owned).toContain(g.card!);
    expect(paid.newCard).toBe(g.card);
    for (const [id, n] of Object.entries(g.shards)) expect(next.shards[id as CardId]).toBe(n);
  });

  it("a card the child already owns by the time it opens turns into shards for it", () => {
    const g = { ...makeGift(freshGifts(), "small", "win", P).gift, card: "knight" as CardId };
    const profile = { gold: 0, owned: [...DECK], shards: {} as Partial<Record<CardId, number>>, levels: {}, deck: [...DECK] };
    const { paid, profile: next } = payGift(profile, g);
    expect(paid.newCard).toBeNull();
    expect(paid.shards.knight).toBe((g.shards.knight ?? 0) + CARD_DUP_SHARDS.common);
    expect(next.shards.knight).toBe(paid.shards.knight);
  });

  it("a gift leaves the shelf once: it can never pay twice", () => {
    const a = earnGift(freshGifts(), "small", "win", P);
    const taken = takeGift(a.state, a.gift.id);
    expect(taken?.gift).toEqual(a.gift);
    expect(taken!.state.shelf).toEqual([]);
    expect(takeGift(taken!.state, a.gift.id)).toBeNull();
  });
});

describe("gifts: storage", () => {
  it("round-trips through the store and drops junk", () => {
    const kv = memoryKV();
    const s = earnGift(earnGift(freshGifts(), "big", "trail", P).state, "small", "win", P).state;
    saveGifts(s, kv);
    expect(loadGifts(kv)).toEqual(s);
    kv.setItem(
      GIFTS_KEY,
      JSON.stringify({ v: 1, shelf: [{ id: "g1", size: "big", gold: 120, card: "not-a-card", shards: { knight: 4, nope: 3, archers: -2 } }, null, { id: "g1" }], made: "x", steps: 99 }),
    );
    const clean = readGifts(kv)!;
    expect(clean.shelf).toEqual([{ id: "g1", size: "big", from: "win", gold: 120, card: null, shards: { knight: 4 } }]);
    expect(clean.made).toBe(0);
    expect(clean.steps).toBe(CARD_EVERY - 1);
    kv.setItem(GIFTS_KEY, "not json");
    expect(readGifts(kv)).toBeNull();
    expect(loadGifts(kv)).toEqual(freshGifts());
  });
});
