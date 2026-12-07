/**
 * Gifts on screen: opening one (from the result screen, the shelf, a
 * Trophy Trail or Crown Pass claim), the "Saved for later" shelf, the
 * "Next card on your trail" goal, and the Gifts screen (ctx.openChests,
 * the old chest room's place). No slots, no timers, no gems: a gift shows
 * what is inside before it opens, and opens whenever the child likes.
 *
 * Home pieces for the Home layout (the next round lays Home out):
 * - giftShelf(ctx, after): the saved gifts, or null when there are none.
 * - nextCardGoal(ctx): the next card on the trail, or null when every card is found.
 */
import "../styles/rewards.css";
import type { AppCtx } from "../../app/ctx";
import { recordChest as recordChestAch, saveAchievements } from "../../meta/achievements";
import {
  earnGift,
  loadGifts,
  payGift,
  saveGifts,
  takeGift,
  trailGoal,
  type Gift,
  type GiftFrom,
  type GiftSize,
} from "../../meta/gifts";
import { cardDisplayName } from "../../render/cardNames";
import { ARABIC } from "../../render3d/theme";
import { makeCardCanvas } from "../cardFrame";
import { screenHeader, toast, walletChips } from "../components";
import { giftArt, giftCount, giftInside, giftName, insideWords } from "../giftLook";
import { countAr, fmtNum } from "../i18n";
import { icon } from "../icons";
import { reducedMotion } from "../prefs";
import { HAND_SVG } from "../handArt";
// The reveal loads on first use (src/app/pieces.ts). What it used to bring
// into the start first still comes in here, in the same order, so the game
// starts up exactly as before (src/app/pieces.test.ts).
import "../feel";
import "../styles/deckSwap.css";
import { revealPiece } from "../../app/pieces";
import { pieceReady } from "../pieceWait";

// ---- Paying and opening ------------------------------------------------------------

/** Add gold to the profile and save. */
export function grantGold(ctx: AppCtx, gold: number): void {
  const { meta } = ctx;
  meta.profile = { ...meta.profile, gold: meta.profile.gold + Math.max(0, Math.floor(gold)) };
  ctx.persistProfile();
}

/** The profile a gift decides its contents from. */
function giftProfile(ctx: AppCtx): { trophies: number; owned: AppCtx["meta"]["profile"]["owned"]; deck: AppCtx["meta"]["playerDeck"] } {
  const { meta } = ctx;
  return { trophies: meta.profile.trophies, owned: meta.profile.owned, deck: meta.playerDeck };
}

/** Make a gift (its contents decided now) and put it on the shelf. */
export function earnGiftNow(ctx: AppCtx, size: GiftSize, from: GiftFrom): Gift {
  const res = earnGift(loadGifts(), size, from, giftProfile(ctx));
  saveGifts(res.state);
  return res.gift;
}

/**
 * Pay a gift from the shelf into the profile (counting it for the
 * achievements) without any UI. The profile is saved before the gift
 * leaves the shelf: a gift can never be lost half way. Null when the gift
 * is not on the shelf (already opened).
 */
export function payShelfGift(ctx: AppCtx, id: string): { gift: Gift; paid: ReturnType<typeof payGift>["paid"] } | null {
  const { meta } = ctx;
  const state = loadGifts();
  const taken = takeGift(state, id);
  if (!taken) return null;
  const base = { ...meta.profile, deck: meta.playerDeck, levels: meta.cardLevels };
  const { profile, paid } = payGift(base, taken.gift);
  meta.profile = profile;
  meta.cardLevels = profile.levels;
  meta.playerDeck = profile.deck;
  ctx.persistProfile();
  saveGifts(taken.state);
  meta.achievements = recordChestAch(meta.achievements);
  saveAchievements(meta.achievements);
  return { gift: taken.gift, paid };
}

/**
 * Open a gift from the shelf and play its reveal. Resolves true once the
 * child has collected it; false when it was already opened.
 */
export async function openGiftFlow(ctx: AppCtx, id: string, title?: string): Promise<boolean> {
  const { tr } = ctx;
  // The reveal is in before the gift is paid: a gift is never opened unseen
  // (if it cannot load, the gift stays on the shelf for later).
  const reveal = await pieceReady(revealPiece);
  if (!reveal) return false;
  const res = payShelfGift(ctx, id);
  if (!res) {
    toast(tr("Already opened", "فُتحت من قبل"), "accent");
    return false;
  }
  await reveal.playChestReveal(ctx, { size: res.gift.size, rewards: res.paid, title });
  if (res.paid.newCard) toast(`${tr("New:", "جديد:")} ${cardDisplayName(res.paid.newCard)}`, "success");
  return true;
}

