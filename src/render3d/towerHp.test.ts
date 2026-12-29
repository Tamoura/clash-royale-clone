/**
 * Tower health a child can read: bold numbers on dark plates over the
 * canvas for both kings and your own side towers, a segmented bar for the
 * far side towers, each edition in its own digits, and every plate clear of
 * the scoreboard (above its bar, else beside it). Node tests run the Golden
 * Age edition.
 */
// @ts-expect-error node:fs has no types in this project (tests read the CSS as text)
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeDom } from "../ui/fakeDom.testkit";
import scene3dSource from "./scene3d.ts?raw";
import { ARABIC } from "./theme";
import {
  HP_NUMBER_FONT_PX,
  HP_PLATE_CLEAR_PX,
  HP_PLATE_GAP_PX,
  HP_PLATE_PX,
  HP_SEGMENTS,
  PLATE_GLASS_SLACK_PX,
  PLATE_SIDE_SETTLE_MS,
  TowerHpLayer,
  fallbackPlate,
  hpPlateHeightPx,
  hpPlateLabel,
  hpPlateWidthPx,
  placeHpPlate,
  plateOnSide,
  segmentStops,
  towerPlateKind,
  type HpNumberSpot,
  type PxBox,
} from "./towerHp";

afterEach(() => vi.unstubAllGlobals());

/** A king's bar in the middle of a 390 px canvas, 100 px down. */
const KING: HpNumberSpot = { id: 7, x: 195, top: 100, mid: 104, left: 160, right: 225, value: 4008 };

const overlaps = (a: PxBox, b: PxBox): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

describe("which towers carry a number", () => {
  it("both kings and your own side towers; the far side towers a segmented bar", () => {
    expect(towerPlateKind(true, true)).toBe("number");
    expect(towerPlateKind(true, false)).toBe("number");
    expect(towerPlateKind(false, false)).toBe("number");
    expect(towerPlateKind(false, true)).toBe("segments");
  });

  it("the segmented bar is cut in fifths", () => {
    expect(HP_SEGMENTS).toBe(5);
    expect(segmentStops()).toEqual([0.2, 0.4, 0.6, 0.8]);
  });
});

describe("the number", () => {
  it("rounds up like the bar, so a sliver of health never reads 0", () => {
    expect(hpPlateLabel(0.2, false)).toBe("1");
    expect(hpPlateLabel(2533.2, false)).toBe("2534");
    expect(hpPlateLabel(-5, false)).toBe("0");
  });

  it("each edition keeps its own digits: Arabic-Indic in the Golden Age", () => {
    expect(ARABIC).toBe(true);
    expect(hpPlateLabel(4008)).toBe("٤٠٠٨");
    expect(hpPlateLabel(4008, false)).toBe("4008");
  });

  it("is set 12 to 14 px tall: an 18 px face, on an 18 px plate (browser-measured digits 13 to 14 px), growing with the text-size setting", () => {
    expect(HP_NUMBER_FONT_PX).toBe(18);
    const css = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string;
    const rule = /\n\.tower-hp \{([^}]*)\}/.exec(css)?.[1] ?? "";
    // 18 px both at normal text size; bigger text in Settings makes both bigger (layout code sizes the box to match).
    expect(rule).toMatch(new RegExp(`font-size: calc\\(${HP_NUMBER_FONT_PX}px \\* var\\(--text-scale\\)\\)`));
    expect(rule).toMatch(new RegExp(`height: calc\\(${HP_PLATE_PX}px \\* var\\(--text-scale\\)\\)`));
    expect(rule).toMatch(/background: rgba\(12, 16, 28, 0\.88\)/); // a dark plate: white digits at about 17:1
    expect(rule).toMatch(/color: #fff/);
    // The layer never takes a tap and sits under the scoreboard (z-index 6) and the banners (5).
    const layer = /#tower-hp \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(layer).toMatch(/pointer-events: none/);
    expect(Number(/z-index: (\d+)/.exec(layer)?.[1])).toBeLessThan(5);
    // The Golden Age's digits come from its extra bold face, never a faux bold.
    expect(css).toMatch(/:root\[data-edition="arabic"\] \.tower-hp \{[^}]*font-weight: 800/);
    expect(rule).toMatch(/font-synthesis: none/);
  });

  it("its plate is wide enough for four digits in either edition", () => {
    // Lilita One's 4008 is 44 px at 18 px, Baloo Bhaijaan 2's ٤٠٠٨ 31.5 px (browser-measured), plus a sliver of plate.
    expect(hpPlateWidthPx(4, false)).toBeGreaterThanOrEqual(44 + 10);
    expect(hpPlateWidthPx(4, true)).toBeGreaterThanOrEqual(32 + 10);
  });
});

