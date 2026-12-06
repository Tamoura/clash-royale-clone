/**
 * Challenges: hand-made puzzles with a first win bonus. At the top, the
 * card trials: one battle per new card with its portrait, playable while
 * the card is still locked. Then the attack puzzles (S39): knock down a
 * tower, two, or the King, some with a card rule; each row shows its goal
 * as a picture and a few words. Then the defense puzzles: "keep your towers
 * standing", each goal a picture (three shields and a clock: 0:45). Every
 * list is easiest first (by stars), with a check once won.
 */
import type { AppCtx } from "../../app/ctx";
import { CHALLENGES, TRIAL_CHALLENGES, challengeStars, sortedByStars, type Challenge } from "../../game/challenges";
import { puzzlesByStars, type Puzzle } from "../../content/puzzles";
import { puzzlesSolved } from "../../meta/puzzleProgress";
import { playWithGold } from "../adventureWords";
import { aimIcon, aimText } from "../goalWords";
import { challengesDone } from "../../match/rewards";
import { challengeBlurbIn, challengeNameIn } from "../../render/challengeText";
import { makeCardCanvas } from "../cardFrame";
import { button } from "../components";
import { fmtNum, fmtTime } from "../i18n";
import { icon } from "../icons";
import { lockInfo } from "../newCards";
import { speakerButton } from "../readAloud";
import { mountSubscreen } from "./frame";
import "../styles/newcards.css";

/** The goal in words, for screen readers: [English, Arabic], e.g. "Keep all 3 towers standing for 0:45". */
export function goalText(ch: Pick<Challenge, "surviveFor">): [string, string] {
  return [
    `Keep all 3 towers standing for ${fmtTime(ch.surviveFor)}`,
    `حافظ على أبراجك الثلاثة صامدة لمدة ${fmtTime(ch.surviveFor)}`,
  ];
}

/** The defense puzzles' one-line intro: [English, Arabic]. */
export const CHALLENGES_INTRO: readonly [string, string] = [
  "Keep your towers standing until the clock ends.",
  "احمِ أبراجك حتى ينتهي الوقت.",
];

/** The attack puzzles' one-line intro (S39): [English, Arabic]. */
export const ATTACK_INTRO: readonly [string, string] = ["Break in and knock down towers!", "اقتحم وأسقط الأبراج!"];

/**
 * The goal as a picture: three shields (your three towers) and a clock
 * with the time to hold out, e.g. 0:40. The words are for screen readers.
 */
export function goalBadge(ctx: AppCtx, ch: Pick<Challenge, "surviveFor">): HTMLElement {
  const b = document.createElement("span");
  b.className = "v2-challenge-chip is-goal v2-goal-badge";
  b.setAttribute("role", "img");
  b.setAttribute("aria-label", ctx.tr(...goalText(ch)));
  const shields = document.createElement("span");
  shields.className = "v2-goal-badge__towers";
  shields.innerHTML = icon("shield") + icon("shield") + icon("shield");
  const clock = document.createElement("span");
  clock.className = "v2-goal-badge__clock";
  clock.innerHTML = icon("clock");
  const t = document.createElement("b");
  t.textContent = fmtTime(ch.surviveFor);
  clock.appendChild(t);
  b.append(shields, clock);
  return b;
}

function starsRow(ctx: AppCtx, n: 1 | 2 | 3): HTMLElement {
  const row = document.createElement("span");
  row.className = "v2-challenge-stars";
  row.setAttribute("role", "img");
  row.setAttribute(
    "aria-label",
    ctx.tr(`Difficulty: ${n} of 3`, `الصعوبة: ${fmtNum(n)} من ${fmtNum(3)}`),
  );
  for (let i = 1; i <= 3; i++) row.insertAdjacentHTML("beforeend", icon("star", i <= n ? "is-on" : "is-off"));
  return row;
}

function chip(cls: string, ic: "shield" | "check" | "lock" | "gift" | "cards", text: string): HTMLElement {
  const c = document.createElement("span");
  c.className = `v2-challenge-chip ${cls}`;
  c.innerHTML = icon(ic);
  const t = document.createElement("span");
  t.textContent = text;
  c.appendChild(t);
  return c;
}

