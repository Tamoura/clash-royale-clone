/**
 * Home: the edition gate on first visit, then the home shell — resource
 * bar, a window onto the live arena (full diorama on the Battle tab, a
 * 72px strip elsewhere), the tab panel and the bottom tab bar.
 *
 * Tabs:
 * - Battle: one tap on Battle starts a bot match with the saved deck and
 *   setup; the chip row under it opens Battle Setup. Chests and daily
 *   quests sit between the 'battle-top' and 'battle-bottom' slots.
 * - Cards: the deck, the Champion Studio entry, then the collection.
 * - Shop: shard crafting, the chest room and the 'shop' slot.
 * - Events: Challenges, Party modes, Draft, Daily and the last-battle replay.
 * - Profile: identity, record, achievements and Settings.
 */
import type { AppCtx, MetaState } from "../../app/ctx";
import { on } from "../../app/hooks";
import { renderHomeSlots, type HomeSlot } from "../../app/slots";
import { getCard, type CardId } from "../../game/cards";
import { hasSavedChampion } from "../../game/customcard";
import { dateKey } from "../../game/daily";
import { trophyProgress } from "../../meta/arenas";
import { addShards } from "../../meta/collection";
import { SHARD_GOLD_PRICE, shardGoldPrice, spendGold, upgradeCost } from "../../meta/economy";
import { claimQuest, isComplete, loadQuests, questDef, saveQuests } from "../../meta/quests";
import { type Feature } from "../../meta/unlocks";
import { isDailyDone } from "../../match/rewards";
import { cardDisplayName } from "../../render/cardNames";
import { ARABIC, EDITION_CHOSEN } from "../../render3d/theme";
import { button, toast } from "../components";
import { rarityPips } from "../rarityPips";
import { countAr, fmtNum } from "../i18n";
import { icon, type IconName } from "../icons";
import { reducedMotion } from "../prefs";
import { homeWindowVh } from "../tabletMenus";
import { HAND_SVG } from "../tutorialOverlay";
import { enforceUnlocks, openBattleSetup, roadStrip, setupChipRow, startSetupBattle } from "./battleSetup";
import { CONFIRM_GOLD, cardProgress, openCardInfo } from "./cardInfo";
import { buildCollectionGroups, cardTile } from "./collection";
import { PACE_ICON, averageCost, deckPace, type DeckPace } from "./cardStats";
import { cardTileCanvas } from "./common";
import { dailyTileSub } from "./dailyTile";
import { activateSlot, readSlots, slotName, slotSwitcher } from "./deckPicker";
import { buildEditionGate } from "./editionGate";
import {
  applyDir,
  applyMotion,
  ask,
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
  refreshTabBadges,
  refreshTopBars,
  restoreColumnScroll,
  section,
  setHomeTab,
  sfx,
  splitColumns,
  tabIndex,
  toastNewUnlocks,
  type ClaimState,
  type HomeTab,
} from "./frame";
import { openPartyModes, partyIsNew } from "./partyModes";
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
    else if (tab === "shop") shopTab(ctx, panel, redraw);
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
    const bottom = top + window.innerHeight * homeWindowVh(window.innerWidth, window.innerHeight) - banner - 8;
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
  // picture moment, but not over the first-chest pointer.
  const guiding =
    chestGuideSlot(readStore("session", CHEST_PULSE_KEY), readStore("local", CHEST_TAPPED_KEY), ctx.meta.profile.chests) >= 0;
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

