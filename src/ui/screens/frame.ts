/**
 * Shared menu chrome: the resource bar, the bottom tab bar and the
 * sub-screen frame (mountSubscreen) that hosts Collection, Challenges,
 * Draft, Studio and the deck editor inside the same shell as Home, so
 * navigation looks and works the same everywhere.
 *
 * In the Islamic edition every menu root gets dir="rtl" (the canvas and
 * the battle HUD never do); layout CSS uses logical properties so it
 * mirrors on its own.
 */
import type { AppCtx } from "../../app/ctx";
import { TABS, type HomeTab } from "../tabNames";
import { dateKey } from "../../game/daily";
import { arenaIndexAt } from "../../meta/arenas";
import { loadInbox } from "../../meta/inbox";
import { loadPass, type PassState } from "../../meta/pass";
import { badgeCounts, tabBadges } from "../../meta/progress";
import { loadRoad } from "../../meta/road";
import { tutorialDone } from "../../game/tutorial";
import {
  FEATURE_LABEL,
  featureArena,
  featureUnlocked,
  isNew,
  loadSeen,
  markSeen,
  markToasted,
  pendingToasts,
  reachedArenaIndex,
  saveSeen,
  type Feature,
  type UnlockFacts,
} from "../../meta/unlocks";
import { firstSteps } from "../firstStepsWire";
import { MOMENT_FEATURES, buildMoment, momentDue } from "../unlockMoments";
import { ARABIC } from "../../render3d/theme";
import { badge, confirm, screenHeader, sheet, toast, type ConfirmOpts, type SheetOpts } from "../components";
import { fmtNum } from "../i18n";
import { icon, type CrestIndex } from "../icons";
import { getPrefs, reducedMotion } from "../prefs";
// Settings loads on first use (src/app/pieces.ts). What it used to bring
// into the start first still comes in here, in the same order, so the game
// starts up exactly as before (src/app/pieces.test.ts).
import { settingsPiece, tutorialPiece } from "../../app/pieces";
import { openPiece } from "../pieceWait";
import "../../app/brand";
import "./editionGate";
import "../grownUpGate";
import "./players";
import "../styles/problems.css";
import "../styles/grownups.css";
import "../styles/home.css";
import "../styles/decks.css";

// The four bottom tabs (S20): their ids, pictures and names live in
// ../tabNames.ts (the What's new sheet draws the same bar).
export { TABS, type HomeTab } from "../tabNames";

let homeTab: HomeTab = "battle";
export const getHomeTab = (): HomeTab => homeTab;
export function setHomeTab(t: HomeTab): void {
  homeTab = t;
}
export const tabIndex = (t: HomeTab): number => TABS.findIndex(([id]) => id === t);

/** Menu roots read right-to-left in the Islamic edition. */
export function applyDir(el: HTMLElement): void {
  if (ARABIC) el.dir = "rtl";
  else el.removeAttribute("dir");
}

/** Mark a root for calm mode (no pulses or slides) when motion is reduced. */
export function applyMotion(el: HTMLElement): void {
  el.classList.toggle("v2-calm", reducedMotion());
}

/** components.confirm(), mirrored for Arabic (it mounts on <body>). */
export function ask(o: ConfirmOpts): Promise<boolean> {
  const p = confirm(o);
  const modals = document.querySelectorAll<HTMLElement>("body > .ui-modal");
  const m = modals[modals.length - 1];
  if (m) applyDir(m);
  return p;
}