describe("where a plate goes", () => {
  it("just above its bar, centred, when that is clear", () => {
    const { box, side } = placeHpPlate(KING, [], 0, false);
    expect(side).toBe("above");
    expect(box.y1).toBe(KING.top - HP_PLATE_GAP_PX);
    expect(box.y1 - box.y0).toBe(HP_PLATE_PX);
    expect((box.x0 + box.x1) / 2).toBe(KING.x);
  });

  it("beside the bar, left of its shield, when a scoreboard chip sits over it", () => {
    const chip: PxBox = { x0: 180, x1: 300, y0: 10, y1: 90 };
    const { box, side } = placeHpPlate(KING, [chip], 0, false);
    expect(side).toBe("left");
    expect(overlaps(box, chip)).toBe(false);
    expect(box.x1).toBe(KING.left - HP_PLATE_GAP_PX);
    expect((box.y0 + box.y1) / 2).toBe(KING.mid);
  });

  it("beside the bar when the screen's top leaves no room above it (a tablet's far king)", () => {
    const high = { ...KING, top: 20, mid: 24 };
    expect(placeHpPlate(high, [], 0, false).side).toBe("left");
    // Right of the bar's end when a chip holds the left side too.
    const chip: PxBox = { x0: 0, x1: 158, y0: 0, y1: 60 };
    const { box, side } = placeHpPlate(high, [chip], 0, false);
    expect(side).toBe("right");
    expect(box.x0).toBe(high.right + HP_PLATE_GAP_PX);
    expect(overlaps(box, chip)).toBe(false);
  });

  it("keeps its clearance from a chip, and goes left of the shield when nothing is clear", () => {
    const chip: PxBox = { x0: 0, x1: 400, y0: 0, y1: KING.top - HP_PLATE_GAP_PX - HP_PLATE_PX - HP_PLATE_CLEAR_PX + 1 };
    expect(placeHpPlate(KING, [chip], 0, false).side).toBe("left"); // 1 px short of its clearance above
    const wall: PxBox = { x0: 0, x1: 400, y0: 0, y1: 400 };
    expect(placeHpPlate(KING, [wall], 0, false).side).toBe("left");
  });

  it("a bar at the screen's very top (a landscape phone's far king): beside it, nudged down onto the screen", () => {
    const edge = { ...KING, top: 6, mid: 9 };
    const { box, side } = placeHpPlate(edge, [], 0, false);
    expect(side).toBe("left");
    expect(box.y0).toBe(HP_PLATE_CLEAR_PX);
    expect(box.y1 - box.y0).toBe(HP_PLATE_PX);
  });
});

