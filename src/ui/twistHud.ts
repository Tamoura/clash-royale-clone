/**
 * Round 11's party twists and the head start on screen in a battle (S44).
 * Everything here is shown, never hidden help:
 *
 * - The lane shield (Rookie battles, src/game/shield.ts). Your shield is a
 *   round button on the hand tray's top edge, at its end (the Helper's pill
 *   has the start): "Shield" with a shield picture. Tap it and a big "Shield
 *   here" target stands in each of your two lanes, over your side of the
 *   field; tap one and the wall rises there. Tap the button again (or pick
 *   up a card) to put it away. While the wall stands the button's ring runs
 *   down with it; once it is down the button is gone. The computer's own
 *   shield shows as a small shield by its name until it uses it, and a
 *   banner says when it does (main.ts).
 * - The head start (a friend game, or a Family turn): a pill by your Sparks
 *   bar ("Head start", a running rabbit) when you have one, and a rabbit by
 *   your friend's name when they do. The start card says it in words.
 *
 * Reads the battle only; main.ts calls setBattle at each start and frame()
 * every frame, and does the raise itself (the sim, the tape, the banner).
 * With reduced motion nothing pulses.
 */
import type { Side } from "../game/arena";
import type { BattleState } from "../game/battle";
import { SHIELD_SECONDS, laneSpan, shieldOf, wallY, type Lane } from "../game/shield";
import { isTeamBattle } from "../game/team";
import { ARABIC } from "../render3d/theme";
import { tr } from "./i18n";
import { icon, type IconName } from "./icons";
import { TWIST_WORDS as W, type Words } from "./twistWords";
import "./styles/twists.css";

const say = (w: Words): string => tr(w[0], w[1]);

/** Where a side's shield is: not raised yet, standing, or used and gone. */
export type ShieldPhase = "ready" | "up" | "spent";

/** What the twists show for one side of a battle. */
export interface TwistView {
  /** Null when this battle has no lane shields. */
  shield: { mine: ShieldPhase; theirs: ShieldPhase; /** 0..1 of my wall's time still to stand. */ left: number } | null;
  headStart: { mine: boolean; theirs: boolean };
}

function phaseOf(state: BattleState, side: Side): ShieldPhase {
  const s = shieldOf(state, side);
  if (!s || s.lane === null) return "ready";
  return s.left > 0 ? "up" : "spent";
}

/**
 * A side has a head start when its Sparks fill faster than the battle's own
 * pace (match/twists.ts). Never in a team game (Team up, S44): there the
 * computer's faster pace is it playing for two friends, which the team
 * guide says plainly, and a team game never carries a head start.
 */
export function hasHeadStart(state: BattleState, side: Side): boolean {
  if (isTeamBattle(state)) return false;
  const r = (side === "player" ? state.player : state.enemy).sparksRate;
  return r !== undefined && r > 1;
}

/** What the twist marks show for `side` (pure; tested). */
export function twistView(state: BattleState, side: Side): TwistView {
  const other: Side = side === "player" ? "enemy" : "player";
  const mine = shieldOf(state, side);
  return {
    shield: state.shields
      ? {
          mine: phaseOf(state, side),
          theirs: phaseOf(state, other),
          left: mine && mine.left > 0 ? Math.min(1, mine.left / SHIELD_SECONDS) : 0,
        }
      : null,
    headStart: { mine: hasHeadStart(state, side), theirs: hasHeadStart(state, other) },
  };
}

/** The start card's words for a battle's twists (null: it has none). */
export interface TwistStart {
  icon: IconName;
  head: string;
  sub: string | null;
  hint: string | null;
  /** The picture and word in the hint's "{pic}": the shield, as on its button. */
  hintPic?: { icon: IconName; word: string };
}

/**
 * What the start card says about this battle's twists, for `side`: the Big
 * Finish, the lane shields, or a head start (yours, or your friend's). Null
 * for a battle with none. The card has its read-aloud speaker (hud.ts).
 */
export function twistStart(state: BattleState, side: Side): TwistStart | null {
  const v = twistView(state, side);
  const finale = state.finalMinuteRate === 3;
  const pic = { icon: "shield" as IconName, word: say(W.shield) };
  if (finale) return { icon: "hourglass", head: say(W.finaleHead), sub: say(W.finaleSub), hint: v.shield ? say(W.finaleShieldHint) : null, ...(v.shield ? { hintPic: pic } : {}) };
  if (v.shield) return { icon: "shield", head: say(W.startHead), sub: say(W.startSub), hint: say(W.startHint), hintPic: pic };
  if (v.headStart.mine) return { icon: "rabbit", head: say(W.headStart), sub: say(W.mineSub), hint: null };
  if (v.headStart.theirs) return { icon: "rabbit", head: say(W.headStart), sub: say(W.theirsSub), hint: null };
  return null;
}

