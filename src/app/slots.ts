/**
 * UI slots: named places on shared screens that feature modules fill
 * without editing the screen's own code. The screen renders whatever is
 * registered; nothing registered means the screen looks exactly as before.
 */
import type { MatchEndPayload } from "./hooks";

/**
 * Home's slots: "battle-top" and "battle-bottom" on the Battle tab, "trail"
 * at the top of the Trail tab and "events" beside its tiles, "profile" on
 * the Me tab. (The Shop tab and its slot are gone: nothing is sold.)
 */
export type HomeSlot = "battle-top" | "battle-bottom" | "trail" | "events" | "profile";

/** Appends its content to host; may return a cleanup run when the home is rebuilt or left. */
export type HomeSlotRender = (host: HTMLElement) => void | (() => void);

const homeSlots = new Map<HomeSlot, HomeSlotRender[]>();

export function registerHomeSlot(slot: HomeSlot, render: HomeSlotRender): () => void {
  const list = homeSlots.get(slot) ?? [];
  homeSlots.set(slot, list);
  list.push(render);
  return () => {
    const i = list.indexOf(render);
    if (i >= 0) list.splice(i, 1);
  };
}

/**
 * Render every provider for slot into host, in registration order. Returns
 * one cleanup that runs all the providers' cleanups.
 */
export function renderHomeSlots(slot: HomeSlot, host: HTMLElement): () => void {
  const cleanups: (() => void)[] = [];
  for (const render of (homeSlots.get(slot) ?? []).slice()) {
    try {
      const done = render(host);
      if (typeof done === "function") cleanups.push(done);
    } catch (err) {
      console.error(`[slots] home slot ${slot} failed`, err);
    }
  }
  return () => {
    for (const fn of cleanups) fn();
  };
}

export type ResultExtra = (summary: MatchEndPayload) => HTMLElement | null;

interface ResultEntry {
  provider: ResultExtra;
  first: boolean;
}

const resultProviders: ResultEntry[] = [];

export interface ResultExtraOpts {
  /**
   * Shown before the other lines (the break reminder): on a phone the
   * result panel scrolls under its pinned Play again / OK, and the last
   * line is the one they cover as it opens.
   */
  first?: boolean;
}

/** Add a line/badge to the match result screen (null = nothing this time). */
export function registerResultExtra(provider: ResultExtra, opts: ResultExtraOpts = {}): () => void {
  const entry: ResultEntry = { provider, first: opts.first === true };
  resultProviders.push(entry);
  return () => {
    const i = resultProviders.indexOf(entry);
    if (i >= 0) resultProviders.splice(i, 1);
  };
}

/**
 * The extra result-screen elements for this match: the ones asked to come
 * first, then the rest, each in registration order (every provider is
 * still asked in registration order).
 */
export function resultExtras(summary: MatchEndPayload): HTMLElement[] {
  const head: HTMLElement[] = [];
  const out: HTMLElement[] = [];
  for (const { provider, first } of resultProviders.slice()) {
    try {
      const el = provider(summary);
      if (el) (first ? head : out).push(el);
    } catch (err) {
      console.error("[slots] result extra failed", err);
    }
  }
  return [...head, ...out];
}
