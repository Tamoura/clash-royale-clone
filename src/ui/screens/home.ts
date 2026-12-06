/**
 * Home: the edition gate on first visit, then the home shell — resource
 * bar, a window onto the live arena (full diorama on the Battle tab, a
 * 72px strip elsewhere), the tab panel and the bottom tab bar.
 *
 * Four tabs of our own (S20), no Shop:
 * - Cards: the deck, the Champion Studio entry, then the collection.
 *   Growing a card with gold is in that card's info (cardInfo.ts).
 * - Battle: one tap on Battle starts a bot match with the saved deck and
 *   setup; Play a friend is a second big button under it; the chip row
 *   under them opens Battle Setup. Then the 'battle-top' slot (payouts
 *   waiting), the quests, the gifts saved for later, the next card on the
 *   trail and 'battle-bottom'.
 *   On a phone it fits one screen with the quests in view.
 * - Trail (id "events"): the 'trail' slot (the Trophy Trail), the
 *   Adventure Trail (S38), Four Banners (S41, from 16 cards), Challenges,
 *   Party modes, Draft, Daily, Family turns (S42) and Watch again (S43),
 *   then the 'events' slot (the Crown Pass, its one place).
 * - Me (id "profile"): identity, record, the Tower wardrobe, achievements
 *   and Settings.
 */
import { onlineAllowed } from "../../app/grownUps";
import type { AppCtx } from "../../app/ctx";
import { on } from "../../app/hooks";
import { renderHomeSlots, type HomeSlot } from "../../app/slots";
import type { CardId } from "../../game/cards";
import { hasSavedChampion } from "../../game/customcard";
import { dateKey } from "../../game/daily";
import { trophyProgress } from "../../meta/arenas";
import { isOwnedDeck, ownedSet } from "../../meta/progress";
import { claimQuest, isComplete, loadQuests, questDef, saveQuests } from "../../meta/quests";
import { type Feature } from "../../meta/unlocks";
import { isDailyDone } from "../../match/rewards";
import { ARABIC, EDITION_CHOSEN } from "../../render3d/theme";
import { button, toast } from "../components";
import { fmtNum } from "../i18n";
import { icon, type IconName } from "../icons";
import { reducedMotion } from "../prefs";
import { homeWindowPx } from "../tabletMenus";
import { enforceUnlocks, openBattleSetup, roadStrip, setupChipRow, startSetupBattle } from "./battleSetup";
// The card info sheet loads on first use (src/app/pieces.ts).
import { cardInfoPiece } from "../../app/pieces";
import { lazyCall } from "../pieceWait";
const openCardInfo = lazyCall(cardInfoPiece, (m) => m.openCardInfo);
import { buildCollectionGroups, cardTile } from "./collection";
import { PACE_ICON, averageCost, deckPace, type DeckPace } from "./cardStats";
import { giftGuideShowing, giftShelf, nextCardGoal } from "./chests";
import { dailyTileSub } from "./dailyTile";
import { activateSlot, readSlots, slotName, slotSwitcher } from "./deckSlots";
import { buildEditionGate } from "./editionGate";
import {
  applyDir,
  applyMotion,
  buildTabBar,
  buildTopBar,
  claimButton,
  columnScroll,
  getHomeTab,
  goalRow,
  isFeatureNew,
  isUnlocked,
  markFeaturesSeen,
  newBadge,
  quietNewBadge,
  refreshTabBadges,
  refreshTopBars,
  restoreColumnScroll,
  scrollerOf,
  section,
  setHomeTab,
  sfx,
  splitColumns,
  tabIndex,
  toastNewUnlocks,
  type ClaimState,
  type HomeTab,
} from "./frame";
import { partyIsNew } from "./partyTile";
// Party modes load on first use (src/app/pieces.ts).
import { partyPiece } from "../../app/pieces";
const openPartyModes = lazyCall(partyPiece, (m) => m.openPartyModes);
import { adventureTile } from "./adventureTile";
import { bannersTile } from "./fourBannersTile";
import { tileIsNew } from "../../meta/tilesSeen";
import { buildProfileTab } from "./profile";
import { fitTileArt, keepFitted, pinnedButtonTop } from "./tileFit";