/** The point a lane's target stands on: the lane's middle, a little behind the wall on your side. */
export function laneTargetSpot(side: Side, lane: Lane): { x: number; y: number } {
  const { x0, x1 } = laneSpan(lane);
  const behind = side === "player" ? 2.2 : -2.2;
  return { x: (x0 + x1) / 2, y: wallY(side) + behind };
}

export interface TwistHudDeps {
  /** The tray (#hud) and the top bar (#topbar). */
  tray: HTMLElement;
  topbar: HTMLElement;
  /** A tap on a lane target: raise the shield there (true when it rose). */
  onRaise: (lane: Lane) => boolean;
  /** An arena spot on the page, in px (null when the board is not drawn). */
  toPage: (x: number, y: number) => { x: number; y: number } | null;
  /** The shield button was armed (main.ts puts down a picked card). */
  onArm?: () => void;
  /** A shield rose during the battle: yours ("mine") or the other side's (a banner, main.ts). */
  onShieldUp?: (whose: "mine" | "theirs") => void;
}

export class TwistHud {
  readonly button: HTMLButtonElement;
  private readonly lanes: HTMLElement;
  private readonly targets: Record<Lane, HTMLButtonElement>;
  private readonly foeShield: HTMLElement;
  private readonly mineHead: HTMLElement;
  private readonly foeHead: HTMLElement;
  private armed = false;
  private live = false;
  private side: Side = "player";
  private last = "";
  /** The shields' phases last frame (null: not seen yet in this battle), to tell when one rises. */
  private seen: { mine: ShieldPhase; theirs: ShieldPhase } | null = null;

