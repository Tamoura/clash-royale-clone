/**
 * Two calm sheets over Home (S37), never over a battle, the tutorial or the
 * edition gate, and never two at once:
 *
 * - "What's new": one screen, led by pictures, shown once on this tablet
 *   for each update that changes something a child knows (NEWS below; add
 *   an update there and it shows once). A brand-new player never sees it:
 *   nothing they know has changed (settleNewsAtBoot).
 * - "Welcome back!": after a long gap on this tablet (meta/comeback.ts), it
 *   shows the cards and names that are new since then and offers a warm-up
 *   match against the computer. No gift, and it never says how long the
 *   child was away.
 *
 * One sheet per visit to Home, each short enough for one phone screen:
 * when both are due, Welcome back comes first and What's new waits for a
 * later visit (after the warm-up, say), never straight after it.
 *
 * The Ramadan and Eid greetings (S50, ui/festiveSheet.ts) are a third kind
 * of the same sheet: after Welcome back, before What's new (an update can
 * wait; a greeting belongs to its days).
 *
 * It mounts through Home's "battle-top" slot (registered before the New
 * cards sheet, which waits for it, as do the unlock moments and the
 * graphics note). Closing it any way (Got it, the close button, Escape, a
 * tap outside, the warm-up) marks it seen; leaving Home under it (a friend's
 * invite link) takes it down unseen, so it comes back on the next Home.
 */
import type { AppCtx } from "../app/ctx";
import { on } from "../app/hooks";
import { registerHomeSlot } from "../app/slots";
import { DECK, type CardId } from "../game/cards";
import { dateKey } from "../game/daily";
import { tutorialDone } from "../game/tutorial";
import {
  comebackNews,
  lastPlayedNow,
  readLastPlayed,
  welcomeBackDue,
  writeLastPlayed,
  type ComebackNews,
  type ComebackStore,
} from "../meta/comeback";
import { isOwnedDeck, ownedSet } from "../meta/progress";
import { cardNameIn } from "../render/cardNames";
import { ARABIC } from "../render3d/theme";
import { makeCardCanvas } from "./cardFrame";
import { button, trapOrder } from "./components";
import { festiveBody, festiveTitle, FESTIVE_WORDS, markGreetingSeen, type FestiveGreeting } from "./festiveSheet";
import { festiveGreetingNow, wearEidCrest } from "./festiveWire";
import { giftArt } from "./giftLook";
import { icon, type IconName } from "./icons";
import { reducedMotion } from "./prefs";
import { giftGuideShowing } from "./screens/chests";
import { TABS } from "./tabNames";
import "./styles/whatsnew.css";

/** The newest update this tablet has shown (device class: a one-time notice about this tablet). */
export const NEWS_SEEN_KEY = "cr-clone-news-seen";

/** A picture made of the game's own drawn icons, gift art and card art (no image files). */
export type NewsPic = "tabs" | "grow" | "gift" | "sparks" | "camp" | "party" | "wardrobe";

export interface NewsItem {
  pic: NewsPic;
  /** [English, Arabic]: a few words. */
  title: readonly [string, string];
  /**
   * [English, Arabic]: eight words or fewer a sentence. Left out for a small
   * tile (a picture and its few words, two to a row under the others), so an
   * update with many changes still fits one phone screen.
   */
  line?: readonly [string, string];
  /** Shown in this edition only: a change the other edition never had. */
  edition?: "classic" | "golden";
}

export interface NewsUpdate {
  /** Stored once shown: never reuse one. */
  id: string;
  items: readonly NewsItem[];
}

/**
 * Every update that changed something a child knows, oldest first. Only
 * the newest shows; a child who missed several sees that one.
 */
