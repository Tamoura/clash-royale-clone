/**
 * The guided first battle, on screen: a coach bubble, a dim mask with a
 * cut-out around the thing to touch, and an animated hand that drags the
 * right card to the glowing tile. The lesson itself (steps, holds,
 * progress) is the pure machine in src/game/tutorial.ts; this module
 * starts the battle, feeds the machine and draws what it says.
 */
import "./styles/tutorial.css";
import type { AppCtx } from "../app/ctx";
import { on, registerSimHold } from "../app/hooks";
import { RIVER_Y } from "../game/arena";
import type { BattleState } from "../game/battle";
import type { CardId } from "../game/cards";
import {
  TUTORIAL_STEP_COUNT,
  Tutorial,
  canPlay,
  markTutorialDone,
  markTutorialPaid,
  tutorialPaid,
  prepareTutorialBattle,
  tutorialChallenge,
  type TutorialStep,
  type TutorialTarget,
} from "../game/tutorial";
import { cleanCode, handleJoinLink } from "../match/online";
import { onlineAllowed } from "../app/grownUps";
import { applyMatchResult } from "../match/rewards";
import { getPhase } from "./banner";
import { button, confirm, sheet } from "./components";
import { tr } from "./i18n";
import { icon } from "./icons";
import { reducedMotion } from "./prefs";
import { LineVoice, speakerButton, stopReading } from "./readAloud";
import { roomCodeText } from "./roomCode";
import { cardDisplayName } from "../render/cardNames";
import { ARABIC } from "../render3d/theme";
import { BLOW_MS, MOMENT_MS } from "../render3d/celebration";
import { TEACH_LINES, teachIdleText, teachNudgeCopy, teachStepHint, teachStepText } from "./teachWords";

/** The latest the ending comes after the finish: once the moment on the field is over (S16). */
const TUTORIAL_ENDING_LATEST_MS = BLOW_MS + MOMENT_MS + 250;

export { tutorialDone } from "../game/tutorial";

const SVG_NS = "http://www.w3.org/2000/svg";

/** An original cartoon glove; the fingertip sits at HAND_TIP in its viewBox. */
export const HAND_SVG =
  `<svg viewBox="0 0 64 72" aria-hidden="true" focusable="false">` +
  `<g stroke="#1a1030" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
  `<path fill="#ffffff" d="M20 36V10a6 6 0 0 1 12 0v26z"/>` +
  `<path fill="#ffffff" d="M14 42c0-5 3-8 7-8h22c5 0 8 3 8 8v9c0 9-7 15-16 15h-6c-8 0-15-6-15-15z"/>` +
  `<path fill="#dfe7f2" stroke="none" d="M17 52c2 7 7 11 14 11h4c6 0 11-4 13-10-4 4-9 5-15 5s-12-2-16-6z"/>` +
  `<path fill="none" d="M33 34v8M41 34v8"/>` +
  `<path fill="#ffffff" d="M15 45c-5-1-8 1-8 5s3 6 8 6"/>` +
  `<rect class="tut-hand-cuff" x="17" y="63" width="30" height="8" rx="3"/>` +
  `</g></svg>`;
const HAND_VIEW = { w: 64, h: 72 };
const HAND_TIP = { x: 26, y: 5 };
const HAND_PX = 58;

interface View {
  key: string;
  holding: boolean;
  /** How the glove shows this lesson (stepGesture), and whether its card is already picked. */
  gesture: "tap" | "drag";
  picked: boolean;
  /** Mask cut-outs: card/anchor rectangles and the target tile. */
  rects: DOMRect[];
  tile: { x: number; y: number; r: number } | null;
  card: DOMRect | null;
  cardId: string | null;
  anchor: DOMRect | null;
}

interface Session {
  ctx: AppCtx;
  machine: Tutorial;
  battle: BattleState | null;
  /** The skip/retry dialog is open: keep the battle frozen. */
  modal: boolean;
  ended: "won" | "lost" | null;
  /** The ending's timer after the finish, and the ending itself (resultShown may bring it sooner). */
  endTimer?: number;
  endNow?: () => void;
  root: HTMLElement;
  mask: SVGSVGElement;
  maskPath: SVGPathElement;
  ringPath: SVGPathElement;
  trail: SVGPathElement;
  tileGlow: HTMLElement;
  hand: HTMLElement;
  ghost: HTMLElement;
  /** The target card's name on a tinted chip above it. */
  chip: HTMLElement;
  coach: HTMLElement;
  coachText: HTMLElement;
  coachHint: HTMLElement;
  dots: HTMLElement;
  /** The bubble's top row: the step dots and the Skip link. */
  skipSlot: HTMLElement;
  /** Read-aloud (S53): the coach's words read as they change, with Auto. */
  voice: LineVoice;
  actions: HTMLElement;
  /** Clicks on the overlay are ignored until this time (performance.now ms). */
  swallowUntil: number;
  /** The last pointerdown anywhere, and whether that pointer is still down. */
  pointerDownAt: number;
  pointerIsDown: boolean;
  /** A step advanced while the pointer was down: guard 350 ms past its release too. */
  swallowAfterUp: boolean;
  /** A step advanced under a finger and its new layout is not drawn yet. */
  guardArmed: boolean;
  viewKey: string;
  textKey: string;
  anims: Animation[];
  /** The coach's answer to a wrong press (see pressNudge). */
  nudge: NudgeState;
  /** Presses on the dimmed area during this battle (a dev/test aid). */
  nudges: number;
  offs: (() => void)[];
  /**
   * Teach a grown-up (S42): the same guided battle with the coach's lines
   * for the child as the teacher, kept apart from the child's own lesson
   * (nothing saved, nothing paid); `done` runs when it ends.
   */
  guide: { done: () => void } | null;
}

let session: Session | null = null;

// ---- Geometry -----------------------------------------------------------------

/** A rounded-rectangle sub-path (for the mask's even-odd cut-outs). */
function roundRect(r: DOMRect, pad: number, rad: number): string {
  const x = r.left - pad;
  const y = r.top - pad;
  const w = r.width + pad * 2;
  const h = r.height + pad * 2;
  const k = Math.min(rad, w / 2, h / 2);
  return (
    `M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h - k}` +
    `A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}` +
    `V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`
  );
}

function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
}

const cardButton = (id: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`#hud button.card[data-card="${id}"]`);

/** The HUD element a callout points at (data-tut hooks set by the HUD first). */
function anchorElement(anchor: TutorialStep["anchor"]): HTMLElement | null {
  const sel =
    anchor === "elixir"
      ? ['#hud [data-tut="elixir"]', "#hud .elixir-row", "#hud .elixir-bar"]
      : ['#hud [data-tut="ability"]', "#hud .hud-ability"];
  for (const s of sel) {
    const el = document.querySelector<HTMLElement>(s);
    // Rendered with a size (offsetParent is null for the wide layout's
    // position: fixed controls, which are on screen all the same).
    if (el && !el.hidden && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0) return el;
  }
  return null;
}

// ---- Wrong presses -------------------------------------------------------------

/**
 * How long the coach's nudge line stays up before the step's own line
 * returns: long enough for a 6-8 year old to read its eight or so words.
 */
export const NUDGE_MS = 5000;
/** A press this soon after the last nudge is part of the same burst: no second wiggle. */
export const NUDGE_BURST_MS = 300;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The card whose box holds (x, y), if any. */
export function cardAt(cards: readonly { id: string; rect: Box }[], x: number, y: number): string | null {
  for (const c of cards) {
    const r = c.rect;
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return c.id;
  }
  return null;
}

/**
 * What the coach says when the kid presses the dimmed screen during a
 * lesson: a card that is not the lesson's (`pressed`), or anywhere else
 * (null). The line names the card to use, in the edition's own card names
 * (`name`). Null when there is nothing to point at.
 */
