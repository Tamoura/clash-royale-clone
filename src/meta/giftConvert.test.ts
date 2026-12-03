/**
 * The one save conversion of the gifts round, pinned on real saves made on
 * the build before gifts (giftConvert.testkit.ts): gems in hand, chests
 * mid-timer, all four slots full, a free chest waiting, quests finished but
 * not collected, a pass with 120 crowns and 2 of 12 tiers collected, and a
 * month change. Each save is loaded the way a pasted code is (applySave into
 * a fresh store), then converted the way the next boot converts it.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { checkSeason } from "./achievements";
import { GEM_GOLD } from "./economy";
import { OLD_KEYS, INBOX_KEY, convertOldSave } from "./giftConvert";
import { SAVE_A, SAVE_B, SAVE_C } from "./giftConvert.testkit";
import { CARD_EVERY, GIFTS_KEY, loadGifts, readGifts, saveGifts, type GiftState } from "./gifts";
import { memoryKV } from "./kv";
import { PASS_KEY, claimableTiers, loadPass, passLeftovers, type PassState } from "./pass";
import { STORAGE_KEYS, loadProfile } from "./progress";
import { refreshQuests, sanitizeQuests } from "./quests";
import { applySave, decodeSave, encodeSave, gatherSave, summarize, type SaveData, type SaveStore } from "./saveCode";
import { clearOwed, decideOwed } from "./seasonGifts";

/** A localStorage stand-in (removeItem, length, key) like a fresh tablet. */
function store(seed: Record<string, string> = {}): SaveStore & ReturnType<typeof memoryKV> {
  const kv = memoryKV(seed);
  return Object.assign(kv, {
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i: number) => Object.keys(kv.data)[i] ?? null,
  }) as SaveStore & ReturnType<typeof memoryKV>;
}

/** Paste a save code onto a fresh tablet (what Settings, Load a save does before the reload). */
async function paste(code: string): Promise<SaveStore & ReturnType<typeof memoryKV>> {
  const res = await decodeSave(code);
  if (!res.ok) throw new Error(`the old code did not load: ${res.reason}`);
  const s = store();
  expect(applySave(s, res.data).ok).toBe(true);
  return s;
}

const DEC_3 = Date.parse("2026-12-03T09:00:00Z");

/** Everything a child could lose, to check nothing went down. */
function earned(kv: ReturnType<typeof memoryKV>): { trophies: number; gold: number; owned: CardId[]; shards: Record<string, number>; levels: Record<string, number> } {
  const p = loadProfile(kv);
  return { trophies: p.trophies, gold: p.gold, owned: [...p.owned].sort(), shards: { ...p.shards }, levels: { ...p.levels } };
}

function expectNothingLower(before: ReturnType<typeof earned>, after: ReturnType<typeof earned>): void {
  expect(after.trophies).toBe(before.trophies);
  expect(after.gold).toBeGreaterThanOrEqual(before.gold);
  for (const id of before.owned) expect(after.owned).toContain(id);
  for (const [id, n] of Object.entries(before.shards)) expect(after.shards[id] ?? 0).toBeGreaterThanOrEqual(n);
  for (const [id, n] of Object.entries(before.levels)) expect(after.levels[id] ?? 1).toBeGreaterThanOrEqual(n);
}