describe("the plates' layer", () => {
  it("shows a plate per spot, rewrites a number only when it changes, and drops plates whose tower fell", () => {
    const doc = installFakeDom();
    const parent = doc.createElement("div") as unknown as HTMLElement;
    const layer = new TowerHpLayer(parent);
    expect(layer.root.id).toBe("tower-hp");
    expect(layer.root.getAttribute("aria-hidden")).toBe("true");
    const near: HpNumberSpot = { id: 3, x: 80.4, top: 600.6, mid: 604, left: 40, right: 110, value: 2534 };
    layer.update([KING, near]);
    expect(layer.root.children).toHaveLength(2);
    expect(layer.label(7)).toBe("٤٠٠٨");
    expect(layer.label(3)).toBe("٢٥٣٤");
    const el = layer.root.children[1] as unknown as HTMLElement;
    // Whole pixels, its top left where it was placed; set to the width it was placed with.
    const placed = layer.placed(3)!;
    expect(el.style.transform).toBe(`translate(${Math.round(placed.box.x0)}px, ${Math.round(placed.box.y0)}px)`);
    expect(el.style.width).toBe(`${hpPlateWidthPx(4)}px`);
    // The same health: no write. A hit: the new number.
    let writes = 0;
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "textContent")!;
    Object.defineProperty(el, "textContent", {
      get: () => desc.get!.call(el),
      set: (v: string) => {
        writes++;
        desc.set!.call(el, v);
      },
    });
    layer.update([KING, near]);
    expect(writes).toBe(0);
    layer.update([KING, { ...near, value: 2400 }]);
    expect(writes).toBe(1);
    expect(layer.label(3)).toBe("٢٤٠٠");
    // The tower fell: its plate goes.
    layer.update([KING]);
    expect(layer.root.children).toHaveLength(1);
    expect(layer.label(3)).toBeNull();
    expect([...layer.boxes()]).toHaveLength(1);
    layer.clear();
    expect(layer.root.children).toHaveLength(0);
  });

  it("marks the side a plate went to, for the scoreboard it keeps clear of", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    layer.update([KING], [{ x0: 150, x1: 260, y0: 0, y1: 90 }]);
    expect(layer.placed(7)!.side).toBe("left");
    expect((layer.root.children[0] as unknown as HTMLElement).dataset.side).toBe("left");
  });
});

