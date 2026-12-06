/**
 * Teach a grown-up (S42): the guided first battle played again with its
 * lines written for the child as the coach ("Show them the Knight"). Only
 * the words on screen change; the battle is the same guided battle.
 *
 * Arabic and card names (the review's problem: a feminine adjective was
 * put on masculine card names). Every line here names a card in one of
 * three safe ways, and teachWords.test.ts checks all three for every card:
 *
 * 1. As "بطاقة X" (the X card): whatever agrees, agrees with بطاقة, which
 *    is feminine for every card ("البطاقة المضيئة").
 * 2. After a colon or as an object, with nothing agreeing with it.
 * 3. With a verb that agrees with the card's own Golden name, picked from
 *    render/cardGender.ts for that card (يعبر فيل الحرب، تعبر السيّافة); the
 *    Studio champion's name is the child's own, so its line takes way 2.
 *
 * The child is spoken to in the masculine singular, as the whole game
 * does; the grown-up is always "مَن معك" (the one with you), which says
 * nothing about who they are: never a pronoun such as ساعده or أرِه ("help
 * him", "show him"), which would call a mother or a grandmother "him". The
 * child is "المعلّم" (the teacher), never "المدرّب": the guided battle's
 * opponent is the Trainer, «المدرّب». Arabic is only ever shown in the Golden Age edition,
 * so the Arabic uses the Golden names.
 */
import type { CardId } from "../game/cards";
import { agreeWith, type Agreeing } from "../render/cardGender";
import { cardNameIn } from "../render/cardNames";

/** The card each lesson is about (the guided battle's own, src/game/tutorial.ts). */
export const LESSON_CARD: Readonly<Record<string, CardId>> = {
  deploy: "knight",
  defend: "musketeer",
  spell: "fireball",
  push: "giant",
};

/** "crosses", before its subject (verb first: singular, in the subject's gender). */
export const CROSSES: Agreeing = ["يعبر", "تعبر", "يعبر", "تعبر"];

const en = (id: CardId): string => cardNameIn(id, false);
const ar = (id: CardId): string => cardNameIn(id, true);

/** A lesson's line for the coach to read: [English, Arabic]. `card` is the lesson's card. */
export function teachStepText(stepId: string, card: CardId | null = LESSON_CARD[stepId] ?? null): [string, string] {
  switch (stepId) {
    case "deploy": {
      const c = card ?? "knight";
      return [`You're the coach! Show them: the ${en(c)}, then the glowing tile.`, `أنت المعلّم! أرِ مَن معك: بطاقة ${ar(c)}، ثم المربع المضيء.`];
    }
    case "defend": {
      const c = card ?? "musketeer";
      return [`Something big is coming! Help them place the ${en(c)} here.`, `شيء ضخم قادم! ساعد مَن معك على وضع بطاقة ${ar(c)} هنا.`];
    }
    case "elixir":
      return ["Tell them: every card costs some sparks.", "قل لمن معك: كل بطاقة تكلّف بعض الشرارات."];
    case "spell": {
      const c = card ?? "fireball";
      return [`Help them throw the ${en(c)} on the bunch!`, `ارميا معًا بطاقة ${ar(c)} على المجموعة!`];
    }
    case "push":
      return teachCrossLine(card ?? "giant");
    case "king":
      return ["Their King woke up! Show them your King power.", "استيقظ ملكهم! أرِ مَن معك قوة ملكك."];
    case "win":
      return ["Now help them bring down the King tower!", "الآن ساعد مَن معك ليُسقط برج الملك!"];
    default:
      return ["Show them what comes next!", "أرِ مَن معك ما يأتي بعد ذلك!"];
  }
}

/**
 * "Show them how the Giant crosses the bridge!": the one line whose verb
 * agrees with the card (way 3). The champion (a name the child typed) gets
 * a line with nothing agreeing (way 2).
 */
export function teachCrossLine(card: CardId): [string, string] {
  const verb = agreeWith(card, CROSSES);
  const english = `Show them how the ${en(card)} crosses the bridge!`;
  if (verb === null) return [english, `أرِ مَن معك طريق بطاقة ${ar(card)} عبر الجسر!`];
  return [english, `أرِ مَن معك كيف ${verb} ${ar(card)} الجسر!`];
}

/** Lines between lessons (the battle plays on), as the coach reads them. */
export function teachIdleText(stepId: string, card: CardId | null = null): [string, string] | null {
  switch (stepId) {
    case "defend": {
      const c = card ?? "knight";
      return [`The ${en(c)} is on its way. Watch the other bridge together!`, `بطاقة ${ar(c)} في الميدان. راقبا الجسر الآخر معًا!`];
    }
    case "spell":
      return ["Your tower helps out. Get ready together…", "برجك يساعد. استعدّا معًا…"];
    case "push":
      return ["Off to their tower! Send more troops together!", "إلى برجهم! أرسلا مزيدًا من الجنود معًا!"];
    default:
      return null;
  }
}

/** The lesson's small second line (the defend lesson: dragging works too). */
export function teachStepHint(stepId: string): [string, string] | null {
  return stepId === "defend" ? ["They can drag the card there too.", "ويمكن لمن معك أيضًا سحب البطاقة إلى هناك."] : null;
}

/**
 * What the coach says to a press on the dimmed screen (the tutorial's
 * nudgeCopy, for the coach): the lesson's card is named after a colon,
 * and "glowing" agrees with البطاقة (the card), never with the name.
 */
export function teachNudgeCopy(
  anchor: string | undefined,
  target: CardId | null,
  pressed: string | null,
  picked = false,
): [string, string] | null {
  if (target) {
    if (pressed === target) return null;
    if (pressed) return [`Not that one. Show them the glowing ${en(target)} card!`, `ليست هذه. أرِ مَن معك البطاقة المضيئة: ${ar(target)}!`];
    return picked
      ? ["Now help them tap the glowing spot!", "الآن ساعد مَن معك ليضغط البقعة المضيئة!"]
      : [`Help them tap the glowing ${en(target)} card first!`, `ساعد مَن معك ليضغط البطاقة المضيئة: ${ar(target)}!`];
  }
  if (anchor === "ability") {
    return pressed
      ? ["Not a card this time. Show them the King power!", "ليست بطاقة هذه المرة. أرِ مَن معك قوة الملك!"]
      : ["Help them tap the glowing King power!", "ساعد مَن معك ليضغط قوة الملك المضيئة!"];
  }
  return null;
}

/** The coach mode's other lines. */
export const TEACH_LINES = {
  kingNoPower: ["Their King woke up! Help them knock his tower down.", "استيقظ ملكهم! ساعد مَن معك ليُسقط برجه."],
  won: ["Well taught! Now they know how to play.", "أحسنت التعليم! صار مَن معك يعرف اللعب."],
  lost: ["So close! Let's try that once more.", "اقتربتما كثيرًا! لنحاول مرة أخرى."],
  stop: ["Stop teaching", "أوقف الدرس"],
  stopTitle: ["Stop the lesson?", "أتوقف الدرس؟"],
  stopBody: ["You can teach again from Family turns.", "يمكنك التعليم مجددًا من أدوار العائلة."],
  stopOk: ["Stop", "أوقف"],
  keep: ["Keep teaching", "واصل التعليم"],
  done: ["Done", "تمّ"],
} as const satisfies Record<string, readonly [string, string]>;
