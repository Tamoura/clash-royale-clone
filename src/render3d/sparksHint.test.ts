import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { BATTLE_DURATION } from "../game/sim";
import { FakeEvent, installFakeDom, type FakeDocument } from "../ui/fakeDom.testkit";
import { LONG_PRESS_MS, type Hud } from "./hud";
import { hudModel, type HandSlotModel } from "./hudModel";
import {
  SPARKS_HINT_AFTER,
  SPARKS_HINT_BATTLES,
  SPARKS_HINT_MS,
  SPARKS_HINT_PER_BATTLE,
  HINT_SPOTS,
  SparksHintClock,
  cheapestPlayable,
  pickHintSpot,
  sideRoom,
  HINT_PLATE_GAP,
  HINT_SIDE_MIN_W,
  sparksHintParts,
  sparksHintText,
  type HintBox,
  type HintSpot,
} from "./sparksHint";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

/** Run `clock` over `battle` from its time now to `until`, 30 frames a second; the frames that said "show". */
function run(clock: SparksHintClock, b: BattleState, until: number, allowed = true, full = true): number[] {
  const shows: number[] = [];
  while (b.time < until - 1e-9) {
    b.time += 1 / 30;
    b.player.elixir = { amount: full ? 10 : 4 };
    if (clock.step(b, "player", allowed)) shows.push(b.time);
  }
  return shows;
}

describe("when the 'Sparks full!' hint shows", () => {
  it("after about 3 seconds at a full bar, not before", () => {
    const b = createBattle();
    b.time = 20;
    const clock = new SparksHintClock();
    expect(run(clock, b, 20 + SPARKS_HINT_AFTER - 0.1)).toEqual([]);
    const shows = run(clock, b, 26);
    expect(shows).toHaveLength(1);
    expect(shows[0]).toBeCloseTo(20 + SPARKS_HINT_AFTER, 1);
  });

  it("at most twice a battle, the second only after the bar drops and fills again", () => {
    const b = createBattle();
    b.time = 10;
    const clock = new SparksHintClock();
    // A long sit at full: one hint, not one every 3 seconds.
    expect(run(clock, b, 40)).toHaveLength(1);
    run(clock, b, 41, true, false); // a card played
    expect(run(clock, b, 50)).toHaveLength(1);
    run(clock, b, 51, true, false);
    expect(run(clock, b, 70)).toHaveLength(0); // the third never comes
    expect(clock.count).toBe(SPARKS_HINT_PER_BATTLE);
  });

  it("starts fresh in the next battle", () => {
    const clock = new SparksHintClock();
    const a = createBattle();
    a.time = 10;
    expect(run(clock, a, 20)).toHaveLength(1);
    const b = createBattle();
    b.time = 10;
    expect(run(clock, b, 20)).toHaveLength(1);
  });

  it("never in Double Sparks, a faster mode, or overtime", () => {
    const clock = new SparksHintClock();
    const double = createBattle();
    double.time = BATTLE_DURATION - 50; // the last minute: Double Sparks
    expect(run(clock, double, BATTLE_DURATION - 30)).toEqual([]);
    const triple = createBattle(undefined, undefined, {}, 3);
    triple.time = 10;
    expect(run(clock, triple, 30)).toEqual([]);
    const ot = createBattle();
    ot.time = BATTLE_DURATION + 10;
    ot.overtime = true;
    expect(run(clock, ot, BATTLE_DURATION + 30)).toEqual([]);
  });

  it("never when not allowed (the switch is off, or past the first battles), nor after the match ends", () => {
    const clock = new SparksHintClock();
    const b = createBattle();
    b.time = 10;
    expect(run(clock, b, 30, false)).toEqual([]);
    const over = createBattle();
    over.time = 10;
    over.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(run(clock, over, 30)).toEqual([]);
  });

  it("counts the first battles and has the words in both editions", () => {
    expect(SPARKS_HINT_BATTLES).toBe(10);
    // Under Node the edition is the Golden Age.
    expect(sparksHintText()).toBe("الشرارات ممتلئة! العب بطاقة!");
  });
});

