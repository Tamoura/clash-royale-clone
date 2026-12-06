/**
 * Pieces of the game that load when they are first needed (round 10, "a
 * lighter start"): the screens a child opens from Home (the Adventure Trail,
 * Four Banners, Family turns, Watch, the Studio, the Grown-ups corner...)
 * are their own files, so the first download is only what the first screen
 * and the first battle need. The pieces themselves are listed in
 * src/app/pieces.ts; src/ui/pieceWait.ts opens one with a short wait (and a
 * kind "did not load" message with Try again).
 *
 * Offline play is unchanged: the build's service worker precaches every file
 * the build emits (src/app/swStamp.ts), these pieces included, and once Home
 * is up the pieces are loaded quietly in idle time (warmPieces below), so a
 * screen is normally ready before a child taps it.
 *
 * Nothing here talks to anything but the game's own files.
 */

/** One piece: a module loaded on first use. */
export interface Piece<M> {
  /** A short name, for the problem log and tests ("adventure", "studio"). */
  readonly name: string;
  /** The module once it has loaded, else null (so a loaded piece opens at once). */
  now(): M | null;
  /**
   * Load it: one load at a time, the module kept once in. A load that fails
   * (no connection on a first visit) is forgotten, so the next call tries
   * the network again.
   */
  load(): Promise<M>;
}

const made: Piece<unknown>[] = [];

/** A piece loaded by `importer` (a dynamic import of one module). */
export function piece<M>(name: string, importer: () => Promise<M>): Piece<M> {
  let mod: M | null = null;
  let loading: Promise<M> | null = null;
  const p: Piece<M> = {
    name,
    now: () => mod,
    load() {
      if (mod) return Promise.resolve(mod);
      if (!loading) {
        loading = importer().then(
          (m) => {
            mod = m;
            loading = null;
            return m;
          },
          (err: unknown) => {
            loading = null;
            throw err;
          },
        );
      }
      return loading;
    },
  };
  made.push(p as Piece<unknown>);
  return p;
}

/** Every piece made so far (src/app/pieces.ts makes them all when it is imported). */
export function allPieces(): readonly Piece<unknown>[] {
  return made;
}

/** What the quiet warm-up needs from the page (fakes in tests). */
export interface WarmDeps {
  /** Run `fn` in idle time (requestIdleCallback, else a short timeout). */
  idle(fn: () => void): void;
  /** Run `fn` after `ms`. */
  later(fn: () => void, ms: number): void;
  /** False while a battle is on screen: a piece never loads under a battle's frames. */
  calm(): boolean;
  /** False once the page is gone (a test's fake page torn down): nothing more runs. */
  alive(): boolean;
}

/** The warm-up starts this long after it is asked to (Home is up and drawn by then). */
export const WARM_START_MS = 2500;
/** While a battle is on screen, the warm-up looks again this often. */
export const WARM_RECHECK_MS = 4000;

/**
 * Load every piece quietly, one at a time in idle time, never under a
 * battle. A piece that fails to load is skipped (it is tried again when a
 * child opens it). Returns a stop function.
 */
export function warmPieces(pieces: readonly Piece<unknown>[], deps: WarmDeps): () => void {
  let stopped = false;
  let i = 0;
  const step = (): void => {
    if (stopped || !deps.alive()) return;
    while (i < pieces.length && pieces[i].now()) i++;
    if (i >= pieces.length) return;
    if (!deps.calm()) {
      deps.later(step, WARM_RECHECK_MS);
      return;
    }
    deps.idle(() => {
      if (stopped || !deps.alive()) return;
      if (!deps.calm()) {
        deps.later(step, WARM_RECHECK_MS);
        return;
      }
      const next = pieces[i++];
      next.load().then(step, step);
    });
  };
  deps.later(step, WARM_START_MS);
  return () => {
    stopped = true;
  };
}