// Cleanups returned by home-slot providers (and tab timers); run when the
// tab is redrawn, the home is rebuilt, or another screen opens.
let slotCleanups: (() => void)[] = [];
function cleanupSlots(): void {
  const done = slotCleanups;
  slotCleanups = [];
  for (const fn of done) fn();
}
on("screen", (s) => {
  if (s.id !== "home") cleanupSlots();
});
function fillSlot(slot: HomeSlot, host: HTMLElement): void {
  slotCleanups.push(renderHomeSlots(slot, host));
}

export function buildHome(ctx: AppCtx): void {
  const { pickerRoot } = ctx;
  cleanupSlots();
  pickerRoot.innerHTML = "";
  if (EDITION_CHOSEN && ctx.variant) {
    buildHomeShell(ctx);
    return;
  }
  // Edition gate: nothing else is reachable until an edition is picked.
  buildEditionGate(ctx);
}

/** The home shell; the active tab persists while the app runs. */
export function buildHomeShell(ctx: AppCtx): void {
  const { pickerRoot, scene, stage } = ctx;
  applyDir(pickerRoot);
  enforceUnlocks(ctx);

  const shell = document.createElement("div");
  shell.className = "home-shell v2-home";
  applyDir(shell);
  applyMotion(shell);
  pickerRoot.appendChild(shell);

  // Stage the diorama: your arena, swaying behind the window.
  scene.setArenaLook(ctx.battleArenaId());
  scene.setShowcase(true, 0.5);

  const goTab = (t: HomeTab): void => {
    if (t === getHomeTab()) {
      const behavior: ScrollBehavior = reducedMotion() ? "auto" : "smooth";
      panel.scrollTo({ top: 0, behavior });
      // A tablet's Cards columns scroll on their own: back to the top too.
      panel.querySelectorAll<HTMLElement>(".v2-split--scroll .v2-col").forEach((c) => c.scrollTo({ top: 0, behavior }));
      return;
    }
    sfx(ctx, "uiTap");
    const from = tabIndex(getHomeTab());
    setHomeTab(t);
    drawTab(from);
  };

  shell.appendChild(buildTopBar(ctx, goTab));
  const win = document.createElement("div");
  win.className = "home-window v2-window";
  shell.appendChild(win);
  const panel = document.createElement("div");
  panel.className = "home-panel v2-panel";
  shell.appendChild(panel);
  const tabs = buildTabBar(ctx, getHomeTab(), goTab);
  shell.appendChild(tabs);

  /** Redraw the current tab; `from` (a tab index) slides it in. */
  function drawTab(from: number | null = null): void {
    cleanupSlots();
    const tab = getHomeTab();
    tabs.querySelectorAll<HTMLElement>(".home-tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
    shell.dataset.tab = tab;
    drawWindow(ctx, win, tab === "battle");
    const keep = from === null ? panel.scrollTop : 0;
    const keepCols = from === null ? columnScroll(panel) : [];
    panel.innerHTML = "";
    const redraw = (): void => drawTab(null);
    if (tab === "battle") battleTab(ctx, panel, redraw);
    else if (tab === "cards") cardsTab(ctx, panel, redraw);
    else if (tab === "events") eventsTab(ctx, panel);
    else buildProfileTab(ctx, panel, (host) => fillSlot("profile", host), redraw);
    panel.scrollTop = keep;
    restoreColumnScroll(panel, keepCols);
    // Every redraw follows a change (a claim, an upgrade, a purchase): recount.
    refreshTabBadges(ctx);
    const to = tabIndex(tab);
    if (from !== null && from !== to && !reducedMotion()) {
      // Slide in from the side of the tab we came from (mirrored in RTL).
      const dir = Math.sign(to - from) * (ARABIC ? -1 : 1);
      panel.animate(
        [
          { transform: `translateX(${dir * 32}px)`, opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
  }
  drawTab(null);

  // Fit the diorama to the Battle-tab window once the shell is laid out;
  // the strip on other tabs keeps the same framing (no camera jump). A
  // tablet turned the other way up fits it again for the new window.
  const fit = (): void => {
    if (!scene.showcase) return; // a battle has started since
    const h = stage.clientHeight || 1;
    const top = win.getBoundingClientRect().top;
    const banner = win.querySelector<HTMLElement>(".v2-arena")?.offsetHeight ?? 96;
    const bottom = top + homeWindowPx(window.innerWidth, window.innerHeight) - banner - 8;
    if (bottom > 0) scene.setShowcase(true, Math.min(0.9, Math.max(0.3, bottom / h)));
  };
  requestAnimationFrame(fit);
  const refit = (): void => {
    if (!shell.isConnected || !scene.showcase) {
      window.removeEventListener("resize", refit);
      return;
    }
    requestAnimationFrame(fit);
  };
  window.addEventListener("resize", refit);

  // New things arrive one at a time: Sandbox and Challenges each get a
  // picture moment, but not over the first-gift pointer.
  const guiding = giftGuideShowing();
  toastNewUnlocks(ctx, {
    busy: guiding,
    show: {
      sandbox: () => openBattleSetup(ctx, () => drawTab(null)),
      challenges: () => ctx.openChallenges(),
    },
  });
}

// ---- Arena window -----------------------------------------------------------------

function drawWindow(ctx: AppCtx, win: HTMLElement, full: boolean): void {
  const { tr, meta } = ctx;
  win.classList.toggle("is-strip", !full);
  win.innerHTML = "";
  const prog = trophyProgress(meta.profile.trophies);
  const banner = document.createElement("div");
  banner.className = "home-arena-banner v2-arena";
  const name = document.createElement("div");
  name.className = "home-arena-name";
  name.textContent = tr(prog.current.name, prog.current.ar);
  banner.appendChild(name);
  const road = document.createElement("div");
  road.className = "home-road v2-road";
  road.setAttribute("role", "progressbar");
  road.setAttribute("aria-valuemin", "0");
  road.setAttribute("aria-valuemax", "100");
  road.setAttribute("aria-valuenow", String(Math.round(prog.ratio * 100)));
  road.innerHTML =
    `<div class="home-road-fill" style="inline-size:${Math.round(prog.ratio * 100)}%"></div>` +
    `<span>${icon("trophy")} ${fmtNum(meta.profile.trophies)}${prog.next ? `<span class="home-road-goal"> / ${fmtNum(prog.next.trophies)}</span>` : ""}</span>`;
  banner.appendChild(road);
  if (full && prog.next) {
    const next = document.createElement("div");
    next.className = "home-arena-next";
    next.textContent = `${tr("Next", "التالي")}: ${tr(prog.next.name, prog.next.ar)}`;
    banner.appendChild(next);
  }
  win.appendChild(banner);
}

// ---- Battle tab ---------------------------------------------------------------------

/** One tap: the saved deck and setup straight into a bot match (battleSetup.ts startSetupBattle). */
const startBattle = startSetupBattle;

export function battleTab(ctx: AppCtx, panel: HTMLElement, redraw: () => void): void {
  const { tr } = ctx;
  // On a tablet: Battle, Play a friend, the setup and any payout waiting
  // (the Season over card) in one column; the quests at the top of the
  // other, with the gifts saved for later and the next card under them, so
  // all three quests show on a tablet on its side, whatever waits beside
  // Battle. On a phone one column in the same order (a, then b): Battle,
  // the setup, the quests, the gifts, the next card.
  const { a, b } = splitColumns(panel, "battle");
  const play = document.createElement("div");
  play.className = "home-play-row";
  const go = document.createElement("button");
  go.type = "button";
  go.className = "battle-btn home-battle";
  go.setAttribute("aria-label", tr("Start a battle against the bot", "ابدأ معركة ضد الروبوت"));
  go.innerHTML = `${icon("sword")}<span>${tr("Battle", "قتال")}</span>`;
  go.addEventListener("click", () => startBattle(ctx));
  play.appendChild(go);
  // Play a friend: only while friend games are on for this tablet (the Grown-ups corner, S51).
  if (onlineAllowed()) play.appendChild(friendButton(ctx));
  else play.classList.add("home-play-row--solo");
  a.appendChild(play);
  a.appendChild(setupChipRow(ctx, redraw));

  fillSlot("battle-top", a);
  b.appendChild(questBoard(ctx, redraw));
  // The gifts saved for later (none: nothing shows) and the next card on
  // the trail: two self-contained pieces (ui/screens/chests.ts). The shelf's
  // "See all" opens the Gifts screen.
  const shelf = giftShelf(ctx, redraw, () => {
    sfx(ctx, "uiTap");
    ctx.openChests();
  });
  if (shelf) b.appendChild(shelf);
  const goal = nextCardGoal(ctx);
  if (goal) b.appendChild(goal);
  fillSlot("battle-bottom", b);
  // The first-gift pointer: on a short phone the shelf sits under the
  // quests, so bring it into view while the hand points at it.
  if (shelf && giftGuideShowing()) requestAnimationFrame(() => bringIntoView(shelf, go));
}

/** A box in page px (a DOMRect's edges). */
interface Edges {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * How far to scroll a panel (`p`, its box) so all of `r` shows, 8 px to
 * spare. When `keep` (Battle) stands beside `r` in another column (a
 * tablet), the panel never scrolls Battle out of full view for it (round
 * 10: right after the guided battle the first gift's shelf scrolled the
 * whole panel, and Battle sat half under the arena's name card); the gift
 * then shows its top under the hand. One column (a phone): as before.
 */
export function shelfScrollBy(r: Edges, p: Edges, keep: Edges | null): number {
  if (r.bottom <= p.bottom) return 0;
  let by = r.bottom - p.bottom + 8;
  if (keep && (keep.right <= r.left || keep.left >= r.right)) by = Math.min(by, Math.max(0, keep.top - p.top - 8));
  return Math.max(0, by);
}

/** Scroll `el`'s own scroller just enough to show all of it (keeping `keep` in view beside it). */
function bringIntoView(el: HTMLElement, keep: HTMLElement | null = null): void {
  const box = el.isConnected ? scrollerOf(el) : null;
  if (!box) return;
  const by = shelfScrollBy(el.getBoundingClientRect(), box.getBoundingClientRect(), keep?.isConnected ? keep.getBoundingClientRect() : null);
  if (by > 0) box.scrollTop += by;
}

/**
 * Play a friend, a second big button under Battle (S20, S21): the friend
 * lobby with a room code and a QR code. A deck with the Champion stays for
 * bot battles (a tap says so); a deck that cannot be played opens the deck
 * editor, as Battle does. Opening the lobby starts the game server waking
 * (S22, lobby.ts). Only while friend games are on for this tablet.
 */
export function friendButton(ctx: AppCtx): HTMLButtonElement {
  const { tr, meta } = ctx;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "home-friend";
  b.innerHTML = icon("users");
  const label = document.createElement("span");
  label.textContent = tr("Play a friend", "العب مع صديق");
  b.appendChild(label);
  const champion = meta.playerDeck.includes("champion");
  const why = tr("Your Champion is for bot battles only", "بطلك لمعارك الروبوت فقط");
  if (champion) {
    b.classList.add("is-disabled");
    b.setAttribute("aria-disabled", "true");
    b.setAttribute("aria-description", why);
  }
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    if (meta.playerDeck.includes("champion")) {
      toast(why, "accent");
      return;
    }
    if (!isOwnedDeck(meta.playerDeck, ownedSet(meta.profile.owned))) {
      ctx.openDeckPicker({ mode: "battle" });
      return;
    }
    ctx.openLobby();
  });
  return b;
}

/**
 * The quest board: up to three goals, gold on claim. Nothing expires: a
 * finished quest waits to be collected, and a collected one makes room
 * for a new quest the next day.
 */
function questBoard(ctx: AppCtx, redraw: () => void): HTMLElement {
  const { meta, tr } = ctx;
  const today = dateKey(new Date());
  if (meta.quests.date !== today) {
    meta.quests = loadQuests(today);
    saveQuests(meta.quests);
  }
  const quests = meta.quests;
  const s = section(tr("Quests", "المهام"));
  s.el.classList.add("v2-board", "quest-board");
  if (quests.claimed.length > 0) {
    const note = document.createElement("p");
    note.className = "v2-hint quest-board__note";
    note.textContent = tr("A new quest comes tomorrow for each one you collect.", "تأتي مهمة جديدة غدًا مكان كل مهمة تستلمها.");
    s.el.appendChild(note);
  }
  for (const id of quests.active) {
    const def = questDef(id);
    if (!def) continue;
    const state: ClaimState = quests.claimed.includes(id) ? "claimed" : isComplete(quests, id) ? "claimable" : "locked";
    const btn = claimButton(ctx, state, def.reward, () => {
      const res = claimQuest(meta.quests, id);
      if (!res) return;
      meta.quests = res.state;
      saveQuests(meta.quests);
      meta.profile = { ...meta.profile, gold: meta.profile.gold + res.reward };
      ctx.persistProfile();
      refreshTopBars(ctx);
      toast(tr(`+${fmtNum(res.reward)} gold`, `+${fmtNum(res.reward)} ذهب`), "success");
      redraw();
    });
    s.el.appendChild(goalRow(tr(def.en, def.ar), quests.progress[id] ?? 0, def.target, btn));
  }
  return s.el;
}

// ---- Cards tab ------------------------------------------------------------------------

/** The shortest the Cards tab's deck pictures get beside a tablet's collection (their height over their width). */
const DECK_COLUMN_ART_MIN = 0.7;

function cardsTab(ctx: AppCtx, panel: HTMLElement, redraw: () => void): void {
  const { tr, meta } = ctx;
  const deck = meta.playerDeck;
  // On a tablet: the deck (and the Studio) beside the collection, each
  // scrolling on its own, mirrored in the Golden Age (deck on the right).
  const { a, b } = splitColumns(panel, "cards", true);

  const tools = document.createElement("div");
  tools.className = "v2-deck-tools";
  tools.appendChild(avgCostChip(ctx, deck));
  tools.appendChild(
    button({ variant: "primary", icon: "pencil", label: tr("Edit", "تعديل"), onClick: () => ctx.openDeckPicker({ mode: "deck" }) }),
  );
  const d = section(tr("Battle deck", "تشكيلة المعركة"), tools);
  d.el.classList.add("v2-deck");
  // Deck slots: the lit one is the deck the next battle uses.
  const slots = readSlots(ctx);
  d.el.appendChild(
    slotSwitcher(ctx, slots, (i) => {
      if (i === slots.active) return;
      const next = activateSlot(ctx, slots, i);
      sfx(ctx, "uiTap");
      toast(tr(`${slotName(ctx, next, i)} is ready for battle`, `${slotName(ctx, next, i)} جاهزة للمعركة`), "success");
      redraw();
      // Keep the keyboard focus on the slot that was picked.
      panel.querySelector<HTMLButtonElement>(`.v2-deck .dq-slot[data-slot="${i}"]`)?.focus({ preventScroll: true });
    }),
  );
  const grid = document.createElement("div");
  grid.className = "v2-grid v2-grid--deck";
  for (let i = 0; i < 8; i++) {
    const id = deck[i];
    if (id) grid.appendChild(cardTile(ctx, id, () => openCardInfo(ctx, id, { onChange: redraw })));
    else {
      const empty = document.createElement("button");
      empty.type = "button";
      empty.className = "v2-tile is-empty";
      empty.setAttribute("aria-label", tr("Empty deck slot", "خانة فارغة في التشكيلة"));
      empty.addEventListener("click", () => ctx.openDeckPicker({ mode: "deck" }));
      grid.appendChild(empty);
    }
  }
  d.el.appendChild(grid);
  a.appendChild(d.el);
  // A tablet's deck column scrolls on its own with Edit pinned at its foot:
  // where two-line names (bigger text, the Golden Age) would push the last
  // row under Edit, the pictures get a little shorter instead (tileFit.ts).
  // On a phone nothing is pinned and the pictures stay square.
  keepFitted([a, grid], () => fitTileArt(grid, pinnedButtonTop(a, tools), DECK_COLUMN_ART_MIN, a));

  // Champion Studio entry
  const studio = document.createElement("button");
  studio.type = "button";
  studio.className = "v2-feature-card v2-feature-card--studio";
  studio.innerHTML = `<span class="v2-feature-icon">${icon("hammer")}</span><span class="v2-feature-text"><b></b><small></small></span>${icon("back", "v2-chev")}`;
  studio.querySelector("b")!.textContent = tr("Champion Studio", "ورشة البطل");
  studio.querySelector("small")!.textContent = hasSavedChampion()
    ? tr("Edit your own champion card", "عدّل بطاقة بطلك")
    : tr("Design your own champion card", "صمّم بطاقة بطلك الخاصة");
  studio.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    ctx.openStudio();
  });
  a.appendChild(studio);

  buildCollectionGroups(ctx, b, redraw);
}

/**
 * The deck's average Sparks cost with a picture of its pace beside it: a
 * rabbit for a fast deck, a boot for medium, a turtle for slow.
 */
export function avgCostChip(ctx: AppCtx, deck: readonly CardId[]): HTMLElement {
  const { tr } = ctx;
  const avg = Number(averageCost(deck).toFixed(1));
  const pace = deckPace(avg);
  const chip = document.createElement("span");
  chip.className = `v2-avg is-${pace}`;
  chip.dataset.pace = pace;
  chip.innerHTML = icon("elixir");
  const num = document.createElement("span");
  num.textContent = fmtNum(avg);
  const pic = document.createElement("span");
  pic.className = "v2-pace";
  pic.innerHTML = icon(PACE_ICON[pace]);
  const word = document.createElement("span");
  word.textContent = tr(...PACE_WORD[pace]);
  pic.appendChild(word);
  chip.append(num, pic);
  chip.setAttribute("role", "img");
  chip.setAttribute(
    "aria-label",
    tr(`Average cost ${fmtNum(avg)} sparks: ${PACE_WORD[pace][0].toLowerCase()} deck`, `متوسط الكلفة ${fmtNum(avg)} شرارة: تشكيلة ${PACE_WORD[pace][1]}`),
  );
  return chip;
}

const PACE_WORD: Record<DeckPace, [string, string]> = {
  fast: ["Fast", "سريعة"],
  medium: ["Medium", "متوسطة"],
  slow: ["Slow", "بطيئة"],
};

// ---- Trail tab (id "events") -------------------------------------------------------------

interface TileOpts {
  key: string;
  icon: IconName;
  title: string;
  sub: string;
  feature?: Feature;
  disabled?: boolean;
  onTap: () => void;
}

function eventTile(ctx: AppCtx, o: TileOpts): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `v2-event v2-event--${o.key}`;
  // Built piece by piece (not from markup): the same tile, and tests can read it.
  const art = document.createElement("span");
  art.className = "v2-event-art";
  art.innerHTML = icon(o.icon);
  const text = document.createElement("span");
  text.className = "v2-event-text";
  const title = document.createElement("b");
  title.textContent = o.title;
  const sub = document.createElement("small");
  sub.textContent = o.sub;
  text.append(title, sub);
  b.append(art, text);
  const locked = o.feature && !isUnlocked(ctx, o.feature) ? o.feature : null;
  if (locked) {
    // Not shown: the "More on the road" strip names the next unlock instead.
    b.classList.add("is-locked");
    b.disabled = true;
    b.hidden = true;
  } else if (o.disabled) {
    // Not ready yet: grey, readable, and a tap says why instead of doing nothing.
    b.classList.add("is-disabled");
    b.setAttribute("aria-disabled", "true");
  } else if (o.feature && isFeatureNew(ctx, o.feature)) {
    b.appendChild(newBadge(ctx));
  }
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    if (o.disabled) {
      toast(o.sub, "accent");
      return;
    }
    if (o.feature) markFeaturesSeen(ctx, [o.feature]);
    o.onTap();
  });
  return b;
}