function battleTab(ctx: AppCtx, panel: HTMLElement, redraw: () => void): void {
  const { tr } = ctx;
  // On a tablet: Battle, its setup and the reward hub in one column, the
  // chest slots and daily quests beside them (one column on a phone).
  const { a, b } = splitColumns(panel, "battle");
  const go = document.createElement("button");
  go.type = "button";
  go.className = "battle-btn home-battle";
  go.setAttribute("aria-label", tr("Start a battle against the bot", "ابدأ معركة ضد الروبوت"));
  go.innerHTML = `${icon("sword")}<span>${tr("Battle", "قتال")}</span>`;
  go.addEventListener("click", () => startBattle(ctx));
  a.appendChild(go);
  a.appendChild(setupChipRow(ctx, redraw));

  fillSlot("battle-top", a);
  const guide = chestGuideSlot(readStore("session", CHEST_PULSE_KEY), readStore("local", CHEST_TAPPED_KEY), ctx.meta.profile.chests);
  // While the hand points at the first chest, the other chest calls to
  // action (the free chest's glow) go quiet.
  panel.classList.toggle("is-chest-guide", guide >= 0);
  b.appendChild(chestRow(ctx, guide));
  b.appendChild(questBoard(ctx, redraw));
  fillSlot("battle-bottom", b);
}

// ---- First-chest pointer ------------------------------------------------------------

/** Set (this session) by the tutorial win and by a result screen that granted a chest. */
export const CHEST_PULSE_KEY = "cr-clone-pulse-chest";
/** Set once the kid has tapped a chest slot: the pointer never shows again. */
export const CHEST_TAPPED_KEY = "cr-clone-chest-tapped";

/**
 * The chest slot the pointer hand bounces over: the first slot holding a
 * chest, while a chest was just earned (the session flag) and the kid has
 * never tapped a chest slot. -1 = no pointer.
 */
export function chestGuideSlot(
  pulse: string | null,
  tapped: string | null,
  chests: readonly (object | null | undefined)[],
): number {
  if (pulse !== "1" || tapped === "1") return -1;
  return chests.slice(0, 4).findIndex((c) => c !== null && c !== undefined);
}

