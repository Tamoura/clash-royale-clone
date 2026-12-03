/**
 * Card pictures that get a little shorter when a grid of tiles would
 * otherwise end under something pinned below it: "Your deck" above the
 * draft's Go! bar on a short phone, and the Battle deck above its pinned
 * Edit row in a tablet's deck column. Two-line names (common in the Golden
 * Age) make every row taller; the pictures give back the height, so the
 * whole deck stays in view. Wherever there is room they stay square.
 *
 * The grid gets --tile-art (a picture's height over its width) and the
 * stylesheet does the rest: `aspect-ratio: 1 / var(--tile-art, 1)` on the
 * picture box, the picture cropped to its middle (object-fit: cover).
 */

/** Room kept between the last row and what is pinned below it (px): the tiles' shadow. */
export const TILE_FIT_MARGIN = 6;

/**
 * How tall each picture may be, as a share of its width, so that every row
 * fits in `room` px (1, square, wherever there is room; never under `min`,
 * past which the grid scrolls). `rowExtras` is each row's height besides
 * its picture (frame, name, level), `gap` the space between rows.
 */
export function tileArtShare(room: number, rowExtras: readonly number[], artWidth: number, gap: number, min: number): number {
  const rows = rowExtras.length;
  if (rows === 0 || artWidth <= 0) return 1;
  const forArt = room - gap * (rows - 1) - rowExtras.reduce((a, b) => a + b, 0);
  return Math.max(min, Math.min(1, forArt / (rows * artWidth)));
}

/**
 * Measure `grid` and set its pictures' height (--tile-art) so its last row
 * ends above `limitY` (a page y that does not move when `scroller` scrolls:
 * a pinned bar or row). False once the grid has left the page; true (and
 * nothing changed) while it is not laid out.
 */
export function fitTileArt(grid: HTMLElement, limitY: number, min: number, scroller: HTMLElement | null): boolean {
  if (!grid.isConnected) return false;
  const tiles = Array.from(grid.children) as HTMLElement[];
  const g = grid.getBoundingClientRect();
  if (tiles.length === 0 || g.width === 0) return true; // not laid out yet
  if (!(limitY > 0)) {
    // Nothing pinned below (a phone's Cards tab is one long page): square pictures.
    delete grid.dataset.tileArt;
    grid.style.removeProperty("--tile-art");
    return true;
  }
  // Where the grid starts with its scroller at the top.
  const top = g.top + (scroller?.scrollTop ?? 0);
  const rows = new Map<number, number>();
  let artWidth = 0;
  for (const t of tiles) {
    const art = t.querySelector<HTMLElement>(".v2-tile-art");
    if (!art) continue;
    const tr = t.getBoundingClientRect();
    const ar = art.getBoundingClientRect();
    artWidth = ar.width;
    const row = Math.round(tr.top);
    rows.set(row, Math.max(rows.get(row) ?? 0, tr.height - ar.height));
  }
  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
  const share = tileArtShare(limitY - top - TILE_FIT_MARGIN, [...rows.values()], artWidth, gap, min);
  const now = parseFloat(grid.dataset.tileArt ?? "") || 1;
  if (Math.abs(now - share) > 0.005) {
    grid.dataset.tileArt = share.toFixed(3);
    grid.style.setProperty("--tile-art", share.toFixed(3));
  }
  return true;
}

/**
 * Run `fit` once the page is laid out, and again when the window, the
 * fonts or `watch`'s size change, until `fit` says its grid has gone.
 */
export function keepFitted(watch: readonly HTMLElement[], fit: () => boolean): void {
  let ro: ResizeObserver | null = null;
  const run = (): void => {
    if (fit()) return;
    removeEventListener("resize", run);
    ro?.disconnect();
  };
  requestAnimationFrame(run);
  addEventListener("resize", run);
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(() => run());
    for (const el of watch) ro.observe(el);
  }
  void document.fonts?.ready.then(run);
}

/**
 * Where a row pinned to the foot of a scrolling column (position: sticky;
 * bottom: 0) has its button's top once pinned, or 0 when `col` is not a
 * scrolling box (a phone, where the columns are no boxes at all).
 */
export function pinnedButtonTop(col: HTMLElement, pinned: HTMLElement): number {
  const c = col.getBoundingClientRect();
  if (c.height === 0) return 0;
  const cs = getComputedStyle(col);
  if (cs.overflowY !== "auto" && cs.overflowY !== "scroll") return 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const padTop = parseFloat(getComputedStyle(pinned).paddingTop) || 0;
  return c.bottom - padBottom - pinned.getBoundingClientRect().height + padTop;
}