/**
 * Family turns (S42): everyone takes a turn on this tablet, always open.
 * It and Watch again carry a quiet NEW until their first visit (meta/tilesSeen.ts).
 */
export function familyTile(ctx: AppCtx): HTMLButtonElement {
  const { tr } = ctx;
  const family = eventTile(ctx, {
    key: "family",
    icon: "users",
    title: tr("Family turns", "أدوار العائلة"),
    sub: tr("Take turns on one tablet", "أدوار على جهاز واحد"),
    onTap: () => ctx.openFamily(),
  });
  if (tileIsNew("family")) family.appendChild(quietNewBadge(ctx));
  return family;
}

/** Watch again (S43): your last battles and the show-me clips, always open. */
export function watchTile(ctx: AppCtx): HTMLButtonElement {
  const { tr } = ctx;
  const watch = eventTile(ctx, {
    key: "replay",
    icon: "tv",
    title: tr("Watch again", "شاهد مجددًا"),
    sub: tr("Your battles and show-me clips", "معاركك ومقاطع تشرح البطاقات"),
    onTap: () => ctx.openWatch(),
  });
  if (tileIsNew("watch")) watch.appendChild(quietNewBadge(ctx));
  return watch;
}

/**
 * The Trail tab (id "events"): the Trophy Trail first (the 'trail' slot),
 * the event tiles and the next unlock, and the Crown Pass in the 'events'
 * slot, the one place it lives.
 */
