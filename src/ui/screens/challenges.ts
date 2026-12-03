/**
 * Challenges: hand-made "keep your towers standing" puzzles with
 * a first win bonus. Easiest first (by stars); each row shows its goal as a
 * picture (three shields and a clock: 0:45), a one-line blurb, its stars
 * and a check once cleared. Above them, the
 * card trials: one battle per new card with its portrait, playable while
 * the card is still locked.
 */
import type { AppCtx } from "../../app/ctx";
import { CHALLENGES, TRIAL_CHALLENGES, challengeStars, sortedByStars, type Challenge } from "../../game/challenges";
import { challengesDone } from "../../match/rewards";
import { challengeBlurbIn, challengeNameIn } from "../../render/challengeText";
import { makeCardCanvas } from "../cardFrame";
import { button } from "../components";
import { fmtNum, fmtTime } from "../i18n";
import { icon } from "../icons";
import { lockInfo } from "../newCards";
import { mountSubscreen } from "./frame";
import "../styles/newcards.css";

/** The goal in words, for screen readers: [English, Arabic], e.g. "Keep all 3 towers standing for 0:45". */
export function goalText(ch: Pick<Challenge, "surviveFor">): [string, string] {
  return [
    `Keep all 3 towers standing for ${fmtTime(ch.surviveFor)}`,
    `حافظ على أبراجك الثلاثة صامدة لمدة ${fmtTime(ch.surviveFor)}`,
  ];
}

/** The list's one-line intro: [English, Arabic]. */
export const CHALLENGES_INTRO: readonly [string, string] = [
  "Keep your towers standing until the clock ends.",
  "احمِ أبراجك حتى ينتهي الوقت.",
];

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
    ctx.tr(`Difficulty: ${n} of 3 stars`, `الصعوبة: ${fmtNum(n)} من ${fmtNum(3)} نجوم`),
  );
  for (let i = 1; i <= 3; i++) row.insertAdjacentHTML("beforeend", icon("star", i <= n ? "is-on" : "is-off"));
  return row;
}

function chip(cls: string, ic: "shield" | "check" | "lock" | "chest", text: string): HTMLElement {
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
    if (lock) chips.appendChild(chip(lock.findable ? "is-findable" : "is-locked", lock.findable ? "chest" : "lock", lock.text));
  }
  const blurb = document.createElement("div");
  blurb.className = "challenge-blurb";
  blurb.textContent = tr(challengeBlurbIn(ch, false), challengeBlurbIn(ch, true));
  info.append(head, chips, blurb);
  row.appendChild(info);
  const play = button({
    variant: cleared ? "secondary" : "cta",
    icon: "play",
    label: cleared ? tr("Replay", "أعد اللعب") : tr(`Play · +${fmtNum(ch.goldReward)} gold`, `العب (+${fmtNum(ch.goldReward)} ذهب)`),
    ariaLabel: cleared
      ? tr(`Replay challenge ${nameEn}`, `أعد تحدي ${nameAr}`)
      : tr(`Play challenge ${nameEn} for ${fmtNum(ch.goldReward)} gold`, `العب تحدي ${nameAr} مقابل ${fmtNum(ch.goldReward)} ذهب`),
    onClick: () => ctx.startChallenge(ch),
  });
  play.classList.add("challenge-play");
  row.appendChild(play);
  return row;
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
  mountSubscreen(ctx, {
    id: "challenges",
    title: tr("Challenges", "التحديات"),
    build: (body) => {
      const intro = document.createElement("p");
      intro.className = "v2-hint";
      intro.textContent = tr(...CHALLENGES_INTRO);
      body.appendChild(intro);
      // The card trials lead: try the new cards, locked or not.
      body.appendChild(sectionTitle(tr("Try the new cards", "جرّب البطاقات الجديدة")));
      const trials = document.createElement("div");
      trials.className = "v2-challenges v2-trials";
      for (const ch of TRIAL_CHALLENGES) trials.appendChild(challengeRow(ctx, ch, done.has(ch.id)));
      body.appendChild(trials);
      body.appendChild(sectionTitle(tr("Puzzles", "الألغاز")));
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
