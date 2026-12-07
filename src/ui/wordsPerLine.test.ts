/**
 * Few words per line: coach tips, tutorial steps, challenges and the
 * sheets a young player meets keep every sentence to eight words or fewer,
 * in both languages (ui/wordCount.ts). A card name counts as one word.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHALLENGES, TRIAL_CHALLENGES } from "../game/challenges";
import type { CardId } from "../game/cards";
import { TUTORIAL_STEPS } from "../game/tutorial";
import { BASIC_TIPS, chooseCoachTip } from "../match/coachTips";
import { FEATURES, FEATURE_LABEL } from "../meta/unlocks";
import { challengeBlurbIn, challengeNameIn } from "../render/challengeText";
import { NEW_CARDS_LEAD, NEW_CARD_LINE } from "./newCards";
import { MOMENT_WORDS } from "./unlockMoments";
import { WORDS_PER_LINE, longestSentence, sentences, wordCount } from "./wordCount";
import type { FailReason } from "../net/session";

vi.mock("./cardFrame", () => ({ makeCardCanvas: () => ({}) }));

const { TUTORIAL_LINES, idleText, inviteText, nudgeCopy, stepHint, stepText } = await import("./tutorialOverlay");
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
      const hint = stepHint(step);
      if (hint) expectShort(hint, `hint ${step.id}`);
      for (const pressed of [null, "x"]) {
        for (const picked of [false, true]) {
          const n = nudgeCopy(step, step.target ? "knight" : null, pressed, oneWord, picked);
          if (n) expectShort(n, `nudge ${step.id}`);
        }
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

  it("sheets: What's new and Welcome back", async () => {
    const { NEWS, SHEET_WORDS } = await import("./whatsNew");
    for (const u of NEWS) for (const i of u.items) expectShort([...i.title, ...(i.line ?? [])], `what's new ${u.id} ${i.pic}`);
    for (const [k, w] of Object.entries(SHEET_WORDS)) expectShort(w, `welcome ${k}`);
  });
});

/** Every refusal the Play a friend screen can explain (the compiler checks the list is whole). */
const FAIL_REASONS = Object.keys({
  "bad-message": 1,
  "update-required": 1,
  "no-such-room": 1,
  "room-full": 1,
  expired: 1,
  "rate-limited": 1,
  "server-restart": 1,
  "resume-failed": 1,
  "quick-disabled": 1,
  "not-now": 1,
  "room-closed": 1,
  "friend-update": 1,
  unreachable: 1,
} satisfies Record<FailReason, 1>) as FailReason[];

describe("eight words or fewer on the Play a friend screen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** The lobby's module in one edition (the edition is read from storage when it loads). */
  async function lobbyIn(edition: "normal" | "arabic"): Promise<typeof import("./screens/lobby")> {
    const store = new Map<string, string>([["cr-clone-arena-theme", edition]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.resetModules();
    return import("./screens/lobby");
  }

  for (const edition of ["normal", "arabic"] as const) {
    it(`refusals, the door and the waits (${edition})`, async () => {
      const lobby = await lobbyIn(edition);
      for (const reason of FAIL_REASONS) for (const flow of ["create", "join"] as const) expectShort([lobby.failText(reason, flow)], `refusal ${reason}`);
      // A nickname (each is three words: adjective, animal, number).
      const guest = { nick: 9999, crest: 0 };
      expectShort([lobby.knockQuestion(null), lobby.knockQuestion(guest), lobby.seenAsLine(9999)], "the door");
      const views = [
        { t: "connecting" },
        { t: "knocking" },
        { t: "asked", code: "LION123", id: 1, guest },
        { t: "waiting", code: "LION123" },
        { t: "waiting", code: "LION123", after: "letting-in" },
        { t: "waiting", code: "LION123", after: "not-now" },
        { t: "waiting", code: "LION123", after: "left" },
        { t: "waiting", code: "LION123", after: "older" },
      ] as const;
      for (const v of views) expectShort([lobby.waitLine(v)], `wait ${v.t}`);
    });
  }
});
