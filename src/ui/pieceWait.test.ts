import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emit } from "../app/hooks";
import { piece, WARM_RECHECK_MS, WARM_START_MS, type Piece } from "../app/lazy";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { openPiece, pieceReady, pieceWaiting, pieceWords, warmUpPieces, WAIT_GIVE_UP_MS, WAIT_SHOW_MS } from "./pieceWait";

/** A piece whose loads the test settles by hand. */
function handPiece(name: string): { p: Piece<{ open: (x: string) => void }>; loads: () => number; settle: (ok: boolean) => Promise<void> } {
  let n = 0;
  const waiting: { resolve: (m: { open: (x: string) => void }) => void; reject: (e: Error) => void }[] = [];
  const p = piece(name, () => {
    n++;
    return new Promise<{ open: (x: string) => void }>((resolve, reject) => waiting.push({ resolve, reject }));
  });
  return {
    p,
    loads: () => n,
    settle: async (ok) => {
      const w = waiting.shift()!;
      if (ok) w.resolve({ open: (x) => opened.push(`${name}:${x}`) });
      else w.reject(new TypeError(`Failed to fetch dynamically imported module: /assets/${name}-Ab12.js`));
      for (let i = 0; i < 4; i++) await Promise.resolve();
    },
  };
}

let opened: string[] = [];

describe("the words (Golden Age in tests: no saved edition reads as Arabic)", () => {
  it("are kind and say what to do, in Arabic", () => {
    expect(pieceWords()).toEqual({
      loading: "جارٍ التحميل…",
      title: "عذرًا! لم يُحمَّل هذا الجزء",
      body: "تأكَّد أن الإنترنت يعمل، ثم حاول مرة أخرى.",
      again: "حاول مجددًا",
      back: "رجوع",
    });
  });
});