describe("save A (Classic, 30 Nov): gems, four chests mid-timer, a free chest waiting", () => {
  it("is a real old save: the code from before gifts loads in this build", async () => {
    const kv = await paste(SAVE_A.code);
    expect(kv.getItem(OLD_KEYS.gems)).toBe("37");
    expect(JSON.parse(kv.getItem(OLD_KEYS.chests)!).map((c: { rarity: string; readyAt: number }) => c.rarity)).toEqual(["rare", "free", "rare", "free"]);
    // Mid-timer when it was saved: every chest's time was still to come.
    for (const c of JSON.parse(kv.getItem(OLD_KEYS.chests)!)) expect(c.readyAt).toBeGreaterThan(SAVE_A.made);
    expect(kv.getItem(OLD_KEYS.freeChestAt)).toBeNull(); // never claimed: waiting
    expect(kv.getItem(GIFTS_KEY)).toBeNull();
  });

  it("gems become gold at 10 each; each chest and the waiting free chest become a gift with its contents saved", async () => {
    const kv = await paste(SAVE_A.code);
    const before = earned(kv);
    const res = convertOldSave(kv, DEC_3);
    expect(res).toEqual({ ran: true, gemsToGold: 37 * GEM_GOLD, gifts: 5 });
    const after = earned(kv);
    expect(after.gold).toBe(874 + 370);
    expectNothingLower(before, after);
    const gifts = loadGifts(kv);
    // Rare chests become big gifts, Wooden ones small; then the free chest.
    expect(gifts.shelf.map((g) => [g.size, g.from])).toEqual([
      ["big", "saved"],
      ["small", "saved"],
      ["big", "saved"],
      ["small", "saved"],
      ["small", "free"],
    ]);
    for (const g of gifts.shelf) {
      expect(g.gold).toBeGreaterThan(0);
      expect(Object.keys(g.shards).length).toBeGreaterThan(0);
    }
    // One card trail step per gift: a new card every third (the counter starts at the chests opened before).
    expect(gifts.shelf.filter((g) => g.card).length).toBeGreaterThanOrEqual(1);
    // The counter started at the one chest opened before (the pass's tier 2), plus the 5 new gifts.
    expect(gifts.made).toBe(1 + 5);
    // The old keys are gone; nothing about gems remains.
    for (const k of Object.values(OLD_KEYS)) expect(kv.getItem(k), k).toBeNull();
    expect(gifts.conv).toEqual({ v: 1, gems: 37, gold: 1244, gifts: 5, done: true });
  });

  it("runs exactly once: running it again changes nothing", async () => {
    const kv = await paste(SAVE_A.code);
    convertOldSave(kv, DEC_3);
    const snapshot = { ...kv.data };
    expect(convertOldSave(kv, DEC_3 + 86_400_000).ran).toBe(false);
    expect(convertOldSave(kv, DEC_3 + 2 * 86_400_000).ran).toBe(false);
    expect(kv.data).toEqual(snapshot);
  });

  it("quests finished but not collected carry over to a later day; the collected one is replaced", async () => {
    const kv = await paste(SAVE_A.code);
    const saved = sanitizeQuests(JSON.parse(kv.getItem("cr-clone-quests")!))!;
    expect(saved).toMatchObject({ date: "2026-11-30", active: ["win2", "win3", "play20"], claimed: ["play20"] });
    const dec3 = refreshQuests(saved, "2026-12-03");
    expect(dec3.active.slice(0, 2)).toEqual(["win2", "win3"]);
    expect(dec3.progress).toMatchObject({ win2: 2, win3: 3 }); // still finished: collect whenever
    expect(dec3.active).toHaveLength(3);
    expect(dec3.active[2]).not.toBe("win2");
    expect(dec3.active[2]).not.toBe("win3");
    expect(dec3.progress[dec3.active[2]] ?? 0).toBe(0);
    expect(dec3.claimed).toEqual([]);
  });

  it("a month change pays all 10 tiers earned but not collected (none are lost)", async () => {
    const kv = await paste(SAVE_A.code);
    convertOldSave(kv, DEC_3);
    const old = JSON.parse(kv.getItem(PASS_KEY)!) as PassState;
    expect(old).toMatchObject({ key: "2026-11", crowns: 120, claimed: [1, 2] });
    expect(claimableTiers(old)).toHaveLength(10);
    // The boot's season check rolls the month (main.ts), and the pass with it (rewardsWire.ts).
    const season = JSON.parse(kv.getItem("cr-clone-season")!);
    expect(checkSeason(season, "2026-12", loadProfile(kv).trophies).rolled).toBe(true);
    const pass = loadPass("2026-12", kv);
    expect(pass.crowns).toBe(0);
    expect(pass.owed).toEqual([{ key: "2026-11", tiers: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }]);
    const p = loadProfile(kv);
    const shelfBefore = loadGifts(kv).shelf.length;
    const left = decideOwed(pass, { trophies: p.trophies, owned: p.owned, deck: p.deck }, kv)!;
    expect(left.tiers).toBe(10);
    expect(left).toMatchObject(passLeftovers(pass.owed!, p.owned, p.deck));
    expect(left.gold).toBeGreaterThan(0);
    expect(left.shards.length).toBeGreaterThan(0);
    expect(left.flair).toBe(1);
    // Its gift tiers are on the shelf already, with their contents decided.
    expect(loadGifts(kv).shelf.length).toBe(shelfBefore + left.gifts.length);
    expect(left.giftIds).toHaveLength(left.gifts.length);
    expect(clearOwed(pass, kv).owed).toBeUndefined();
    expect(loadPass("2026-12", kv).owed).toBeUndefined();
  });

  it("the confirm screen shows the gold and gifts the save will have", async () => {
    const res = await decodeSave(SAVE_A.code);
    if (!res.ok) throw new Error(res.reason);
    const sum = summarize(res.data, DEC_3);
    expect(sum.gold).toBe(1244);
    expect(sum.gifts).toBe(5);
    expect(sum.trophies).toBe(1270);
  });
});

