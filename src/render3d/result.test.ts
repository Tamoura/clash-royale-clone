import { afterEach, describe, expect, it, vi } from "vitest";
// Vitest blanks stylesheet imports, so hud.css is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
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

describe("a line asked to come first (the break reminder) sits under the verdict (round 10)", () => {
  it("before the crowns, the rewards and a gift, so a small phone shows it as the card opens", async () => {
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
      const lead = doc.createElement("div");
      lead.className = "gu-break";
      const other = doc.createElement("div");
      other.className = "adv-result";
      const gift = { id: "g7", size: "big" as const, from: "first-win" as const, gold: 120, card: "zap" as const, shards: { knight: 8 } };
      screen.show(
        {
          myName: "You",
          theirName: "Bot",
          trophyDelta: 30,
          goldDelta: 50,
          gift,
          note: null,
          reason: "Why it ended",
          lead: [lead as never],
          extras: [other as never],
          stats: buildResultStats(createBattle(), "player"),
          timeline: [],
          tip: null,
          mySide: "player" as const,
          online: false,
          outcome: "win",
          myCrowns: 3,
          theirCrowns: 0,
        },
        { onOk: () => {}, onAgain: () => {} },
      );
      const order = (root.querySelector(".res-panel")!.children as unknown as { className: string }[]).map((c) => c.className.split(" ")[0]);
      const at = (c: string) => order.indexOf(c);
      // The verdict first (the ribbon, three crowns, the why), then the line, then the rest.
      expect(at("res-ribbon")).toBe(0);
      expect(at("res-extras")).toBeGreaterThan(at("res-reason"));
      expect(at("res-extras")).toBeLessThan(at("res-crowns"));
      expect(at("res-crowns")).toBeLessThan(at("res-chest"));
      expect(root.querySelector(".res-lead")!.children[0]).toBe(lead);
      // The other lines stay after the rewards, as before.
      expect(order.lastIndexOf("res-extras")).toBeGreaterThan(at("res-chest"));
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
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
        gift: null,
        note: null,
        reason: null,
        extras: [],
        stats: buildResultStats(createBattle(), "player"),
        timeline: [],
        tip: "نصيحة لطيفة",
        mySide: "player" as const,
        online: false,
      };
      const acts = { onOk: () => {}, onAgain: () => {} };
      screen.show({ ...base, outcome: "loss", myCrowns: 1, theirCrowns: 2, cheer: "أخذت تاجًا واحدًا!" }, acts);
      const panel = root.querySelector(".res-panel")!;
      expect(root.dataset.kind).toBe("loss");
      expect(panel.children[0].className).toBe("res-ribbon");
      expect(panel.children[0].textContent).toBe("محاولة جميلة!");
      expect(panel.children[1].className).toBe("res-cheer");
      expect(panel.children[1].textContent).toBe("أخذت تاجًا واحدًا!");
      // Its picture is a heart, never a star (no star is drawn anywhere).
      const { icon } = await import("../ui/icons");
      expect(panel.children[1].innerHTML).toContain(icon("heart"));
      expect(panel.children[1].innerHTML).not.toContain(icon("star"));
      expect(root.querySelector(".res-tip")?.textContent).toContain("نصيحة لطيفة");
      expect(root.querySelector(".res-reward.up")).not.toBeNull(); // the gold a loss still pays
      // The pinned buttons are the card's last row: nothing comes after them (KE-2).
      expect(panel.children[panel.children.length - 1].className).toBe("res-actions");
      expect(panel.children[panel.children.length - 2].className).toContain("res-report");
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

describe("the result screen's gift", () => {
  it("shows what is inside before it opens, with Open now; a loss shows its fixed reward instead", async () => {
    vi.resetModules();
    const doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    try {
      const { ResultScreen } = await import("./result");
      const { buildResultStats } = await import("./hudModel");
      const { createBattle } = await import("../game/battle");
      const { cardDisplayName } = await import("../render/cardNames");
      const root = doc.createElement("div");
      doc.body.appendChild(root);
      const screen = new ResultScreen(root as never);
      const base = {
        myName: "You",
        theirName: "Bot",
        trophyDelta: 30,
        goldDelta: 50,
        note: null,
        reason: null,
        extras: [],
        stats: buildResultStats(createBattle(), "player"),
        timeline: [],
        tip: null,
        mySide: "player" as const,
        online: false,
      };
      const opened: string[] = [];
      const acts = { onOk: () => {}, onAgain: () => {}, onOpenGift: (id: string) => void opened.push(id) };
      const gift = { id: "g7", size: "big" as const, from: "first-win" as const, gold: 120, card: "zap" as const, shards: { knight: 8, archers: 8 } };
      screen.show({ ...base, outcome: "win", myCrowns: 3, theirCrowns: 0, gift }, acts);
      const row = root.querySelector(".res-gift")!;
      expect(row).not.toBeNull();
      expect(row.querySelector(".rw-gift")).not.toBeNull(); // our own gift art, never a chest
      expect(row.querySelector(".rw-chest")).toBeNull();
      const inside = row.querySelector(".rw-inside")!.textContent;
      expect(inside).toContain("١٢٠"); // the gold, in the edition's digits (the Golden Age under Node)
      expect(inside).toContain(cardDisplayName("zap")); // the new card, by name
      expect(row.querySelector(".res-open-gift")).not.toBeNull();
      (row.querySelector(".res-open-gift") as unknown as { click(): void }).click();
      expect(opened).toEqual(["g7"]);
      expect(root.textContent).not.toMatch(/Chest|صندوق|جوهر|gem/i);
      // A loss: no gift, the same small reward every time.
      screen.show({ ...base, outcome: "loss", myCrowns: 0, theirCrowns: 1, trophyDelta: 0, gift: null, lossBonus: 20 }, acts);
      expect(root.querySelector(".res-gift")).toBeNull();
      expect(root.querySelector(".res-bonus")!.textContent).toContain("٢٠");
      // The gold row shows the battle's own gold (50 came in, 20 of it the bonus): 30 + 20, never 50 + 20.
      const goldRow = root.querySelectorAll(".res-reward.up").find((r) => r.getAttribute("aria-label")?.startsWith("الذهب"));
      expect(goldRow?.getAttribute("aria-label")).toMatch(/^الذهب \+?٣٠$/);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe("the gold row after a loss (S31)", () => {
  it("leaves out the Good try bonus, which has its own row", async () => {
    const { goldWithoutBonus } = await import("./result");
    // After a loss gold went 2,101 to 2,136: 15 for the battle, 20 the bonus.
    expect(goldWithoutBonus({ goldDelta: 35, gift: null, lossBonus: 20 })).toBe(15);
    // Only the bonus came in: no gold row, just the bonus row.
    expect(goldWithoutBonus({ goldDelta: 20, gift: null, lossBonus: 20 })).toBeNull();
    // A win (a gift, no bonus) and a match with no bonus show all the gold.
    const gift = { id: "g1", size: "small" as const, from: "win" as const, gold: 60, card: null, shards: {} };
    expect(goldWithoutBonus({ goldDelta: 47, gift, lossBonus: null })).toBe(47);
    expect(goldWithoutBonus({ goldDelta: 15, gift: null, lossBonus: null })).toBe(15);
    expect(goldWithoutBonus({ goldDelta: null, gift: null, lossBonus: 20 })).toBeNull();
  });
});

describe("the result buttons on a short phone (styles/hud.css)", () => {
  it("OK and Play again stay pinned at the foot of the scrolling panel", () => {
    const css: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const panel = css.match(/#overlay\.v2 \.res-panel \{([^}]*)\}/)![1];
    expect(panel).toMatch(/overflow-y:\s*auto/);
    const actions = css.match(/#overlay\.v2 \.res-actions \{([^}]*)\}/)![1];
    expect(actions).toMatch(/position:\s*sticky/);
    // Pinned over the panel's own bottom padding, which its backing covers:
    // nothing scrolls into view, half cut, below the buttons.
    expect(panel).toMatch(/--res-pad-b:\s*var\(--sp-4\)/);
    expect(panel).toMatch(/padding:[^;]*var\(--res-pad-b\)/);
    expect(css).toMatch(/@media \(max-width: 599\.98px\) \{\s*#overlay\.v2 \.res-panel \{[^}]*--res-pad-b:\s*var\(--sp-3\);[^}]*padding-block:[^;]*var\(--res-pad-b\)/);
    expect(actions).toMatch(/bottom:\s*calc\(-1 \* var\(--res-pad-b\)\)/);
    expect(actions).toMatch(/padding-block:\s*var\(--sp-3\) calc\(var\(--sp-3\) \+ var\(--res-pad-b\)\)/);
    // The outline is a real border, outside the scrolling area the backing covers.
    expect(panel).toMatch(/border:\s*2px solid var\(--surface-3\)/);
    expect(panel).not.toMatch(/inset/);
    // A solid backing, so the rows scrolling under them never show through.
    expect(actions).toMatch(/background:[^;]*var\(--surface-2\)/);
    // Each label stays on one line (a two-line "العب مجددًا" made the pinned
    // pair 90 px tall and covered the gift row on a 320 px phone); a narrow
    // phone gets a slightly smaller label instead.
    const btn = css.match(/#overlay\.v2 \.res-actions \.ui-btn \{([^}]*)\}/)![1];
    expect(btn).toMatch(/white-space:\s*nowrap/);
    const narrow = css.match(/@media \(max-width: 359\.98px\) \{\s*#overlay\.v2 \.res-actions \.ui-btn \{([^}]*)\}/)![1];
    expect(narrow).toMatch(/font-size:\s*var\(--fs-md\)/);
  });
});

describe("the results card's sounds and slide (S16)", () => {
  async function showWith(outcome: "win" | "loss" | "draw", myCrowns: number, opts: { calm?: boolean; trophyDelta?: number } = {}) {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    const doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k === "cr-clone-settings" ? JSON.stringify({ reduceMotion: opts.calm ? "on" : "off" }) : null),
      setItem: () => {},
      removeItem: () => {},
    });
    const calls: string[] = [];
    vi.doMock("../audio/sound", () => ({
      existingSoundEngine: () => ({
        crownChime: (i: number) => calls.push(`chime${i}`),
        coinTick: () => calls.push("tick"),
        playResults: (o: string) => calls.push(`tune:${o}`),
        sting: () => calls.push("sting"),
      }),
    }));
    const { ResultScreen } = await import("./result");
    const { buildResultStats } = await import("./hudModel");
    const { createBattle } = await import("../game/battle");
    const root = doc.createElement("div");
    doc.body.appendChild(root);
    const screen = new ResultScreen(root as never);
    screen.show(
      {
        outcome,
        myCrowns,
        theirCrowns: outcome === "win" ? 0 : 1,
        myName: "You",
        theirName: "Bot",
        trophyDelta: opts.trophyDelta ?? 30,
        goldDelta: 40,
        gift: null,
        note: null,
        reason: null,
        extras: [],
        stats: buildResultStats(createBattle(), "player"),
        timeline: [],
        tip: null,
        mySide: "player",
        online: false,
      },
      { onOk: () => {}, onAgain: () => {} },
    );
    return { calls, done: () => vi.advanceTimersByTime(5000) };
  }

  afterEach(() => {
    vi.doUnmock("../audio/sound");
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("plays the results tune as the card comes: upbeat after a win, warm after a loss or a draw", async () => {
    for (const [o, want] of [["win", "tune:win"], ["loss", "tune:lose"], ["draw", "tune:draw"]] as const) {
      const { calls } = await showWith(o, o === "win" ? 1 : 0);
      expect(calls[0]).toBe(want);
    }
  });

  it("one chime per crown of yours, rising, in order; theirs fill quietly", async () => {
    const { calls, done } = await showWith("win", 2);
    done();
    expect(calls.filter((c) => c.startsWith("chime"))).toEqual(["chime0", "chime1"]);
    const loss = await showWith("loss", 0);
    loss.done();
    expect(loss.calls.filter((c) => c.startsWith("chime"))).toEqual([]);
  });

  it("a 3-crown win chimes each slam, then its big sting", async () => {
    const { calls, done } = await showWith("win", 3);
    done();
    expect(calls.filter((c) => c.startsWith("chime"))).toEqual(["chime0", "chime1", "chime2"]);
    expect(calls.indexOf("sting")).toBeGreaterThan(calls.indexOf("chime2"));
  });

  it("with less motion the chimes still rise one after another", async () => {
    const { calls, done } = await showWith("win", 2, { calm: true });
    expect(calls.filter((c) => c.startsWith("chime"))).toEqual([]);
    done();
    expect(calls.filter((c) => c.startsWith("chime"))).toEqual(["chime0", "chime1"]);
  });

  it("soft coin ticks while rewards count up, never while trophies count down alone", async () => {
    const { calls, done } = await showWith("win", 1);
    done();
    expect(calls.filter((c) => c === "tick").length).toBeGreaterThan(3);
    const down = await showWith("loss", 0, { trophyDelta: -20 });
    down.done();
    // The gold still counts up (a loss pays a little), so ticks come from it, not the trophies.
    expect(down.calls.filter((c) => c === "tick").length).toBeGreaterThan(0);
  });

  it("the card slides up from the foot and leaves the top of the arena in view", () => {
    const css: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const root = css.match(/#overlay\.v2 \{([^}]*)\}/)![1];
    expect(root).toMatch(/justify-content:\s*flex-end/);
    expect(root).toMatch(/padding:\s*var\(--res-top-room\)/);
    expect(root).toMatch(/--res-top-room:\s*clamp\(110px, 18vh, 220px\)/);
    // The scrim darkens only the lower part: the arena's top stays clear.
    expect(root).toMatch(/--res-scrim:\s*linear-gradient\(to bottom, transparent 0, transparent 34%/);
    const panel = css.match(/#overlay\.v2 \.res-panel \{([^}]*)\}/)![1];
    expect(panel).toMatch(/animation:\s*resPanelUp/);
    expect(css).toMatch(/@keyframes resPanelUp \{\s*from \{[^}]*translateY\(calc\(100% \+ 32px\)\)/);
    // Less motion: no slide (every animation on the card is off).
    expect(css).toMatch(/#overlay\.v2\.calm \*,\s*#overlay\.v2\.calm \{\s*animation: none !important;/);
  });
});
