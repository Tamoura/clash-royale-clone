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

describe("Teach a grown-up never calls the grown-up 'him' (Arabic)", () => {
  /** Every Arabic line the coach can show, for every card and every press. */
  function everyLine(): string[] {
    const lines: string[] = [];
    const steps = ["deploy", "defend", "elixir", "spell", "push", "king", "win", "other"];
    for (const id of ALL) {
      for (const s of steps) lines.push(teachStepText(s, id)[1]);
      lines.push(...arabicLines(id), teachCrossLine(id)[1]);
      for (const pressed of [null, "other"]) {
        for (const picked of [false, true]) {
          const line = teachNudgeCopy(undefined, id, pressed, picked);
          if (line) lines.push(line[1]);
        }
      }
    }
    for (const s of steps) {
      const idle = teachIdleText(s);
      if (idle) lines.push(idle[1]);
      const hint = teachStepHint(s);
      if (hint) lines.push(hint[1]);
    }
    for (const pressed of [null, "board"]) lines.push(teachNudgeCopy("ability", null, pressed)![1]);
    for (const [, ar] of Object.values(TEACH_LINES)) lines.push(ar);
    return lines;
  }

  it("the grown-up is always «مَن معك», never a pronoun on the verb (ساعده، أرِه، ويمكنه)", () => {
    const lines = everyLine();
    expect(lines.length).toBeGreaterThan(100);
    for (const line of lines) {
      expect(line, line).not.toMatch(/(?:^|[\s.،!])(?:و?ساعد|أرِ|أر|و?يمكن|قل ل|علّم|اعرض على)(?:ه|ها)(?=[\s.،!؟]|$)/u);
    }
    // The four lines the review found now name «مَن معك».
    // (The spell line speaks to both, in the dual, as the lines between lessons do.)
    expect(teachStepText("spell", "fireball")[1]).toBe("ارميا معًا بطاقة قذيفة نفط على المجموعة!");
    expect(teachNudgeCopy(undefined, "knight", null, true)![1]).toBe("الآن ساعد مَن معك ليضغط البقعة المضيئة!");
    expect(teachNudgeCopy("ability", null, "board")![1]).toBe("ليست بطاقة هذه المرة. أرِ مَن معك قوة الملك!");
    expect(teachStepHint("defend")![1]).toBe("ويمكن لمن معك أيضًا سحب البطاقة إلى هناك.");
  });

  it("the child is the teacher «المعلّم», never «المدرّب» (the guided battle's opponent is «المدرّب»)", () => {
    for (const line of everyLine()) expect(line, line).not.toContain("المدرّب");
    expect(teachStepText("deploy", "knight")[1]).toMatch(/^أنت المعلّم! /);
  });
});
