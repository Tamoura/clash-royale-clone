/**
 * The draft's last step (S29): after the 8th pick the child sees "Your
 * deck", the eight cards as big pictures, and one Go! button. The battle
 * starts only on Go!, once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { DRAFT_ROUNDS } from "../../game/draft";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";

vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
// Settings and the tutorial overlay are not under test: keep their import chains out.
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));
// The screen frame (top bar, tab bar) is not under test: a plain root with the body and footer.
vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void; footer?: HTMLElement }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    body.className = "v2-screen-body";
    root.appendChild(body);
    o.build(body);
    if (o.footer) {
      o.footer.classList.add("v2-footer");
      root.appendChild(o.footer);
    }
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
}));

let doc: FakeDocument;
let host: FakeElement;

function ctx(): AppCtx {
  return {
    tr: (en: string) => en,
    pickerRoot: host,
    startDraft: vi.fn(),
  } as unknown as AppCtx;
}

beforeEach(() => {
  // The deck's fit waits a frame (requestAnimationFrame runs on a timer here): held until a test moves the clock.
  vi.useFakeTimers();
  doc = installFakeDom();
  host = doc.createElement("div");
  // Modules that listen on window at import time.
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the drafted deck before the battle", () => {
  it("after the 8th pick: Your deck, eight big pictures and one Go!", async () => {
    const { openDraft } = await import("./draft");
    const c = ctx();
    openDraft(c);
    const kept: string[] = [];
    for (let round = 0; round < DRAFT_ROUNDS; round++) {
      const offer = host.querySelector(".v2-draft-offers button")!;
      expect(offer, `round ${round + 1}`).not.toBeNull();
      kept.push(offer.getAttribute("aria-label")!);
      offer.click();
    }
    // No battle yet: the deck shows first.
    expect(c.startDraft).not.toHaveBeenCalled();
    const deck = host.querySelector(".v2-draft-deck")!;
    expect(deck).not.toBeNull();
    expect(host.querySelector('[data-screen="draft"]')!.dataset.title).toBe("Your deck");
    const cards = deck.querySelectorAll(".v2-tile--big");
    expect(cards.length).toBe(8);
    for (const card of cards) {
      expect(card.querySelector("canvas")).not.toBeNull();
      expect(card.querySelector(".v2-tile-name")).not.toBeNull();
      expect(card.tagName.toLowerCase()).not.toBe("button");
    }
    // The pictures are the eight cards kept, in pick order.
    expect(cards.map((c2) => c2.getAttribute("aria-label")!.split(",")[0])).toEqual(kept.map((k) => k.replace(/^Keep /, "").split(",")[0]));
    // One button to press, and no more offers.
    expect(host.querySelector(".v2-draft-offers")).toBeNull();
    const go = host.querySelectorAll(".v2-footer button");
    expect(go.length).toBe(1);
    expect(go[0].textContent).toBe("Go!");
    go[0].click();
    go[0].click();
    expect(c.startDraft).toHaveBeenCalledTimes(1);
    const [mine, bot] = (c.startDraft as unknown as { mock: { calls: string[][][] } }).mock.calls[0];
    expect(mine).toHaveLength(8);
    expect(bot).toHaveLength(8);
    expect(mine.some((id) => bot.includes(id))).toBe(false);
  });

  it("while drafting, there is no Go! yet", async () => {
    const { openDraft } = await import("./draft");
    openDraft(ctx());
    host.querySelector(".v2-draft-offers button")!.click();
    expect(host.querySelector(".v2-draft-go")).toBeNull();
    expect(host.querySelector(".v2-draft-deck")).toBeNull();
  });
});

/**
 * "Your deck" on a short phone (320 x 640): two-line card names make every
 * row taller, and the last row went under Go!. The pictures get shorter
 * until all three rows fit; wherever there is room they stay square.
 */
