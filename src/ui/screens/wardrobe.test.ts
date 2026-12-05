/**
 * The Tower wardrobe (S36) on the Profile tab: earned looks only, picked
 * with a tap, "Surprise me" among the looks the child owns, no reveal.
 * The looks reach the towers before every battle; a friend game tells the
 * towers the other side is a friend (their towers wear the default look).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { WARDROBE_KEY } from "../../meta/wardrobe";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "../wordCount";

const towerCalls = vi.hoisted(() => ({ looks: [] as unknown[][] }));
vi.mock("../../render3d/scene3d", () => ({
  setTowerLooks: (...a: unknown[]) => void towerCalls.looks.push(a),
  setTowerFlair: () => {},
}));
vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));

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

let doc: FakeDocument;
let store: ReturnType<typeof memStorage>;
/** The edition's tr, from the same module load as the screen (so words and digits agree). */
let uiTr: (en: string, ar: string) => string = (en) => en;

function ctxAt(trophies: number): AppCtx {
  return {
    tr: uiTr,
    sound: {},
    scene: { refreshTowerLooks: vi.fn() },
    meta: {
      profile: { trophies },
      achievements: { counters: { bestTrophies: trophies, wins: 0 } },
      season: { best: trophies },
    },
  } as unknown as AppCtx;
}

async function load(init: Record<string, string> = {}, edition: "normal" | "arabic" = "normal") {
  vi.resetModules();
  towerCalls.looks.length = 0;
  doc = installFakeDom();
  store = memStorage({ "cr-clone-arena-theme": edition, ...init });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const w = await import("./wardrobe");
  const hooks = await import("../../app/hooks");
  uiTr = (await import("../i18n")).tr;
  return { w, hooks };
}