export function nudgeCopy(
  step: Pick<TutorialStep, "anchor">,
  target: CardId | null,
  pressed: string | null,
  name: (id: CardId) => string,
  picked = false,
): [string, string] | null {
  if (target) {
    const n = name(target);
    if (pressed === target) return null;
    if (pressed) return [`Not that one. Use the glowing ${n} card!`, `ليست هذه. استخدم بطاقة ${n} المضيئة!`];
    // Tap first (S30): the card, then the spot. With the card already
    // picked, only the spot is left to tap.
    return picked
      ? ["Now tap the glowing spot!", "الآن اضغط على البقعة المضيئة!"]
      : [`Tap the glowing ${n} card, then the spot!`, `اضغط على بطاقة ${n} المضيئة، ثم على البقعة!`];
  }
  if (step.anchor === "ability") {
    return pressed
      ? ["Not a card this time. Tap your glowing King power!", "ليست بطاقة هذه المرة. اضغط قوة ملكك المضيئة!"]
      : ["Tap your glowing King power!", "اضغط قوة ملكك المضيئة!"];
  }
  return null;
}

/** The coach's nudge, apart from the DOM (each session holds one). */
export interface NudgeState {
  /** The line the coach says instead of the step's own, until `until` (performance.now ms). */
  text: [string, string] | null;
  until: number;
  /** The pointer whose press started the nudge, while it is still down. */
  pointer: number | null;
  /**
   * The browser took that pointer over (a touch it cancelled, pointercancel):
   * no pointerup will come, so the drop is the moment the touch ends.
   */
  lost: boolean;
}

export function newNudge(): NudgeState {
  return { text: null, until: 0, pointer: null, lost: false };
}

/**
 * Show `copy` from `now` for NUDGE_MS. True when this is a fresh nudge (the
 * target wiggles and the glove's drag replays), false inside a burst of
 * presses, which only keeps the line up.
 */
export function sayNudge(st: NudgeState, copy: [string, string], now: number): boolean {
  const fresh = now >= st.until - NUDGE_MS + NUDGE_BURST_MS;
  st.text = copy;
  st.until = now + NUDGE_MS;
  return fresh;
}

/** The nudge line to show now, or null for the step's own line. */
export function nudgeLine(st: NudgeState, holding: boolean, now: number): [string, string] | null {
  return holding && st.text !== null && now < st.until ? st.text : null;
}

/** A new step ends any nudge (its line belonged to the old one). */
export function clearNudge(st: NudgeState): void {
  st.text = null;
  st.until = 0;
  st.pointer = null;
  st.lost = false;
}

/**
 * What a press on the overlay does. A callout's tap continues it. During a
 * lesson, a press on the dimmed area (a card that is not the lesson's, or
 * anywhere else) gets a nudge, never silence, and never plays anything.
 * Presses on the Skip link, before the battle or after its end do nothing.
 */
export function overlayPress(o: { live: boolean; onSkip: boolean; tapStep: boolean; onDim: boolean }): "none" | "continue" | "nudge" {
  if (!o.live || o.onSkip) return "none";
  if (o.tapStep) return "continue";
  return o.onDim ? "nudge" : "none";
}

/**
 * The kid pressed the dimmed screen during a lesson; `pressed` is the card
 * under the finger, or null. Starts the coach's nudge for the step the
 * machine is on. It never feeds the machine, so the step, and the clock
 * it holds, stay exactly as they were. Null when there is nothing to point
 * at; otherwise whether the nudge is fresh, and the lesson's card.
 */
export function pressNudge(
  st: NudgeState,
  machine: Pick<Tutorial, "current">,
  b: BattleState,
  pressed: string | null,
  now: number,
  name: (id: CardId) => string,
  picked = false,
  words: typeof nudgeCopy = nudgeCopy,
): { fresh: boolean; target: CardId | null } | null {
  const step = machine.current;
  if (!step) return null;
  const target = step.target?.(b)?.cardId ?? null;
  const copy = words(step, target, pressed, name, picked);
  if (!copy) return null;
  return { fresh: sayNudge(st, copy, now), target };
}

/**
 * The finger that started a nudge lifted (a slow, wrong drag ends here):
 * say it again, so the drop gets an answer too. Null when there is nothing
 * to repeat (another finger, or the step moved on); otherwise whether the
 * repeat is fresh (a quick tap's release is part of its own burst).
 */
export function releaseNudge(st: NudgeState, pointer: number, now: number): boolean | null {
  if (st.pointer === null || st.pointer !== pointer) return null;
  st.pointer = null;
  st.lost = false;
  return st.text ? sayNudge(st, st.text, now) : null;
}

/**
 * The browser cancelled a pointer (pointercancel). A touch that started a
 * nudge is still on the glass, only taken over by the browser, and no
 * pointerup will follow: its drop is answered when the touch ends
 * (touchEndNudge), not now, in the middle of the drag. A mouse or pen
 * cancel ends the press like a release.
 */
export function cancelNudge(st: NudgeState, pointer: number, pointerType: string, now: number): boolean | null {
  if (st.pointer === null || st.pointer !== pointer) return null;
  if (pointerType === "touch") {
    st.lost = true;
    return null;
  }
  return releaseNudge(st, pointer, now);
}

/**
 * Every finger is off the glass (touchend with no touches left). A nudge
 * whose touch the browser had taken over gets its drop's answer now. Null
 * when there is none (its pointerup already answered, or nothing was lost).
 */
export function touchEndNudge(st: NudgeState, now: number): boolean | null {
  if (!st.lost || st.pointer === null) return null;
  return releaseNudge(st, st.pointer, now);
}

/** The tile's screen position and a radius of about one tile. */
function tileOnScreen(ctx: AppCtx, t: TutorialTarget): { x: number; y: number; r: number } {
  const p = ctx.scene.arenaToClient(t.x, t.y);
  const q = ctx.scene.arenaToClient(t.x + 1.25, t.y);
  return { x: p.x, y: p.y, r: Math.max(26, Math.hypot(q.x - p.x, q.y - p.y)) };
}

/**
 * Should the sim and the pointer mask hold right now? The machine decides,
 * but only while the thing the player must touch can be found on screen.
 * If the HUD changes and the card or anchor is missing, fail open: no hold
 * and no mask, so the lesson can never soft-lock the player.
 */
function effectiveHold(s: Session, b: BattleState): boolean {
  if (!s.machine.holds(b)) return false;
  const step = s.machine.current;
  if (!step) return false;
  const target = step.target?.(b) ?? null;
  if (target) return canPlay(b, target.cardId) && cardButton(target.cardId) !== null;
  const tap = step.tapToContinue || (step.id === "king" && b.player.ability === null);
  if (step.anchor && !tap) return anchorElement(step.anchor) !== null;
  return true;
}

// ---- Building the overlay ------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  parent?.appendChild(n);
  return n;
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, cls: string, parent: Element): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG_NS, tag);
  n.setAttribute("class", cls);
  parent.appendChild(n);
  return n;
}

function buildOverlay(): Pick<
  Session,
  | "root"
  | "mask"
  | "maskPath"
  | "ringPath"
  | "trail"
  | "tileGlow"
  | "hand"
  | "ghost"
  | "chip"
  | "coach"
  | "coachText"
  | "coachHint"
  | "dots"
  | "skipSlot"
  | "actions"
