/**
 * "Welcome back!" (S37): after a long gap, measured on this tablet only, a
 * short sheet shows the cards and names that are new since the child last
 * played here and offers a warm-up match. There is no gift for coming back,
 * and nothing ever says how long the child was away.
 *
 * The record ('cr-clone-last-played', device class: it never travels in a
 * save code) holds the last day Home was open on this tablet and the card
 * names the child saw then, in the edition they saw them in. A new card is
 * one the game has now that the record does not; a new name is a card whose
 * name changed in the same edition. A tablet with no record yet (a new
 * player, a save just moved here, the first day of this version) starts
 * one and shows nothing.
 */

/** Where the record lives (device class, registered in saveKeys.ts). */
export const LAST_PLAYED_KEY = "cr-clone-last-played";

/**
 * The gap that counts as "a long time" here: three weeks. A child who plays
 * at weekends, or misses a week or two for a trip or a busy school spell,
 * never sees the sheet; one back after a long holiday or an illness does.
 * Three weeks is also long enough that a new month (a new season) has
 * usually begun, so there is often something new to show.
 */
export const WELCOME_BACK_DAYS = 21;

export interface LastPlayed {
  /** The last day Home was open on this tablet ("2026-12-03", the local date). */
  day: string;
  /** The edition the names below were read in. */
  ed: "normal" | "arabic";
  /** Every collectible card's name as the child saw it then, by id. */
  names: Record<string, string>;
}

/** The slice of Storage the record needs (injectable for tests). */
export interface ComebackStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Read the record; anything unreadable or malformed reads as none. */
export function readLastPlayed(store: ComebackStore | null): LastPlayed | null {
  let raw: string | null = null;
  try {
    raw = store?.getItem(LAST_PLAYED_KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LastPlayed>;
    if (!v || typeof v !== "object" || typeof v.day !== "string" || !DAY_RE.test(v.day)) return null;
    const ed = v.ed === "arabic" ? "arabic" : "normal";
    const names: Record<string, string> = {};
    if (v.names && typeof v.names === "object") {
      for (const [k, n] of Object.entries(v.names)) if (typeof n === "string" && n.length <= 60) names[k] = n;
    }
    return { day: v.day, ed, names };
  } catch {
    return null;
  }
}

/** Save the record; a full or blocked storage just tries again on the next visit. */
export function writeLastPlayed(store: ComebackStore | null, rec: LastPlayed): void {
  try {
    store?.setItem(LAST_PLAYED_KEY, JSON.stringify(rec));
  } catch {
    // storage full or blocked: nothing to show, nothing lost
  }
}

/** Whole days from day `a` to day `b` (date keys, local calendar days). NaN if either is malformed. */
export function daysBetween(a: string, b: string): number {
  const pa = DAY_RE.exec(a);
  const pb = DAY_RE.exec(b);
  if (!pa || !pb) return Number.NaN;
  const ta = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]));
  const tb = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]));
  return Math.round((tb - ta) / 86_400_000);
}

/** Is it a long gap since the record's day? A clock set back never counts. */
export function welcomeBackDue(rec: LastPlayed | null, today: string): boolean {
  if (!rec) return false;
  const gap = daysBetween(rec.day, today);
  return Number.isFinite(gap) && gap >= WELCOME_BACK_DAYS;
}

export interface ComebackNews {
  /** Cards the game has now that the child had never seen here, in catalogue order. */
  newCards: string[];
  /** Cards whose name changed (same edition), in catalogue order. */
  renamed: { id: string; from: string; to: string }[];
}

/**
 * What is new since the record: `now` is every collectible card's name
 * today, in catalogue order, in edition `ed`. A record with no names (an
 * odd one) shows nothing new rather than every card.
 */
export function comebackNews(rec: LastPlayed | null, now: ReadonlyArray<readonly [string, string]>, ed: "normal" | "arabic"): ComebackNews {
  const out: ComebackNews = { newCards: [], renamed: [] };
  if (!rec || Object.keys(rec.names).length === 0) return out;
  for (const [id, name] of now) {
    const was = rec.names[id];
    if (was === undefined) out.newCards.push(id);
    else if (rec.ed === ed && was !== name && !RETIRED_NAMES.includes(was)) out.renamed.push({ id, from: was, to: name });
  }
  return out;
}

/**
 * Names taken away because they named a real corps or title (round 10):
 * a sheet that says "was: …" would show them once more, so a card that
 * carried one is not listed as renamed (round 10's What's new names it).
 */
export const RETIRED_NAMES: readonly string[] = ["إنكشاري", "أمير المماليك"];

/** The record for today: the day, the edition and the names the child sees now. */
export function lastPlayedNow(today: string, now: ReadonlyArray<readonly [string, string]>, ed: "normal" | "arabic"): LastPlayed {
  return { day: today, ed, names: Object.fromEntries(now) };
}
