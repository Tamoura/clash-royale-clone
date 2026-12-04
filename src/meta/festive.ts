/**
 * Ramadan and Eid, from the tablet's own calendar (S50). Golden Age only;
 * the callers check the edition and the "Seasonal decorations" switch.
 *
 * The Islamic date comes from the browser's own Intl calendar data: the
 * Umm al-Qura calendar first, the plain Islamic calendar where that one is
 * missing, and nothing at all (no decorations, no keepsake, no error) on a
 * browser that has neither. It works offline and nothing is fetched.
 *
 * The windows, in the tablet's Islamic calendar (see FESTIVE_WINDOWS):
 *
 * - Ramadan: from 28 Sha'ban to the last day of Ramadan. The official
 *   calendar can differ by a day from local moon sighting, the first night
 *   is the evening before the first fast, and families hang lanterns in the
 *   days before, so the lanterns go up two or three days early.
 * - Eid al-Fitr: 1 to 4 Shawwal (the three days of Eid and one more, in
 *   case the local Eid starts a day after the tablet's calendar).
 * - Eid al-Adha: 10 to 14 Dhu al-Hijjah (the four days of Eid and one
 *   more, for the same reason).
 *
 * An Eid window never starts early: a greeting a day late is kinder than
 * one on the last day of the fast or on the Day of Arafah, and the
 * keepsake waits for whichever Eid comes next, so there is nothing to miss.
 * The pure functions take a Date and a calendar reader, so tests set any
 * day they like and never depend on today.
 */

/** What a day is: Ramadan, an Eid, or (null) neither. */
export type FestiveDay = "ramadan" | "eid";

/** A festive day with the occasion it belongs to ("ramadan-1447", "eid-1447-10", "eid-1447-12"). */
export interface Festive {
  day: FestiveDay;
  /** One id per Ramadan or Eid: a greeting shows once per id, a keepsake records the id it came at. */
  id: string;
}

/** A day in the tablet's Islamic calendar. */
export interface HijriDate {
  year: number;
  /** 1 Muharram .. 12 Dhu al-Hijjah (8 Sha'ban, 9 Ramadan, 10 Shawwal). */
  month: number;
  day: number;
  /** The calendar the browser used (an "islamic" variant). */
  calendar: string;
}

/** The months the windows use. */
export const SHABAN = 8;
export const RAMADAN = 9;
export const SHAWWAL = 10;
export const DHU_AL_HIJJAH = 12;

/** The windows, as [month, first day, last day] in the tablet's Islamic calendar. */
export const FESTIVE_WINDOWS = Object.freeze({
  /** The lanterns go up on 28 Sha'ban and stay through the whole of Ramadan. */
  ramadanEve: [SHABAN, 28, 30],
  ramadan: [RAMADAN, 1, 30],
  /** Eid al-Fitr: three days and one more. */
  eidFitr: [SHAWWAL, 1, 4],
  /** Eid al-Adha: four days and one more. */
  eidAdha: [DHU_AL_HIJJAH, 10, 14],
} as const satisfies Record<string, readonly [number, number, number]>);

/** The calendars tried, in order. */
export const CALENDARS = ["islamic-umalqura", "islamic"] as const;

/** The slice of Intl.DateTimeFormat the reader needs (tests pass a fake). */
export interface CalendarFormat {
  resolvedOptions(): { calendar?: string };
  formatToParts(date: Date): { type: string; value: string }[];
}

/** Makes a formatter for a calendar; may throw or return null where there is none. */
export type FormatMaker = (calendar: string) => CalendarFormat | null;

/** The browser's own formatter (Latin digits, so the parts parse the same everywhere). */
export const browserFormat: FormatMaker = (calendar) => {
  if (typeof Intl === "undefined" || typeof Intl.DateTimeFormat !== "function") return null;
  return new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, { year: "numeric", month: "numeric", day: "numeric" });
};

/**
 * The tablet's Islamic date for `date` (its local day), or null when the
 * browser has no Islamic calendar. A browser that does not know a calendar
 * quietly formats in the Gregorian one: the resolved calendar says so, and
 * that one is skipped.
 */
