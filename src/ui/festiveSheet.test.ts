/**
 * The Ramadan and Eid greetings (S50) in a fake DOM, through Home's sheet:
 * once per Ramadan, the Eid one only with the crest just given, never over
 * the guided battle, never with another sheet, gone with the switch, and no
 * countdown anywhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { festiveState, type Festive } from "../meta/festive";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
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

const TODAY = "2027-02-10";
/** Stands for the newest update's id; boot() puts the real one in once What's new is loaded. */
const NEWEST = "(newest)";
/** A Golden Age child who played before, with What's new already seen (the newest update). */
const GOLDEN = {
  "cr-clone-arena-theme": "arabic",
  "cr-clone-tutorial": "done",
  "cr-clone-tutored": "1",
  "cr-clone-news-seen": NEWEST,
  "cr-clone-last-played": JSON.stringify({ day: TODAY, ed: "arabic", names: {} }),
};
const RAMADAN: Festive = { day: "ramadan", id: "ramadan-1448" };
const EID: Festive = { day: "eid", id: "eid-1448-10" };

let doc: FakeDocument;
let store: ReturnType<typeof memStorage>;

async function boot(init: Record<string, string>, today: () => Festive | null, allowed: () => boolean = () => true) {
  vi.resetModules();
  doc = installFakeDom();
  store = memStorage(init);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const wn = await import("./whatsNew");
  if (store.getItem(wn.NEWS_SEEN_KEY) === NEWEST) store.setItem(wn.NEWS_SEEN_KEY, wn.NEWS[wn.NEWS.length - 1].id);
  const fs = await import("./festiveSheet");
  const keep = await import("../meta/keepsakes");
  const slots = await import("../app/slots");
  const hooks = await import("../app/hooks");
  const tr = (await import("./i18n")).tr;
  const wearCrest = vi.fn();
  const festive = () => fs.greetingDue(store, today(), allowed(), keep.loadKeepsakes(store)[keep.EID_CREST]);
  wn.installHomeSheet({ tr, store, today: () => TODAY, startWarmUp: vi.fn(), festive, wearCrest });
  const visit = (): (() => void) => slots.renderHomeSlots("battle-top", doc.createElement("div") as unknown as HTMLElement);
  /** Leave Home and come back (a battle, say): the next visit may show a sheet again. */
  const away = (): void => {
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
  };
  return { fs, keep, visit, away, wearCrest };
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
const press = (sel: string): void => (doc.querySelector(sel) as unknown as { click(): void }).click();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the rule (Golden Age, the switch, Ramadan for the lanterns)", () => {
  it("decorations only in the Golden Age, with the switch on, in Ramadan", () => {
    expect(festiveState(RAMADAN, true, true)).toEqual({ festive: RAMADAN, allowed: true, decorations: true });
    expect(festiveState(RAMADAN, true, false)).toEqual({ festive: RAMADAN, allowed: false, decorations: false });
    expect(festiveState(EID, true, true)).toEqual({ festive: EID, allowed: true, decorations: false });
    expect(festiveState(null, true, true).decorations).toBe(false);
    // Classic: nothing, whatever the calendar says.
    expect(festiveState(RAMADAN, false, true)).toEqual({ festive: null, allowed: false, decorations: false });
  });
});

