/**
 * The in-game "Reduce motion" setting, for CSS: while it is on, <html>
 * carries data-reduce-motion and the stylesheets' `:root[data-reduce-motion]`
 * blocks stop decorative animation (the same blocks as the OS-level
 * `@media (prefers-reduced-motion: reduce)`). main.ts applies it at boot and
 * on every prefs change, from reducedMotion() (which also follows the OS on
 * "auto").
 */
export const REDUCE_MOTION_ATTR = "data-reduce-motion";

export function applyMotionAttr(root: Pick<Element, "setAttribute" | "removeAttribute">, reduced: boolean): void {
  if (reduced) root.setAttribute(REDUCE_MOTION_ATTR, "");
  else root.removeAttribute(REDUCE_MOTION_ATTR);
}

/**
 * The battle's graphics level, for CSS: on the lowest level (the last of
 * the quality ladder, render3d/quality.ts) <html> carries data-gfx="low" and
 * the card frames drop their extras (styles/rarity.css: the battle hand's
 * legendary frame turns plain, the sweep of light stops). main.ts applies it
 * at boot and whenever the level changes.
 */
export const GFX_ATTR = "data-gfx";

/** Set or clear data-gfx="low"; true when it changed anything. */
export function applyGfxAttr(
  root: Pick<Element, "setAttribute" | "removeAttribute" | "getAttribute">,
  levelIndex: number,
  levelCount: number,
): boolean {
  const low = levelCount > 0 && levelIndex >= levelCount - 1;
  const was = root.getAttribute(GFX_ATTR) === "low";
  if (low === was) return false;
  if (low) root.setAttribute(GFX_ATTR, "low");
  else root.removeAttribute(GFX_ATTR);
  return true;
}
