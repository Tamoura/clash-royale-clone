import { describe, expect, it } from "vitest";
import {
  LAST_PLAYED_KEY,
  WELCOME_BACK_DAYS,
  comebackNews,
  daysBetween,
  lastPlayedNow,
  readLastPlayed,
  welcomeBackDue,
  writeLastPlayed,
  type LastPlayed,
} from "./comeback";
import { saveKeyDef } from "./saveKeys";

function store(init: Record<string, string> = {}) {
  const data: Record<string, string> = { ...init };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}

const NAMES: [string, string][] = [
  ["knight", "Knight"],
  ["archers", "Archers"],
  ["tombstone", "Bone Pile"],
];

describe("the long gap, measured on this tablet only", () => {
  it("is three weeks", () => {
    expect(WELCOME_BACK_DAYS).toBe(21);
  });

  it("counts whole calendar days, across months and years", () => {
    expect(daysBetween("2026-12-03", "2026-12-03")).toBe(0);
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-20", "2027-01-10")).toBe(21);
    expect(daysBetween("2027-02-28", "2027-03-01")).toBe(1);
    expect(daysBetween("bad", "2026-12-01")).toBeNaN();
  });

  it("is due from 21 days on, never before, never with no record, never with the clock set back", () => {
    const rec = lastPlayedNow("2026-11-01", NAMES, "normal");
    expect(welcomeBackDue(rec, "2026-11-21")).toBe(false); // 20 days
    expect(welcomeBackDue(rec, "2026-11-22")).toBe(true); // 21 days
    expect(welcomeBackDue(rec, "2027-06-01")).toBe(true);
    expect(welcomeBackDue(null, "2027-06-01")).toBe(false);
    expect(welcomeBackDue(rec, "2026-10-01")).toBe(false);
  });

  it("lives on this tablet only: a device key, never in a save code", () => {
    expect(saveKeyDef(LAST_PLAYED_KEY)?.cls).toBe("device");
  });
});

describe("what is new since the child last played here", () => {
  it("names the cards the game has now that the record did not, in order", () => {
    const rec = lastPlayedNow("2026-11-01", NAMES.slice(0, 2), "normal");
    expect(comebackNews(rec, NAMES, "normal")).toEqual({ newCards: ["tombstone"], renamed: [] });
  });

  it("names a card whose name changed, in the same edition only", () => {
    const rec = lastPlayedNow("2026-11-01", [["knight", "Knight"], ["archers", "Archers"], ["tombstone", "Tombstone"]], "normal");
    expect(comebackNews(rec, NAMES, "normal").renamed).toEqual([{ id: "tombstone", from: "Tombstone", to: "Bone Pile" }]);
    // The other edition's names are not "new names".
    expect(comebackNews(rec, NAMES, "arabic").renamed).toEqual([]);
  });

  it("shows nothing new from no record, or from a record with no names", () => {
    expect(comebackNews(null, NAMES, "normal")).toEqual({ newCards: [], renamed: [] });
    expect(comebackNews({ day: "2026-11-01", ed: "normal", names: {} }, NAMES, "normal")).toEqual({ newCards: [], renamed: [] });
  });
});

describe("the record", () => {
  it("round-trips through storage", () => {
    const s = store();
    const rec: LastPlayed = lastPlayedNow("2026-12-03", NAMES, "arabic");
    writeLastPlayed(s, rec);
    expect(readLastPlayed(s)).toEqual(rec);
  });

  it("reads anything odd as no record, and never throws", () => {
    expect(readLastPlayed(store({ [LAST_PLAYED_KEY]: "{not json" }))).toBeNull();
    expect(readLastPlayed(store({ [LAST_PLAYED_KEY]: JSON.stringify({ day: "yesterday" }) }))).toBeNull();
    expect(readLastPlayed(null)).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLastPlayed(throwing)).toBeNull();
    expect(() => writeLastPlayed(throwing, lastPlayedNow("2026-12-03", NAMES, "normal"))).not.toThrow();
    // Odd names are dropped, the rest kept.
    const rec = readLastPlayed(store({ [LAST_PLAYED_KEY]: JSON.stringify({ day: "2026-12-03", ed: "x", names: { knight: "Knight", bad: 7 } }) }));
    expect(rec).toEqual({ day: "2026-12-03", ed: "normal", names: { knight: "Knight" } });
  });
});

describe("names retired by the owner's rule (round 10)", () => {
  it("a card whose old name named a real corps or title is not listed as renamed: the sheet would show the old name", async () => {
    const { comebackNews } = await import("./comeback");
    const rec = { day: "2026-11-01", ed: "arabic" as const, names: { musketeer: "إنكشاري", "mega-knight": "أمير المماليك", knight: "فارس قديم" } };
    const now: [string, string][] = [["musketeer", "حامل البندقية"], ["mega-knight", "فارس الرعد"], ["knight", "فارس"]];
    const news = comebackNews(rec, now, "arabic");
    expect(news.renamed.map((r) => r.id)).toEqual(["knight"]);
  });
});