const look = (slot: string, id: string) => doc.querySelector(`.v2-look[data-slot="${slot}"][data-look="${id}"]`) as FakeElement;
const chosen = (slot: string) => doc.querySelector(`.v2-look[data-slot="${slot}"][aria-checked="true"]`)?.dataset.look;
const stored = () => JSON.parse(store.data[WARDROBE_KEY] ?? "{}");

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Tower wardrobe sheet", () => {
  it("shows the three kinds of look; a new player owns the usual ones and sees where the rest come from", async () => {
    const { w } = await load();
    w.openWardrobe(ctxAt(0));
    expect(doc.querySelector(".ui-sheet__title")!.textContent).toBe(uiTr("Tower wardrobe", "خزانة الأبراج"));
    expect(doc.querySelectorAll(".v2-wardrobe-group")).toHaveLength(3);
    expect([chosen("trim"), chosen("banner"), chosen("outfit")]).toEqual(["stone", "usual", "usual"]);
    expect(look("trim", "marble").classList.contains("is-unearned")).toBe(true);
    expect(look("trim", "marble").querySelector(".v2-look-how")!.textContent).toBe(uiTr("Trophy Trail 2,000", "سلّم الكؤوس ٢٬٠٠٠"));
    expect(look("trim", "gold").querySelector(".v2-look-how")!.textContent).toBe(uiTr("Trophy Trail 600 or Crown Pass", "سلّم الكؤوس ٦٠٠ أو تذكرة التاج"));
    expect(look("banner", "diamonds").querySelector(".v2-look-how")!.textContent).toBe(uiTr("Win 2 challenges", "اربح تحديين"));
    // No grade, no price, no "limited", no clock anywhere on the sheet.
    const text = doc.querySelector(".v2-wardrobe")!.textContent!;
    expect(text).not.toMatch(/rare|epic|legend|limited|buy|price|gems?\b|left|hurry|day/i);
  });

  it("in the Golden Age the goals read in Arabic, with Arabic digits and the right count", async () => {
    const { w } = await load({}, "arabic");
    w.openWardrobe(ctxAt(0));
    expect(doc.querySelector(".ui-sheet__title")!.textContent).toBe("خزانة الأبراج");
    expect(look("trim", "marble").querySelector(".v2-look-how")!.textContent).toBe("سلّم الكؤوس ٢٬٠٠٠");
    expect(look("banner", "diamonds").querySelector(".v2-look-how")!.textContent).toBe("اربح تحديين");
    expect(look("outfit", "sea").querySelector(".v2-look-how")!.textContent).toBe("اربح ٣ تحديات");
  });

  it("a tap on a look the child has not earned only says where it comes from", async () => {
    const { w } = await load();
    const c = ctxAt(0);
    w.openWardrobe(c);
    look("trim", "marble").click();
    expect(store.data[WARDROBE_KEY]).toBeUndefined();
    expect(chosen("trim")).toBe("stone");
    expect(c.scene.refreshTowerLooks).not.toHaveBeenCalled();
    expect(doc.querySelector(".ui-toast")!.textContent).toBe(uiTr("Marble: Trophy Trail 2,000.", "رخام: سلّم الكؤوس ٢٬٠٠٠."));
  });

  it("a tap on an owned look wears it: stored, the towers told, the Home arena rebuilt, the picture redrawn", async () => {
    const { w } = await load();
    const c = ctxAt(1300);
    w.openWardrobe(c);
    // Nothing chosen yet: the towers keep the gold and ruby they already had.
    expect(chosen("trim")).toBe("ruby");
    const before = doc.querySelector(".v2-wardrobe-preview")!.innerHTML;
    towerCalls.looks.length = 0;
    look("banner", "stripes").click();
    expect(stored()).toEqual({ banner: "stripes" });
    expect(chosen("banner")).toBe("stripes");
    expect(c.scene.refreshTowerLooks).toHaveBeenCalledTimes(1);
    expect(towerCalls.looks.at(-1)).toEqual([{ trim: "ruby", banner: "stripes", outfit: "usual" }, false]);
    expect(doc.querySelector(".v2-wardrobe-preview")!.innerHTML).not.toBe(before);
    look("trim", "stone").click();
    look("outfit", "forest").click();
    expect(stored()).toEqual({ banner: "stripes", trim: "stone", outfit: "forest" });
    expect(towerCalls.looks.at(-1)).toEqual([{ trim: "stone", banner: "stripes", outfit: "forest" }, false]);
  });

  it("Surprise me picks only owned looks, a new one in each kind that has another, with no reveal", async () => {
    const { w } = await load({ "cr-clone-challenges-done": JSON.stringify(["first-defense", "little-ones", "tank-stop", "giant-trouble", "air-raid"]) });
    const c = ctxAt(1700);
    w.openWardrobe(c);
    const surprise = doc.querySelector(".v2-wardrobe-surprise") as FakeElement;
    let prev = [chosen("trim"), chosen("banner"), chosen("outfit")];
    for (let i = 0; i < 12; i++) {
      surprise.click();
      const now = [chosen("trim"), chosen("banner"), chosen("outfit")];
      for (const [k, slot] of ["trim", "banner", "outfit"].entries()) {
        expect(look(slot, now[k]!).classList.contains("is-unearned"), `${slot} ${now[k]}`).toBe(false);
        expect(now[k], slot).not.toBe(prev[k]);
      }
      expect(stored()).toEqual({ trim: now[0], banner: now[1], outfit: now[2] });
      prev = now;
    }
    // Copper and Marble need more than this child has.
    expect(prev[0]).not.toBe("copper");
    expect(prev[0]).not.toBe("marble");
    // No spin, no reveal, no waiting: nothing is left on a timer but the sheet's own focus.
    expect(doc.querySelectorAll(".v2-wardrobe [class*='spin'], .v2-wardrobe [class*='reveal']")).toHaveLength(0);
  });

  it("its words keep to eight a sentence, in both languages", async () => {
    const { w } = await load();
    for (const [en, ar] of w.wardrobeWords()) {
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("the Kite banner's picture has one cross-stick, never two crossed sticks (which would read as a cross)", async () => {
    const { w } = await load();
    const art = w.lookArt("banner", "kite");
    // Every straight gold stick in the picture: a path of M..h or M..v moves.
    const sticks = [...art.matchAll(/<path fill="none" stroke="[^"]+" stroke-width="[^"]+" d="([^"]+)"/g)].map((m) => m[1]);
    const vertical = sticks.filter((d) => /^M[\d. -]+v/.test(d) || /[\d.]v[\d.]/.test(d)).length;
    const horizontal = sticks.filter((d) => /h[\d.]/.test(d)).length;
    expect(horizontal).toBe(1);
    expect(vertical).toBe(0);
  });

  it("an outfit's picture shows its mantle wider than the head, as the battle does; the usual clothes have none", async () => {
    const { w } = await load();
    expect(w.lookArt("outfit", "usual")).not.toContain("v2-wardrobe-mantle");
    for (const id of ["forest", "sea", "plum"]) {
      const art = w.lookArt("outfit", id);
      const head = Number(/<circle[^>]* r="([\d.]+)"/.exec(art)![1]);
      const mantle = /<path class="v2-wardrobe-mantle"[^>]* d="M([\d.]+) [\d.]+h([\d.]+)q([\d.]+) [\d.]+ ([\d.]+) /.exec(art)!;
      // Its widest span: the flat top plus a flare on each side.
      const width = Number(mantle[2]) + 2 * Number(mantle[4]);
      expect(width, id).toBeGreaterThan(2 * head * 1.5);
    }
  });
});

describe("the looks reach the towers", () => {
  it("at once, before every battle, and a friend game marks the other side as a friend", async () => {
    const { w, hooks } = await load({ [WARDROBE_KEY]: JSON.stringify({ trim: "gold", banner: "tree", outfit: "plum" }) });
    const c = ctxAt(1700);
    w.registerWardrobe(c);
    expect(towerCalls.looks.at(-1)).toEqual([{ trim: "gold", banner: "usual", outfit: "plum" }, false]);
    hooks.emit("matchStart", { kind: "ladder", online: false, replay: false } as never);
    expect(towerCalls.looks.at(-1)![1]).toBe(false);
    hooks.emit("matchStart", { kind: "ladder", online: true, replay: false } as never);
    expect(towerCalls.looks.at(-1)![1]).toBe(true);
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    expect(towerCalls.looks.at(-1)![1]).toBe(false);
  });

  it("the Profile card opens the sheet", async () => {
    const { w } = await load();
    const card = w.wardrobeEntry(ctxAt(0));
    expect(card.textContent).toContain(uiTr("Tower wardrobe", "خزانة الأبراج"));
    (card as unknown as FakeElement).click();
    expect(doc.querySelector(".v2-wardrobe")).not.toBeNull();
  });
});

describe("the Eid crest in the wardrobe (S50)", () => {
  const CREST = { "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1448-10" }) };

  it("is never shown before it is given: nothing announces it", async () => {
    const { w } = await load({}, "arabic");
    w.openWardrobe(ctxAt(3000));
    expect(look("banner", "crest")).toBeNull();
    expect(doc.querySelector(".v2-wardrobe")!.textContent).not.toMatch(/شعار العيد|العيد/);
  });

  it("once given, it is a banner the child can wear, named in Arabic, drawn as a rosette over a band of diamonds", async () => {
    const { w } = await load(CREST, "arabic");
    const c = ctxAt(0);
    w.openWardrobe(c);
    const b = look("banner", "crest");
    expect(b).not.toBeNull();
    expect(b.classList.contains("is-unearned")).toBe(false);
    expect(b.querySelector(".v2-look-name")!.textContent).toBe("شعار العيد");
    expect(b.innerHTML).toMatch(/<circle/); // the rosette's round petals
    b.click();
    expect(stored()).toEqual({ banner: "crest" });
    expect(chosen("banner")).toBe("crest");
    expect(c.scene.refreshTowerLooks).toHaveBeenCalled();
    expect(towerCalls.looks.at(-1)?.[0]).toMatchObject({ banner: "crest" });
  });

  it("Classic never shows or wears it, even when a moved save carries it", async () => {
    const { w } = await load({ ...CREST, [WARDROBE_KEY]: JSON.stringify({ banner: "crest" }) }, "normal");
    w.openWardrobe(ctxAt(0));
    expect(look("banner", "crest")).toBeNull();
    expect(chosen("banner")).toBe("usual");
    expect(w.currentLooks(ctxAt(0)).banner).toBe("usual");
  });
});