> {
  const root = el("div", "tut");
  root.hidden = true;
  const mask = svgEl("svg", "tut-mask", root);
  const maskPath = svgEl("path", "tut-mask-fill", mask);
  maskPath.setAttribute("fill-rule", "evenodd");
  const ringPath = svgEl("path", "tut-ring", mask);
  const trail = svgEl("path", "tut-trail", mask);
  const tileGlow = el("div", "tut-tile", root);
  const ghost = el("div", "tut-ghost", root);
  const chip = el("div", "tut-chip", root);
  chip.hidden = true;
  chip.setAttribute("aria-hidden", "true");
  const hand = el("div", "tut-hand", root);
  hand.innerHTML = HAND_SVG;
  hand.style.width = `${HAND_PX}px`;

  const coach = el("div", "tut-coach", root);
  // The game canvas stays LTR, but the bubble reads in the edition's direction.
  coach.dir = ARABIC ? "rtl" : "ltr";
  coach.setAttribute("role", "status");
  coach.setAttribute("aria-live", "polite");
  const avatar = el("div", "tut-coach-avatar", coach);
  avatar.innerHTML = icon("crown");
  const body = el("div", "tut-coach-body", coach);
  // Top row: progress dots, and 'Skip tutorial' on the bubble's top edge,
  // as far from the HUD's KING / Next / emote row as the bubble allows.
  const head = el("div", "tut-coach-head", body);
  const dots = el("div", "tut-dots", head);
  dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < TUTORIAL_STEP_COUNT; i++) el("i", "", dots);
  // Read-aloud (S53): the coach's speaker, beside the dots (only when a grown-up turned it on).
  const say = speakerButton({ id: "tutorial.coach", read: () => [coachText, coachHint], className: "tut-say" });
  if (say) head.appendChild(say);
  const skipSlot = el("div", "tut-skip-slot", head);
  const coachText = el("p", "tut-coach-text", body);
  const coachHint = el("div", "tut-coach-hint", body);
  const actions = el("div", "tut-actions", body);
  document.body.appendChild(root);
  return { root, mask, maskPath, ringPath, trail, tileGlow, hand, ghost, chip, coach, coachText, coachHint, dots, skipSlot, actions };
}

export function skipLink(s: Session): HTMLButtonElement {
  const b = el("button", "tut-skip");
  b.type = "button";
  b.textContent = s.guide ? tr(...TEACH_LINES.stop) : tr("Skip tutorial", "تخطَّ الشرح");
  // A finger's click counts only when that finger went down on this link
  // (round 10): the coach is drawn afresh as it moves, and a tap that
  // played the lesson's card could end on it once it had moved under the
  // finger (the Golden Age at 320 x 640 with the biggest text). A keyboard
  // press (no pointer: detail 0) always counts.
  let pressed = false;
  b.addEventListener("pointerdown", () => {
    pressed = true;
  });
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const byPointer = ev.detail > 0;
    if (byPointer && !pressed) return;
    pressed = false;
    void askSkip(s);
  });
  return b;
}

async function askSkip(s: Session): Promise<void> {
  if (s.modal) return;
  s.modal = true;
  // 'Keep learning' is the big yellow button and Esc / a backdrop tap mean
  // keep learning too: skipping takes a deliberate tap on the plain one.
  const answer = confirm(
    s.guide
      ? {
          title: tr(...TEACH_LINES.stopTitle),
          body: tr(...TEACH_LINES.stopBody),
          okLabel: tr(...TEACH_LINES.stopOk),
          cancelLabel: tr(...TEACH_LINES.keep),
          emphasis: "cancel",
        }
      : {
          title: tr("Skip the tutorial?", "تخطّي الشرح؟"),
          body: tr(...TUTORIAL_LINES.skipBody),
          okLabel: tr("Skip", "تخطَّ"),
          cancelLabel: tr("Keep learning", "أكمل التعلّم"),
          emphasis: "cancel",
        },
  );
  // The dialog mounts on <body>: mirror it for Arabic.
  const modals = document.querySelectorAll<HTMLElement>("body > .ui-modal");
  if (ARABIC && modals.length) modals[modals.length - 1].dir = "rtl";
  const ok = await answer;
  s.modal = false;
  if (ok && session === s) finish(s);
}

/** Done (won or skipped): never again, straight to Home. */
function finish(s: Session): void {
  s.machine.skip();
  if (s.guide) {
    // Teach a grown-up: the child's own lesson and game are untouched.
    const done = s.guide.done;
    stopTutorial();
    const shown = document.getElementById("overlay");
    if (shown) {
      shown.classList.remove("show");
      shown.replaceChildren();
      delete shown.dataset.kind;
    }
    done();
    return;
  }
  markTutorialDone();
  const ctx = s.ctx;
  const won = s.ended === "won";
  stopTutorial();
  // The HUD only clears its result panel on its next battle frame; Home
  // shows before that, so clear it here the way the HUD does.
  const result = document.getElementById("overlay");
  if (result) {
    result.classList.remove("show");
    result.replaceChildren();
    delete result.dataset.kind;
  }
  if (won) {
    try {
      // Ask Home to draw the eye to the gift just earned.
      sessionStorage.setItem("cr-clone-pulse-chest", "1");
    } catch {
      // storage blocked: no pulse
    }
  }
  ctx.openHome();
  // A friend's ?join= invite waited for the lesson: join now.
  if (inviteCode()) handleJoinLink(ctx);
}

// ---- Invite links -----------------------------------------------------------------

/** The friend's room code in this page's ?join=, if any (and well-formed). */
function inviteCode(): string | null {
  try {
    const raw = new URLSearchParams(location.search).get("join");
    return raw === null ? null : cleanCode(raw);
  } catch {
    return null;
  }
}

/** The invite sheet was answered on this page (Learn first keeps ?join for later). */
let inviteAnswered = false;

/**
 * A first-time player opened a friend's invite: offer to join right away
 * (the lesson waits for the next visit) or learn first and join after.
 * Dismissing the sheet means Learn first.
 */
function offerInvite(ctx: AppCtx, code: string): void {
  inviteAnswered = true;
  // Home behind the sheet: the arena holds still while the kid decides.
  ctx.openHome();
  const content = document.createElement("div");
  content.className = "tut-invite";
  const art = document.createElement("div");
  art.className = "tut-invite-art";
  art.innerHTML = icon("users");
  const text = document.createElement("p");
  text.className = "tut-invite-text";
  text.textContent = tr(...inviteText(code));
  const actions = document.createElement("div");
  actions.className = "tut-invite-actions";
  let picked: "join" | "learn" | null = null;
  const pick = (choice: "join" | "learn"): void => {
    if (picked) return;
    picked = choice;
    sheetRef.close();
  };
  const join = button({ variant: "cta", size: "lg", icon: "play", label: tr("Join now", "انضم الآن"), onClick: () => pick("join") });
  join.classList.add("tut-invite-join");
  const learn = button({ variant: "secondary", size: "lg", icon: "book", label: tr("Learn first", "تعلّم أولًا"), onClick: () => pick("learn") });
  learn.classList.add("tut-invite-learn");
  actions.append(join, learn);
  content.append(art, text, actions);
  // A plain kit sheet styled like the menus' sheets (frame.ts openSheet,
  // which this module cannot import without a cycle through frame.ts).
  const sheetRef = sheet({
    title: tr("Your friend is waiting!", "صديقك بانتظارك!"),
    content,
    onClose: () => {
      if (picked === "join") {
        // The lesson is not marked done: it runs on the next visit.
        stopTutorial();
        ctx.openHome();
        handleJoinLink(ctx);
      } else {
        runTutorial(ctx);
      }
    },
  });
  sheetRef.el.classList.add("v2-sheet", "tut-invite-sheet");
  sheetRef.el.classList.toggle("v2-calm", reducedMotion());
  if (ARABIC) sheetRef.el.dir = "rtl";
}

// ---- Per-frame drawing ---------------------------------------------------------