export const NEWS: readonly NewsUpdate[] = Object.freeze([
  {
    // Round 6: four tabs of our own, gifts that open right away, one coin and
    // no Shop; then, smaller: the Sparks colour, the Classic camp's new name
    // and look, Party modes and the Tower wardrobe.
    id: "2026-12-tabs-and-gifts",
    items: [
      {
        // The picture is the new tab bar itself, with the four names.
        pic: "tabs",
        title: ["New tabs", "أقسام جديدة"],
        line: ["The Crown Pass is in Trail.", "تذكرة التاج في الرحلة."],
      },
      {
        pic: "gift",
        title: ["Gifts open right away", "الهدايا تُفتح فورًا"],
        line: ["Every win brings a gift. No waiting.", "كل فوز يجلب هدية. بلا انتظار."],
      },
      {
        pic: "grow",
        title: ["Just gold, no Shop", "ذهب فقط، بلا متجر"],
        line: ["You lost nothing. Tap a card to grow it with gold.", "لم تخسر شيئًا. اضغط على بطاقة لترقيتها بالذهب."],
      },
      { pic: "sparks", title: ["New Sparks colour", "لون جديد للشرارات"] },
      // Classic only: the Golden Age camp kept its name and its look (المعسكر).
      { pic: "camp", title: ["New name: Bone Camp", "المعسكر"], edition: "classic" },
      { pic: "party", title: ["Party modes in Trail", "أنماط المرح في الرحلة"] },
      { pic: "wardrobe", title: ["Tower wardrobe in Me", "خزانة الأبراج في قسم أنا"] },
    ],
  },
] as NewsUpdate[]);

/** An update's items for one edition, in order. */
export function newsItemsFor(update: NewsUpdate, arabic: boolean = ARABIC): NewsItem[] {
  const ed = arabic ? "golden" : "classic";
  return update.items.filter((i) => !i.edition || i.edition === ed);
}

/** The words the sheets use: [English, Arabic]. Eight words or fewer a sentence. */
export const SHEET_WORDS = Object.freeze({
  newsTitle: ["What's new", "ما الجديد"],
  welcomeTitle: ["Welcome back!", "أهلًا بعودتك!"],
  welcomeLead: ["Good to see you again.", "سعدنا برؤيتك من جديد."],
  newCards: ["New cards", "بطاقات جديدة"],
  newNames: ["New names", "أسماء جديدة"],
  wasName: ["Was", "كان اسمها"],
  warmUp: ["Warm-up match", "مباراة إحماء"],
  warmUpLine: ["A gentle match against the computer. No trophies.", "مباراة لطيفة ضد الكمبيوتر. بلا كؤوس."],
  gotIt: ["Got it", "حسنًا"],
  close: ["Close", "إغلاق"],
} as const satisfies Record<string, readonly [string, string]>);

/** The slice of Storage the sheets need (injectable for tests). */
export type SheetStore = ComebackStore;

