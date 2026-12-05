/**
 * Teach a grown-up's words (S42) and Arabic agreement with card names, for
 * every card (the review's problem 3: a feminine adjective was put on
 * masculine card names).
 */
import { describe, expect, it } from "vitest";
import { CARDS, type CardId } from "../game/cards";
import { GOLDEN_GENDER, agreeWith } from "../render/cardGender";
import { cardNameIn } from "../render/cardNames";
import { CROSSES, LESSON_CARD, TEACH_LINES, teachCrossLine, teachIdleText, teachNudgeCopy, teachStepHint, teachStepText } from "./teachWords";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

const ALL = Object.keys(CARDS) as CardId[];

/** Words that agree in gender: none may come right after a card's name. */
const AGREEING_AFTER = ["المضيء", "المضيئة", "يتقدّم", "تتقدّم", "يعبر", "تعبر", "يمشي", "تمشي", "المضيئ"];

function wordAfter(text: string, name: string): string | null {
  const i = text.indexOf(name);
  if (i < 0) return null;
  return text.slice(i + name.length).trim().split(/\s+/)[0]?.replace(/[!.،؟:…]+$/u, "") ?? null;
}

/** Every Arabic line of the coach that can name `id`. */
function arabicLines(id: CardId): string[] {
  return [
    teachStepText("deploy", id)[1],
    teachStepText("defend", id)[1],
    teachStepText("spell", id)[1],
    teachStepText("push", id)[1],
    teachIdleText("defend", id)![1],
    teachNudgeCopy(undefined, id, "other")![1],
    teachNudgeCopy(undefined, id, null)![1],
  ];
}

describe("every card has its Golden name's gender", () => {
  it("one entry per card, each a known gender", () => {
    expect(Object.keys(GOLDEN_GENDER).sort()).toEqual([...ALL].sort());
    for (const id of ALL) expect(["m", "f", "mp", "np", "?"]).toContain(GOLDEN_GENDER[id]);
    // Only the Studio champion's name (the child's own) is unknown.
    expect(ALL.filter((id) => GOLDEN_GENDER[id] === "?")).toEqual(["champion"]);
  });

  it("a few names a reader can check at a glance", () => {
    expect(GOLDEN_GENDER.knight).toBe("m"); // فارس
    expect(GOLDEN_GENDER.giant).toBe("m"); // فيل الحرب
    expect(GOLDEN_GENDER.valkyrie).toBe("f"); // سيّافة
    expect(GOLDEN_GENDER.fireball).toBe("f"); // قذيفة نفط
    expect(GOLDEN_GENDER.archers).toBe("mp"); // رماة
    expect(GOLDEN_GENDER.bats).toBe("np"); // خفافيش
  });
});

describe("Teach a grown-up: Arabic lines agree with each card name, for every card", () => {
  for (const id of ALL) {
    it(`${id} (${cardNameIn(id, true)})`, () => {
      const name = cardNameIn(id, true);
      // The one line with a verb on the card: its form is the card's own gender.
      const cross = teachCrossLine(id)[1];
      const verb = agreeWith(id, CROSSES);
      if (verb === null) {
        expect(cross).toContain(`بطاقة ${name}`);
        for (const v of CROSSES) expect(cross).not.toContain(`${v} `);
      } else {
        expect(cross).toContain(`${verb} ${name}`);
        const g = GOLDEN_GENDER[id];
        expect(verb).toBe(g === "f" || g === "np" ? "تعبر" : "يعبر");
      }
      // The nudge: "glowing" sits on البطاقة (feminine, every card), the name after a colon.
      for (const line of [teachNudgeCopy(undefined, id, "other")![1], teachNudgeCopy(undefined, id, null)![1]]) {
        expect(line).toContain(`البطاقة المضيئة: ${name}`);
      }
      // Lessons and the line between them: the name only as "بطاقة X".
      for (const line of [teachStepText("deploy", id)[1], teachStepText("defend", id)[1], teachStepText("spell", id)[1], teachIdleText("defend", id)![1]]) {
        expect(line).toContain(`بطاقة ${name}`);
      }
      // Nothing that agrees ever follows a card's name.
      for (const line of arabicLines(id)) {
        const after = wordAfter(line, name);
        expect(after === null || !AGREEING_AFTER.includes(after), `${line}`).toBe(true);
      }
    });
  }
});

describe("Teach a grown-up's lines are short and in both languages", () => {
  it("the guided battle's own cards, eight words or fewer a sentence", () => {
    const lines: [string, string][] = [];
    for (const step of ["deploy", "defend", "elixir", "spell", "push", "king", "win"]) {
      lines.push(teachStepText(step));
      const idle = teachIdleText(step, step === "defend" ? "knight" : null);
      if (idle) lines.push(idle);
      const hint = teachStepHint(step);
      if (hint) lines.push(hint);
    }
    for (const id of Object.values(LESSON_CARD)) {
      lines.push(teachNudgeCopy(undefined, id, "other")!, teachNudgeCopy(undefined, id, null)!);
    }
    lines.push(teachNudgeCopy(undefined, "knight", null, true)!, teachNudgeCopy("ability", null, null)!, teachNudgeCopy("ability", null, "x")!);
    lines.push(...Object.values(TEACH_LINES).map((l) => [l[0], l[1]] as [string, string]));
    for (const [en, ar] of lines) {
      expect(en.length > 0 && ar.length > 0).toBe(true);
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(/[؀-ۿ]/.test(ar), ar).toBe(true);
    }
  });

  it("the lessons name the guided battle's own cards", () => {
    expect(teachStepText("deploy")[0]).toContain("Knight");
    expect(teachStepText("push")[1]).toContain("يعبر فيل الحرب");
    expect(teachNudgeCopy(undefined, "knight", "knight")).toBeNull();
  });
});
