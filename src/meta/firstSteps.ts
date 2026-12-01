/**
 * A new player's first steps: how many trophy battles (ladder matches
 * against the computer) they have finished and won. The calm first Home
 * reads it: Challenges open after the first trophy win, and the "New
 * cards" sheet waits until five trophy battles, unless the save is older
 * than this record (it already had battles when the record began).
 *
 * Stored as 'cr-clone-first-steps' (progress: it travels in save codes).
 * A save without it is seeded once from what the save already holds: its
 * wins (lifetime achievement counter) and losses (profile card), less the
 * guided first battle, which pays out like a win but is a lesson.
 */

export const FIRST_STEPS_KEY = "cr-clone-first-steps";

/** Trophy battles a player needs before the "New cards" sheet shows (if not older than this record). */
export const NEW_CARDS_AFTER_BATTLES = 5;

export interface FirstSteps {
  /** Trophy battles finished: wins, losses and draws. */
  battles: number;
  /** Trophy battles won. */
  wins: number;
  /** The save already had battles when this record began: it started before the calm first Home. */
  veteran: boolean;
}

/** What a save already holds, for the one-time seed. */
export interface SeedFacts {
  /** Lifetime wins (achievement counter): every real solo win and friend win. */
  wins: number;
  /** Losses on the profile card. */
  losses: number;
  /** The guided first battle's win already paid out (it counts in `wins`). */
  tutorialPaid: boolean;
}

const whole = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** The record a save gets the first time it is read. */
export function seedFirstSteps(f: SeedFacts): FirstSteps {
  const lesson = f.tutorialPaid ? 1 : 0;
  const wins = Math.max(0, whole(f.wins) - lesson);
  const battles = wins + whole(f.losses);
  return { battles, wins, veteran: battles > 0 };
}

/** Parse the stored record; null when missing or unreadable (the caller seeds). */
export function parseFirstSteps(raw: string | null): FirstSteps | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<FirstSteps> | null;
    if (!v || typeof v !== "object") return null;
    const battles = whole(v.battles);
    return { battles, wins: Math.min(battles, whole(v.wins)), veteran: v.veteran === true };
  } catch {
    return null;
  }
}

/** One more trophy battle, won or not. */
export function recordTrophyBattle(s: FirstSteps, won: boolean): FirstSteps {
  return { ...s, battles: s.battles + 1, wins: s.wins + (won ? 1 : 0) };
}

/** Challenges open after the first trophy win. */
export const hasTrophyWin = (s: FirstSteps): boolean => s.wins >= 1;

/** The "New cards" sheet is for older saves, or after five trophy battles. */
export const newCardsDue = (s: FirstSteps): boolean => s.veteran || s.battles >= NEW_CARDS_AFTER_BATTLES;

export interface FirstStepsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Read the record, seeding (and storing) it once from `seed` when absent. */
export function loadFirstSteps(storage: FirstStepsStorage | null, seed: () => SeedFacts): FirstSteps {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(FIRST_STEPS_KEY) ?? null;
  } catch {
    raw = null;
  }
  const parsed = parseFirstSteps(raw);
  if (parsed) return parsed;
  const fresh = seedFirstSteps(seed());
  saveFirstSteps(storage, fresh);
  return fresh;
}

export function saveFirstSteps(storage: FirstStepsStorage | null, s: FirstSteps): void {
  try {
    storage?.setItem(FIRST_STEPS_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked: the count lives for this session
  }
}
