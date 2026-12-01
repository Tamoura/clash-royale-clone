/**
 * Tell the kid when auto difficulty moves, and ask before it goes softer.
 * After the solo ladder match that changed the auto tier, the result screen
 * shows one friendly banner: "The bot is getting smarter!" when it steps up.
 * A step down is never made silently: after two losses in a row the screen
 * asks "Want a friendlier opponent next time?" with two equal buttons, Yes
 * and Keep it, and then says what happens next. A tier the player picked
 * never moves, so it never shows either.
 *
 * installAutoDifficulty() (difficulty.ts) records the step or the offer for
 * the match (noteTierStep, noteFriendlierOffer) and installs the
 * result-screen slot, so main.ts needs no wiring of its own.
 */
import { registerResultExtra } from "../app/slots";
import type { BattleState } from "../game/battle";
import { ARABIC } from "../render3d/theme";
import { btnClass } from "../ui/components";
import { tr } from "../ui/i18n";
import { icon } from "../ui/icons";

export type TierStepDir = "up" | "down";

/** The banner's words, [English, Arabic], per direction. */
export const TIER_STEP_LINES: Record<TierStepDir, readonly [string, string]> = {
  up: ["The bot is getting smarter!", "الروبوت يزداد ذكاءً!"],
  down: ["The bot will go easier next time", "سيكون الروبوت أسهل في المرة القادمة"],
};

/** The banner's line in the current edition. */
export function tierBannerText(step: TierStepDir): string {
  const [en, ar] = TIER_STEP_LINES[step];
  return tr(en, ar);
}

/** The result-screen banner for a step (a rising arrow going up, a heart going down). */
export function tierBannerElement(step: TierStepDir): HTMLElement {
  const box = document.createElement("div");
  box.className = `ui-tier-banner ui-tier-banner--${step}`;
  box.dataset.step = step;
  box.setAttribute("role", "status");
  if (ARABIC) box.dir = "rtl";
  box.insertAdjacentHTML("beforeend", icon(step === "up" ? "upgrade" : "heart"));
  const text = document.createElement("p");
  text.className = "ui-tier-banner__text";
  text.textContent = tierBannerText(step);
  box.appendChild(text);
  return box;
}

/** Steps taken at the end of a match, by the match's battle (the result screen may be built twice). */
const steps = new WeakMap<BattleState, TierStepDir>();

/** Remember that the match on `battle` moved the auto tier. */
export function noteTierStep(battle: BattleState, step: TierStepDir | null): void {
  if (step) steps.set(battle, step);
  else steps.delete(battle);
}

/** The step the match on `battle` took, if any. */
export function tierStepFor(battle: BattleState): TierStepDir | null {
  return steps.get(battle) ?? null;
}

// ---- "Want a friendlier opponent next time?" -----------------------------------

/** The question and its answers' words, [English, Arabic]. */
export const FRIENDLIER_LINES = {
  ask: ["Want a friendlier opponent next time?", "هل تريد خصمًا ألطف في المرة القادمة؟"],
  yes: ["Yes", "نعم"],
  keep: ["Keep it", "أبقِه كما هو"],
  saidYes: ["OK! A friendlier opponent next time.", "حسنًا! خصم ألطف في المرة القادمة."],
  saidKeep: ["OK! The same opponent next time.", "حسنًا! الخصم نفسه في المرة القادمة."],
} as const satisfies Record<string, readonly [string, string]>;

type Answer = "yes" | "keep";

/** One of the question's lines in the current edition. */
export function friendlierText(key: keyof typeof FRIENDLIER_LINES): string {
  const [en, ar] = FRIENDLIER_LINES[key];
  return tr(en, ar);
}

interface Offer {
  answer: Answer | null;
  /** Saves the answer (once). */
  decide: (yes: boolean) => void;
}

/** Offers made at the end of a match, by the match's battle. */
const offers = new WeakMap<BattleState, Offer>();

/**
 * Remember that the match on `battle` offers a friendlier opponent (null:
 * it does not). `decide` saves the answer; it runs at most once.
 */
export function noteFriendlierOffer(battle: BattleState, offer: unknown, decide: (yes: boolean) => void): void {
  if (offer) offers.set(battle, { answer: null, decide });
  else offers.delete(battle);
}

/** The match on `battle` asks the question (answered or not). */
export function friendlierOfferFor(battle: BattleState): { answer: Answer | null } | null {
  const o = offers.get(battle);
  return o ? { answer: o.answer } : null;
}

/**
 * The question on the result screen: the line and two buttons of the same
 * size, then (once answered, or when the screen is built again) what
 * happens next. Nothing here counts down or hurries.
 */
export function friendlierOfferElement(battle: BattleState): HTMLElement | null {
  const offer = offers.get(battle);
  if (!offer) return null;
  const box = document.createElement("div");
  box.className = "ui-tier-banner ui-tier-banner--ask";
  box.setAttribute("role", "group");
  if (ARABIC) box.dir = "rtl";
  const said = (a: Answer): void => {
    box.replaceChildren();
    box.className = "ui-tier-banner ui-tier-banner--down";
    box.dataset.answer = a;
    box.setAttribute("role", "status");
    box.insertAdjacentHTML("beforeend", icon(a === "yes" ? "heart" : "check"));
    const text = document.createElement("p");
    text.className = "ui-tier-banner__text";
    text.textContent = friendlierText(a === "yes" ? "saidYes" : "saidKeep");
    box.appendChild(text);
  };
  if (offer.answer) {
    said(offer.answer);
    return box;
  }
  box.insertAdjacentHTML("beforeend", icon("heart"));
  const text = document.createElement("p");
  text.className = "ui-tier-banner__text";
  text.textContent = friendlierText("ask");
  box.appendChild(text);
  box.setAttribute("aria-label", text.textContent);
  const row = document.createElement("div");
  row.className = "ui-tier-ask";
  const choice = (a: Answer): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `${btnClass("secondary", "md")} ui-tier-ask__btn`;
    b.dataset.answer = a;
    const label = document.createElement("span");
    label.className = "ui-btn__label";
    label.textContent = friendlierText(a);
    b.appendChild(label);
    b.addEventListener("click", () => {
      if (offer.answer) return;
      offer.answer = a;
      offer.decide(a === "yes");
      said(a);
    });
    return b;
  };
  row.append(choice("yes"), choice("keep"));
  box.appendChild(row);
  return box;
}

/** Show the banner, or the question, on the result screen of a match that called for one. */
export function installTierBanner(): () => void {
  return registerResultExtra((s) => {
    const ask = friendlierOfferElement(s.battle);
    if (ask) return ask;
    const step = tierStepFor(s.battle);
    return step ? tierBannerElement(step) : null;
  });
}
