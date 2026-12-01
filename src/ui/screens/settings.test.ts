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