/** components.sheet(), mirrored for Arabic and calm when motion is reduced. */
export function openSheet(o: SheetOpts & { className?: string }): { el: HTMLElement; close: () => void } {
  const s = sheet(o);
  applyDir(s.el);
  applyMotion(s.el);
  s.el.classList.add("v2-sheet");
  if (o.className) s.el.classList.add(o.className);
  // Start focus on the panel, not its first control: on touch screens a
  // ringed first button reads as "selected". Tab still enters the panel.
  window.setTimeout(() => {
    // The page may already be gone (a test's stand-in page torn down first).
    if (typeof document === "undefined") return;
    const panel = s.el.querySelector<HTMLElement>(".ui-sheet__panel");
    if (panel && s.el.isConnected && panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  }, 60);
  return s;
}

type UiSound = "uiTap" | "uiBack" | "claim" | "levelUp";
/** Optional UI sounds (the audio package adds them; absent = silent). */
export function sfx(ctx: AppCtx, name: UiSound): void {
  try {
    (ctx.sound as unknown as Partial<Record<UiSound, () => void>>)[name]?.();
  } catch {
    // audio is a bonus, never a blocker
  }
}

/** The player's display name (prefs) or the default label. */
export function playerName(ctx: AppCtx): string {
  return getPrefs().playerName || ctx.tr("Player", "لاعب");
}

export function crestIcon(extra = ""): string {
  return icon(`crest-${getPrefs().crest as CrestIndex}`, extra);
}

/** "Arena N" caption for lock badges. */
export function arenaLabel(ctx: AppCtx, n: number): string {
  return ctx.tr(`Arena ${fmtNum(n)}`, `الساحة ${fmtNum(n)}`);
}

/** The trophy-road arena the player stands in now. */
export const currentArenaIndex = (ctx: AppCtx): number => arenaIndexAt(ctx.meta.profile.trophies);

// ---- Feature unlocks -------------------------------------------------------------

/** The highest arena reached (features stay open after a trophy drop). */
export function reachedArena(ctx: AppCtx): number {
  const { profile, achievements, season } = ctx.meta;
  return reachedArenaIndex(profile.trophies, Math.max(achievements.counters.bestTrophies, season.best));
}

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** What the unlocks look at: the arena reached, the guided battle, trophy wins. */
export function unlockFacts(ctx: AppCtx): UnlockFacts {
  return { arena: reachedArena(ctx), tutored: tutorialDone(), trophyWins: firstSteps().wins };
}

export const isUnlocked = (ctx: AppCtx, f: Feature): boolean => featureUnlocked(f, unlockFacts(ctx));

/** Unlocked but never looked at. */
export function isFeatureNew(ctx: AppCtx, f: Feature): boolean {
  const at = unlockFacts(ctx);
  return isNew(f, loadSeen(storage(), at), at);
}

/** Clear the NEW badge for these features. */
export function markFeaturesSeen(ctx: AppCtx, fs: readonly Feature[]): void {
  const at = unlockFacts(ctx);
  const st = storage();
  saveSeen(st, markSeen(loadSeen(st, at), fs, at));
}

export interface UnlockNewsOpts {
  /** Something on Home needs the kid first (the first-chest pointer): moments wait. */
  busy?: boolean;
  /** Where each moment's "Show me" goes. */
  show?: Partial<Record<"sandbox" | "challenges", () => void>>;
}

/**
 * Newly unlocked features, once each. Sandbox and Challenges get their own
 * picture moment, one per visit to Home (the other waits for the next
 * visit); the rest get a small toast.
 */
export function toastNewUnlocks(ctx: AppCtx, opts: UnlockNewsOpts = {}): void {
  const at = unlockFacts(ctx);
  const st = storage();
  const state = loadSeen(st, at);
  const pending = pendingToasts(state, at);
  // The New cards sheet, What's new / Welcome back, another moment or the
  // Settings sheet (Home is drawn again under it when the Numbers choice changes) already on screen: wait.
  const covered =
    typeof document !== "undefined" && document.querySelector(".nc-backdrop, .um-backdrop, .wn-backdrop, .v2-settings-sheet") !== null;
  const moment = momentDue(pending, !!opts.busy || covered) as "sandbox" | "challenges" | null;
  const due = pending.filter((f) => !MOMENT_FEATURES.includes(f));
  const shown = moment ? [...due, moment] : due;
  if (shown.length === 0) return;
  saveSeen(st, markToasted(state, shown));
  if (moment) {
    document.body.appendChild(
      buildMoment({
        feature: moment,
        tr: ctx.tr,
        onShow: () => {
          sfx(ctx, "uiTap");
          markFeaturesSeen(ctx, [moment]);
          opts.show?.[moment]?.();
        },
      }),
    );
  }
  // Up to two arrive one by one; a bigger jump is summed up in one toast.
  const groups: Feature[][] = due.length <= 2 ? due.map((f) => [f]) : [due];
  groups.forEach((fs, i) => {
    const en = fs.map((f) => FEATURE_LABEL[f][0]).join(", ");
    const ar = fs.map((f) => FEATURE_LABEL[f][1]).join("، ");
    window.setTimeout(() => toast(ctx.tr(`Unlocked: ${en}!`, `فُتح: ${ar}!`), "accent"), 500 + i * 900);
  });
}

/** A small "NEW" pill. */
export const newBadge = (ctx: AppCtx): HTMLElement => {
  const b = badge(ctx.tr("NEW", "جديد"), "accent");
  b.classList.add("v2-new");
  return b;
};

/**
 * The quiet NEW: the same word, standing still (no bob), for a tile the
 * child has not opened yet (meta/tilesSeen.ts). It goes after the first
 * visit and asks nothing.
 */
export const quietNewBadge = (ctx: AppCtx): HTMLElement => {
  const b = newBadge(ctx);
  b.classList.add("v2-new--quiet");
  return b;
};

/** A lock pill: lock icon plus "Arena N". */
export function lockBadge(ctx: AppCtx, f: Feature): HTMLElement {
  const b = document.createElement("span");
  b.className = "v2-lock";
  b.innerHTML = icon("lock");
  const t = document.createElement("span");
  t.textContent = arenaLabel(ctx, featureArena(f));
  b.appendChild(t);
  return b;
}

// ---- Resource bar ---------------------------------------------------------------

/**
 * Top bar: the player chip (crest, name, trophies; opens Profile), gold
 * (the one currency) and the Settings gear.
 */
export function buildTopBar(ctx: AppCtx, goTab: (t: HomeTab) => void): HTMLElement {
  const { tr } = ctx;
  const bar = document.createElement("header");
  bar.className = "v2-topbar";

  const me = document.createElement("button");
  me.type = "button";
  me.className = "v2-me";
  me.setAttribute("aria-label", tr("Open your profile", "افتح ملفك"));
  me.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    goTab("profile");
  });
  bar.appendChild(me);

  const res = document.createElement("div");
  res.className = "v2-res";
  bar.appendChild(res);

  const gear = document.createElement("button");
  gear.type = "button";
  gear.className = "v2-gear";
  gear.innerHTML = icon("settings");
  gear.setAttribute("aria-label", tr("Settings", "الإعدادات"));
  gear.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    openPiece(settingsPiece, (m) => m.openSettings({ onClose: () => refreshTopBars(ctx), onReplayTutorial: () => openPiece(tutorialPiece, (t) => t.startTutorial(ctx)) }));
  });
  bar.appendChild(gear);

  fillTopBar(ctx, bar);
  return bar;
}