function defaultStore(): SheetStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function read(store: SheetStore | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The newest update, or null when there is none. */
export function latestNews(news: readonly NewsUpdate[] = NEWS): NewsUpdate | null {
  return news.length > 0 ? news[news.length - 1] : null;
}

/** The update to show on this tablet, or null (seen already, or unreadable storage: never nag). */
export function newsDue(store: SheetStore | null, news: readonly NewsUpdate[] = NEWS): NewsUpdate | null {
  const latest = latestNews(news);
  if (!latest || !store) return null;
  try {
    return store.getItem(NEWS_SEEN_KEY) === latest.id ? null : latest;
  } catch {
    return null;
  }
}

export function markNewsSeen(store: SheetStore | null, id: string): void {
  try {
    store?.setItem(NEWS_SEEN_KEY, id);
  } catch {
    // storage full or blocked: it may show again, which is harmless
  }
}

/**
 * At boot, before a first-time player can finish the guided battle: a
 * player who has never played here knows nothing that changed, so the
 * current update counts as seen for them. `played`: the guided battle was
 * done before this boot (an existing player, or a save loaded here).
 */
export function settleNewsAtBoot(store: SheetStore | null, played: boolean, news: readonly NewsUpdate[] = NEWS): void {
  const latest = latestNews(news);
  if (!latest || played || read(store, NEWS_SEEN_KEY) !== null) return;
  markNewsSeen(store, latest.id);
}

/** Every collectible card's name in this edition, in catalogue order. */
export function cardNamesNow(arabic: boolean = ARABIC): [string, string][] {
  return DECK.map((id) => [id, cardNameIn(id, arabic)]);
}

/** What one Home visit shows: Welcome back (it comes first), a Ramadan or Eid greeting, What's new, or nothing. */
export type SheetPlan =
  | { kind: "welcome"; comeback: ComebackNews }
  | { kind: "festive"; greet: FestiveGreeting }
  | { kind: "news"; news: NewsUpdate }
  | null;

/**
 * Decide this Home visit's sheet from the tablet's own records. `greet`: a
 * Ramadan or Eid greeting due now (festiveSheet.ts greetingDue), if any.
 */
export function planSheet(
  store: SheetStore | null,
  today: string,
  arabic: boolean = ARABIC,
  greet: FestiveGreeting | null = null,
): SheetPlan {
  const rec = readLastPlayed(store);
  if (welcomeBackDue(rec, today)) {
    return { kind: "welcome", comeback: comebackNews(rec, cardNamesNow(arabic), arabic ? "arabic" : "normal") };
  }
  if (greet) return { kind: "festive", greet };
  const news = newsDue(store);
  return news ? { kind: "news", news } : null;
}

/** Remember today on this tablet (cheap when nothing changed). */
export function noteVisit(store: SheetStore | null, today: string, arabic: boolean = ARABIC): void {
  const now = lastPlayedNow(today, cardNamesNow(arabic), arabic ? "arabic" : "normal");
  const rec = readLastPlayed(store);
  if (rec && rec.day === now.day && rec.ed === now.ed && JSON.stringify(rec.names) === JSON.stringify(now.names)) return;
  writeLastPlayed(store, now);
}

/** Is one of the sheets on screen now? (The New cards sheet and the unlock moments wait for it.) */
export function homeSheetOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector(".wn-backdrop") !== null;
}

// ---- The pictures ---------------------------------------------------------------

/** A picture drawn wide, across the row under its title (the tab bar, with its names). */
export const WIDE_PICS: ReadonlySet<NewsPic> = new Set<NewsPic>(["tabs"]);

function newsPic(pic: NewsPic, portrait: (id: CardId, size: number) => HTMLElement, tr: (en: string, ar: string) => string): HTMLElement {
  const box = document.createElement("span");
  box.className = `wn-pic wn-pic--${pic}`;
  box.setAttribute("aria-hidden", "true");
  if (pic === "tabs") {
    // The new tab bar as the foot of the screen shows it: each tab's own
    // picture and name, Battle lit (the same list the real bar is built from).
    for (const [id, ic, en, ar] of TABS) {
      const tab = document.createElement("i");
      tab.className = "wn-tab" + (id === "battle" ? " is-on" : "");
      tab.innerHTML = icon(ic);
      const name = document.createElement("span");
      name.textContent = tr(en, ar);
      tab.appendChild(name);
      box.appendChild(tab);
    }
  } else if (pic === "sparks") {
    // The Sparks bar in its new mint, as a battle shows it: the spark and a filling bar.
    box.innerHTML = `<i class="wn-sparkdrop">${icon("elixir")}</i><i class="wn-sparkbar"><i class="wn-sparkbar__fill"></i></i>`;
  } else if (pic === "grow") {
    box.innerHTML = `<i class="wn-card">${icon("cards")}</i><i class="wn-up">${icon("upgrade")}</i><i class="wn-coin">${icon("coin")}</i>`;
  } else if (pic === "gift") {
    box.appendChild(giftArt("small", "wn-gift"));
  } else if (pic === "camp") {
    // The card's own new picture: the camp tent.
    box.appendChild(portrait("tombstone", 80));
  } else {
    // One of the game's icons, big: Party modes' flags, a tower.
    const ic: IconName = pic === "party" ? "bunting" : "tower";
    box.innerHTML = `<i class="wn-big">${icon(ic)}</i>`;
  }
  return box;
}

