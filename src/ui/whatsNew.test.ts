/**
 * What's new and Welcome back (S37) in a fake DOM: once per update, never
 * for a brand-new player, never before the guided battle, one sheet when
 * both are due, no gift and no "how long", and a warm-up match.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, pressKey, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

function memStorage(init: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data: Record<string, string> = { ...init };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage & { data: Record<string, string> };
}

const TODAY = "2026-12-24";
const PLAYED = { "cr-clone-arena-theme": "normal", "cr-clone-tutorial": "done", "cr-clone-tutored": "1" };

let doc: FakeDocument;
let store: ReturnType<typeof memStorage>;

async function boot(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  store = memStorage(init);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  // Modules that listen on window at import time.
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const wn = await import("./whatsNew");
  const slots = await import("../app/slots");
  const comeback = await import("../meta/comeback");
  const tr = (await import("./i18n")).tr;
  const startWarmUp = vi.fn();
  let busy = false;
  wn.installHomeSheet({ tr, store, today: () => TODAY, busy: () => busy, startWarmUp });
  /** One visit to Home's Battle tab: renders the slot, returns its cleanup. */
  const visit = (): (() => void) => slots.renderHomeSlots("battle-top", doc.createElement("div") as unknown as HTMLElement);
  return { wn, comeback, visit, startWarmUp, setBusy: (b: boolean) => void (busy = b) };
}

