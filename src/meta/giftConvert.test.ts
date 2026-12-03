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
import { BACKUP_SLOT_KEY, OLD_KEYS, INBOX_KEY, convertOldSave, nudgeOlderTabs } from "./giftConvert";
import { SAVE_A, SAVE_B, SAVE_C } from "./giftConvert.testkit";
import { CARD_EVERY, GIFTS_KEY, loadGifts, readGifts, saveGifts, type GiftState } from "./gifts";
import { memoryKV } from "./kv";
import { PASS_KEY, claimableTiers, loadPass, passLeftovers, type PassState } from "./pass";
import { STORAGE_KEYS, loadProfile } from "./progress";
import { refreshQuests, sanitizeQuests } from "./quests";
import { SAVE_BACKUP_KEY, applySave, decodeSave, encodeSave, gatherSave, summarize, type SaveData, type SaveStore } from "./saveCode";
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
    // The record also keeps which slot chests became gifts (two Rare, two Wooden), so a list an older tab writes back is not paid twice.
    expect(gifts.conv).toEqual({ v: 1, gems: 37, gold: 1244, gifts: 5, done: true, slots: { free: 2, rare: 2 } });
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

describe("an older tab left open over the update writes its old profile back", () => {
  /**
   * What a tab of the build before gifts (6a916e7) writes when it next
   * saves: the profile it read before the conversion (saveProfile there
   * writes gold, gems and the chest list), plus what it did since.
   */
  function oldTabWrites(kv: ReturnType<typeof memoryKV>, keys: Record<string, string>, extra: Partial<Record<string, string>>): void {
    for (const k of ["cr-clone-gold", "cr-clone-gems", "cr-clone-chests", "cr-clone-owned", "cr-clone-shards", "cr-clone-levels", "cr-clone-trophies", "cr-clone-deck"]) {
      if (keys[k] !== undefined) kv.setItem(k, keys[k]);
    }
    for (const [k, v] of Object.entries(extra)) if (v !== undefined) kv.setItem(k, v);
  }

  it("save A: the old tab opens its free chest after the conversion; the next boot pays the gems' gold again, once", async () => {
    const kv = await paste(SAVE_A.code);
    const old = { ...kv.data }; // what the old tab read at its start: 874 gold, 37 gems, four chests
    convertOldSave(kv, DEC_3);
    expect(loadProfile(kv).gold).toBe(1244);
    const shelf = loadGifts(kv).shelf.map((g) => g.id);
    // The old tab opens its Free Chest (+59 gold) and saves its whole profile.
    oldTabWrites(kv, old, { "cr-clone-gold": "933", "cr-clone-free-chest-at": String(DEC_3 + 4 * 3_600_000), "cr-clone-legendary-pity": "1" });
    expect(kv.getItem(OLD_KEYS.gems)).toBe("37");
    // The next boot of this build.
    const res = convertOldSave(kv, DEC_3 + 60_000);
    expect(res).toEqual({ ran: true, gemsToGold: 370, gifts: 0 });
    expect(loadProfile(kv).gold).toBe(1303); // 1244 + 59: never below the gold before the conversion plus 37 gems x 10
    expect(loadProfile(kv).gold).toBeGreaterThanOrEqual(874 + 37 * GEM_GOLD);
    // Its four chests were gifts already: none is paid twice, and the shelf is as it was.
    expect(loadGifts(kv).shelf.map((g) => g.id)).toEqual(shelf);
    for (const k of Object.values(OLD_KEYS)) expect(kv.getItem(k), k).toBeNull();
    expect(readGifts(kv)?.conv).toMatchObject({ done: true, gold: 1244, back: { n: 1, gems: 37, gold: 1303, gifts: 0, done: true } });
    // Safe to run again.
    const snapshot = { ...kv.data };
    expect(convertOldSave(kv, DEC_3 + 120_000).ran).toBe(false);
    expect(kv.data).toEqual(snapshot);
  });

  it("save A: the same write-back again later (the old tab saved twice) pays once per write-back, never the converted chests", async () => {
    const kv = await paste(SAVE_A.code);
    const old = { ...kv.data };
    convertOldSave(kv, DEC_3);
    oldTabWrites(kv, old, { "cr-clone-gold": "933" });
    convertOldSave(kv, DEC_3 + 1);
    expect(loadProfile(kv).gold).toBe(1303);
    // It spent 10 gems on a chest and wrote again (its gold had the chest's 60 in it).
    oldTabWrites(kv, old, { "cr-clone-gold": "993", "cr-clone-gems": "27" });
    expect(convertOldSave(kv, DEC_3 + 2)).toEqual({ ran: true, gemsToGold: 270, gifts: 0 });
    expect(loadProfile(kv).gold).toBe(993 + 270);
    expect(readGifts(kv)?.conv?.back).toMatchObject({ n: 2, gems: 27, done: true });
    expect(loadGifts(kv).shelf).toHaveLength(5);
  });

  it("save B: chests the old tab earned after the conversion become gifts; the one already converted does not", async () => {
    const kv = await paste(SAVE_B.code);
    const old = { ...kv.data };
    const before = JSON.parse(old["cr-clone-chests"]) as ({ rarity: string } | null)[];
    expect(before.filter(Boolean).map((c) => c!.rarity)).toEqual(["free"]);
    convertOldSave(kv, SAVE_B.made + 30 * 60_000);
    expect(loadGifts(kv).shelf).toHaveLength(1);
    // Two more wins in the old tab: a Rare and a Wooden chest join the one it had.
    const later = [before.find(Boolean), { rarity: "rare", readyAt: SAVE_B.made + 9e6 }, { rarity: "free", readyAt: SAVE_B.made + 9e6 }, null];
    oldTabWrites(kv, old, { "cr-clone-chests": JSON.stringify(later), "cr-clone-gold": "560" });
    expect(convertOldSave(kv, SAVE_B.made + 3_600_000)).toEqual({ ran: true, gemsToGold: 0, gifts: 2 });
    expect(loadGifts(kv).shelf.map((g) => [g.size, g.from])).toEqual([
      ["small", "saved"],
      ["big", "saved"],
      ["small", "saved"],
    ]);
    expect(loadProfile(kv).gold).toBe(560); // no gems: the gold the old tab wrote stays
    expect(readGifts(kv)?.conv?.slots).toEqual({ free: 2, rare: 1 });
    // The same list written back once more is not paid again.
    oldTabWrites(kv, old, { "cr-clone-chests": JSON.stringify(later) });
    expect(convertOldSave(kv, SAVE_B.made + 7_200_000).gifts).toBe(0);
    expect(loadGifts(kv).shelf).toHaveLength(3);
  });

  it("a Draft run chest an old tab put in the inbox after the conversion becomes a gift", async () => {
    const kv = await paste(SAVE_A.code);
    convertOldSave(kv, DEC_3);
    const inbox = [{ id: "draft-9", kind: "chest", rarity: "rare", source: "draft" }];
    kv.setItem(INBOX_KEY, JSON.stringify(inbox));
    expect(convertOldSave(kv, DEC_3 + 1).gifts).toBe(1);
    expect(loadGifts(kv).shelf.at(-1)).toMatchObject({ size: "big", from: "draft" });
    expect(JSON.parse(kv.getItem(INBOX_KEY)!)).toEqual([]);
  });

  it("an old build that reads the converted save writes empty keys back: they are only cleared", async () => {
    const kv = await paste(SAVE_A.code);
    convertOldSave(kv, DEC_3);
    const gold = loadProfile(kv).gold;
    kv.setItem(OLD_KEYS.gems, "0");
    kv.setItem(OLD_KEYS.chests, JSON.stringify([null, null, null, null]));
    kv.setItem(OLD_KEYS.freeChestAt, String(DEC_3 + 9e6));
    expect(convertOldSave(kv, DEC_3 + 1).ran).toBe(false);
    expect(loadProfile(kv).gold).toBe(gold);
    for (const k of Object.values(OLD_KEYS)) expect(kv.getItem(k), k).toBeNull();
    expect(readGifts(kv)?.conv?.back).toBeUndefined();
  });

  it("a pass over written-back gems cut off half way finishes on the next boot without paying twice", async () => {
    const kv = await paste(SAVE_A.code);
    const old = { ...kv.data };
    convertOldSave(kv, DEC_3);
    oldTabWrites(kv, old, { "cr-clone-gold": "933" });
    // The record landed (target 1303), then the tab died before the gold was written.
    const st = readGifts(kv)!;
    saveGifts({ ...st, conv: { ...st.conv!, back: { n: 1, gems: 37, gold: 1303, gifts: 0, done: false } } }, kv);
    convertOldSave(kv, DEC_3 + 1);
    convertOldSave(kv, DEC_3 + 2);
    expect(loadProfile(kv).gold).toBe(1303); // never 933 + 370 + 370
    expect(kv.getItem(OLD_KEYS.gems)).toBeNull();
    expect(readGifts(kv)?.conv?.back?.done).toBe(true);
  });

  it("a code copied after an older tab wrote back loads with the gems' gold, as the next boot would pay it", async () => {
    const kv = await paste(SAVE_A.code);
    const old = { ...kv.data };
    convertOldSave(kv, DEC_3);
    oldTabWrites(kv, old, { "cr-clone-gold": "933" });
    const code = await encodeSave(gatherSave(kv, DEC_3));
    const res = await decodeSave(code);
    if (!res.ok) throw new Error(res.reason);
    expect(summarize(res.data, DEC_3).gold).toBe(1303);
  });
});

