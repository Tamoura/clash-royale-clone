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
  doc = installFakeDom();
  host = doc.createElement("div");
  // Modules that listen on window at import time.
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
});
afterEach(() => vi.unstubAllGlobals());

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
