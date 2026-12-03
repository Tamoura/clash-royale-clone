/**
 * The Champion Studio screen itself (S29), in the fake DOM: a champion
 * saved on 8fcfbcc opens and, saved again untouched, is stored byte for
 * byte the same; "How many" draws its number (one figure, three, five);
 * and the Golden Age line under the preview parts its numbers with the
 * Arabic comma, never a dot shaped like the Arabic zero.
 *
 * WebGL, the cast pack and the sub-screen frame are stand-ins: what is
 * under test is the Studio's own state and DOM.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAMPION_STORAGE_KEY } from "../../game/customcard";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { SAVED_ON_8FCFBCC } from "./studioSaves.testkit";

vi.mock("three", async (orig) => ({
  ...(await orig<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    toneMapping = 0;
    toneMappingExposure = 1;
    setSize(): void {}
    render(): void {}
    dispose(): void {}
  },
}));
vi.mock("../../render3d/cast/index", () => ({
  animateKitTroop: () => {},
  castLoaded: () => false,
  castReady: () => Promise.resolve(false),
  championBake: () => null,
  forgetChampionBake: () => {},
  makeChampionUnit: () => null,
}));
vi.mock("../../render3d/characters3d", async () => {
  const THREE = await import("three");
  return { animateTroop: () => {}, buildChampionRig: () => ({ group: new THREE.Group(), height: 1, hover: 0 }) };
});
vi.mock("../../render3d/cardportraits", () => ({ invalidatePortrait: () => {}, cardPortrait: () => null }));
vi.mock("../../render3d/scene3d", () => ({ disposeDeep: () => {} }));
// The sub-screen frame: a plain host for the Studio's body and its footer (the Save button).
vi.mock("./frame", () => ({
  ask: vi.fn(),
  mountSubscreen: (_ctx: unknown, o: { build: (body: HTMLElement) => void; footer?: HTMLElement }) => {
    const root = document.createElement("div");
    const body = document.createElement("div");
    root.appendChild(body);
    if (o.footer) root.appendChild(o.footer);
    document.body.appendChild(root);
    o.build(body);
    return { root, body };
  },
}));

let doc: FakeDocument;

/** A fresh Studio module in one edition, with `stored` as the saved champion. */
async function open(edition: "normal" | "arabic", stored: string | null) {
  vi.resetModules();
  doc = installFakeDom();
  const mem = new Map<string, string>([["cr-clone-arena-theme", edition]]);
  if (stored !== null) mem.set(CHAMPION_STORAGE_KEY, stored);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  const { openStudio } = await import("./studio");
  const ctx = {
    tr: (en: string, ar: string) => (edition === "arabic" ? ar : en),
    meta: { profile: { owned: ["knight"], deck: [] } },
    persistProfile: vi.fn(),
    openDeckPicker: vi.fn(),
  };
  openStudio(ctx as never);
  const save = doc.querySelectorAll("button").find((b) => b.classList.contains("ui-btn--cta") || /Save champion|احفظ البطل/.test(b.textContent));
  if (!save) throw new Error("no Save button");
  return { mem, ctx, save };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Studio opens a champion saved on 8fcfbcc and saves it unchanged", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`Save, untouched, writes the stored text byte for byte (${edition})`, async () => {
      for (const raw of SAVED_ON_8FCFBCC) {
        const { mem, ctx, save } = await open(edition, raw);
        expect(save.disabled, raw).toBe(false);
        save.click();
        expect(mem.get(CHAMPION_STORAGE_KEY), raw).toBe(raw);
        expect(ctx.openDeckPicker).toHaveBeenCalledTimes(1);
      }
    });
  }

  it("a value between steps opens outlined, not chosen", async () => {
    await open("normal", SAVED_ON_8FCFBCC[0]); // Rocky: 1,750 health, between the steps
    const hp = doc.querySelector(".studio-steps--hp")!;
    const opts = hp.querySelectorAll(".ui-seg__opt");
    expect(opts.length).toBe(3);
    expect(opts.filter((o) => o.classList.contains("is-near")).length).toBe(1);
    expect(opts.filter((o) => o.getAttribute("aria-checked") === "true" || o.classList.contains("is-on")).length).toBe(0);
  });
});

describe("How many draws its number", () => {
  it("one figure for 1, three for 3, five for 5 (a head each)", async () => {
    await open("normal", null);
    const opts = doc.querySelector(".studio-steps--count")!.querySelectorAll(".ui-seg__opt");
    expect(opts.map((o) => o.textContent.trim())).toEqual(["1", "3", "5"]);
    const heads = (o: FakeElement): number => (o.innerHTML.match(/<circle\b/g) ?? []).length;
    expect(opts.map(heads)).toEqual([1, 3, 5]);
  });
});

describe("the line under the preview", () => {
  it("Golden Age: the Arabic comma between its parts, no dot that reads as a zero", async () => {
    await open("arabic", SAVED_ON_8FCFBCC[0]); // Rocky: ×٢، ١٬٧٥٠ صحة، ٢٦٠ ضرر
    const line = doc.querySelector(".studio-summary")!.innerHTML;
    expect(line).not.toContain("·");
    expect(line).toContain("×٢، ١٬٧٥٠ صحة، ٢٦٠ ضرر");
    expect(line).toContain("، المدى ٤، سريع");
  });

  it("Classic keeps its dots", async () => {
    await open("normal", SAVED_ON_8FCFBCC[0]);
    expect(doc.querySelector(".studio-summary")!.innerHTML).toContain("×2 · 1,750 health · 260 damage");
  });
});