function fillTopBar(ctx: AppCtx, bar: HTMLElement): void {
  const { profile } = ctx.meta;
  const me = bar.querySelector<HTMLElement>(".v2-me");
  if (me) {
    me.innerHTML =
      `<span class="v2-me-crest">${crestIcon()}</span>` +
      `<span class="v2-me-text"><b class="v2-me-name"></b>` +
      `<span class="v2-me-trophies">${icon("trophy")}<span>${fmtNum(profile.trophies)}</span></span></span>`;
    me.querySelector(".v2-me-name")!.textContent = playerName(ctx);
  }
  const res = bar.querySelector<HTMLElement>(".v2-res");
  if (res) {
    res.innerHTML = `<span class="v2-chip v2-chip--gold" aria-label="${ctx.tr("Gold", "ذهب")}">${icon("coin")}<b>${fmtNum(profile.gold)}</b></span>`;
  }
}

/** Re-read gold, trophies, name and crest into every mounted top bar (and the tab badges). */
export function refreshTopBars(ctx: AppCtx): void {
  document.querySelectorAll<HTMLElement>(".v2-topbar").forEach((bar) => fillTopBar(ctx, bar));
  refreshTabBadges(ctx);
}

// ---- Tab bar ------------------------------------------------------------------------

/** The four-tab bar. `active` is null on sub-screens (no tab lit). */
export function buildTabBar(ctx: AppCtx, active: HomeTab | null, pick: (t: HomeTab) => void): HTMLElement {
  const nav = document.createElement("nav");
  nav.className = "home-tabs v2-tabs";
  nav.setAttribute("aria-label", ctx.tr("Main menu", "القائمة الرئيسية"));
  for (const [id, ic, en, ar] of TABS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "home-tab" + (id === active ? " active" : "");
    b.dataset.tab = id;
    b.innerHTML = `${icon(ic)}<span>${ctx.tr(en, ar)}</span>`;
    b.setAttribute("aria-current", id === active ? "page" : "false");
    b.addEventListener("click", () => pick(id));
    const dot = document.createElement("span");
    dot.className = "dq-tab-badge";
    dot.setAttribute("aria-hidden", "true");
    dot.hidden = true;
    b.appendChild(dot);
    nav.appendChild(b);
  }
  paintTabBadges(ctx, nav, tabBadgeCounts(ctx));
  return nav;
}

// ---- Tab dots -------------------------------------------------------------------

/**
 * Which tabs have something to collect on their own screen right now:
 * Battle the quests and the payouts waiting on Home, Trail the Trophy
 * Trail and the Crown Pass, Me the achievements. Pure rules live in
 * meta/progress (tabBadges).
 */