function eventsTab(ctx: AppCtx, panel: HTMLElement): void {
  const { tr } = ctx;
  // On a tablet: the Trophy Trail and the event tiles beside the Crown Pass track.
  const cols = splitColumns(panel, "events");
  const trail = document.createElement("div");
  trail.className = "v2-slot";
  cols.a.appendChild(trail);
  fillSlot("trail", trail);
  const grid = document.createElement("div");
  grid.className = "v2-events";
  // The Adventure Trail (S38): first and full width, with the next Gatekeeper's portrait.
  grid.appendChild(adventureTile(ctx, () => ctx.openAdventure()));
  // Four Banners (S41), right under the Adventure once the child has 16 cards.
  const banners = bannersTile(ctx);
  if (banners) grid.appendChild(banners);
  grid.appendChild(
    eventTile(ctx, {
      key: "challenges",
      icon: "puzzle",
      title: tr("Challenges", "التحديات"),
      sub: tr("Puzzles with a first win bonus", "ألغاز ومكافأة أول فوز"),
      feature: "challenges",
      onTap: () => ctx.openChallenges(),
    }),
  );
  // Party modes: every fun mode at once, always open (partyModes.ts).
  const party = eventTile(ctx, {
    key: "party",
    icon: "bunting",
    title: tr("Party modes", "أنماط المرح"),
    sub: tr("Every fun mode, any time", "كل الأنماط الممتعة، في أي وقت"),
    onTap: () => openPartyModes(ctx),
  });
  if (partyIsNew(ctx)) party.appendChild(newBadge(ctx));
  grid.appendChild(party);
  grid.appendChild(
    eventTile(ctx, {
      key: "draft",
      icon: "cards",
      title: tr("Draft", "الانتقاء"),
      sub: tr("Pick a deck card by card", "اختر تشكيلتك بطاقة بطاقة"),
      feature: "draft",
      onTap: () => ctx.openDraft(),
    }),
  );
  const done = isDailyDone();
  const daily = eventTile(ctx, {
    key: "daily",
    icon: "calendar",
    title: tr("Daily battle", "المعركة اليومية"),
    sub: "",
    onTap: () => {
      ctx.closeDeckPicker();
      ctx.startDaily();
    },
  });
  // What it gives, or that a new one comes tomorrow: no clock (dailyTile.ts).
  daily.querySelector("small")!.textContent = dailyTileSub(tr, done);
  if (done) {
    daily.classList.add("is-done");
    daily.insertAdjacentHTML("beforeend", `<span class="v2-event-done">${icon("check")}</span>`);
  }
  grid.appendChild(daily);
  grid.append(familyTile(ctx), watchTile(ctx));
  cols.a.appendChild(grid);
  const strip = roadStrip(ctx);
  if (strip) cols.a.appendChild(strip);
  const slot = document.createElement("div");
  slot.className = "v2-slot";
  cols.b.appendChild(slot);
  fillSlot("events", slot);
}
