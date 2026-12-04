import { describe, expect, it } from "vitest";
import { EID_CREST, KEEPSAKES_KEY, giveEidCrest, keepsakesOwned, loadKeepsakes, sanitizeKeepsakes } from "./keepsakes";
import { memoryKV } from "./kv";
import { saveKeyDef } from "./saveKeys";

const EID = { day: "eid", id: "eid-1447-10" } as const;
const RAMADAN = { day: "ramadan", id: "ramadan-1447" } as const;

describe("the Eid crest keepsake", () => {
  it("is given once, the first time the Golden Age opens at Eid with decorations on", () => {
    const kv = memoryKV();
    expect(giveEidCrest(EID, true, kv)).toBe(true);
    expect(loadKeepsakes(kv)).toEqual({ [EID_CREST]: "eid-1447-10" });
    // Opening again, the same Eid or the next one: nothing more is given or changed.
    expect(giveEidCrest(EID, true, kv)).toBe(false);
    expect(giveEidCrest({ day: "eid", id: "eid-1447-12" }, true, kv)).toBe(false);
    expect(giveEidCrest({ day: "eid", id: "eid-1448-10" }, true, kv)).toBe(false);
    expect(loadKeepsakes(kv)).toEqual({ [EID_CREST]: "eid-1447-10" });
  });

  it("is not given outside Eid, in Classic, or with Seasonal decorations off; nothing is announced", () => {
    const kv = memoryKV();
    expect(giveEidCrest(null, true, kv)).toBe(false);
    expect(giveEidCrest(RAMADAN, true, kv)).toBe(false);
    expect(giveEidCrest(EID, false, kv)).toBe(false);
    expect(kv.data).toEqual({});
    expect(giveEidCrest(EID, true, null)).toBe(false);
  });

  it("stays forever: turning decorations off later, or a day with no Eid, never takes it away", () => {
    const kv = memoryKV();
    giveEidCrest(EID, true, kv);
    giveEidCrest(EID, false, kv);
    giveEidCrest(null, false, kv);
    expect(keepsakesOwned(kv)).toEqual([EID_CREST]);
  });

  it("is progress: it travels in save codes", () => {
    expect(saveKeyDef(KEEPSAKES_KEY)).toMatchObject({ cls: "progress", shape: "json" });
  });

  it("reads only known keepsakes with a short occasion id", () => {
    expect(sanitizeKeepsakes({ [EID_CREST]: "eid-1447-10", other: "x" })).toEqual({ [EID_CREST]: "eid-1447-10" });
    expect(sanitizeKeepsakes({ [EID_CREST]: 3 })).toEqual({});
    expect(sanitizeKeepsakes({ [EID_CREST]: "<b>" })).toEqual({});
    expect(sanitizeKeepsakes([EID_CREST])).toEqual({});
    expect(sanitizeKeepsakes(null)).toEqual({});
    expect(keepsakesOwned(memoryKV({ [KEEPSAKES_KEY]: "not json" }))).toEqual([]);
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(giveEidCrest(EID, true, broken)).toBe(false);
    expect(keepsakesOwned(broken)).toEqual([]);
  });
});