describe("a plate does not hop between sides for a frame (camera shake)", () => {
  // A chip that blocks the room above the king's bar by 2 px, so its plate sits left of the bar.
  const chip: PxBox = { x0: 0, x1: 400, y0: 0, y1: KING.top - HP_PLATE_GAP_PX - HP_PLATE_PX - HP_PLATE_CLEAR_PX + 2 };
  // The same bar 4 px lower for a frame: above is clear now.
  const shaken: HpNumberSpot = { ...KING, top: KING.top + 4, mid: KING.mid + 4 };

  it("the side boxes match placeHpPlate's", () => {
    expect(placeHpPlate(KING, [chip], 0, true).side).toBe("left");
    expect(placeHpPlate(shaken, [chip], 0, true).side).toBe("above");
    const left = plateOnSide(KING, "left", [chip], 0, true);
    expect(left.clear).toBe(true);
    expect(left.box).toEqual(placeHpPlate(KING, [chip], 0, true).box);
    expect(plateOnSide(KING, "above", [chip], 0, true).clear).toBe(false);
    expect(plateOnSide(shaken, "above", [chip], 0, true).box).toEqual(placeHpPlate(shaken, [chip], 0, true).box);
  });

  it("a one-frame shake that clears the room above keeps the plate beside its bar", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    const obstacles = [chip];
    layer.update([KING], obstacles, 1, 1000);
    expect(layer.placed(7)!.side).toBe("left");
    const x0 = layer.placed(7)!.box.x0;
    layer.update([shaken], obstacles, 1, 1016);
    expect(layer.placed(7)!.side).toBe("left");
    // It rides the shake on its own side (4 px down), not over to the other.
    expect(layer.placed(7)!.box.x0).toBe(x0);
    layer.update([KING], obstacles, 1, 1033);
    expect(layer.placed(7)!.side).toBe("left");
  });

  it("moves once the other side has been the better one for a while", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    const obstacles = [chip];
    layer.update([KING], obstacles, 1, 0);
    // The bar settles lower for good (a reframe): above stays clear.
    const lower = [{ ...shaken }, { ...shaken, top: shaken.top + 0.5, mid: shaken.mid + 0.5 }];
    layer.update([lower[0]], obstacles, 1, 16);
    expect(layer.placed(7)!.side).toBe("left");
    layer.update([lower[1]], obstacles, 1, 16 + PLATE_SIDE_SETTLE_MS);
    expect(layer.placed(7)!.side).toBe("above");
    expect((layer.root.children[0] as unknown as HTMLElement).dataset.side).toBe("above");
  });

  it("leaves a side at once when it is no longer clear", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    layer.update([KING], [], 1, 0);
    expect(layer.placed(7)!.side).toBe("above");
    // A chip arrives over the plate (the phase chip): beside the bar on the same frame.
    const over: PxBox = { x0: 0, x1: 400, y0: 0, y1: KING.top - HP_PLATE_GAP_PX - 4 };
    layer.update([KING], [over], 1, 16);
    expect(layer.placed(7)!.side).toBe("left");
  });

  it("the battle times the wait on drawn frames (a slow tablet's shake lasts as few frames as a fast one's)", () => {
    expect(scene3dSource).toContain("this.hpClockMs += Math.max(0, dt) * 1000;");
    const place = scene3dSource.slice(scene3dSource.indexOf("this.hpLayer.update("));
    expect(place.slice(0, place.indexOf(");"))).toContain("this.hpClockMs");
  });

  it("a plate on the fallback (nothing clear) waits too before taking a side that clears for a frame", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    const wall: PxBox = { x0: 0, x1: 400, y0: 0, y1: KING.top + 20 };
    expect(placeHpPlate(KING, [wall], 0, true).side).toBe("left");
    expect(plateOnSide(KING, "left", [wall], 0, true).clear).toBe(false);
    layer.update([KING], [wall], 1, 0);
    expect(layer.placed(7)!.side).toBe("left");
    // The shake drops the bar 60 px for a frame: right under the wall, above is clear.
    const shook: HpNumberSpot = { ...KING, top: KING.top + 60, mid: KING.mid + 60 };
    expect(placeHpPlate(shook, [wall], 0, true).side).toBe("above");
    layer.update([shook], [wall], 1, 16);
    expect(layer.placed(7)!.side).toBe("left");
    layer.update([KING], [wall], 1, 33);
    expect(layer.placed(7)!.side).toBe("left");
  });

  it("a shake that brings the kept side a few px into its clearance, or onto a chip, does not move it", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    // A chip ends just clear of the plate's place left of the bar.
    const left = plateOnSide(KING, "left", [], 0, true).box;
    const side: PxBox = { x0: 0, x1: left.x0 - HP_PLATE_CLEAR_PX, y0: 0, y1: 400 };
    // Something over the bar (not over the place left of it) blocks the room above.
    const blockAbove: PxBox = { x0: KING.left + HP_PLATE_CLEAR_PX, x1: 260, y0: 0, y1: KING.top - 1 };
    expect(plateOnSide(KING, "left", [side, blockAbove], 0, true).clear).toBe(true);
    layer.update([KING], [side, blockAbove], 1, 0);
    expect(layer.placed(7)!.side).toBe("left");
    // The shake moves the bar 4 px left and up: the left place comes 4 px onto the chip, above is clear.
    const shook: HpNumberSpot = { ...KING, x: KING.x - 4, left: KING.left - 4, right: KING.right - 4, top: KING.top + 40, mid: KING.mid + 40 };
    expect(placeHpPlate(shook, [side, blockAbove], 0, true).side).toBe("above");
    layer.update([shook], [side, blockAbove], 1, 16);
    expect(layer.placed(7)!.side).toBe("left");
    // More than the slack onto the chip: it moves at once.
    const far: HpNumberSpot = { ...shook, x: KING.x - 12, left: KING.left - 12, right: KING.right - 12 };
    layer.update([far], [side, blockAbove], 1, 33);
    expect(layer.placed(7)!.side).not.toBe("left");
  });
});

