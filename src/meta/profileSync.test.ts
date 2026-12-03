/**
 * Two open tabs of the game share one storage (profileSync.ts). Built on
 * real save A from the build before gifts (giftConvert.testkit.ts),
 * converted the way the first boot of this build converts it.
 */
import { describe, expect, it } from "vitest";
import type { CardId } from "../game/cards";
import { convertOldSave } from "./giftConvert";
import { SAVE_A } from "./giftConvert.testkit";
import { loadGifts, payGift, saveGifts, takeGift } from "./gifts";
import { memoryKV } from "./kv";
import { MAX_CARD_LEVEL } from "./economy";
import { mergeProfile, profileSync, sameProfile } from "./profileSync";
import { loadProfile, saveProfile, type PlayerProfile } from "./progress";
import { applySave, decodeSave, type SaveStore } from "./saveCode";

const DEC_3 = Date.parse("2026-12-03T09:00:00Z");

function store(): SaveStore & ReturnType<typeof memoryKV> {
  const kv = memoryKV();
  return Object.assign(kv, {
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i: number) => Object.keys(kv.data)[i] ?? null,
  }) as SaveStore & ReturnType<typeof memoryKV>;
}

/** Save A on this build: pasted, then converted (1,244 gold, five gifts on the shelf). */
async function saveA(): Promise<SaveStore & ReturnType<typeof memoryKV>> {
  const res = await decodeSave(SAVE_A.code);
  if (!res.ok) throw new Error(res.reason);
  const kv = store();
  expect(applySave(kv, res.data).ok).toBe(true);
  convertOldSave(kv, DEC_3);
  return kv;
}

/** One open tab: its profile in memory and its writer (what main.ts keeps). */
function tab(kv: SaveStore): { profile: PlayerProfile; save(p: PlayerProfile): void } {
  const sync = profileSync(kv);
  const t = {
    profile: loadProfile(kv),
    save(p: PlayerProfile) {
      t.profile = sync.write(p);
    },
  };
  return t;
}

/** Open a gift from the shelf in a tab (chests.ts payShelfGift: profile first, then the shelf). */
function openGift(kv: SaveStore, t: ReturnType<typeof tab>, id: string): void {
  const taken = takeGift(loadGifts(kv), id)!;
  const { profile } = payGift(t.profile, taken.gift);
  t.save(profile);
  saveGifts(taken.state, kv);
}