describe("save B (Golden Age, 29 Nov): no gems, one chest mid-timer, the free chest cooling down", () => {
  it("a free chest still cooling down is not a gift yet; the chest is", async () => {
    const kv = await paste(SAVE_B.code);
    const before = earned(kv);
    const res = convertOldSave(kv, SAVE_B.made + 30 * 60_000);
    expect(res).toEqual({ ran: true, gemsToGold: 0, gifts: 1 });
    expect(earned(kv)).toEqual(before);
    expect(loadGifts(kv).shelf.map((g) => [g.size, g.from])).toEqual([["small", "saved"]]);
  });

  it("converted days later, the free chest had come round again: it becomes a gift too", async () => {
    const kv = await paste(SAVE_B.code);
    expect(convertOldSave(kv, DEC_3).gifts).toBe(2);
    expect(loadGifts(kv).shelf.map((g) => g.from)).toEqual(["saved", "free"]);
    expect(kv.getItem(OLD_KEYS.freeChestAt)).toBeNull();
    expect(kv.getItem(OLD_KEYS.legendaryPity)).toBeNull();
  });

  it("keeps the edition: the code still says Golden Age", async () => {
    const kv = await paste(SAVE_B.code);
    convertOldSave(kv, DEC_3);
    expect(kv.getItem("cr-clone-arena-theme")).toBe("arabic");
  });
});

describe("save C (a new player, 1 Dec): the first chest still brings a new card", () => {
  it("the first chest (never opened) becomes the first gift, with the guaranteed new card", async () => {
    const kv = await paste(SAVE_C.code);
    expect(convertOldSave(kv, DEC_3)).toEqual({ ran: true, gemsToGold: 0, gifts: 2 });
    const shelf = loadGifts(kv).shelf;
    // Practice Meadow: every card owned, so it is the first card the next arena opens.
    expect(shelf[0].card).toBe("skeletons");
    expect(shelf[0].from).toBe("saved");
    expect(shelf[1].from).toBe("free");
  });
});

