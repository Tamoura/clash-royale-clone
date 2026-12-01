/**
 * Few words per line: coach tips, tutorial steps, challenges and the
 * sheets a young player meets keep every sentence to eight words or fewer,
 * in both languages (ui/wordCount.ts). A card name counts as one word.
 */
import { describe, expect, it, vi } from "vitest";
import { CHALLENGES, TRIAL_CHALLENGES } from "../game/challenges";
import type { CardId } from "../game/cards";
import { TUTORIAL_STEPS } from "../game/tutorial";
import { BASIC_TIPS, chooseCoachTip } from "../match/coachTips";
import { FEATURES, FEATURE_LABEL } from "../meta/unlocks";
import { challengeBlurbIn, challengeNameIn } from "../render/challengeText";
import { NEW_CARDS_LEAD, NEW_CARD_LINE } from "./newCards";
import { MOMENT_WORDS } from "./unlockMoments";
import { WORDS_PER_LINE, longestSentence, sentences, wordCount } from "./wordCount";

vi.mock("./cardFrame", () => ({ makeCardCanvas: () => ({}) }));

const { TUTORIAL_LINES, idleText, inviteText, nudgeCopy, stepText } = await import("./tutorialOverlay");
const { CHALLENGES_INTRO, goalText } = await import("./screens/challenges");
const { unlockGoal } = await import("./screens/battleSetup");

/** Every card name reads as one word here: "X". */
const oneWord = (): string => "X";

function expectShort(lines: Iterable<string>, where: string): void {
  for (const line of lines) {
    expect(longestSentence(line), `${where}: ${line}`).toBeLessThanOrEqual(WORDS_PER_LINE);
  }
}

describe("counting words", () => {
  it("counts words, not punctuation, and keeps times and numbers as one word", () => {
    expect(wordCount("Keep all 3 towers standing for 0:40!")).toBe(7);
    expect(wordCount("A Knight, then a Giant.")).toBe(5);
    expect(wordCount(" — ")).toBe(0);
    expect(wordCount("حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠!")).toBe(7);
  });

  it("splits sentences at . ! ? ؟ … and line breaks, never at a comma or colon", () => {
    expect(sentences("Victory! You can win. Your chest waits.")).toEqual(["Victory!", "You can win.", "Your chest waits."]);
    expect(sentences("هل أنت مستعد؟ هيا!")).toEqual(["هل أنت مستعد؟", "هيا!"]);
    expect(sentences("Watch both bridges: enemies come, then more.")).toHaveLength(1);
    expect(sentences("Get ready…\nGo")).toEqual(["Get ready…", "Go"]);
    expect(longestSentence("One two. One two three four.")).toBe(4);
  });
});

describe("eight words or fewer per line", () => {
  it("coach tips", () => {
    expectShort(BASIC_TIPS.flat(), "basic tip");
    const facts = { elixirLeaked: 0, towerLostToBuildingTargeter: false, spellsCast: 1, elixirSpent: 5, rotation: 0 };
    const decks: CardId[][] = [["knight", "musketeer", "archers", "arrows"], ["giant"], ["knight", "zap"]];
    for (const deck of decks) {
      for (const f of [
        { ...facts, elixirLeaked: 9 },
        { ...facts, towerLostToBuildingTargeter: true },
        { ...facts, spellsCast: 0 },
        facts,
      ]) {
        const t = chooseCoachTip({ ...f, deck }, oneWord);
        expectShort([t.en, t.ar], `coach tip ${t.id}`);
      }
    }
  });

  it("tutorial steps, free play, nudges, the ending and the invite", () => {
    for (const step of TUTORIAL_STEPS) {
      expectShort(stepText(step), `step ${step.id}`);
      const idle = idleText(step);
      if (idle) expectShort(idle, `idle ${step.id}`);
      for (const pressed of [null, "x"]) {
        const n = nudgeCopy(step, step.target ? "knight" : null, pressed, oneWord);
        if (n) expectShort(n, `nudge ${step.id}`);
      }
    }
    expectShort(Object.values(TUTORIAL_LINES).flat(), "tutorial line");
    expectShort(inviteText("123"), "invite");
  });

  it("challenges: names, one-line blurbs, the goal and the intro", () => {
    for (const ch of [...CHALLENGES, ...TRIAL_CHALLENGES]) {
      for (const arabic of [false, true]) {
        const blurb = challengeBlurbIn(ch, arabic);
        expectShort([challengeNameIn(ch, arabic), blurb], ch.id);
        expect(sentences(blurb).length, `${ch.id}: one line`).toBeLessThanOrEqual(2);
      }
      expectShort(goalText(ch), `${ch.id} goal`);
    }
    expectShort(CHALLENGES_INTRO, "challenges intro");
  });

  it("sheets: New cards, each new thing's moment, and More on the road", () => {
    expectShort(NEW_CARDS_LEAD, "new cards lead");
    for (const line of Object.values(NEW_CARD_LINE)) {
      expectShort(line, "new card line");
      for (const l of line) expect(sentences(l), l).toHaveLength(1);
    }
    for (const w of Object.values(MOMENT_WORDS)) expectShort([...w.title, ...w.line], "moment");
    for (const f of FEATURES) expectShort([...FEATURE_LABEL[f], ...unlockGoal(f)], `road ${f}`);
  });
});