/** Earn a gift and open it at once (a Trophy Trail or Crown Pass claim). */
export async function earnAndOpen(ctx: AppCtx, size: GiftSize, from: GiftFrom, title?: string): Promise<boolean> {
  const gift = earnGiftNow(ctx, size, from);
  return openGiftFlow(ctx, gift.id, title);
}

// ---- Home pieces --------------------------------------------------------------------

/** Where a gift came from, in a few words. */
export function giftFromLabel(from: GiftFrom, tr: AppCtx["tr"]): string {
  switch (from) {
    case "first-win":
      return tr("First win today", "أول فوز اليوم");
    case "win":
      return tr("A win", "فوز");
    case "trail":
      return tr("Trophy Trail", "سلّم الكؤوس");
    case "pass":
      return tr("Crown Pass", "تذكرة التاج");
    case "draft":
      return tr("Draft run", "سلسلة الانتقاء");
    case "season":
      return tr("Last month", "الشهر الماضي");
    case "free":
    case "saved":
      return tr("Kept for you", "محفوظة لك");
  }
}

/** One saved gift: its picture, name, what is inside, and a tap to open it. */
function shelfItem(ctx: AppCtx, gift: Gift, after: () => void, guided: boolean): HTMLButtonElement {
  const { tr } = ctx;
  const b = document.createElement("button");
  b.type = "button";
  b.className = `rw-shelf__gift rw-shelf__gift--${gift.size}` + (guided ? " is-guided" : "");
  b.dataset.gift = gift.id;
  b.appendChild(giftArt(gift.size, "rw-gift--slot"));
  const text = document.createElement("span");
  text.className = "rw-shelf__text";
  const name = document.createElement("b");
  name.textContent = giftName(gift.size, tr);
  const from = document.createElement("small");
  from.textContent = giftFromLabel(gift.from, tr);
  text.append(name, from, giftInside(gift, tr));
  b.appendChild(text);
  b.setAttribute("aria-label", `${tr("Open", "افتح")} ${giftName(gift.size, tr)}: ${insideWords(gift, tr)}`);
  b.addEventListener("click", () => {
    b.disabled = true;
    noteGiftTapped();
    void openGiftFlow(ctx, gift.id).then(() => after());
  });
  return b;
}

/** Set once the kid has opened a gift from the shelf: Home's pointer hand never shows again. */
export const GIFT_TAPPED_KEY = "cr-clone-chest-tapped";
/** Set (this session) by the tutorial win and by a result screen with a gift: Home points at the shelf. */
export const GIFT_PULSE_KEY = "cr-clone-pulse-chest";

function noteGiftTapped(): void {
  try {
    localStorage.setItem(GIFT_TAPPED_KEY, "1");
    sessionStorage.removeItem(GIFT_PULSE_KEY);
  } catch {
    // storage blocked: the pointer just shows again next time
  }
}

/**
 * Whether Home's pointer hand bounces over the first saved gift: a gift
 * was just earned (the session flag), the kid has never opened one from
 * the shelf, and one is waiting.
 */
export function giftGuide(pulse: string | null, tapped: string | null, waiting: number): boolean {
  return pulse === "1" && tapped !== "1" && waiting > 0;
}

