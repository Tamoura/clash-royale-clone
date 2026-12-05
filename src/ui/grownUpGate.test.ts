/**
 * The grown-up gate (S51): hold for 3 seconds, or answer a sum written in
 * words; random each time; never a lock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

/** A dice that plays back these numbers (0..1), then repeats the last. */
const dice = (...rolls: number[]) => {
  let i = 0;
  return () => rolls[Math.min(i++, rolls.length - 1)];
};

describe("the gate's words and numbers", () => {
  it("writes every number it can ask in English and Arabic words", async () => {
    const { SUM_FIRST, SUM_SECOND, wordsAr, wordsEn } = await import("./grownUpGate");
    expect(wordsEn(7)).toBe("seven");
    expect(wordsEn(15)).toBe("fifteen");
    expect(wordsEn(23)).toBe("twenty-three");
    expect(wordsEn(30)).toBe("thirty");
    expect(wordsAr(7)).toBe("سبعة");
    expect(wordsAr(15)).toBe("خمسة عشر");
    expect(wordsAr(23)).toBe("ثلاثة وعشرون");
    expect(wordsAr(31)).toBe("واحد وثلاثون");
    expect(wordsAr(39)).toBe("تسعة وثلاثون");
    for (const n of [...SUM_FIRST, ...SUM_SECOND]) {
      // Words only: no digit of any kind.
      expect(wordsEn(n)).toMatch(/^[a-z-]+$/);
      expect(wordsAr(n)).not.toMatch(/[0-9٠-٩۰-۹]/);
    }
    expect(() => wordsEn(0)).toThrow();
    expect(() => wordsAr(100)).toThrow();
  });

  it("asks a sum in words, never a round ten first, never a number whose Arabic ending changes second", async () => {
    const { SUM_FIRST, SUM_SECOND, makeSum, sumQuestion } = await import("./grownUpGate");
    for (const a of SUM_FIRST) expect(a % 10).not.toBe(0);
    for (const b of SUM_SECOND) expect([1, 2, 11, 12]).not.toContain(b);
    expect(makeSum(dice(0, 0))).toEqual({ a: 21, b: 3 });
    expect(makeSum(dice(0.999, 0.999))).toEqual({ a: 39, b: 19 });
    expect(sumQuestion({ a: 23, b: 7 }, false)).toBe("What is twenty-three plus seven?");
    expect(sumQuestion({ a: 23, b: 7 }, true)).toBe("كم يساوي ثلاثة وعشرون زائد سبعة؟");
    // Random each time: many sums, not one.
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = makeSum();
      expect(SUM_FIRST).toContain(s.a);
      expect(SUM_SECOND).toContain(s.b);
      seen.add(`${s.a}+${s.b}`);
    }
    expect(seen.size).toBeGreaterThan(40);
  });

  it("reads an answer typed in 123 or ١٢٣, and nothing else", async () => {
    const { answers, readAnswer } = await import("./grownUpGate");
    expect(readAnswer(" 30 ")).toBe(30);
    expect(readAnswer("٣٠")).toBe(30);
    expect(readAnswer("۳۰")).toBe(30);
    expect(readAnswer("thirty")).toBeNull();
    expect(readAnswer("3 0")).toBeNull();
    expect(readAnswer("")).toBeNull();
    expect(readAnswer("1234")).toBeNull();
    expect(answers({ a: 23, b: 7 }, "٣٠")).toBe(true);
    expect(answers({ a: 23, b: 7 }, "31")).toBe(false);
  });

  it("fills smoothly, or in three steps a second apart when motion is reduced", async () => {
    const { HOLD_MS, holdFill } = await import("./grownUpGate");
    expect(HOLD_MS).toBe(3000);
    expect(holdFill(1500, false)).toBe(0.5);
    expect(holdFill(1500, true)).toBeCloseTo(1 / 3);
    expect(holdFill(999, true)).toBe(0);
    expect(holdFill(2000, true)).toBeCloseTo(2 / 3);
    expect(holdFill(9000, true)).toBe(1);
    expect(holdFill(-5, false)).toBe(0);
  });
});

