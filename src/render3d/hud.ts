import "../ui/styles/hud.css";
import { fmtNum, sparks, sparksAr, sparksEn, tr } from "../ui/i18n";
import type { BattleState, Seat } from "../game/battle";
import { ABILITIES, type AbilityId } from "../game/abilities";
import { icon, type CrestIndex, type IconName } from "../ui/icons";
import type { Side } from "../game/arena";
import { getCard, type CardId } from "../game/cards";
import { cardDisplayName } from "../render/cardNames";
import { blurbText } from "../render/cardBlurbs";
import type { Gift } from "../meta/gifts";
import { CARD_COLOR } from "../render/cardcolors";
import { drawCardArt } from "../render/characters";
import { cardPortrait, kingPortrait } from "./cardportraits";
import { emit, on, pendingSpend, setPresentTimeScale, type MatchEndPayload } from "../app/hooks";
import { resultExtraGroups } from "../app/slots";
import { battleMenuOpen, battleMenuPausing, closeBattleMenu, openBattleMenu } from "../ui/battleMenu";
import { foeHelpPausing } from "../ui/foeCard";
import { getPrefs, onPrefs, reducedMotion } from "../ui/prefs";
import { CARD_ASPECT } from "../ui/layout";
import { rarityPips } from "../ui/rarityPips";
import { isReading, speakerButton, stopReading } from "../ui/readAloud";
import {
  DROP_HINT_GUTTER,
  MATCH_CLOCK,
  PIP_SIZE,
  balancedLines,
  lanePillY,
  pipPlacement,
  type PlaceVerdict,
  type ScreenRect,
  TowerDamageTracker,
  abilitySecondsLeft,
  buildResultStats,
  chargingText,
  clockParts,
  dropHintCenterX,
  goalText,
  hudModel,
  lossCheer,
  lossTip,
  mergeTimeline,
  resultReason,
  type ClockMode,
  type HudModel,
  type Outcome,
  type TimelineEntry,
} from "./hudModel";
import { ResultScreen } from "./result";
import { RESULT_TAP_GUARD_MS, SKIP_GUARD_MS, revealPlan, skipsToCard } from "./celebration";
import { SPARKS_HINT_MS, SparksHintClock, cheapestPlayable, meets, pickHintSpot, sideRoom, sparksHintParts, type HintBox } from "./sparksHint";
import { teamCss } from "./teamColors";
import { ARABIC } from "./theme";
import { CHIP_FIT_MS, chipFitLevel, chipFloor, type FitBox } from "./chipFit";
import { START_CARD_GAP, countdownBox, startCardTop, type SpotBox } from "./startCardSpot";
import { getPhase } from "../ui/banner";
import { INFO_EDGE, INFO_NARROW_W, cardInfoSpot, infoCovers, type Box } from "./cardInfoSpot";

const ABILITY_ICON: Record<AbilityId, IconName> = { rally: "sword", restore: "heart", salvo: "bomb" };

/** How a banner names the opponent. Every field is optional. */
export interface OpponentLabel {
  name?: string;
  /** The name's short form for a small phone's scoreboard (a friend's animal and number). */
  short?: string;
  /** Profile crest index (online opponents). */
  crest?: number;
  trophies?: number;
  /** Short badge text shown when there is no crest (the arena number). */
  badge?: string;
  /** A team game's teammate who has gone (S44): their crest and name dim. */
  away?: boolean;
}

export interface HudCallbacks {
  onSelectCard(id: CardId | null): void;
  /** Release of a card-drag over the field — deploy at these page coords. */
  onDeployAt(clientX: number, clientY: number): void;
  /** "Play again" / "Rematch" on the result screen. */
  onRestart(): void;
  /**
   * The result screen's Play again in other words, read when it shows (an
   * Adventure Trail battle's "Next battle" or "Try again", S38; a Four
   * Banners run's "Next battle" or "Try again", S41); null keeps Play again.
   */
  againLabel?(): string | null;
  /** @deprecated Sound lives in the battle menu now (prefs.muted); see onMuted. */
  onToggleSound?(): boolean;
  /** Fired once when elixir hits the leak threshold (10). */
  onElixirLeak?(): void;
  /** The King's Ability button was pressed. */
  onAbility?(): void;
  /**
   * The moment on the field before the results card (S16): start it for
   * this outcome and say whether it plays (false: no field to play it on).
   */
  onFieldMoment?(outcome: Outcome): boolean;
  /** "OK" on the result screen (and Leave from a free-exit menu). */
  onHome?(): void;
  /** "Open" on the result screen's gift (its id). */
  onOpenGift?(id: string): void;
  /** The match is online: no pause, and "Play again" reads "Rematch". */
  isOnline?(): boolean;
  /** The opponent's banner; null falls back to setOpponentName() or "Bot". */
  opponentLabel?(): OpponentLabel | null;
  /**
   * Team up (S44): the teammate on our banner (crest and nickname), or null
   * in every other battle.
   */
  teammateLabel?(): OpponentLabel | null;
  /** Whose hand and Sparks the HUD shows: 1 for the friend in a team game (S44), else 0. */
  seat?(): Seat;
  /** The player confirmed Forfeit in the battle menu. */
  onForfeit?(): void;
  /** Trophies shown on the player's banner (null hides them). */
  playerTrophies?(): number | null;
  /** Gold and trophies now; the result screen counts up the difference. */
  wallet?(): { gold: number; trophies: number };
  /** Trophies a forfeit costs now (0 = a loss with none); null = free exit. */
  leaveCost?(): number | null;
  /** The sound setting changed in the battle menu (already saved to prefs). */
  onMuted?(muted: boolean): void;
  /**
   * This battle may show the "Sparks full! Play a card!" hint (a player's
   * first battles; never a replay, the sandbox or the tutorial). The
   * Settings switch is checked here too.
   */
  sparksHintAllowed?(): boolean;
}

/** The longest a flying crown takes to reach the scoreboard (main.ts flyCrown: 900 ms), with room to spare. */
export const CROWN_FLIGHT_MAX_MS = 1500;

/** Presentation speed between the last blow and the result screen. */
const SLOW_MO = 0.35;
/**
 * A finger (or pen) holding a hand card this long, and this still, opens the
 * card's info. 450 ms (a phone's own long press) also caught children who
 * press a card and stop to choose where to drag it; 800 ms is a hold on
 * purpose, still under a second. A mouse never opens it this way: it has
 * the rest tip below.
 */
export const LONG_PRESS_MS = 800;
export const LONG_PRESS_SLOP_PX = 8;
/**
 * A mouse resting this long, and this still, on a hand card shows its info
 * (at the next frame after it). A pointer on its way to the board crosses a
 * card in a fraction of this and a short stop to aim stays under it; a child
 * who stops to look gets the tip in a little over half a second.
 */
export const HOVER_REST_MS = 600;
export const HOVER_SLOP_PX = 6;
/** How long the refused-drop label and the KING "Charging" bubble stay up. */
const DROP_HINT_MS = 1200;
const CHARGING_MS = 1500;
/** A lane label narrower than this (px) stacks its padlock over the words. */
const LANE_PILL_NARROW = 150;
/**
 * How long the challenge goal card stays up after the match starts. Counted
 * from the first frame it is drawn on (round 11): while the battle is still
 * being built (a slow tablet, the characters loading) the time does not run.
 */
export const GOAL_CARD_MS = 5200;
/** A goal card with a hint on it stays longer, to be read. */
export const GOAL_HINT_MS = 9000;
/** One frame counts for at most this long towards the start card's time (a stall while the battle is built counts for little). */
export const GOAL_FRAME_CAP_MS = 250;
/** While read-aloud reads the start card, it looks again this often before it goes. */
const GOAL_READ_WAIT_MS = 300;
/** Replay speeds offered by the pill under the clock. */
export const REPLAY_SPEEDS = [1, 2, 4] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent.appendChild(node);
  return node;
}

/**
 * Backing width (CSS px) of the hand's card art. CSS sizes the canvas to its
 * card (up to 112px wide in the desktop side panel), so this only sets how
 * sharp the art stays at that size.
 */
const HAND_ART_W = 112;
/** The Next card's art width (drawn at up to 2x; shown 36 to 64 px wide). */
const NEXT_ART_W = 64;
/** The Next card's arrow: a chevron pointing into the hand (CSS turns it for the side panels). */
const NEXT_ARROW_SVG =
  '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="#f5c24a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** The hand's cards are small, so their art zooms in on the character (1 = the whole figure). */
const HAND_ART_ZOOM = 1.16;

/**
 * A full-bleed card portrait, `aspect` tall for its width (3:4 in the info
 * bubble, 4:5 in the hand): the card's colour as a lit backdrop, the
 * pre-rendered 3D character or spell picture cropped to fill it.
 * `zoom` over 1 crops in on the character's head and body.
 */