describe("a plate over a troop thins to glass (round 14)", () => {
  const layerWith = (): { layer: TowerHpLayer; el: HTMLElement; box: PxBox } => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    layer.update([KING]);
    return { layer, el: layer.root.children[0] as unknown as HTMLElement, box: layer.placed(7)!.box };
  };

  it("only while a troop is behind it, and a troop at its edge never makes it blink", () => {
    const { layer, el, box } = layerWith();
    layer.thin([]);
    expect(el.dataset.glass).toBeUndefined();
    const troop: PxBox = { x0: box.x1 - 4, x1: box.x1 + 20, y0: box.y0 - 30, y1: box.y1 + 10 };
    layer.thin([troop]);
    expect(el.dataset.glass).toBe("");
    // A step out of it: still glass until it is PLATE_GLASS_SLACK_PX clear.
    const step = (dx: number): PxBox => ({ ...troop, x0: box.x1 + dx, x1: box.x1 + dx + 24 });
    layer.thin([step(PLATE_GLASS_SLACK_PX - 1)]);
    expect(el.dataset.glass).toBe("");
    layer.thin([step(PLATE_GLASS_SLACK_PX + 1)]);
    expect(el.dataset.glass).toBeUndefined();
    layer.thin([step(PLATE_GLASS_SLACK_PX - 1)]);
    expect(el.dataset.glass).toBeUndefined();
  });

  it("reads only the troops of this frame in a list that is used again", () => {
    const { layer, el, box } = layerWith();
    layer.thin([{ x0: 0, x1: 5, y0: 0, y1: 5 }, { ...box }], 1);
    expect(el.dataset.glass).toBeUndefined();
  });

  it("keeps the digits as strong as ever: white, with a dark edge of their own, and only the plate fades", () => {
    const css = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string;
    const rule = /\n\.tower-hp \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule.match(/#0c101c/g)!.length).toBeGreaterThanOrEqual(5);
    const glass = /\n\.tower-hp\[data-glass\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(glass).toMatch(/background: rgba\(12, 16, 28, 0\.\d+\)/);
    expect(glass).not.toMatch(/opacity|color:|font/);
    expect(rule).toMatch(/transition: background-color 0\.25s/);
  });
});

describe("bigger text in Settings", () => {
  it("makes the plate and its number grow by the same step, and it is placed with its new size", () => {
    expect(hpPlateWidthPx(4, false, 1.3)).toBeCloseTo(hpPlateWidthPx(4, false) * 1.3);
    expect(hpPlateHeightPx(1.3)).toBeCloseTo(HP_PLATE_PX * 1.3);
    expect(hpPlateHeightPx()).toBe(HP_PLATE_PX);
    const { box, side } = placeHpPlate(KING, [], 0, false, 1.3);
    expect(side).toBe("above");
    expect(box.y1 - box.y0).toBeCloseTo(HP_PLATE_PX * 1.3);
    expect(box.x1 - box.x0).toBeCloseTo(hpPlateWidthPx(4, false, 1.3));
    expect(box.y1).toBe(KING.top - HP_PLATE_GAP_PX);
    // A chip that leaves room for a normal plate above the bar, but not a bigger one: the bigger plate goes beside it.
    const chip: PxBox = { x0: 0, x1: 400, y0: 0, y1: KING.top - HP_PLATE_GAP_PX - HP_PLATE_PX - HP_PLATE_CLEAR_PX - 1 };
    expect(placeHpPlate(KING, [chip], 0, false).side).toBe("above");
    expect(placeHpPlate(KING, [chip], 0, false, 1.3).side).toBe("left");
  });

  it("the layer sizes and places a plate again when the text size changes, and only then", () => {
    const doc = installFakeDom();
    const layer = new TowerHpLayer(doc.createElement("div") as unknown as HTMLElement);
    // The scene hands the same obstacle list until the scoreboard moves.
    const none: PxBox[] = [];
    layer.update([KING], none);
    const el = layer.root.children[0] as unknown as HTMLElement;
    expect(el.style.width).toBe(`${hpPlateWidthPx(4)}px`);
    const small = layer.placed(7)!.box;
    layer.update([KING], none, 1.3);
    expect(el.style.width).toBe(`${hpPlateWidthPx(4, ARABIC, 1.3)}px`);
    const big = layer.placed(7)!.box;
    expect(big.y1 - big.y0).toBeCloseTo(HP_PLATE_PX * 1.3);
    expect(big.y0).toBeLessThan(small.y0);
    // The same text size and a still board: it is not placed again.
    layer.update([KING], none, 1.3);
    expect(layer.placed(7)!.box).toBe(big);
    // Back to normal text: back to the normal plate.
    layer.update([KING], none, 1);
    expect(el.style.width).toBe(`${hpPlateWidthPx(4)}px`);
    expect(layer.placed(7)!.box).toEqual(small);
    expect(layer.label(7)).toBe(hpPlateLabel(4008));
  });
});

describe("no side clear (a 320 px phone with the largest text): off the chip it would touch (round 5)", () => {
  // Classic, 320 x 640, 130% text: the far King's bar under the opponent's name chip, beside the clock.
  const scale = 1.3;
  const s: HpNumberSpot = { id: 1, x: 160, top: 60, mid: 66.6, left: 126, right: 194, value: 4008 };
  // (The chip ends where the plate's row begins: it would stand touching it.)
  const banner: PxBox = { x0: 6, x1: 89, y0: 9, y1: s.mid - hpPlateHeightPx(scale) / 2 };
  const clock: PxBox = { x0: 178, x1: 262, y0: 8, y1: 60 };

  it("no side of its bar is clear", () => {
    for (const side of ["above", "left", "right"] as const) expect(plateOnSide(s, side, [banner, clock], 0, false, scale).clear, side).toBe(false);
  });

  it("left of the shield, moved down just off the chip above it (it stood touching it)", () => {
    const { box, side } = placeHpPlate(s, [banner, clock], 0, false, scale);
    expect(side).toBe("left");
    expect(box.y0).toBeCloseTo(banner.y1 + HP_PLATE_CLEAR_PX, 6);
    expect(box.x1).toBeCloseTo(s.left - HP_PLATE_GAP_PX, 6);
    // The fallback that touched it: the row's own spot.
    const row = plateOnSide(s, "left", [banner, clock], 0, false, scale).box;
    expect(row.y0).toBeCloseTo(banner.y1, 6);
    expect(fallbackPlate(s, [banner, clock], 0, false, scale).box).toEqual(box);
  });

  it("never moves more than a plate's height; with nowhere clear it stands on the row as before", () => {
    const tall: PxBox = { x0: 0, x1: 320, y0: 0, y1: 140 };
    const { box, side } = placeHpPlate(s, [tall], 0, false, scale);
    expect(side).toBe("left");
    expect(box).toEqual(plateOnSide(s, "left", [tall], 0, false, scale).box);
  });

  it("the layer keeps the moved spot while a better side settles in", () => {
    installFakeDom();
    const parent = document.createElement("div");
    const layer = new TowerHpLayer(parent);
    layer.update([s], [banner, clock], scale, 0);
    const moved = layer.placed(1)!.box;
    expect(moved.y0).toBeCloseTo(banner.y1 + HP_PLATE_CLEAR_PX, 6);
    // The clock goes (a shake, a layout change): above is clear now, but the plate waits PLATE_SIDE_SETTLE_MS on its moved spot.
    layer.update([{ ...s, mid: 66.7 }], [banner], scale, 10);
    expect(layer.placed(1)!.box.y0).toBeCloseTo(moved.y0, 0);
    vi.unstubAllGlobals();
  });
});