describe("older saves and codes", () => {
  it("a save code from an older format (gems and empty slots, free chest cooling) converts the same way on paste", async () => {
    const at = Date.parse("2026-11-13T16:54:00Z");
    const data: SaveData = {
      at,
      keys: {
        "cr-clone-trophies": "640",
        "cr-clone-gold": "146",
        "cr-clone-gems": "35",
        "cr-clone-owned": JSON.stringify([...DEFAULT_DECK, "skeletons"]),
        "cr-clone-chests": JSON.stringify([null, null, null, null]),
        "cr-clone-deck": JSON.stringify(DEFAULT_DECK),
        "cr-clone-meta-v1": "1",
        "cr-clone-free-chest-at": String(at + 14_400_000),
        "cr-clone-legendary-pity": "3",
        "cr-clone-chests-earned": "4",
      },
    };
    for (const compress of [true, false]) {
      const kv = await paste(await encodeSave(data, { compress }));
      // Pasted while the free chest was still cooling: gems become gold, nothing else.
      expect(convertOldSave(kv, at + 60_000)).toEqual({ ran: true, gemsToGold: 350, gifts: 0 });
      expect(loadProfile(kv).gold).toBe(146 + 350);
      for (const k of Object.values(OLD_KEYS)) expect(kv.getItem(k)).toBeNull();
    }
  });

  it("a save from before the profile migration (no gems or chests yet) is only marked done", () => {
    const kv = store({ "cr-clone-trophies": "250", "cr-clone-deck": JSON.stringify(DEFAULT_DECK) });
    expect(convertOldSave(kv, DEC_3).ran).toBe(false);
    expect(readGifts(kv)?.conv?.done).toBe(true);
    expect(kv.getItem(STORAGE_KEYS.gold)).toBeNull(); // loadProfile's own migration sets it
  });

  it("a brand-new tablet gets an empty shelf and nothing else", () => {
    const kv = store();
    convertOldSave(kv, DEC_3);
    expect(loadGifts(kv).shelf).toEqual([]);
    expect(Object.keys(kv.data)).toEqual([GIFTS_KEY]);
  });

  it("old Draft run chests waiting in the inbox become big gifts; the Season over card stays", () => {
    const kv = store({
      "cr-clone-meta-v1": "1",
      "cr-clone-gold": "10",
      "cr-clone-free-chest-at": String(DEC_3 + 3_600_000),
      [INBOX_KEY]: JSON.stringify([
        { id: "draft-1", kind: "chest", rarity: "rare", source: "draft" },
        { id: "season-2026-10", kind: "season", key: "2026-10", best: 900, gold: 190 },
      ]),
    });
    expect(convertOldSave(kv, DEC_3).gifts).toBe(1);
    expect(loadGifts(kv).shelf.map((g) => [g.size, g.from])).toEqual([["big", "draft"]]);
    expect(JSON.parse(kv.getItem(INBOX_KEY)!)).toEqual([{ id: "season-2026-10", kind: "season", key: "2026-10", best: 900, gold: 190 }]);
  });

  it("a conversion cut off half way finishes on the next boot without paying twice", async () => {
    const kv = await paste(SAVE_A.code);
    // The commit write landed (the record with the gold target), then the tab died.
    const state: GiftState = { v: 1, shelf: [], made: 1, steps: 0, firstWin: "", conv: { v: 1, gems: 37, gold: 1244, gifts: 0, done: false } };
    saveGifts(state, kv);
    convertOldSave(kv, DEC_3);
    convertOldSave(kv, DEC_3);
    expect(loadProfile(kv).gold).toBe(1244); // the target, once: never 874 + 370 + 370
    expect(readGifts(kv)?.conv?.done).toBe(true);
    for (const k of Object.values(OLD_KEYS)) expect(kv.getItem(k)).toBeNull();
  });

  it("a code made by this build loads in this build as it is (gifts, record and all)", async () => {
    const kv = await paste(SAVE_A.code);
    convertOldSave(kv, DEC_3);
    const code = await encodeSave(gatherSave(kv, DEC_3));
    const again = await paste(code);
    expect(convertOldSave(again, DEC_3 + 1).ran).toBe(false);
    expect(loadGifts(again)).toEqual(loadGifts(kv));
    expect(loadProfile(again).gold).toBe(1244);
    expect(CARD_EVERY).toBe(3);
  });
});
