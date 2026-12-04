/**
 * Settings > Sound (S59): the Music choice (Full, Rhythm only, Off) and
 * the Calm sound switch, in both editions, beside the volume sliders and
 * Mute everything, which stay as they were.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";

for (const edition of ["arabic", "classic"] as const) {
  describe(`Settings > Sound (${edition})`, () => {
    let doc: FakeDocument;
    beforeEach(() => {
      vi.resetModules();
      doc = installFakeDom();
      vi.stubGlobal("addEventListener", () => {});
      vi.stubGlobal("removeEventListener", () => {});
      const mem = new Map([["cr-clone-arena-theme", edition === "arabic" ? "arabic" : "normal"]]);
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    async function sound(): Promise<{ group: FakeElement; prefs: typeof import("../prefs") }> {
      const { buildSettings } = await import("./settings");
      const prefs = await import("../prefs");
      const root = buildSettings() as unknown as FakeElement;
      doc.body.appendChild(root);
      return { group: root.querySelector(".v2-set-group")!, prefs };
    }

    it("keeps the three volume sliders and Mute everything, and adds the Music choice and Calm sound", async () => {
      const { group } = await sound();
      expect(group.querySelectorAll("input.v2-range")).toHaveLength(3);
      const music = group.querySelector('[data-pref="musicStyle"]')!;
      expect(music).not.toBeNull();
      const calm = group.querySelector('.v2-switch[data-pref="calmSound"]')!;
      expect(calm.getAttribute("role")).toBe("switch");
      expect(calm.getAttribute("aria-checked")).toBe("false");
      expect(group.querySelector('.v2-switch[data-pref="muted"]')).not.toBeNull();
      // Order: the sliders, then Music, then Calm sound, then Mute everything last.
      const rows = group.children;
      const at = (el: FakeElement): number => rows.indexOf(el);
      expect(at(music)).toBeGreaterThan(at(group.querySelectorAll("input.v2-range")[2].parentElement!));
      expect(at(calm.parentElement!)).toBe(at(music) + 1);
      expect(at(group.querySelector('.v2-switch[data-pref="muted"]')!.parentElement!)).toBe(rows.length - 1);
    });

    it("offers Full, Rhythm only and Off, Full picked, and a tap saves the choice on this tablet", async () => {
      const { group, prefs } = await sound();
      const opts = group.querySelector('[data-pref="musicStyle"]')!.querySelectorAll(".ui-seg__opt");
      expect(opts.map((o) => o.textContent)).toEqual(
        edition === "arabic" ? ["كاملة", "الإيقاع فقط", "إيقاف"] : ["Full", "Rhythm only", "Off"],
      );
      expect(opts.map((o) => o.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
      opts[1].click();
      expect(prefs.getPrefs().musicStyle).toBe("rhythm");
      expect(JSON.parse(localStorage.getItem("cr-clone-settings")!).musicStyle).toBe("rhythm");
      opts[2].click();
      expect(prefs.getPrefs().musicStyle).toBe("off");
      opts[0].click();
      expect(prefs.getPrefs().musicStyle).toBe("full");
    });

    it("names the choices plainly, about the music only", async () => {
      const { musicOptions } = await import("./settings");
      const words = musicOptions()
        .map((o) => `${o.label} ${o.blurb}`)
        .join(" ");
      expect(words).not.toMatch(/relig|halal|haram|famil|islam|muslim|حلال|حرام|دين|عائل|أسر/i);
    });

    it("Calm sound: a tap turns it on and off, and its line says what it does", async () => {
      const { group, prefs } = await sound();
      const calm = group.querySelector('.v2-switch[data-pref="calmSound"]')!;
      expect(calm.getAttribute("aria-label")).toBe(edition === "arabic" ? "صوت هادئ" : "Calm sound");
      expect(calm.getAttribute("aria-describedby")).toBe("v2-set-how-calmSound");
      calm.click();
      expect(prefs.getPrefs().calmSound).toBe(true);
      expect(calm.getAttribute("aria-checked")).toBe("true");
      calm.click();
      expect(prefs.getPrefs().calmSound).toBe(false);
    });
  });
}
