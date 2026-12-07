// The project ships no Node typings (browser code only); Vitest runs in Node.
// @ts-expect-error -- "node:fs" has no type declarations here.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle } from "../game/battle";
import { type CardId } from "../game/cards";
import { cardNameIn } from "../render/cardNames";
import { TUTORIAL_CHALLENGE, applyWaves } from "../game/challenges";
import { tick } from "../game/sim";
import { TUTORIAL_KEY, TUTORIAL_STEPS, Tutorial, prepareTutorialBattle, tutorialChallenge } from "../game/tutorial";
import {
  NUDGE_BURST_MS,
  NUDGE_MS,
  cancelNudge,
  cardAt,
  clearNudge,
  coachDock,
  coachPlace,
  controlsTop,
  enemyOnYourSide,
  newNudge,
  nudgeCopy,
  nudgeLine,
  overlayPress,
  pressNudge,
  releaseNudge,
  TUTORIAL_LINES,
  idleText,
  inviteText,
  nextButton,
  stepGesture,
  stepHint,
  stepText,
  touchEndNudge,
} from "./tutorialOverlay";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { tr as uiTr } from "./i18n";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

const rect = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  width,
  height,
});

describe("controlsTop: where a bottom-docked coach bubble must end", () => {
  const span = { left: 15, right: 375 }; // a 360 px bubble centred at 390 wide

  it("is the top of the highest control in the bubble's columns, not the hand's", () => {
    const hud = rect(0, 690, 390, 154); // the hand tray
    const king = rect(332, 609, 46, 46); // floats above the tray
    const next = rect(12, 615, 44, 60);
    const emote = rect(334, 560, 44, 44);
    expect(controlsTop([hud, king, next, emote], span, 844)).toBe(560);
    expect(controlsTop([hud, king, next], span, 844)).toBe(609);
    expect(controlsTop([hud], span, 844)).toBe(690);
  });

  it("ignores hidden controls and controls beside the bubble (wide side panels)", () => {
    const hidden = rect(200, 100, 0, 0);
    const sidePanel = rect(980, 300, 260, 400); // right of a centred board
    expect(controlsTop([hidden, sidePanel], { left: 460, right: 820 }, 800)).toBe(800);
    // Touching edges do not overlap.
    expect(controlsTop([rect(820, 500, 40, 40)], { left: 460, right: 820 }, 800)).toBe(800);
  });

  it("never goes above the screen", () => {
    expect(controlsTop([rect(0, -20, 390, 40)], span, 844)).toBe(0);
  });
});

// ---- The wrong card -----------------------------------------------------------------

/** The edition's card names: Classic from the cards, Golden Age from the Arabic table. */
async function goldenAgeNames(): Promise<(id: CardId) => string> {
  vi.resetModules();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (k === "cr-clone-arena-theme" ? "arabic" : null),
    setItem: () => {},
    removeItem: () => {},
  });
  try {
    return (await import("../render/cardNames")).cardDisplayName;
  } finally {
    vi.unstubAllGlobals();
  }
}
/** The Classic edition's card names (its display map, not the sim's names). */
const classicName = (id: CardId): string => cardNameIn(id, false);

/** The lesson each step teaches with a card (its glowing target). */
const TARGETS: Record<string, CardId> = { deploy: "knight", defend: "musketeer", spell: "fireball", push: "giant" };

/** The first card of the tutorial deck a line mentions, by position. */
function firstCardIn(text: string, name: (id: CardId) => string): CardId | null {
  let best: { id: CardId; at: number } | null = null;
  for (const id of TUTORIAL_CHALLENGE.deck) {
    const at = text.toLowerCase().indexOf(name(id).toLowerCase());
    if (at >= 0 && (!best || at < best.at)) best = { id, at };
  }
  return best?.id ?? null;
}

