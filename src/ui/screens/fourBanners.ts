/**
 * The Four Banners screen (S41): the run's lane path with its banners, the
 * next bot and Battle!, the tries left, and the decks, where any card can
 * be swapped. Opened from its tile on the Trail tab (bannersTile), right
 * under the Trophy Trail.
 *
 * With no run yet it says what a run is and starts one (Two Banners, and
 * Four Banners once the child owns 32 cards); Auto-fill builds the decks
 * and the child can change any card. A card already in another banner's
 * deck shows that banner's flag and number; picking it makes the two cards
 * change places, so no card is ever in two decks. A planted banner keeps
 * its deck.
 *
 * Words are the edition's (tr); every number goes through fmtNum. The run
 * itself lives in meta/fourBanners.ts; battles start through ctx.startBanners
 * (ui/fourBannersWire.ts follows them to the result).
 */
import "../styles/fourBanners.css";
import type { AppCtx } from "../../app/ctx";
import { foesFor, type BannerFoe } from "../../content/bannerFoes";
import { getCard, type CardId } from "../../game/cards";
import {
  CARDS_FOR,
  RUN_TRIES,
  bannerPool,
  cardsOwned,
  deckOf,
  endRun,
  isRunNew,
  loadBanners,
  markOpened,
  nextFoe,
  openSizes,
  placeCard,
  refillRun,
  repairRun,
  runStatus,
  saveBanners,
  startRun,
  type BannerRun,
  type BannersState,
  type RunSize,
} from "../../meta/fourBanners";
import { LOOKS } from "../../meta/wardrobe";
import { cardDisplayName } from "../../render/cardNames";
import { ARABIC } from "../../render3d/theme";
import { bannerSwatch, bannersTileArt, foeArt, lanePicture, triesArt } from "../bannersArt";
import { button, toast } from "../components";
import { fmtNum, sparksAr, sparksEn } from "../i18n";
import { icon } from "../icons";
import { rarityPips } from "../rarityPips";
import { cardTileCanvas, tileName } from "./common";
import { ask, mountSubscreen, newBadge, openSheet, section, sfx, splitColumns } from "./frame";
import { openWardrobe } from "./wardrobe";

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

/** The looks a finished run of `size` earns (meta/wardrobe.ts "banners"). */
export function runLooks(size: RunSize): readonly (readonly [string, string])[] {
  return LOOKS.filter((l) => l.earn.some((e) => e.from === "banners" && (size === 4 || e.size === 2))).map((l) => l.name);
}

/** The whole tile's words for the guards: [English, Arabic]. */
export function bannersWords(): [string, string][] {
  return [
    [...RUN_NAME[2]],
    [...RUN_NAME[4]],
    ...INTRO[2].map((l) => [...l] as [string, string]),
    ...INTRO[4].map((l) => [...l] as [string, string]),
  ];
}

/** What a run is, line by line (about eight words each). */
const INTRO: Readonly<Record<RunSize, readonly (readonly [string, string])[]>> = {
  2: [
    ["Two decks, with no card in both.", "تشكيلتان، ولا بطاقة في كلتيهما."],
    ["Beat two bots in a row.", "اهزم روبوتين على التوالي."],
    ["Each win plants a banner on your lane.", "كل فوز يغرس راية في دربك."],
  ],
  4: [
    ["Four decks, with no card in two.", "أربع تشكيلات، ولا بطاقة في اثنتين منها."],
    ["Beat four bots in a row.", "اهزم أربعة روبوتات على التوالي."],
    ["Each win plants a banner on your lane.", "كل فوز يغرس راية في دربك."],
  ],
};

/** The last line of every run's "How it works": its tries, and no clock. */
export function triesIntro(tr: Tr): string {
  return tr(`You have ${fmtNum(RUN_TRIES)} tries. Play any time.`, `لديك ${fmtNum(RUN_TRIES)} محاولات. العب متى شئت.`);
}

// ---- Opening ---------------------------------------------------------------------------

