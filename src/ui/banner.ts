/**
 * Banners & match phases: the centre banner, the "VS" splash and the
 * 3-2-1-FIGHT countdown that gates the sim at the start of each match.
 *
 * Banners go through a small priority queue so two messages never fight
 * over the same spot: a countdown beat beats a phase call ("Last minute"),
 * which beats a coaching tip, which beats plain info. A higher priority
 * replaces what is showing at once; anything else waits its turn, every
 * banner gets at least BANNER_MIN_MS on screen, and a message that is
 * already showing or waiting is not queued twice.
 *
 * A phase call (the last minute, overtime) is the one a child must not
 * miss: it stays up PHASE_SHOW_MS (fully visible for PHASE_OPAQUE_MS of
 * it), with a big picture, in the upper part of the board, and nothing
 * replaces it in its first PHASE_MIN_MS.
 */
import type { SoundEngine } from "../audio/sound";
import { emit } from "../app/hooks";
import { ABILITIES, type AbilityId } from "../game/abilities";
import type { BattleState } from "../game/battle";
import { DOUBLE_ELIXIR_AT } from "../game/sim";
import { type TowerTroopId } from "../game/towers";
import { towerTroopName } from "../render/towerTroopText";
import { fmtNum, tr } from "./i18n";
import { icon } from "./icons";
import { phaseBannerText, type PhaseKind } from "./phaseCalls";
import { reducedMotion } from "./prefs";

export type MatchPhase = "countdown" | "playing";

let phase: MatchPhase = "countdown";
let countdownStep = 4; // 3, 2, 1, FIGHT!
let countdownTimer = 0;
let lastMinuteShown = false;
let overtimeShown = false;

export const getPhase = (): MatchPhase => phase;
export function setPhase(p: MatchPhase): void {
  phase = p;
}

/** True when decorative motion should be skipped (the motion pref, or the OS). */
export const reduceMotion = (): boolean => reducedMotion();

// ---- Priority queue (pure, unit-tested) -------------------------------------

export type BannerPriority = "countdown" | "phase" | "tip" | "info";

export interface BannerOpts {
  priority?: BannerPriority;
  /** The large countdown style. */
  big?: boolean;
  /** A phase call's picture: two sparks (the last minute), a crown with a clock (overtime). */
  pic?: PhaseKind;
}

export interface BannerItem {
  text: string;
  priority: BannerPriority;
  big: boolean;
  pic?: PhaseKind;
  /** When it was queued (ms). */
  at: number;
}

const RANK: Record<BannerPriority, number> = { countdown: 3, phase: 2, tip: 1, info: 0 };

/** Shortest time any banner stays up before a waiting one replaces it. */
export const BANNER_MIN_MS = 900;
/** How long a banner stays up when nothing is waiting (its CSS animation). */
export const BANNER_SHOW_MS = 1600;
/** Tips and info that waited this long are stale and dropped. */
export const BANNER_STALE_MS = 6000;
/** Nothing replaces a phase call sooner than this, not even a higher priority. */
export const PHASE_MIN_MS = 2000;
/** How long a phase call stays up (its CSS animation, phaseBanner in style.css). */
export const PHASE_SHOW_MS = 3400;
/** Its fade in and fade out (the rest of it is fully visible). */
export const PHASE_FADE_IN_MS = 300;
export const PHASE_FADE_OUT_MS = 700;
/** How long a phase call is fully visible. */
export const PHASE_OPAQUE_MS = PHASE_SHOW_MS - PHASE_FADE_IN_MS - PHASE_FADE_OUT_MS;

/** The shortest time a banner keeps the slot before a waiting one may replace it. */
export function bannerMinMs(item: Pick<BannerItem, "priority">): number {
  return item.priority === "phase" ? PHASE_MIN_MS : BANNER_MIN_MS;
}

/** How long a banner stays up when nothing replaces it. */
export function bannerShowMs(item: Pick<BannerItem, "priority">): number {
  return item.priority === "phase" ? PHASE_SHOW_MS : BANNER_SHOW_MS;
}

export class BannerQueue {
  current: (BannerItem & { shownAt: number }) | null = null;
  readonly waiting: BannerItem[] = [];