const sheet = (): FakeElement | null => doc.querySelector(".wn-backdrop");
const textOf = (el: FakeElement | null): string => {
  if (!el) return "";
  const parts: string[] = [];
  const walk = (n: FakeElement): void => {
    if (n.children.length === 0) parts.push(n.textContent ?? "");
    for (const c of n.children) walk(c);
  };
  walk(el);
  return parts.join(" ");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("What's new", () => {
  it("shows once on this tablet for a child who played before, led by pictures", async () => {
    const { wn, visit } = await boot(PLAYED);
    visit();
    const s = sheet();
    expect(s).not.toBeNull();
    expect(s!.querySelector(".wn-title")!.textContent).toBe("What's new");
    const items = s!.querySelectorAll(".wn-item");
    expect(items.map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow", "sparks", "camp", "party", "wardrobe"]);
    for (const i of items) expect(i.querySelector(".wn-pic")).not.toBeNull();
    // The changes a child must know get a row with a line; the smaller news
    // are small tiles (a picture and a few words) so it stays one screen.
    expect(s!.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow"]);
    expect(s!.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic)).toEqual(["sparks", "camp", "party", "wardrobe"]);
    // Where things moved, gifts right away, one coin and no Shop.
    const text = textOf(s);
    // The new tab bar is drawn with its four names (no longer a line of text),
    // across the row under its title, Battle lit; the Sparks picture is the mint bar.
    const item = (pic: string): FakeElement => s!.querySelectorAll(".wn-item").find((i) => i.dataset.pic === pic)!;
    const tabsPic = item("tabs").querySelector(".wn-pic--tabs")!;
    expect(tabsPic.querySelectorAll(".wn-tab").map((t) => t.textContent)).toEqual(["Cards", "Battle", "Trail", "Me"]);
    expect(tabsPic.querySelectorAll(".wn-tab.is-on").map((t) => t.textContent)).toEqual(["Battle"]);
    expect(item("tabs").classList.contains("wn-item--wide")).toBe(true);
    expect(item("sparks").querySelector(".wn-pic--sparks")!.innerHTML).toContain("wn-sparkbar__fill");
    expect(text).toContain("The Crown Pass is in Trail.");
    expect(text).toContain("Just gold, no Shop");
    expect(text).toContain("You lost nothing.");
    expect(text).toContain("Gifts open right away");
    // The rest of this update: the Sparks colour, the camp's new name, Party modes, the wardrobe.
    expect(text).toContain("New Sparks colour");
    expect(text).toContain("New name: Bone Camp");
    expect(text).toContain("Party modes in Trail");
    expect(text).toContain("Tower wardrobe in Me");
    // No warm-up on a plain What's new.
    expect(s!.querySelector(".wn-warm")).toBeNull();
    (s!.querySelector(".wn-done") as FakeElement).click();
    expect(sheet()).toBeNull();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe(wn.latestNews()!.id);
    visit();
    expect(sheet()).toBeNull();
  });

  it("in the Golden Age: the same news in Arabic, without the Classic camp's new name", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic" });
    visit();
    const s = sheet()!;
    expect(s.querySelector(".wn-title")!.textContent).toBe("ما الجديد");
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow", "sparks", "party", "wardrobe"]);
    expect(wn.newsItemsFor(wn.latestNews()!, true).some((i) => i.pic === "camp")).toBe(false);
    expect(wn.newsItemsFor(wn.latestNews()!, false).some((i) => i.pic === "camp")).toBe(true);
    const text = textOf(s);
    for (const w of ["ذهب فقط، بلا متجر", "لم تخسر شيئًا.", "لون جديد للشرارات", "أنماط المرح في الرحلة", "خزانة الأبراج في قسم أنا"]) expect(text).toContain(w);
    expect(text).not.toMatch(/[A-Za-z]/);
  });

  it("a brand-new player never sees it: nothing they know has changed", async () => {
    const { wn, visit } = await boot({ "cr-clone-arena-theme": "normal" });
    wn.settleNewsAtBoot(store, false);
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe(wn.latestNews()!.id);
    store.data["cr-clone-tutorial"] = "done"; // the guided battle, then Home
    visit();
    expect(sheet()).toBeNull();
  });

  it("a child who played before keeps it waiting at boot", async () => {
    const { wn } = await boot(PLAYED);
    wn.settleNewsAtBoot(store, true);
    expect(store.data[wn.NEWS_SEEN_KEY]).toBeUndefined();
  });

  it("never shows before the guided battle is done (the tutorial and the edition gate come first)", async () => {
    const { visit } = await boot({ "cr-clone-arena-theme": "normal" });
    visit();
    expect(sheet()).toBeNull();
  });

  it("Escape, the close button or a tap outside close it, and it counts as seen", async () => {
    for (const how of ["escape", "x", "outside"] as const) {
      const { wn, visit } = await boot(PLAYED);
      visit();
      const s = sheet()!;
      if (how === "escape") pressKey(doc, "Escape");
      else if (how === "x") (s.querySelector(".wn-x") as FakeElement).click();
      else s.click();
      expect(sheet(), how).toBeNull();
      expect(store.data[wn.NEWS_SEEN_KEY], how).toBe(wn.latestNews()!.id);
    }
  });

  it("leaving Home under it takes it down unseen, and it comes back next time", async () => {
    const { wn, visit } = await boot(PLAYED);
    const cleanup = visit();
    expect(sheet()).not.toBeNull();
    cleanup();
    await Promise.resolve();
    expect(sheet()).toBeNull();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBeUndefined();
    visit();
    expect(sheet()).not.toBeNull();
  });

  it("waits while the first-gift pointer or another sheet has the child", async () => {
    const { visit, setBusy } = await boot(PLAYED);
    setBusy(true);
    visit();
    expect(sheet()).toBeNull();
    setBusy(false);
    const other = doc.createElement("div");
    other.className = "nc-backdrop";
    doc.body.appendChild(other);
    visit();
    expect(sheet()).toBeNull();
    other.remove();
    visit();
    expect(sheet()).not.toBeNull();
  });
});

describe("one sheet at a time", () => {
  it("the New cards sheet waits for it (registered after it, as in main.ts), then comes on a later visit", async () => {
    const { wn, visit } = await boot(PLAYED);
    const nc = await import("./newCards");
    const tr = (await import("./i18n")).tr;
    nc.installNewCards({
      tr,
      store,
      owned: () => new Set(),
      trophies: () => 0,
      guiding: () => wn.homeSheetOpen(),
      startTrial: () => {},
      portrait: () => doc.createElement("canvas") as unknown as HTMLElement,
    });
    visit();
    expect(doc.querySelectorAll(".wn-backdrop")).toHaveLength(1);
    expect(doc.querySelector(".nc-backdrop")).toBeNull();
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    visit();
    expect(sheet()).toBeNull();
    expect(doc.querySelector(".nc-backdrop")).not.toBeNull();
  });

  it("main.ts registers it before the New cards sheet, which waits for it", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(new URL("../main.ts", import.meta.url), "utf8") as string;
    expect(main.indexOf("registerHomeSheet(ctx);")).toBeGreaterThan(0);
    expect(main.indexOf("registerHomeSheet(ctx);")).toBeLessThan(main.indexOf("registerNewCards(ctx);"));
    const nc = readFileSync(new URL("./newCards.ts", import.meta.url), "utf8") as string;
    expect(nc).toMatch(/guiding: \(\) => [^\n]*homeSheetOpen\(\)/);
  });
});

