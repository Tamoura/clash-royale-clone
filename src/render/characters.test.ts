import { describe, expect, it, vi } from "vitest";
import { drawCardArt, drawTroopCharacter, STILL } from "./characters";

/** A 2D context stand-in that counts what gets painted. */
function fakeCtx(): { ctx: CanvasRenderingContext2D; fills: () => number; colors: Set<string> } {
  let fills = 0;
  const colors = new Set<string>();
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_t, key: string) {
        if (key === "fill") return () => {
          fills++;
          if (typeof state.fillStyle === "string") colors.add(state.fillStyle);
        };
        if (key === "createRadialGradient" || key === "createLinearGradient") return () => ({ addColorStop() {} });
        if (key in state) return state[key];
        return () => {};
      },
      set(_t, key: string, value: unknown) {
        state[key] = value;
        return true;
      },
    },
  ) as CanvasRenderingContext2D;
  return { ctx, fills: () => fills, colors };
}

describe("2D card art for card wave 3", () => {
  it("the Stone Golem, Pebble Golem and Digger have their own painted fallbacks", () => {
    const seen: string[] = [];
    for (const id of ["stone-golem", "pebble-golem", "digger"] as const) {
      const f = fakeCtx();
      drawTroopCharacter(f.ctx, id, 20, 20, 10, "#3b82f6", STILL);
      expect(f.fills(), id).toBeGreaterThan(6);
      seen.push([...f.colors].sort().join(","));
    }
    expect(new Set(seen).size).toBe(3); // three different looks
  });

  it("the Comet's art is a flaming rock: dark stone under fire colours", () => {
    const f = fakeCtx();
    drawCardArt(f.ctx, "comet", 12, 12, 24);
    expect(f.fills()).toBeGreaterThan(5);
    expect(f.colors.has("#5a4740")).toBe(true); // the basalt rock
    expect(f.colors.has("#ffe082")).toBe(true); // the hottest flame band
  });
});

describe("2D card art in the Golden Age edition (node tests run it)", () => {
  it("the foot-soldier barrel (برميل المشاة) shows a turbaned soldier, never a skull", () => {
    const f = fakeCtx();
    drawCardArt(f.ctx, "skeleton-barrel", 12, 12, 24);
    expect(f.colors.has("#f6c9a0")).toBe(true); // a face (skin), and hands on the rim
    expect(f.colors.has("#f5f0e6")).toBe(true); // the cream turban of the 3D المشاة
    expect(f.colors.has("#d8e2ec")).toBe(true); // his spear tip
    expect(f.colors.has("#f5f2ea")).toBe(false); // no bone-white skull
    expect(f.colors.has("#1f2430")).toBe(false); // no black eye sockets
  });
});


describe("the Tombstone card's picture is a camp in both editions, never a grave", () => {
  /** Colours of the old Classic gravestone: its slab, bone-white skull, black eye sockets and green glow. */
  const GRAVE = ["#9aa3ad", "#f5f2ea", "#1f2430", "#76ff03"];

  it("Classic: the Bone Camp, a canvas tent with an open door, a pennant, a campfire and a drum", async () => {
    vi.resetModules();
    vi.doMock("../render3d/theme", async (orig) => ({ ...(await orig<typeof import("../render3d/theme")>()), ARABIC: false }));
    try {
      const m = await import("./characters");
      const f = fakeCtx();
      m.drawCardArt(f.ctx, "tombstone", 12, 12, 24);
      expect(f.fills()).toBeGreaterThan(10);
      for (const c of ["#efe2c2", "#3b2a22", "#f6c14e", "#ff9a3a", "#9a4a2c"]) expect(f.colors.has(c), c).toBe(true);
      for (const c of GRAVE) expect(f.colors.has(c), c).toBe(false);
    } finally {
      vi.doUnmock("../render3d/theme");
      vi.resetModules();
    }
  });

  it("Golden Age: the camp (المعسكر), with no grave colours either", () => {
    const f = fakeCtx();
    drawCardArt(f.ctx, "tombstone", 12, 12, 24);
    expect(f.colors.has("#f0e4c8")).toBe(true); // the tent's canvas
    for (const c of GRAVE) expect(f.colors.has(c), c).toBe(false);
  });
});

describe("Rage and Heal, drawn (the fallback when no 3D picture can be made, S07)", () => {
  /** The old Rage: a purple potion cloud with an angry face. */
  const POTION = ["#f06292", "#8e24aa"];

  it("Classic Rage is a brass war horn with sparks, never the purple potion", async () => {
    vi.resetModules();
    vi.doMock("../render3d/theme", async (orig) => ({ ...(await orig<typeof import("../render3d/theme")>()), ARABIC: false }));
    try {
      const m = await import("./characters");
      const f = fakeCtx();
      m.drawCardArt(f.ctx, "rage", 12, 12, 24);
      expect(f.colors.has("#e3aa3e")).toBe(true); // the brass horn
      expect(f.colors.has("#4a2e10")).toBe(true); // its bell's throat
      for (const c of POTION) expect(f.colors.has(c), c).toBe(false);
      // Classic Heal keeps its green ring, with a heart in it (no plus: a plus is a cross).
      const h = fakeCtx();
      m.drawCardArt(h.ctx, "heal", 12, 12, 24);
      expect(h.colors.has("#1d5e38")).toBe(true);
    } finally {
      vi.doUnmock("../render3d/theme");
      vi.resetModules();
    }
  });

  it("Golden Age Rage (حماسة) is a naqqara, and Heal (شفاء) a physician's flask with herbs", () => {
    const r = fakeCtx();
    drawCardArt(r.ctx, "rage", 12, 12, 24);
    expect(r.colors.has("#c4733c")).toBe(true); // copper drum bowls
    expect(r.colors.has("#f2e2c0")).toBe(true); // their skins
    for (const c of POTION) expect(r.colors.has(c), c).toBe(false);
    const h = fakeCtx();
    drawCardArt(h.ctx, "heal", 12, 12, 24);
    expect(h.colors.has("#d4eee6")).toBe(true); // the glass
    expect(h.colors.has("#a77544")).toBe(true); // the cork
    expect(h.colors.has("#3f8a3a")).toBe(true); // herb leaves
    expect(h.colors.has("#1d5e38")).toBe(false); // not the Classic heart in a ring
  });
});
