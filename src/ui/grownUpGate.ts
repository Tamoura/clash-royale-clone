/**
 * The grown-up gate (S51): a short pause before the grown-ups' things, so a
 * young child does not wander in by accident. Two ways through, either one
 * is enough:
 *
 * - hold a big button for 3 seconds (let go early and it starts again);
 * - answer a sum written in words ("twenty-three plus seven"; in the Golden
 *   Age in Arabic number words), new and random each time it opens and
 *   after each wrong answer. The answer can be typed in 123 or ١٢٣.
 *
 * It never locks: there is no count of tries and no waiting. It only slows a
 * child down. Close it (the X, Esc or a tap outside) and nothing opens.
 *
 * The sum comes first and the hold is a plain outlined button under it,
 * with no picture and a faint fill, so the hold is not the most inviting
 * thing on the sheet for a child who cannot read yet.
 *
 * The doors that matter (removing a player, the link out to the privacy
 * page) ask with `sumOnly`: no hold (a label a child can follow), and two
 * sums right in a row, so pressing random numbers almost never gets
 * through. Still no lock: a wrong answer brings a new first sum at once.
 *
 * One piece for every grown-up door: Settings > Grown-ups, the Home Screen
 * game's "Load my save", and later rounds' switches (read-aloud, the Helper,
 * removing a player). Call askGrownUp() and go on only when it says true.
 *
 * The fill on the hold button is drawn from script (not a CSS animation, so
 * the reduced-motion rule in tokens.css cannot cut it short); with reduced
 * motion it moves in three steps, one a second, instead of smoothly.
 */
import { ARABIC } from "../render3d/theme";
import { button, sheet } from "./components";
import { fmtNum, measureAr, tr } from "./i18n";
import { reducedMotion } from "./prefs";
import "./styles/grownups.css";

/** How long the button must be held. */
export const HOLD_MS = 3000;

/** A sum a grown-up reads in words: a + b. */
export interface Sum {
  a: number;
  b: number;
}

/** Picks from `list` with `rng` (0 <= rng() < 1). */
function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(Math.max(0, rng()) * list.length))];
}

/** The first number: 21 to 39, never a round ten. */
export const SUM_FIRST: readonly number[] = [21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 38, 39];
/**
 * The second number: 3 to 9 or 13 to 19. Never 1, 2, 11 or 12, whose Arabic
 * words change their ending after زائد; these read the same in any position.
 */
export const SUM_SECOND: readonly number[] = [3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19];

/** A new random sum. */
export function makeSum(rng: () => number = Math.random): Sum {
  return { a: pick(SUM_FIRST, rng), b: pick(SUM_SECOND, rng) };
}

const ONES_EN = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS_EN = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS_EN = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** 1 to 99 in English words: "seven", "fifteen", "twenty-three". */
export function wordsEn(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 99) throw new RangeError(`no words for ${n}`);
  if (n < 10) return ONES_EN[n];
  if (n < 20) return TEENS_EN[n - 10];
  const t = TENS_EN[Math.floor(n / 10)];
  return n % 10 ? `${t}-${ONES_EN[n % 10]}` : t;
}

/**
 * Counting words in Arabic (the plain forms used for a number on its own,
 * as in arithmetic: ثلاثة، سبعة عشر، ثلاثة وعشرون). A native reader checks them.
 */
const ONES_AR = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"];
const TEENS_AR = [
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];
const TENS_AR = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];

/** 1 to 99 in Arabic words: "سبعة", "خمسة عشر", "ثلاثة وعشرون". */
export function wordsAr(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 99) throw new RangeError(`no words for ${n}`);
  if (n < 10) return ONES_AR[n];
  if (n < 20) return TEENS_AR[n - 10];
  const t = TENS_AR[Math.floor(n / 10)];
  return n % 10 ? `${ONES_AR[n % 10]} و${t}` : t;
}

/** The question, in words: "What is twenty-three plus seven?" / "كم يساوي ثلاثة وعشرون زائد سبعة؟". */
export function sumQuestion(s: Sum, arabic: boolean): string {
  return arabic ? `كم يساوي ${wordsAr(s.a)} زائد ${wordsAr(s.b)}؟` : `What is ${wordsEn(s.a)} plus ${wordsEn(s.b)}?`;
}