function handCardCanvas(id: CardId, w = 72, aspect = 4 / 3, zoom = 1): HTMLCanvasElement {
  const h = Math.round(w * aspect);
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, (typeof devicePixelRatio !== "undefined" ? devicePixelRatio : 1) || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.className = "card-art";
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);
  const base = CARD_COLOR[id];
  const g = ctx.createRadialGradient(w * 0.5, h * 0.3, w * 0.05, w * 0.5, h * 0.55, h * 0.75);
  g.addColorStop(0, "#ffffff40");
  g.addColorStop(0.3, base);
  g.addColorStop(1, "#0a0e16");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const portrait = cardPortrait(id);
  if (portrait) {
    // Fill the frame: the square render scaled to the card's height and
    // centred, so the sides crop and the whole figure stays in view; a zoom
    // crops the feet before the head.
    const s = h * 0.96 * zoom;
    ctx.drawImage(portrait, (w - s) / 2, (h - s) * 0.4, s, s);
  } else {
    drawCardArt(ctx, id, w / 2, h * 0.46, w * 0.6 * zoom);
  }
  // Floor shade so the cost droplet always reads.
  const shade = ctx.createLinearGradient(0, h * 0.62, 0, h);
  shade.addColorStop(0, "rgba(6,10,22,0)");
  shade.addColorStop(1, "rgba(6,10,22,0.55)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

interface CardSlot {
  btn: HTMLButtonElement;
  cost: HTMLElement;
  veil: HTMLElement;
  need: HTMLElement;
}

/** A replay speed button's words: "2x" / "٢x" (under the Numbers choice). */
function labelReplaySpeed(b: HTMLButtonElement, speed: number): void {
  b.textContent = tr(`${speed}x`, `${fmtNum(speed)}x`);
  b.setAttribute("aria-label", tr(`Speed ${speed}x`, `السرعة ${fmtNum(speed)}x`));
}

/** DOM HUD layered over the 3D stage: clock, crowns, cards, elixir. */
/**
 * The replay pill's top: from `top`, pushed down past every box in `parts`
 * it would cover (8 px under each), for a pill `w` x `h` at `left`.
 */
export function pillTop(top: number, left: number, w: number, h: number, parts: readonly FitBox[]): number {
  for (let moved = true, guard = 0; moved && guard < 12; guard++) {
    moved = false;
    for (const r of parts) {
      if (left < r.x1 && left + w > r.x0 && top < r.y1 && top + h > r.y0) {
        top = r.y1 + 8;
        moved = true;
      }
    }
  }
  return top;
}


/** The start card's words: a line in bold, a line under it, and a hint. */
export interface StartCardWords {
  head: string;
  sub: string | null;
  hint: string | null;
  /**
   * A picture inside the hint, in place of its "{pic}" (round 11: the lane
   * shield's own picture and word, as on its button, which shows only the
   * picture on a small phone with bigger text).
   */
  hintPic?: { icon: IconName; word: string };
}

/** Fill a hint's span: its words, with the picture and its word where "{pic}" stands. */
export function hintWords(into: HTMLElement, text: string, pic?: { icon: IconName; word: string }): void {
  const at = pic ? text.indexOf("{pic}") : -1;
  if (!pic || at < 0) {
    into.textContent = text.replace("{pic}", pic?.word ?? "");
    return;
  }
  into.append(document.createTextNode(text.slice(0, at)));
  const chip = el("span", "hud-goal__pic", into);
  chip.innerHTML = icon(pic.icon);
  el("span", "", chip).textContent = pic.word;
  into.append(document.createTextNode(text.slice(at + "{pic}".length)));
}

export class Hud {
  private readonly clock: HTMLElement;
  private readonly playerCrowns: HTMLElement;
  private readonly enemyCrowns: HTMLElement;
  private readonly playerCrownsWrap: HTMLElement;
  private readonly enemyCrownsWrap: HTMLElement;
  private readonly playerBadge: HTMLElement;
  private readonly playerName: HTMLElement;
  private readonly playerTrophies: HTMLElement;
  /** Team up (S44): the teammate's crest beside ours, and their nickname under our name. */
  private readonly mateBadge: HTMLElement;
  private readonly mateName: HTMLElement;
  private readonly enemyBadge: HTMLElement;
  private readonly enemyName: HTMLElement;
  private readonly enemyTrophies: HTMLElement;
  private readonly menuToggle: HTMLButtonElement;
  private readonly elixirRow: HTMLElement;
  private readonly elixirBar: HTMLElement;
  private readonly elixirNum: HTMLElement;
  private readonly multTag: HTMLElement;
  private readonly handRow: HTMLElement;
  private readonly slots: CardSlot[] = [];
  private readonly nextWrap: HTMLElement;
  private readonly nextArt: HTMLElement;
  private readonly abilityBtn: HTMLButtonElement;
  /** Your King's face in the KING ring (S27), when it could be drawn. */
  private readonly abilityFace: HTMLElement;
  /** The capture the face was last drawn from. */
  private faceSrc: HTMLCanvasElement | null = null;
  private readonly abilityIcon: HTMLElement;
  private readonly abilityBubble: HTMLElement;
  private readonly result: ResultScreen;
  private readonly clockTime: HTMLElement;
  /** The clock's word ("OVERTIME", "SURVIVE"), kept whole on one line, and its time. */
  private readonly clockWord: HTMLElement;
  private readonly clockNum: HTMLElement;
  private readonly clockHint: HTMLElement;
  /** The phase chip under the clock (last minute, overtime) and its parts. */
  private readonly phaseChip: HTMLElement;
  private readonly chipIcon: HTMLElement;
  private readonly chipHead: HTMLElement;
  private readonly chipSub: HTMLElement;
  /** A hand card's info (the mouse's rest tip and the finger's hold bubble), and the card it is for. */
  private readonly cardBubble: HTMLElement;
  private infoBtn: HTMLElement | null = null;
  /** The card the mouse rests on, its rest timer and where the rest began (page px). */
  private hoverBtn: HTMLElement | null = null;
  private hoverTimer = 0;
  private hoverX = 0;
  private hoverY = 0;
  /** Counts every new start of a rest (and every end), so a frame-late check knows whether the rest held. */
  private hoverGen = 0;
  /** A card the mouse pressed: no rest tip on it until the pointer leaves it. */
  private pressedOn: HTMLElement | null = null;
  /** "Sparks full! Play a card!" over the hand, and when it goes. */
  private readonly sparksHintEl: HTMLElement;
  private readonly sparksClock = new SparksHintClock();
  private sparksHintTimer = 0;
  private nudgedSlot: HTMLElement | null = null;
  private readonly goalCard: HTMLElement;
  private readonly replayPill: HTMLElement;
  /** The clock mode for one battle (a challenge's survive goal); any other battle reads the match clock. */
  private clockGoal: { battle: BattleState; mode: ClockMode } | null = null;
  /** A goal battle's card rule (S39): cards it says no to rest, dimmed, in the hand. */
  private cardGate: { battle: BattleState; allows: (id: CardId) => boolean } | null = null;
  private onReplaySpeed: ((speed: ReplaySpeed) => void) | null = null;
  /** The replay battle the speed pill belongs to; any other battle hides it. */
  private replayBattle: BattleState | null = null;
  private pillPlacedAt = 0;
  /** When the start card's spot was last checked (it keeps its spot while that stays clear). */
  private goalCheckedAt = -Infinity;
  private chargingTimer = 0;
  /** The placement verdict pip and the "lane opened" label (one element each, made on first use). */
  private pipEl: HTMLDivElement | null = null;
  private pillEl: HTMLDivElement | null = null;
  private pillId = -1;
  /** The pocket width the label was last fitted to (px), and its size then: read once per fit, not per frame. */
  private pillFitW = -1;
  private pillW = 0;
  private pillH = 0;
  private goalTimer = 0;
  /** The start card's time on screen so far (ms, from the frames it was drawn on), and its last frame (0: none yet). */
  private goalShownMs = 0;
  private goalLastFrame = 0;
  private reason: string | null = null;

  private prev: HudModel | null = null;
  private selected: CardId | null = null;
  private battle: BattleState | null = null;
  private mySide: Side = "player";
  private opponentName: string | null = null;
  /** The towers' health bars on screen (page px), for the phase chip's fit (main.ts, from the scene). */
  private barBoxes: (() => readonly FitBox[]) | null = null;
  /** The chip must be fitted again (new words, a resize, a text size) before the next frame's check. */
  private chipFitDirty = true;
  private chipFitAt = -Infinity;

  // Match bookkeeping for the result screen.
  private readonly tracker = new TowerDamageTracker();
  private timeline: TimelineEntry[] = [];
  private lastEnd: MatchEndPayload | null = null;
  private walletAtStart: { gold: number; trophies: number } | null = null;
  private resultEntered = false;
  private revealAt = 0;
  /** Crowns flying to each scoreboard now, and the count each shows (S16: it changes as they land). */
  private crownFlights = { player: 0, enemy: 0 };
  private crownsShown = { player: -1, enemy: -1 };
  private revealTimer = 0;
  /** When the match finished (performance.now()), and the listeners a tap or key skips to the card with. */
  private finishedAt = 0;
  private skipOff: (() => void) | null = null;
  /** The card came early on a skip: its buttons wait a moment (RESULT_TAP_GUARD_MS). */
  private skipped = false;

  constructor(
    topbar: HTMLElement,
    bottom: HTMLElement,
    overlay: HTMLElement,
    private readonly cb: HudCallbacks,
  ) {
    topbar.classList.add("v2");
    bottom.classList.add("v2");
    bottom.parentElement?.classList.add("hud-v2");

    // ---- Top bar: two name banners, the clock, the menu.
    const banner = (side: "player" | "enemy"): {
      wrap: HTMLElement;
      badge: HTMLElement;
      name: HTMLElement;
      trophies: HTMLElement;
      count: HTMLElement;
      mateBadge: HTMLElement;
      mateName: HTMLElement;
    } => {
      const wrap = el("div", `crowns ${side}`, topbar);
      const badge = el("span", "hud-badge", wrap);
      badge.setAttribute("aria-hidden", "true");
      // Team up (S44): the teammate's crest beside ours (kept on the smallest
      // phones, where the names give way), their nickname under our name.
      const mateBadge = el("span", "hud-badge hud-mate", wrap);
      mateBadge.setAttribute("aria-hidden", "true");
      mateBadge.hidden = true;
      const text = el("span", "hud-who", wrap);
      const name = el("span", "pname", text);
      const trophies = el("span", "ptrophies", text);
      const mateName = el("span", "pmate", text);
      mateName.hidden = true;
      const crown = el("span", "hud-crown", wrap);
      crown.innerHTML = icon("crown");
      crown.setAttribute("aria-hidden", "true");
      const count = el("span", "crown-count", wrap);
      count.textContent = fmtNum(0);
      return { wrap, badge, name, trophies, count, mateBadge, mateName };
    };
    const foe = banner("enemy");
    const me = banner("player");
    this.enemyCrownsWrap = foe.wrap;
    this.enemyBadge = foe.badge;
    this.enemyName = foe.name;
    this.enemyTrophies = foe.trophies;
    this.enemyCrowns = foe.count;
    this.playerCrownsWrap = me.wrap;
    this.playerBadge = me.badge;
    this.playerName = me.name;
    this.playerTrophies = me.trophies;
    this.playerCrowns = me.count;
    this.mateBadge = me.mateBadge;
    this.mateName = me.mateName;

    this.clock = el("div", "clock", topbar);
    this.clock.setAttribute("role", "timer");
    this.clock.setAttribute("aria-label", tr("Time remaining", "الوقت المتبقي"));
    this.clock.dataset.label = tr("Time left", "الوقت المتبقي");
    this.clockTime = el("span", "clock-time", this.clock);
    this.clockWord = el("span", "clock-word", this.clockTime);
    this.clockWord.hidden = true;
    this.clockNum = el("span", "clock-num", this.clockTime);
    // The phase chip under the clock, for the whole phase: "x2 Sparks" in
    // the last minute, "x3 Sparks / Next tower wins!" in overtime, with how a
    // tie is broken in a smaller line under it.
    this.phaseChip = el("span", "phase-chip", this.clock);
    this.phaseChip.setAttribute("role", "status");
    this.phaseChip.dir = ARABIC ? "rtl" : "ltr"; // the band stays left to right; its words read their own way
    this.phaseChip.hidden = true;
    const chipRow = el("span", "phase-chip-row", this.phaseChip);
    this.chipIcon = el("span", "phase-chip-icon", chipRow);
    this.chipIcon.setAttribute("aria-hidden", "true");
    this.chipHead = el("b", "phase-chip-head", chipRow);
    this.chipSub = el("span", "phase-chip-sub", this.phaseChip);
    this.clockHint = el("span", "clock-hint", this.phaseChip);
    this.clockHint.hidden = true;

    const menuWrap = el("div", "battle-menu", topbar);
    this.menuToggle = el("button", "menu-toggle", menuWrap);
    this.menuToggle.type = "button";
    this.menuToggle.setAttribute("aria-label", tr("Battle menu", "قائمة المعركة"));
    this.menuToggle.setAttribute("aria-haspopup", "dialog");
    this.menuToggle.innerHTML = "<span></span><span></span><span></span>";
    this.menuToggle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.openMenu();
    });

    // ---- Bottom tray: the elixir rail, then Next (over the chat bubble), the
    // hand and KING in one row (the wide layout re-places them, see hud.css).
    this.nextWrap = el("div", "hud-next", bottom);
    this.nextWrap.setAttribute("role", "img");
    el("div", "hud-next-label", this.nextWrap).textContent = tr("Next", "التالية");
    this.nextArt = el("div", "hud-next-art", this.nextWrap);
    // A small arrow on the card's edge points into the hand (S27): no reading needed.
    const arrow = el("span", "hud-next-arrow", this.nextArt);
    arrow.setAttribute("aria-hidden", "true");
    arrow.innerHTML = NEXT_ARROW_SVG;

    this.abilityBtn = el("button", "hud-ability", bottom);
    this.abilityBtn.type = "button";
    this.abilityBtn.dataset.tut = "ability";
    this.abilityBtn.hidden = true;
    this.abilityBtn.innerHTML =
      '<svg class="hud-ring" viewBox="0 0 56 56" aria-hidden="true">' +
      '<circle class="hud-ring-track" cx="28" cy="28" r="25"/>' +
      '<circle class="hud-ring-fill" cx="28" cy="28" r="25" pathLength="100"/></svg>';
    // Your King's face fills the ring, in a rim of your team's colour; the
    // power's own icon (sword, heart or bomb) is a badge on the ring (S27).
    this.abilityFace = el("span", "hud-ability-face", this.abilityBtn);
    this.abilityFace.setAttribute("aria-hidden", "true");
    this.abilityIcon = el("span", "hud-ability-icon", this.abilityBtn);
    el("span", "hud-ability-label", this.abilityBtn).textContent = tr("KING", "الملك");
    // Keyboard hint (shown only with a mouse; see hud.css).
    const qKey = el("span", "key-chip hud-key", this.abilityBtn);
    qKey.textContent = "Q";
    qKey.setAttribute("aria-hidden", "true");
    // "Charging… 20s" when KING is tapped before it is ready.
    this.abilityBubble = el("span", "hud-ability-bubble", this.abilityBtn);
    this.abilityBubble.setAttribute("role", "status");
    this.abilityBubble.hidden = true;
    this.abilityBtn.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      this.cb.onAbility?.();
    });

    this.handRow = el("div", "hand-row", bottom);
    this.handRow.setAttribute("role", "group");
    this.handRow.setAttribute("aria-label", tr("Card hand", "البطاقات في يدك"));

    // A card's info: name, Sparks cost and its one line, in a small box kept
    // off the board (cardInfoSpot.ts). A mouse gets it by resting on a card,
    // a finger by holding a card still; the Settings switch "Card tips"
    // turns both off.
    this.cardBubble = el("div", "card-bubble", bottom);
    this.cardBubble.setAttribute("role", "tooltip");
    this.cardBubble.dir = ARABIC ? "rtl" : "ltr";
    this.cardBubble.hidden = true;

    // "Sparks full! Play a card!": a new player's gentle hint (sparksHint.ts).
    this.sparksHintEl = el("div", "sparks-hint", bottom);
    this.sparksHintEl.setAttribute("role", "status");
    this.sparksHintEl.hidden = true;

    for (let i = 0; i < 4; i++) {
      const btn = el("button", "card", this.handRow);
      btn.type = "button";
      btn.setAttribute("aria-label", tr(`Card slot ${i + 1}`, `خانة البطاقة ${fmtNum(i + 1)}`));
      // A mouse: the info once the pointer rests on the card (restHover).
      btn.addEventListener("pointerenter", (ev) => this.restHover(btn, ev));
      btn.addEventListener("pointermove", (ev) => this.restHover(btn, ev));
      btn.addEventListener("pointerleave", (ev) => {
        if (ev.pointerType !== "mouse") return;
        if (this.pressedOn === btn) this.pressedOn = null;
        this.endHover(btn);
      });
      // Select on pointerdown so the same press rolls straight into a drag
      // onto the field. Keep the (implicit) pointer capture on the card so
      // every pointermove/up of the gesture is delivered — they bubble to the
      // window handlers that move the ghost and deploy on release.
      // A finger held still for LONG_PRESS_MS instead shows the card's info
      // and puts the card down. If the finger then moves (young players
      // press first and choose where to go after), the info closes and the
      // card is picked up again, so letting go places it. A hold that stays
      // still only ever shows the info. With Card tips off, a hold is just a
      // press. A mouse press never opens it (the mouse has the rest tip).
      let downX = 0;
      let downY = 0;
      let pressId = -1;
      let pressCard: CardId | null = null;
      let pressTimer = 0;
      let longPressed = false;
      // A press on the card that is already armed: only a tap (released
      // within 16 px) puts it down. A drag from it keeps it armed and
      // deploys on release, so a retry after "Your side only!" works.
      let tapDeselect = false;
      const cancelPress = (): void => {
        window.clearTimeout(pressTimer);
        pressTimer = 0;
      };
      btn.addEventListener("pointerdown", (ev) => {
        const id = btn.dataset.card as CardId | undefined;
        // A press ends a rest tip, and none comes back on this card until the mouse leaves it.
        if (ev.pointerType === "mouse") this.pressedOn = btn;
        this.endHover(null);
        if (!id) return;
        ev.preventDefault();
        downX = ev.clientX;
        downY = ev.clientY;
        pressId = ev.pointerId;
        pressCard = id;
        longPressed = false;
        cancelPress();
        if (ev.button === 0 && ev.pointerType !== "mouse" && getPrefs().cardTips) {
          pressTimer = window.setTimeout(() => {
            pressTimer = 0;
            if (this.battle?.result) return; // the match ended during the hold
            longPressed = true;
            tapDeselect = false;
            btn.classList.remove("dragging");
            this.cb.onSelectCard(null); // info, not a pick: nothing stays armed
            this.showCardBubble(id, btn, "hold");
          }, LONG_PRESS_MS);
        }
        const selecting = this.selected !== id;
        tapDeselect = !selecting;
        if (selecting) this.cb.onSelectCard(id);
        btn.classList.add("dragging");
      });
      // Movement cancels the long-press (window-level: a mouse press is not
      // captured). After a long press, the same movement picks the card back
      // up: the bubble closes and the drag goes on as if it had never paused.
      window.addEventListener("pointermove", (ev) => {
        if ((!pressTimer && !longPressed) || ev.pointerId !== pressId) return;
        const dx = ev.clientX - downX;
        const dy = ev.clientY - downY;
        if (dx * dx + dy * dy < LONG_PRESS_SLOP_PX * LONG_PRESS_SLOP_PX) return;
        if (pressTimer) {
          cancelPress();
          return;
        }
        longPressed = false;
        this.hideCardBubble();
        // The hand may have changed under the bubble (the card was played by
        // a key, or the match ended): only a card still in this slot comes back.
        if (pressCard && btn.dataset.card === pressCard && !this.battle?.result) {
          if (this.selected !== pressCard) this.cb.onSelectCard(pressCard);
          btn.classList.add("dragging");
        }
      });
      const endDrag = (ev: PointerEvent): void => {
        cancelPress();
        btn.classList.remove("dragging");
        if (longPressed) {
          longPressed = false;
          this.hideCardBubble();
          return;
        }
        const dx = ev.clientX - downX;
        const dy = ev.clientY - downY;
        const deselect = tapDeselect;
        tapDeselect = false;
        if (Math.sqrt(dx * dx + dy * dy) > 16) this.cb.onDeployAt(ev.clientX, ev.clientY);
        else if (deselect) this.cb.onSelectCard(null);
      };
      btn.addEventListener("pointerup", endDrag);
      btn.addEventListener("pointercancel", () => {
        cancelPress();
        longPressed = false;
        tapDeselect = false;
        this.hideCardBubble();
        btn.classList.remove("dragging");
      });
      // A mouse released off the card still ends its info press.
      window.addEventListener("pointerup", (ev) => {
        if (!longPressed || ev.pointerId !== pressId) return;
        longPressed = false;
        this.hideCardBubble();
      });
      // A long touch must not open the browser's own menu or text callout.
      btn.addEventListener("contextmenu", (ev) => ev.preventDefault());
      const cost = document.createElement("div");
      cost.className = "card-cost";
      // Charge veil: a static gradient driven by --charge (0..100).
      const veil = document.createElement("div");
      veil.className = "elixir-veil";
      // A spark and the Sparks still missing ("not yet", never a "+N" that
      // reads as a bonus); CSS draws the number. Hidden once playable.
      const need = document.createElement("div");
      need.className = "card-need";
      need.innerHTML = icon("elixir");
      this.slots.push({ btn, cost, veil, need });
    }

    // The chat bubble (built by main.ts in the stage) lives in the tray too,
    // under Next, so it never covers a tile of the board.
    const emotes = document.getElementById("emotes");
    if (emotes) bottom.appendChild(emotes);

    // The elixir rail runs along the tray's top edge, droplet first.
    this.elixirRow = el("div", "elixir-row", bottom);
    this.elixirRow.dataset.tut = "elixir";
    this.elixirRow.setAttribute("role", "group");
    this.elixirRow.setAttribute("aria-label", tr("Sparks", "الشرارات"));
    this.elixirNum = el("div", "elixir-num", this.elixirRow);
    this.elixirNum.setAttribute("aria-hidden", "true");
    this.elixirBar = el("div", "elixir-bar", this.elixirRow);
    this.elixirBar.setAttribute("role", "progressbar");
    this.elixirBar.setAttribute("aria-label", tr("Sparks", "الشرارات"));
    this.elixirBar.setAttribute("aria-valuemin", "0");
    this.elixirBar.setAttribute("aria-valuemax", "10");
    el("div", "elixir-fill", this.elixirBar);
    this.multTag = el("div", "x2-tag", this.elixirBar);
    this.multTag.setAttribute("aria-hidden", "true");

    this.result = new ResultScreen(overlay);

    // Challenge goal: a card under the top bar for the first seconds.
    this.goalCard = el("div", "hud-goal", bottom.parentElement ?? bottom);
    this.goalCard.setAttribute("role", "status");
    this.goalCard.hidden = true;

    // Replay speed: one big 1x / 2x / 4x pill, placed under the clock.
    this.replayPill = document.createElement("div");
    this.replayPill.className = "replay-pill";
    this.replayPill.setAttribute("role", "group");
    this.replayPill.setAttribute("aria-label", tr("Replay speed", "سرعة الإعادة"));
    this.replayPill.hidden = true;
    const pillIcon = el("span", "replay-pill-icon", this.replayPill);
    pillIcon.innerHTML = icon("fast");
    pillIcon.setAttribute("aria-hidden", "true");
    for (const speed of REPLAY_SPEEDS) {
      const b = el("button", "replay-speed", this.replayPill);
      b.type = "button";
      b.dataset.speed = String(speed);
      labelReplaySpeed(b, speed);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setReplaySpeed(speed);
        this.onReplaySpeed?.(speed);
        b.blur();
      });
    }
    document.body.appendChild(this.replayPill);
    window.addEventListener("resize", () => {
      this.chipFitDirty = true;
      this.placeReplayPill(true);
      this.placeGoalCard(false, false);
      if (this.infoBtn && !this.cardBubble.hidden) this.placeCardBubble(this.infoBtn);
    });

    // ---- Hooks: match lifecycle, tower damage, slow-mo and pause.
    on("matchStart", (p) => this.beginBattle(p.battle, p.mySide, true));
    on("battleEvent", ({ ev, mySide }) => {
      const b = this.battle;
      if (!b) return;
      this.tracker.noteEvent(ev, b.time);
      if (ev.type === "death" && (ev.kind === "princess-tower" || ev.kind === "king-tower")) {
        this.timeline.push({ t: b.time, mine: ev.side === mySide, tower: ev.kind === "king-tower" ? "king" : "princess" });
      }
    });
    on("matchEnd", (p) => {
      this.lastEnd = p;
    });
    onPrefs(() => {
      this.chipFitDirty = true;
      this.refreshLabels();
      if (!getPrefs().cardTips) {
        this.endHover(null);
        this.hideCardBubble();
      }
      // The colour-blind palette repaints the King's rim and coat.
      if (!this.abilityBtn.hidden) this.showKingFace();
    });
    setPresentTimeScale(() => {
      // The battle menu and a battle help card (S30) pause a solo battle.
      if (battleMenuPausing() || foeHelpPausing()) return 0;
      return this.revealAt > 0 && performance.now() < this.revealAt ? SLOW_MO : 1;
    });
    this.refreshLabels();
  }

  /**
   * Your King's face in the KING ring, framed by your team's colour (the
   * colour-blind palette's too). Without a face (no WebGL for the capture)
   * the ring keeps its power's icon in the middle, as before.
   */
  private showKingFace(): void {
    this.abilityBtn.style.setProperty("--king-rim", teamCss("player", "main"));
    const face = kingPortrait();
    if (face && face !== this.faceSrc) {
      this.faceSrc = face;
      // One cached capture, drawn into this ring's own canvas.
      const c = document.createElement("canvas");
      c.width = face.width;
      c.height = face.height;
      c.getContext("2d")?.drawImage(face, 0, 0);
      this.abilityFace.replaceChildren(c);
    }
    this.abilityBtn.classList.toggle("has-face", !!face);
  }

  setSelected(id: CardId | null): void {
    this.selected = id;
    if (id !== null) {
      this.endHover(null); // a pick takes a rest tip away at once
      this.hideSparksHint(); // and "Play a card!": the child is playing one
    }
    for (const s of this.slots) {
      s.btn.classList.toggle("selected", id !== null && s.btn.dataset.card === id);
      if (!id) s.btn.classList.remove("dragging");
    }
  }

  /**
   * A fallen tower's crown is flying to `side`'s scoreboard (main.ts
   * flyCrown): the count there waits for it, then changes and pops as it
   * lands (call the function this returns). Before S16 it bumped about
   * 0.9 s early.
   */
  crownFlying(side: "player" | "enemy"): () => void {
    const battle = this.battle;
    this.crownFlights[side]++;
    let landed = false;
    const land = (): void => {
      if (landed) return;
      landed = true;
      window.clearTimeout(safety);
      if (battle !== this.battle) return; // a new match began meanwhile: beginBattle reset the count
      this.crownFlights[side] = Math.max(0, this.crownFlights[side] - 1);
      this.showCrowns(side, true);
    };
    // Never a count left behind: a flight that does not report lands anyway.
    const safety = window.setTimeout(land, CROWN_FLIGHT_MAX_MS);
    return land;
  }

  /** Write a scoreboard's crowns as the match has them (popping when they grew), unless one is still flying in. */
  private showCrowns(side: "player" | "enemy", landing = false): void {
    const m = this.prev;
    if (!m) return;
    const n = side === "player" ? m.crowns.me : m.crowns.them;
    const shown = this.crownsShown[side];
    if (n === shown) return;
    if (n > shown && this.crownFlights[side] > 0 && !landing) return;
    (side === "player" ? this.playerCrowns : this.enemyCrowns).textContent = fmtNum(n);
    this.crownsShown[side] = n;
    if (n > shown && shown >= 0) this.popCrowns(side);
  }

  /** Pop the crown counter for a side (tower just fell). */
  popCrowns(side: "player" | "enemy"): void {
    const wrap = side === "player" ? this.playerCrownsWrap : this.enemyCrownsWrap;
    const count = side === "player" ? this.playerCrowns : this.enemyCrowns;
    wrap.classList.remove("crown-pop");
    count.classList.remove("crown-pop");
    void wrap.offsetWidth;
    wrap.classList.add("crown-pop");
    count.classList.add("crown-pop");
  }

  /** Reward summary text (settlement); only its words are shown, numbers count up. */
  private reward: string | null = null;
  /** The gift this match earned (shown on the result screen), or null. */
  private rewardGift: Gift | null = null;
  /** The fixed reward a loss pays (gold), or 0. */
  private rewardBonus = 0;

  setReward(text: string | null): void {
    this.reward = text;
    if (text === null) {
      this.rewardGift = null;
      this.rewardBonus = 0;
    }
  }

  /** The gift a ladder match earned (null: none) and a loss's fixed gold. */
  setRewardGift(gift: Gift | null, bonusGold = 0): void {
    this.rewardGift = gift;
    this.rewardBonus = Math.max(0, Math.floor(bonusGold));
  }

  /**
   * Shake the elixir row (can't afford) or the KING ring (not charged yet;
   * it also pops a "Charging… Ns" bubble). The KING never shakes the elixir
   * bar: its charge is not elixir. A bad spot shakes nothing in the hand:
   * its answer is on the field (the placement map, the words at the finger).
   */
  flashError(kind: "elixir" | "ability"): void {
    const target = kind === "elixir" ? this.elixirRow : this.abilityBtn;
    if (kind === "ability" && this.abilityBtn.hidden) return;
    target.classList.remove("error-shake");
    void target.offsetWidth; // restart the animation
    target.classList.add("error-shake");
    if (kind === "ability") this.showCharging();
  }

  /** The "Charging… Ns" bubble over KING, with N from the local side's meter. */
  private showCharging(): void {
    const b = this.battle;
    const secs = b ? abilitySecondsLeft(b, this.mySide) : null;
    if (secs === null || secs <= 0) return;
    this.abilityBubble.innerHTML = icon("hourglass");
    this.abilityBubble.appendChild(document.createTextNode(chargingText(secs)));
    this.abilityBubble.hidden = false;
    this.restartAnim(this.abilityBubble, "pop");
    window.clearTimeout(this.chargingTimer);
    this.chargingTimer = window.setTimeout(() => {
      this.abilityBubble.hidden = true;
    }, CHARGING_MS);
  }

  /**
   * A refused drop, said at the finger: a floating label at page point
   * (x, y) for 1.2 s ("Your side only!").
   */
  dropHint(text: string, clientX: number, clientY: number): void {
    document.querySelectorAll(".drop-hint").forEach((n) => n.remove());
    const label = document.createElement("div");
    label.className = "drop-hint";
    label.dir = "auto";
    label.setAttribute("role", "status");
    label.textContent = text;
    const vw = window.innerWidth;
    // At most 300px wide (and never wider than the screen less its gutters).
    label.style.setProperty("--half", `${Math.min(150, vw / 2 - DROP_HINT_GUTTER)}px`);
    label.style.left = "0px";
    label.style.top = `${Math.max(56, clientY - 56)}px`;
    document.body.appendChild(label);
    // Centred on the finger whenever its real width fits there.
    label.style.left = `${dropHintCenterX(clientX, label.offsetWidth, vw)}px`;
    window.setTimeout(() => label.remove(), DROP_HINT_MS);
  }

  /**
   * The verdict pip over the pointer while a card is held: a tick (yes), a
   * no-entry sign (no) or an hourglass (wait: the spot is fine, the elixir is
   * not). Shapes and sizes differ, so colour is never the only cue. One
   * element, reused; null hides it.
   */
  placePip(v: PlaceVerdict | null, x: number, y: number, pointerType: string, field: ScreenRect): void {
    if (!v) {
      if (this.pipEl) this.pipEl.hidden = true;
      return;
    }
    if (!this.pipEl) {
      const pip = document.createElement("div");
      pip.className = "place-pip";
      pip.setAttribute("aria-hidden", "true");
      document.body.appendChild(pip);
      this.pipEl = pip;
    }
    const pip = this.pipEl;
    if (pip.dataset.kind !== v) {
      pip.dataset.kind = v;
      pip.innerHTML = icon(`place-${v}`);
      pip.style.setProperty("--pip-yes", teamCss("player", "dark")); // the colour-blind palette's blue too
    }
    const at = pipPlacement(x, y, pointerType, field, PIP_SIZE[v]);
    const left = `${Math.round(at.x)}px`;
    const top = `${Math.round(at.y)}px`;
    if (pip.style.left !== left) pip.style.left = left;
    if (pip.style.top !== top) pip.style.top = top;
    if (pip.hidden) pip.hidden = false;
  }

  /**
   * "Drop troops here now!" with an open padlock, over a pocket that just
   * opened. Rebuilt only when `id` (the reveal) changes, so its pop plays
   * once; fades out from `age` 3.75 s; null removes it. With `room` (the
   * pocket band it may use, screen y) and `avoid` (the held card's preview
   * on screen), it steps to the band's top or bottom instead of hiding the
   * ghost, the hover disc or a spell's aim ring (hudModel lanePillY).
   */
  lanePill(
    box: { x: number; y: number; maxW: number } | null,
    text: string,
    still: boolean,
    id: number,
    age: number,
    room: { top: number; bottom: number } | null = null,
    avoid: ScreenRect | null = null,
  ): void {
    if (!box) {
      this.pillEl?.remove();
      this.pillEl = null;
      this.pillId = -1;
      return;
    }
    if (!this.pillEl || this.pillId !== id) {
      this.pillEl?.remove();
      const pill = document.createElement("div");
      pill.className = "lane-pill" + (still ? " still" : "");
      pill.setAttribute("role", "status");
      pill.dir = "auto";
      pill.innerHTML = icon("unlock");
      // Bare text nodes and a <br>, not spans: under Golden Age every span is
      // its own bidi isolate (unicode-bidi: plaintext), which would hide the
      // Arabic from dir="auto" and leave the padlock at the END of the line.
      // The <br> (the most even word gap) only shows when the words need two
      // lines (.two), so the pill shrink-wraps them.
      const [first, second] = balancedLines(text);
      pill.appendChild(document.createTextNode(second ? `${first} ` : first));
      if (second) pill.append(document.createElement("br"), document.createTextNode(second));
      pill.style.setProperty("--pill-bg", teamCss("player", "dark"));
      document.body.appendChild(pill);
      this.pillEl = pill;
      this.pillId = id;
      this.pillFitW = -1;
    }
    const pill = this.pillEl;
    const maxW = Math.floor(box.maxW);
    if (maxW !== this.pillFitW) this.fitLanePill(pill, maxW);
    const left = `${Math.round(box.x)}px`;
    const top = `${Math.round(lanePillY(box, this.pillW, this.pillH, room, avoid))}px`;
    if (pill.style.left !== left) pill.style.left = left;
    if (pill.style.top !== top) pill.style.top = top;
    const out = age >= 3.75;
    if (pill.classList.contains("out") !== out) pill.classList.toggle("out", out);
  }

  /**
   * Fit the lane label to a pocket `maxW` px wide (a new label, or a new
   * layout): one line when the words fit, else two even lines that the pill
   * shrink-wraps; in a narrow pocket (landscape phones) the padlock goes on
   * top and the words get a smaller size. Its size is read here, once per
   * fit, never per frame.
   */
  private fitLanePill(pill: HTMLDivElement, maxW: number): void {
    this.pillFitW = maxW;
    pill.style.maxWidth = `${maxW}px`;
    pill.classList.toggle("narrow", maxW < LANE_PILL_NARROW);
    pill.classList.remove("two");
    if (pill.offsetWidth >= maxW) pill.classList.add("two"); // one line hit the pocket's width: it wraps
    this.pillW = pill.offsetWidth;
    this.pillH = pill.offsetHeight;
  }

  /**
   * A card's info, asked for by a mouse resting on it or a finger holding
   * it: its name, its Sparks cost and its one line. Who it is good against
   * and the numbers stay on the Card info screen. Placed off the board,
   * beside the card in the tray or by the hand panel (cardInfoSpot.ts).
   */
  private showCardBubble(id: CardId, btn: HTMLElement, via: "hover" | "hold"): void {
    const box = this.cardBubble;
    box.replaceChildren();
    const head = document.createElement("div");
    head.className = "cb-head";
    const name = document.createElement("b");
    name.className = "cb-name";
    name.textContent = cardDisplayName(id);
    // "3 sparks", or in a narrow box the spark and "3" (the words are still read out).
    const n = getCard(id).cost;
    const cost = document.createElement("span");
    cost.className = "cb-cost";
    cost.innerHTML = icon("elixir");
    const words = document.createElement("span");
    words.className = "cb-cost-words";
    words.textContent = sparks(n);
    const num = document.createElement("span");
    num.className = "cb-cost-num";
    num.setAttribute("aria-hidden", "true");
    num.textContent = fmtNum(n);
    cost.append(words, num);
    head.append(name, cost);
    box.appendChild(head);
    const blurb = blurbText(id);
    if (blurb) {
      const p = document.createElement("p");
      p.className = "cb-blurb";
      p.dir = "auto";
      p.textContent = blurb;
      box.appendChild(p);
    }
    box.dataset.card = id;
    box.dataset.via = via;
    box.hidden = false;
    this.hideSparksHint(); // one box at a time (in the wide layout both sit above the panel)
    this.infoBtn = btn;
    this.placeCardBubble(btn);
    box.classList.remove("show");
    void box.offsetWidth;
    box.classList.add("show");
  }

  /** Put the info box where cardInfoSpot says, for the card `btn` (page px, then the tray's own). */
  private placeCardBubble(btn: HTMLElement): void {
    const box = this.cardBubble;
    const host = box.parentElement;
    if (!host) return;
    const t = host.getBoundingClientRect();
    const c = btn.getBoundingClientRect();
    if (t.width === 0 || c.width === 0) return; // nothing laid out: the stylesheet's spot
    const rect = (r: DOMRect): Box => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    const wide = document.documentElement.dataset.layout === "wide";
    const spot = cardInfoSpot(
      wide ? "wide" : "tall",
      rect(t),
      rect(c),
      { w: window.innerWidth, h: window.innerHeight },
      (w, flow) => {
        box.style.width = `${Math.round(w)}px`;
        box.classList.toggle("narrow", w < INFO_NARROW_W);
        box.classList.toggle("run", flow === "run");
        return box.offsetHeight;
      },
      ARABIC,
      getPrefs().leftHanded,
    );
    box.style.width = `${Math.round(spot.width)}px`;
    box.classList.toggle("narrow", spot.width < INFO_NARROW_W);
    box.classList.toggle("run", spot.flow === "run");
    box.style.left = `${Math.round(spot.left - t.left - host.clientLeft)}px`;
    box.style.top = `${Math.round(spot.top - t.top - host.clientTop)}px`;
    box.dataset.spot = spot.where;
    // The tray's side column (S27): the Next card and the chat bubble step
    // out of sight while the box overlaps them, so neither peeks out cut in
    // half at its edge (the Next tab under its foot, the bubble over its top).
    const h = box.offsetHeight;
    const label = this.nextWrap.querySelector(".hud-next-label");
    const next = [this.nextWrap, label].some((e) => !!e && infoCovers(spot, h, rect(e.getBoundingClientRect())));
    const chat = host.querySelector(".emote-toggle");
    host.classList.toggle("info-over-next", next);
    host.classList.toggle("info-over-chat", !!chat && infoCovers(spot, h, rect(chat.getBoundingClientRect())));
  }

  private hideCardBubble(): void {
    this.cardBubble.parentElement?.classList.remove("info-over-next", "info-over-chat");
    this.cardBubble.classList.remove("show");
    this.cardBubble.hidden = true;
    delete this.cardBubble.dataset.via;
    this.infoBtn = null;
  }

  /**
   * A mouse over a hand card: its info once the pointer has rested
   * HOVER_REST_MS within HOVER_SLOP_PX. Nothing on the card that is picked,
   * while a button is down, on a card just pressed, once the match is over
   * or with Card tips off; a pointer crossing the hand keeps moving and
   * never gets one. With a card picked, resting on another card still shows
   * that one (the box sits off the board), so a child can compare before
   * placing. Once up, it stays while the pointer is on the card.
   */
  private restHover(btn: HTMLElement, ev: PointerEvent): void {
    if (ev.pointerType !== "mouse") return;
    const id = btn.dataset.card as CardId | undefined;
    if (!id || ev.buttons > 0 || this.selected === id || this.pressedOn === btn || !getPrefs().cardTips || this.battle?.result) {
      this.endHover(null);
      return;
    }
    if (this.hoverBtn === btn) {
      if (this.infoBtn === btn) return;
      const dx = ev.clientX - this.hoverX;
      const dy = ev.clientY - this.hoverY;
      if (this.hoverTimer && dx * dx + dy * dy < HOVER_SLOP_PX * HOVER_SLOP_PX) return;
    } else {
      this.endHover(null);
      this.hoverBtn = btn;
    }
    this.hoverX = ev.clientX;
    this.hoverY = ev.clientY;
    window.clearTimeout(this.hoverTimer);
    const gen = ++this.hoverGen;
    this.hoverTimer = window.setTimeout(() => {
      this.hoverTimer = 0;
      // A busy page can hold back pointer moves while this timer runs late; they arrive
      // before the next frame, so the tip waits for it and shows only if none of them
      // started the rest over (a pass over the hand on a slow tablet stays a pass).
      requestAnimationFrame(() => {
        const now = btn.dataset.card as CardId | undefined;
        if (gen !== this.hoverGen || this.hoverBtn !== btn || !now || this.selected === now || !this.cardBubble.hidden || this.battle?.result) return;
        this.showCardBubble(now, btn, "hover");
      });
    }, HOVER_REST_MS);
  }

  /** The rest tip ends: the mouse left `btn` (null: whatever card it was on), pressed, or a card was picked. */
  private endHover(btn: HTMLElement | null): void {
    if (btn && this.hoverBtn !== btn) return;
    window.clearTimeout(this.hoverTimer);
    this.hoverTimer = 0;
    this.hoverGen++;
    this.hoverBtn = null;
    if (this.cardBubble.dataset.via === "hover") this.hideCardBubble();
  }

  /**
   * "Sparks full! Play a card!" over the hand for a few seconds, and a
   * gentle pulse on the cheapest card (slot `slot`, -1 for none). Never
   * over a card's info bubble. Under reduced motion the card only lights up.
   */
  private showSparksHint(slot: number): void {
    if (!this.cardBubble.hidden) return;
    const box = this.sparksHintEl;
    box.innerHTML = icon("elixir");
    const text = document.createElement("span");
    text.dir = "auto";
    const [why, what] = sparksHintParts();
    el("span", "sh-why", text).textContent = why;
    text.append(" ");
    el("span", "sh-what", text).textContent = what;
    box.appendChild(text);
    box.hidden = false;
    box.classList.remove("pop");
    this.placeSparksHint();
    if (!reducedMotion()) this.restartAnim(box, "pop");
    this.nudgedSlot?.classList.remove("spark-nudge");
    this.nudgedSlot = this.slots[slot]?.btn ?? null;
    if (this.nudgedSlot) this.restartAnim(this.nudgedSlot, "spark-nudge");
    window.clearTimeout(this.sparksHintTimer);
    this.sparksHintTimer = window.setTimeout(() => this.hideSparksHint(), SPARKS_HINT_MS);
  }

  /**
   * Keep the hint off the tower numbers (on a phone the centre spot lay
   * over your own King's number): the first spot that covers none
   * (sparksHint.ts pickHintSpot). The wide layout's hint sits above the
   * hand panel, over the scenery, like a card's info; on a short landscape
   * phone with no room there, inside the panel's top (never beside the
   * panel, over the lanes).
   */
  private placeSparksHint(): void {
    const box = this.sparksHintEl;
    delete box.dataset.spot;
    if (typeof box.getBoundingClientRect !== "function") return;
    const rect = (e: Element): HintBox => {
      const r = e.getBoundingClientRect();
      return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
    };
    if (document.documentElement.dataset.layout === "wide") {
      box.style.maxWidth = "";
      box.dataset.spot = "above";
      const r = box.getBoundingClientRect();
      if (r.height > 0 && r.top < INFO_EDGE) box.dataset.spot = "in";
      // Inside the panel's top (a short landscape phone) it lies across the
      // Next card at the panel's head (round 4's bigger one): the Next card
      // steps out of sight while the hint is up, as under a card's info.
      box.parentElement?.classList.toggle("hint-over-next", box.dataset.spot === "in" && meets(rect(box), rect(this.nextWrap)));
      return;
    }
    const plates = Array.from(document.querySelectorAll("#tower-hp .tower-hp"))
      .map(rect)
      .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
    // At the hand's ends the words may narrow to stop short of a number beside
    // them (a 320 px phone with large text); with no spot free they wait out of
    // sight, and the cheapest card's pulse and the full bar say it alone.
    const spot = pickHintSpot((at) => {
      box.dataset.spot = at;
      box.style.maxWidth = "";
      let r = rect(box);
      if (at !== "center") {
        const anchor = (r.x0 + r.x1) / 2 < window.innerWidth / 2 ? "left" : "right";
        const room = sideRoom(r, anchor, plates);
        if (room !== null) {
          box.style.maxWidth = `${Math.floor(room)}px`;
          r = rect(box);
        }
      }
      return r;
    }, plates);
    if (spot === null) box.style.maxWidth = "";
    box.dataset.spot = spot ?? "none";
  }

  private hideSparksHint(): void {
    window.clearTimeout(this.sparksHintTimer);
    this.sparksHintEl.parentElement?.classList.remove("hint-over-next");
    this.sparksHintEl.hidden = true;
    this.sparksHintEl.classList.remove("pop");
    this.nudgedSlot?.classList.remove("spark-nudge");
    this.nudgedSlot = null;
  }

  /**
   * The clock mode for `battle`: a challenge's survive goal counts down and
   * gets a goal card at the start. Any other battle shows the match clock.
   */
  setClockGoal(battle: BattleState, mode: ClockMode): void {
    this.clockGoal = mode.kind === "match" ? null : { battle, mode };
    this.prev = null; // redraw the clock
    window.clearTimeout(this.goalTimer);
    this.goalCard.hidden = true;
    if (mode.kind === "survive") {
      this.goalCard.innerHTML = icon("shield");
      const t = document.createElement("span");
      t.dir = "auto";
      t.textContent = goalText(mode.seconds);
      this.goalCard.appendChild(t);
      const say = this.goalSpeaker("battle.goal", () => [t]);
      this.goalCard.hidden = false;
      this.placeGoalCard(true);
      this.restartAnim(this.goalCard, "pop");
      this.goalShownMs = 0;
      this.goalLastFrame = 0;
      this.goalTimer = window.setTimeout(
        this.hideGoalCard(
          say,
          () => {
            this.goalCard.hidden = true;
          },
          GOAL_CARD_MS,
        ),
        GOAL_CARD_MS,
      );
    } else if (mode.kind === "goal") {
      // The goal at the start: its picture and words, the rules, and after
      // two missed tries the hint (it stays a little longer to be read).
      this.showStartCard(icon(mode.icon), mode.start);
    }
  }

  /**
   * The card at the start of a battle: a picture (an icon, or a Gatekeeper's
   * portrait on the Adventure Trail, S38), a line in bold, a line under it
   * and a hint. It goes by itself; a hint keeps it up a little longer. A
   * battle that keeps the match clock can show one too (setClockGoal first).
   */
  showStartCard(art: string, start: StartCardWords): void {
    window.clearTimeout(this.goalTimer);
    this.goalCard.innerHTML = art;
    const words = document.createElement("span");
    words.className = "hud-goal__words";
    words.dir = "auto";
    el("b", "hud-goal__head", words).textContent = start.head;
    if (start.sub) el("span", "hud-goal__sub", words).textContent = start.sub;
    if (start.hint) {
      const hint = el("span", "hud-goal__hint", words);
      hint.innerHTML = icon("info");
      hintWords(el("span", "", hint), start.hint, start.hintPic);
    }
    this.goalCard.appendChild(words);
    // Read-aloud (S53): the goal, or the Gatekeeper's name and line, each part its own piece.
    const say = this.goalSpeaker("battle.start", () => Array.from(words.children));
    this.goalCard.classList.add("is-puzzle");
    this.goalCard.hidden = false;
    this.placeGoalCard(true);
    this.restartAnim(this.goalCard, "pop");
    this.goalShownMs = 0;
    this.goalLastFrame = 0;
    const ms = start.hint ? GOAL_HINT_MS : GOAL_CARD_MS;
    this.goalTimer = window.setTimeout(
      this.hideGoalCard(
        say,
        () => {
          this.goalCard.hidden = true;
          this.goalCard.classList.remove("is-puzzle");
        },
        ms,
      ),
      ms,
    );
  }

  /**
   * Put away the start card now (round 11: the child tapped the lane shield,
   * which the card was telling them to do, and the lane targets would
   * otherwise sit on its words). A reading of it stops too.
   */
  dismissStartCard(): void {
    if (this.goalCard.hidden) return;
    window.clearTimeout(this.goalTimer);
    const say = this.goalCard.querySelector<HTMLElement>(".hud-goal__say");
    if (say && isReading(say)) stopReading();
    this.goalCard.hidden = true;
    this.goalCard.classList.remove("is-puzzle");
  }

  /** A read-aloud speaker at the start card's end (null while read-aloud is off). */
  private goalSpeaker(id: string, read: () => readonly Element[]): HTMLButtonElement | null {
    const say = speakerButton({ id, read, className: "hud-goal__say" });
    if (say) this.goalCard.appendChild(say);
    return say;
  }

  /**
   * The start card's hide, which waits while its words are being read aloud
   * (then goes at once), and until it has been on screen for `ms`: its time
   * counts over the frames it was drawn on (update(), each frame at most
   * GOAL_FRAME_CAP_MS), so a battle that took a while to build does not eat
   * the time to read it. With no frame drawn at all it goes on time, as
   * before; once something else has hidden it, it only tidies up.
   */
  private hideGoalCard(say: HTMLElement | null, hide: () => void, ms: number): () => void {
    const later = (): void => {
      if (this.goalCard.hidden) {
        hide();
        return;
      }
      if (say && say.isConnected && isReading(say)) {
        this.goalTimer = window.setTimeout(later, GOAL_READ_WAIT_MS);
        return;
      }
      if (this.goalLastFrame > 0 && this.goalShownMs < ms - 50) {
        this.goalTimer = window.setTimeout(later, ms - this.goalShownMs);
        return;
      }
      hide();
    };
    return later;
  }

  /**
   * A goal battle's card rule for `battle` (S39): the cards `allows` says
   * no to rest in the hand, dimmed, and say so to a screen reader. Null:
   * every card plays (any other battle).
   */
  setCardGate(battle: BattleState, allows: ((id: CardId) => boolean) | null): void {
    this.cardGate = allows ? { battle, allows } : null;
    this.prev = null; // redraw the hand
  }

  private cardRests(state: BattleState, id: CardId): boolean {
    return this.cardGate !== null && this.cardGate.battle === state && !this.cardGate.allows(id);
  }

  private clockMode(state: BattleState): ClockMode {
    return this.clockGoal && this.clockGoal.battle === state ? this.clockGoal.mode : MATCH_CLOCK;
  }

  /** Esc: open the battle menu, or close it when it is open. */
  toggleMenu(): void {
    if (battleMenuOpen()) closeBattleMenu();
    else this.openMenu();
  }

  /**
   * The replay's speed pill under the clock, for `battle`: on with a
   * callback for the chosen speed, off (null) for any other match.
   */
  setReplayControl(onSpeed: ((speed: ReplaySpeed) => void) | null, battle: BattleState | null = null): void {
    this.onReplaySpeed = onSpeed;
    this.replayBattle = onSpeed ? battle : null;
    this.replayPill.hidden = onSpeed === null;
    this.setReplaySpeed(1);
    this.placeReplayPill(true);
  }

  private setReplaySpeed(speed: ReplaySpeed): void {
    this.replayPill.querySelectorAll<HTMLButtonElement>(".replay-speed").forEach((b) => {
      const on = Number(b.dataset.speed) === speed;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  /** Centre the replay pill under the clock (the layout moves the clock between modes). */
  private placeReplayPill(force = false): void {
    if (this.replayPill.hidden) return;
    const now = performance.now();
    if (!force && now - this.pillPlacedAt < 400) return;
    this.pillPlacedAt = now;
    const c = this.clock.getBoundingClientRect();
    if (c.width === 0) return;
    const w = this.replayPill.offsetWidth || 150;
    const h = this.replayPill.offsetHeight || 48;
    const left = Math.max(8, Math.min(window.innerWidth - 8 - w, c.left + c.width / 2 - w / 2));
    // Under the clock, then below anything of the top bar it would cover
    // (the menu button, the overtime tie hint; in the wide side panel, the
    // two scoreboards), and below any tower's bar or number (round 10: on a
    // phone it sat on the far King's number).
    let top = c.bottom + 8;
    const parts: FitBox[] = [];
    const add = (n: Element): void => {
      const r = n.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) parts.push({ x0: r.left, x1: r.right, y0: r.top, y1: r.bottom });
    };
    this.clock.parentElement?.querySelectorAll(".crowns, .menu-toggle, .phase-chip").forEach(add);
    document.querySelectorAll("#tower-hp .tower-hp").forEach(add);
    parts.push(...(this.barBoxes?.() ?? []));
    top = pillTop(top, left, w, h, parts);
    this.replayPill.style.left = `${Math.round(left)}px`;
    this.replayPill.style.top = `${Math.round(top)}px`;
  }

  /**
   * Keep the start card off every tower's bar and number and the top band's
   * chips (render3d/startCardSpot.ts), and off the countdown while it runs
   * when there is room. `fresh`: it was just shown, so it starts from its
   * spot in the CSS. Otherwise (every 250 ms, or the screen changed) it
   * stays where it is while that is clear, and moves the least it can when
   * something it must keep off has come under it (a tower's number
   * settling beside its bar).
   */
  private placeGoalCard(fresh = false, wait = true): void {
    const card = this.goalCard;
    if (card.hidden) return;
    const now = performance.now();
    if (!fresh && wait && now - this.goalCheckedAt < 250) return;
    this.goalCheckedAt = now;
    const parent = card.offsetParent as HTMLElement | null;
    if (!parent) return;
    const pr = parent.getBoundingClientRect();
    // Read its layout box, not its drawn one: the pop animation scales it.
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    if (w === 0 || h === 0) return;
    const visible = (e: Element): boolean => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !(e as HTMLElement).hidden && getComputedStyle(e).display !== "none";
    };
    const boxOf = (e: Element): SpotBox => {
      const r = e.getBoundingClientRect();
      return { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom };
    };
    const hard: SpotBox[] = [...(this.barBoxes?.() ?? [])];
    document.querySelectorAll("#tower-hp .tower-hp").forEach((e) => {
      if (visible(e)) hard.push(boxOf(e));
    });
    this.clock.parentElement?.querySelectorAll(":scope > *, .phase-chip").forEach((e) => {
      if (visible(e)) hard.push(boxOf(e));
    });
    const at = (top: number): SpotBox => {
      const x0 = pr.left + card.offsetLeft - w / 2;
      return { x0, x1: x0 + w, y0: top, y1: top + h };
    };
    const current = at(pr.top + card.offsetTop);
    const g = START_CARD_GAP;
    const clear = !hard.some((b) => b.x0 < current.x1 && b.x1 > current.x0 && b.y0 < current.y1 + g && b.y1 > current.y0 - g);
    // Still clear of everything it must keep off: it stays where it is.
    if (!fresh && clear && current.y0 >= 0 && current.y1 <= window.innerHeight) return;
    const soft: SpotBox[] = [];
    const banner = document.getElementById("banner");
    const layer = banner?.offsetParent as HTMLElement | null;
    if (banner && layer && getPhase() === "countdown") {
      const lr = layer.getBoundingClientRect();
      soft.push(
        countdownBox({
          viewW: window.innerWidth,
          bannerTop: lr.top + banner.offsetTop,
          bannerLeft: lr.left + banner.offsetLeft,
          bannerWidth: banner.offsetWidth,
          textScale: getPrefs().textScale,
        }),
      );
    }
    const tray = document.documentElement.dataset.layout === "tall" ? document.getElementById("hud")?.getBoundingClientRect() : null;
    const bottom = (tray && tray.height > 0 ? tray.top : window.innerHeight) - START_CARD_GAP;
    const bars = this.barBoxes?.() ?? [];
    const middle = bars.length ? (Math.min(...bars.map((b) => b.y0)) + Math.max(...bars.map((b) => b.y1))) / 2 : window.innerHeight / 2;
    // Its spot in the CSS when just shown, else where it is now: the one it would rather keep.
    if (fresh) card.style.top = "";
    const want = fresh ? at(pr.top + card.offsetTop) : current;
    const top = startCardTop({ card: want, hard, soft, top: Math.max(pr.top, 0) + START_CARD_GAP, bottom, middle });
    card.style.top = `${Math.round(top - pr.top)}px`;
  }

  /** Tell the HUD where the towers' health bars are on screen (page px), so the phase chip keeps off them. */
  setBarBoxes(fn: (() => readonly FitBox[]) | null): void {
    this.barBoxes = fn;
    this.chipFitDirty = true;
  }

  /**
   * Fit the phase chip above the tower bars under it (render3d/chipFit.ts):
   * at once when its words, the screen or the text size change, else every
   * CHIP_FIT_MS (the board's framing can settle). Each fit measures the chip
   * at its steps, from the fullest, and keeps the first that clears the bars.
   */
  private fitChip(): void {
    const chip = this.phaseChip;
    if (chip.hidden || !this.barBoxes) return;
    const now = performance.now();
    if (!this.chipFitDirty && now - this.chipFitAt < CHIP_FIT_MS) return;
    this.chipFitDirty = false;
    this.chipFitAt = now;
    const bars = this.barBoxes();
    const level = chipFitLevel(
      (lv) => {
        chip.dataset.fit = String(lv);
        const r = chip.getBoundingClientRect();
        return { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom };
      },
      (box) => chipFloor(box, bars),
    );
    chip.dataset.fit = String(level);
  }

  /** Relabel the opponent banner (e.g. "Friend" for an online match). */
  setOpponentName(name: string): void {
    this.opponentName = name;
    this.refreshLabels();
  }

  /**
   * Let a feature module supply or replace callbacks after construction
   * (online play sets isOnline, opponentLabel and onForfeit this way).
   */
  setCallbacks(patch: Partial<HudCallbacks>): void {
    Object.assign(this.cb, patch);
    this.refreshLabels();
  }

  /** Close the battle menu and the result screen (leaving the battle). */
  dismiss(): void {
    closeBattleMenu();
    this.result.hide();
  }

  private openMenu(): void {
    const b = this.battle;
    if (!b || b.result) return;
    openBattleMenu({
      isOnline: () => this.cb.isOnline?.() ?? false,
      leaveCost: () => (this.cb.leaveCost ? this.cb.leaveCost() : 0),
      onForfeit: () => this.cb.onForfeit?.(),
      onLeave: () => {
        this.dismiss();
        (this.cb.onHome ?? this.cb.onRestart)();
      },
      onMuted: (m) => this.cb.onMuted?.(m),
    });
  }

  private refreshLabels(): void {
    const prefs = getPrefs();
    // The Golden Age's Numbers choice may have changed since the pill was built.
    this.replayPill.querySelectorAll<HTMLButtonElement>(".replay-speed").forEach((b) => labelReplaySpeed(b, Number(b.dataset.speed)));
    this.playerBadge.innerHTML = icon(`crest-${prefs.crest as CrestIndex}`);
    this.playerName.textContent = prefs.playerName || tr("You", "أنت");
    this.setTrophies(this.playerTrophies, this.cb.playerTrophies?.() ?? null);
    const mate = this.cb.teammateLabel?.() ?? null;
    const mateCrest = mate?.crest;
    this.mateBadge.hidden = !mate;
    this.mateName.hidden = !mate;
    this.playerCrownsWrap.classList.toggle("team", !!mate);
    this.playerCrownsWrap.classList.toggle("mate-away", !!mate?.away);
    if (mate) {
      this.mateBadge.innerHTML =
        mateCrest !== undefined && Number.isInteger(mateCrest) && mateCrest >= 0 && mateCrest < 12 ? icon(`crest-${mateCrest as CrestIndex}`) : icon("users");
      const full = mate.name ?? tr("Teammate", "زميلك");
      this.mateName.textContent = "";
      el("span", "pname-full", this.mateName).textContent = full;
      el("span", "pname-short", this.mateName).textContent = mate.short ?? full;
    }
    const label = this.cb.opponentLabel?.() ?? null;
    const foeName = label?.name || this.opponentName || tr("Bot", "الروبوت");
    const short = label?.name && label.short && label.short !== foeName ? label.short : null;
    if (short) {
      // Both forms; a small phone's band shows the short one (styles/hud.css).
      this.enemyName.textContent = "";
      el("span", "pname-full", this.enemyName).textContent = foeName;
      el("span", "pname-short", this.enemyName).textContent = short;
    } else {
      this.enemyName.textContent = foeName;
    }
    const crest = label?.crest;
    if (crest !== undefined && Number.isInteger(crest) && crest >= 0 && crest < 12) {
      this.enemyBadge.innerHTML = icon(`crest-${crest as CrestIndex}`);
      this.enemyBadge.classList.remove("text");
      this.enemyBadge.hidden = false;
    } else {
      // No crest: the arena number in a ring, or nothing at all.
      this.enemyBadge.textContent = label?.badge ?? "";
      this.enemyBadge.classList.add("text");
      this.enemyBadge.hidden = !label?.badge;
    }
    this.setTrophies(this.enemyTrophies, label?.trophies ?? null);
    const mine = mate?.name ? tr(`${this.playerName.textContent} and ${mate.name}`, `${this.playerName.textContent} و${mate.name}`) : this.playerName.textContent;
    this.playerCrownsWrap.setAttribute("aria-label", tr(`${mine}: crowns`, `${mine}: التيجان`));
    this.enemyCrownsWrap.setAttribute("aria-label", tr(`${foeName}: crowns`, `${foeName}: التيجان`));
  }

  private setTrophies(node: HTMLElement, n: number | null): void {
    node.hidden = n === null;
    if (n !== null) node.innerHTML = `${icon("trophy")}${fmtNum(n)}`;
  }

  /** A new match: forget the last one's HUD state and result. */
  private beginBattle(state: BattleState, mySide: Side, announced: boolean): void {
    if (state === this.battle && mySide === this.mySide) {
      // matchStart for a battle update() already adopted: just relabel.
      if (announced) {
        this.walletAtStart = this.cb.wallet?.() ?? null;
        this.refreshLabels();
      }
      return;
    }
    this.battle = state;
    this.mySide = mySide;
    this.prev = null; // write every field on the next update
    this.crownFlights = { player: 0, enemy: 0 };
    this.crownsShown = { player: -1, enemy: -1 };
    this.tracker.reset();
    this.timeline = [];
    this.lastEnd = null;
    this.resultEntered = false;
    this.reason = null;
    this.revealAt = 0;
    window.clearTimeout(this.revealTimer);
    this.disarmSkip();
    this.result.hide();
    closeBattleMenu();
    this.endHover(null);
    this.hideCardBubble();
    this.hideSparksHint();
    this.abilityBubble.hidden = true;
    if (this.clockGoal && this.clockGoal.battle !== state) {
      this.clockGoal = null;
      this.goalCard.hidden = true;
      this.goalCard.classList.remove("is-puzzle");
    }
    if (this.cardGate && this.cardGate.battle !== state) this.cardGate = null;
    if (this.replayBattle !== state) this.setReplayControl(null);
    this.walletAtStart = this.cb.wallet?.() ?? null;
    this.refreshLabels();
  }

  update(state: BattleState, mySide: Side = "player"): void {
    if (state !== this.battle || mySide !== this.mySide) this.beginBattle(state, mySide, false);
    // The start card's time to read counts over the frames it is drawn on.
    if (!this.goalCard.hidden) {
      const now = performance.now();
      if (this.goalLastFrame > 0) this.goalShownMs += Math.min(Math.max(0, now - this.goalLastFrame), GOAL_FRAME_CAP_MS);
      this.goalLastFrame = now;
    }
    this.tracker.observe(state);
    const m = hudModel(state, mySide, pendingSpend(), this.clockMode(state), this.cb.seat?.() ?? 0);
    const p = this.prev;
    this.prev = m;

    // Clock.
    if (m.clockText !== p?.clockText || m.clockIcon !== p?.clockIcon) {
      const { word, time } = clockParts(m.clockText);
      if (word !== this.clockWord.textContent) this.clockWord.textContent = word;
      this.clockWord.hidden = word === "";
      // A goal battle with no clock: the box shows the goal's picture, and nothing counts down.
      if (m.clockIcon) this.clockNum.innerHTML = icon(m.clockIcon);
      else this.clockNum.textContent = time;
      if (this.clock.classList.contains("goal-only") !== (m.clockIcon !== null)) {
        this.clock.classList.toggle("goal-only", m.clockIcon !== null);
        this.clock.setAttribute("role", m.clockIcon ? "img" : "timer");
        this.clock.setAttribute("aria-label", m.clockIcon ? tr("Puzzle goal", "هدف اللغز") : tr("Time remaining", "الوقت المتبقي"));
        this.clock.dataset.label = clockLabel(m);
      }
    }
    if (m.overtime !== p?.overtime) this.clock.classList.toggle("overtime", m.overtime);
    if (m.survive !== p?.survive) {
      this.clock.classList.toggle("survive", m.survive);
      this.clock.dataset.label = clockLabel(m);
    }
    if (m.chip !== p?.chip) {
      const c = m.chip;
      this.phaseChip.hidden = c === null;
      if (c) {
        this.phaseChip.dataset.phase = c.kind;
        this.chipIcon.innerHTML =
          c.kind === "goal"
            ? icon(c.icon)
            : c.kind === "double"
              ? icon("elixir")
              : `${icon("crown-filled")}<span class="phase-chip-clock">${icon("clock")}</span>`;
        this.chipHead.textContent = c.head;
        this.chipSub.textContent = c.sub ?? "";
        this.chipSub.hidden = c.sub === null;
      }
      this.chipFitDirty = true;
      this.placeReplayPill(true);
    }
    if (m.hint !== p?.hint) {
      this.clockHint.textContent = m.hint ?? "";
      this.clockHint.hidden = m.hint === null;
      this.chipFitDirty = true;
    }
    this.fitChip();
    this.placeReplayPill();
    this.placeGoalCard();

    // Crown counters: a new crown shows, and pops, when its flying crown
    // lands on the scoreboard (crownFlying); with none flying (less motion), at once.
    if (!p) {
      this.playerCrowns.textContent = fmtNum(m.crowns.me);
      this.enemyCrowns.textContent = fmtNum(m.crowns.them);
      this.crownsShown = { player: m.crowns.me, enemy: m.crowns.them };
    } else {
      this.showCrowns("player");
      this.showCrowns("enemy");
    }

    // Elixir.
    if (m.elixirPct !== p?.elixirPct) this.elixirBar.style.setProperty("--elixir", String(m.elixirPct));
    if (m.elixirInt !== p?.elixirInt) {
      this.elixirNum.textContent = fmtNum(m.elixirInt);
      this.elixirBar.setAttribute("aria-valuenow", String(m.elixirInt));
    }
    if (m.mult !== p?.mult) {
      this.multTag.textContent = m.mult;
      this.elixirBar.classList.toggle("x2", m.mult !== "");
    }
    if (m.leak !== p?.leak) {
      // One class on the row drives both the bar and the droplet pulse.
      this.elixirRow.classList.toggle("leak", m.leak);
      if (m.leak && p) this.cb.onElixirLeak?.();
      if (!m.leak) this.hideSparksHint();
    }
    // Not while a card is picked or dragged (the child is already playing one):
    // the clock waits, and the hint can come once the card is put down.
    const hintOk = getPrefs().sparksHint && (this.cb.sparksHintAllowed?.() ?? false) && this.selected === null;
    if (this.sparksClock.step(state, mySide, hintOk, this.cb.seat?.() ?? 0)) this.showSparksHint(cheapestPlayable(m.hand));

    // King's Ability.
    if (m.ability.id !== p?.ability.id) {
      const id = m.ability.id;
      this.abilityBtn.hidden = id === null;
      if (id) {
        const def = ABILITIES[id];
        const name = tr(def.name, def.ar);
        this.abilityBtn.title = `${name}: ${tr(def.blurb, def.blurbAr)}`;
        this.abilityBtn.setAttribute("aria-label", tr(`King's Ability: ${name}`, `قدرة الملك: ${name}`));
        this.abilityIcon.innerHTML = icon(ABILITY_ICON[id]);
        this.showKingFace();
      }
    }
    if (m.ability.pct !== p?.ability.pct) this.abilityBtn.style.setProperty("--charge", String(m.ability.pct));
    if (m.ability.ready !== p?.ability.ready) {
      this.abilityBtn.classList.toggle("ready", m.ability.ready);
      if (m.ability.ready && p && !reducedMotion()) this.restartAnim(this.abilityBtn, "ready-pop");
    }

    // Hand: rebuild a slot's art only when its card changes.
    m.hand.forEach((slot, i) => {
      const s = this.slots[i];
      if (!s) return;
      const before = p?.hand[i];
      if (slot.id !== before?.id) this.dealCard(i, slot.id, state, mySide, !!before);
      if (slot.cost !== before?.cost || slot.id !== before?.id) {
        s.cost.textContent = slot.cost === null ? "?" : fmtNum(slot.cost);
      }
      if (slot.affordable !== before?.affordable) {
        s.btn.classList.toggle("locked", !slot.affordable);
        if (slot.affordable && before && before.id === slot.id && !reducedMotion()) {
          this.restartAnim(s.btn, "ready-pop");
        }
      }
      // Charge and the missing Sparks share one style write (CSS draws the
      // number), so an elixir tick costs each card at most one mutation.
      if (slot.chargePct !== before?.chargePct || slot.need !== before?.need) {
        s.btn.style.cssText = `--charge:${slot.chargePct};--need:${slot.need}`;
      }
      // A goal battle's card rule: a card it says no to rests, dimmed.
      const rests = this.cardRests(state, slot.id);
      if (s.btn.classList.contains("rest") !== rests) {
        s.btn.classList.toggle("rest", rests);
        if (rests) s.btn.setAttribute("aria-disabled", "true");
        else s.btn.removeAttribute("aria-disabled");
      }
      // A Mirror with nothing to copy shows a dash — it is simply dead.
      if ((slot.cost === null) !== (before?.cost === null)) s.btn.classList.toggle("dead", slot.cost === null);
    });
    if (m.next !== p?.next) {
      // The art is redrawn; the arrow on its edge stays.
      this.nextArt.querySelector("canvas")?.remove();
      if (m.next) {
        this.nextArt.prepend(handCardCanvas(m.next, NEXT_ART_W, CARD_ASPECT, HAND_ART_ZOOM));
        this.nextWrap.setAttribute("aria-label", tr(`Next: ${cardDisplayName(m.next)}`, `التالية: ${cardDisplayName(m.next)}`));
        if (p && !reducedMotion()) this.restartAnim(this.nextArt, "slide-in");
      }
    }

    // Match end: slow-mo, then the result screen.
    if (m.result && !this.resultEntered) {
      this.resultEntered = true;
      this.hideSparksHint();
      // The match is over: a card's info has nothing left to help with.
      this.endHover(null);
      this.hideCardBubble();
      // Read the why at the finish itself (tower HP for a tiebreak).
      this.reason = resultReason(state, mySide, this.clockMode(state));
      this.goalCard.hidden = true;
      this.replayPill.hidden = true;
      // The finish (S16): the blow in slow motion, a moment on the field, then the card.
      const plan = revealPlan(reducedMotion(), this.cb.onFieldMoment !== undefined);
      this.finishedAt = performance.now();
      this.revealAt = this.finishedAt + plan.blowMs;
      const stats = buildResultStats(state, mySide, this.tracker.bySide);
      const lines = mergeTimeline(this.timeline);
      const loss = m.result.outcome === "loss";
      const tip = loss ? lossTip(stats, mySide) : null;
      const held = this.clockMode(state).kind === "survive" ? state.time : undefined;
      const cheer = loss ? lossCheer(stats, mySide, m.result.myCrowns, m.result.theirCrowns, held) : null;
      const show = (): void => this.reveal(state, m, stats, lines, tip, cheer);
      window.clearTimeout(this.revealTimer);
      this.skipped = false;
      this.revealTimer = window.setTimeout(() => {
        if (state !== this.battle) return;
        const outcome = m.result?.outcome;
        let moment = false;
        if (plan.momentMs > 0 && outcome) {
          try {
            moment = this.cb.onFieldMoment?.(outcome) ?? false;
          } catch {
            moment = false; // no moment: the card comes at once
          }
        }
        if (moment) this.revealTimer = window.setTimeout(show, plan.momentMs);
        else show();
      }, plan.blowMs);
      this.armSkip(state, show);
    }
  }

  /**
   * A tap anywhere (or Enter, Space or Escape) skips to the results card,
   * once the finishing tap is past (SKIP_GUARD_MS). Only while the card
   * waits; the listeners go as it comes.
   */
  private armSkip(state: BattleState, show: () => void): void {
    this.disarmSkip();
    const skip = (): void => {
      if (state !== this.battle || performance.now() - this.finishedAt < SKIP_GUARD_MS) return;
      window.clearTimeout(this.revealTimer);
      this.skipped = true;
      show();
    };
    const onDown = (): void => skip();
    const onKey = (ev: KeyboardEvent): void => {
      if (!skipsToCard(ev.key) || performance.now() - this.finishedAt < SKIP_GUARD_MS) return;
      ev.preventDefault();
      skip();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    this.skipOff = () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }

  private disarmSkip(): void {
    this.skipOff?.();
    this.skipOff = null;
  }

  private reveal(
    state: BattleState,
    m: HudModel,
    stats: ReturnType<typeof buildResultStats>,
    timeline: ReturnType<typeof mergeTimeline>,
    tip: string | null,
    cheer: string | null = null,
  ): void {
    if (state !== this.battle || !m.result) return;
    this.revealAt = 0;
    this.disarmSkip();
    window.clearTimeout(this.revealTimer);
    closeBattleMenu();
    const end = this.lastEnd && this.lastEnd.battle === state ? this.lastEnd : null;
    const ladder = !!end && end.kind === "ladder" && !end.online && !end.sandbox && !end.replay;
    const now = this.cb.wallet?.() ?? null;
    const goldDelta = now && this.walletAtStart ? now.gold - this.walletAtStart.gold : null;
    const online = this.cb.isOnline?.() ?? end?.online ?? false;
    const gift = this.rewardGift;
    const lines = end ? resultExtraGroups(end) : { first: [], rest: [] };
    this.result.show(
      {
        outcome: m.result.outcome,
        myCrowns: m.result.myCrowns,
        theirCrowns: m.result.theirCrowns,
        myName: this.playerName.textContent ?? tr("You", "أنت"),
        // The full name only: a friend's band also holds the short form (refreshLabels).
        theirName: (this.enemyName.querySelector(".pname-full") ?? this.enemyName).textContent ?? tr("Bot", "الروبوت"),
        trophyDelta: ladder && end ? end.trophyDelta : null,
        goldDelta: goldDelta && goldDelta > 0 ? goldDelta : null,
        gift: ladder ? gift : null,
        lossBonus: ladder && this.rewardBonus > 0 ? this.rewardBonus : null,
        note: ladder ? null : rewardWords(this.reward),
        reason: this.reason,
        cheer,
        lead: lines.first,
        extras: lines.rest,
        stats,
        timeline,
        tip,
        mySide: this.mySide,
        online,
        // A missed puzzle: try again, with no cost (S39). An Adventure Trail
        // battle (S38) or a Four Banners run (S41) names its own: "Next
        // battle" after a win.
        // Online: a team game's calm Play again (S44); a friend game's Rematch.
        again: online
          ? (this.cb.againLabel?.() ?? null)
          : (this.cb.againLabel?.() ??
            (this.clockMode(state).kind === "goal" && m.result.outcome !== "win" ? tr("Try again", "حاول مجددًا") : null)),
      },
      {
        onOk: () => {
          if (gift) {
            try {
              // Home's shelf shows the gift saved for later (and points at it once).
              sessionStorage.setItem("cr-clone-pulse-chest", "1");
            } catch {
              // storage blocked: the shelf simply does not point
            }
          }
          this.dismiss();
          (this.cb.onHome ?? this.cb.onRestart)();
        },
        onAgain: () => this.cb.onRestart(),
        onOpenGift: this.cb.onOpenGift
          ? (id) => {
              this.dismiss();
              this.cb.onOpenGift?.(id);
            }
          : undefined,
      },
      // After a skip the card came under the child's finger: its buttons wait a moment.
      { guardMs: this.skipped ? RESULT_TAP_GUARD_MS : 0 },
    );
    emit("resultShown", { battle: state });
  }

  /** Put a card into hand slot i (art, cost, chips), animating a fresh draw. */
  private dealCard(i: number, id: CardId, state: BattleState, mySide: Side, animate: boolean): void {
    const s = this.slots[i];
    const btn = s.btn;
    const card = getCard(id);
    if (this.infoBtn === btn) this.hideCardBubble(); // its info was for the card that left
    btn.dataset.card = id;
    btn.dataset.rarity = card.rarity;
    btn.setAttribute("aria-label", tr(`${cardDisplayName(id)}, ${sparksEn(card.cost)}`, `${cardDisplayName(id)}، ${sparksAr(card.cost)}`));
    btn.classList.toggle("selected", this.selected === id);
    // No caption on the art: the button's label and the card's info (the
    // mouse's rest tip, the finger's hold) name the card.
    const key = document.createElement("div");
    key.className = "key-chip";
    key.textContent = String(i + 1); // keyboard shortcut hint
    // The rarity gems stand in a column in the bottom end corner, over the
    // charge veil: clear of the cost droplet (bottom middle), the missing
    // Sparks (middle) and the level chip (top corner).
    const pips = rarityPips(card.rarity, { vertical: true });
    const parts: HTMLElement[] = [handCardCanvas(id, HAND_ART_W, CARD_ASPECT, HAND_ART_ZOOM), s.veil, s.need, s.cost, pips, key];
    const me = mySide === "player" ? state.player : state.enemy;
    const lvl = me.levels[id] ?? 1;
    if (lvl > 1) {
      const chip = document.createElement("div");
      chip.className = "lvl-chip";
      // Arabic "مستوى" is too wide for the corner; the number alone reads.
      chip.textContent = tr(`Lv.${lvl}`, fmtNum(lvl));
      chip.title = tr(`Level ${lvl}`, `مستوى ${fmtNum(lvl)}`);
      parts.push(chip);
    }
    btn.replaceChildren(...parts);
    if (animate && !reducedMotion()) this.restartAnim(btn, "dealt");
  }

  private restartAnim(node: HTMLElement, cls: string): void {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }
}

/** The small word over the clock: a puzzle's (no clock), a survive challenge's, or the time left. */
function clockLabel(m: Pick<HudModel, "clockIcon" | "survive">): string {
  if (m.clockIcon) return tr("Puzzle", "اللغز");
  return m.survive ? tr("Challenge", "التحدي") : tr("Time left", "الوقت المتبقي");
}

/** The words of a settlement line: "First win bonus! +50 <coin>" reads "First win bonus!". */
export function rewardWords(text: string | null): string | null {
  if (!text) return null;
  const words = text
    .replace(/[+\-−]?\d+\s*\p{Extended_Pictographic}️?/gu, "")
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/(^[\s·]+|[\s·]+$)/g, "")
    .trim();
  return words || null;
}
