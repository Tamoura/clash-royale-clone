/**
 * Four Banners (S41) outside its screen: the words the results card says
 * (ui/fourBannersWire.ts), the Trail tab's tile, and the run's next battle
 * (the results screen's Play again starts it). The screen itself
 * (./fourBanners.ts) loads on first use (src/app/pieces.ts).
 *
 * Words are the edition's (tr); every number goes through fmtNum.
 */
import type { AppCtx } from "../../app/ctx";
import { foesFor, type BannerFoe } from "../../content/bannerFoes";
import type { CardId } from "../../game/cards";
import { isRunNew, loadBanners, nextFoe, openSizes, repairRun, runStatus, saveBanners, type BannersState, type RunSize } from "../../meta/fourBanners";
import { bannersTileArt } from "../bannersArt";
import { fmtNum } from "../i18n";
import { newBadge, sfx } from "./frame";

type Tr = AppCtx["tr"];

// ---- Words ---------------------------------------------------------------------------

export const RUN_NAME: Readonly<Record<RunSize, readonly [string, string]>> = {
  2: ["Two Banners", "رايتان"],
  4: ["Four Banners", "أربع رايات"],
};

/** "Banner 2" / «الراية ٢». */
export function bannerName(tr: Tr, i: number): string {
  return tr(`Banner ${fmtNum(i + 1)}`, `الراية ${fmtNum(i + 1)}`);
}

/** How many tries are left, in words that agree with the count. */
export function triesWords(tr: Tr, n: number): string {
  if (n <= 0) return tr("No tries left", "لم تبقَ محاولات");
  if (n === 1) return tr("1 try left", "بقيت محاولة واحدة");
  if (n === 2) return tr("2 tries left", "بقيت محاولتان");
  return tr(`${fmtNum(n)} tries left`, `بقيت ${fmtNum(n)} محاولات`);
}

/** "You planted 2 banners." with the Arabic count's agreement (an object: accusative). */
export function plantedWords(tr: Tr, n: number): string {
  if (n <= 0) return tr("No banner this time. Every try teaches you something.", "لا راية هذه المرة. كل محاولة تعلّمك شيئًا.");
  if (n === 1) return tr("You planted 1 banner. Well done!", "غرست راية واحدة. أحسنت!");
  if (n === 2) return tr("You planted 2 banners. Well done!", "غرست رايتين. أحسنت!");
  return tr(`You planted ${fmtNum(n)} banners. Well done!`, `غرست ${fmtNum(n)} رايات. أحسنت!`);
}

/**
 * The lane picture's name for a screen reader: "Your lane: 1 of 2 banners
 * planted". The Arabic puts the label first and the numbers after it
 * («الرايات المغروسة ١ من ٢»), so no noun has to agree with the count (a
 * plural after ٢ would need the dual).
 */
export function laneWords(tr: Tr, planted: number, size: number): string {
  return tr(`Your lane: ${fmtNum(planted)} of ${fmtNum(size)} banners planted`, `دربك: الرايات المغروسة ${fmtNum(planted)} من ${fmtNum(size)}`);
}

/** The heading when every banner of a run is planted. */
export function allPlantedWords(tr: Tr, size: RunSize): string {
  return size === 4 ? tr("All four banners planted!", "غُرست الرايات الأربع!") : tr("Both banners planted!", "غُرست الرايتان!");
}

// ---- The run -----------------------------------------------------------------------------

/** The cards the child owns now. */
export function owned(ctx: AppCtx): CardId[] {
  return ctx.meta.profile.owned;
}

/**
 * The state to show: the run kept playable with the cards owned now (a
 * deck still to plant is filled again if a card is missing; a run that
 * cannot be is put away). Saved when anything changed.
 */
export function currentBanners(ctx: AppCtx): BannersState {
  const s = loadBanners();
  if (!s.run) return s;
  const fixed = repairRun(s.run, owned(ctx));
  if (fixed === s.run) return s;
  const next = { ...s, run: fixed };
  saveBanners(next);
  return next;
}

/** The size the screen is about: the run's, else the biggest open. */
export function screenSize(s: BannersState, have: readonly CardId[]): RunSize {
  if (s.run) return s.run.size;
  const open = openSizes(have);
  return open[open.length - 1] ?? 2;
}

/** The Trail tab's tile: shown once Two Banners opens (16 cards). Null before. */
export function bannersTile(ctx: AppCtx): HTMLButtonElement | null {
  const { tr } = ctx;
  const have = owned(ctx);
  const open = openSizes(have);
  if (open.length === 0) return null;
  const s = loadBanners();
  const size = screenSize(s, have);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "v2-event v2-event--banners";
  const art = document.createElement("span");
  art.className = "v2-event-art";
  art.innerHTML = bannersTileArt(size);
  const text = document.createElement("span");
  text.className = "v2-event-text";
  const title = document.createElement("b");
  title.textContent = tr(...RUN_NAME[size]);
  const sub = document.createElement("small");
  text.append(title, sub);
  b.append(art, text);
  const run = s.run;
  if (run && runStatus(run) === "battle") {
    const foe = foesFor(run.size)[run.planted];
    sub.textContent = tr(`Next: ${foe.name[0]}`, `التالي: ${foe.name[1]}`);
  } else {
    sub.textContent =
      size === 4 ? tr("Four decks, four bots in a row", "أربع تشكيلات وأربعة روبوتات") : tr("Two decks, two bots in a row", "تشكيلتان وروبوتان متتاليان");
  }
  if (isRunNew(s, have)) b.appendChild(newBadge(ctx));
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    ctx.openBanners();
  });
  return b;
}

/** Start the run's next battle (the screen's Battle!, and Play again after a result). False when there is none. */
export function startBannerBattle(ctx: AppCtx): boolean {
  const s = currentBanners(ctx);
  const run = s.run;
  if (!run || runStatus(run) !== "battle") return false;
  // One step gentler after a loss against this bot (meta/fourBanners.ts nextFoe).
  const foe: BannerFoe = nextFoe(run);
  sfx(ctx, "uiTap");
  ctx.closeDeckPicker();
  ctx.startBanners({ runId: run.id, index: run.planted, deck: [...run.decks[run.planted]], foe });
  return true;
}