export function readHijri(date: Date, make: FormatMaker = browserFormat): HijriDate | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  for (const calendar of CALENDARS) {
    try {
      const f = make(calendar);
      if (!f) continue;
      const used = String(f.resolvedOptions().calendar ?? "");
      if (!used.startsWith("islamic")) continue;
      const parts = f.formatToParts(date);
      const num = (type: string): number => {
        const p = parts.find((x) => x.type === type);
        return p && /^\d{1,4}$/.test(p.value) ? Number(p.value) : NaN;
      };
      const year = num("year");
      const month = num("month");
      const day = num("day");
      if (!(year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 30)) continue;
      return { year, month, day, calendar: used };
    } catch {
      // No such calendar here, or no formatToParts: try the next, then give up quietly.
    }
  }
  return null;
}

const within = (h: HijriDate, [month, first, last]: readonly [number, number, number]): boolean =>
  h.month === month && h.day >= first && h.day <= last;

/** Ramadan, an Eid or neither, for a day in the Islamic calendar. */
export function festiveOfHijri(h: HijriDate | null): Festive | null {
  if (!h) return null;
  const w = FESTIVE_WINDOWS;
  if (within(h, w.ramadanEve) || within(h, w.ramadan)) return { day: "ramadan", id: `ramadan-${h.year}` };
  if (within(h, w.eidFitr)) return { day: "eid", id: `eid-${h.year}-${SHAWWAL}` };
  if (within(h, w.eidAdha)) return { day: "eid", id: `eid-${h.year}-${DHU_AL_HIJJAH}` };
  return null;
}

/** The seam: a Date in, Ramadan, an Eid or neither out (with its occasion id). */
export function festiveOf(date: Date, make: FormatMaker = browserFormat): Festive | null {
  return festiveOfHijri(readHijri(date, make));
}

/** The same, as just "ramadan" / "eid" / null. */
export function festiveDayOf(date: Date, make: FormatMaker = browserFormat): FestiveDay | null {
  return festiveOf(date, make)?.day ?? null;
}

// ---- What shows ----------------------------------------------------------------------

/** What the decorations do today. */
export interface FestiveState {
  /** Ramadan, an Eid or neither (null), from the calendar; null in Classic. */
  festive: Festive | null;
  /** The Golden Age with "Seasonal decorations" on: anything may show (a greeting, the keepsake). */
  allowed: boolean;
  /** Ramadan's lanterns and dusk sky are up. */
  decorations: boolean;
}

/** The rule: the Golden Age, the "Seasonal decorations" switch on, and Ramadan for the lanterns. */
export function festiveState(festive: Festive | null, golden: boolean, seasonal: boolean): FestiveState {
  const allowed = golden && seasonal;
  return { festive: golden ? festive : null, allowed, decorations: allowed && festive?.day === "ramadan" };
}

// ---- Staging (test-hook builds only) ------------------------------------------------

/**
 * A staged day for pictures and browser checks. Only the hook build sets it
 * (main.ts, under import.meta.env.DEV: `?festive=` and window.__cr.festive);
 * the shipped game never does, so there it always follows the calendar.
 */
let staged: Festive | null | undefined;

/** "ramadan", "eid", "none" or "auto", each optionally with ":<id>" ("eid:eid-1447-12"). */
export function parseStaged(raw: string | null | undefined): Festive | null | undefined {
  if (!raw) return undefined;
  const [kind, id] = raw.split(":", 2);
  if (kind === "auto") return undefined;
  if (kind === "none") return null;
  if (kind === "ramadan" || kind === "eid") {
    const safeId = id && /^[a-z0-9-]{1,40}$/.test(id) ? id : `${kind}-staged`;
    return { day: kind, id: safeId };
  }
  return undefined;
}

/** Stage a day (undefined follows the calendar again). */
export function stageFestive(f: Festive | null | undefined): void {
  staged = f === undefined ? undefined : f && { ...f };
}

/** Today's festive day: the staged one in a hook build, else the calendar's. */
export function festiveNow(now: Date = new Date(), make: FormatMaker = browserFormat): Festive | null {
  return staged !== undefined ? staged : festiveOf(now, make);
}