export function tabBadgeCounts(ctx: AppCtx): Record<HomeTab, boolean> {
  const { meta } = ctx;
  const { profile, achievements, season } = meta;
  let road: { reached: number; claimed: readonly number[] } | undefined;
  let pass: PassState | null = null;
  let inbox = 0;
  try {
    road = { reached: Math.max(profile.trophies, achievements.counters.bestTrophies, season.best), claimed: loadRoad().claimed };
    pass = loadPass(season.key);
    inbox = loadInbox().length;
  } catch {
    // storage blocked: no road, pass or inbox dot
  }
  const quests = meta.quests.date === dateKey(new Date()) ? meta.quests : null;
  return tabBadges(badgeCounts({ profile, levels: meta.cardLevels, road, pass, achievements, quests, inbox }));
}

/**
 * One small dot, never a number, and never on the tab the child is on
 * (whatever waits there is already in front of them). `has-badge` and the
 * spoken label follow the dot.
 */
export function paintTabBadges(ctx: AppCtx, nav: HTMLElement, dots: Record<HomeTab, boolean>): void {
  const { tr } = ctx;
  for (const [id, , en, ar] of TABS) {
    const b = nav.querySelector<HTMLElement>(`.home-tab[data-tab="${id}"]`);
    const dot = b?.querySelector<HTMLElement>(".dq-tab-badge");
    if (!b || !dot) continue;
    const on = !!dots[id] && !b.classList.contains("active");
    dot.hidden = !on;
    dot.textContent = "";
    b.classList.toggle("has-badge", on);
    if (on) b.setAttribute("aria-label", tr(`${en}: something to collect`, `${ar}: فيها ما تستلمه`));
    else b.removeAttribute("aria-label");
  }
}

/** Repaint every mounted tab bar's dots (after a claim, an upgrade, a tab change…). */
export function refreshTabBadges(ctx: AppCtx): void {
  const navs = document.querySelectorAll<HTMLElement>(".v2-tabs");
  if (navs.length === 0) return;
  const dots = tabBadgeCounts(ctx);
  navs.forEach((nav) => paintTabBadges(ctx, nav, dots));
}

// ---- Sub-screen frame ----------------------------------------------------------

export interface SubscreenOpts {
  /** Screen id for the screen hook (e.g. "collection"). */
  id: string;
  title: string;
  /** Fill the scrolling body. */
  build: (body: HTMLElement) => void;
  /** Runs before leaving by Back or a tab (stop previews, save drafts…). */
  onLeave?: () => void;
  /** Where Back goes; default Home. */
  onBack?: () => void;
  /** Pinned under the body, above the tab bar (e.g. a Start button). */
  footer?: HTMLElement;
  /** Element at the header's inline end. */
  trailing?: HTMLElement;
}

/**
 * Render a sub-screen inside the shell: resource bar, a header with a
 * 44px Back button at the inline start, the scrolling body, an optional
 * sticky footer and the tab bar. Shows it as screen `id`.
 */
export function mountSubscreen(ctx: AppCtx, o: SubscreenOpts): { root: HTMLElement; body: HTMLElement } {
  const { pickerRoot, tr } = ctx;
  pickerRoot.innerHTML = "";
  applyDir(pickerRoot);
  const root = document.createElement("div");
  root.className = "v2-screen";
  root.dataset.screen = o.id;
  applyDir(root);
  applyMotion(root);

  const leave = (then: () => void): void => {
    o.onLeave?.();
    then();
  };
  const goTab = (t: HomeTab): void =>
    leave(() => {
      sfx(ctx, "uiTap");
      setHomeTab(t);
      ctx.openHome();
    });

  root.appendChild(buildTopBar(ctx, goTab));
  root.appendChild(
    screenHeader({
      title: o.title,
      backLabel: tr("Back", "رجوع"),
      onBack: () =>
        leave(() => {
          sfx(ctx, "uiBack");
          (o.onBack ?? ctx.openHome)();
        }),
      trailing: o.trailing,
    }),
  );
  const body = document.createElement("div");
  body.className = "v2-screen-body";
  root.appendChild(body);
  o.build(body);
  if (o.footer) {
    o.footer.classList.add("v2-footer");
    root.appendChild(o.footer);
  }
  root.appendChild(buildTabBar(ctx, null, goTab));
  pickerRoot.appendChild(root);
  ctx.showPicker(o.id);
  return { root, body };
}

// ---- Two columns on a tablet (S28) --------------------------------------------