describe("tutorial: the wrong card gets a nudge, not silence", () => {
  const hand = [
    { id: "archers", rect: { left: 60, top: 700, right: 130, bottom: 790 } },
    { id: "mini-pekka", rect: { left: 140, top: 700, right: 210, bottom: 790 } },
    { id: "fireball", rect: { left: 220, top: 700, right: 290, bottom: 790 } },
  ];

  it("finds the card under the finger", () => {
    expect(cardAt(hand, 95, 750)).toBe("archers");
    expect(cardAt(hand, 255, 701)).toBe("fireball");
    expect(cardAt(hand, 135, 750)).toBeNull(); // the gap between cards
    expect(cardAt(hand, 95, 500)).toBeNull(); // the arena
  });

  it("names the glowing card in both languages when another card is pressed", () => {
    const [en, ar] = nudgeCopy({}, "fireball", "archers", classicName)!;
    expect(en).toBe("Not that one. Use the glowing Fireball card!");
    expect(ar).toContain("Fireball"); // the name comes from the edition's own names
    const [, arGolden] = nudgeCopy({}, "fireball", "archers", () => "قذيفة نفط")!;
    expect(arGolden).toBe("ليست هذه. استخدم البطاقة المضيئة: قذيفة نفط!");
    // Round 10 review: «بطاقة فارس المضيئة» put the article on the adjective only; the card is named after it, as Teach a grown-up does.
    expect(nudgeCopy({}, "knight", "archers", () => "فارس")![1]).toBe("ليست هذه. استخدم البطاقة المضيئة: فارس!");
  });

  it("a press anywhere else on the dim screen points at the card too", () => {
    // Reworded on purpose: tap first (S30), and eight words or fewer per line (ui/wordCount.ts).
    expect(nudgeCopy({}, "musketeer", null, classicName)![0]).toBe("Tap the glowing Musketeer card, then the spot!");
    expect(nudgeCopy({}, "musketeer", null, () => "حامل البندقية")![1]).toBe("اضغط على البطاقة المضيئة: حامل البندقية، ثم على البقعة!");
    expect(nudgeCopy({}, "knight", null, () => "فارس")![1]).toBe("اضغط على البطاقة المضيئة: فارس، ثم على البقعة!");
  });

  it("with the card already picked, a press on the dim screen points at the spot only", () => {
    expect(nudgeCopy({}, "knight", null, classicName, true)).toEqual(["Now tap the glowing spot!", "الآن اضغط على البقعة المضيئة!"]);
    // A different card pressed still names the right one.
    expect(nudgeCopy({}, "knight", "archers", classicName, true)![0]).toBe("Not that one. Use the glowing Knight card!");
  });

  it("the King lesson points at the King's power", () => {
    expect(nudgeCopy({ anchor: "ability" }, null, "giant", classicName)![0]).toMatch(/King power/);
    expect(nudgeCopy({ anchor: "ability" }, null, null, classicName)![0]).toMatch(/King power/);
  });

  it("says nothing when there is nothing to point at (or the right card)", () => {
    expect(nudgeCopy({}, null, "archers", classicName)).toBeNull();
    expect(nudgeCopy({ anchor: "elixir" }, null, null, classicName)).toBeNull();
    expect(nudgeCopy({}, "fireball", "fireball", classicName)).toBeNull();
  });

  it("the nudge line stays up long enough for a young reader, then the lesson's line returns", () => {
    // About eight words: a 6-8 year old needs 4-5 s (the season toast's own measure).
    expect(NUDGE_MS).toBeGreaterThanOrEqual(4500);
    expect(NUDGE_MS).toBeLessThanOrEqual(6000);
  });
});

describe("tutorial: a lesson never opens with the name of a different card", () => {
  it("every card lesson is covered", () => {
    for (const id of Object.keys(TARGETS)) {
      const step = TUTORIAL_STEPS.find((s) => s.id === id);
      expect(step?.target, id).toBeTypeOf("function");
    }
    const withTargets = TUTORIAL_STEPS.filter((s) => s.target).map((s) => s.id);
    expect(withTargets.sort()).toEqual(Object.keys(TARGETS).sort());
  });

  it("Classic: the first card a lesson names is the card to play", () => {
    for (const [id, card] of Object.entries(TARGETS)) {
      const text = TUTORIAL_STEPS.find((s) => s.id === id)!.text[0];
      expect(firstCardIn(text, classicName), `${id}: ${text}`).toBe(card);
    }
  });

  it("Golden Age: the first card a lesson names is the card to play, by its Golden Age name", async () => {
    const golden = await goldenAgeNames();
    expect(golden("fireball")).not.toBe(classicName("fireball")); // really the Golden Age names
    for (const [id, card] of Object.entries(TARGETS)) {
      // The line the screen shows (the sim keeps its own longer lines).
      const text = stepText(TUTORIAL_STEPS.find((s) => s.id === id)!)[1];
      expect(firstCardIn(text, golden), `${id}: ${text}`).toBe(card);
    }
  });

  it("no line names a real corps or title, on screen or in the sim's own lines (fixed in round 11's rules update)", () => {
    const OLD = /إنكشاري|الإنكشاري|المماليك|مملوك/;
    for (const step of TUTORIAL_STEPS) {
      for (const line of [...stepText(step), ...(idleText(step) ?? [])]) expect(line, step.id).not.toMatch(OLD);
      for (const line of [...step.text, ...(step.idleText ?? [])]) expect(line, step.id).not.toMatch(OLD);
    }
    // The guard itself works.
    expect("ضع الإنكشاري هنا").toMatch(OLD);
  });

  it("the Fireball lesson no longer says 'Archers'", async () => {
    const golden = await goldenAgeNames();
    const spell = TUTORIAL_STEPS.find((s) => s.id === "spell")!;
    expect(spell.text[0]).not.toMatch(/archers/i);
    expect(spell.text[1]).not.toContain(golden("archers"));
  });
});