// ---- The sheet ------------------------------------------------------------------------

/** What the sheet needs from the app. */
export interface SheetDeps {
  tr: (en: string, ar: string) => string;
  /** The warm-up match against the computer (the sheet has closed itself). */
  startWarmUp: () => void;
  /** Card art (defaults to the card frame canvas; tests pass a stub). */
  portrait?: (id: CardId, size: number) => HTMLElement;
  /** The Eid greeting's button: put the Eid crest on the child's towers (the sheet has closed itself). */
  wearCrest?: () => void;
}

export interface HomeSheet {
  root: HTMLElement;
  /** Take it down without marking anything seen (Home was left under it). */
  dispose(): void;
}

/**
 * Build the sheet for `plan` (not yet on the page). `onClosed` runs once,
 * whichever way the child closes it: that is when it counts as seen.
 */
export function buildHomeSheet(deps: SheetDeps, plan: NonNullable<SheetPlan>, onClosed: (warmUp: boolean) => void): HomeSheet {
  const { tr } = deps;
  const w = (k: keyof typeof SHEET_WORDS): string => {
    const [en, ar] = SHEET_WORDS[k];
    return tr(en, ar);
  };
  const portrait = deps.portrait ?? ((id: CardId, size: number) => makeCardCanvas(id, { style: "tile", size, pips: true }));
  const root = document.createElement("div");
  root.className = "wn-backdrop";
  root.dir = ARABIC ? "rtl" : "ltr";
  root.classList.toggle("wn-calm", reducedMotion());
  const sheet = document.createElement("section");
  const welcome = plan.kind === "welcome";
  const festive = plan.kind === "festive" ? plan.greet : null;
  sheet.className = "wn-sheet" + (welcome ? " is-welcome" : "") + (festive ? ` is-festive is-${festive.kind}` : "");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wn-title");
  root.appendChild(sheet);

  let closed = false;
  const keys = new AbortController();
  const takeDown = (): boolean => {
    if (closed) return false;
    closed = true;
    keys.abort();
    root.remove();
    return true;
  };
  const close = (warmUp = false): void => {
    if (takeDown()) onClosed(warmUp);
  };
  document.addEventListener(
    "keydown",
    (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        close();
      } else if (ev.key === "Tab") {
        const items = Array.from(sheet.querySelectorAll<HTMLElement>("button:not([disabled])"));
        const next = trapOrder(items.length, items.indexOf(document.activeElement as HTMLElement), ev.shiftKey);
        ev.preventDefault();
        if (next >= 0) items[next].focus();
      }
    },
    { capture: true, signal: keys.signal },
  );
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close();
  });

  // Head: a picture, the title, a close button.
  const head = document.createElement("header");
  head.className = "wn-head";
  const mark = document.createElement("span");
  mark.className = "wn-mark";
  mark.innerHTML = icon(festive?.kind === "ramadan" ? "lantern" : welcome || festive ? "heart" : "sparkle");
  const title = document.createElement("h2");
  title.id = "wn-title";
  title.className = "wn-title";
  title.textContent = festive ? festiveTitle(festive, tr) : welcome ? w("welcomeTitle") : w("newsTitle");
  const x = document.createElement("button");
  x.type = "button";
  x.className = "wn-x";
  x.setAttribute("aria-label", w("close"));
  x.innerHTML = icon("close");
  x.addEventListener("click", () => close());
  head.append(mark, title, x);
  sheet.appendChild(head);

  if (plan.kind === "festive") {
    sheet.appendChild(festiveBody(plan.greet, tr));
  } else if (plan.kind === "welcome") {
    const lead = document.createElement("p");
    lead.className = "wn-lead";
    lead.textContent = w("welcomeLead");
    sheet.appendChild(lead);
    const { newCards, renamed } = plan.comeback;
    if (newCards.length > 0) {
      sheet.appendChild(subhead(w("newCards")));
      const row = document.createElement("ul");
      row.className = "wn-cards";
      for (const id of newCards.slice(0, 4) as CardId[]) {
        const li = document.createElement("li");
        li.className = "wn-cardpic";
        li.dataset.card = id;
        li.appendChild(portrait(id, 64));
        const name = document.createElement("span");
        name.textContent = cardNameIn(id, ARABIC);
        li.appendChild(name);
        row.appendChild(li);
      }
      sheet.appendChild(row);
    }
    if (renamed.length > 0) {
      sheet.appendChild(subhead(w("newNames")));
      const list = document.createElement("ul");
      list.className = "wn-names";
      for (const r of renamed.slice(0, 4)) {
        const li = document.createElement("li");
        li.className = "wn-name";
        li.dataset.card = r.id;
        li.appendChild(portrait(r.id as CardId, 44));
        const text = document.createElement("span");
        text.className = "wn-name__text";
        const now = document.createElement("b");
        now.textContent = r.to;
        const was = document.createElement("small");
        was.textContent = `${w("wasName")}: ${r.from}`;
        text.append(now, was);
        li.appendChild(text);
        list.appendChild(li);
      }
      sheet.appendChild(list);
    }
  } else {
    // The changes a child must know, one row each; then the smaller news
    // as small tiles, two to a row, so the whole update fits one screen.
    const items = newsItemsFor(plan.news);
    const list = document.createElement("ul");
    list.className = "wn-list";
    const more = document.createElement("ul");
    more.className = "wn-more";
    for (const item of items) {
      const li = document.createElement("li");
      const wide = WIDE_PICS.has(item.pic);
      li.className = "wn-item" + (item.line ? "" : " wn-item--small") + (wide ? " wn-item--wide" : "");
      li.dataset.pic = item.pic;
      const pic = newsPic(item.pic, portrait, tr);
      if (!wide) li.appendChild(pic);
      const text = document.createElement("span");
      text.className = "wn-item__text";
      const b = document.createElement("b");
      b.textContent = tr(...item.title);
      text.appendChild(b);
      if (wide) text.appendChild(pic); // under its title, across the row
      if (item.line) {
        const p = document.createElement("span");
        p.textContent = tr(...item.line);
        text.appendChild(p);
      }
      li.appendChild(text);
      (item.line ? list : more).appendChild(li);
    }
    sheet.appendChild(list);
    if (more.children.length > 0) sheet.appendChild(more);
  }

  const foot = document.createElement("div");
  foot.className = "wn-foot";
  if (welcome) {
    const warm = button({
      variant: "cta",
      icon: "play",
      label: w("warmUp"),
      onClick: () => {
        if (!takeDown()) return;
        onClosed(true);
        deps.startWarmUp();
      },
    });
    warm.classList.add("wn-warm");
    const line = document.createElement("p");
    line.className = "wn-warm-line";
    line.textContent = w("warmUpLine");
    foot.append(warm, line);
  }
  const wearsCrest = festive?.kind === "eid" && !!deps.wearCrest;
  if (wearsCrest) {
    // The Eid crest: one tap puts it on the child's towers (the wardrobe can change it back).
    const wear = button({
      variant: "cta",
      icon: "tower",
      label: tr(...FESTIVE_WORDS.wear),
      onClick: () => {
        if (!takeDown()) return;
        onClosed(false);
        deps.wearCrest?.();
      },
    });
    wear.classList.add("wn-warm", "fs-wear");
    foot.appendChild(wear);
  }
  const done = button({ variant: welcome || wearsCrest ? "secondary" : "cta", label: w("gotIt"), onClick: () => close() });
  done.classList.add("wn-done");
  foot.appendChild(done);
  sheet.appendChild(foot);
  queueMicrotask(() => sheet.querySelector<HTMLButtonElement>(".wn-warm, .wn-done")?.focus({ preventScroll: true }));
  return { root, dispose: () => void takeDown() };
}