describe("Welcome back", () => {
  async function away(days: number, names: [string, string][] | null = null) {
    const ctx = await boot(PLAYED);
    store.data[ctx.wn.NEWS_SEEN_KEY] = ctx.wn.latestNews()!.id;
    const d = new Date(Date.UTC(2026, 11, 24 - days));
    const day = d.toISOString().slice(0, 10);
    const now = ctx.wn.cardNamesNow(false);
    ctx.comeback.writeLastPlayed(store, ctx.comeback.lastPlayedNow(day, names ?? now, "normal"));
    return ctx;
  }

  it("a quiet visit just remembers the day on this tablet", async () => {
    const { comeback, visit } = await away(3);
    visit();
    expect(sheet()).toBeNull();
    expect(comeback.readLastPlayed(store)!.day).toBe(TODAY);
  });

  it("after 20 days: nothing; after 21: a welcome with a warm-up match", async () => {
    let w = await away(20);
    w.visit();
    expect(sheet()).toBeNull();
    w = await away(21);
    w.visit();
    const s = sheet()!;
    expect(s.querySelector(".wn-title")!.textContent).toBe("Welcome back!");
    expect(s.querySelector(".wn-warm")).not.toBeNull();
    expect(textOf(s)).toContain("No trophies.");
  });

  it("shows the cards and names that are new since then", async () => {
    const ctx = await boot(PLAYED);
    const now = ctx.wn.cardNamesNow(false);
    const before = now.filter(([id]) => id !== "digger").map(([id, n]) => [id, id === "knight" ? "Old Knight" : n] as [string, string]);
    store.data[ctx.wn.NEWS_SEEN_KEY] = ctx.wn.latestNews()!.id;
    ctx.comeback.writeLastPlayed(store, ctx.comeback.lastPlayedNow("2026-10-01", before, "normal"));
    ctx.visit();
    const s = sheet()!;
    expect(s.querySelectorAll(".wn-cardpic").map((c) => c.dataset.card)).toEqual(["digger"]);
    const renamed = s.querySelectorAll(".wn-name");
    expect(renamed.map((c) => c.dataset.card)).toEqual(["knight"]);
    expect(textOf(renamed[0])).toContain("Was: Old Knight");
  });

  it("never says how long the child was away, never says 'missed', and gives no gift", async () => {
    const { visit } = await away(400);
    visit();
    const text = textOf(sheet());
    expect(text).not.toMatch(/\d|[٠-٩]/);
    expect(text).not.toMatch(/\b(days?|weeks?|months?|years?|ago|missed|while|long)\b/i);
    expect(text).not.toMatch(/\b(gift|gold|reward|claim|collect|free)\b/i);
    expect(sheet()!.querySelector(".v2-claim, .rw-gift")).toBeNull();
  });

  it("the warm-up closes it, counts it as seen and starts the match", async () => {
    const { comeback, visit, startWarmUp } = await away(30);
    visit();
    (sheet()!.querySelector(".wn-warm") as FakeElement).click();
    expect(sheet()).toBeNull();
    expect(startWarmUp).toHaveBeenCalledTimes(1);
    expect(comeback.readLastPlayed(store)!.day).toBe(TODAY);
    visit();
    expect(sheet()).toBeNull();
  });

  it("when both are due: Welcome back first, What's new on a later visit, never straight after it", async () => {
    const ctx = await away(30);
    delete store.data[ctx.wn.NEWS_SEEN_KEY];
    const hooks = await import("../app/hooks");
    ctx.visit();
    expect(doc.querySelectorAll(".wn-backdrop")).toHaveLength(1);
    expect(sheet()!.querySelector(".wn-title")!.textContent).toBe("Welcome back!");
    expect(sheet()!.querySelectorAll(".wn-item")).toHaveLength(0);
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    expect(ctx.comeback.readLastPlayed(store)!.day).toBe(TODAY);
    // A redraw of the same visit to Home (a quest collected): nothing more.
    ctx.visit();
    expect(sheet()).toBeNull();
    // Off to a battle and back: now What's new.
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    ctx.visit();
    expect(sheet()!.querySelector(".wn-title")!.textContent).toBe("What's new");
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    expect(store.data[ctx.wn.NEWS_SEEN_KEY]).toBe(ctx.wn.latestNews()!.id);
  });
});

describe("the sheets' words", () => {
  it("say eight words or fewer a sentence, in both languages", async () => {
    const { wn } = await boot(PLAYED);
    const lines = [
      ...wn.NEWS.flatMap((u) => u.items.flatMap((i) => [...i.title, ...(i.line ?? [])])),
      ...Object.values(wn.SHEET_WORDS).flat(),
    ];
    for (const l of lines) expect(longestSentence(l), l).toBeLessThanOrEqual(WORDS_PER_LINE);
  });

  it("never name chests or gems (they are gone), in either edition", async () => {
    const { wn } = await boot(PLAYED);
    const all = [...wn.NEWS.flatMap((u) => u.items.flatMap((i) => [...i.title, ...(i.line ?? [])])), ...Object.values(wn.SHEET_WORDS).flat()];
    for (const l of all) expect(l).not.toMatch(/\b(chests?|gems?)\b|صندوق|صناديق|جوهر|جواهر/i);
  });

  it("every update has its own id", async () => {
    const { wn } = await boot(PLAYED);
    const ids = wn.NEWS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(wn.latestNews()!.items.length).toBeGreaterThan(0);
  });
});
