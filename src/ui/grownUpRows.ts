/**
 * More rows for the Grown-ups corner (src/ui/screens/grownUps.ts), from
 * other features (a read-aloud switch, the Helper). Kept apart from the
 * corner itself, which loads on first use (src/app/pieces.ts): a feature
 * registers its rows at boot from here, so the corner stays out of the
 * start download. Import registerGrownUpRows from this file, not from the
 * corner's.
 */

/**
 * Rows for the corner: each gets the corner's body, the function that
 * closes the corner, and the one that opens it again (a row that asks a
 * door-that-matters check closes the corner first, so the check is the only
 * sheet up, then opens it again). Rendered after the built-in groups, in
 * registration order.
 */
export type GrownUpRows = (host: HTMLElement, closeCorner: () => void, reopenCorner: () => void) => void;
const extraRows: GrownUpRows[] = [];

/** Add rows to the Grown-ups corner; returns the function that takes them away. */
export function registerGrownUpRows(render: GrownUpRows): () => void {
  extraRows.push(render);
  return () => {
    const i = extraRows.indexOf(render);
    if (i >= 0) extraRows.splice(i, 1);
  };
}

/** The rows registered now, in registration order (the corner draws them). */
export function grownUpRows(): readonly GrownUpRows[] {
  return extraRows.slice();
}