function readStore(kind: "session" | "local", key: string): string | null {
  try {
    return (kind === "session" ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}

/** Is the pointer hand showing over the shelf now? */
export function giftGuideShowing(): boolean {
  return giftGuide(readStore("session", GIFT_PULSE_KEY), readStore("local", GIFT_TAPPED_KEY), loadGifts().shelf.length);
}

/**
 * The "Saved for later" shelf: every gift waiting, oldest first, in one
 * row that scrolls sideways. No limit and no clock. Null when the shelf is
 * empty. `after` runs once a gift was opened (to redraw the host). With
 * `seeAll` (Home), the head ends in a "See all" link to the Gifts screen.
 */
export function giftShelf(ctx: AppCtx, after: () => void, seeAll?: () => void): HTMLElement | null {
  const { tr } = ctx;
  const shelf = loadGifts().shelf;
  if (shelf.length === 0) return null;
  const box = document.createElement("section");
  box.className = "rw-shelf";
  if (ARABIC) box.dir = "rtl";
  const head = document.createElement("h3");
  head.className = "rw-section rw-shelf__head";
  head.innerHTML = icon("gift");
  const title = document.createElement("span");
  title.textContent = tr("Saved for later", "محفوظة لوقت لاحق");
  const count = document.createElement("span");
  count.className = "rw-shelf__count";
  count.textContent = giftCount(shelf.length, tr);
  head.append(title, count);
  box.appendChild(head);
  if (seeAll) {
    const all = document.createElement("button");
    all.type = "button";
    all.className = "rw-shelf__all";
    all.textContent = tr("See all", "عرض الكل");
    all.setAttribute("aria-label", tr("See all your gifts", "اعرض كل هداياك"));
    all.addEventListener("click", seeAll);
    head.appendChild(all);
  }
  const row = document.createElement("div");
  row.className = "rw-shelf__row";
  const guided = giftGuideShowing();
  shelf.forEach((g, i) => {
    const item = shelfItem(ctx, g, after, guided && i === 0);
    if (guided && i === 0) {
      const hand = document.createElement("span");
      hand.className = "home-chest-hand";
      hand.setAttribute("aria-hidden", "true");
      hand.innerHTML = HAND_SVG;
      item.appendChild(hand);
      item.setAttribute("aria-description", tr("Your new gift: tap it!", "هديتك الجديدة: اضغطها!"));
    }
    row.appendChild(item);
  });
  box.appendChild(row);
  return box;
}

/**
 * "Next card on your trail": the card the gifts bring next, and how many
 * gifts away it is (or the trophies that open it). Null when every card is
 * found. A plain goal: no odds, nothing hidden.
 */
export function nextCardGoal(ctx: AppCtx): HTMLElement | null {
  const { tr, meta } = ctx;
  const goal = trailGoal(loadGifts(), meta.profile.trophies, meta.profile.owned);
  if (!goal) return null;
  const box = document.createElement("section");
  box.className = "rw-goal";
  if (ARABIC) box.dir = "rtl";
  const art = document.createElement("span");
  art.className = "rw-goal__art";
  art.appendChild(makeCardCanvas(goal.card, { style: "tile", size: 64, pips: true }));
  const text = document.createElement("span");
  text.className = "rw-goal__text";
  const head = document.createElement("small");
  head.textContent = tr("Next card on your trail", "البطاقة التالية في طريقك");
  const name = document.createElement("b");
  name.textContent = cardDisplayName(goal.card);
  const when = document.createElement("span");
  when.className = "rw-goal__when";
  if ("gifts" in goal) {
    when.textContent =
      goal.gifts === 1
        ? tr("It comes in your next gift!", "تأتي في هديتك القادمة!")
        : tr(`It comes in ${fmtNum(goal.gifts)} gifts.`, `تأتي بعد ${countAr(goal.gifts, "gift", "acc")}.`);
  } else {
    when.textContent = tr(
      `Reach ${fmtNum(goal.trophies)} trophies to find it.`,
      `ابلغ ${countAr(goal.trophies, "trophy", "acc")} لتجدها.`,
    );
  }
  text.append(head, name, when);
  box.append(art, text);
  if ("gifts" in goal) {
    // The steps as dots: one lit per gift already on the way.
    const dots = document.createElement("span");
    dots.className = "rw-goal__dots";
    dots.setAttribute("aria-hidden", "true");
    const total = 3;
    const lit = Math.max(0, total - goal.gifts);
    for (let i = 0; i < total; i++) {
      const d = document.createElement("i");
      if (i < lit) d.className = "is-lit";
      dots.appendChild(d);
    }
    text.appendChild(dots);
  }
  box.setAttribute("aria-label", `${head.textContent}: ${name.textContent}. ${when.textContent}`);
  return box;
}

// ---- The Gifts screen --------------------------------------------------------------------

export function openChests(ctx: AppCtx): void {
  buildGifts(ctx);
  ctx.showPicker("chests");
}

function buildGifts(ctx: AppCtx): void {
  const { pickerRoot, tr } = ctx;
  pickerRoot.innerHTML = "";
  const screen = document.createElement("div");
  screen.className = "rw-screen rw-gift-room" + (reducedMotion() ? " is-calm" : "");
  if (ARABIC) screen.dir = "rtl";
  pickerRoot.appendChild(screen);
  screen.appendChild(
    screenHeader({
      title: tr("Gifts", "الهدايا"),
      onBack: () => ctx.openHome(),
      backLabel: tr("Back", "رجوع"),
      trailing: walletChips(ctx.meta.profile.gold),
    }),
  );
  const refresh = (): void => {
    if (pickerRoot.contains(screen)) buildGifts(ctx);
  };
  const goal = nextCardGoal(ctx);
  if (goal) screen.appendChild(goal);
  const shelf = giftShelf(ctx, refresh);
  if (shelf) screen.appendChild(shelf);
  else {
    const empty = document.createElement("p");
    empty.className = "rw-note";
    empty.textContent = tr("No gifts waiting. Win a battle to earn one!", "لا هدايا بانتظارك. انتصر في معركة لتربح واحدة!");
    screen.appendChild(empty);
  }
  const note = document.createElement("p");
  note.className = "rw-note";
  note.textContent = tr(
    "Every win brings a gift. Open it now or keep it for later. Your first win each day brings a big one.",
    "كل فوز يجلب هدية. افتحها الآن أو احفظها لوقت لاحق. أول فوز كل يوم يجلب هدية كبيرة.",
  );
  screen.appendChild(note);
}