function owned(ctx: AppCtx): CardId[] {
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
function screenSize(s: BannersState, have: readonly CardId[]): RunSize {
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

/** Open the Four Banners screen. */
export function openFourBanners(ctx: AppCtx): void {
  const have = owned(ctx);
  let state = currentBanners(ctx);
  const seen = markOpened(state, have);
  if (seen.opened.length !== state.opened.length) {
    saveBanners(seen);
    state = seen;
  }
  const size = screenSize(state, have);
  let scrollTop = 0;
  const redraw = (): void => {
    const body = ctx.pickerRoot.querySelector<HTMLElement>(".v2-screen-body");
    scrollTop = body?.scrollTop ?? 0;
    openFourBanners(ctx);
    const fresh = ctx.pickerRoot.querySelector<HTMLElement>(".v2-screen-body");
    if (fresh) fresh.scrollTop = scrollTop;
  };
  mountSubscreen(ctx, {
    id: "banners",
    title: ctx.tr(...RUN_NAME[size]),
    build: (body) => {
      const root = document.createElement("div");
      root.className = "fb-screen";
      root.dataset.size = String(size);
      body.appendChild(root);
      const cols = splitColumns(root, "banners");
      buildRun(ctx, state, size, cols, redraw);
    },
  });
}

function save(state: BannersState): void {
  saveBanners(state);
}

// ---- The screen's parts -----------------------------------------------------------------

function buildRun(ctx: AppCtx, state: BannersState, size: RunSize, cols: { a: HTMLElement; b: HTMLElement }, redraw: () => void): void {
  const { tr } = ctx;
  const run = state.run;
  const status = run ? runStatus(run) : null;

  // The path: always first.
  const path = document.createElement("section");
  path.className = "v2-section fb-path";
  const planted = run?.planted ?? 0;
  path.innerHTML = lanePicture({
    size,
    planted,
    next: status === "battle",
    golden: ARABIC,
    label: laneWords(tr, planted, size),
  });
  if (run && status !== "won") {
    const tries = document.createElement("p");
    tries.className = "fb-tries";
    tries.innerHTML = triesArt(run.tries, RUN_TRIES);
    const words = document.createElement("span");
    words.textContent = triesWords(tr, run.tries);
    tries.appendChild(words);
    path.appendChild(tries);
  }
  cols.a.appendChild(path);

  if (!run) {
    cols.a.appendChild(introPart(ctx, size, redraw));
    return;
  }
  if (status === "won") {
    cols.a.appendChild(wonPart(ctx, run, redraw));
    return;
  }
  if (status === "over") {
    cols.a.appendChild(overPart(ctx, run, redraw));
    return;
  }
  cols.a.appendChild(nextPart(ctx, run));
  cols.b.appendChild(decksPart(ctx, run, redraw));
  const leave = button({
    variant: "secondary",
    icon: "flag",
    label: tr("End this run", "أنهِ هذه الجولة"),
    onClick: async () => {
      sfx(ctx, "uiTap");
      const ok = await ask({
        title: tr("End this run?", "إنهاء هذه الجولة؟"),
        body: tr("Your banners come down. You can start again at once.", "تُنزل راياتك، ويمكنك البدء من جديد فورًا."),
        okLabel: tr("End run", "أنهِ الجولة"),
        cancelLabel: tr("Keep going", "واصل"),
        danger: true,
      });
      if (!ok) return;
      save(endRun(loadBanners()));
      redraw();
    },
  });
  leave.classList.add("fb-leave");
  cols.b.appendChild(leave);
}

/** No run yet: what a run is, and Start (Four Banners and Two Banners once both are open). */
function introPart(ctx: AppCtx, size: RunSize, redraw: () => void): HTMLElement {
  const { tr } = ctx;
  const have = owned(ctx);
  const open = openSizes(have);
  const s = section(tr("How it works", "كيف تلعب"));
  s.el.classList.add("fb-intro");
  const list = document.createElement("ul");
  list.className = "fb-intro-lines";
  for (const text of [...INTRO[size].map((line) => tr(...line)), triesIntro(tr)]) {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  }
  s.el.appendChild(list);
  const actions = document.createElement("div");
  actions.className = "fb-actions";
  const start = (which: RunSize): void => {
    const next = startRun(loadBanners(), which, owned(ctx));
    if (!next) {
      toast(tr("You need more cards for this run.", "تحتاج إلى بطاقات أكثر لهذه الجولة."), "accent");
      return;
    }
    save(next);
    sfx(ctx, "claim");
    toast(tr("Your decks are ready. Swap any card you like.", "تشكيلاتك جاهزة. بدّل أي بطاقة تريدها."), "success");
    redraw();
  };
  for (const which of [...open].reverse()) {
    const b = button({
      variant: which === size ? "cta" : "secondary",
      size: "lg",
      icon: "play",
      label: open.length > 1 ? tr(`Start ${RUN_NAME[which][0]}`, `ابدأ: ${RUN_NAME[which][1]}`) : tr("Start", "ابدأ"),
      onClick: () => start(which),
    });
    b.classList.add("fb-start");
    b.dataset.size = String(which);
    actions.appendChild(b);
  }
  if (open.length === 0) {
    const need = document.createElement("p");
    need.className = "v2-hint";
    need.textContent = tr(
      `Find ${fmtNum(CARDS_FOR[2])} cards to play. You have ${fmtNum(cardsOwned(have))}.`,
      `اجمع ${fmtNum(CARDS_FOR[2])} بطاقةً لتلعب. لديك ${fmtNum(cardsOwned(have))}.`,
    );
    s.el.appendChild(need);
  } else if (!open.includes(4)) {
    const later = document.createElement("p");
    later.className = "v2-hint fb-later";
    later.textContent = tr(
      `Four Banners opens at ${fmtNum(CARDS_FOR[4])} cards. You have ${fmtNum(cardsOwned(have))}.`,
      `تُفتح «أربع رايات» عند ${fmtNum(CARDS_FOR[4])} بطاقةً. لديك ${fmtNum(cardsOwned(have))}.`,
    );
    s.el.appendChild(later);
  }
  s.el.appendChild(actions);
  return s.el;
}

/** The next battle: the bot's picture, name and line, the deck it meets, and Battle! */
function nextPart(ctx: AppCtx, run: BannerRun): HTMLElement {
  const { tr } = ctx;
  const foe = foesFor(run.size)[run.planted];
  const s = section(tr("Next battle", "المعركة التالية"));
  s.el.classList.add("fb-next");
  s.el.dataset.foe = foe.id;
  const row = document.createElement("div");
  row.className = "fb-foe";
  const pic = document.createElement("span");
  pic.className = "fb-foe-pic";
  pic.innerHTML = foeArt(foe.theme);
  const text = document.createElement("div");
  text.className = "fb-foe-text";
  const name = document.createElement("b");
  name.textContent = tr(...foe.name);
  const blurb = document.createElement("span");
  blurb.textContent = tr(...foe.blurb);
  const deck = document.createElement("span");
  deck.className = "fb-foe-deck";
  deck.innerHTML = bannerSwatch(run.planted);
  const dw = document.createElement("span");
  dw.textContent = tr(`With your Banner ${fmtNum(run.planted + 1)} deck`, `بتشكيلة الراية ${fmtNum(run.planted + 1)}`);
  deck.appendChild(dw);
  text.append(name, blurb, deck);
  row.append(pic, text);
  s.el.appendChild(row);
  const go = button({
    variant: "cta",
    size: "lg",
    icon: "sword",
    label: tr("Battle!", "إلى المعركة!"),
    onClick: () => startBannerBattle(ctx),
  });
  go.classList.add("fb-go");
  s.el.appendChild(go);
  return s.el;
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

/** Every banner planted: the looks it earned and a new run. */
function wonPart(ctx: AppCtx, run: BannerRun, redraw: () => void): HTMLElement {
  const { tr } = ctx;
  const s = section(allPlantedWords(tr, run.size));
  s.el.classList.add("fb-won");
  const looks = runLooks(run.size);
  const line = document.createElement("p");
  line.className = "fb-looks";
  line.textContent = tr(
    `Looks for your towers: ${looks.map((l) => l[0]).join(", ")}`,
    `مظاهر لأبراجك: ${looks.map((l) => l[1]).join("، ")}`,
  );
  s.el.appendChild(line);
  const actions = document.createElement("div");
  actions.className = "fb-actions";
  const wardrobe = button({
    variant: "secondary",
    icon: "sparkle",
    label: tr("Tower wardrobe", "خزانة الأبراج"),
    onClick: () => {
      sfx(ctx, "uiTap");
      openWardrobe(ctx);
    },
  });
  actions.append(wardrobe, newRunButton(ctx, redraw));
  s.el.appendChild(actions);
  return s.el;
}

/** No tries left: what was planted, and a new run. */
function overPart(ctx: AppCtx, run: BannerRun, redraw: () => void): HTMLElement {
  const { tr } = ctx;
  const s = section(tr("The run is over.", "انتهت الجولة."));
  s.el.classList.add("fb-over");
  const line = document.createElement("p");
  line.className = "fb-looks";
  line.textContent = plantedWords(tr, run.planted);
  s.el.appendChild(line);
  const actions = document.createElement("div");
  actions.className = "fb-actions";
  actions.appendChild(newRunButton(ctx, redraw));
  s.el.appendChild(actions);
  return s.el;
}

function newRunButton(ctx: AppCtx, redraw: () => void): HTMLButtonElement {
  const { tr } = ctx;
  const b = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("New run", "جولة جديدة"),
    onClick: () => {
      sfx(ctx, "uiTap");
      save(endRun(loadBanners()));
      redraw();
    },
  });
  b.classList.add("fb-new-run");
  return b;
}

// ---- The decks ---------------------------------------------------------------------------

/** A card's picture tile: its art, rarity gems, cost and name. */
function cardFace(el: HTMLElement, id: CardId): void {
  const card = getCard(id);
  el.classList.add("v2-tile", `rarity-${card.rarity}`);
  el.dataset.card = id;
  const art = document.createElement("div");
  art.className = "v2-tile-art";
  art.appendChild(cardTileCanvas(id));
  art.appendChild(rarityPips(card.rarity));
  el.appendChild(art);
  const cost = document.createElement("span");
  cost.className = "v2-cost";
  cost.textContent = fmtNum(card.cost);
  el.appendChild(cost);
  el.appendChild(tileName(id));
}

function decksPart(ctx: AppCtx, run: BannerRun, redraw: () => void): HTMLElement {
  const { tr } = ctx;
  const refill = button({
    variant: "secondary",
    icon: "shuffle",
    label: tr("Auto-fill", "املأ تلقائيًا"),
    onClick: async () => {
      sfx(ctx, "uiTap");
      const now = loadBanners().run;
      if (!now) return;
      const again = refillRun(now, owned(ctx));
      if (!again) return;
      if (JSON.stringify(again.decks) === JSON.stringify(now.decks)) {
        toast(tr("Your decks are already auto-filled.", "تشكيلاتك مملوءة تلقائيًا بالفعل."), "accent");
        return;
      }
      const ok = await ask({
        title: tr("Auto-fill", "ملء تلقائي"),
        body: tr("New decks for the banners still to plant.", "تشكيلات جديدة للرايات التي لم تُغرس بعد."),
        okLabel: tr("Auto-fill", "املأ تلقائيًا"),
        cancelLabel: tr("Keep my decks", "أبقِ تشكيلاتي"),
      });
      if (!ok) return;
      const latest = loadBanners();
      if (!latest.run || latest.run.id !== now.id) return;
      const fresh = refillRun(latest.run, owned(ctx));
      if (!fresh) return;
      save({ ...latest, run: fresh });
      redraw();
    },
  });
  refill.classList.add("fb-refill");
  const s = section(tr("Your decks", "تشكيلاتك"), refill);
  s.el.classList.add("fb-decks");
  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = tr("Tap a card to swap it.", "اضغط على بطاقة لتبدّلها.");
  s.el.appendChild(hint);
  run.decks.forEach((deck, i) => {
    const box = document.createElement("div");
    box.className = "fb-deck" + (i < run.planted ? " is-planted" : i === run.planted ? " is-next" : "");
    box.dataset.banner = String(i);
    const head = document.createElement("div");
    head.className = "fb-deck-head";
    head.innerHTML = bannerSwatch(i);
    const title = document.createElement("b");
    title.textContent = bannerName(tr, i);
    head.appendChild(title);
    if (i < run.planted) {
      const chip = document.createElement("span");
      chip.className = "fb-chip is-planted";
      chip.innerHTML = icon("check");
      chip.appendChild(document.createTextNode(tr("Planted", "مغروسة")));
      head.appendChild(chip);
    } else if (i === run.planted) {
      const chip = document.createElement("span");
      chip.className = "fb-chip is-next";
      chip.textContent = tr("Next", "التالية");
      head.appendChild(chip);
    }
    box.appendChild(head);
    const grid = document.createElement("div");
    grid.className = "v2-grid fb-deck-grid";
    deck.forEach((id, slot) => {
      const name = cardDisplayName(id);
      if (i < run.planted) {
        const t = document.createElement("div");
        t.className = "v2-tile--static fb-card";
        t.setAttribute("role", "img");
        t.setAttribute("aria-label", name);
        cardFace(t, id);
        grid.appendChild(t);
        return;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fb-card";
      b.dataset.slot = String(slot);
      b.setAttribute(
        "aria-label",
        tr(`${name}, ${sparksEn(getCard(id).cost)}. Tap to swap.`, `${name}، ${sparksAr(getCard(id).cost)}. اضغط للتبديل.`),
      );
      cardFace(b, id);
      b.addEventListener("click", () => {
        sfx(ctx, "uiTap");
        openSwap(ctx, i, slot, redraw);
      });
      grid.appendChild(b);
    });
    box.appendChild(grid);
    s.el.appendChild(box);
  });
  return s.el;
}

// ---- Swapping one card ---------------------------------------------------------------------

/**
 * Pick a card for banner `deck`'s slot `slot`: the cards in no deck first,
 * then each other banner's cards under its flag (picking one makes the two
 * change places), then the planted banners' cards, which stay.
 */
export function openSwap(ctx: AppCtx, deck: number, slot: number, onDone: () => void): void {
  const { tr } = ctx;
  const run = loadBanners().run;
  if (!run || deck < run.planted || deck >= run.size) return;
  const have = owned(ctx);
  const current = run.decks[deck][slot];
  const content = document.createElement("div");
  content.className = "fb-swap";
  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = tr(`Pick a card for Banner ${fmtNum(deck + 1)}.`, `اختر بطاقة للراية ${fmtNum(deck + 1)}.`);
  content.appendChild(hint);

  const pool = bannerPool(have).filter((id) => id !== current && !run.decks[deck].includes(id));
  const groups: { key: string; title: string; ids: CardId[]; where: number }[] = [];
  const free = pool.filter((id) => deckOf(run, id) < 0);
  if (free.length) groups.push({ key: "free", title: tr("Not in a deck yet", "ليست في تشكيلة بعد"), ids: free, where: -1 });
  for (let b = 0; b < run.size; b++) {
    if (b === deck) continue;
    const ids = pool.filter((id) => deckOf(run, id) === b);
    if (!ids.length) continue;
    groups.push({
      key: `banner-${b}`,
      title: b < run.planted ? tr(`Banner ${fmtNum(b + 1)} is planted`, `الراية ${fmtNum(b + 1)} مغروسة`) : bannerName(tr, b),
      ids,
      where: b,
    });
  }

  let handle: { close: () => void } | null = null;
  for (const g of groups) {
    const box = document.createElement("section");
    box.className = "fb-swap-group" + (g.where >= 0 && g.where < run.planted ? " is-planted" : "");
    box.dataset.group = g.key;
    const head = document.createElement("h4");
    head.className = "fb-swap-head";
    if (g.where >= 0) head.innerHTML = bannerSwatch(g.where);
    const t = document.createElement("span");
    t.textContent = g.title;
    head.appendChild(t);
    box.appendChild(head);
    if (g.where >= 0 && g.where >= run.planted) {
      const note = document.createElement("p");
      note.className = "fb-swap-note";
      note.textContent = tr("Pick one and the two cards swap.", "اختر واحدة فتتبادل البطاقتان.");
      box.appendChild(note);
    }
    const grid = document.createElement("div");
    grid.className = "v2-grid fb-swap-grid";
    for (const id of g.ids) {
      const planted = g.where >= 0 && g.where < run.planted;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fb-card" + (planted ? " is-planted" : "");
      cardFace(b, id);
      const name = cardDisplayName(id);
      if (g.where >= 0) {
        const tag = document.createElement("span");
        tag.className = "fb-tag";
        tag.innerHTML = bannerSwatch(g.where);
        const n = document.createElement("span");
        n.textContent = fmtNum(g.where + 1);
        tag.appendChild(n);
        b.appendChild(tag);
      }
      b.setAttribute(
        "aria-label",
        g.where < 0
          ? name
          : planted
            ? tr(`${name}, in planted Banner ${fmtNum(g.where + 1)}`, `${name}، في الراية ${fmtNum(g.where + 1)} المغروسة`)
            : tr(`${name}, in Banner ${fmtNum(g.where + 1)}: they swap`, `${name}، في الراية ${fmtNum(g.where + 1)}: تتبادلان`),
      );
      if (planted) b.setAttribute("aria-disabled", "true");
      b.addEventListener("click", () => {
        sfx(ctx, "uiTap");
        if (planted) {
          toast(tr("A planted banner keeps its cards.", "الراية المغروسة تحتفظ ببطاقاتها."), "accent");
          return;
        }
        const latest = loadBanners();
        if (!latest.run || latest.run.id !== run.id) {
          handle?.close();
          return;
        }
        const res = placeCard(latest.run, deck, slot, id, owned(ctx));
        if ("refused" in res) {
          handle?.close();
          return;
        }
        save({ ...latest, run: res.run });
        if (res.swappedWith !== null) toast(tr("The two cards swapped.", "تبادلت البطاقتان."), "success");
        handle?.close();
        onDone();
      });
      grid.appendChild(b);
    }
    box.appendChild(grid);
    content.appendChild(box);
  }
  handle = openSheet({
    title: tr(`Swap: ${cardDisplayName(current)}`, `تبديل: ${cardDisplayName(current)}`),
    content,
    className: "fb-swap-sheet",
  });
}
