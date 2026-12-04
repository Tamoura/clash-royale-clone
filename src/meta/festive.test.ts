import { afterEach, describe, expect, it } from "vitest";
import {
  DHU_AL_HIJJAH,
  FESTIVE_WINDOWS,
  RAMADAN,
  SHABAN,
  SHAWWAL,
  festiveDayOf,
  festiveNow,
  festiveOf,
  festiveOfHijri,
  parseStaged,
  readHijri,
  stageFestive,
  type CalendarFormat,
  type FormatMaker,
} from "./festive";

/** A fake browser calendar that always reads (year, month, day), resolved as `calendar`. */
function fixed(year: number, month: number, day: number, calendar = "islamic-umalqura"): CalendarFormat {
  return {
    resolvedOptions: () => ({ calendar }),
    formatToParts: () => [
      { type: "month", value: String(month) },
      { type: "literal", value: "/" },
      { type: "day", value: String(day) },
      { type: "literal", value: "/" },
      { type: "year", value: String(year) },
      { type: "literal", value: " " },
      { type: "era", value: "AH" },
    ],
  };
}

/** A browser that has only the Umm al-Qura calendar and reads every day as (y, m, d). */
const umalqura = (y: number, m: number, d: number): FormatMaker => (cal) => (cal === "islamic-umalqura" ? fixed(y, m, d) : null);
const ANY_DAY = new Date(2030, 0, 1, 12);
const on = (m: number, d: number, y = 1447) => festiveOf(ANY_DAY, umalqura(y, m, d));

describe("Ramadan and Eid from the tablet's calendar", () => {
  it("the lanterns go up on 28 Sha'ban, not before; those early days are marked, so the greeting waits", () => {
    expect(on(SHABAN, 27)).toBeNull();
    expect(on(SHABAN, 28)).toEqual({ day: "ramadan", id: "ramadan-1447", early: true });
    expect(on(SHABAN, 29)?.day).toBe("ramadan");
    expect(on(SHABAN, 30)).toEqual({ day: "ramadan", id: "ramadan-1447", early: true });
    expect(on(RAMADAN, 1)?.early).toBeUndefined();
  });

  it("Ramadan lasts to its last day, whether it has 29 or 30", () => {
    expect(on(RAMADAN, 1)).toEqual({ day: "ramadan", id: "ramadan-1447" });
    expect(on(RAMADAN, 29)?.day).toBe("ramadan");
    expect(on(RAMADAN, 30)).toEqual({ day: "ramadan", id: "ramadan-1447" });
  });

  it("Eid al-Fitr: 2 to 4 Shawwal, so never on the last day of a family's fast, even with Eid a day after the tablet's", () => {
    expect(on(RAMADAN, 30)?.day).not.toBe("eid");
    expect(on(SHAWWAL, 1)).toBeNull();
    expect(on(SHAWWAL, 2)).toEqual({ day: "eid", id: "eid-1447-10" });
    expect(on(SHAWWAL, 4)).toEqual({ day: "eid", id: "eid-1447-10" });
    expect(on(SHAWWAL, 5)).toBeNull();
  });

  it("Eid al-Adha: 11 to 14 Dhu al-Hijjah, so never on a family's Day of Arafah, even with Eid a day after the tablet's", () => {
    expect(on(DHU_AL_HIJJAH, 9)).toBeNull();
    expect(on(DHU_AL_HIJJAH, 10)).toBeNull();
    expect(on(DHU_AL_HIJJAH, 11)).toEqual({ day: "eid", id: "eid-1447-12" });
    expect(on(DHU_AL_HIJJAH, 14)).toEqual({ day: "eid", id: "eid-1447-12" });
    expect(on(DHU_AL_HIJJAH, 15)).toBeNull();
  });

  it("every other day is neither", () => {
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d <= 30; d++) {
        const f = on(m, d);
        const inRamadan = (m === SHABAN && d >= 28) || m === RAMADAN;
        const inEid = (m === SHAWWAL && d >= 2 && d <= 4) || (m === DHU_AL_HIJJAH && d >= 11 && d <= 14);
        expect(f?.day ?? null, `${d}/${m}`).toBe(inRamadan ? "ramadan" : inEid ? "eid" : null);
      }
    }
  });

  it("each occasion has its own id: one greeting per Ramadan, one per Eid", () => {
    expect(on(SHABAN, 28, 1447)?.id).toBe(on(RAMADAN, 30, 1447)?.id);
    expect(on(RAMADAN, 1, 1448)?.id).toBe("ramadan-1448");
    expect(on(SHAWWAL, 2)?.id).not.toBe(on(DHU_AL_HIJJAH, 11)?.id);
  });

  it("the windows are the ones the notes name", () => {
    expect(FESTIVE_WINDOWS).toEqual({
      ramadanEve: [8, 28, 30],
      ramadan: [9, 1, 30],
      eidFitr: [10, 2, 4],
      eidAdha: [12, 11, 14],
    });
  });

  it("as just a day: ramadan, eid or null", () => {
    expect(festiveDayOf(ANY_DAY, umalqura(1447, RAMADAN, 12))).toBe("ramadan");
    expect(festiveDayOf(ANY_DAY, umalqura(1447, SHAWWAL, 2))).toBe("eid");
    expect(festiveDayOf(ANY_DAY, umalqura(1447, 3, 2))).toBeNull();
  });
});