describe("the Ramadan greeting", () => {
  it("shows once per Ramadan on Home, says رمضان كريم with the lantern string, and never comes back that Ramadan", async () => {
    const { visit, away } = await boot(GOLDEN, () => RAMADAN);
    visit();
    const s = sheet();
    expect(s).not.toBeNull();
    expect(doc.querySelector(".wn-title")?.textContent).toBe("رمضان كريم");
    expect(doc.querySelector(".fs-body--ramadan")).not.toBeNull();
    expect(doc.querySelector(".fs-pic")?.innerHTML).toContain('viewBox="0 0 160 72"'); // the lantern string
    expect(doc.querySelector(".fs-wear")).toBeNull(); // nothing to wear in Ramadan
    press(".wn-done");
    expect(sheet()).toBeNull();
    expect(store.data["cr-clone-festive-seen"]).toBe("ramadan-1448");
    away();
    visit();
    expect(sheet()).toBeNull();
  });

  it("comes again next Ramadan", async () => {
    let today: Festive = RAMADAN;
    const { visit, away } = await boot({ ...GOLDEN, "cr-clone-festive-seen": "ramadan-1447" }, () => today);
    visit();
    expect(sheet()).not.toBeNull();
    press(".wn-done");
    away();
    today = { day: "ramadan", id: "ramadan-1449" };
    visit();
    expect(doc.querySelector(".wn-title")?.textContent).toBe("رمضان كريم");
  });

  it("the lanterns go up a few days early, but the greeting waits for 1 Ramadan", async () => {
    let today: Festive = { ...RAMADAN, early: true };
    const { visit, away } = await boot(GOLDEN, () => today);
    visit();
    expect(sheet()).toBeNull();
    expect(store.data["cr-clone-festive-seen"]).toBeUndefined();
    today = RAMADAN;
    away();
    visit();
    expect(doc.querySelector(".wn-title")?.textContent).toBe("رمضان كريم");
  });

  it("never before the guided first battle is done (the tutorial and the edition gate come first)", async () => {
    const { visit } = await boot({ "cr-clone-arena-theme": "arabic" }, () => RAMADAN);
    visit();
    expect(sheet()).toBeNull();
    expect(store.data["cr-clone-festive-seen"]).toBeUndefined();
  });

  it("with Seasonal decorations off: no greeting, and it is not counted as seen", async () => {
    let on = false;
    const { visit, away } = await boot(GOLDEN, () => RAMADAN, () => on);
    visit();
    expect(sheet()).toBeNull();
    expect(store.data["cr-clone-festive-seen"]).toBeUndefined();
    on = true;
    away();
    visit();
    expect(sheet()).not.toBeNull();
  });

  it("waits behind Welcome back, and What's new waits behind it", async () => {
    const { visit, away } = await boot(
      {
        ...GOLDEN,
        "cr-clone-news-seen": "older",
        "cr-clone-last-played": JSON.stringify({ day: "2026-11-01", ed: "arabic", names: {} }),
      },
      () => RAMADAN,
    );
    visit();
    expect(doc.querySelector(".wn-sheet")?.className).toContain("is-welcome");
    press(".wn-done");
    away();
    visit();
    expect(doc.querySelector(".wn-sheet")?.className).toContain("is-festive");
    press(".wn-done");
    away();
    visit();
    expect(doc.querySelector(".wn-title")?.textContent).toBe("ما الجديد");
  });
});

describe("the Eid greeting and keepsake", () => {
  it("shows only when the crest came at this Eid, with the crest and a button that puts it on the towers", async () => {
    const { keep, visit, wearCrest } = await boot(GOLDEN, () => EID);
    visit();
    expect(sheet()).toBeNull(); // no crest given yet: nothing to say
    expect(keep.giveEidCrest(EID, true, store)).toBe(true);
    const ctx2 = await boot({ ...GOLDEN, "cr-clone-keepsakes": store.data["cr-clone-keepsakes"] }, () => EID);
    ctx2.visit();
    expect(doc.querySelector(".wn-title")?.textContent).toBe("عيد مبارك!");
    expect(textOf(sheet())).toContain("شعار العيد");
    expect(doc.querySelector(".fs-body--eid .fs-pic")).not.toBeNull();
    press(".fs-wear");
    expect(sheet()).toBeNull();
    expect(ctx2.wearCrest).toHaveBeenCalledTimes(1);
    expect(wearCrest).not.toHaveBeenCalled();
    expect(store.data["cr-clone-festive-seen"]).toBe("eid-1448-10");
  });

  it("a crest from an earlier Eid brings no greeting at a later one", async () => {
    const { visit } = await boot({ ...GOLDEN, "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1447-12" }) }, () => EID);
    visit();
    expect(sheet()).toBeNull();
  });

  it("Got it closes it too, once", async () => {
    const { visit, away, wearCrest } = await boot({ ...GOLDEN, "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1448-10" }) }, () => EID);
    visit();
    press(".wn-done");
    expect(wearCrest).not.toHaveBeenCalled();
    away();
    visit();
    expect(sheet()).toBeNull();
  });
});