function computeView(s: Session, b: BattleState, step: TutorialStep): View {
  const holding = effectiveHold(s, b);
  const target = step.target?.(b) ?? null;
  const rects: DOMRect[] = [];
  let tile: View["tile"] = null;
  let card: DOMRect | null = null;
  let anchor: DOMRect | null = null;
  let picked = false;
  if (target) {
    tile = tileOnScreen(s.ctx, target);
    const btn = canPlay(b, target.cardId) ? cardButton(target.cardId) : null;
    if (btn) {
      card = btn.getBoundingClientRect();
      rects.push(card);
      picked = btn.classList.contains("selected");
    }
  } else if (step.anchor) {
    const a = anchorElement(step.anchor);
    if (a) {
      anchor = a.getBoundingClientRect();
      rects.push(anchor);
    }
  }
  // Coarse rounding: HUD cards pulse and pop, which must not restart the hand loop.
  const r = (n: number): number => Math.round(n / 4) * 4;
  const key = [
    holding ? 1 : 0,
    tile ? `${r(tile.x)},${r(tile.y)},${r(tile.r)}` : "-",
    card ? `${r(card.left)},${r(card.top)},${r(card.width)}` : "-",
    anchor ? `${r(anchor.left)},${r(anchor.top)},${r(anchor.width)},${r(anchor.height)}` : "-",
    window.innerWidth,
    window.innerHeight,
    target?.cardId ?? "",
    picked ? "picked" : "",
  ].join("|");
  return { key, holding, gesture: stepGesture(step), picked, rects, tile, card, cardId: target?.cardId ?? null, anchor };
}

function stopAnims(s: Session): void {
  for (const a of s.anims) a.cancel();
  s.anims = [];
}

/**
 * Put the hand's fingertip on (x, y). `down` turns it to point down from
 * above (for targets low on the screen); scaling happens around the tip.
 */
function handAt(x: number, y: number, scale = 1, down = false): string {
  const k = HAND_PX / HAND_VIEW.w;
  return (
    `translate(${x}px, ${y}px) rotate(${down ? 180 : 0}deg) scale(${scale}) ` +
    `translate(${-HAND_TIP.x * k}px, ${-HAND_TIP.y * k}px)`
  );
}

/**
 * The tap-first lesson's glove (S30): it taps the card, hops over to the
 * tile and taps it there. Once the card is picked, it only taps the tile.
 * Under reduced motion it rests on the next thing to tap.
 */
function tapGlove(s: Session, card: DOMRect, tile: { x: number; y: number }, picked: boolean, still: boolean): void {
  const from = { x: card.left + card.width / 2, y: card.top + card.height * 0.45 };
  const to = { x: tile.x, y: tile.y };
  if (still) {
    const at = picked ? to : from;
    s.hand.style.transform = handAt(at.x, at.y);
    s.hand.style.opacity = "1";
    return;
  }
  if (picked) {
    s.anims.push(
      s.hand.animate(
        [
          { transform: handAt(to.x, to.y - 14, 1), opacity: 1 },
          { transform: handAt(to.x, to.y, 0.86), opacity: 1, offset: 0.45 },
          { transform: handAt(to.x, to.y - 14, 1), opacity: 1 },
        ],
        { duration: 1100, iterations: Infinity, easing: "ease-in-out" },
      ),
    );
    return;
  }
  // Tap, lift and hop (a lifted glove is a little bigger), tap again.
  const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 40 };
  s.anims.push(
    s.hand.animate(
      [
        { transform: handAt(from.x, from.y - 14, 1), opacity: 0, offset: 0 },
        { transform: handAt(from.x, from.y - 14, 1), opacity: 1, offset: 0.08 },
        { transform: handAt(from.x, from.y, 0.86), opacity: 1, offset: 0.18 },
        { transform: handAt(from.x, from.y - 14, 1), opacity: 1, offset: 0.28 },
        { transform: handAt(mid.x, mid.y, 1.12), opacity: 1, offset: 0.46 },
        { transform: handAt(to.x, to.y - 14, 1), opacity: 1, offset: 0.62 },
        { transform: handAt(to.x, to.y, 0.86), opacity: 1, offset: 0.72 },
        { transform: handAt(to.x, to.y - 14, 1), opacity: 1, offset: 0.84 },
        { transform: handAt(to.x, to.y - 14, 1), opacity: 0, offset: 1 },
      ],
      { duration: 2600, iterations: Infinity, easing: "ease-in-out" },
    ),
  );
}

function drawView(s: Session, v: View): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  s.mask.setAttribute("viewBox", `0 0 ${w} ${h}`);
  s.mask.classList.toggle("on", v.holding);
  let holes = "";
  let rings = "";
  for (const rc of v.rects) {
    holes += roundRect(rc, 6, 14);
    rings += roundRect(rc, 6, 14);
  }
  if (v.tile) {
    holes += circle(v.tile.x, v.tile.y, v.tile.r * 1.15);
  }
  s.maskPath.setAttribute("d", `M0 0H${w}V${h}H0Z${holes}`);
  s.ringPath.setAttribute("d", rings);

  // The glowing tile.
  s.tileGlow.hidden = !v.tile;
  if (v.tile) {
    const d = v.tile.r * 2;
    s.tileGlow.style.width = `${d}px`;
    s.tileGlow.style.height = `${d}px`;
    s.tileGlow.style.transform = `translate(${v.tile.x - v.tile.r}px, ${v.tile.y - v.tile.r}px)`;
  }

  // A dotted trail from the card to the tile.
  if (v.card && v.tile) {
    const ax = v.card.left + v.card.width / 2;
    const ay = v.card.top + v.card.height * 0.35;
    const mx = (ax + v.tile.x) / 2 + (v.tile.x < ax ? 30 : -30);
    const my = Math.min(ay, v.tile.y) - 20;
    s.trail.setAttribute("d", `M${ax} ${ay}Q${mx} ${my} ${v.tile.x} ${v.tile.y}`);
  } else {
    s.trail.setAttribute("d", "");
  }

  // The target card's name on a tinted chip just above it.
  s.chip.hidden = !(v.holding && v.card && v.cardId);
  if (v.holding && v.card && v.cardId) {
    s.chip.textContent = cardDisplayName(v.cardId as CardId);
    s.chip.style.left = `${v.card.left + v.card.width / 2}px`;
    s.chip.style.top = `${v.card.top - 10}px`;
  }

  stopAnims(s);
  s.ghost.hidden = true;
  s.hand.hidden = !(v.card || v.anchor);
  const still = reducedMotion();
  if (v.card && v.tile && v.gesture === "tap") {
    tapGlove(s, v.card, v.tile, v.picked, still);
  } else if (v.card && v.tile) {
    const from = { x: v.card.left + v.card.width / 2, y: v.card.top + v.card.height * 0.45 };
    const to = { x: v.tile.x, y: v.tile.y };
    const art = v.cardId ? cardButton(v.cardId)?.querySelector("canvas") : null;
    if (still) {
      s.hand.style.transform = handAt(to.x, to.y);
      s.hand.style.opacity = "1";
      return;
    }
    const keyframes: Keyframe[] = [
      { transform: handAt(from.x, from.y, 1), opacity: 0, offset: 0 },
      { transform: handAt(from.x, from.y, 1), opacity: 1, offset: 0.1 },
      { transform: handAt(from.x, from.y, 0.86), opacity: 1, offset: 0.22 },
      { transform: handAt(to.x, to.y, 0.86), opacity: 1, offset: 0.68 },
      { transform: handAt(to.x, to.y, 1), opacity: 1, offset: 0.8 },
      { transform: handAt(to.x, to.y, 1), opacity: 0, offset: 1 },
    ];
    s.anims.push(s.hand.animate(keyframes, { duration: 2200, iterations: Infinity, easing: "ease-in-out" }));
    if (art instanceof HTMLCanvasElement) {
      // A small copy of the card rides along under the finger.
      s.ghost.hidden = false;
      s.ghost.style.backgroundImage = `url(${art.toDataURL()})`;
      const gw = Math.min(46, v.card.width * 0.6);
      s.ghost.style.width = `${gw}px`;
      s.ghost.style.height = `${gw * 1.25}px`;
      const at = (x: number, y: number): string => `translate(${x - gw / 2}px, ${y - gw * 0.9}px)`;
      s.anims.push(
        s.ghost.animate(
          [
            { transform: at(from.x, from.y), opacity: 0, offset: 0 },
            { transform: at(from.x, from.y), opacity: 0, offset: 0.2 },
            { transform: at(from.x, from.y), opacity: 0.9, offset: 0.26 },
            { transform: at(to.x, to.y), opacity: 0.9, offset: 0.68 },
            { transform: at(to.x, to.y), opacity: 0, offset: 0.78 },
            { transform: at(to.x, to.y), opacity: 0, offset: 1 },
          ],
          { duration: 2200, iterations: Infinity, easing: "ease-in-out" },
        ),
      );
    }
  } else if (v.anchor) {
    // Point down at the HUD element from just above it, with a gentle tap.
    const x = v.anchor.left + v.anchor.width / 2;
    const y = v.anchor.top + Math.min(v.anchor.height * 0.3, 14);
    if (still) {
      s.hand.style.transform = handAt(x, y, 1, true);
      s.hand.style.opacity = "1";
      return;
    }
    s.anims.push(
      s.hand.animate(
        [
          { transform: handAt(x, y - 18, 1, true), opacity: 1 },
          { transform: handAt(x, y, 0.9, true), opacity: 1, offset: 0.5 },
          { transform: handAt(x, y - 18, 1, true), opacity: 1 },
        ],
        { duration: 1100, iterations: Infinity, easing: "ease-in-out" },
      ),
    );
  }
}