/**
 * Two columns for a tablet-wide screen: `a` at the inline start (the right
 * in the Golden Age, which reads right to left) and `b` beside it. Fill `a`
 * first, then `b`, so the parts keep their order. On a phone both columns
 * are display: contents (styles/tablet.css): the screen is one column with
 * the parts in the same order, exactly as before. `scroll` lets each column
 * scroll on its own on a tablet (the deck stays in view beside a long
 * collection).
 */
export function splitColumns(host: HTMLElement, kind: string, scroll = false): { a: HTMLElement; b: HTMLElement } {
  const split = document.createElement("div");
  split.className = `v2-split v2-split--${kind}` + (scroll ? " v2-split--scroll" : "");
  const a = document.createElement("div");
  a.className = "v2-col v2-col--a";
  const b = document.createElement("div");
  b.className = "v2-col v2-col--b";
  split.append(a, b);
  host.appendChild(split);
  return { a, b };
}

/** How far each column of `host`'s two-column screen is scrolled (a redraw puts them back). */
export function columnScroll(host: HTMLElement): number[] {
  return Array.from(host.querySelectorAll<HTMLElement>(".v2-split--scroll .v2-col"), (c) => c.scrollTop);
}

/** Put the columns back where `columnScroll` found them (or at the top). */
export function restoreColumnScroll(host: HTMLElement, tops: readonly number[]): void {
  host.querySelectorAll<HTMLElement>(".v2-split--scroll .v2-col").forEach((c, i) => {
    c.scrollTop = tops[i] ?? 0;
  });
}

/**
 * The box that scrolls `el` into view: its own column when the columns
 * scroll on their own (a tablet), else the screen body or the tab panel.
 */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
  const col = el.closest<HTMLElement>(".v2-split--scroll .v2-col");
  if (col && getComputedStyle(col).display !== "contents") return col;
  return el.closest<HTMLElement>(".v2-screen-body, .v2-panel");
}

/** A titled section inside a screen body or tab panel. */
export function section(title: string, extra?: HTMLElement): { el: HTMLElement; head: HTMLElement } {
  const el = document.createElement("section");
  el.className = "v2-section";
  const head = document.createElement("div");
  head.className = "v2-section-head";
  const h = document.createElement("h3");
  h.textContent = title;
  head.appendChild(h);
  if (extra) head.appendChild(extra);
  el.appendChild(head);
  return { el, head };
}

// ---- Claim buttons (quests and achievements) --------------------------------------

export type ClaimState = "locked" | "claimable" | "claimed";

/**
 * A 44px reward button in one of three states: locked (grey with a lock),
 * claimable (gold, pulsing) or claimed (green check).
 */
export function claimButton(ctx: AppCtx, state: ClaimState, reward: number, onClaim: () => void): HTMLButtonElement {
  const { tr } = ctx;
  const b = document.createElement("button");
  b.type = "button";
  b.className = `v2-claim is-${state}`;
  if (state === "claimed") {
    b.innerHTML = icon("check");
    b.disabled = true;
    b.setAttribute("aria-label", tr("Claimed", "تم الاستلام"));
  } else if (state === "claimable") {
    b.innerHTML = `${icon("coin")}<span>${fmtNum(reward)}</span>`;
    b.setAttribute("aria-label", tr(`Claim ${fmtNum(reward)} gold`, `استلم ${fmtNum(reward)} ذهب`));
    b.addEventListener("click", () => {
      sfx(ctx, "claim");
      onClaim();
    });
  } else {
    b.innerHTML = `${icon("lock")}<span>${fmtNum(reward)}</span>`;
    b.disabled = true;
    b.setAttribute("aria-label", tr(`Locked: ${fmtNum(reward)} gold when complete`, `مقفل: ${fmtNum(reward)} ذهب عند الإكمال`));
  }
  return b;
}

/** One progress row of a quest or achievement board. */
export function goalRow(label: string, progress: number, target: number, button: HTMLElement): HTMLElement {
  const row = document.createElement("div");
  row.className = "v2-goal";
  const text = document.createElement("div");
  text.className = "v2-goal-text";
  const l = document.createElement("span");
  l.className = "v2-goal-label";
  l.textContent = label;
  text.appendChild(l);
  const bar = document.createElement("div");
  bar.className = "v2-goal-bar";
  const fill = document.createElement("i");
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, progress / target)) * 100)}%`;
  bar.appendChild(fill);
  const c = document.createElement("span");
  c.textContent = `${fmtNum(Math.min(target, Math.round(progress)))} / ${fmtNum(target)}`;
  bar.appendChild(c);
  text.appendChild(bar);
  row.append(text, button);
  return row;
}