describe("each occasion is greeted once, whatever the clock does", () => {
  it("Ramadan, then Eid, then the clock back to Ramadan and forward to Eid: exactly two greetings", async () => {
    let today: Festive = RAMADAN;
    const { visit, away } = await boot({ ...GOLDEN, "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1448-10" }) }, () => today);
    const titles: string[] = [];
    const step = (f: Festive): void => {
      today = f;
      away();
      visit();
      if (sheet()) {
        titles.push(doc.querySelector(".wn-title")?.textContent ?? "");
        press(".wn-done");
      }
    };
    for (const f of [RAMADAN, EID, RAMADAN, EID, { ...RAMADAN }, EID]) step(f);
    expect(titles).toEqual(["رمضان كريم", "عيد مبارك!"]);
    expect(store.data["cr-clone-festive-seen"]).toBe("ramadan-1448 eid-1448-10");
  });

  it("an Eid first (the clock set forward) and then today's Ramadan: each once", async () => {
    let today: Festive = EID;
    const { visit, away } = await boot({ ...GOLDEN, "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1448-10" }) }, () => today);
    visit();
    press(".wn-done");
    for (const f of [RAMADAN, EID, RAMADAN]) {
      today = f;
      away();
      visit();
      if (sheet()) press(".wn-done");
    }
    expect(store.data["cr-clone-festive-seen"]).toBe("eid-1448-10 ramadan-1448");
  });

  it("reads the one id an older build kept, and keeps only the newest few", async () => {
    const { fs } = await boot(GOLDEN, () => null);
    const mem = memStorage({ "cr-clone-festive-seen": "ramadan-1448" });
    expect(fs.greetingDue(mem, RAMADAN, true, undefined)).toBeNull();
    expect(fs.greetingDue(mem, { day: "ramadan", id: "ramadan-1449" }, true, undefined)).toEqual({ kind: "ramadan", id: "ramadan-1449" });
    for (let y = 1449; y < 1449 + fs.FESTIVE_SEEN_MAX + 3; y++) fs.markGreetingSeen(mem, `ramadan-${y}`);
    const kept = mem.data["cr-clone-festive-seen"].split(" ");
    expect(kept).toHaveLength(fs.FESTIVE_SEEN_MAX);
    expect(kept.at(-1)).toBe(`ramadan-${1449 + fs.FESTIVE_SEEN_MAX + 2}`);
    // Junk in the stored value is ignored, never shown or kept.
    expect(fs.seenIds("ramadan-1448 <b> eid-1448-10")).toEqual(["ramadan-1448", "eid-1448-10"]);
  });
});

describe("the greetings' words", () => {
  it("are short, carry no number and no countdown, and name no crescent", async () => {
    const { fs } = await boot(GOLDEN, () => null);
    for (const [en, ar] of Object.values(fs.FESTIVE_WORDS)) {
      for (const line of [en, ar]) {
        expect(longestSentence(line), line).toBeLessThanOrEqual(WORDS_PER_LINE);
        expect(line).not.toMatch(/[0-9٠-٩]/);
        expect(line).not.toMatch(/days?|left|hurry|miss|only|crescent|moon|يوم|أيام|باقي|بقي|أسرع|هلال|قمر/i);
      }
    }
  });

  it("greetingDue: storage that cannot be read never nags", async () => {
    const { fs } = await boot(GOLDEN, () => null);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(fs.greetingDue(broken, RAMADAN, true, undefined)).toBeNull();
    expect(fs.greetingDue(null, RAMADAN, true, undefined)).toBeNull();
    expect(fs.greetingDue(memStorage(), null, true, undefined)).toBeNull();
    expect(() => fs.markGreetingSeen(broken, "ramadan-1")).not.toThrow();
  });
});