/**
 * A typed answer as a whole number, or null: digits in 123, ١٢٣ or ۱۲۳,
 * spaces around them allowed, nothing else.
 */
export function readAnswer(raw: string): number | null {
  const latin = raw.trim().replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 0xf));
  if (!/^\d{1,3}$/.test(latin)) return null;
  return Number(latin);
}

/** True when `raw` answers `s`. */
export function answers(s: Sum, raw: string): boolean {
  return readAnswer(raw) === s.a + s.b;
}

/**
 * How full the hold button is after `held` ms: smooth, or (reduced motion)
 * in whole thirds, so it moves once a second.
 */
export function holdFill(held: number, calm: boolean, holdMs = HOLD_MS): number {
  const k = Math.min(1, Math.max(0, held / holdMs));
  return calm ? Math.floor(k * 3) / 3 : k;
}

export interface GateOpts {
  /** No edition is picked yet: every line in English and in Arabic (as the edition gate reads). */
  both?: boolean;
  /** The sums' dice (tests pass their own). */
  rng?: () => number;
  /** How long the hold takes (HOLD_MS). */
  holdMs?: number;
  /** A door that matters: no hold, and SUMS_IN_A_ROW sums right in a row. */
  sumOnly?: boolean;
  /**
   * Runs the moment the gate is passed, inside the tap or key press that
   * passed it (opening a page outside the game needs that: a browser may
   * refuse it a moment later).
   */
  onPass?: () => void;
}

/** Sums a sum-only gate asks right in a row. */
export const SUMS_IN_A_ROW = 2;

/** English, then Arabic. */
type Words = readonly [en: string, ar: string];

/** One language (the edition's), or both: English over Arabic (right to left). */
function words(el: HTMLElement, w: Words, both: boolean): HTMLElement {
  if (!both) {
    el.textContent = tr(w[0], w[1]);
    return el;
  }
  el.classList.add("gu-both");
  const en = document.createElement("span");
  en.lang = "en";
  en.textContent = w[0];
  const ar = document.createElement("span");
  ar.lang = "ar";
  ar.dir = "rtl";
  ar.textContent = w[1];
  el.append(en, ar);
  return el;
}

function para(cls: string, w: Words, both: boolean): HTMLElement {
  const p = document.createElement("p");
  p.className = cls;
  return words(p, w, both);
}

/** How long after the finger (or key) lifts its stray click is still caught. */
export const RELEASE_GUARD_MS = 600;
/** The longest the guard waits for a lift it never hears (the window lost focus, say). */
export const RELEASE_GUARD_MAX_MS = 15000;

const isHoldKey = (e: Event): boolean => {
  const k = (e as KeyboardEvent).key;
  return k === " " || k === "Enter";
};

/**
 * After a hold passes, the finger (or the key) is still down, and whatever
 * opens next (the corner, the Load a save sheet) now lies under it: lifting
 * it must not press that. From now until a moment after the lift, clicks
 * are caught before anything sees them, and so are a held key's repeats.
 * `liftedNow` when the lift is the very event that passed the gate.
 * Returns a function that takes the guard down at once.
 */
export function guardRelease(how: "pointer" | "key", target: EventTarget = document, liftedNow = false): () => void {
  let liftTimer: ReturnType<typeof setTimeout> | undefined;
  const swallow = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onKeyDown = (e: Event): void => {
    if (isHoldKey(e) && (e as KeyboardEvent).repeat) swallow(e);
  };
  const onLift = (e: Event): void => {
    if (how === "key" && !isHoldKey(e)) return;
    clearTimeout(liftTimer);
    liftTimer = setTimeout(done, RELEASE_GUARD_MS);
  };
  const lifts = how === "pointer" ? ["pointerup", "pointercancel", "touchend", "touchcancel", "mouseup"] : ["keyup"];
  const maxTimer = setTimeout(done, RELEASE_GUARD_MAX_MS);
  if (liftedNow) liftTimer = setTimeout(done, RELEASE_GUARD_MS);
  function done(): void {
    clearTimeout(liftTimer);
    clearTimeout(maxTimer);
    target.removeEventListener("click", swallow, true);
    target.removeEventListener("contextmenu", swallow, true);
    target.removeEventListener("keydown", onKeyDown, true);
    for (const t of lifts) target.removeEventListener(t, onLift, true);
  }
  target.addEventListener("click", swallow, true);
  target.addEventListener("contextmenu", swallow, true);
  target.addEventListener("keydown", onKeyDown, true);
  for (const t of lifts) target.addEventListener(t, onLift, true);
  return done;
}

