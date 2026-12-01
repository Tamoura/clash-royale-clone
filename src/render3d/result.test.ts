import { describe, expect, it, vi } from "vitest";
import { installFakeDom } from "../ui/fakeDom.testkit";
import { celebrationFor, confettiPlan } from "./result";

describe("result celebration", () => {
  it("a 3-crown win gets its own show; other wins the normal one", () => {
    expect(celebrationFor("win", 3)).toBe("three-crowns");
    expect(celebrationFor("win", 2)).toBe("win");
    expect(celebrationFor("win", 1)).toBe("win");
    expect(celebrationFor("win", 0)).toBe("win"); // a tiebreak win
    expect(celebrationFor("loss", 3)).toBe("none");
    expect(celebrationFor("draw", 3)).toBe("none");
  });

  it("3 crowns throw more and bigger confetti, gold crowns included", () => {
    const three = confettiPlan("three-crowns");
    const win = confettiPlan("win");
    expect(three.pieces).toBeGreaterThan(win.pieces);
    expect(three.scale).toBeGreaterThan(win.scale);
    expect(three.crowns).toBeGreaterThan(0);
    expect(win.crowns).toBe(0);
    expect(win.pieces).toBe(42); // the ordinary win is unchanged
    expect(confettiPlan("none").pieces).toBe(0);
  });
});

describe("the result ribbon and the line after a loss", () => {
  it("a loss reads a warm 'Good try!', never DEFEAT; a win stays VICTORY", async () => {
    const { ribbonText } = await import("./result");
    // Under Node the edition is the Golden Age.
    expect(ribbonText("loss")).toBe("محاولة جميلة!");
    expect(ribbonText("win")).toBe("انتصار");
    expect(ribbonText("draw")).toBe("تعادل");
    expect(ribbonText("loss")).not.toContain("هزيمة");
  });

  it("in the Classic edition too", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k === "cr-clone-arena-theme" ? "normal" : null),
      setItem: () => {},
      removeItem: () => {},
    });
    try {
      const { ribbonText } = await import("./result");
      expect(ribbonText("loss")).toBe("Good try!");
      expect(ribbonText("win")).toBe("VICTORY");
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it("the screen shows the ribbon, then the one good thing, and keeps the tip and the rewards", async () => {
    vi.resetModules();
    const doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    try {
      const { ResultScreen } = await import("./result");
      const { buildResultStats } = await import("./hudModel");
      const { createBattle } = await import("../game/battle");
      const root = doc.createElement("div");
      doc.body.appendChild(root);
      const screen = new ResultScreen(root as never);
      const base = {
        myName: "أنت",
        theirName: "روبوت دبدوب",
        trophyDelta: 0,
        goldDelta: 5,
        chest: null,
        note: null,
        reason: null,
        extras: [],
        stats: buildResultStats(createBattle(), "player"),
        timeline: [],
        tip: "نصيحة لطيفة",
        mySide: "player" as const,
        online: false,
        chestReady: false,
      };
      const acts = { onOk: () => {}, onAgain: () => {} };
      screen.show({ ...base, outcome: "loss", myCrowns: 1, theirCrowns: 2, cheer: "أخذت تاجًا واحدًا!" }, acts);
      const panel = root.querySelector(".res-panel")!;
      expect(root.dataset.kind).toBe("loss");
      expect(panel.children[0].className).toBe("res-ribbon");
      expect(panel.children[0].textContent).toBe("محاولة جميلة!");
      expect(panel.children[1].className).toBe("res-cheer");
      expect(panel.children[1].textContent).toBe("أخذت تاجًا واحدًا!");
      expect(root.querySelector(".res-tip")?.textContent).toContain("نصيحة لطيفة");
      expect(root.querySelector(".res-reward.up")).not.toBeNull(); // the gold a loss still pays
      // A win never shows the loss line, even if one is passed.
      screen.show({ ...base, outcome: "win", myCrowns: 2, theirCrowns: 0, cheer: "x" }, acts);
      expect(root.querySelector(".res-cheer")).toBeNull();
      expect(root.querySelector(".res-ribbon")!.textContent).toBe("انتصار");
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
