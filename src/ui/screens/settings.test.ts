import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";

describe("the Settings switch for the 'Sparks full' hint", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    const mem = new Map([["cr-clone-arena-theme", "arabic"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is a switch in Feel, on by default, and a tap turns the hint off and on", async () => {
    const { buildSettings } = await import("./settings");
    const prefs = await import("../prefs");
    const root = buildSettings() as unknown as FakeElement;
    doc.body.appendChild(root);
    const sw = root.querySelector('.v2-switch[data-pref="sparksHint"]')!;
    expect(sw).not.toBeNull();
    expect(sw.getAttribute("role")).toBe("switch");
    // The Golden Age edition: the label in Arabic.
    expect(sw.getAttribute("aria-label")).toBe("تلميح امتلاء الشرارات");
    expect(sw.getAttribute("aria-checked")).toBe("true");
    sw.click();
    expect(prefs.getPrefs().sparksHint).toBe(false);
    expect(sw.getAttribute("aria-checked")).toBe("false");
    sw.click();
    expect(prefs.getPrefs().sparksHint).toBe(true);
  });
});

describe("the Settings switch 'Card tips'", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    const mem = new Map([["cr-clone-arena-theme", "arabic"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is a switch in Feel beside the Sparks hint, on by default, and a tap turns the tips off and on", async () => {
    const { buildSettings } = await import("./settings");
    const prefs = await import("../prefs");
    const root = buildSettings() as unknown as FakeElement;
    doc.body.appendChild(root);
    const sw = root.querySelector('.v2-switch[data-pref="cardTips"]')!;
    expect(sw).not.toBeNull();
    expect(sw.getAttribute("role")).toBe("switch");
    // The Golden Age edition: the label in Arabic.
    expect(sw.getAttribute("aria-label")).toBe("تلميحات البطاقات");
    expect(sw.getAttribute("aria-checked")).toBe("true");
    // In the same group as the Sparks hint, right after it.
    const hint = root.querySelector('.v2-switch[data-pref="sparksHint"]')!;
    const hintRow = hint.parentElement!;
    const rows = hintRow.parentElement!.children;
    expect(rows.indexOf(sw.parentElement!)).toBe(rows.indexOf(hintRow) + 1);
    sw.click();
    expect(prefs.getPrefs().cardTips).toBe(false);
    expect(sw.getAttribute("aria-checked")).toBe("false");
    sw.click();
    expect(prefs.getPrefs().cardTips).toBe(true);
  });

  // Changed on purpose (S30): the switch now also covers an enemy held still and a new enemy's card.
  it("says under it how to get a tip (a hold on a card or an enemy, or the mouse resting), read out with the switch, in both editions", async () => {
    const { longestSentence, WORDS_PER_LINE } = await import("../wordCount");
    const howFor = async (): Promise<{ text: string; described: string | null; id: string }> => {
      const { buildSettings } = await import("./settings");
      const root = buildSettings() as unknown as FakeElement;
      doc.body.appendChild(root);
      const sw = root.querySelector('.v2-switch[data-pref="cardTips"]')!;
      const line = sw.parentElement!.querySelector(".v2-set-how")!;
      expect(line).not.toBeNull();
      root.remove();
      return { text: line.textContent, described: sw.getAttribute("aria-describedby"), id: line.id };
    };
    const golden = await howFor();
    expect(golden.text).toBe("اضغط مطولًا على بطاقة أو عدو. أو أبقِ الفأرة فوق بطاقة.");
    expect(golden.described).toBe(golden.id);
    expect(golden.id).not.toBe("");
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const classic = await howFor();
    expect(classic.text).toBe("Hold a card or an enemy. Or rest the mouse on a card.");
    for (const t of [golden.text, classic.text]) expect(longestSentence(t)).toBeLessThanOrEqual(WORDS_PER_LINE);
    // The other switches keep their one-line rows.
    const { buildSettings } = await import("./settings");
    const root = buildSettings() as unknown as FakeElement;
    expect(root.querySelector('.v2-switch[data-pref="sparksHint"]')!.getAttribute("aria-describedby")).toBeNull();
  });
});

