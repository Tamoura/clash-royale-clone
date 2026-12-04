/**
 * The grown-ups' switches (S51), on this tablet only: one small JSON blob
 * under "cr-clone-grown-ups" (a device key: it never goes into a save code,
 * and loading a save never changes it). Only the Grown-ups corner in
 * Settings writes it, behind the grown-up gate (ui/grownUpGate.ts).
 *
 * - online: friend games on this tablet (on by default). Off hides every
 *   way into a friend game (Home's Play a friend, Battle setup's Play
 *   online row, the lobby, invite links) and the game opens no connection
 *   to the game server. Every way in asks onlineAllowed() first.
 * - emoteMute: the friend's picture emotes stay hidden in every friend game
 *   (off by default). The battle menu's sound switch is a separate thing.
 * - breakMinutes: the break reminder on the results screen after about this
 *   much play (counted on this tablet, app/playClock.ts); 0 = off. On by
 *   default at 40 minutes (the owner's decision).
 *
 * Every read goes to storage, so a change made in another tab counts at
 * once; a storage that is missing or throws reads as the defaults.
 */

export const GROWN_UPS_KEY = "cr-clone-grown-ups";

/** The break reminder's choices: off, or after about 20, 40 or 60 minutes of play. */
export const BREAK_CHOICES = [0, 20, 40, 60] as const;
export type BreakMinutes = (typeof BREAK_CHOICES)[number];

export interface GrownUpSettings {
  v: 1;
  /** Friend games on this tablet. */
  online: boolean;
  /** Hide the friend's emotes in every friend game. */
  emoteMute: boolean;
  /** Minutes of play before the results screen suggests a break; 0 = never. */
  breakMinutes: BreakMinutes;
}

export const GROWN_UP_DEFAULTS: Readonly<GrownUpSettings> = Object.freeze({
  v: 1,
  online: true,
  emoteMute: false,
  breakMinutes: 40,
});

/** Where the switches live (localStorage; a test passes its own). */
export interface GrownUpStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function pageStore(): GrownUpStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

/** Coerce anything (a stored blob, a patch) into valid settings over `base`. */
export function sanitizeGrownUps(raw: unknown, base: Readonly<GrownUpSettings> = GROWN_UP_DEFAULTS): GrownUpSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const mins = r.breakMinutes;
  return {
    v: 1,
    online: bool(r.online, base.online),
    emoteMute: bool(r.emoteMute, base.emoteMute),
    breakMinutes: (BREAK_CHOICES as readonly unknown[]).includes(mins) ? (mins as BreakMinutes) : base.breakMinutes,
  };
}

/** The switches as stored now (the defaults when nothing is stored, or storage is blocked). */
export function grownUps(store: GrownUpStore | null = pageStore()): GrownUpSettings {
  try {
    const raw = store?.getItem(GROWN_UPS_KEY);
    return raw ? sanitizeGrownUps(JSON.parse(raw)) : { ...GROWN_UP_DEFAULTS };
  } catch {
    return { ...GROWN_UP_DEFAULTS };
  }
}

const listeners = new Set<(s: Readonly<GrownUpSettings>) => void>();

/** Change some switches: sanitised, saved, then every subscriber hears the new settings. */
export function setGrownUps(patch: Partial<Omit<GrownUpSettings, "v">>, store: GrownUpStore | null = pageStore()): GrownUpSettings {
  const next = sanitizeGrownUps(patch, grownUps(store));
  try {
    store?.setItem(GROWN_UPS_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: subscribers still hear it, so this page follows the change.
  }
  for (const fn of [...listeners]) {
    try {
      fn(next);
    } catch (err) {
      console.error("grown-ups listener failed", err);
    }
  }
  return next;
}

/** Hear every change made on this page; returns the unsubscribe function. */
export function onGrownUps(fn: (s: Readonly<GrownUpSettings>) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * May this tablet play friend games? Every way into online play asks this
 * first (Home's Play a friend, Battle setup, the lobby, invite links, the
 * session itself), and so must any new one, including any early wake-up
 * call to the game server. False: hide the way in, send nothing.
 */
export function onlineAllowed(store: GrownUpStore | null = pageStore()): boolean {
  return grownUps(store).online;
}

/** True when the friend's emotes stay hidden in friend games. */
export function friendEmotesMuted(store: GrownUpStore | null = pageStore()): boolean {
  return grownUps(store).emoteMute;
}