  /**
   * Offer a banner. Returns "show" when it should be drawn right now,
   * "queued" when it waits for the current one, "dropped" for a duplicate.
   */
  push(text: string, opts: BannerOpts, now: number): "show" | "queued" | "dropped" {
    const item: BannerItem = { text, priority: opts.priority ?? "info", big: !!opts.big, at: now, ...(opts.pic ? { pic: opts.pic } : {}) };
    const cur = this.live(now);
    if (cur && cur.text === text) return "dropped";
    const dup = this.waiting.find((w) => w.text === text);
    if (dup) {
      // Keep the stronger claim on the slot.
      if (RANK[item.priority] > RANK[dup.priority]) {
        this.waiting.splice(this.waiting.indexOf(dup), 1);
        this.insert({ ...dup, priority: item.priority, big: dup.big || item.big });
      }
      return "dropped";
    }
    if (!cur || this.preempts(item, cur, now)) {
      this.current = { ...item, shownAt: now };
      return "show";
    }
    this.insert(item);
    return "queued";
  }

  /** The next waiting banner if its turn has come, else null. */
  poll(now: number): BannerItem | null {
    this.dropStale(now);
    if (this.waiting.length === 0) return null;
    const cur = this.live(now);
    if (cur && now - cur.shownAt < bannerMinMs(cur)) return null;
    const next = this.waiting.shift()!;
    this.current = { ...next, shownAt: now };
    return next;
  }

  /** When poll() can next return something (ms), or null with nothing waiting. */
  nextPollAt(now: number): number | null {
    if (this.waiting.length === 0) return null;
    const cur = this.live(now);
    return cur ? Math.max(now, cur.shownAt + bannerMinMs(cur)) : now;
  }

  clear(): void {
    this.current = null;
    this.waiting.length = 0;
  }

  private live(now: number): (BannerItem & { shownAt: number }) | null {
    if (this.current && now - this.current.shownAt >= bannerShowMs(this.current)) this.current = null;
    return this.current;
  }

  /**
   * Higher priority cuts in; countdown beats also replace each other. A
   * phase call holds its first PHASE_MIN_MS against everything.
   */
  private preempts(item: BannerItem, cur: BannerItem & { shownAt: number }, now: number): boolean {
    if (cur.priority === "phase" && now - cur.shownAt < PHASE_MIN_MS) return false;
    if (item.priority === "countdown" && cur.priority === "countdown") return true;
    return RANK[item.priority] > RANK[cur.priority];
  }

  /** Highest priority first; first come, first served within a priority. */
  private insert(item: BannerItem): void {
    let i = this.waiting.length;
    while (i > 0 && RANK[this.waiting[i - 1].priority] < RANK[item.priority]) i--;
    this.waiting.splice(i, 0, item);
  }

  private dropStale(now: number): void {
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const w = this.waiting[i];
      if (RANK[w.priority] <= RANK.tip && now - w.at > BANNER_STALE_MS) this.waiting.splice(i, 1);
    }
  }
}

// ---- DOM driver -----------------------------------------------------------------

const queue = new BannerQueue();
let bannerEl: HTMLElement | null = null;
let pollTimer = 0;
/** Where the board is on screen (page px), for the phase call's spot; null when unknown. */
let boardRect: (() => { y: number; h: number } | null) | null = null;

/** Tell the banner where the board is, so a phase call sits in its upper part (main.ts). */
export function setBannerBoard(fn: () => { y: number; h: number } | null): void {
  boardRect = fn;
}

/**
 * The top of a phase call (px, in the banner's parent): just inside the
 * board's top edge, so it covers the far half and never the near half where
 * the child plays cards. Null keeps the stylesheet's spot.
 */
export function phaseBannerTop(board: { y: number; h: number } | null, parentTop: number): number | null {
  if (!board || !(board.h > 0)) return null;
  return Math.round(board.y - parentTop + board.h * PHASE_TOP_FRAC);
}
/** How far down the board a phase call starts (a fraction of its height). */
export const PHASE_TOP_FRAC = 0.03;

/**
 * A banner's lines: the headline, then smaller detail lines. "\n" splits
 * them, so a long call stays inside the field in landscape, where the hand
 * panel covers the right of the screen.
 */