describe("older tabs are asked to reload right after a conversion", () => {
  /** A store that records every write to the backup slot, as another tab's storage events would see them. */
  function watched(seed: Record<string, string> = {}): { kv: ReturnType<typeof memoryKV>; seen: (string | null)[] } {
    const kv = memoryKV(seed);
    const seen: (string | null)[] = [];
    const set = kv.setItem;
    const remove = kv.removeItem!;
    kv.setItem = (k, v) => {
      if (k === BACKUP_SLOT_KEY) seen.push(v);
      set(k, v);
    };
    kv.removeItem = (k) => {
      if (k === BACKUP_SLOT_KEY) seen.push(null);
      remove(k);
    };
    return { kv, seen };
  }

  it("is the backup slot every build since the save round listens to", () => {
    expect(BACKUP_SLOT_KEY).toBe(SAVE_BACKUP_KEY);
  });

  it("with an Undo copy kept: the slot changes for a moment and ends exactly as it was", () => {
    const copy = JSON.stringify({ g: "crown-rush", f: 1, at: DEC_3, k: { "cr-clone-gold": "10" }, b: "load" });
    const { kv, seen } = watched({ [BACKUP_SLOT_KEY]: copy });
    nudgeOlderTabs(kv);
    expect(seen.length).toBe(2);
    expect(seen[0]).not.toBe(copy); // the change another tab's reload listener reacts to
    expect(kv.getItem(BACKUP_SLOT_KEY)).toBe(copy);
  });

  it("with no Undo copy: a mark is written and removed, so no Undo button appears", () => {
    const { kv, seen } = watched();
    nudgeOlderTabs(kv);
    expect(seen).toEqual(["{}", null]);
    expect(kv.getItem(BACKUP_SLOT_KEY)).toBeNull();
  });

  it("never throws on a full or blocked store", () => {
    const kv = memoryKV();
    kv.setItem = () => {
      throw new Error("full");
    };
    expect(() => nudgeOlderTabs(kv)).not.toThrow();
  });
});
