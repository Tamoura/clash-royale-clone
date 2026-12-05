/**
 * Waking the game server (S22). A free host puts the game server to sleep
 * when nobody plays, so the first friend game of an evening used to find it
 * asleep and show a red "Couldn't reach the game server".
 *
 * - When Play a friend opens (Home's button, Battle setup's friend row, or
 *   the lobby itself), one plain GET to the relay's existing /healthz starts
 *   it waking: no body, no cookies, no referrer, nothing about the child,
 *   and the answer is never read. Never when the game starts up, never
 *   while a grown-up has switched friend games off (app/grownUps.ts), and
 *   at most once a minute however often the screen opens.
 * - While it wakes, a connection that never opened is not an error: for
 *   about the first 75 seconds of trying the lobby says so gently and tries
 *   again by itself, waiting a little longer each time (wakeRetry below).
 *   After that it stops and offers Try again.
 *
 * The relay and its messages are unchanged: /healthz has always been there
 * for the host's own health check.
 */
import { onlineAllowed } from "../app/grownUps";

/** How long a failed connection reads as "waking up" (and is tried again by itself). */
export const WAKE_WINDOW_MS = 75_000;
/** The waits between tries, a little longer each time; the last one repeats. */
export const RETRY_DELAYS_MS: readonly number[] = [2000, 3000, 5000, 8000, 12_000, 15_000];
/** One wake-up request per this long, however often Play a friend opens. */
export const WAKE_AGAIN_AFTER_MS = 60_000;

/** The relay's health address for its socket address (ws -> http, wss -> https), or null. */
export function healthUrl(relayUrl: string | null | undefined): string | null {
  if (!relayUrl) return null;
  try {
    const u = new URL(relayUrl);
    if (u.protocol !== "ws:" && u.protocol !== "wss:") return null;
    return `${u.protocol === "wss:" ? "https:" : "http:"}//${u.host}/healthz`;
  } catch {
    return null;
  }
}

export interface WakeDeps {
  /** The relay's socket address (match/online.ts relayTarget().url). */
  relayUrl: string | null;
  fetch?: typeof fetch;
  now?: () => number;
  /** False while a grown-up has friend games off (default: the Grown-ups corner's switch). */
  allowed?: () => boolean;
}

let lastWakeAt = Number.NEGATIVE_INFINITY;

/** Tests only: forget the last wake-up. */
export function resetWakeForTests(): void {
  lastWakeAt = Number.NEGATIVE_INFINITY;
}

const clock = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * Start the game server waking: one GET to /healthz that carries nothing
 * (no credentials, no referrer, no body; the answer is not read). Returns
 * true when a request went out.
 */
export function wakeServer(deps: WakeDeps): boolean {
  if (!(deps.allowed ? deps.allowed() : onlineAllowed())) return false;
  const url = healthUrl(deps.relayUrl);
  const send = deps.fetch ?? (typeof fetch === "function" ? fetch : null);
  if (!url || !send) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  } catch {
    // no navigator: carry on
  }
  const now = (deps.now ?? clock)();
  if (now - lastWakeAt < WAKE_AGAIN_AFTER_MS) return false;
  lastWakeAt = now;
  try {
    void send(url, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    }).catch(() => undefined);
  } catch {
    // a fetch that throws at once (blocked): the lobby's own tries still wake it
  }
  return true;
}

/** The wait before try number `retry` (0 = the first try again). */
export function retryDelay(retry: number): number {
  return RETRY_DELAYS_MS[Math.min(Math.max(0, retry), RETRY_DELAYS_MS.length - 1)];
}

/**
 * After a connection that never opened: try again in `retryIn` ms while the
 * server may still be waking (inside the window that began with the first
 * try), else null: stop and offer Try again.
 */
export function wakeRetry(startedAt: number, now: number, retry: number): { retryIn: number } | null {
  if (now - startedAt >= WAKE_WINDOW_MS) return null;
  return { retryIn: retryDelay(retry) };
}