/**
 * Coach lines as the screen shows them, by step id. The (locked) sim keeps
 * its own longer step text; this layer says the same in eight words or
 * fewer per sentence (ui/wordCount.ts), names each lesson's card first, and
 * calls the resource Sparks (elixir in the sim).
 */
const STEP_TEXT: Readonly<Record<string, [string, string]>> = {
  // Tap first (S30): tapping is easy at every age, dragging is not. The
  // first lesson teaches tap the card, then tap the tile; dragging still
  // works and the next lesson says so (STEP_HINT).
  deploy: ["Tap the Knight, then tap the glowing tile!", "اضغط على الفارس، ثم على المربع المضيء!"],
  defend: ["Something big is coming! Put the Musketeer here.", "شيء ضخم قادم! ضع حامل البندقية هنا."],
  elixir: ["These are your sparks. Every card costs some.", "هذه شراراتك. كل بطاقة تكلّف بعضها."],
  spell: ["Throw your Fireball on the bunch of enemies!", "ألقِ قذيفة نفط على الأعداء المتجمّعين!"],
  push: ["Send the Giant over the bridge to attack!", "أرسل فيل الحرب عبر الجسر لتهاجم!"],
  king: ["Their King woke up! Tap your King power now.", "استيقظ ملكهم! اضغط قوة ملكك الآن."],
  win: ["Now bring down the King tower to win!", "أنهِ المعركة: أسقط برج الملك لتفوز!"],
};

/**
 * A small second line under a lesson's own, while its card is to be played:
 * the Musketeer lesson, right after the tap-first Knight lesson, says that
 * dragging works too.
 */
const STEP_HINT: Readonly<Record<string, [string, string]>> = {
  defend: ["You can drag the card there too.", "يمكنك أيضًا سحب البطاقة إلى هناك."],
};

/** A lesson's small second line ([English, Arabic]), or null. */
export function stepHint(step: Pick<TutorialStep, "id">): [string, string] | null {
  return STEP_HINT[step.id] ?? null;
}

/**
 * How the glove shows a card lesson: "tap" taps the card, then hops to the
 * tile and taps it (the first lesson, S30); "drag" drags the card there.
 */
export function stepGesture(step: Pick<TutorialStep, "id">): "tap" | "drag" {
  return step.id === "deploy" ? "tap" : "drag";
}

/** Free-play lines between lessons (the sim's idleText), as the screen shows them. */
const IDLE_TEXT: Readonly<Record<string, [string, string]>> = {
  defend: ["Your Knight marches on. Watch the other bridge!", "فارسك يتقدّم. راقب الجسر الآخر!"],
  spell: ["Your tower and Musketeer fight the Giant. Get ready…", "برجك وحامل البندقية يتعاونان على فيل الحرب. استعد…"],
  push: ["Your Giant heads for their tower. Send more troops!", "فيل الحرب يتجه نحو برجهم. ادعمه بمزيد من الجنود!"],
};

/** The overlay's other lines, each sentence eight words or fewer. */
export const TUTORIAL_LINES = {
  kingNoPower: ["Their King woke up! Knock down his tower to win.", "استيقظ ملكهم! أسقط برج الملك لتفوز."],
  waitSparks: ["(Wait for the sparks.)", "(انتظر حتى تكفي الشرارات.)"],
  won: [
    "Victory! You can deploy, defend, cast spells and win. Your first gift is waiting at Home.",
    "انتصار! تعرف الآن وضع الجنود والدفاع والحِيَل والفوز. هديتك الأولى بانتظارك في الرئيسية.",
  ],
  lost: ["So close! Let's try that once more.", "اقتربت كثيرًا! لنحاول مرة أخرى."],
  skipBody: ["You can replay it any time from Settings.", "يمكنك إعادته في أي وقت من الإعدادات."],
  next: ["Next", "التالي"],
} as const satisfies Record<string, readonly [string, string]>;

/** A step's own coach line ([English, Arabic]) as this edition shows it. */
export function stepText(step: Pick<TutorialStep, "id" | "text">): [string, string] {
  return STEP_TEXT[step.id] ?? step.text;
}

/** A step's free-play line between lessons, as this edition shows it (null: none). */
export function idleText(step: Pick<TutorialStep, "id" | "idleText">): [string, string] | null {
  if (!step.idleText) return null;
  return IDLE_TEXT[step.id] ?? step.idleText;
}

/** Coach copy for the current state of the step. */
function coachCopy(step: TutorialStep, b: BattleState, holding: boolean, guide = false): [string, string] {
  if (step.id === "king" && b.player.ability === null) return guide ? [...TEACH_LINES.kingNoPower] : [...TUTORIAL_LINES.kingNoPower];
  const target = step.target?.(b);
  const idle = guide ? (step.idleText ? teachIdleText(step.id, step.id === "defend" ? "knight" : null) : null) : idleText(step);
  if (step.target && !target && idle) return idle;
  const text = guide ? teachStepText(step.id, target?.cardId ?? null) : stepText(step);
  if (target && !holding && !canPlay(b, target.cardId) && step.hold) {
    return [`${text[0]} ${TUTORIAL_LINES.waitSparks[0]}`, `${text[1]} ${TUTORIAL_LINES.waitSparks[1]}`];
  }
  return text;
}

/** A phone this short (tall layout) has no room for the coach at the bottom while a card is to be played. */
export const SHORT_SCREEN_H = 640;

/**
 * Where the coach docks: at the top while the lesson waits on the child (a
 * held moment, a tap to go on), and at the bottom between lessons so the
 * enemy towers stay in view. A short phone has room for it at the bottom
 * only over your own towers and their numbers, so there it docks at the
 * top while a card is to be played (even while the Sparks fill) and while
 * an enemy fights on your side (between lessons, "Your tower and Musketeer
 * fight the Giant"). With your side quiet, a watch step stays at the
 * bottom: the child watches the far side (the Giant coming down to the
 * bridge, your Giant at their tower), which the top would hide.
 */
export function coachPlace(
  holding: boolean,
  tap: boolean,
  acting: boolean,
  shortPhone: boolean,
  fightOnYourSide = false,
): "top" | "bottom" {
  return holding || tap || (shortPhone && (acting || fightOnYourSide)) ? "top" : "bottom";
}

/** An enemy troop past the bridge, on your side (the line the lessons use for a Giant that crossed). */
export function enemyOnYourSide(b: BattleState): boolean {
  return b.entities.some((e) => e.side === "enemy" && e.kind === "troop" && e.hp > 0 && e.y >= RIVER_Y + 1.5);
}

