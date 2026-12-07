import { describe, expect, it } from "vitest";
import { CHALLENGES, TRIAL_CHALLENGES } from "../game/challenges";
import { TUTORIAL_CHALLENGE } from "../game/challenges";
import { WORDS_PER_LINE, longestSentence } from "../ui/wordCount";
import { challengeBlurb, challengeBlurbIn, challengeName, challengeNameIn } from "./challengeText";

const ALL = [...CHALLENGES, ...TRIAL_CHALLENGES, TUTORIAL_CHALLENGE];

/** Old card and challenge names the screens must not show. */
const OLD_EN = /P\.?E\.?K\.?K\.?A|Hog Rider|Hog Rush|Mega Knight|Mega Drop|Minions|Skeleton Arm(y|ies)|Bridge Spam|elixir/i;
// Round 10: a real historical corps and title are not card names any more.
const OLD_AR = /ميليشيا|إكسير|تعاويذ|تعويذ|الكشّافة|إنكشاري|المماليك|مملوك/;

describe("challenge text on screen", () => {
  it("never shows a replaced name, in either edition", () => {
    for (const ch of ALL) {
      expect(`${challengeNameIn(ch, false)} ${challengeBlurbIn(ch, false)}`, ch.id).not.toMatch(OLD_EN);
      expect(`${challengeNameIn(ch, true)} ${challengeBlurbIn(ch, true)}`, ch.id).not.toMatch(OLD_AR);
    }
  });

  it("renames by challenge id, and the ids (stored in saves) stay", () => {
    const byId = (id: string) => ALL.find((c) => c.id === id)!;
    expect(challengeNameIn(byId("hog-rush"), false)).toBe("Boar Rush");
    expect(challengeNameIn(byId("mega-drop"), false)).toBe("Thunder Drop");
    expect(challengeNameIn(byId("bridge-spam"), false)).toBe("Bridge Rush");
    expect(challengeNameIn(byId("skeleton-storm"), true)).toBe("عاصفة المشاة");
    expect(challengeBlurbIn(byId("bridge-spam"), false)).toContain("Boar Rider and Little Steel Guard");
    expect(challengeBlurbIn(byId("little-ones"), true)).toMatch(/^مشاة /);
    // The sim's data is untouched: the overrides live in this layer only.
    expect(byId("hog-rush").name).toBe("Hog Rush");
  });

  // Changed on purpose (fewer words on every screen): the goal moved out of
  // the blurb into the picture badge (three shields and a clock), so the
  // blurb no longer repeats it and fits on one short line.
  it("no blurb repeats the goal; the goal badge shows the sim's seconds instead", () => {
    for (const ch of ALL) {
      if (ch.id === "tutorial") continue;
      // The sim's own blurb still ends with the goal: that is where the badge reads it from.
      expect(ch.blurb, ch.id).toMatch(/for \d:\d\d!$/);
      expect(challengeBlurbIn(ch, false), ch.id).not.toMatch(/towers standing|\d:\d\d/);
      expect(challengeBlurbIn(ch, true), ch.id).not.toMatch(/صامدة|[٠-٩]:[٠-٩]/);
      for (const arabic of [false, true]) {
        expect(longestSentence(challengeBlurbIn(ch, arabic)), `${ch.id} ${arabic}`).toBeLessThanOrEqual(WORDS_PER_LINE);
      }
    }
  });

  it("names the deck with the Golden Age deck word (تشكيلة), never مجموعتك", () => {
    for (const ch of ALL) {
      const ar = `${challengeNameIn(ch, true)} ${challengeBlurbIn(ch, true)}`;
      expect(ar, ch.id).not.toMatch(/مجموعت|المجموعة/);
      if (/\bdeck\b/i.test(challengeBlurbIn(ch, false))) expect(ar, ch.id).toContain("تشكيلت");
    }
  });

  it("the edition-bound helpers read the Golden Age text in Node", () => {
    expect(challengeName(CHALLENGES[0])).toBe(challengeNameIn(CHALLENGES[0], true));
    expect(challengeBlurb(CHALLENGES[0])).toBe(challengeBlurbIn(CHALLENGES[0], true));
  });
});
