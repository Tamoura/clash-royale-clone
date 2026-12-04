/**
 * Play time for the break reminder (S51), counted on this tablet only and
 * never sent anywhere: "cr-clone-play-clock", a device key that never goes
 * into a save code.
 *
 * What counts: time the game is on screen and being played, in battles and
 * in menus. Time with the page hidden (another app, the screen off) never
 * counts, nor do menus left alone for more than a few minutes. A battle
 * always counts while it is on screen.
 *
 * A real break starts the count again: ten minutes or more without any
 * counted play (the game closed, hidden or left alone). So does showing the
 * reminder, which then waits for another full stretch of play.
 *
 * Pure and clock-injected: the wiring (ui/breakReminder.ts) says when the
 * page is visible and in a battle; tests pass their own clock and store.
 */
import type { KV } from "../meta/kv";

export const PLAY_CLOCK_KEY = "cr-clone-play-clock";
/** This long without counted play is a break: the count starts again. */
export const BREAK_GAP_MS = 10 * 60_000;
/** Menus count only this long after the last touch or key (battles always count). */
export const IDLE_MS = 3 * 60_000;
/** The most one step may add: a page frozen while "visible" (a sleeping tablet) adds no more. */
export const MAX_STEP_MS = 60_000;

interface Stored {
  v: 1;
  /** Play counted since the last break, ms. */
  ms: number;
  /** When play was last counted (wall clock, ms). */
  at: number;
}

export interface PlayClockDeps {
  now: () => number;
  store: KV | null;
}

export class PlayClock {
  private ms = 0;
  /** When play was last counted. */
  private at = 0;
  /** The last step's time, and whether the stretch since then counts. */
  private last: number;
  private counting = false;

  constructor(private readonly deps: PlayClockDeps) {
    this.last = deps.now();
    this.load();
  }

  /** Read the stored count again (another tab may have played meanwhile). */
  load(): void {
    const s = read(this.deps.store);
    this.ms = s?.ms ?? 0;
    this.at = s?.at ?? 0;
  }

  /**
   * Move the clock to now: the stretch since the last step is added when it
   * counted (capped at MAX_STEP_MS), and `counting` says whether the
   * stretch from now on does. Call it on every change (page shown or
   * hidden, a battle starting or ending, a touch after a quiet spell) and
   * now and then (every few seconds) while the page is open.
   */
  step(counting: boolean): void {
    const now = this.deps.now();
    const gap = now - this.last;
    if (this.counting && gap >= BREAK_GAP_MS) {
      // The page stood still that long (a tablet asleep with the game open): a break.
      this.ms = 0;
      this.at = now;
      this.save();
    } else if (this.counting && gap > 0) {
      // A long quiet spell before this play was a break: count afresh.
      if (this.at > 0 && this.last - this.at >= BREAK_GAP_MS) this.ms = 0;
      this.ms += Math.min(MAX_STEP_MS, gap);
      this.at = now;
      this.save();
    } else if (!this.counting && counting && this.at > 0 && now - this.at >= BREAK_GAP_MS && this.ms > 0) {
      // Play starts again after a break: count afresh.
      this.ms = 0;
      this.save();
    }
    this.counting = counting;
    this.last = now;
  }

  /** Play counted since the last break (ms), as of the last step. */
  played(): number {
    if (this.at > 0 && this.deps.now() - this.at >= BREAK_GAP_MS && !this.counting) return 0;
    return this.ms;
  }

  /** The reminder was shown: the next one waits for another full stretch of play. */
  restart(): void {
    this.ms = 0;
    this.at = this.deps.now();
    this.save();
  }

  private save(): void {
    try {
      this.deps.store?.setItem(PLAY_CLOCK_KEY, JSON.stringify({ v: 1, ms: Math.round(this.ms), at: this.at } satisfies Stored));
    } catch {
      // Storage blocked or full: this page keeps counting in memory.
    }
  }
}

function read(store: KV | null): Stored | null {
  try {
    const raw = store?.getItem(PLAY_CLOCK_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Stored>;
    const ms = Number(s.ms);
    const at = Number(s.at);
    if (!Number.isFinite(ms) || !Number.isFinite(at) || ms < 0 || at < 0) return null;
    // A day of play in one count is a broken value: start again.
    return { v: 1, ms: Math.min(ms, 24 * 3_600_000), at };
  } catch {
    return null;
  }
}

/** True when `played` ms of play reaches a reminder set at `minutes` (0: never). */
export function breakDue(played: number, minutes: number): boolean {
  return minutes > 0 && played >= minutes * 60_000;
}