/** Where the coach docks for `step` now, reading the screen (a short phone in the tall layout) and the battle. */
export function coachDock(step: TutorialStep, b: BattleState, holding: boolean, tap: boolean): "top" | "bottom" {
  const shortPhone = document.documentElement.dataset.layout !== "wide" && window.innerHeight <= SHORT_SCREEN_H;
  return coachPlace(holding, tap, !!step.target?.(b), shortPhone, enemyOnYourSide(b));
}

/**
 * Which line the coach shows, for read-aloud: its words without the "Wait
 * for the sparks" that joins a lesson while the bar fills (the same line,
 * not a new one), its hint, and whether it is a nudge.
 */
export function spokenKey(en: string, hint: readonly [string, string] | null, nudging: boolean): string {
  const wait = ` ${TUTORIAL_LINES.waitSparks[0]}`;
  const base = en.endsWith(wait) ? en.slice(0, -wait.length) : en;
  return `${nudging ? "nudge" : "step"}|${base}|${hint ? hint[0] : ""}`;
}

function drawCoach(s: Session, b: BattleState, step: TutorialStep, holding: boolean): void {
  const line = nudgeLine(s.nudge, holding, performance.now());
  const nudging = line !== null;
  const [en, ar] = line ?? coachCopy(step, b, holding, s.guide !== null);
  const tap = step.tapToContinue || (step.id === "king" && b.player.ability === null);
  const index = typeof s.machine.step === "number" ? s.machine.step : TUTORIAL_STEP_COUNT;
  // Free-play steps dock the bubble low so the enemy towers stay in view (coachPlace).
  const placement = coachDock(step, b, holding, tap);
  // The lesson's small second line, while its card is to be played (not over a nudge).
  const hint = !nudging && holding && step.target?.(b) ? (s.guide ? teachStepHint(step.id) : stepHint(step)) : null;
  const key = `${en}|${tap}|${index}|${placement}|${hint ? hint[0] : ""}`;
  if (key === s.textKey) return;
  s.textKey = key;
  // The bubble may move or change under a finger that just played a card
  // (the lesson waits no more, so it docks elsewhere): the click that
  // finger fires next must not land on it, as after a step change (feed).
  const now = performance.now();
  if (s.pointerIsDown || now - s.pointerDownAt < 600) {
    s.swallowUntil = Math.max(s.swallowUntil, now + SWALLOW_MS);
    s.swallowAfterUp = s.swallowAfterUp || s.pointerIsDown;
  }
  s.coachText.textContent = tr(en, ar);
  s.coach.classList.toggle("nudge", nudging);
  // A callout continues with a big Next button (a tap anywhere still works).
  s.coachHint.textContent = hint ? tr(...hint) : "";
  s.coachHint.hidden = hint === null;
  s.coach.dataset.place = placement;
  // Read-aloud: new words (a new step, a nudge) stop the last reading and, with Auto, are read.
  // "Wait for the sparks" joining the same line is not a new line.
  s.voice.shown(spokenKey(en, hint, nudging), () => [s.coachText, s.coachHint], s.coach);
  s.dots.querySelectorAll("i").forEach((d, i) => {
    d.className = i < index ? "done" : i === index ? "now" : "";
  });
  s.skipSlot.replaceChildren(skipLink(s));
  s.actions.replaceChildren(...(tap ? [nextButton(s, (battle) => feed(s, { type: "tap" }, battle))] : []));
  s.coach.classList.remove("pop");
  void s.coach.offsetWidth;
  s.coach.classList.add("pop");
  s.root.dataset.tap = tap ? "1" : "";
}

/**
 * The invite sheet's words for game `code`: [English, Arabic], eight words
 * or fewer a sentence. The Arabic names the game by its animal word and
 * number ("أسد ٤٩٨"), as the friend's screen shows it.
 */
export function inviteText(code: string): [string, string] {
  return [
    `Your friend made game ${code} and is waiting! Join now, or learn first and join after.`,
    `صديقك أنشأ مباراة ${roomCodeText(code, true)} وينتظرك! انضم الآن، أو تعلّم أولًا ثم انضم.`,
  ];
}

/**
 * The big Next button on a callout step. A pointer press on it already
 * continued the step (the overlay's own press handler, which then swallows
 * the click); a keyboard press arrives as a click alone and continues here.
 * It acts only on the step it was drawn for.
 */
export function nextButton(
  s: Pick<Session, "battle" | "ended" | "swallowUntil"> & { machine: Pick<Tutorial, "step"> },
  advance: (battle: BattleState) => void,
): HTMLButtonElement {
  const at = s.machine.step;
  const b = button({
    variant: "cta",
    size: "lg",
    label: tr(...TUTORIAL_LINES.next),
    onClick: () => {
      const battle = s.battle;
      if (!battle || s.ended || s.machine.step !== at || performance.now() < s.swallowUntil) return;
      advance(battle);
    },
  });
  b.classList.add("tut-next");
  return b;
}

/**
 * The HUD controls a docked bubble must stay above: the tray (#hud) with
 * the KING button, the emote bubble and the Next preview inside it (the
 * tall layout), or wherever a layout puts them (the wide one keeps KING
 * and the bubble in the left panel, beside the docked bubble's columns).
 */
const HUD_CONTROLS = ["#hud", "#hud .hud-ability", "#hud .hud-next", "#emotes .emote-toggle", "#emotes"];

/**
 * The lowest y the bubble may reach: the top of the highest HUD control
 * that shares columns with the bubble. Controls off to the side (the wide
 * layout's side panels) do not count; with none in the way it is the
 * screen's bottom edge.
 */
export function controlsTop(
  controls: readonly { top: number; left: number; right: number; width: number; height: number }[],
  span: { left: number; right: number },
  viewportHeight: number,
): number {
  let top = viewportHeight;
  for (const r of controls) {
    if (r.width <= 0 || r.height <= 0) continue; // hidden
    if (r.right <= span.left || r.left >= span.right) continue; // beside the bubble
    top = Math.min(top, r.top);
  }
  return Math.max(0, top);
}

/**
 * Keep the bubble clear of the top bar and the tray (the elixir rail, Next,
 * the emote bubble, the hand and KING). In the wide layout both sit in side
 * panels, so the bubble docks at the screen's own top or bottom, over the
 * board.
 */
function placeCoach(s: Session): void {
  const wide = document.documentElement.dataset.layout === "wide";
  const top = wide ? 0 : (document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 0);
  const span = s.coach.getBoundingClientRect();
  const rects: DOMRect[] = [];
  for (const sel of HUD_CONTROLS) {
    const n = document.querySelector<HTMLElement>(sel);
    if (n && !n.hidden) rects.push(n.getBoundingClientRect());
  }
  const floor = controlsTop(rects, span, window.innerHeight);
  s.root.style.setProperty("--tut-top", `${Math.max(0, top)}px`);
  s.root.style.setProperty("--tut-bottom", `${Math.max(0, window.innerHeight - floor)}px`);
}

/**
 * The glowing tile must never sit under the coach (round 10): at 320 x 640
 * with the biggest text, a Golden Age line waiting for Sparks grew the
 * docked bubble down over the push lesson's tile, and a tap meant for the
 * tile landed on the bubble. When it covers the tile, the bubble first
 * tightens (no picture, less padding, the whole width), then tries the
 * other dock; it keeps whichever covers the tile least (none, as measured
 * on every phone). Measured from its layout box (its pop scales it).
 */
export const TILE_CLEAR_PX = 6;

/** How many px of the tile circle's box (x, y, r) a coach box covers, up and down (0: clear). */
export function coachCoversTile(box: { top: number; bottom: number; left: number; right: number }, tile: { x: number; y: number; r: number }, clear = TILE_CLEAR_PX): number {
  const t = { top: tile.y - tile.r - clear, bottom: tile.y + tile.r + clear, left: tile.x - tile.r - clear, right: tile.x + tile.r + clear };
  if (box.right <= t.left || box.left >= t.right) return 0;
  return Math.max(0, Math.min(box.bottom, t.bottom) - Math.max(box.top, t.top));
}

