/**
 * The quiet NEW mark on three Trail tiles (round 10): it shows until the
 * first visit, then never again, each player on their own record, and a
 * broken or blocked record never throws.
 */
import { describe, expect, it } from "vitest";
import { memoryKV } from "./kv";
import { NEW_TILES, TILES_SEEN_KEY, markTileSeen, tileIsNew, tilesSeen } from "./tilesSeen";
import { PER_PLAYER_DEVICE_KEYS, SAVE_KEYS, isProgressKey } from "./saveKeys";

describe("the NEW mark on the Adventure, Family turns and Watch again tiles", () => {
  it("shows on all three for a player who opened none, and goes after each first visit", () => {
    const kv = memoryKV();
    expect(NEW_TILES).toEqual(["adventure", "family", "watch"]);
    for (const t of NEW_TILES) expect(tileIsNew(t, false, kv)).toBe(true);
    markTileSeen("family", kv);
    expect(tileIsNew("family", false, kv)).toBe(false);
    expect(tileIsNew("adventure", false, kv)).toBe(true);
    markTileSeen("family", kv); // a second visit writes nothing new
    expect(JSON.parse(kv.data[TILES_SEEN_KEY])).toEqual(["family"]);
    markTileSeen("watch", kv);
    markTileSeen("adventure", kv);
    for (const t of NEW_TILES) expect(tileIsNew(t, false, kv)).toBe(false);
  });

  it("a trail already played counts as a visit", () => {
    expect(tileIsNew("adventure", true, memoryKV())).toBe(false);
  });

  it("a broken record reads as no visits and is mended by the next one; a blocked store never throws", () => {
    const kv = memoryKV({ [TILES_SEEN_KEY]: "{not json" });
    expect(tilesSeen(kv)).toEqual([]);
    markTileSeen("watch", kv);
    expect(tilesSeen(kv)).toEqual(["watch"]);
    const odd = memoryKV({ [TILES_SEEN_KEY]: JSON.stringify(["watch", "shop", 7, "watch"]) });
    expect(tilesSeen(odd)).toEqual(["watch"]);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(tileIsNew("family", false, blocked)).toBe(true);
    expect(() => markTileSeen("family", blocked)).not.toThrow();
    expect(tileIsNew("family", false, null)).toBe(true);
  });

  it("is each player's own one-time notice on this tablet, never in a save code", () => {
    const def = SAVE_KEYS.find((d) => d.key === TILES_SEEN_KEY);
    expect(def?.cls).toBe("device");
    expect(def?.perPlayer).toBe(true);
    expect(isProgressKey(TILES_SEEN_KEY)).toBe(false);
    expect(PER_PLAYER_DEVICE_KEYS).toContain(TILES_SEEN_KEY);
  });
});
