/**
 * One save-code format carries everything this round added: the gift
 * shelf (with the record of the one conversion) and the looks chosen in
 * the Tower wardrobe, next to the progress older codes already carried.
 * A real code from the build before gifts (6a916e7) still loads, converts
 * once, and then moves on in a new code that converts nothing twice.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_DECK } from "../game/cards";
import { OLD_KEYS, convertOldSave } from "./giftConvert";
import { SAVE_A, SAVE_B } from "./giftConvert.testkit";
import { GIFTS_KEY, loadGifts } from "./gifts";
import { memoryKV } from "./kv";
import { loadProfile } from "./progress";
import { SAVE_FORMAT, applySave, decodeSave, encodeSave, gatherSave, readSaveJson, summarize, type SaveStore } from "./saveCode";
import { SAVE_KEYS } from "./saveKeys";
import { WARDROBE_KEY, loadWardrobe, resolveLooks } from "./wardrobe";

/** A localStorage stand-in (removeItem, length, key) like a fresh tablet. */
function tablet(seed: Record<string, string> = {}): SaveStore & ReturnType<typeof memoryKV> {
  const kv = memoryKV(seed);
  return Object.assign(kv, {
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i: number) => Object.keys(kv.data)[i] ?? null,
  }) as SaveStore & ReturnType<typeof memoryKV>;
}

async function move(from: SaveStore & ReturnType<typeof memoryKV>, to = tablet()): Promise<SaveStore & ReturnType<typeof memoryKV>> {
  const code = await encodeSave(gatherSave(from, Date.parse("2026-12-03T12:00:00Z")));
  expect(code.startsWith(`CR${SAVE_FORMAT}`)).toBe(true);
  const res = await decodeSave(code);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(res.reason);
  expect(res.dropped).toEqual([]);
  expect(applySave(to, res.data).ok).toBe(true);
  return to;
}

const DEC_3 = Date.parse("2026-12-03T09:00:00Z");
const CHOICE = { trim: "stone", banner: "chevrons", outfit: "forest" };

describe("the gift shelf and the wardrobe travel in one save code", () => {
  it("both new keys are progress, so a code carries them; the format is still 1", () => {
    const cls = (k: string) => SAVE_KEYS.find((s) => s.key === k)?.cls;
    expect(cls(GIFTS_KEY)).toBe("progress");
    expect(cls(WARDROBE_KEY)).toBe("progress");
    expect(SAVE_FORMAT).toBe(1);
  });

  it("a 6a916e7 code converts once, then moves on with its gifts and chosen looks, and nothing converts twice", async () => {
    // Paste the real old save and boot once: gems become gold, chests become gifts.
    const a = tablet();
    const old = await decodeSave(SAVE_A.code);
    if (!old.ok) throw new Error(old.reason);
    expect(applySave(a, old.data).ok).toBe(true);
    expect(convertOldSave(a, DEC_3).ran).toBe(true);
    const gold = loadProfile(a).gold;
    const shelf = loadGifts(a).shelf.map((g) => g.id);
    expect(shelf.length).toBeGreaterThan(0);
    expect(a.getItem(OLD_KEYS.gems)).toBeNull();
    // Nothing chosen yet: the towers wear what the trophies earned (save A
    // ended above 1,200 after its four wins: the Gold and ruby trim).
    expect(loadProfile(a).trophies).toBeGreaterThanOrEqual(1200);
    expect(resolveLooks(loadWardrobe(a), { reached: loadProfile(a).trophies, challengesWon: 0, passFlair: 0 }).trim).toBe("ruby");
    // Then the child picks looks in the wardrobe.
    a.setItem(WARDROBE_KEY, JSON.stringify(CHOICE));

    // A code from this build moves all of it to a new tablet.
    const b = await move(a);
    expect(loadWardrobe(b)).toEqual(CHOICE);
    expect(loadGifts(b).shelf.map((g) => g.id)).toEqual(shelf);
    expect(loadProfile(b).gold).toBe(gold);
    // The conversion record came along: booting there pays nothing twice.
    expect(convertOldSave(b, DEC_3).ran).toBe(false);
    expect(loadProfile(b).gold).toBe(gold);
    expect(loadGifts(b).shelf.map((g) => g.id)).toEqual(shelf);
    // The confirm screen reads the same gold and gifts before loading it.
    const sum = summarize({ keys: { ...b.data } }, DEC_3);
    expect(sum.gold).toBe(gold);
    expect(sum.gifts).toBe(shelf.length);

    // And back again, a third time: still the same.
    const c = await move(b);
    expect(loadWardrobe(c)).toEqual(CHOICE);
    expect(convertOldSave(c, DEC_3).ran).toBe(false);
    expect(loadProfile(c).gold).toBe(gold);
  });

  it("pasting an old code over a tablet that had picked looks: the old save's (none) wins, and its gifts are decided on paste", async () => {
    const b = tablet({ [WARDROBE_KEY]: JSON.stringify(CHOICE), [GIFTS_KEY]: JSON.stringify({ v: 1 }) });
    const old = await decodeSave(SAVE_B.code);
    if (!old.ok) throw new Error(old.reason);
    // The confirm screen already shows the converted gold and gifts.
    const sum = summarize(old.data, DEC_3);
    expect(applySave(b, old.data).ok).toBe(true);
    expect(b.getItem(WARDROBE_KEY)).toBeNull();
    expect(b.getItem(GIFTS_KEY)).toBeNull();
    convertOldSave(b, DEC_3);
    expect(loadProfile(b).gold).toBe(sum.gold);
    expect(loadGifts(b).shelf).toHaveLength(sum.gifts);
  });

  it("a code with looks chosen but no gift record (made before gifts, after the wardrobe) loads and converts nothing", () => {
    const res = readSaveJson({
      g: "crown-rush",
      v: 1,
      t: 1,
      k: { "cr-clone-trophies": "700", "cr-clone-deck": JSON.stringify(DEFAULT_DECK), [WARDROBE_KEY]: JSON.stringify({ banner: "stripes" }) },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const t = tablet();
    expect(applySave(t, res.data).ok).toBe(true);
    expect(loadWardrobe(t)).toEqual({ banner: "stripes" });
    expect(convertOldSave(t, DEC_3).ran).toBe(false);
  });
});