function coachBox(s: Session): { top: number; bottom: number; left: number; right: number } {
  const c = s.coach;
  const p = (c.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? { top: 0, left: 0 };
  const left = p.left + c.offsetLeft - c.offsetWidth / 2;
  return { top: p.top + c.offsetTop, bottom: p.top + c.offsetTop + c.offsetHeight, left, right: left + c.offsetWidth };
}

function keepCoachOffTile(s: Session, tile: View["tile"]): void {
  const c = s.coach;
  const place = c.dataset.place;
  if (!tile || (place !== "top" && place !== "bottom")) {
    delete c.dataset.tight;
    return;
  }
  // Loose first (the bubble as drawn), then tight, then tight at the other dock.
  delete c.dataset.tight;
  if (coachCoversTile(coachBox(s), tile) === 0) return;
  c.dataset.tight = "1";
  const tight = coachCoversTile(coachBox(s), tile);
  if (tight === 0) return;
  const other = place === "top" ? "bottom" : "top";
  c.dataset.place = other;
  const moved = coachCoversTile(coachBox(s), tile);
  if (moved >= tight) c.dataset.place = place;
}

function render(s: Session, b: BattleState): void {
  const showing =
    !s.ended && !s.ctx.pickerRoot.classList.contains("show") && getPhase() === "playing" && !b.result;
  if (!showing) {
    if (!s.ended) {
      s.root.hidden = true;
      stopAnims(s);
      s.viewKey = "";
    }
    return;
  }
  s.root.hidden = false;
  s.root.classList.toggle("still", reducedMotion());
  const step = s.machine.current;
  if (!step) return;
  const view = computeView(s, b, step);
  placeCoach(s);
  if (view.key !== s.viewKey) {
    s.viewKey = view.key;
    drawView(s, view);
  }
  drawCoach(s, b, step, view.holding);
  keepCoachOffTile(s, view.tile);
}

/**
 * The kid pressed the dimmed screen during a lesson (most often a card that
 * is not the lesson's): swap the coach line for a moment to name the card
 * to use, wiggle the glowing target and play the glove's drag again from
 * the start. The clock stays held; nothing is deployed.
 */
function nudge(s: Session, b: BattleState, ev: PointerEvent): void {
  const cards = Array.from(document.querySelectorAll<HTMLElement>("#hud button.card[data-card]")).map((n) => ({
    id: n.dataset.card ?? "",
    rect: n.getBoundingClientRect(),
  }));
  const pressed = cardAt(cards, ev.clientX, ev.clientY);
  const target = s.machine.current?.target?.(b)?.cardId ?? null;
  const picked = target !== null && cardButton(target)?.classList.contains("selected") === true;
  const words: typeof nudgeCopy | undefined = s.guide
    ? (st, tgt, prs, _name, pk) => teachNudgeCopy(st.anchor, tgt, prs, pk)
    : undefined;
  const r = pressNudge(s.nudge, s.machine, b, pressed, performance.now(), cardDisplayName, picked, words);
  if (!r) return;
  s.nudge.pointer = ev.pointerId;
  s.nudge.lost = false;
  s.nudges++;
  s.root.dataset.nudges = String(s.nudges);
  showNudge(s, b, r.fresh, r.target);
}

/** Draw the nudge line now; a fresh nudge also wiggles the target and replays the glove. */
function showNudge(s: Session, b: BattleState, fresh: boolean, target: CardId | null): void {
  const step = s.machine.current;
  if (!step) return;
  // Say it now, not on the next frame (a slow tablet may be a while).
  drawCoach(s, b, step, effectiveHold(s, b));
  if (!fresh) return;
  // Replay the glove's drag (and the card riding under it) from the start.
  for (const a of s.anims) {
    a.currentTime = 0;
    a.play();
  }
  if (reducedMotion()) return;
  const glow = target ? cardButton(target) : step.anchor ? anchorElement(step.anchor) : null;
  glow?.animate(
    [
      { rotate: "0deg", scale: "1" },
      { rotate: "-10deg", scale: "1.12", offset: 0.18 },
      { rotate: "9deg", scale: "1.12", offset: 0.38 },
      { rotate: "-7deg", scale: "1.08", offset: 0.58 },
      { rotate: "4deg", scale: "1.04", offset: 0.78 },
      { rotate: "0deg", scale: "1" },
    ],
    { duration: 650, easing: "ease-in-out" },
  );
}

// ---- End of the battle ---------------------------------------------------------

function showEnding(s: Session, won: boolean): void {
  s.ended = won ? "won" : "lost";
  stopAnims(s);
  s.root.hidden = false;
  s.root.dataset.tap = "";
  s.root.classList.add("ending");
  s.mask.classList.add("on");
  s.maskPath.setAttribute("d", `M0 0H${window.innerWidth}V${window.innerHeight}H0Z`);
  s.mask.setAttribute("viewBox", `0 0 ${window.innerWidth} ${window.innerHeight}`);
  s.ringPath.setAttribute("d", "");
  s.trail.setAttribute("d", "");
  s.tileGlow.hidden = true;
  s.hand.hidden = true;
  s.ghost.hidden = true;
  s.chip.hidden = true;
  s.coach.classList.remove("nudge");
  s.coach.dataset.place = "center";
  s.dots.querySelectorAll("i").forEach((d) => (d.className = won ? "done" : ""));
  const [wonEn, wonAr] = s.guide ? TEACH_LINES.won : TUTORIAL_LINES.won;
  const [lostEn, lostAr] = s.guide ? TEACH_LINES.lost : TUTORIAL_LINES.lost;
  s.coachText.textContent = won ? tr(wonEn, wonAr) : tr(lostEn, lostAr);
  s.coachHint.hidden = true;
  s.skipSlot.replaceChildren();
  s.voice.shown(`ending|${won}`, () => [s.coachText], s.coach);
  const actions: HTMLElement[] = [];
  if (won) {
    actions.push(button({ variant: "cta", size: "lg", label: tr("Continue", "متابعة"), onClick: () => finish(s) }));
  } else {
    const ctx = s.ctx;
    actions.push(
      button({
        variant: "cta",
        size: "lg",
        label: tr("Try again", "حاول مجددًا"),
        onClick: () => {
          const guide = s.guide;
          if (guide) startTeachGrownUp(ctx, guide.done);
          else startTutorial(ctx);
        },
      }),
      skipLink(s),
    );
  }
  s.actions.replaceChildren(...actions);
  s.coach.classList.remove("pop");
  void s.coach.offsetWidth;
  s.coach.classList.add("pop");
  actions[0].focus();
}

// ---- Lifecycle -----------------------------------------------------------------

/** Tear the overlay down (the battle, if any, carries on untutored). */
export function stopTutorial(): void {
  const s = session;
  if (!s) return;
  session = null;
  stopAnims(s);
  for (const off of s.offs) off();
  s.root.remove();
  // Its words are gone: so is any reading of them.
  s.voice.reset();
  stopReading();
}

/** Advance the machine with one input; note an advance made under a finger. */
function feed(s: Session, input: Parameters<Tutorial["feed"]>[0], b: BattleState): void {
  if (!s.machine.feed(input, b)) return;
  s.viewKey = "";
  clearNudge(s.nudge);
  const now = performance.now();
  // The finger that caused this (a tap on KING, a callout tap) is still on
  // the glass or just lifted: the click it fires next must not land on
  // whatever the new step put under it.
  if (s.pointerIsDown || now - s.pointerDownAt < 600) {
    s.swallowUntil = now + SWALLOW_MS;
    s.swallowAfterUp = s.pointerIsDown;
    // On a slow frame the new step can take a while to appear: the guard
    // runs again from the moment it is drawn (see the frame listener).
    s.guardArmed = true;
  }
}

/** How long the overlay ignores taps and clicks after a step changes under a finger. */
const SWALLOW_MS = 350;

/**
 * Start (or resume at the saved step) the guided battle. Already done:
 * straight Home. A friend's ?join= invite asks first (Join now or Learn
 * first); learning first still joins the friend when the lesson ends.
 */
export function startTutorial(ctx: AppCtx): void {
  stopTutorial();
  if (new Tutorial().done) {
    ctx.openHome();
    if (inviteCode()) handleJoinLink(ctx);
    return;
  }
  const code = inviteCode();
  // Friend games off on this tablet (S51): no "Your friend is waiting!"; the lesson runs, and its end shows the gentle note.
  if (code && !inviteAnswered && ctx.variant && onlineAllowed()) {
    offerInvite(ctx, code);
    return;
  }
  runTutorial(ctx);
}

/**
 * Teach a grown-up (S42): the guided battle again from its first lesson,
 * with the coach's lines for the child as the teacher. Its lesson steps
 * live in memory only (the child's own lesson stays as it is), it pays
 * nothing, and the battle counts for nobody (a guest battle, settled like
 * Sandbox). `done` runs when it ends (Continue, or Stop teaching).
 */
export function startTeachGrownUp(ctx: AppCtx, done: () => void): void {
  runTutorial(ctx, { done });
}

/** A lesson record kept in memory only (Teach a grown-up). */
function memoryLesson(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function runTutorial(ctx: AppCtx, guide: { done: () => void } | null = null): void {
  stopTutorial();
  const machine = guide ? new Tutorial(memoryLesson()) : new Tutorial();
  if (machine.done) {
    ctx.openHome();
    return;
  }
  const from = machine.step as number;
  const ch = tutorialChallenge(from);
  const s: Session = {
    ctx,
    machine,
    battle: null,
    modal: false,
    ended: null,
    ...buildOverlay(),
    swallowUntil: 0,
    pointerDownAt: -Infinity,
    pointerIsDown: false,
    swallowAfterUp: false,
    guardArmed: false,
    viewKey: "",
    textKey: "",
    anims: [],
    nudge: newNudge(),
    nudges: 0,
    offs: [],
    guide,
    voice: new LineVoice(guide ? "teach.coach" : "tutorial.coach"),
  };
  session = s;

  // Right after a step changed under a finger, the overlay ignores taps
  // and clicks for a moment (so a tap on KING never lands on 'Skip').
  const swallow = (ev: Event): void => {
    if (performance.now() < s.swallowUntil) {
      ev.stopPropagation();
      ev.preventDefault();
    }
  };
  s.root.addEventListener("click", swallow, true);

  // Taps on the dimmed area: continue a callout. During a lesson, a press
  // there (a card that is not the lesson's, or anywhere else) never plays
  // anything, so the coach points at the right card instead.
  s.root.addEventListener("pointerdown", (ev) => {
    const b = s.battle;
    const act = overlayPress({
      live: !s.ended && b !== null,
      // The Skip link and the read-aloud speaker are their own buttons, never a tap to go on.
      onSkip: (ev.target as Element).closest(".tut-skip, .ra-say") !== null,
      tapStep: s.root.dataset.tap === "1",
      onDim: ev.target === s.maskPath && s.mask.classList.contains("on"),
    });
    if (!b || act === "none") return;
    if (act === "nudge") {
      nudge(s, b, ev);
      return;
    }
    ev.preventDefault();
    if (performance.now() < s.swallowUntil) return; // a double tap is one tap
    feed(s, { type: "tap" }, b);
  });

  // Where the finger is, for feed()'s guard (capture: before the HUD acts).
  const onDown = (): void => {
    s.pointerIsDown = true;
    s.pointerDownAt = performance.now();
  };
  const lifted = (): void => {
    s.pointerIsDown = false;
    if (s.swallowAfterUp) {
      s.swallowAfterUp = false;
      s.swallowUntil = Math.max(s.swallowUntil, performance.now() + SWALLOW_MS);
    }
  };
  // A wrong press let go (a slow drag ends here): the drop gets the nudge too.
  const answerDrop = (fresh: boolean | null): void => {
    const b = s.battle;
    if (fresh === null || !b || s.ended || !effectiveHold(s, b)) return;
    showNudge(s, b, fresh, s.machine.current?.target?.(b)?.cardId ?? null);
  };
  const onUp = (ev: PointerEvent): void => {
    lifted();
    answerDrop(releaseNudge(s.nudge, ev.pointerId, performance.now()));
  };
  // A touch the browser takes over (pointercancel) gets no pointerup: its
  // drop is answered when the finger really lifts (touchend), not mid-drag.
  const onCancel = (ev: PointerEvent): void => {
    lifted();
    answerDrop(cancelNudge(s.nudge, ev.pointerId, ev.pointerType, performance.now()));
  };
  const onTouchEnd = (ev: TouchEvent): void => {
    if (ev.touches.length > 0) return;
    answerDrop(touchEndNudge(s.nudge, performance.now()));
  };
  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  window.addEventListener("touchend", onTouchEnd, true);
  window.addEventListener("touchcancel", onTouchEnd, true);

  s.offs.push(
    registerSimHold(
      () =>
        session === s &&
        s.battle !== null &&
        !s.ended &&
        getPhase() === "playing" &&
        (s.modal || effectiveHold(s, s.battle)),
    ),
    on("matchStart", (m) => {
      if (s.battle === null) {
        s.battle = m.battle;
        prepareTutorialBattle(m.battle, ch);
        s.machine.enter(m.battle);
      } else if (m.battle !== s.battle) {
        stopTutorial(); // another match took over
      }
    }),
    on("screen", (m) => {
      if (m.id !== "battle" && session === s) stopTutorial();
    }),
    on("battleEvent", ({ ev }) => {
      if (!s.battle || s.ended) return;
      feed(s, ev, s.battle);
    }),
    on("matchEnd", (m) => {
      if (m.battle !== s.battle || s.ended) return;
      const won = m.winner === "player";
      // The first win pays out like a ladder win: trophies, gold, a gift.
      // A replay from Settings teaches again but pays only once.
      if (won && !s.guide && !tutorialPaid()) {
        applyMatchResult(ctx, "player");
        markTutorialPaid();
      }
      // The ending waits for the moment on the field (S16): it comes with the
      // results card (resultShown, also after a tap that skips the moment),
      // or after the moment's own time at the latest.
      const end = (): void => {
        if (session === s && !s.root.classList.contains("ending")) showEnding(s, won);
      };
      s.endTimer = window.setTimeout(end, reducedMotion() ? 300 : TUTORIAL_ENDING_LATEST_MS);
      s.endNow = end;
      s.ended = won ? "won" : "lost";
      s.root.hidden = true;
      stopAnims(s);
    }),
    on("resultShown", ({ battle }) => {
      if (battle !== s.battle || !s.ended || !s.endNow) return;
      window.clearTimeout(s.endTimer);
      // A beat after the card, so the moment's last confetti has fallen.
      s.endTimer = window.setTimeout(s.endNow, reducedMotion() ? 0 : 250);
    }),
    on("frame", ({ battle }) => {
      if (!battle || battle !== s.battle) return;
      if (!s.ended) feed(s, { type: "frame" }, battle);
      render(s, battle);
      if (s.guardArmed) {
        s.guardArmed = false;
        s.swallowUntil = Math.max(s.swallowUntil, performance.now() + SWALLOW_MS);
      }
    }),
    () => window.removeEventListener("resize", onResize),
    () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("touchend", onTouchEnd, true);
      window.removeEventListener("touchcancel", onTouchEnd, true);
    },
  );
  const onResize = (): void => {
    s.viewKey = "";
  };
  window.addEventListener("resize", onResize);

  if (guide) ctx.startChallenge(ch, { guest: true });
  else ctx.startChallenge(ch);
}
