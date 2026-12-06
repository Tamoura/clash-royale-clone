import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const made = vi.hoisted(() => ({ ids: [] as string[], cached: new Set<string>() }));
vi.mock("../render3d/cardportraits", () => ({
  cardPortrait: vi.fn((id: string) => {
    made.ids.push(id);
    made.cached.add(id);
    return {};
  }),
  portraitCached: (id: string) => made.cached.has(id),
}));

describe("spell pictures are made in the background once Home shows (S07)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    made.ids.length = 0;
    made.cached.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("makes each spell's picture once, one per quiet moment, skipping ones already made", async () => {
    vi.stubGlobal("document", { hidden: false });
    made.cached.add("rage"); // the hand already asked for it
    const { emit } = await import("../app/hooks");
    const { WARM_GAP_MS } = await import("./spellPictureWarm");
    const { SPELL_PICTURES } = await import("../render3d/spellPortraits");
    emit("screen", { id: "collection", sceneMode: "none" });
    vi.advanceTimersByTime(WARM_GAP_MS * 3);
    expect(made.ids).toEqual([]); // not before Home
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.advanceTimersByTime(WARM_GAP_MS);
    expect(made.ids.length).toBe(1);
    vi.advanceTimersByTime(WARM_GAP_MS * 20);
    expect(made.ids).toEqual(SPELL_PICTURES.filter((id) => id !== "rage"));
    // Home again: nothing more to do.
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.advanceTimersByTime(WARM_GAP_MS * 20);
    expect(made.ids.length).toBe(SPELL_PICTURES.length - 1);
  });

  it("waits while the tab is hidden", async () => {
    const doc = { hidden: true };
    vi.stubGlobal("document", doc);
    const { emit } = await import("../app/hooks");
    const { WARM_GAP_MS } = await import("./spellPictureWarm");
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.advanceTimersByTime(WARM_GAP_MS * 10);
    expect(made.ids).toEqual([]);
    doc.hidden = false;
    vi.advanceTimersByTime(WARM_GAP_MS);
    expect(made.ids.length).toBe(1);
  });

  it("waits while a battle is on screen, and carries on in the menus", async () => {
    vi.stubGlobal("document", { hidden: false });
    const { emit } = await import("../app/hooks");
    const { WARM_GAP_MS } = await import("./spellPictureWarm");
    emit("screen", { id: "home", sceneMode: "diorama" });
    // Battle tapped straight away: nothing is drawn beside it.
    emit("screen", { id: "battle", sceneMode: "battle" });
    vi.advanceTimersByTime(WARM_GAP_MS * 20);
    expect(made.ids).toEqual([]);
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.advanceTimersByTime(WARM_GAP_MS);
    expect(made.ids.length).toBe(1);
    emit("screen", { id: "battle", sceneMode: "battle" });
    vi.advanceTimersByTime(WARM_GAP_MS * 20);
    expect(made.ids.length).toBe(1);
  });

  it("does nothing once the page is gone", async () => {
    vi.stubGlobal("document", { hidden: false });
    const { emit } = await import("../app/hooks");
    const { WARM_GAP_MS } = await import("./spellPictureWarm");
    emit("screen", { id: "home", sceneMode: "diorama" });
    vi.unstubAllGlobals(); // the page is gone before the first quiet moment
    vi.advanceTimersByTime(WARM_GAP_MS * 20);
    expect(made.ids).toEqual([]);
  });
});
