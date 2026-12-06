/**
 * Opening a screen that loads on first use (src/app/lazy.ts, the pieces in
 * src/app/pieces.ts). A piece already in opens at once, exactly as before.
 * One still loading gets a short wait: taps are held (so a second tap never
 * opens it twice) and, if it takes more than a moment, a small "Loading…"
 * card with the boot splash's moving bar shows. A piece that cannot load
 * (no connection before the game was ready offline) never shows an error: a
 * kind "This part did not load" message offers Try again or Back, and the
 * child stays where they were. Words in both editions (tr()).
 */
import { on, registerSimHold } from "../app/hooks";
import { allPieces, warmPieces, type Piece } from "../app/lazy";
import { problemLog } from "../app/problemLog";
import { confirm } from "./components";
import { tr } from "./i18n";
import { reducedMotion } from "./prefs";

/** The "Loading…" card shows only after this long (a piece from the offline store is in well before). */
export const WAIT_SHOW_MS = 300;
/** A load still going after this long is treated as failed: the kind message, with Try again. */
export const WAIT_GIVE_UP_MS = 15_000;

/** The words (pure, tested; tr() picks the edition's). */
export function pieceWords(): { loading: string; title: string; body: string; again: string; back: string } {
  return {
    loading: tr("Loading…", "جارٍ التحميل…"),
    title: tr("Oops! This part did not load", "عذرًا! لم يُحمَّل هذا الجزء"),
    body: tr(
      "Check that the internet is on, then try again.",
      "تأكَّد أن الإنترنت يعمل، ثم حاول مرة أخرى.",
    ),
    again: tr("Try again", "حاول مجددًا"),
    back: tr("Back", "رجوع"),
  };
}

/**
 * Bumped whenever another screen takes over (Home drawn again is still
 * Home): a piece that lands after that does not open over it.
 */
let screens = 0;
let screenId = "";
/** What the scene shows now: the quiet warm-up never loads a piece under a battle. */
let sceneMode = "none";
on("screen", (s) => {
  if (s.id !== screenId) screens++;
  screenId = s.id;
  sceneMode = s.sceneMode;
});
/** Bumped by every open: only the latest one a child asked for opens. */
let asks = 0;
/**
 * Kind messages up now. A solo battle under one waits (round 10 review: a
 * new player's guided battle whose file failed ran its clock, empty, under
 * the message); it goes on once the child taps Try again or Back.
 */
let messagesUp = 0;
registerSimHold(() => messagesUp > 0);
/** The wait on screen now, if any. */
let waiting: { el: HTMLElement; done: () => void } | null = null;

function showWait(): { el: HTMLElement; done: () => void } {
  waiting?.done();
  const el = document.createElement("div");
  el.className = "piece-wait";
  if (reducedMotion()) el.classList.add("is-still");
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  const card = document.createElement("div");
  card.className = "piece-wait__card";
  const bar = document.createElement("div");
  bar.className = "piece-wait__bar";
  bar.setAttribute("aria-hidden", "true");
  const text = document.createElement("p");
  text.className = "piece-wait__text";
  text.dir = "auto";
  text.textContent = pieceWords().loading;
  card.append(bar, text);
  el.appendChild(card);
  // Taps on the wait go nowhere (the screen under it stays as it is).
  el.addEventListener("click", (e) => e.stopPropagation());
  document.body.appendChild(el);
  const shown = setTimeout(() => el.classList.add("is-shown"), WAIT_SHOW_MS);
  const w = {
    el,
    done: () => {
      clearTimeout(shown);
      el.remove();
      if (waiting === w) waiting = null;
    },
  };
  waiting = w;
  return w;
}

/** A short wait is on screen (taps are held while it is). */
export function pieceWaiting(): boolean {
  return waiting !== null;
}

/**
 * Run `use` with piece `p`: at once when it is in, else after loading it
 * (the short wait above). It does not run if another screen took over in
 * the meantime, or if a newer open was asked for. A load that fails, or
 * takes longer than WAIT_GIVE_UP_MS, shows the kind message; Try again
 * loads it again, Back leaves everything as it was. `dropped` runs when it
 * will not open after all (Back, or another screen took over).
 */
export function openPiece<M>(p: Piece<M>, use: (m: M) => void, dropped?: () => void): void {
  const ready = p.now();
  if (ready) {
    asks++;
    use(ready);
    return;
  }
  const ask = ++asks;
  const screenAtAsk = screens;
  const wait = showWait();
  let settled = false;
  const stale = (): boolean => ask !== asks || screens !== screenAtAsk;
  const fail = (err: unknown): void => {
    if (settled) return;
    settled = true;
    clearTimeout(giveUp);
    wait.done();
    if (stale()) return dropped?.();
    problemLog.record("error", err, `piece ${p.name}`);
    const w = pieceWords();
    messagesUp++;
    void confirm({ title: w.title, body: w.body, okLabel: w.again, cancelLabel: w.back, emphasis: "ok" }).then((again) => {
      messagesUp = Math.max(0, messagesUp - 1);
      if (again && !stale()) openPiece(p, use, dropped);
      else dropped?.();
    });
  };
  const giveUp = setTimeout(() => fail(new Error(`piece ${p.name} still loading after ${WAIT_GIVE_UP_MS} ms`)), WAIT_GIVE_UP_MS);
  p.load().then(
    (m) => {
      if (settled) return;
      settled = true;
      clearTimeout(giveUp);
      wait.done();
      if (!stale()) use(m);
      else dropped?.();
    },
    (err: unknown) => fail(err),
  );
}

/**
 * The piece once it is in, for a flow that must have it before it does
 * anything (a gift is never opened unseen): the same wait and kind message
 * as openPiece, resolving null when it will not open after all.
 */
export function pieceReady<M>(p: Piece<M>): Promise<M | null> {
  return new Promise((resolve) => openPiece(p, resolve, () => resolve(null)));
}

/**
 * A stand-in for a function of a piece: calling it opens the piece
 * (openPiece above) and then calls the function with the same arguments.
 * `const openCardInfo = lazyCall(cardInfoPiece, (m) => m.openCardInfo);`
 */
export function lazyCall<M, A extends unknown[]>(p: Piece<M>, pick: (m: M) => (...args: A) => unknown): (...args: A) => void {
  return (...args: A) => openPiece(p, (m) => void pick(m)(...args));
}

/**
 * Load every piece quietly once the first screen is up (src/app/lazy.ts
 * warmPieces): one at a time in idle time, never under a battle, so a screen
 * is normally in before a child taps it. Call once, at boot.
 */
export function warmUpPieces(pieces: readonly Piece<unknown>[] = allPieces()): () => void {
  return warmPieces(pieces, {
    idle: (fn) => {
      const g = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (typeof g.requestIdleCallback === "function") g.requestIdleCallback(fn, { timeout: 2000 });
      else setTimeout(fn, 200);
    },
    later: (fn, ms) => void setTimeout(fn, ms),
    calm: () => sceneMode !== "battle",
    alive: () => typeof document !== "undefined",
  });
}
