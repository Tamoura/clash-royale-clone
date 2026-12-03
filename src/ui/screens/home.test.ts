import { describe, expect, it } from "vitest";
import { shardGoldPrice, upgradeCost } from "../../meta/economy";
import { craftOffers } from "./home";
import { giftGuide } from "./chests";

describe("giftGuide: the first-gift pointer (it points at the shelf; the chest slots are gone)", () => {
  it("points at the shelf after a gift was earned while one waits", () => {
    expect(giftGuide("1", null, 1)).toBe(true);
    expect(giftGuide("1", null, 4)).toBe(true);
  });
  it("stays away once the kid has opened a gift there, with no fresh gift, or an empty shelf", () => {
    expect(giftGuide("1", "1", 1)).toBe(false);
    expect(giftGuide(null, null, 1)).toBe(false);
    expect(giftGuide("1", null, 0)).toBe(false);
  });
});

describe("craftOffers: the Shop's shard workshop", () => {
  it("charges the same per-rarity price as card info (legendary shards are dear)", () => {
    const offers = craftOffers({
      cardLevels: { digger: 3 },
      playerDeck: ["digger"],
      profile: { owned: ["knight", "digger"], shards: {} },
    });
    const digger = offers.find((o) => o.id === "digger")!;
    const knight = offers.find((o) => o.id === "knight")!;
    expect(digger.missing).toBe(upgradeCost("legendary", 3)!.shards);
    expect(digger.price).toBe(digger.missing * shardGoldPrice("legendary"));
    expect(knight.price).toBe(knight.missing * shardGoldPrice("common"));
    // Deck cards still lead, even when they cost more.
    expect(offers[0].id).toBe("digger");
  });
});
