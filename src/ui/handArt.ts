/**
 * The pointing glove: the guided battle's coach hand (src/ui/tutorialOverlay.ts)
 * and the gift shelf's first-gift pointer (src/ui/screens/chests.ts). Kept on
 * its own so Home can point with it while the guided battle loads on first
 * use (src/app/pieces.ts).
 */

/** An original cartoon glove; the fingertip sits at (26, 5) in its 64 x 72 viewBox. */
export const HAND_SVG =
  `<svg viewBox="0 0 64 72" aria-hidden="true" focusable="false">` +
  `<g stroke="#1a1030" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
  `<path fill="#ffffff" d="M20 36V10a6 6 0 0 1 12 0v26z"/>` +
  `<path fill="#ffffff" d="M14 42c0-5 3-8 7-8h22c5 0 8 3 8 8v9c0 9-7 15-16 15h-6c-8 0-15-6-15-15z"/>` +
  `<path fill="#dfe7f2" stroke="none" d="M17 52c2 7 7 11 14 11h4c6 0 11-4 13-10-4 4-9 5-15 5s-12-2-16-6z"/>` +
  `<path fill="none" d="M33 34v8M41 34v8"/>` +
  `<path fill="#ffffff" d="M15 45c-5-1-8 1-8 5s3 6 8 6"/>` +
  `<rect class="tut-hand-cuff" x="17" y="63" width="30" height="8" rx="3"/>` +
  `</g></svg>`;