describe("reading the calendar", () => {
  it("prefers Umm al-Qura, and falls back to the plain Islamic calendar", () => {
    // This browser does not know Umm al-Qura: it quietly formats in the Gregorian calendar.
    const make: FormatMaker = (cal) => (cal === "islamic-umalqura" ? fixed(2026, 2, 18, "gregory") : fixed(1447, RAMADAN, 1, "islamic"));
    expect(readHijri(ANY_DAY, make)).toEqual({ year: 1447, month: RAMADAN, day: 1, calendar: "islamic" });
    expect(festiveDayOf(ANY_DAY, make)).toBe("ramadan");
    // Both there: Umm al-Qura wins.
    const both: FormatMaker = (cal) => (cal === "islamic-umalqura" ? fixed(1447, SHAWWAL, 2) : fixed(1447, RAMADAN, 30, "islamic"));
    expect(festiveDayOf(ANY_DAY, both)).toBe("eid");
  });

  it("takes another Islamic variant the browser resolves to", () => {
    const civil: FormatMaker = (cal) => (cal === "islamic" ? fixed(1447, SHAWWAL, 2, "islamic-civil") : fixed(2026, 1, 1, "gregory"));
    expect(readHijri(ANY_DAY, civil)?.calendar).toBe("islamic-civil");
  });

  it("a browser without an Islamic calendar marks nothing, quietly", () => {
    const gregorianOnly: FormatMaker = () => fixed(2026, 3, 20, "gregory");
    expect(readHijri(ANY_DAY, gregorianOnly)).toBeNull();
    expect(festiveOf(ANY_DAY, gregorianOnly)).toBeNull();
    const throws: FormatMaker = () => {
      throw new RangeError("Invalid calendar");
    };
    expect(festiveOf(ANY_DAY, throws)).toBeNull();
    const none: FormatMaker = () => null;
    expect(festiveOf(ANY_DAY, none)).toBeNull();
    const noParts: FormatMaker = () => ({ resolvedOptions: () => ({ calendar: "islamic-umalqura" }) }) as unknown as CalendarFormat;
    expect(festiveOf(ANY_DAY, noParts)).toBeNull();
    const oddDigits: FormatMaker = () => ({
      resolvedOptions: () => ({ calendar: "islamic-umalqura" }),
      formatToParts: () => [{ type: "month", value: "٩" }, { type: "day", value: "١" }, { type: "year", value: "١٤٤٧" }],
    });
    expect(festiveOf(ANY_DAY, oddDigits)).toBeNull();
    expect(festiveOf(new Date(Number.NaN), umalqura(1447, RAMADAN, 1))).toBeNull();
  });

  it("this test machine's own Umm al-Qura data agrees on fixed days of 2026 (never today)", () => {
    const real = (y: number, m: number, d: number) => festiveOf(new Date(y, m - 1, d, 12));
    // Only where the runtime has the calendar (Node ships full ICU).
    if (!readHijri(new Date(2026, 1, 18, 12))) return;
    expect(readHijri(new Date(2026, 1, 18, 12))).toMatchObject({ year: 1447, month: RAMADAN, day: 1 });
    expect(real(2026, 2, 14)).toBeNull(); // 26 Sha'ban
    expect(real(2026, 2, 16)).toEqual({ day: "ramadan", id: "ramadan-1447", early: true }); // 28 Sha'ban
    expect(real(2026, 3, 19)?.day).toBe("ramadan"); // 30 Ramadan
    expect(real(2026, 3, 20)).toBeNull(); // 1 Shawwal: the window opens the next day
    expect(real(2026, 3, 21)).toEqual({ day: "eid", id: "eid-1447-10" }); // 2 Shawwal
    expect(real(2026, 3, 23)?.day).toBe("eid"); // 4 Shawwal
    expect(real(2026, 3, 24)).toBeNull(); // 5 Shawwal
    expect(real(2026, 5, 26)).toBeNull(); // the Day of Arafah
    expect(real(2026, 5, 27)).toBeNull(); // 10 Dhu al-Hijjah: the window opens the next day
    expect(real(2026, 5, 28)).toEqual({ day: "eid", id: "eid-1447-12" }); // 11 Dhu al-Hijjah
    expect(real(2026, 5, 31)?.day).toBe("eid"); // 14 Dhu al-Hijjah
    expect(real(2026, 6, 1)).toBeNull();
  });

  it("works from a Hijri date alone (no calendar at all reads as nothing)", () => {
    expect(festiveOfHijri(null)).toBeNull();
    expect(festiveOfHijri({ year: 1450, month: RAMADAN, day: 3, calendar: "islamic" })).toEqual({ day: "ramadan", id: "ramadan-1450" });
  });
});

describe("staging a day (test-hook builds only)", () => {
  afterEach(() => stageFestive(undefined));

  it("parses ?festive= values", () => {
    expect(parseStaged("ramadan")).toEqual({ day: "ramadan", id: "ramadan-staged" });
    expect(parseStaged("eid:eid-1447-12")).toEqual({ day: "eid", id: "eid-1447-12" });
    expect(parseStaged("eid:Bad Id!")).toEqual({ day: "eid", id: "eid-staged" });
    expect(parseStaged("none")).toBeNull();
    expect(parseStaged("auto")).toBeUndefined();
    expect(parseStaged("diwali")).toBeUndefined();
    expect(parseStaged(null)).toBeUndefined();
  });

  it("a staged day wins over the calendar until it is cleared", () => {
    const ramadan = umalqura(1447, RAMADAN, 5);
    expect(festiveNow(ANY_DAY, ramadan)?.day).toBe("ramadan");
    stageFestive({ day: "eid", id: "eid-x" });
    expect(festiveNow(ANY_DAY, ramadan)).toEqual({ day: "eid", id: "eid-x" });
    stageFestive(null);
    expect(festiveNow(ANY_DAY, ramadan)).toBeNull();
    stageFestive(undefined);
    expect(festiveNow(ANY_DAY, ramadan)?.day).toBe("ramadan");
  });
});