describe("opening a screen that loads on first use", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.useFakeTimers();
    doc = installFakeDom();
    opened = [];
  });
  afterEach(() => {
    document.querySelectorAll(".piece-wait, .ui-modal").forEach((n) => n.remove());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const wait = (): FakeElement | null => doc.querySelector(".piece-wait");
  const modal = (): FakeElement | null => doc.querySelector(".ui-modal");

  it("a piece already in opens at once, with no wait", async () => {
    const h = handPiece("ready");
    const load = h.p.load();
    await h.settle(true);
    await load;
    openPiece(h.p, (m) => m.open("now"));
    expect(opened).toEqual(["ready:now"]);
    expect(wait()).toBeNull();
  });

  it("one still loading holds taps at once, shows Loading… after a moment, then opens", async () => {
    const h = handPiece("slow");
    openPiece(h.p, (m) => m.open("later"));
    expect(opened).toEqual([]);
    expect(wait()).not.toBeNull();
    expect(pieceWaiting()).toBe(true);
    expect(wait()!.className).not.toContain("is-shown");
    vi.advanceTimersByTime(WAIT_SHOW_MS);
    expect(wait()!.className).toContain("is-shown");
    expect(doc.querySelector(".piece-wait__text")!.textContent).toBe("جارٍ التحميل…");
    await h.settle(true);
    expect(opened).toEqual(["slow:later"]);
    expect(wait()).toBeNull();
    expect(pieceWaiting()).toBe(false);
  });

  it("a failed load shows the kind message, never an error; Try again loads it and opens", async () => {
    const h = handPiece("offline");
    openPiece(h.p, (m) => m.open("retry"));
    await h.settle(false);
    expect(wait()).toBeNull();
    expect(modal()).not.toBeNull();
    expect(doc.querySelector(".ui-modal__title")!.textContent).toBe("عذرًا! لم يُحمَّل هذا الجزء");
    expect(doc.querySelector(".ui-modal__body")!.textContent).toBe("تأكَّد أن الإنترنت يعمل، ثم حاول مرة أخرى.");
    const ok = doc.querySelector(".ui-modal__ok")!;
    expect(ok.textContent).toContain("حاول مجددًا");
    expect(ok.className).toContain("ui-btn--cta"); // Try again is the big button
    expect(doc.querySelector(".ui-modal__cancel")!.textContent).toContain("رجوع");
    expect(opened).toEqual([]);
    ok.click();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(modal()).toBeNull();
    expect(h.loads()).toBe(2); // asked the network again
    await h.settle(true);
    expect(opened).toEqual(["offline:retry"]);
  });

  // Round 10 review: a new player's guided battle whose file failed ran its
  // clock, empty, under the kind message. A solo battle waits while it is up.
  it("a solo battle waits while the kind message is up, and goes on after Back or Try again", async () => {
    const { simHeld } = await import("../app/hooks");
    const h = handPiece("held");
    openPiece(h.p, (m) => m.open("x"));
    expect(simHeld()).toBe(false);
    await h.settle(false);
    expect(modal()).not.toBeNull();
    expect(simHeld()).toBe(true);
    doc.querySelector(".ui-modal__cancel")!.click();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(simHeld()).toBe(false);
    openPiece(h.p, (m) => m.open("y"));
    await h.settle(false);
    expect(simHeld()).toBe(true);
    doc.querySelector(".ui-modal__ok")!.click();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(simHeld()).toBe(false);
    await h.settle(true);
    expect(opened).toEqual(["held:y"]);
  });

  it("Back leaves everything as it was", async () => {
    const h = handPiece("back");
    openPiece(h.p, (m) => m.open("x"));
    await h.settle(false);
    doc.querySelector(".ui-modal__cancel")!.click();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(modal()).toBeNull();
    expect(h.loads()).toBe(1);
    expect(opened).toEqual([]);
  });

  it("a load that never ends turns into the same kind message after a while", async () => {
    const h = handPiece("stalled");
    openPiece(h.p, (m) => m.open("x"));
    vi.advanceTimersByTime(WAIT_GIVE_UP_MS);
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(wait()).toBeNull();
    expect(modal()).not.toBeNull();
    // It lands after all: the message is up, nothing opens behind it.
    await h.settle(true);
    expect(opened).toEqual([]);
    doc.querySelector(".ui-modal__ok")!.click();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(opened).toEqual(["stalled:x"]); // in by now: Try again opens it at once
  });

  it("does not open over another screen that took over while it loaded", async () => {
    const h = handPiece("late");
    openPiece(h.p, (m) => m.open("x"));
    emit("screen", { id: "battle", sceneMode: "battle" });
    await h.settle(true);
    expect(opened).toEqual([]);
    expect(wait()).toBeNull();
  });

  // Round 10 review: a load that failed after another screen had taken over
  // was not tested. The child is somewhere else now: no kind message, and the
  // caller hears it was dropped.
  it("a load that fails after another screen took over shows no message, and says it was dropped", async () => {
    const h = handPiece("gone");
    const dropped = vi.fn();
    emit("screen", { id: "home", sceneMode: "diorama" });
    openPiece(h.p, (m) => m.open("x"), dropped);
    emit("screen", { id: "collection", sceneMode: "none" });
    await h.settle(false);
    expect(modal()).toBeNull();
    expect(wait()).toBeNull();
    expect(opened).toEqual([]);
    expect(dropped).toHaveBeenCalledTimes(1);
  });

  it("Home drawn again under the wait is still Home: the piece opens", async () => {
    emit("screen", { id: "home", sceneMode: "diorama" });
    const h = handPiece("redraw");
    openPiece(h.p, (m) => m.open("x"));
    emit("screen", { id: "home", sceneMode: "diorama" });
    await h.settle(true);
    expect(opened).toEqual(["redraw:x"]);
  });

  it("a flow that must have the piece first gets it, or null after Back (nothing half done)", async () => {
    const h = handPiece("reveal");
    const got = pieceReady(h.p);
    await h.settle(false);
    doc.querySelector(".ui-modal__cancel")!.click();
    expect(await got).toBeNull();
    const again = pieceReady(h.p);
    await h.settle(true);
    expect(await again).not.toBeNull();
  });

  it("the quiet warm-up loads pieces after a while, and never under a battle", async () => {
    const h = handPiece("warm");
    emit("screen", { id: "battle", sceneMode: "battle" });
    const stop = warmUpPieces([h.p]);
    vi.advanceTimersByTime(WARM_START_MS + 500);
    expect(h.loads()).toBe(0);
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.advanceTimersByTime(WARM_RECHECK_MS + 500);
    expect(h.loads()).toBe(1);
    await h.settle(true);
    expect(h.p.now()).not.toBeNull();
    stop();
  });

  it("only the newest open runs", async () => {
    const a = handPiece("first");
    const b = handPiece("second");
    openPiece(a.p, (m) => m.open("a"));
    openPiece(b.p, (m) => m.open("b"));
    expect(doc.querySelectorAll(".piece-wait")).toHaveLength(1);
    await a.settle(true);
    await b.settle(true);
    expect(opened).toEqual(["second:b"]);
  });
});