// ---- The press wiring ---------------------------------------------------------------

/**
 * The tutorial battle resumed at lesson `from`, run (no one playing) until
 * the lesson holds the clock, as main.ts's loop does.
 */
function heldLesson(from: number): { t: Tutorial; b: ReturnType<typeof createBattle> } {
  const store = new Map<string, string>([[TUTORIAL_KEY, String(from)]]);
  const t = new Tutorial({
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
    removeItem: (k) => void store.delete(k),
  });
  const ch = tutorialChallenge(from);
  const b = createBattle(ch.deck, ch.deck, {}, 1, { player: "princess", enemy: "princess" }, { player: "rally", enemy: "salvo" });
  prepareTutorialBattle(b, ch);
  t.enter(b);
  const cursor = { next: 0 };
  for (let i = 0; i < 30 * 60 && !t.holds(b); i++) {
    tick(b, 1 / 30);
    applyWaves(b, ch, cursor);
    for (const ev of b.events.splice(0)) t.feed(ev, b);
    t.feed({ type: "frame" }, b);
  }
  expect(t.holds(b)).toBe(true);
  return { t, b };
}

describe("tutorial: a press on the dim screen during a lesson", () => {
  const lesson = { live: true, onSkip: false, tapStep: false };

  it("gets a nudge, not silence (a card that is not the lesson's lies under the dim)", () => {
    expect(overlayPress({ ...lesson, onDim: true })).toBe("nudge");
  });

  it("continues a callout, and leaves Skip, the bubble and a finished battle alone", () => {
    expect(overlayPress({ ...lesson, tapStep: true, onDim: true })).toBe("continue");
    expect(overlayPress({ ...lesson, onSkip: true, onDim: false })).toBe("none");
    expect(overlayPress({ ...lesson, onDim: false })).toBe("none"); // the coach's bubble
    expect(overlayPress({ ...lesson, live: false, onDim: true })).toBe("none");
  });

  it("in the Fireball lesson, pressing Archers names the Fireball and keeps the clock held", () => {
    const { t, b } = heldLesson(3);
    expect(t.current?.id).toBe("spell");
    const before = { step: t.step, time: b.time, elixir: b.player.elixir.amount, units: b.entities.length };
    const st = newNudge();
    const r = pressNudge(st, t, b, "archers", 1000, classicName);
    expect(r).toEqual({ fresh: true, target: "fireball" });
    expect(nudgeLine(st, true, 1001)).toEqual(["Not that one. Use the glowing Fireball card!", expect.stringContaining("Fireball")]);
    // Nothing moved on: same step, the clock still held, nothing played.
    expect(t.step).toBe(before.step);
    expect(t.holds(b)).toBe(true);
    expect({ step: t.step, time: b.time, elixir: b.player.elixir.amount, units: b.entities.length }).toEqual(before);
    // The lesson's own line comes back after a moment.
    expect(nudgeLine(st, true, 1000 + NUDGE_MS - 1)).not.toBeNull();
    expect(nudgeLine(st, true, 1000 + NUDGE_MS)).toBeNull();
    // ...and only while the lesson holds the clock.
    expect(nudgeLine(st, false, 1001)).toBeNull();
  });

  it("a burst of presses wiggles once; a later press wiggles again", () => {
    const { t, b } = heldLesson(3);
    const st = newNudge();
    const name = classicName;
    expect(pressNudge(st, t, b, "archers", 0, name)?.fresh).toBe(true);
    expect(pressNudge(st, t, b, "archers", NUDGE_BURST_MS - 1, name)?.fresh).toBe(false);
    expect(pressNudge(st, t, b, null, NUDGE_BURST_MS * 3, name)?.fresh).toBe(true);
    // Tap first (S30): changed on purpose from "Drag the glowing Fireball card onto the spot!".
    expect(nudgeLine(st, true, NUDGE_BURST_MS * 3)?.[0]).toBe("Tap the glowing Fireball card, then the spot!");
  });

  it("in the King lesson, a card press points at the King's power", () => {
    const { t, b } = heldLesson(5);
    expect(t.current?.id).toBe("king");
    const st = newNudge();
    expect(pressNudge(st, t, b, "giant", 0, classicName)).toEqual({ fresh: true, target: null });
    expect(nudgeLine(st, true, 1)?.[0]).toBe("Not a card this time. Tap your glowing King power!");
    expect(t.holds(b)).toBe(true);
  });
});