  constructor(private readonly deps: TwistHudDeps) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "twist-shield";
    b.hidden = true;
    b.dir = ARABIC ? "rtl" : "ltr";
    b.innerHTML =
      '<svg class="twist-shield__ring" viewBox="0 0 48 48" aria-hidden="true">' +
      '<circle class="twist-shield__track" cx="24" cy="24" r="21"/>' +
      '<circle class="twist-shield__fill" cx="24" cy="24" r="21" pathLength="100"/></svg>';
    const pic = document.createElement("span");
    pic.className = "twist-shield__pic";
    pic.setAttribute("aria-hidden", "true");
    pic.innerHTML = icon("shield");
    b.appendChild(pic);
    const word = document.createElement("span");
    word.className = "twist-shield__word";
    word.setAttribute("aria-hidden", "true");
    word.textContent = say(W.shield);
    b.appendChild(word);
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this.armed) this.disarm();
      else this.arm();
    });
    this.button = b;
    deps.tray.appendChild(b);

    this.lanes = document.createElement("div");
    this.lanes.className = "twist-lanes";
    this.lanes.hidden = true;
    const target = (lane: Lane): HTMLButtonElement => {
      const t = document.createElement("button");
      t.type = "button";
      t.className = `twist-lane twist-lane--${lane}`;
      t.dataset.lane = lane;
      t.setAttribute("aria-label", say(lane === "left" ? W.shieldLeftSaid : W.shieldRightSaid));
      t.innerHTML = icon("shield");
      const w = document.createElement("span");
      w.textContent = say(W.shieldHere);
      t.appendChild(w);
      t.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.raise(lane);
      });
      this.lanes.appendChild(t);
      return t;
    };
    this.targets = { left: target("left"), right: target("right") };
    document.body.appendChild(this.lanes);

    this.foeShield = document.createElement("span");
    this.foeShield.className = "twist-foe-mark twist-foe-mark--shield";
    this.foeShield.setAttribute("role", "img");
    this.foeShield.setAttribute("aria-label", say(W.foeHasShield));
    this.foeShield.innerHTML = icon("shield");
    this.foeShield.hidden = true;

    this.foeHead = document.createElement("span");
    this.foeHead.className = "twist-foe-mark twist-foe-mark--head";
    this.foeHead.setAttribute("role", "img");
    this.foeHead.setAttribute("aria-label", say(W.theirsSaid));
    this.foeHead.innerHTML = icon("rabbit");
    this.foeHead.hidden = true;
    const foe = deps.topbar.querySelector<HTMLElement>(".crowns.enemy .hud-who") ?? deps.topbar;
    foe.append(this.foeShield, this.foeHead);

    this.mineHead = document.createElement("span");
    this.mineHead.className = "twist-head";
    this.mineHead.dir = ARABIC ? "rtl" : "ltr";
    this.mineHead.setAttribute("role", "img");
    this.mineHead.setAttribute("aria-label", say(W.mineSaid));
    this.mineHead.innerHTML = icon("rabbit");
    const hw = document.createElement("span");
    hw.className = "twist-head__word";
    hw.setAttribute("aria-hidden", "true");
    hw.textContent = say(W.headStart);
    this.mineHead.appendChild(hw);
    this.mineHead.hidden = true;
    deps.tray.appendChild(this.mineHead);
  }

  /**
   * A battle starts (or a screen without one shows: null). `watching`: a
   * replay or a show-me clip, where the button never shows (the walls do).
   */
  setBattle(on: { side: Side; watching: boolean } | null): void {
    this.disarm();
    this.live = on !== null && !on.watching;
    this.side = on?.side ?? "player";
    this.last = "";
    this.seen = null;
    if (!on) {
      this.button.hidden = true;
      this.foeShield.hidden = true;
      this.foeHead.hidden = true;
      this.mineHead.hidden = true;
    }
  }

  /** Every frame: the marks for the battle as it stands; `playing` false during a countdown or after the end. */
  frame(state: BattleState, playing: boolean): void {
    const v = twistView(state, this.side);
    const sh = v.shield;
    if (sh) {
      const was = this.seen;
      this.seen = { mine: sh.mine, theirs: sh.theirs };
      if (was && was.mine === "ready" && sh.mine === "up") this.deps.onShieldUp?.("mine");
      if (was && was.theirs === "ready" && sh.theirs === "up") this.deps.onShieldUp?.("theirs");
    }
    const showBtn = this.live && sh !== null && sh.mine !== "spent" && !state.result;
    const key = `${showBtn}|${sh?.mine}|${sh?.theirs}|${v.headStart.mine}|${v.headStart.theirs}|${playing}`;
    if (key !== this.last) {
      this.last = key;
      this.button.hidden = !showBtn;
      this.button.classList.toggle("is-up", sh?.mine === "up");
      this.button.disabled = sh?.mine !== "ready" || !playing;
      this.button.setAttribute("aria-label", say(sh?.mine === "up" ? W.shieldUpSaid : W.shieldSaid));
      this.foeShield.hidden = sh === null || sh.theirs !== "ready" || state.result !== null;
      this.mineHead.hidden = !v.headStart.mine;
      this.foeHead.hidden = !v.headStart.theirs;
      if (sh?.mine !== "ready" || !playing) this.disarm();
    }
    // The ring runs down with the wall (styles/twists.css reads --left).
    if (sh?.mine === "up") this.button.style.setProperty("--left", String(Math.round(sh.left * 100)));
    if (this.armed) this.placeTargets();
  }

  /** Show the two lane targets (the button was tapped). */
  arm(): void {
    if (this.button.hidden || this.button.disabled) return;
    this.armed = true;
    this.button.setAttribute("aria-pressed", "true");
    this.button.classList.add("is-armed");
    this.deps.onArm?.();
    this.placeTargets();
    this.lanes.hidden = false;
  }

  /** Put the lane targets away (tapped again, a card picked up, the shield used, the battle over). */
  disarm(): void {
    if (!this.armed && this.lanes.hidden) return;
    this.armed = false;
    this.button.removeAttribute("aria-pressed");
    this.button.classList.remove("is-armed");
    this.lanes.hidden = true;
  }

  get isArmed(): boolean {
    return this.armed;
  }

  private raise(lane: Lane): void {
    if (!this.armed) return;
    if (this.deps.onRaise(lane)) this.disarm();
  }

  /** Each target over its lane's spot on your side (the board can move: a resize, the layout). */
  private placeTargets(): void {
    for (const lane of ["left", "right"] as const) {
      const at = laneTargetSpot(this.side, lane);
      const p = this.deps.toPage(at.x, at.y);
      const t = this.targets[lane];
      if (!p) {
        t.hidden = true;
        continue;
      }
      t.hidden = false;
      t.style.left = `${Math.round(p.x)}px`;
      t.style.top = `${Math.round(p.y)}px`;
    }
  }
}