describe("two tabs of this build on one tablet", () => {
  it("a gift opened in one tab survives the other tab saving its older profile (a quest collected)", async () => {
    const kv = await saveA();
    const a = tab(kv);
    const b = tab(kv); // opened earlier: the same profile in memory
    expect(a.profile.gold).toBe(1244);
    const gift = loadGifts(kv).shelf.find((g) => g.card)!;
    expect(gift).toBeTruthy();
    expect(a.profile.owned).not.toContain(gift.card);
    const before = loadProfile(kv);

    openGift(kv, a, gift.id);
    const afterGift = loadProfile(kv);
    expect(afterGift.gold).toBe(1244 + gift.gold);
    expect(afterGift.owned).toContain(gift.card);

    // Tab B still holds 1,244 gold and no new card; it collects a quest (+40).
    b.save({ ...b.profile, gold: b.profile.gold + 40 });
    const now = loadProfile(kv);
    expect(now.gold).toBe(1244 + gift.gold + 40);
    expect(now.owned).toContain(gift.card);
    expect(Object.keys(gift.shards).length).toBeGreaterThan(0);
    for (const [id, n] of Object.entries(gift.shards) as [CardId, number][]) {
      expect(afterGift.shards[id] ?? 0).toBe((before.shards[id] ?? 0) + n);
      expect(now.shards[id] ?? 0).toBe(afterGift.shards[id] ?? 0);
    }
    // The gift is gone from the shelf (it was paid once) and tab B now holds the merged profile.
    expect(loadGifts(kv).shelf.some((g) => g.id === gift.id)).toBe(false);
    expect(sameProfile(b.profile, now)).toBe(true);
  });

  it("both tabs win and spend: every change from both is kept", async () => {
    const kv = await saveA();
    const a = tab(kv);
    const b = tab(kv);
    const card = a.profile.deck[0];
    const lvl = a.profile.levels[card] ?? 1;
    // A wins (+30 trophies, +25 gold); B upgrades a card (-100 gold, a level up).
    a.save({ ...a.profile, trophies: a.profile.trophies + 30, gold: a.profile.gold + 25 });
    b.save({ ...b.profile, gold: b.profile.gold - 100, levels: { ...b.profile.levels, [card]: lvl + 1 } });
    const now = loadProfile(kv);
    expect(now.trophies).toBe(1270 + 30);
    expect(now.gold).toBe(1244 + 25 - 100);
    expect(now.levels[card]).toBe(lvl + 1);
    // A saves again (a deck change): B's upgrade and gold stay.
    const deck = [...a.profile.deck].reverse();
    a.save({ ...a.profile, deck });
    const later = loadProfile(kv);
    expect(later.gold).toBe(1244 + 25 - 100);
    expect(later.levels[card]).toBe(lvl + 1);
    expect(later.deck).toEqual(deck);
  });

  it("one tab alone writes exactly what it holds (nothing merged)", async () => {
    const kv = await saveA();
    const a = tab(kv);
    const p = { ...a.profile, gold: 7 };
    a.save(p);
    expect(a.profile).toBe(p);
    expect(loadProfile(kv).gold).toBe(7);
  });

  it("an older build's tab writing its old gold: this tab's changes go on top of it (the gems come back at the next boot)", async () => {
    const kv = await saveA();
    const a = tab(kv);
    kv.setItem("cr-clone-gold", "933"); // the older tab's write
    a.save({ ...a.profile, gold: a.profile.gold + 40 });
    expect(loadProfile(kv).gold).toBe(973);
  });
});

describe("mergeProfile", () => {
  const base: PlayerProfile = {
    trophies: 500,
    gold: 100,
    owned: ["knight", "archers"],
    shards: { knight: 10, archers: 4 },
    levels: { knight: 3, archers: 2 },
    deck: ["knight", "archers"],
  };

  it("adds this tab's change to what is stored, and never goes below zero", () => {
    const mine = { ...base, gold: 20, shards: { knight: 2, archers: 4 } }; // spent 80 gold and 8 knight shards
    const stored = { ...base, gold: 50, shards: { knight: 5, archers: 4 } }; // the other tab spent too
    const m = mergeProfile(base, mine, stored);
    expect(m.gold).toBe(0);
    expect(m.shards.knight).toBeUndefined();
    expect(m.shards.archers).toBe(4);
  });

  it("keeps every card either side has, and levels added on both sides", () => {
    const mine = { ...base, owned: [...base.owned, "giant"] as CardId[], levels: { ...base.levels, knight: 4 } };
    const stored = { ...base, owned: [...base.owned, "wizard"] as CardId[], levels: { ...base.levels, knight: 4 } };
    const m = mergeProfile(base, mine, stored);
    expect(m.owned).toEqual(["knight", "archers", "wizard", "giant"]);
    expect(m.levels.knight).toBe(5);
    expect(mergeProfile(base, { ...base, levels: { knight: MAX_CARD_LEVEL } }, { ...base, levels: { knight: MAX_CARD_LEVEL } }).levels.knight).toBe(MAX_CARD_LEVEL);
  });

  it("the deck: this tab's if it changed it, otherwise the stored one", () => {
    const stored = { ...base, deck: ["archers", "knight"] as CardId[] };
    expect(mergeProfile(base, base, stored).deck).toEqual(["archers", "knight"]);
    const mine = { ...base, deck: ["knight"] as CardId[] };
    expect(mergeProfile(base, mine, stored).deck).toEqual(["knight"]);
  });

  it("a store before the profile migration is written as it is (loadProfile there would write its fresh start)", () => {
    const kv = store();
    const sync = profileSync(kv);
    saveProfile(kv, base); // another writer
    const out = sync.write({ ...base, gold: 1 });
    expect(out.gold).toBe(1);
  });
});
