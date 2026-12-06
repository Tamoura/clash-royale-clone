/**
 * The Helper and Slower pace switches (S55), each player's own on this
 * tablet: one small JSON blob under "cr-clone-helper".
 *
 * - allowed: a grown-up turned "Helper and slower pace" on for this player
 *   in the Grown-ups corner (behind the grown-up check). Off for every
 *   player until a grown-up turns it on.
 * - helper, slower: the child's own two switches in Battle setup, shown
 *   only while allowed. Both come on when a grown-up allows them (a
 *   grown-up who turns this on for a 6-year-old means it to help at once,
 *   and the child may not find the switches), and the child can turn
 *   either off, and on again, without a grown-up.
 *
 * A device key that each player keeps their own of (saveKeys.ts
 * perPlayer): a grown-up decides this for a child on this tablet, so it
 * never travels in a save code, and a sibling never inherits it. Every
 * read goes to storage; a storage that is missing or throws reads as off.
 */

export const HELPER_KEY = "cr-clone-helper";

export interface HelperSettings {
  v: 1;
  /** A grown-up allowed the Helper and Slower pace for this player. */
  allowed: boolean;
  /** The child's Helper switch (counts only while allowed). */
  helper: boolean;
  /** The child's Slower pace switch (counts only while allowed). */
  slower: boolean;
}

export const HELPER_DEFAULTS: Readonly<HelperSettings> = Object.freeze({ v: 1, allowed: false, helper: true, slower: true });

/** Where the switches live (localStorage; a test passes its own). */
export interface HelperStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function pageStore(): HelperStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

/** Anything (a stored blob, a patch) as valid settings over `base`. */
export function sanitizeHelper(raw: unknown, base: Readonly<HelperSettings> = HELPER_DEFAULTS): HelperSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { v: 1, allowed: bool(r.allowed, base.allowed), helper: bool(r.helper, base.helper), slower: bool(r.slower, base.slower) };
}

/** This player's switches now (off when nothing is stored or storage is blocked). */
export function helperSettings(store: HelperStore | null = pageStore()): HelperSettings {
  try {
    const raw = store?.getItem(HELPER_KEY);
    return raw ? sanitizeHelper(JSON.parse(raw)) : { ...HELPER_DEFAULTS };
  } catch {
    return { ...HELPER_DEFAULTS };
  }
}

const listeners = new Set<(s: Readonly<HelperSettings>) => void>();

function save(next: HelperSettings, store: HelperStore | null): HelperSettings {
  try {
    store?.setItem(HELPER_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: this page still follows the change.
  }
  for (const fn of [...listeners]) {
    try {
      fn(next);
    } catch (err) {
      console.error("helper settings listener failed", err);
    }
  }
  return next;
}

/**
 * The grown-up's switch. Turning it on turns both of the child's switches
 * on (the grown-up means them to help now), so what a grown-up allows is
 * what the child gets at first; turning it off leaves the child's two
 * switches stored but unused.
 */
export function setHelperAllowed(allowed: boolean, store: HelperStore | null = pageStore()): HelperSettings {
  const now = helperSettings(store);
  const next: HelperSettings = allowed && !now.allowed ? { v: 1, allowed: true, helper: true, slower: true } : { ...now, allowed };
  return save(next, store);
}

/** The child's own switch in Battle setup ("helper" or "slower"). */
export function setHelperSwitch(which: "helper" | "slower", on: boolean, store: HelperStore | null = pageStore()): HelperSettings {
  return save({ ...helperSettings(store), [which]: on }, store);
}

/** Hear every change made on this page; returns the unsubscribe function. */
export function onHelperSettings(fn: (s: Readonly<HelperSettings>) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Is the Helper on for this player (allowed by a grown-up, and the child's switch on)? */
export function helperOn(store: HelperStore | null = pageStore()): boolean {
  const s = helperSettings(store);
  return s.allowed && s.helper;
}

/** Is Slower pace on for this player? */
export function slowerOn(store: HelperStore | null = pageStore()): boolean {
  const s = helperSettings(store);
  return s.allowed && s.slower;
}
