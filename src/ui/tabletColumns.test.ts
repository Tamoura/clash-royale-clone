/**
 * Two columns on a tablet (S28): Home's tabs and the deck editor put their
 * parts into two columns (screens/frame.ts splitColumns). On a phone the
 * columns are display: contents (styles/tablet.css), so a phone shows the
 * parts in the order they were added. (Whole Home tabs need real HTML
 * parsing, which the fake DOM does not do: the browser check compares
 * each tab's order with the build before this change.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TUTORED_KEY } from "../game/tutorial";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

function memStorage(init: Record<string, string> = {}): Storage {
  const data: Record<string, string> = { ...init };
  return {
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage;
}

let doc: FakeDocument;

async function boot() {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("localStorage", memStorage({ [TUTORED_KEY]: "1" }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("innerWidth", 820);
  vi.stubGlobal("innerHeight", 1180);
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const frame = await import("./screens/frame");
  return { frame };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("splitColumns", () => {
  it("adds two columns in order, the first at the inline start", async () => {
    const { frame } = await boot();
    const host = doc.createElement("div") as unknown as HTMLElement;
    const { a, b } = frame.splitColumns(host, "cards", true);
    const split = (host as unknown as FakeElement).children[0];
    expect(split.className).toBe("v2-split v2-split--cards v2-split--scroll");
    expect(split.children.map((c) => c.className)).toEqual(["v2-col v2-col--a", "v2-col v2-col--b"]);
    expect(split.children[0]).toBe(a as unknown as FakeElement);
    expect(split.children[1]).toBe(b as unknown as FakeElement);
    expect((frame.splitColumns(host, "battle").a.parentNode as HTMLElement | null)?.className).toBe("v2-split v2-split--battle");
  });

  it("a redraw puts each scrolling column back where it was", async () => {
    const { frame } = await boot();
    const host = doc.createElement("div") as unknown as HTMLElement;
    const first = frame.splitColumns(host, "cards", true);
    first.a.scrollTop = 40;
    first.b.scrollTop = 900;
    const tops = frame.columnScroll(host);
    expect(tops).toEqual([40, 900]);
    (host as unknown as FakeElement).innerHTML = "";
    (host as unknown as FakeElement).children.length = 0;
    const again = frame.splitColumns(host, "cards", true);
    frame.restoreColumnScroll(host, tops);
    expect([again.a.scrollTop, again.b.scrollTop]).toEqual([40, 900]);
  });

  it("a picked card scrolls the deck's own column into view on a tablet", async () => {
    const { frame } = await boot();
    const body = doc.createElement("div");
    body.className = "v2-screen-body";
    const { a } = frame.splitColumns(body as unknown as HTMLElement, "deck", true);
    const bar = doc.createElement("div");
    (a as unknown as FakeElement).appendChild(bar);
    expect(frame.scrollerOf(bar as unknown as HTMLElement)).toBe(a);
    // On a phone the column is folded away: the screen body scrolls.
    vi.stubGlobal("getComputedStyle", () => ({ display: "contents", getPropertyValue: () => "" }));
    expect(frame.scrollerOf(bar as unknown as HTMLElement)).toBe(body as unknown as HTMLElement);
  });
});