describe("tutorial: the wrong press's release", () => {
  const copy: [string, string] = ["Not that one. Use the glowing Fireball card!", "ليست هذه. استخدم البطاقة المضيئة: قذيفة نفط!"];
  const pressed = (at: number, pointer = 7) => {
    const st = newNudge();
    st.text = copy;
    st.until = at + NUDGE_MS;
    st.pointer = pointer;
    return st;
  };

  it("a slow, wrong drag gets the nudge again when it is dropped", () => {
    const st = pressed(0);
    expect(nudgeLine(st, true, 10_000)).toBeNull(); // the line had gone back mid-drag
    expect(releaseNudge(st, 7, 10_000)).toBe(true); // fresh: wiggle and replay the glove
    expect(nudgeLine(st, true, 10_001)).toEqual(copy);
    expect(releaseNudge(st, 7, 10_100)).toBeNull(); // once per press
  });

  it("a quick tap's release keeps the line up without a second wiggle", () => {
    const st = pressed(0);
    expect(releaseNudge(st, 7, 120)).toBe(false);
    expect(nudgeLine(st, true, NUDGE_MS + 100)).toEqual(copy);
  });

  it("ignores another finger, and a step that moved on", () => {
    const st = pressed(0);
    expect(releaseNudge(st, 8, 5000)).toBeNull();
    clearNudge(st);
    expect(releaseNudge(st, 7, 5000)).toBeNull();
    expect(nudgeLine(st, true, 5001)).toBeNull();
  });
});

