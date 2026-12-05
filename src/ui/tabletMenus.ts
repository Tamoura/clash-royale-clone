/**
 * Menus that use the whole tablet screen (S28).
 *
 * On a screen at least TABLET_MIN_W px wide and TABLET_MIN_H px tall (most
 * tablets either way up, laptops; never a phone, upright or on its side)
 * the menus stop being a phone-width column (styles/tablet.css):
 * - the arena picture behind Home fills the window (#app is full width);
 * - Home's tabs, the deck editor and the other screens lay their parts out
 *   in two columns (splitColumns in screens/frame.ts): Cards shows the deck
 *   beside the collection, each scrolling on its own;
 * - menu text is one step larger (--text-scale-menu, tokens.css);
 * - the main buttons sit in the lower two thirds of the screen;
 * - on the Low graphics level the arena picture is a still (app/lifecycle.ts).
 * The battle screen never changes: while a battle is on screen
 * (:root[data-layout], ui/layoutWire.ts) none of this applies.
 */

/** Narrowest screen (CSS px) that gets the tablet menus. */
export const TABLET_MIN_W = 760;
/** Shortest screen (CSS px): a phone on its side stays a phone. */
export const TABLET_MIN_H = 600;
/** The media query for the tablet menus (the same text is in styles/tablet.css and index.html). */
export const TABLET_MENUS = `(min-width: ${TABLET_MIN_W}px) and (min-height: ${TABLET_MIN_H}px)`;

/** Whether a screen this size gets the tablet menus. */
export function isTabletSize(width: number, height: number): boolean {
  return width >= TABLET_MIN_W && height >= TABLET_MIN_H;
}

/** Home's arena window on the Battle tab, as a share of the screen's height. */
export const HOME_WINDOW_VH = 0.38;
/**
 * ...on an upright tablet (styles/tablet.css, max-aspect-ratio: 1/1): its
 * two columns leave room, so the arena shows bigger.
 */
export const HOME_WINDOW_VH_UPRIGHT = 0.46;

/** The Battle tab's window height share for a screen this size (the CSS's twin). */
export function homeWindowVh(width: number, height: number): number {
  return isTabletSize(width, height) && width <= height ? HOME_WINDOW_VH_UPRIGHT : HOME_WINDOW_VH;
}

/** On a phone the window is never shorter than the 72 px strip... */
export const PHONE_WINDOW_MIN = 72;
/**
 * ...and leaves this much of the screen (px) to the top bar, Battle, Play a
 * friend under it (S21), the setup, the quests, the gifts, the next card
 * and the tabs (S20), so the Battle tab fits one screen at 390 x 844 and
 * the quests show at 320 x 640.
 */
export const PHONE_WINDOW_ROOM = 768;

/**
 * The Battle tab's window height in px (styles/home.css and tablet.css):
 * a tablet's share of its height; on a phone 38% only where the rest
 * still fits, down to the strip.
 */
export function homeWindowPx(width: number, height: number): number {
  if (isTabletSize(width, height)) return height * homeWindowVh(width, height);
  return Math.max(PHONE_WINDOW_MIN, Math.min(height * HOME_WINDOW_VH, height - PHONE_WINDOW_ROOM));
}

let query: MediaQueryList | null | undefined;

/** Whether the tablet menus are on now (false where there is no window). */
export function tabletMenus(): boolean {
  if (query === undefined) {
    try {
      query = typeof matchMedia === "function" ? matchMedia(TABLET_MENUS) : null;
    } catch {
      query = null;
    }
  }
  return query?.matches ?? false;
}