/**
 * A banner's smaller lines under its head (a show-me clip's "watch for"
 * line, a tip's second sentence): a little over half the head's size, but
 * never under the body text's size (16 px, 18 px in the Golden Age, growing
 * with the text setting). Half a 6vw head alone came to 12.9 to 13.9 px on
 * a phone: readable, but small for a child.
 */
export const BANNER_DETAIL_SIZE = "max(0.55em, var(--fs-md))";

export function bannerLines(text: string): { head: string; details: string[] } {
  const [head, ...details] = text.split("\n");
  return { head, details: details.filter((d) => d.length > 0) };
}

/**
 * A phase call's big picture: two sparks for the last minute, a crown with
 * a small clock for overtime (the game's own icons).
 */
export function phasePicture(kind: PhaseKind): string {
  return kind === "double"
    ? `<span class="phase-pic double" aria-hidden="true">${icon("elixir", "pic-spark")}${icon("elixir", "pic-spark")}</span>`
    : `<span class="phase-pic overtime" aria-hidden="true">${icon("crown-filled", "pic-crown")}<span class="phase-pic-clock">${icon("clock", "pic-clock")}</span></span>`;
}

function draw(item: BannerItem): void {
  bannerEl ??= document.getElementById("banner");
  if (!bannerEl) return;
  const { head, details } = bannerLines(item.text);
  bannerEl.textContent = "";
  if (item.pic) bannerEl.insertAdjacentHTML("beforeend", phasePicture(item.pic));
  const headEl = document.createElement("span");
  headEl.className = "banner-head";
  headEl.textContent = head;
  bannerEl.appendChild(headEl);
  details.forEach((line, i) => {
    const sub = document.createElement("span");
    sub.className = i === 0 ? "banner-line first" : "banner-line";
    sub.textContent = line;
    sub.style.display = "block";
    // A phase call sizes its lines in CSS (the first, the rule that wins, reads biggest).
    if (!item.pic) sub.style.fontSize = BANNER_DETAIL_SIZE;
    bannerEl!.appendChild(sub);
  });
  bannerEl.dataset.priority = item.priority;
  let top: number | null = null;
  if (item.priority === "phase") {
    const parent = (bannerEl.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    top = phaseBannerTop(boardRect?.() ?? null, parent?.top ?? 0);
  }
  bannerEl.style.top = top === null ? "" : `${top}px`;
  bannerEl.classList.remove("show");
  bannerEl.classList.toggle("countdown", item.big);
  bannerEl.classList.toggle("phase", item.priority === "phase");
  void bannerEl.offsetWidth; // restart the CSS animation
  bannerEl.classList.add("show");
}

function schedule(): void {
  window.clearTimeout(pollTimer);
  const at = queue.nextPollAt(performance.now());
  if (at === null) return;
  pollTimer = window.setTimeout(() => {
    const next = queue.poll(performance.now());
    if (next) draw(next);
    schedule();
  }, Math.max(0, at - performance.now()) + 16);
}

/**
 * Show a centre banner. Text must already be translated (pass a tr() result).
 * The legacy boolean second argument means { big: true }.
 */
export function showBanner(text: string, opts: BannerOpts | boolean = {}): void {
  const o: BannerOpts = typeof opts === "boolean" ? { big: opts, priority: opts ? "countdown" : "info" } : opts;
  if (queue.push(text, o, performance.now()) === "show") {
    draw({ text, priority: o.priority ?? "info", big: !!o.big, at: 0, ...(o.pic ? { pic: o.pic } : {}) });
  }
  schedule();
}

/** How often a banner waiting for the countdown looks again (ms). */
export const AFTER_COUNTDOWN_POLL_MS = 200;

/**
 * Show a banner once the countdown is over, while `wanted()` still holds
 * (it then waits its turn behind FIGHT!). A banner shown during the
 * countdown is cut by the next beat and lost: round 10 found a show-me
 * clip's title and tip on screen for under half a second, because the
 * battle's first frame (and so the countdown) started late on a busy
 * tablet. Once the page is gone, `wanted()` says no and nothing shows.
 */
export function showBannerAfterCountdown(text: string, wanted: () => boolean, opts: BannerOpts = {}): void {
  const go = (): void => {
    if (!wanted()) return;
    if (phase === "countdown") {
      window.setTimeout(go, AFTER_COUNTDOWN_POLL_MS);
      return;
    }
    showBanner(text, opts);
  };
  go();
}

/** Forget queued banners (a new match is starting). */
export function clearBanners(): void {
  queue.clear();
  window.clearTimeout(pollTimer);
}

/** A stable stand-in for the bot's trophies: the ladder pairs you with your level. */
export function botTrophies(myTrophies: number): number {
  return Math.max(0, Math.round(myTrophies));
}

/** A "VS" splash before a match: you vs the opponent, 1.6 s. */
export function showVersus(
  opponent: string,
  me: { trophies: number; towerTroop: TowerTroopId; ability: AbilityId },
  foeTrophies = botTrophies(me.trophies),
  /** Our side's name ("You"; a team game's "You and Brave Lion 12", S44). */
  meName?: string,
): void {
  if (reduceMotion()) return;
  document.querySelector(".versus")?.remove();
  const vs = document.createElement("div");
  vs.className = "versus";
  vs.setAttribute("aria-hidden", "true");
  const ability = ABILITIES[me.ability];
  const side = (cls: string, name: string, meta: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = `versus-side ${cls}`;
    const n = document.createElement("div");
    n.className = "versus-name";
    n.textContent = name;
    const m = document.createElement("div");
    m.className = "versus-meta";
    m.innerHTML = meta;
    el.append(n, m);
    return el;
  };
  const mid = document.createElement("div");
  mid.className = "versus-vs";
  mid.textContent = tr("VS", "ضد");
  vs.append(
    side("foe", opponent || tr("Bot", "الروبوت"), `${icon("trophy")} ${fmtNum(foeTrophies)}`),
    mid,
    side(
      "me",
      meName ?? tr("You", "أنت"),
      `${icon("trophy")} ${fmtNum(me.trophies)} ${icon("shield")} ${towerTroopName(me.towerTroop)} · ${tr(ability.name, ability.ar)}`,
    ),
  );
  document.body.appendChild(vs);
  window.setTimeout(() => vs.remove(), 1650);
}

/**
 * `fixedDelay` keeps the versus pause even with reduced motion (the splash
 * itself is skipped): online peers must start counting on the same beat.
 */
export function startCountdown(withVersus = false, fixedDelay = false): void {
  phase = "countdown";
  countdownStep = 4;
  countdownTimer = withVersus && (fixedDelay || !reduceMotion()) ? 1.7 : 0;
  lastMinuteShown = false;
  overtimeShown = false;
  clearBanners();
}

export function tickCountdown(dt: number, audio: SoundEngine): void {
  countdownTimer -= dt;
  if (countdownTimer > 0) return;
  countdownTimer = 0.85;
  countdownStep -= 1;
  if (countdownStep > 0) {
    showBanner(fmtNum(countdownStep), { priority: "countdown", big: true });
    audio.countdownBeep(false);
  } else {
    showBanner(tr("FIGHT!", "انطلق!"), { priority: "countdown", big: true });
    audio.countdownBeep(true);
    phase = "playing";
  }
}

/**
 * Call each phase once as the battle enters it: its banner, its own sound,
 * and the `phase` hook (the board's edge glow and the edition's flourish).
 */
export function checkBanners(battle: BattleState, audio: Pick<SoundEngine, "phaseCall">): void {
  if (battle.result) return;
  if (!lastMinuteShown && battle.time >= DOUBLE_ELIXIR_AT && !battle.overtime) {
    lastMinuteShown = true;
    callPhase("double", battle, audio);
  }
  if (!overtimeShown && battle.overtime) {
    // A battle that jumps straight into overtime (a replay seeked past the
    // last minute) skips the last-minute call: one call, the one that is true now.
    lastMinuteShown = true;
    overtimeShown = true;
    callPhase("overtime", battle, audio);
  }
}

function callPhase(kind: PhaseKind, battle: BattleState, audio: Pick<SoundEngine, "phaseCall">): void {
  showBanner(phaseBannerText(kind, battle), { priority: "phase", pic: kind });
  audio.phaseCall(kind);
  emit("phase", { kind, battle });
}