describe("where the hint sits", () => {
  // A 320 x 640 phone, measured in the browser: your King's number sits in
  // the middle just above the hand, where the centred hint lay over it.
  const plates: HintBox[] = [
    { x0: 38, y0: 438, x1: 102, y1: 462 },
    { x0: 218, y0: 438, x1: 282, y1: 462 },
    { x0: 128, y0: 493, x1: 192, y1: 517 },
    { x0: 60, y0: 54, x1: 124, y1: 78 },
  ];
  const spots: Record<HintSpot, HintBox> = {
    center: { x0: 26, y0: 497, x1: 294, y1: 531 },
    start: { x0: 8, y0: 501, x1: 124, y1: 531 },
    end: { x0: 196, y0: 501, x1: 312, y1: 531 },
  };

  it("tries the middle first, then the hand's left end, then its right", () => {
    expect(HINT_SPOTS).toEqual(["center", "start", "end"]);
    expect(pickHintSpot((s) => spots[s], [])).toBe("center");
  });

  it("moves off your King's number on a phone", () => {
    expect(pickHintSpot((s) => spots[s], plates)).toBe("start");
    // The left end taken too: the right.
    expect(pickHintSpot((s) => spots[s], [...plates, { x0: 10, y0: 520, x1: 40, y1: 540 }])).toBe("end");
  });

  // Changed on purpose (round 5): the middle covered your King's number on a
  // 320 px phone with the largest text (Golden Age); now no spot at all.
  it("finds no spot when every spot meets a number (the words then wait; the card's pulse says it)", () => {
    const everywhere: HintBox = { x0: 0, y0: 500, x1: 320, y1: 520 };
    expect(pickHintSpot((s) => spots[s], [everywhere])).toBeNull();
    const css = (readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(/#hud\.v2 \.sparks-hint\[data-spot="none"\] \{([^}]*)\}/.exec(css)?.[1]).toMatch(/visibility: hidden/);
  });

  it("at the hand's end, narrows to stop short of the number beside it (its outer edge stays put)", () => {
    // Golden Age, 320 x 640, 130% text: the left end's box reached 2 px onto your King's number.
    const king: HintBox = { x0: 126, y0: 487, x1: 194, y1: 518 };
    const princess: HintBox = { x0: 40, y0: 434, x1: 108, y1: 465 };
    const start: HintBox = { x0: 8, y0: 479, x1: 128, y1: 529 };
    expect(sideRoom(start, "left", [king, princess])).toBe(126 - HINT_PLATE_GAP - 8);
    const end: HintBox = { x0: 192, y0: 479, x1: 312, y1: 529 };
    expect(sideRoom(end, "right", [king])).toBe(312 - (194 + HINT_PLATE_GAP));
    // Nothing in the way: no limit. Too little room: no use narrowing.
    expect(sideRoom(start, "left", [princess])).toBeNull();
    expect(sideRoom({ x0: 8, y0: 479, x1: 128, y1: 529 }, "left", [{ x0: 60, y0: 487, x1: 120, y1: 518 }])).toBeNull();
    expect(HINT_SIDE_MIN_W).toBeGreaterThanOrEqual(80);
  });

  it("at the hand's end says only what to do, and still reads out why", () => {
    const [why, what] = sparksHintParts();
    expect(`${why} ${what}`).toBe(sparksHintText());
    const css = (readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const hidden = /#hud\.v2 \.sparks-hint:is\(\[data-spot="start"\], \[data-spot="end"\]\) \.sh-why \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(hidden).toMatch(/clip-path: inset\(50%\)/);
    expect(hidden).not.toMatch(/display: none/);
  });
});

describe("the card the hint pulses", () => {
  const slot = (cost: number | null, affordable = true): HandSlotModel => ({
    id: "knight",
    cost,
    affordable,
    chargePct: 100,
    need: 0,
  });

  it("is the cheapest card that can be played, the first of a tie", () => {
    expect(cheapestPlayable([slot(4), slot(2), slot(5), slot(2)])).toBe(1);
    expect(cheapestPlayable([slot(3), slot(1, false), slot(null, false), slot(4)])).toBe(0);
    expect(cheapestPlayable([slot(null, false)])).toBe(-1);
  });
});

// ---- On the battle screen ----------------------------------------------------

describe("the hint on the battle screen", () => {
  let doc: FakeDocument;
  let HudClass: typeof Hud;
  beforeEach(async () => {
    vi.resetModules();
    HudClass = (await import("./hud")).Hud;
    vi.useFakeTimers();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function screen(allowed: boolean): { hud: Hud; hint: () => { shown: boolean; text: string } } {
    const top = doc.createElement("div");
    const wrap = doc.createElement("div");
    const bottom = doc.createElement("div");
    wrap.appendChild(bottom);
    doc.body.append(top, wrap, doc.createElement("div"));
    const hud = new HudClass(top as never, bottom as never, doc.createElement("div") as never, {
      onSelectCard: () => {},
      onDeployAt: () => {},
      onRestart: () => {},
      sparksHintAllowed: () => allowed,
    });
    return {
      hud,
      hint: () => {
        const n = doc.querySelector(".sparks-hint")!;
        return { shown: !n.hidden, text: n.textContent };
      },
    };
  }

  /** Frames of a battle with a full bar, `seconds` long. */
  function sitFull(hud: Hud, b: BattleState, seconds: number): void {
    for (let i = 0; i < seconds * 30; i++) {
      b.time += 1 / 30;
      b.player.elixir = { amount: 10 };
      hud.update(b, "player");
    }
  }

  it("says 'Sparks full! Play a card!' and pulses the cheapest card, then goes", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 1);
    expect(s.hint().shown).toBe(false);
    sitFull(s.hud, b, SPARKS_HINT_AFTER);
    expect(s.hint()).toEqual({ shown: true, text: sparksHintText() });
    const nudged = doc.querySelectorAll("button.card.spark-nudge");
    expect(nudged).toHaveLength(1);
    const m = hudModel(b, "player");
    expect(nudged[0].dataset.card).toBe(m.hand[cheapestPlayable(m.hand)].id);
    vi.advanceTimersByTime(SPARKS_HINT_MS);
    expect(s.hint().shown).toBe(false);
    expect(doc.querySelectorAll("button.card.spark-nudge")).toHaveLength(0);
  });

  it("goes at once when a card is played", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
    expect(s.hint().shown).toBe(true);
    b.player.elixir = { amount: 6 };
    s.hud.update(b, "player");
    expect(s.hint().shown).toBe(false);
  });

  it("stays away when the battle does not allow it", () => {
    const s = screen(false);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 10);
    expect(s.hint().shown).toBe(false);
  });

  it("stays away when the Settings switch is off", async () => {
    const prefs = await import("../ui/prefs");
    prefs.setPrefs({ sparksHint: false });
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 10);
    expect(s.hint().shown).toBe(false);
  });

  it("waits while a card is picked (the child is already playing one), and comes once it is put down", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 1);
    s.hud.setSelected(b.player.hand.cards[0]);
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 2);
    expect(s.hint().shown).toBe(false);
    s.hud.setSelected(null);
    sitFull(s.hud, b, 1 / 30);
    expect(s.hint()).toEqual({ shown: true, text: sparksHintText() });
  });

  it("goes at once when a card is picked", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
    expect(s.hint().shown).toBe(true);
    s.hud.setSelected(b.player.hand.cards[1]);
    expect(s.hint().shown).toBe(false);
    expect(doc.querySelectorAll("button.card.spark-nudge")).toHaveLength(0);
  });

  it("gives way to a card's info: one box at a time", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
    expect(s.hint().shown).toBe(true);
    const card = doc.querySelector(`button.card[data-card="${b.player.hand.cards[0]}"]`)!;
    card.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 7, pointerType: "touch", button: 0, clientX: 100, clientY: 780 }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(doc.querySelector(".card-bubble")!.hidden).toBe(false);
    expect(s.hint().shown).toBe(false);
  });

  it("in the wide layout sits above the hand panel, never beside it over the lanes", () => {
    doc.documentElement.dataset.layout = "wide";
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
    expect(s.hint().shown).toBe(true);
    expect(doc.querySelector(".sparks-hint")!.dataset.spot).toBe("above");
    const css = (readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const rule = (sel: string): string => {
      const at = css.indexOf(`${sel} {`);
      expect(at, sel).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    const wide = rule(':root[data-layout="wide"] #hud.v2 .sparks-hint');
    expect(wide).toMatch(/bottom: calc\(100% \+ \d+px\)/);
    expect(wide).toMatch(/top: auto/);
    expect(wide).toMatch(/max-width: 100%/);
    expect(wide).not.toMatch(/right: calc\(100%/);
    // With no room above (a short landscape phone), inside the panel's top, saying only what to do
    // (the full bar beside it says why), and still reading out why.
    expect(rule(':root[data-layout="wide"] #hud.v2 .sparks-hint[data-spot="in"]')).toMatch(/top: \d+px/);
    const why = rule(':root[data-layout="wide"] #hud.v2 .sparks-hint[data-spot="in"] .sh-why');
    expect(why).toMatch(/clip-path: inset\(50%\)/);
    expect(why).not.toMatch(/display: none/);
  });

  describe("a 320 px phone with the largest text (round 5): never over a tower number", () => {
    type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number; x: number; y: number };
    const at = (x0: number, y0: number, x1: number, y1: number): Rect => ({ left: x0, top: y0, right: x1, bottom: y1, width: x1 - x0, height: y1 - y0, x: x0, y: y0 });
    /** Golden Age, 320 x 640, 130% text: the tower numbers and where the hint's box lands at each spot. */
    function phone(kingPlate: Rect): { s: ReturnType<typeof screen>; hint: { dataset: Record<string, string>; style: Record<string, string> } } {
      doc.documentElement.dataset.layout = "tall";
      vi.stubGlobal("innerWidth", 320);
      const layer = doc.createElement("div");
      layer.id = "tower-hp";
      doc.body.appendChild(layer);
      for (const r of [at(40, 434, 108, 465), at(213, 434, 281, 465), kingPlate]) {
        const p = doc.createElement("div");
        p.className = "tower-hp";
        (p as unknown as { getBoundingClientRect: () => Rect }).getBoundingClientRect = () => r;
        layer.appendChild(p);
      }
      const s = screen(true);
      const hint = doc.querySelector(".sparks-hint")!;
      // Measured in the browser: the middle spans the hand; an end is 120 px wide, two lines
      // (50 px), and three lines (75 px) when narrowed under about 100 px.
      (hint as unknown as { getBoundingClientRect: () => Rect }).getBoundingClientRect = () => {
        const max = parseFloat(hint.style.maxWidth || "") || 120;
        const w = Math.min(120, max);
        const h = w < 100 ? 75 : 50;
        if (hint.dataset.spot === "start") return at(8, 529 - h, 8 + w, 529);
        if (hint.dataset.spot === "end") return at(312 - w, 529 - h, 312, 529);
        return at(14, 491, 306, 532);
      };
      return { s, hint: hint as never };
    }

    it("at the hand's end, narrowed to stop short of your King's number (it reached 2 px onto it)", () => {
      const { s, hint } = phone(at(126, 487, 194, 518));
      const b = createBattle();
      b.time = 5;
      sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
      expect(s.hint().shown).toBe(true);
      expect(hint.dataset.spot).toBe("start");
      expect(hint.style.maxWidth).toBe(`${126 - HINT_PLATE_GAP - 8}px`);
    });

    it("no spot free of a number: the words wait out of sight (the middle covered your King's number)", () => {
      // A wider King's number leaves no room at either end.
      const { s, hint } = phone(at(60, 470, 260, 530));
      const b = createBattle();
      b.time = 5;
      sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
      expect(hint.dataset.spot).toBe("none");
      expect(hint.style.maxWidth).toBe("");
      // The cheapest card still breathes.
      expect(doc.querySelectorAll("button.card.spark-nudge")).toHaveLength(1);
    });
  });

  describe("beside the hand tray's Next card and chat bubble (round 4's hand tray)", () => {
    type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number; x: number; y: number };
    const at = (left: number, top: number, w: number, h: number): Rect => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
    const place = (e: { getBoundingClientRect: () => Rect } | null, r: Rect): void => {
      if (!e) throw new Error("not built");
      e.getBoundingClientRect = () => ({ ...r });
    };
    /** An 844 x 390 phone on its side: the stacked hand panel, the Next card at its head. */
    function landscape(hintTop: number): { s: ReturnType<typeof screen>; host: { classList: { contains(c: string): boolean } } } {
      doc.documentElement.dataset.layout = "wide";
      const s = screen(true);
      const hint = doc.querySelector(".sparks-hint")!;
      // Above the panel when there is room (hintTop), else 6 px inside its top.
      (hint as unknown as { getBoundingClientRect: () => Rect }).getBoundingClientRect = () =>
        hint.dataset.spot === "in" ? at(594, 49, 116, 30) : at(594, hintTop, 116, 30);
      place(doc.querySelector(".hud-next") as never, at(575, 55, 94, 64));
      return { s, host: hint.parentNode as never };
    }

    it("inside the panel's top it would lie across the Next card: the card steps out of sight until the hint goes", () => {
      const { s, host } = landscape(2);
      const b = createBattle();
      b.time = 5;
      sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
      expect(s.hint().shown).toBe(true);
      expect(doc.querySelector(".sparks-hint")!.dataset.spot).toBe("in");
      expect(host.classList.contains("hint-over-next")).toBe(true);
      vi.advanceTimersByTime(SPARKS_HINT_MS);
      expect(s.hint().shown).toBe(false);
      expect(host.classList.contains("hint-over-next")).toBe(false);
    });

    it("above the panel it leaves the Next card in view", () => {
      const { s, host } = landscape(300);
      const b = createBattle();
      b.time = 5;
      sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
      expect(s.hint().shown).toBe(true);
      expect(doc.querySelector(".sparks-hint")!.dataset.spot).toBe("above");
      expect(host.classList.contains("hint-over-next")).toBe(false);
    });

    it("the stylesheet hides the Next card under it, and the hint itself while the chat bubble's faces are open", () => {
      const css = (readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
      const declsOf = (sel: string): string => {
        const m = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((r) => r[1].split(",").map((x) => x.trim()).includes(sel));
        expect(m, sel).toBeDefined();
        return m![2];
      };
      expect(declsOf("#hud.v2.hint-over-next .hud-next")).toMatch(/visibility: hidden/);
      expect(declsOf("#hud.v2:has(.emote-bar.open) .sparks-hint")).toMatch(/visibility: hidden/);
    });
  });

  it("a card you can't afford shows a spark and the missing number, never a plus", () => {
    const s = screen(true);
    const b = createBattle();
    b.player.elixir = { amount: 1 };
    s.hud.update(b, "player");
    const need = doc.querySelector("button.card .card-need")!;
    expect(need.innerHTML).toContain('class="ui-icon');
    expect(need.textContent).not.toContain("+");
    const card = need.parentNode!;
    expect(card.style.cssText).toMatch(/--need:\d/);
  });
});