function readStore(kind: "session" | "local", key: string): string | null {
  try {
    return (kind === "session" ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}

/** The first tap on a chest ends the guidance for good. */
function noteChestTapped(): void {
  try {
    localStorage.setItem(CHEST_TAPPED_KEY, "1");
    sessionStorage.removeItem(CHEST_PULSE_KEY);
  } catch {
    // storage blocked: the pointer just shows again next time
  }
}

/** Chest slots under the Battle button (tap to open the chest room). */
function chestRow(ctx: AppCtx, guide = -1): HTMLElement {
  const { tr } = ctx;
  const row = document.createElement("div");
  row.className = "home-chests v2-chests";
  const now = Date.now();
  for (let i = 0; i < 4; i++) {
    const slot = ctx.meta.profile.chests[i] ?? null;
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "home-chest" + (slot ? ` ${slot.rarity}` : " empty");
    if (!slot) {
      cell.innerHTML = `<span class="home-chest-label">${tr("Empty", "فارغ")}</span>`;
      cell.setAttribute("aria-label", tr("Empty chest slot", "خانة صندوق فارغة"));
    } else {
      const left = slot.readyAt - now;
      const label =
        left <= 0
          ? tr("Open!", "افتح!")
          : left < 3_600_000
            ? tr(`${fmtNum(Math.ceil(left / 60000))}m`, `${fmtNum(Math.ceil(left / 60000))}\u00a0د`)
            : tr(`${fmtNum(Math.ceil(left / 3_600_000))}h`, `${fmtNum(Math.ceil(left / 3_600_000))}\u00a0س`);
      cell.innerHTML = `${icon("chest")}<span class="home-chest-label">${label}</span>`;
      cell.setAttribute("aria-label", left <= 0 ? tr("Chest ready to open", "صندوق جاهز للفتح") : tr(`Chest: ${label}`, `صندوق: ${label}`));
      if (left <= 0) cell.classList.add("ready");
    }
    if (i === guide) {
      // A bouncing glove (the tutorial's own) points down at the new chest.
      cell.classList.add("is-guided");
      const hand = document.createElement("span");
      hand.className = "home-chest-hand";
      hand.setAttribute("aria-hidden", "true");
      hand.innerHTML = HAND_SVG;
      cell.appendChild(hand);
      cell.setAttribute("aria-description", tr("Your new chest: tap it!", "صندوقك الجديد: اضغطه!"));
    }
    cell.addEventListener("click", () => {
      sfx(ctx, "uiTap");
      if (slot) noteChestTapped();
      ctx.openChests();
    });
    row.appendChild(cell);
  }
  return row;
}

/** Daily quest board: three goals, gold on claim, fresh every day. */
function questBoard(ctx: AppCtx, redraw: () => void): HTMLElement {
  const { meta, tr } = ctx;
  const today = dateKey(new Date());
  if (meta.quests.date !== today) {
    meta.quests = loadQuests(today);
    saveQuests(meta.quests);
  }
  const quests = meta.quests;
  const s = section(tr("Daily quests", "مهام اليوم"));
  s.el.classList.add("v2-board", "quest-board");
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

// ---- Shop tab -------------------------------------------------------------------------

export interface CraftOffer {
  id: CardId;
  missing: number;
  price: number;
}

/** Owned cards short of shards for their next level, deck cards first. */
export function craftOffers(
  meta: Pick<MetaState, "cardLevels" | "playerDeck"> & { profile: Pick<MetaState["profile"], "owned" | "shards"> },
): CraftOffer[] {
  const out: CraftOffer[] = [];
  for (const id of meta.profile.owned) {
    const lvl = meta.cardLevels[id] ?? 1;
    const rarity = getCard(id).rarity;
    const cost = upgradeCost(rarity, lvl);
    if (!cost) continue;
    const missing = cost.shards - (meta.profile.shards[id] ?? 0);
    // Same per-rarity price as card info, so the two screens agree on legendaries.
    if (missing > 0) out.push({ id, missing, price: missing * shardGoldPrice(rarity) });
  }
  const inDeck = (id: CardId): number => (meta.playerDeck.includes(id) ? 0 : 1);
  return out.sort((a, b) => inDeck(a.id) - inDeck(b.id) || a.price - b.price).slice(0, 6);
}

function shopTab(ctx: AppCtx, panel: HTMLElement, redraw: () => void): void {
  const { tr, meta } = ctx;
  // On a tablet: the shard workshop beside the chests.
  const cols = splitColumns(panel, "shop");
  const s = section(tr("Shard workshop", "ورشة الشظايا"));
  s.el.classList.add("v2-shop");
  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = tr(
    `Short on shards? Craft them for ${fmtNum(SHARD_GOLD_PRICE)} gold each, ${fmtNum(shardGoldPrice("legendary"))} for a Legendary.`,
    `تنقصك شظايا؟ اصنعها مقابل ${fmtNum(SHARD_GOLD_PRICE)} ذهب لكل واحدة، و${fmtNum(shardGoldPrice("legendary"))} للأسطورية.`,
  );
  s.el.appendChild(hint);
  const offers = craftOffers(ctx.meta);
  if (offers.length === 0) {
    const none = document.createElement("p");
    none.className = "v2-empty";
    none.textContent = tr("Every card has the shards it needs.", "كل بطاقاتك لديها ما تحتاجه من شظايا.");
    s.el.appendChild(none);
  }
  for (const o of offers) {
    const row = document.createElement("div");
    row.className = "v2-offer";
    const art = document.createElement("button");
    art.type = "button";
    art.className = `v2-tile v2-tile--mini rarity-${getCard(o.id).rarity}`;
    art.appendChild(cardTileCanvas(o.id));
    art.appendChild(rarityPips(getCard(o.id).rarity));
    art.setAttribute("aria-label", tr(`${cardDisplayName(o.id)} card info`, `معلومات ${cardDisplayName(o.id)}`));
    art.addEventListener("click", () => openCardInfo(ctx, o.id, { onChange: redraw }));
    row.appendChild(art);
    const text = document.createElement("div");
    text.className = "v2-offer-text";
    const b = document.createElement("b");
    b.textContent = cardDisplayName(o.id);
    const small = document.createElement("small");
    const p = cardProgress(ctx, o.id);
    small.textContent = tr(
      `+${fmtNum(o.missing)} shards to reach level ${fmtNum(p.level + 1)}`,
      `+${fmtNum(o.missing)} شظايا للوصول إلى المستوى ${fmtNum(p.level + 1)}`,
    );
    text.append(b, small);
    row.appendChild(text);
    const buy = document.createElement("button");
    buy.type = "button";
    buy.className = "v2-buy";
    buy.innerHTML = `${icon("coin")}<span>${fmtNum(o.price)}</span>`;
    buy.setAttribute("aria-label", tr(`Craft ${fmtNum(o.missing)} shards for ${fmtNum(o.price)} gold`, `اصنع ${countAr(o.missing, "shard", "acc")} مقابل ${fmtNum(o.price)} ذهب`));
    buy.disabled = meta.profile.gold < o.price;
    buy.addEventListener("click", async () => {
      if (o.price >= CONFIRM_GOLD) {
        const ok = await ask({
          title: tr("Craft shards?", "صنع الشظايا؟"),
          body: tr(`Spend ${fmtNum(o.price)} gold on ${fmtNum(o.missing)} shards.`, `أنفق ${fmtNum(o.price)} ذهب على ${countAr(o.missing, "shard", "acc")}.`),
          okLabel: tr("Craft", "اصنع"),
          cancelLabel: tr("Not now", "ليس الآن"),
        });
        if (!ok) return;
      }
      const left = spendGold(meta.profile.gold, o.price);
      if (left === null) return;
      meta.profile = { ...meta.profile, gold: left, shards: addShards(meta.profile.shards, o.id, o.missing) };
      ctx.persistProfile();
      refreshTopBars(ctx);
      sfx(ctx, "claim");
      toast(tr(`${cardDisplayName(o.id)} can be upgraded`, `يمكن ترقية ${cardDisplayName(o.id)}`), "success");
      redraw();
    });
    row.appendChild(buy);
    s.el.appendChild(row);
  }
  cols.a.appendChild(s.el);

  const chests = document.createElement("button");
  chests.type = "button";
  chests.className = "v2-feature-card v2-feature-card--chests";
  chests.innerHTML = `<span class="v2-feature-icon">${icon("chest")}</span><span class="v2-feature-text"><b></b><small></small></span>${icon("back", "v2-chev")}`;
  chests.querySelector("b")!.textContent = tr("Chest room", "غرفة الصناديق");
  chests.querySelector("small")!.textContent = tr("Win trophy battles to earn chests", "انتصر في معارك الكؤوس لتربح الصناديق");
  chests.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    ctx.openChests();
  });
  cols.b.appendChild(chests);

  const slot = document.createElement("div");
  slot.className = "v2-slot";
  cols.b.appendChild(slot);
  fillSlot("shop", slot);
}

// ---- Events tab ------------------------------------------------------------------------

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
  b.innerHTML = `<span class="v2-event-art">${icon(o.icon)}</span><span class="v2-event-text"><b></b><small></small></span>`;
  b.querySelector("b")!.textContent = o.title;
  const sub = b.querySelector("small")!;
  sub.textContent = o.sub;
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

function eventsTab(ctx: AppCtx, panel: HTMLElement): void {
  const { tr } = ctx;
  // On a tablet: the event tiles beside the Crown Pass track.
  const cols = splitColumns(panel, "events");
  const grid = document.createElement("div");
  grid.className = "v2-events";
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
  const hasReplay = ctx.hasReplay();
  grid.appendChild(
    eventTile(ctx, {
      key: "replay",
      icon: "tv",
      title: tr("Last battle", "آخر معركة"),
      sub: hasReplay ? tr("Watch your last trophy battle", "شاهد آخر معركة كؤوس") : tr("Play a trophy battle to record one", "العب معركة كؤوس لتسجيلها"),
      disabled: !hasReplay,
      onTap: () => {
        ctx.closeDeckPicker();
        ctx.startReplay();
      },
    }),
  );
  cols.a.appendChild(grid);
  const strip = roadStrip(ctx);
  if (strip) cols.a.appendChild(strip);
  const slot = document.createElement("div");
  slot.className = "v2-slot";
  cols.b.appendChild(slot);
  fillSlot("events", slot);
}
