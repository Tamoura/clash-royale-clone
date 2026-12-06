/**
 * Round 10 integration, the Grown-ups corner: read-aloud's row (S53) and
 * the Helper's row (S55) sit together at the end of the corner, Read aloud
 * first, then the Helper, installed in that order the way main.ts installs
 * them. Both are the player playing now's own, and with two players or
 * more both say so the same way (the badge and "For the player playing
 * now: Lion", ui/playerNow.ts); with one player neither line shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { MemStore, installFakeSpeech, localAr, localEn } from "./fakeSpeech.testkit";

// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const ROSTER = JSON.stringify({ v: 1, gen: 3, active: "p2", next: 3, players: [{ id: "p1", crest: 0 }, { id: "p2", crest: 3 }] });

async function corner(edition: "normal" | "arabic", seed: Record<string, string> = {}) {
  vi.resetModules();
  installFakeDom();
  const store = new MemStore();
  store.setItem("cr-clone-arena-theme", edition);
  for (const [k, v] of Object.entries(seed)) store.setItem(k, v);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", new MemStore());
  vi.stubGlobal("navigator", { language: edition === "arabic" ? "ar-SA" : "en-GB", onLine: true });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  installFakeSpeech(edition === "arabic" ? [localAr] : [localEn]);
  const { installReadAloud } = await import("./readAloudWire");
  const { installHelperCorner } = await import("./helperWire");
  // main.ts's order: Read aloud, then the Helper right after it.
  const offs = [installReadAloud(), installHelperCorner()];
  const { buildGrownUps } = await import("./screens/grownUps");
  const root = buildGrownUps(() => undefined) as unknown as FakeElement;
  return { root, store, off: () => offs.forEach((f) => f()) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Grown-ups corner's two rows for each player (round 10)", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) Read aloud, then the Helper, together at the end of the corner`, async () => {
      const { root, off } = await corner(edition);
      const groups = root.children.filter((c) => /\bv2-set-group\b/.test(c.className));
      const last = groups.slice(-2).map((g) => g.className);
      expect(last[0]).toContain("ra-group");
      expect(last[1]).toContain("helper-corner");
      const titles = groups.slice(-2).map((g) => g.querySelector(".v2-set-title")!.textContent);
      expect(titles).toEqual(edition === "arabic" ? ["القراءة بصوت عالٍ", "المساعد والسرعة الأبطأ"] : ["Read aloud", "Helper and slower pace"]);
      off();
    });

    it(`(${edition}) with two players, both rows name the player playing now the same way, with the badge`, async () => {
      const { root, off } = await corner(edition, { "cr-clone-players": ROSTER });
      const lines = root.querySelectorAll(".gu-player-now");
      expect(lines).toHaveLength(2);
      expect(lines[0].className).toContain("ra-who");
      expect(lines[1].className).toContain("helper-corner__who");
      expect(lines[0].textContent).toBe(lines[1].textContent);
      expect(lines[0].textContent).toBe(edition === "arabic" ? "للاعب الذي يلعب الآن: أسد" : "For the player playing now: Lion");
      for (const l of lines) expect(l.innerHTML).toContain("<svg");
      off();
    });

    it(`(${edition}) with one player, neither row names one`, async () => {
      const { root, off } = await corner(edition);
      expect(root.querySelectorAll(".gu-player-now")).toEqual([]);
      off();
    });
  }

  it("main.ts installs the Helper's row right after Read aloud's", () => {
    const main = readFileSync(new URL("../main.ts", import.meta.url), "utf8") as string;
    const calls = [...main.matchAll(/^(installReadAloud|installHelperCorner)\(\);$/gm)].map((m) => m[1]);
    expect(calls).toEqual(["installReadAloud", "installHelperCorner"]);
    const between = main.slice(main.indexOf("\ninstallReadAloud();"), main.indexOf("\ninstallHelperCorner();"));
    expect(between.split("\n").filter((l) => l.trim() && !l.trim().startsWith("//"))).toHaveLength(1);
  });
});
