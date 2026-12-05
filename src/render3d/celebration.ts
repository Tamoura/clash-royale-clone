/**
 * The finish, as the HUD plays it (S16): the winning blow in slow motion,
 * then a moment on the field (scene/celebrate.ts: a cheer, a kind shrug or
 * a friendly wave), then the results card slides up. A tap (or Enter,
 * Space or Escape) skips straight to the card. With reduced motion there
 * is no moment: the card comes after a short pause, as before.
 *
 * Pure timing: the HUD keeps the timers.
 */

/** How long the moment lasts on the field (seconds of presentation time): the card waits for it. */
export const FIELD_MOMENT_SEC = 2.4;

/** The winning blow in slow motion before the moment (it was 1600 ms before the card). */
export const BLOW_MS = 1100;
/** With reduced motion: the short pause before the card (unchanged). */
export const BLOW_MS_CALM = 400;
/** The moment on the field, then the card. */
export const MOMENT_MS = Math.round(FIELD_MOMENT_SEC * 1000);
/** A tap this soon after the finish does not skip (the child's finger was already on its way). */
export const SKIP_GUARD_MS = 400;
/** After a skip, the card's buttons wait this long, so the skipping tap or key never presses one. */
export const RESULT_TAP_GUARD_MS = 350;

export interface RevealPlan {
  /** Slow motion until the moment (or the card). */
  blowMs: number;
  /** The moment on the field; 0 for none. */
  momentMs: number;
}

/** Before S16 (and still with no field to play the moment on): slow motion, then the card. */
export const REVEAL_MS_OLD = 1600;

/** When the moment and the card come: none under reduced motion or with no field to play it on. */
export function revealPlan(calm: boolean, field: boolean): RevealPlan {
  if (calm) return { blowMs: BLOW_MS_CALM, momentMs: 0 };
  return field ? { blowMs: BLOW_MS, momentMs: MOMENT_MS } : { blowMs: REVEAL_MS_OLD, momentMs: 0 };
}

/** The keys that skip to the card (any other key is left alone). */
export function skipsToCard(key: string): boolean {
  return key === "Enter" || key === " " || key === "Spacebar" || key === "Escape";
}
