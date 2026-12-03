/**
 * Card pictures that get a little shorter so a grid of tiles ends above
 * what is pinned below it (tileFit.ts): the Cards tab's deck above its
 * pinned Edit row in a tablet's deck column. Measured numbers come from the
 * production build in the Golden Age at 1024 x 768 with 130% text, where
 * the second row ended 39 px under Edit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { TILE_FIT_MARGIN, fitTileArt, pinnedButtonTop, tileArtShare } from "./tileFit";

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number; x: number; y: number };
const rect = (left: number, top: number, w: number, h: number): Rect => ({ left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top });
const place = (e: FakeElement, r: () => Rect): void => {
  (e as unknown as { getBoundingClientRect: () => Rect }).getBoundingClientRect = r;
};

let doc: FakeDocument;
beforeEach(() => {
  doc = installFakeDom();
});
afterEach(() => vi.unstubAllGlobals());

describe("the share of a picture's width it may be tall", () => {
  it("square with room; shorter when rows are tall; never under its floor", () => {
    expect(tileArtShare(400, [60, 60], 74, 8, 0.7)).toBe(1);
    const s = tileArtShare(300, [80, 80], 74, 8, 0.7);
    expect(s).toBeGreaterThan(0.7);
    expect(2 * (80 + 74 * s) + 8).toBeCloseTo(300, 6);
    expect(tileArtShare(100, [80, 80], 74, 8, 0.7)).toBe(0.7);
  });
});

describe("the Cards tab's deck in a tablet's deck column", () => {
  /** The deck column (scrolls, 8 px padding at its foot), its pinned Edit row and a 2 x 4 deck grid. */
  function column(colBottom: number, gridTop: number, extras: number) {
    const col = doc.createElement("div");
    const grid = doc.createElement("div");
    const tools = doc.createElement("div");
    col.append(grid, tools);
    doc.body.appendChild(col);
    for (let i = 0; i < 8; i++) {
      const t = doc.createElement("button");
      const art = doc.createElement("div");
      art.className = "v2-tile-art";
      t.appendChild(art);
      grid.appendChild(t);
    }
    const layout = (): number => {
      const share = parseFloat(grid.dataset.tileArt ?? "") || 1;
      const art = 73.7 * share;
      const h = art + extras;
      grid.children.forEach((t, i) => {
        const row = Math.floor(i / 4);
        const top = gridTop + row * (h + 8);
        place(t, () => rect(650 + (i % 4) * 82, top, 74, h));
        place(t.querySelector(".v2-tile-art")!, () => rect(653 + (i % 4) * 82, top + 3, 74, art));
      });
      place(grid, () => rect(650, gridTop, 340, 2 * h + 8));
      return gridTop + 2 * h + 8;
    };
    place(col, () => rect(634, 146, 370, colBottom - 146));
    place(tools, () => rect(650, 0, 340, 72)); // where it sits does not matter: it is pinned
    vi.stubGlobal("getComputedStyle", (e: FakeElement) =>
      e === col ? { overflowY: "auto", paddingBottom: "8px", rowGap: "0px" } : e === tools ? { paddingTop: "8px" } : { rowGap: "8px", paddingTop: "0px" },
    );
    return { col, grid, tools, layout };
  }

  it("Edit's top once pinned: the column's foot less its padding and the row, plus the row's own padding", () => {
    const { col, tools } = column(671, 290, 90);
    expect(pinnedButtonTop(col as unknown as HTMLElement, tools as unknown as HTMLElement)).toBe(671 - 8 - 72 + 8);
  });

  it("Golden Age, 1024 x 768, 130% text: both rows end above Edit after the fit", () => {
    // 290 + 2 x (73.7 + 90) + 8 = 625.4: 26 px under Edit's 599 before the fit.
    const { col, grid, tools, layout } = column(671, 290, 90);
    expect(layout()).toBeGreaterThan(599);
    const limit = pinnedButtonTop(col as unknown as HTMLElement, tools as unknown as HTMLElement);
    expect(fitTileArt(grid as unknown as HTMLElement, limit, 0.7, col as unknown as HTMLElement)).toBe(true);
    const share = parseFloat(grid.dataset.tileArt!);
    expect(share).toBeLessThan(1);
    expect(share).toBeGreaterThanOrEqual(0.7);
    expect(layout()).toBeLessThanOrEqual(599 - TILE_FIT_MARGIN + 1e-6);
  });

  it("Classic with room: the pictures stay square and nothing is written", () => {
    const { col, grid, tools, layout } = column(684, 290, 60);
    layout();
    fitTileArt(grid as unknown as HTMLElement, pinnedButtonTop(col as unknown as HTMLElement, tools as unknown as HTMLElement), 0.7, col as unknown as HTMLElement);
    expect(grid.dataset.tileArt).toBeUndefined();
  });

  it("a phone (the column is no box) pins nothing: square pictures, and an earlier share is cleared", () => {
    const { col, grid, tools, layout } = column(671, 290, 90);
    layout();
    fitTileArt(grid as unknown as HTMLElement, pinnedButtonTop(col as unknown as HTMLElement, tools as unknown as HTMLElement), 0.7, col as unknown as HTMLElement);
    expect(grid.dataset.tileArt).toBeDefined();
    place(col, () => rect(0, 0, 0, 0));
    expect(pinnedButtonTop(col as unknown as HTMLElement, tools as unknown as HTMLElement)).toBe(0);
    fitTileArt(grid as unknown as HTMLElement, 0, 0.7, col as unknown as HTMLElement);
    expect(grid.dataset.tileArt).toBeUndefined();
    expect(grid.style["--tile-art"]).toBeUndefined();
  });
});