/** One challenge row: badge (or the trial card's portrait), name, stars, chips, blurb, Play. */
function challengeRow(ctx: AppCtx, ch: Challenge, cleared: boolean): HTMLElement {
  const { tr } = ctx;
  const stars = challengeStars(ch);
  const row = document.createElement("article");
  row.className = "challenge-row v2-challenge" + (cleared ? " is-done" : "") + (ch.trial ? " is-trial" : "");
  row.dataset.id = ch.id;
  row.dataset.stars = String(stars);
  if (ch.trial) {
    const art = makeCardCanvas(ch.trial, { size: 96, pips: true });
    art.className = "v2-challenge-card";
    row.appendChild(art);
  } else {
    const badge = document.createElement("span");
    badge.className = "v2-challenge-badge";
    badge.innerHTML = icon(cleared ? "check" : "puzzle");
    row.appendChild(badge);
  }
  const info = document.createElement("div");
  info.className = "challenge-info";
  const head = document.createElement("div");
  head.className = "v2-challenge-head";
  const name = document.createElement("div");
  name.className = "challenge-name";
  const nameEn = challengeNameIn(ch, false);
  const nameAr = challengeNameIn(ch, true);
  name.textContent = tr(nameEn, nameAr);
  head.append(name, starsRow(ctx, stars));
  const chips = document.createElement("div");
  chips.className = "v2-challenge-chips";
  chips.appendChild(goalBadge(ctx, ch));
  if (cleared) chips.appendChild(chip("is-cleared", "check", tr("Won", "فزت")));
  if (ch.trial) {
    const lock = lockInfo(ch.trial, new Set(ctx.meta.profile.owned), ctx.meta.profile.trophies, tr);
    if (lock) chips.appendChild(chip(lock.findable ? "is-findable" : "is-locked", lock.findable ? "gift" : "lock", lock.text));
  }
  const blurb = document.createElement("div");
  blurb.className = "challenge-blurb";
  blurb.textContent = tr(challengeBlurbIn(ch, false), challengeBlurbIn(ch, true));
  // Read-aloud (S53): the name, the chips' words (the goal's picture has none) and the line.
  info.append(head, chips, withSpeaker(`challenge.${ch.id}`, blurb, () => [name, ...wordChips(chips), blurb]));
  row.appendChild(info);
  const play = button({
    variant: cleared ? "secondary" : "cta",
    icon: "play",
    label: cleared ? tr("Replay", "أعد اللعب") : tr(...playWithGold(ch.goldReward)),
    ariaLabel: cleared
      ? tr(`Replay challenge ${nameEn}`, `أعد تحدي ${nameAr}`)
      : tr(`Play challenge ${nameEn} for ${fmtNum(ch.goldReward)} gold`, `العب تحدي ${nameAr} مقابل ${fmtNum(ch.goldReward)} ذهب`),
    onClick: () => ctx.startChallenge(ch),
  });
  play.classList.add("challenge-play");
  row.appendChild(play);
  return row;
}

/** The chips that show words (each read on its own; the defense goal's tower-and-clock picture has none). */
function wordChips(chips: HTMLElement): HTMLElement[] {
  return Array.from(chips.children as HTMLCollectionOf<HTMLElement>).filter((c) => !c.classList.contains("v2-goal-badge"));
}

/** `line` with a read-aloud speaker at its end (or `line` alone while read-aloud is off). */
function withSpeaker(id: string, line: HTMLElement, read: () => readonly (Element | null)[]): HTMLElement {
  const say = speakerButton({ id, read });
  if (!say) return line;
  const row = document.createElement("div");
  row.className = "ra-line";
  row.append(line, say);
  return row;
}

/** An attack puzzle's goal as a picture and its words: a tower or a crown, "Knock down the left tower". */
export function puzzleGoalBadge(p: Puzzle): HTMLElement {
  const b = document.createElement("span");
  b.className = "v2-challenge-chip is-goal v2-puzzle-goal";
  b.insertAdjacentHTML("beforeend", icon(aimIcon(p.goal.aim)));
  const t = document.createElement("span");
  t.textContent = aimText(p.goal.aim);
  b.appendChild(t);
  return b;
}

