/**
 * The Helper's pictures (S55), drawn in SVG in the game's inked style: a
 * small helper hand (a glove with one finger out, a teal cuff) that points
 * at the card the Helper will play next, and the helper crest on the
 * child's side: the same hand on a teal roundel. The hand is the Helper's
 * sign everywhere, so a child who cannot read yet learns "the teal hand is
 * my Helper". It is a different hand from the guided battle's white one
 * (ui/tutorialOverlay.ts HAND_SVG), which is the coach's.
 *
 * Nothing here is a person, a word or a sign: no writing, no star, no
 * crescent (the roundel's two circles share one centre), and the hand is a
 * pointing glove, never an open palm (ui/ornaments.test.ts reads them).
 */

const INK = "#1a1030";
/** The Helper's colour: a teal no team colour uses. */
export const HELPER_TEAL = "#14a38b";
const TEAL_DEEP = "#0b6f60";
const GLOVE = "#f4fffc";
const GLOVE_SHADE = "#cdeee6";

/** The glove's shapes on a 48 x 56 box, the fingertip at (20, 4). */
function glove(): string {
  return (
    `<g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">` +
    // The finger, out and up.
    `<path fill="${GLOVE}" d="M15 28V9a5 5 0 0 1 10 0v19z"/>` +
    // The fist.
    `<path fill="${GLOVE}" d="M10 32c0-4 2.5-6.5 6-6.5h17c4 0 6.5 2.5 6.5 6.5v6c0 7-5.5 12-12.5 12h-5c-6.5 0-12-5-12-12z"/>` +
    `<path fill="${GLOVE_SHADE}" stroke="none" d="M13 40c1.5 5 5.5 8 11 8h3c5 0 8.5-3 10-7.5-3 3-7 4-12 4s-9.5-1.5-12-4.5z"/>` +
    // The knuckles' two creases.
    `<path fill="none" d="M27 26v6M33 26v6"/>` +
    // The thumb.
    `<path fill="${GLOVE}" d="M11 34c-4-1-6.5 1-6.5 4s2.5 5 6.5 5"/>` +
    // The cuff, in the Helper's teal.
    `<rect fill="${HELPER_TEAL}" x="13" y="48" width="23" height="7" rx="2.5"/>` +
    `</g>`
  );
}

/** The small helper hand, pointing up (CSS turns it to point down at a card). */
export function helperHandArt(className = "helper-hand-art"): string {
  return `<svg class="${className}" viewBox="0 0 48 56" aria-hidden="true" focusable="false">${glove()}</svg>`;
}

/** The helper crest: the hand on a teal roundel, a ring of a deeper teal inside it. */
export function helperCrestArt(className = "helper-crest-art"): string {
  return (
    `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">` +
    `<circle cx="32" cy="32" r="29" fill="${HELPER_TEAL}" stroke="${INK}" stroke-width="3"/>` +
    `<circle cx="32" cy="32" r="23.5" fill="${TEAL_DEEP}"/>` +
    `<g transform="translate(13.6 9.2) scale(0.77)">${glove()}</g>` +
    `</svg>`
  );
}