describe("the gate on screen", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    doc = installFakeDom();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const hold = () => doc.querySelector(".gu-hold") as FakeElement;
  const press = (el: FakeElement) => el.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1, button: 0 }));
  const release = (el: FakeElement) => el.dispatchEvent(new FakeEvent("pointerup", { pointerId: 1, button: 0 }));
  const submit = (value: string) => {
    (doc.querySelector(".gu-sum__input") as FakeElement & { value: string }).value = value;
    doc.querySelector(".gu-sum")!.dispatchEvent(new FakeEvent("submit"));
  };

  it("opens after the button is held for 3 seconds", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    const answer = vi.fn();
    void askGrownUp().then(answer);
    press(hold());
    await vi.advanceTimersByTimeAsync(2900);
    expect(answer).not.toHaveBeenCalled();
    expect(hold().classList.contains("is-holding")).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(answer).toHaveBeenCalledWith(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(doc.querySelector(".gu-gate")).toBeNull();
  });

  it("a short press, or letting go early, opens nothing and starts again", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    const answer = vi.fn();
    void askGrownUp().then(answer);
    press(hold());
    await vi.advanceTimersByTimeAsync(2000);
    release(hold());
    await vi.advanceTimersByTimeAsync(2000);
    expect(answer).not.toHaveBeenCalled();
    expect(hold().classList.contains("is-holding")).toBe(false);
    // A plain click does nothing either.
    hold().click();
    await vi.advanceTimersByTimeAsync(4000);
    expect(answer).not.toHaveBeenCalled();
    // A fresh, full hold works.
    press(hold());
    await vi.advanceTimersByTimeAsync(3100);
    expect(answer).toHaveBeenCalledWith(true);
  });

  it("opens on the right answer, and a wrong one only brings a new sum: never a lock", async () => {
    const { askGrownUp, sumQuestion } = await import("./grownUpGate");
    // Rolls: the first sum 21 + 3, then 39 + 19 after each wrong answer.
    const answer = vi.fn();
    void askGrownUp({ rng: dice(0, 0, 0.999) }).then(answer);
    const q = () => doc.querySelector(".gu-sum__q")!.textContent;
    expect(q()).toBe(sumQuestion({ a: 21, b: 3 }, false));
    for (let i = 0; i < 25; i++) submit("1");
    await vi.advanceTimersByTimeAsync(10);
    expect(answer).not.toHaveBeenCalled();
    expect((doc.querySelector(".gu-sum__wrong") as FakeElement).hidden).toBe(false);
    expect(q()).toBe(sumQuestion({ a: 39, b: 19 }, false));
    submit("58");
    await vi.advanceTimersByTimeAsync(10);
    expect(answer).toHaveBeenCalledWith(true);
  });

  it("asks the sum first; the hold is a plain button under it, with no picture, whose words never urge a child on", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    void askGrownUp();
    const kids = doc.querySelector(".gu-gate")!.children.map((c) => (c as FakeElement).className.split(" ")[0]);
    expect(kids).toEqual(["gu-gate__lead", "gu-sum", "gu-gate__or", "gu-hold"]);
    expect(hold().querySelector("svg")).toBeNull();
    expect(hold().querySelector(".ui-icon")).toBeNull();
    const label = () => doc.querySelector(".gu-hold__label")!.textContent;
    const before = label();
    press(hold());
    await vi.advanceTimersByTimeAsync(1500);
    expect(hold().classList.contains("is-holding")).toBe(true);
    expect(label()).toBe(before);
  });

  it("a door that matters asks only sums, two right in a row; a wrong one starts the row again, never a lock", async () => {
    const { askGrownUp, sumQuestion, SUMS_IN_A_ROW } = await import("./grownUpGate");
    expect(SUMS_IN_A_ROW).toBe(2);
    // Rolls: 21 + 3 first, then 39 + 19 for every later sum.
    const answer = vi.fn();
    void askGrownUp({ sumOnly: true, rng: dice(0, 0, 0.999) }).then(answer);
    expect(hold()).toBeNull();
    expect(doc.querySelector(".gu-gate__or")).toBeNull();
    const q = () => doc.querySelector(".gu-sum__q")!.textContent;
    const shown = (sel: string) => !(doc.querySelector(sel) as FakeElement).hidden;
    expect(q()).toBe(sumQuestion({ a: 21, b: 3 }, false));
    // One right: not open yet, one more is asked.
    submit("24");
    await vi.advanceTimersByTimeAsync(10);
    expect(answer).not.toHaveBeenCalled();
    expect(shown(".gu-sum__more")).toBe(true);
    expect(shown(".gu-sum__wrong")).toBe(false);
    expect(q()).toBe(sumQuestion({ a: 39, b: 19 }, false));
    // Then a wrong one: the row starts again.
    submit("57");
    await vi.advanceTimersByTimeAsync(10);
    expect(shown(".gu-sum__wrong")).toBe(true);
    expect(shown(".gu-sum__more")).toBe(false);
    submit("58");
    await vi.advanceTimersByTimeAsync(10);
    expect(answer).not.toHaveBeenCalled();
    // Two right in a row: open.
    submit("58");
    await vi.advanceTimersByTimeAsync(10);
    expect(answer).toHaveBeenCalledWith(true);
  });

  it("pressing random numbers almost never opens a door that matters", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    // A fixed dice for the sums and for the child's answers (two digits, 10 to 99), never today's date.
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const answer = vi.fn();
    void askGrownUp({ sumOnly: true, rng: rnd }).then(answer);
    let tries = 0;
    for (; tries < 400 && !answer.mock.calls.length; tries++) {
      submit(String(10 + Math.floor(rnd() * 90)));
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(answer).not.toHaveBeenCalled();
  });

  it("closed without either, it answers no; a second ask while it is open gets the same answer", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    const a = askGrownUp();
    const b = askGrownUp();
    expect(doc.querySelectorAll(".gu-gate")).toHaveLength(1);
    (doc.querySelector(".ui-sheet__close") as FakeElement).click();
    await vi.advanceTimersByTimeAsync(500);
    expect(await a).toBe(false);
    expect(await b).toBe(false);
    // And it can be asked again.
    void askGrownUp();
    expect(doc.querySelectorAll(".gu-gate")).toHaveLength(1);
  });

  it("holds with the keyboard too (Space)", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    const answer = vi.fn();
    void askGrownUp().then(answer);
    hold().dispatchEvent(new FakeEvent("keydown", { key: " ", repeat: false }));
    await vi.advanceTimersByTimeAsync(3100);
    expect(answer).toHaveBeenCalledWith(true);
  });

  /** A button that opens once the gate is passed, standing where the finger still is. */
  const underTheFinger = () => {
    const pressed = vi.fn();
    const b = doc.createElement("button") as FakeElement;
    b.addEventListener("click", pressed);
    doc.body.appendChild(b);
    return { b, pressed };
  };

  it("the finger that held the button presses nothing when it lifts over what opened", async () => {
    const { askGrownUp, RELEASE_GUARD_MS } = await import("./grownUpGate");
    const answer = vi.fn();
    void askGrownUp().then(answer);
    press(hold());
    await vi.advanceTimersByTimeAsync(3100);
    expect(answer).toHaveBeenCalledWith(true);
    const { b, pressed } = underTheFinger();
    // Still holding: the click a long touch can bring is caught.
    b.click();
    await vi.advanceTimersByTimeAsync(2000);
    // The lift, and its click a moment later, press nothing either.
    b.dispatchEvent(new FakeEvent("pointerup", { pointerId: 1, button: 0 }));
    const stray = new FakeEvent("click");
    b.dispatchEvent(stray);
    expect(stray.defaultPrevented).toBe(true);
    await vi.advanceTimersByTimeAsync(RELEASE_GUARD_MS - 1);
    b.click();
    expect(pressed).not.toHaveBeenCalled();
    // A real tap after that works as ever.
    await vi.advanceTimersByTimeAsync(1);
    b.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("counts the hold by the time it lasted: a page too busy to run its timer still opens when the finger lifts after 3 seconds", async () => {
    const { askGrownUp, HOLD_MS, RELEASE_GUARD_MS } = await import("./grownUpGate");
    // A busy page: the hold's own 3-second timer never gets its turn.
    const realSetTimeout = globalThis.setTimeout;
    const late = vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) =>
      ms === HOLD_MS ? (0 as unknown as ReturnType<typeof setTimeout>) : realSetTimeout(fn, ms)) as typeof setTimeout);
    try {
      const answer = vi.fn();
      void askGrownUp().then(answer);
      // Let go a moment early: nothing, and it starts again.
      press(hold());
      await vi.advanceTimersByTimeAsync(HOLD_MS - 100);
      release(hold());
      await vi.advanceTimersByTimeAsync(10);
      expect(answer).not.toHaveBeenCalled();
      // Held the full time: the lift itself opens it.
      press(hold());
      await vi.advanceTimersByTimeAsync(HOLD_MS + 300);
      expect(answer).not.toHaveBeenCalled();
      release(hold());
      await vi.advanceTimersByTimeAsync(10);
      expect(answer).toHaveBeenCalledWith(true);
      // That lift was the finger leaving: its click is caught for a moment only.
      const { b, pressed } = underTheFinger();
      b.click();
      expect(pressed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(RELEASE_GUARD_MS);
      b.click();
      expect(pressed).toHaveBeenCalledTimes(1);
    } finally {
      late.mockRestore();
    }
  });

  it("a held key's repeats and its release press nothing that opened; a click with the mouse on OK needs no guard", async () => {
    const { askGrownUp, RELEASE_GUARD_MS } = await import("./grownUpGate");
    void askGrownUp();
    hold().dispatchEvent(new FakeEvent("keydown", { key: "Enter", repeat: false }));
    await vi.advanceTimersByTimeAsync(3100);
    const { b, pressed } = underTheFinger();
    const repeat = new FakeEvent("keydown", { key: "Enter", repeat: true });
    b.dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBe(true);
    b.click();
    // Another key's release is not the lift.
    b.dispatchEvent(new FakeEvent("keyup", { key: "a" }));
    await vi.advanceTimersByTimeAsync(RELEASE_GUARD_MS + 100);
    b.click();
    expect(pressed).not.toHaveBeenCalled();
    b.dispatchEvent(new FakeEvent("keyup", { key: "Enter" }));
    await vi.advanceTimersByTimeAsync(RELEASE_GUARD_MS);
    b.click();
    expect(pressed).toHaveBeenCalledTimes(1);
    b.remove();
    // The sum answered by tapping OK: nothing is still down, so the next tap counts at once.
    void askGrownUp({ rng: dice(0, 0) });
    submit("24");
    await vi.advanceTimersByTimeAsync(10);
    const next = underTheFinger();
    next.b.click();
    expect(next.pressed).toHaveBeenCalledTimes(1);
  });

  it("Enter held in the answer box is guarded too, and the guard never outstays its longest wait", async () => {
    const { askGrownUp, RELEASE_GUARD_MAX_MS } = await import("./grownUpGate");
    void askGrownUp({ rng: dice(0, 0) });
    const input = doc.querySelector(".gu-sum__input") as FakeElement & { value: string };
    input.value = "24";
    input.dispatchEvent(new FakeEvent("keydown", { key: "Enter", repeat: false }));
    doc.querySelector(".gu-sum")!.dispatchEvent(new FakeEvent("submit"));
    await vi.advanceTimersByTimeAsync(10);
    const { b, pressed } = underTheFinger();
    b.click();
    expect(pressed).not.toHaveBeenCalled();
    // The release was never heard (the window lost focus): the guard still goes.
    await vi.advanceTimersByTimeAsync(RELEASE_GUARD_MAX_MS);
    b.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("before an edition is picked, every line reads in English and Arabic", async () => {
    const { askGrownUp, sumQuestion } = await import("./grownUpGate");
    void askGrownUp({ both: true, rng: dice(0.1, 0.5) });
    const lines = (sel: string) => doc.querySelector(sel)!.querySelectorAll("span").map((s) => s.textContent);
    expect(lines(".gu-gate__lead")).toEqual(["Ask a grown-up to open this.", "اطلب من أحد الكبار أن يفتح هذا."]);
    const sum = doc.querySelector(".gu-sum__q")!.querySelectorAll("span");
    expect(sum).toHaveLength(2);
    expect(sum[0].textContent).toMatch(/^What is [a-z-]+ plus [a-z-]+\?$/);
    expect(sum[1].textContent).toMatch(/^كم يساوي .+ زائد .+؟$/);
    expect(sum[1].dir).toBe("rtl");
    expect(sumQuestion({ a: 21, b: 3 }, true)).toBe("كم يساوي واحد وعشرون زائد ثلاثة؟");
    expect(lines(".gu-hold__label")[0]).toBe("Hold for 3 seconds");
  });
});

describe("the gate in the Golden Age", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    doc = installFakeDom();
    const mem = new Map([["cr-clone-arena-theme", "arabic"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks the sum in Arabic number words, reads right to left, and the hold line keeps its number in the Numbers choice", async () => {
    const { askGrownUp } = await import("./grownUpGate");
    const prefs = await import("./prefs");
    void askGrownUp({ rng: dice(0.1, 0.5) });
    expect(doc.querySelector(".gu-sum__q")!.textContent).toMatch(/^كم يساوي [؀-ۿ ]+ زائد [؀-ۿ ]+؟$/);
    expect((doc.querySelector(".ui-sheet") as FakeElement).dir).toBe("rtl");
    expect(doc.querySelector(".gu-hold__label")!.textContent).toBe("اضغط مطولًا لمدة ٣ ثوانٍ");
    (doc.querySelector(".ui-sheet__close") as FakeElement).click();
    await vi.advanceTimersByTimeAsync(500);
    prefs.setPrefs({ digits: "western" });
    void askGrownUp();
    expect(doc.querySelector(".gu-hold__label")!.textContent).toBe("اضغط مطولًا لمدة 3 ثوانٍ");
    prefs.setPrefs({ digits: "arabic" });
  });
});