/** One attack puzzle row: its goal's picture, name, stars, goal and rules, blurb, Play. */
function puzzleRow(ctx: AppCtx, p: Puzzle, solved: boolean): HTMLElement {
  const { tr } = ctx;
  const row = document.createElement("article");
  row.className = "challenge-row v2-challenge is-attack" + (solved ? " is-done" : "");
  row.dataset.id = p.id;
  row.dataset.stars = String(p.stars);
  const badge = document.createElement("span");
  badge.className = "v2-challenge-badge";
  badge.innerHTML = icon(solved ? "check" : aimIcon(p.goal.aim));
  row.appendChild(badge);
  const info = document.createElement("div");
  info.className = "challenge-info";
  const head = document.createElement("div");
  head.className = "v2-challenge-head";
  const name = document.createElement("div");
  name.className = "challenge-name";
  name.textContent = tr(p.name[0], p.name[1]);
  head.append(name, starsRow(ctx, p.stars));
  const chips = document.createElement("div");
  chips.className = "v2-challenge-chips";
  chips.appendChild(puzzleGoalBadge(p));
  const rules = p.goal.rules;
  if (rules?.maxPlays !== undefined) chips.appendChild(chip("is-rule", "cards", tr(`Cards: ${fmtNum(rules.maxPlays)}`, `البطاقات: ${fmtNum(rules.maxPlays)}`)));
  if (rules?.keepTowers) chips.appendChild(chip("is-rule", "shield", tr("Keep your towers standing", "أبقِ أبراجك قائمة")));
  if (solved) chips.appendChild(chip("is-cleared", "check", tr("Won", "فزت")));
  const blurb = document.createElement("div");
  blurb.className = "challenge-blurb";
  blurb.textContent = tr(p.blurb[0], p.blurb[1]);
  // Read-aloud (S53): the name, the goal and its rules in words, and the line.
  info.append(head, chips, withSpeaker(`puzzle.${p.id}`, blurb, () => [name, ...wordChips(chips), blurb]));
  row.appendChild(info);
  const play = button({
    variant: solved ? "secondary" : "cta",
    icon: "play",
    label: solved ? tr("Replay", "أعد اللعب") : tr(...playWithGold(p.goldReward)),
    ariaLabel: solved
      ? tr(`Replay puzzle ${p.name[0]}`, `أعد لغز ${p.name[1]}`)
      : tr(`Play puzzle ${p.name[0]} for ${fmtNum(p.goldReward)} gold`, `العب لغز ${p.name[1]} مقابل ${fmtNum(p.goldReward)} ذهب`),
    onClick: () => ctx.startPuzzle(p),
  });
  play.classList.add("challenge-play");
  row.appendChild(play);
  return row;
}

function hint(text: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "v2-hint";
  p.textContent = text;
  return p;
}

function sectionTitle(text: string): HTMLElement {
  const h = document.createElement("h3");
  h.className = "v2-challenge-section";
  h.textContent = text;
  return h;
}

export function openChallenges(ctx: AppCtx): void {
  const { tr } = ctx;
  const done = challengesDone();
  const solved = puzzlesSolved();
  mountSubscreen(ctx, {
    id: "challenges",
    title: tr("Challenges", "التحديات"),
    build: (body) => {
      // The card trials lead: try the new cards, locked or not.
      body.appendChild(sectionTitle(tr("Try the new cards", "جرّب البطاقات الجديدة")));
      const trials = document.createElement("div");
      trials.className = "v2-challenges v2-trials";
      for (const ch of TRIAL_CHALLENGES) trials.appendChild(challengeRow(ctx, ch, done.has(ch.id)));
      body.appendChild(trials);
      // The attack puzzles (S39): knock towers down.
      body.appendChild(sectionTitle(tr("Attack puzzles", "ألغاز الهجوم")));
      body.appendChild(hint(tr(...ATTACK_INTRO)));
      const attacks = document.createElement("div");
      attacks.className = "v2-challenges v2-attacks";
      for (const p of puzzlesByStars()) attacks.appendChild(puzzleRow(ctx, p, solved.has(p.id)));
      body.appendChild(attacks);
      // The defense puzzles: keep your towers standing.
      body.appendChild(sectionTitle(tr("Defense puzzles", "ألغاز الدفاع")));
      body.appendChild(hint(tr(...CHALLENGES_INTRO)));
      const list = document.createElement("div");
      list.className = "v2-challenges";
      // The guided tutorial battle is a challenge too, but not a listed one.
      const listed = sortedByStars(
        CHALLENGES.filter((ch) => ch.id !== "tutorial" && !(ch as { hidden?: boolean }).hidden),
      );
      for (const ch of listed) list.appendChild(challengeRow(ctx, ch, done.has(ch.id)));
      body.appendChild(list);
    },
  });
}