describe("tutorial: a wrong drag on a touch screen that the browser takes over", () => {
  const copy: [string, string] = ["Not that one. Use the glowing Fireball card!", "ليست هذه. استخدم البطاقة المضيئة: قذيفة نفط!"];
  const pressed = (at: number, pointer = 7) => {
    const st = newNudge();
    st.text = copy;
    st.until = at + NUDGE_MS;
    st.pointer = pointer;
    return st;
  };

  it("pointercancel at the drag's start says nothing; the drop, much later, gets the nudge", () => {
    const st = pressed(0);
    // The browser cancels the touch a second into the drag: no answer mid-drag.
    expect(cancelNudge(st, 7, "touch", 1000)).toBeNull();
    expect(st.pointer).toBe(7); // still waiting for the finger to lift
    // A long, slow drag: the press's line has gone back by the time it drops.
    expect(nudgeLine(st, true, NUDGE_MS + 2000)).toBeNull();
    // The finger lifts (touchend, no touches left): a fresh nudge, line up again.
    expect(touchEndNudge(st, NUDGE_MS + 2000)).toBe(true);
    expect(nudgeLine(st, true, NUDGE_MS + 2001)).toEqual(copy);
    expect(nudgeLine(st, true, 2 * NUDGE_MS + 1999)).toEqual(copy);
    // Once per press: a later touchend or pointerup says nothing more.
    expect(touchEndNudge(st, NUDGE_MS + 2100)).toBeNull();
    expect(releaseNudge(st, 7, NUDGE_MS + 2100)).toBeNull();
  });

  it("a touch that was never taken over is answered by its pointerup, not again by touchend", () => {
    const st = pressed(0);
    expect(releaseNudge(st, 7, 4000)).toBe(true);
    expect(touchEndNudge(st, 4001)).toBeNull();
  });

  it("a mouse or pen cancel ends the press like a release", () => {
    const st = pressed(0);
    expect(cancelNudge(st, 7, "mouse", 2000)).toBe(true);
    expect(touchEndNudge(st, 2100)).toBeNull();
  });

  it("ignores another finger's cancel, a touchend with nothing lost, and a step that moved on", () => {
    const st = pressed(0);
    expect(cancelNudge(st, 8, "touch", 500)).toBeNull();
    expect(touchEndNudge(st, 600)).toBeNull(); // nothing was taken over
    expect(cancelNudge(st, 7, "touch", 700)).toBeNull();
    clearNudge(st); // the kid found the right card: the step moved on
    expect(touchEndNudge(st, 4000)).toBeNull();
    expect(nudgeLine(st, true, 4001)).toBeNull();
  });

  it("the active mask keeps its touches from the browser (touch-action: none, on the svg too)", () => {
    const css = (readFileSync(new URL("./styles/tutorial.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const rule = /([^{}]+)\{[^}]*touch-action:\s*none[^}]*\}/g;
    const selectors = [...css.matchAll(rule)].flatMap((m) => m[1].split(",").map((s: string) => s.trim()));
    expect(selectors).toContain(".tut-mask.on");
    expect(selectors).toContain(".tut-mask.on .tut-mask-fill");
  });
});

describe("tutorial: the resource is Sparks on screen", () => {
  it("the elixir step's coach line says sparks in both languages (the sim's own text says elixir)", () => {
    const step = TUTORIAL_STEPS.find((s) => s.id === "elixir")!;
    const [en, ar] = stepText(step);
    expect(en).toMatch(/sparks/);
    expect(ar).toMatch(/شرارات/);
    expect(`${en} ${ar}`).not.toMatch(/elixir|إكسير/i);
  });

  // Changed on purpose (fewer words on every screen): every step now has the
  // overlay's own short line, not only the Sparks step.
  it("every step has the overlay's own short line, in both languages", () => {
    for (const step of TUTORIAL_STEPS) {
      const [en, ar] = stepText(step);
      expect(en, step.id).not.toBe("");
      expect(ar, step.id).toMatch(/[؀-ۿ]/);
      expect(`${en} ${ar}`, step.id).not.toMatch(/elixir|إكسير/i);
    }
  });
});

describe("tutorial: tap first (S30)", () => {
  const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;

  it("the first lesson teaches tap the Knight, then tap the tile, in both languages (never drag)", () => {
    const [en, ar] = stepText(step("deploy"));
    expect(en).toBe("Tap the Knight, then tap the glowing tile!");
    expect(ar).toBe("اضغط على الفارس، ثم على المربع المضيء!");
    expect(`${en} ${ar}`).not.toMatch(/drag|اسحب|سحب/i);
    // The locked sim keeps its own words: the screen's line replaces them.
    expect(step("deploy").text[0]).toMatch(/^Drag/);
  });

  it("the glove taps in the first lesson and drags in the later ones", () => {
    expect(stepGesture(step("deploy"))).toBe("tap");
    for (const id of ["defend", "spell", "push"]) expect(stepGesture(step(id)), id).toBe("drag");
  });

  it("dragging is mentioned later: the next lesson's small second line, and no other", () => {
    expect(stepHint(step("deploy"))).toBeNull();
    const hint = stepHint(step("defend"));
    expect(hint).toEqual(["You can drag the card there too.", "يمكنك أيضًا سحب البطاقة إلى هناك."]);
    for (const s of TUTORIAL_STEPS) {
      if (s.id !== "defend") expect(stepHint(s), s.id).toBeNull();
      const h = stepHint(s);
      if (h) for (const line of h) expect(longestSentence(line), line).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });
});

describe("tutorial: short lines and a Next button", () => {
  it("each lesson's own line names its card first, in both editions", async () => {
    const golden = await goldenAgeNames();
    for (const [id, card] of Object.entries(TARGETS)) {
      const step = TUTORIAL_STEPS.find((s) => s.id === id)!;
      const [en, ar] = stepText(step);
      expect(firstCardIn(en, classicName), `${id}: ${en}`).toBe(card);
      expect(firstCardIn(ar, golden), `${id}: ${ar}`).toBe(card);
    }
  });

  it("every coach line keeps each sentence to eight words or fewer", () => {
    const lines: string[] = [];
    for (const step of TUTORIAL_STEPS) {
      lines.push(...stepText(step));
      const idle = idleText(step);
      if (idle) lines.push(...idle);
    }
    for (const pair of Object.values(TUTORIAL_LINES)) lines.push(...pair);
    lines.push(...inviteText("123"));
    for (const line of lines) expect(longestSentence(line), line).toBeLessThanOrEqual(WORDS_PER_LINE);
  });

  describe("the Next button", () => {
    beforeEach(() => {
      installFakeDom();
    });
    afterEach(() => vi.unstubAllGlobals());

    const battle = createBattle(TUTORIAL_CHALLENGE.deck, TUTORIAL_CHALLENGE.deck);

    it("says Next and continues the callout once, by keyboard or a click that was not swallowed", () => {
      const host = { battle, ended: null, swallowUntil: 0, machine: { step: 2 as number | "done" } };
      let advanced = 0;
      const b = nextButton(host, () => advanced++) as unknown as FakeElement;
      expect(b.textContent).toBe(uiTr(...TUTORIAL_LINES.next));
      expect(b.className).toContain("tut-next");
      b.click();
      expect(advanced).toBe(1);
      // The step moved on: this button belongs to the old one and does nothing.
      host.machine.step = 3;
      b.click();
      expect(advanced).toBe(1);
    });

    it("does nothing right after a press already continued the step, or once the battle ended", () => {
      const host = { battle, ended: null as "won" | "lost" | null, swallowUntil: performance.now() + 10_000, machine: { step: 2 } };
      let advanced = 0;
      const b = nextButton(host, () => advanced++) as unknown as FakeElement;
      b.click();
      expect(advanced).toBe(0);
      host.swallowUntil = 0;
      host.ended = "won";
      b.click();
      expect(advanced).toBe(0);
    });
  });
});

describe("where the coach docks", () => {
  it("at the top while the lesson waits on the child, at the bottom between lessons", () => {
    expect(coachPlace(true, false, true, false)).toBe("top");
    expect(coachPlace(false, true, false, false)).toBe("top");
    expect(coachPlace(false, false, false, false)).toBe("bottom");
    expect(coachPlace(false, false, false, true)).toBe("bottom"); // a watch step, even on a short phone
  });

  it("a card to play while the Sparks fill: the bottom on a tall phone, the top on a short one (it covered the towers there)", () => {
    expect(coachPlace(false, false, true, false)).toBe("bottom");
    expect(coachPlace(false, false, true, true)).toBe("top");
  });

  it("a watch step on a short phone: the top while an enemy fights on your side, the bottom while your side is quiet", () => {
    expect(coachPlace(false, false, false, true, true)).toBe("top");
    expect(coachPlace(false, false, false, true, false)).toBe("bottom");
    expect(coachPlace(false, false, false, false, true)).toBe("bottom"); // a tall phone has room below your towers
  });

  describe("on the screen (coachDock reads the window and the battle)", () => {
    const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
    /** A tutorial battle; `giantAt` puts an enemy Giant at that spot. */
    function battle(giantAt?: { x: number; y: number }) {
      const b = createBattle();
      prepareTutorialBattle(b);
      if (giantAt) applyWaves(b, { ...TUTORIAL_CHALLENGE, waves: [{ at: 0, cardId: "giant", ...giantAt }] }, { next: 0 });
      return b;
    }
    beforeEach(() => {
      installFakeDom();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("a card to play while the Sparks fill (the Giant lesson): the top on a 568 px phone, the bottom on 844 or a wide screen", () => {
      const b = battle();
      b.player.elixir = { amount: 1 }; // not enough for the Giant yet
      const push = step("push");
      expect(push.target?.(b)).toBeTruthy();
      vi.stubGlobal("innerHeight", 568);
      expect(coachDock(push, b, false, false)).toBe("top");
      vi.stubGlobal("innerHeight", 844);
      expect(coachDock(push, b, false, false)).toBe("bottom");
      vi.stubGlobal("innerHeight", 568);
      document.documentElement.dataset.layout = "wide";
      expect(coachDock(push, b, false, false)).toBe("bottom");
    });

    it("between lessons on a 568 px phone: the bottom while the Giant is still on their side, the top once it fights on yours", () => {
      vi.stubGlobal("innerHeight", 568);
      const spell = step("spell");
      const far = battle({ x: 14.5, y: 12 });
      expect(spell.target?.(far)).toBeNull();
      expect(enemyOnYourSide(far)).toBe(false);
      expect(coachDock(spell, far, false, false)).toBe("bottom");
      const near = battle({ x: 14.5, y: 24 });
      expect(enemyOnYourSide(near)).toBe(true);
      expect(coachDock(spell, near, false, false)).toBe("top");
      vi.stubGlobal("innerHeight", 844);
      expect(coachDock(spell, near, false, false)).toBe("bottom");
    });
  });
});