const holdWords = (): Words => [`Hold for ${fmtNum(3)} seconds`, `اضغط مطولًا لمدة ${measureAr(3, "second")}`];

/**
 * Ask for a grown-up. Resolves true once the button was held for 3 seconds
 * or the sum was answered (the gate has closed itself by then), false when
 * the gate was closed without either. Only one gate is open at a time: a
 * second ask while one is open gets the same answer.
 */
export function askGrownUp(opts: GateOpts = {}): Promise<boolean> {
  if (openGate) return openGate;
  openGate = new Promise<boolean>((resolve) => {
    const both = opts.both === true;
    const rng = opts.rng ?? Math.random;
    const holdMs = opts.holdMs ?? HOLD_MS;
    let passed = false;
    let settled = false;
    // Answer once: true the moment the gate is passed (the next sheet need
    // not wait for this one to slide away), false when it closes unpassed.
    const settle = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      openGate = null;
      resolve(ok);
    };
    let sum = makeSum(rng);

    const sumOnly = opts.sumOnly === true;
    const need = sumOnly ? SUMS_IN_A_ROW : 1;
    let right = 0;

    const root = document.createElement("div");
    root.className = `gu-gate${sumOnly ? " gu-gate--sums" : ""}`;
    root.appendChild(
      para(
        "gu-gate__lead",
        sumOnly
          ? ["Ask a grown-up to answer two sums.", "اطلب من أحد الكبار أن يحلّ مسألتين."]
          : ["Ask a grown-up to open this.", "اطلب من أحد الكبار أن يفتح هذا."],
        both,
      ),
    );

    // ---- Hold (a plain button: no picture, a faint fill; never on a sum-only door)
    const hold = document.createElement("button");
    hold.type = "button";
    hold.className = "gu-hold";
    const fill = document.createElement("span");
    fill.className = "gu-hold__fill";
    fill.setAttribute("aria-hidden", "true");
    const face = document.createElement("span");
    face.className = "gu-hold__face";
    const label = document.createElement("span");
    label.className = "gu-hold__label";
    face.appendChild(label);
    hold.append(fill, face);
    words(label, holdWords(), both);

    let startedAt = 0;
    let doneTimer = 0;
    let raf = 0;
    // What is holding the button down (read when the hold passes), and
    // whether Enter is down in the answer box (Enter submits on its way down).
    let heldBy: "pointer" | "key" = "pointer";
    let enterDown = false;
    const paint = (k: number): void => {
      fill.style.inlineSize = `${Math.round(k * 1000) / 10}%`;
    };
    const frame = (): void => {
      if (!startedAt) return;
      paint(holdFill(performance.now() - startedAt, reducedMotion(), holdMs));
      raf = requestAnimationFrame(frame);
    };
    const start = (): void => {
      if (startedAt || passed || sumOnly) return;
      startedAt = performance.now() || 1;
      hold.classList.add("is-holding");
      doneTimer = window.setTimeout(() => pass(), holdMs);
      raf = requestAnimationFrame(frame);
    };
    const stop = (): void => {
      if (!startedAt) return;
      startedAt = 0;
      window.clearTimeout(doneTimer);
      cancelAnimationFrame(raf);
      hold.classList.remove("is-holding");
      paint(0);
    };
    hold.addEventListener("pointerdown", (e: PointerEvent) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      try {
        hold.setPointerCapture(e.pointerId);
      } catch {
        // no capture (an old browser): pointerleave still ends the hold
      }
      if (!startedAt) heldBy = "pointer";
      start();
    });
    // Letting go: the hold counts by the time it lasted, so a page too busy
    // to run its timer on the dot still opens once 3 seconds were held.
    const release = (): void => {
      if (startedAt && performance.now() - startedAt >= holdMs) pass(true);
      else stop();
    };
    for (const ev of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture", "blur"]) hold.addEventListener(ev, release);
    // A long press on a phone opens no menu and selects no text here.
    hold.addEventListener("contextmenu", (e) => e.preventDefault());
    // The keyboard: hold Space or Enter.
    hold.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        if (!startedAt) heldBy = "key";
        start();
      }
    });
    hold.addEventListener("keyup", (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") release();
    });
    // A click (or a tap) on its own does nothing: only the hold opens.
    hold.addEventListener("click", (e) => e.preventDefault());

    // ---- Sum in words
    const form = document.createElement("form");
    form.className = "gu-sum";
    const question = document.createElement("p");
    question.className = "gu-sum__q";
    question.id = `gu-sum-${Math.random().toString(36).slice(2, 8)}`;
    const showSum = (): void => {
      question.replaceChildren();
      question.classList.remove("gu-both");
      if (both) words(question, [sumQuestion(sum, false), sumQuestion(sum, true)], true);
      else question.textContent = sumQuestion(sum, ARABIC);
    };
    showSum();
    const row = document.createElement("div");
    row.className = "gu-sum__row";
    const input = document.createElement("input");
    input.className = "gu-sum__input";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.maxLength = 3;
    input.dir = "ltr";
    input.setAttribute("aria-describedby", question.id);
    input.setAttribute("aria-label", both ? "Answer · الجواب" : tr("Answer", "الجواب"));
    input.placeholder = both ? "?" : tr("Answer", "الجواب");
    const check = button({ variant: "primary", label: both ? "OK · تأكيد" : tr("OK", "تأكيد"), onClick: () => undefined });
    check.type = "submit";
    check.classList.add("gu-sum__ok");
    row.append(input, check);
    const wrong = para("gu-sum__wrong", ["Not quite. Here is a new one.", "الإجابة غير صحيحة. إليك سؤالًا جديدًا."], both);
    wrong.setAttribute("role", "status");
    wrong.hidden = true;
    const more = para("gu-sum__more", ["Right! Now one more.", "صحيح! وبقي سؤال آخر."], both);
    more.setAttribute("role", "status");
    more.hidden = true;
    form.append(question, row, wrong, more);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const ok = answers(sum, input.value);
      right = ok ? right + 1 : 0;
      if (right >= need) {
        pass();
        return;
      }
      // Never a lock: a new sum straight away (after a wrong one, the row starts again).
      sum = makeSum(rng);
      showSum();
      input.value = "";
      wrong.hidden = ok;
      more.hidden = !ok;
    });
    input.addEventListener("input", () => {
      wrong.hidden = true;
    });
    input.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter") enterDown = true;
    });
    input.addEventListener("keyup", (e: KeyboardEvent) => {
      if (e.key === "Enter") enterDown = false;
    });
    root.appendChild(form);
    if (!sumOnly) {
      root.appendChild(para("gu-gate__or", ["or", "أو"], both));
      root.appendChild(hold);
    }

    const title: Words = ["For grown-ups", "للكبار"];
    const s = sheet({
      title: both ? `${title[0]} · ${title[1]}` : tr(title[0], title[1]),
      content: root,
      onClose: () => {
        stop();
        settle(passed);
      },
    });
    s.el.classList.add("v2-sheet", "gu-gate-sheet");
    s.el.classList.toggle("v2-calm", reducedMotion());
    if (ARABIC && !both) s.el.dir = "rtl";

    function pass(liftedNow = false): void {
      if (passed) return;
      // Still down: the finger or key that held the button, or Enter in the answer box.
      const stillDown = startedAt ? heldBy : enterDown ? "key" : null;
      passed = true;
      stop();
      paint(1);
      s.close();
      if (stillDown) guardRelease(stillDown, document, liftedNow);
      try {
        opts.onPass?.();
      } catch (err) {
        console.error("[grown-ups] after the gate", err);
      }
      settle(true);
    }
  });
  return openGate;
}

let openGate: Promise<boolean> | null = null;