describe("the Settings switch 'Left-handed' (S66)", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  for (const edition of ["arabic", "normal"] as const) {
    it(`is a switch in Feel, off by default, says what it does, and turns the tray's mirror on and off (${edition})`, async () => {
      const mem = new Map<string, string>([["cr-clone-arena-theme", edition]]);
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      });
      const { longestSentence, WORDS_PER_LINE } = await import("../wordCount");
      const { buildSettings } = await import("./settings");
      const prefs = await import("../prefs");
      const root = buildSettings() as unknown as FakeElement;
      doc.body.appendChild(root);
      const sw = root.querySelector('.v2-switch[data-pref="leftHanded"]')!;
      expect(sw).not.toBeNull();
      expect(sw.getAttribute("role")).toBe("switch");
      expect(sw.getAttribute("aria-label")).toBe(edition === "arabic" ? "اللعب باليد اليسرى" : "Left-handed");
      expect(sw.getAttribute("aria-checked")).toBe("false");
      // In Feel, with the card tips switch.
      const tips = root.querySelector('.v2-switch[data-pref="cardTips"]')!;
      expect(sw.parentElement!.parentElement).toBe(tips.parentElement!.parentElement);
      const how = sw.parentElement!.querySelector(".v2-set-how")!;
      // True in both battle layouts (leftHanded.test.ts reads the mirror rules): KING and Next trade sides.
      expect(how.textContent).toBe(edition === "arabic" ? "يتبادل زر الملك والتالية مكانيهما." : "KING and Next swap sides.");
      expect(longestSentence(how.textContent)).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(sw.getAttribute("aria-describedby")).toBe(how.id);
      sw.click();
      expect(prefs.getPrefs().leftHanded).toBe(true);
      expect(doc.documentElement.dataset.hand).toBe("left");
      sw.click();
      expect(prefs.getPrefs().leftHanded).toBe(false);
      expect(doc.documentElement.dataset.hand).toBe("right");
      // A setting of this tablet: never a progress key.
      expect(mem.get("cr-clone-settings")).toContain('"leftHanded":false');
    });
  }
});

describe("the Settings switch 'Seasonal decorations' (S50)", () => {
  let doc: FakeDocument;
  const boot = (edition: string): Map<string, string> => {
    vi.resetModules();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    const mem = new Map([["cr-clone-arena-theme", edition]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    return mem;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("is in the Golden Age's Display group, on by default, says what it does, and a tap saves it on this tablet", async () => {
    const mem = boot("arabic");
    const { buildSettings } = await import("./settings");
    const prefs = await import("../prefs");
    const root = buildSettings() as unknown as FakeElement;
    doc.body.appendChild(root);
    const sw = root.querySelector('.v2-switch[data-pref="seasonal"]')!;
    expect(sw).not.toBeNull();
    expect(sw.getAttribute("role")).toBe("switch");
    expect(sw.getAttribute("aria-label")).toBe("زينة رمضان والعيد");
    expect(sw.getAttribute("aria-checked")).toBe("true");
    const how = root.querySelector(`#${sw.getAttribute("aria-describedby")}`)!;
    expect(how.textContent).toBe("فوانيس في رمضان وتهنئة في العيد.");
    sw.click();
    expect(prefs.getPrefs().seasonal).toBe(false);
    expect(sw.getAttribute("aria-checked")).toBe("false");
    // The settings blob: a setting of this tablet, never in a save code.
    expect(JSON.parse(mem.get("cr-clone-settings")!)).toMatchObject({ seasonal: false });
    const { isProgressKey } = await import("../../meta/saveKeys");
    expect(isProgressKey("cr-clone-settings")).toBe(false);
    sw.click();
    expect(prefs.getPrefs().seasonal).toBe(true);
  });

  it("is not in Classic: nothing seasonal there", async () => {
    boot("normal");
    const { buildSettings } = await import("./settings");
    const root = buildSettings() as unknown as FakeElement;
    doc.body.appendChild(root);
    expect(root.querySelector('.v2-switch[data-pref="seasonal"]')).toBeNull();
  });
});