describe("Your deck fits above Go! on a short phone", () => {
  it("the picture's height share: square with room, shorter when names wrap, never under the floor", async () => {
    const { DECK_ART_MIN } = await import("./draft");
    const { tileArtShare } = await import("./tileFit");
    const share = (room: number, extras: number[], gap: number): number => tileArtShare(room, extras, 75, gap, DECK_ART_MIN);
    // A 390 x 844 phone: two rows of four with plenty of room.
    expect(share(520, [44, 44], 12)).toBe(1);
    // 320 x 640, Golden Age, four two-line names: every row 55 px besides its 75 px picture, 340 px to Go!.
    const s = share(340, [55, 55, 55], 8);
    expect(s).toBeLessThan(1);
    expect(3 * (55 + 75 * s) + 2 * 8).toBeLessThanOrEqual(340 + 1e-9);
    // Text so big that even the floor cannot fit: the floor, and the deck scrolls.
    expect(share(200, [80, 80, 80], 8)).toBe(DECK_ART_MIN);
    expect(share(300, [], 8)).toBe(1);
  });

  it("the stylesheet lets a picture get shorter, cropped to its middle", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("../styles/home.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/\.v2-draft-deck \.v2-tile-art \{ aspect-ratio: 1 \/ var\(--tile-art, 1\); min-height: 0; overflow: hidden; \}/);
    expect(css).toMatch(/\.v2-draft-deck \.v2-tile-art canvas \{ object-fit: cover;/);
  });

  it("measured on the page: four two-line names, all eight above Go!", async () => {
    const { openDraft, fitDeckArt } = await import("./draft");
    openDraft(ctx());
    for (let round = 0; round < DRAFT_ROUNDS; round++) host.querySelector(".v2-draft-offers button")!.click();
    const grid = host.querySelector(".v2-draft-deck__grid")!;
    const bar = host.querySelector(".v2-footer")!;
    doc.body.appendChild(host);
    // 320 x 640 as measured in the Golden Age: three a row, 81 px tiles with
    // 75 px pictures; the grid starts at 133 and Go!'s bar at 479. The last
    // four cards have two-line names (55 px besides the picture), the rest one line (40 px).
    const rect = (left: number, top: number, w: number, h: number) => ({ left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top });
    const extras = [40, 40, 40, 40, 55, 55, 55, 55];
    const tiles = grid.children;
    const layout = (): number => {
      const share = parseFloat(grid.dataset.tileArt ?? "") || 1;
      const art = 75 * share;
      let y = 133;
      let bottom = 0;
      for (let row = 0; row < 3; row++) {
        const inRow = tiles.slice(row * 3, row * 3 + 3);
        const h = art + Math.max(...inRow.map((_, i) => extras[row * 3 + i]));
        const top = y;
        inRow.forEach((t, i) => {
          (t as unknown as { getBoundingClientRect: () => unknown }).getBoundingClientRect = () => rect(16 + i * 89, top, 81, h);
          const a = t.querySelector(".v2-tile-art")!;
          (a as unknown as { getBoundingClientRect: () => unknown }).getBoundingClientRect = () => rect(19 + i * 89, top + 3, 75, art);
        });
        bottom = y + h;
        y += h + 8;
      }
      (grid as unknown as { getBoundingClientRect: () => unknown }).getBoundingClientRect = () => rect(16, 133, 288, bottom - 133);
      return bottom;
    };
    (bar as unknown as { getBoundingClientRect: () => unknown }).getBoundingClientRect = () => rect(0, 479, 320, 90);
    vi.stubGlobal("getComputedStyle", () => ({ rowGap: "8px", getPropertyValue: () => "" }));
    expect(layout()).toBeGreaterThan(479); // as it was: the last row under Go!
    expect(fitDeckArt(grid as unknown as HTMLElement, bar as unknown as HTMLElement)).toBe(true);
    const share = parseFloat(grid.dataset.tileArt ?? "");
    expect(grid.style["--tile-art"]).toBe(grid.dataset.tileArt);
    expect(share).toBeGreaterThanOrEqual(0.6);
    expect(share).toBeLessThan(1);
    expect(layout()).toBeLessThanOrEqual(479 - 6 + 1); // every row above Go!, its shadow too
    // Measured again with nothing changed: the same share (no loop).
    fitDeckArt(grid as unknown as HTMLElement, bar as unknown as HTMLElement);
    expect(parseFloat(grid.dataset.tileArt ?? "")).toBe(share);
    // Once the screen has gone, the fit stops.
    host.remove();
    expect(fitDeckArt(grid as unknown as HTMLElement, bar as unknown as HTMLElement)).toBe(false);
  });
});