function subhead(text: string): HTMLElement {
  const h = document.createElement("h3");
  h.className = "wn-sub";
  h.textContent = text;
  return h;
}

// ---- On Home ------------------------------------------------------------------------

/** What the Home installer needs (injectable for tests). */
export interface InstallDeps extends SheetDeps {
  store?: SheetStore | null;
  /** A Ramadan or Eid greeting due now (festiveWire.ts), or null. */
  festive?: () => FestiveGreeting | null;
  /** Today's date key (defaults to the tablet's local date). */
  today?: () => string;
  /** True while something on Home needs the child first (the first-gift pointer). */
  busy?: () => boolean;
}

/**
 * Put the sheet on Home (the "battle-top" slot) when one is due; on a quiet
 * visit, just remember the day. Returns the unregister function.
 */
export function installHomeSheet(deps: InstallDeps): () => void {
  let open: HomeSheet | null = null;
  let leaving = false;
  // A sheet was closed during this visit to Home: the next one waits until Home is left.
  let rested = false;
  const offScreen = on("screen", (s) => {
    if (s.id !== "home") rested = false;
  });
  const offSlot = registerHomeSlot("battle-top", () => {
    const store = deps.store === undefined ? defaultStore() : deps.store;
    const today = (deps.today ?? (() => dateKey(new Date())))();
    if (open && leaving) {
      // Home was redrawn in the same turn: keep the sheet as it is.
      leaving = false;
    } else {
      if (open || rested) return;
      // Never before the guided battle is done (the tutorial and the edition gate come first).
      if (!tutorialDone(store ?? undefined)) return;
      const busy = deps.busy?.() ?? false;
      const other = typeof document !== "undefined" && document.querySelector(".nc-backdrop, .um-backdrop, .rw-reveal") !== null;
      const plan = planSheet(store, today, ARABIC, deps.festive?.() ?? null);
      if (!plan) {
        noteVisit(store, today);
        return;
      }
      if (busy || other) return; // the next visit to Home has it
      const sheet: HomeSheet = buildHomeSheet(deps, plan, () => {
        if (open === sheet) open = null;
        rested = true;
        if (plan.kind === "news") markNewsSeen(store, plan.news.id);
        if (plan.kind === "festive") markGreetingSeen(store, plan.greet.id);
        noteVisit(store, today);
      });
      open = sheet;
      document.body.appendChild(sheet.root);
    }
    // Home is left under it (an invite link, a battle started elsewhere):
    // take it down unseen, so it comes back on the next Home. A redraw
    // renders the slot again at once and keeps it.
    const mine = open;
    return () => {
      if (!mine || open !== mine) return;
      leaving = true;
      queueMicrotask(() => {
        if (!leaving || open !== mine) return;
        leaving = false;
        open = null;
        mine.dispose();
      });
    };
  });
  return () => {
    offSlot();
    offScreen();
  };
}

/** Wire the sheets to the app: the warm-up match starts from the sheet. */
export function registerHomeSheet(ctx: AppCtx): () => void {
  return installHomeSheet({
    tr: ctx.tr,
    busy: () => giftGuideShowing(),
    startWarmUp: () => warmUp(ctx),
    // Ramadan and Eid (S50): the greeting due now, and the Eid crest's button.
    festive: () => festiveGreetingNow(),
    wearCrest: () => wearEidCrest(ctx),
  });
}

/** The warm-up from the sheet: a deck that cannot be played opens the deck editor, as Battle does. */
export function warmUp(ctx: AppCtx): void {
  const { meta } = ctx;
  if (!isOwnedDeck(meta.playerDeck, ownedSet(meta.profile.owned))) {
    ctx.openDeckPicker({ mode: "battle" });
    return;
  }
  ctx.closeDeckPicker();
  ctx.startWarmUp();
}
