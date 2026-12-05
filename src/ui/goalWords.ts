/**
 * Battle goals in words and pictures (S39): the goal chip on the battle
 * screen, the goal card at the start, the line on the results screen and
 * the goal picture on the Challenges list. The goals themselves are in
 * meta/goals.ts; every word here is [English, Arabic] through tr(), every
 * number through fmtNum(). Lines naming a side or a count keep clear of
 * adjectives that would have to agree with a card's name in Arabic.
 */
import type { Goal, GoalAim, GoalMiss, GoalRules } from "../meta/goals";
import { fmtNum, fmtTime, tr } from "./i18n";
import type { IconName } from "./icons";

/** The aim as a short line: "Knock down the left tower". */
export function aimText(aim: GoalAim): string {
  switch (aim.kind) {
    case "tower":
      if (aim.lane === "left") return tr("Knock down the left tower", "أسقط البرج الأيسر");
      if (aim.lane === "right") return tr("Knock down the right tower", "أسقط البرج الأيمن");
      return tr("Knock down a side tower", "أسقط برجًا جانبيًا");
    case "crowns":
      if (aim.count === 3) return tr("Knock down the King: 3 crowns", `أسقط برج الملك: ${fmtNum(3)} تيجان`);
      if (aim.count === 2) return tr("Knock down both side towers", "أسقط البرجين الجانبيين");
      return tr("Knock down a side tower", "أسقط برجًا جانبيًا");
    case "survive":
      return tr(`Keep all 3 towers standing for ${fmtTime(aim.seconds)}`, `أبقِ أبراجك الثلاثة صامدة لمدة ${fmtTime(aim.seconds)}`);
  }
}

/** The aim's picture: a tower, a crown, or a shield. */
export function aimIcon(aim: GoalAim): IconName {
  if (aim.kind === "tower") return "tower";
  if (aim.kind === "crowns") return "crown";
  return "shield";
}

/** "Cards left: 2" (a label and a number, so no Arabic agreement to get wrong). */
export function cardsLeftText(n: number): string {
  return tr(`Cards left: ${fmtNum(n)}`, `البطاقات الباقية: ${fmtNum(n)}`);
}

/** The rules as one short line under the aim, or null with none to show. */
export function rulesText(rules: GoalRules | undefined, playsLeft: number | null): string | null {
  const parts: string[] = [];
  if (rules?.keepTowers) parts.push(tr("Keep your towers standing", "أبقِ أبراجك قائمة"));
  if (playsLeft !== null) parts.push(cardsLeftText(playsLeft));
  return parts.length ? parts.join(" · ") : null;
}

/**
 * The aim in two or three words, for the goal chip under the clock: it must
 * fit beside the far King without covering a tower's health bar, on a
 * 320 px phone at the biggest text. The start card and the Challenges list
 * say it in full (aimText).
 */
export function aimShort(aim: GoalAim): string {
  switch (aim.kind) {
    case "tower":
      if (aim.lane === "left") return tr("Left tower", "البرج الأيسر");
      if (aim.lane === "right") return tr("Right tower", "البرج الأيمن");
      return tr("A side tower", "برج جانبي");
    case "crowns":
      if (aim.count === 3) return tr("The King", "برج الملك");
      if (aim.count === 2) return tr("Both side towers", "البرجان الجانبيان");
      return tr("A side tower", "برج جانبي");
    case "survive":
      return fmtTime(aim.seconds);
  }
}

/** The rules in the fewest words, for the goal chip: "Cards: 3", "Guard your towers". */
export function rulesShort(rules: GoalRules | undefined, playsLeft: number | null): string | null {
  const parts: string[] = [];
  if (rules?.keepTowers) parts.push(tr("Guard your towers", "احمِ أبراجك"));
  if (playsLeft !== null) parts.push(tr(`Cards: ${fmtNum(playsLeft)}`, `البطاقات: ${fmtNum(playsLeft)}`));
  return parts.length ? parts.join(" · ") : null;
}

/** The whole goal for a screen reader: "Knock down the left tower. Cards left: 3." */
export function goalSpoken(goal: Goal, playsLeft: number | null = goal.rules?.maxPlays ?? null): string {
  const rules = rulesText(goal.rules, playsLeft);
  return rules ? `${aimText(goal.aim)}. ${rules.replace(" · ", ". ")}.` : `${aimText(goal.aim)}.`;
}

/** The results line when the goal is reached. */
export function solvedText(): string {
  return tr("Puzzle solved!", "حللت اللغز!");
}

/** The results line when a try missed: kind, and never a telling-off. */
export function missText(why: GoalMiss): string {
  switch (why) {
    case "tower-fell":
      return tr("A tower of yours fell. Try again!", "سقط أحد أبراجك. حاول مجددًا!");
    case "out-of-cards":
      return tr("All your cards are played. Try again!", "لعبت كل بطاقاتك. حاول مجددًا!");
    case "wrong-card":
      return tr("That card is not in this puzzle.", "هذه البطاقة ليست في هذا اللغز.");
    case "time":
    case "battle-over":
      return tr("Time for a fresh try!", "حان وقت محاولة جديدة!");
  }
}

/** The word over a hint. */
export function hintLabel(): string {
  return tr("Hint", "تلميح");
}

/** Said at the finger when a resting card is tapped. */
export function restingCardText(): string {
  return tr("Not in this puzzle", "هذه البطاقة ليست في هذا اللغز");
}
