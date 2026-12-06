/**
 * The Adventure Trail screen (S38), opened from the Trail tab's first tile:
 * a scrolling path of thirty battles in six parts, each part ending at its
 * Gatekeeper's portrait. A battle shows its twist as a picture, its banner
 * marks (small pennants, never stars) and, once open, one line and Play.
 * Any win opens the next battle; nothing waits on a count of marks. A won
 * battle offers Play again and its harder version; after two tries that
 * missed, a gentler try. No clock, no energy, nothing to buy.
 *
 * Why the Trail tab: the trail is a journey, and the Trail tab (الرحلة, "the
 * journey") already holds the Trophy Trail and the other solo modes. Home
 * stays as it is (its Battle tab already fills a 320 x 640 phone).
 */
import type { AppCtx } from "../../app/ctx";
import {
  GATEKEEPERS,
  TRAIL_PARTS,
  TWIST_ICON,
  gatekeeperById,
  needsAirHitters,
  trailPart,
  type Gatekeeper,
  type MarkId,
  type TrailBattle,
} from "../../content/adventure";
import { possibleMarks } from "../../match/adventurePlay";
import type { TrailVariant } from "../../match/adventureRun";
import type { CardId } from "../../game/cards";
import { gentleOffered, isOpen, loadAdventure, nextBattle, type AdventureProgress } from "../../meta/adventureProgress";
import { ARABIC } from "../../render3d/theme";
import { gatekeeperPortrait, markArt } from "../adventureArt";
import {
  ADVENTURE_INTRO,
  ADVENTURE_TITLE,
  FLYER_WORDS,
  GENTLER,
  HARDER,
  LOCKED,
  MARK_WORDS,
  PLAY_AGAIN,
  TWIST_WORDS,
  WON_WORD,
  cardsMarkWords,
  gatekeeperFull,
  partTitle,
  playWithGold,
  tileLine,
  type Pair,
} from "../adventureWords";
import { button } from "../components";
import { fmtNum, tr } from "../i18n";
import { icon } from "../icons";
import { speakerButton } from "../readAloud";
import { mountSubscreen, quietNewBadge, sfx } from "./frame";
import { markTileSeen, tileIsNew } from "../../meta/tilesSeen";
import "../styles/adventure.css";

/** The words of a mark on this battle (a cards mark with its number). */
export function markWords(b: TrailBattle, id: MarkId): Pair {
  if (id === "cards") {
    const g = b.extras.find((e) => e.kind === "cards");
    if (g && g.kind === "cards") return cardsMarkWords(g.max);
  }
  return MARK_WORDS[id];
}

/**
 * "They fly! Bring cards that hit flyers." with a Change deck button, when
 * this battle's computer brings flyers and the deck has too few cards that
 * hit them (null otherwise).
 */
export function flyerTip(b: TrailBattle, deck: readonly CardId[], changeDeck: () => void): HTMLElement | null {
  if (!needsAirHitters(b, deck)) return null;
  const tip = document.createElement("div");
  tip.className = "adv-flyer-tip";
  tip.insertAdjacentHTML("beforeend", icon("wing"));
  const words = document.createElement("span");
  words.dir = "auto";
  words.textContent = tr(...FLYER_WORDS.tip);
  tip.appendChild(words);
  const change = button({ variant: "secondary", icon: "cards", label: tr(...FLYER_WORDS.change), onClick: changeDeck });
  change.classList.add("adv-flyer-change");
  tip.appendChild(change);
  return tip;
}

/** The row of a battle's banner marks: earned ones in colour, the rest as outlines. */
export function marksRow(ctx: Pick<AppCtx, "tr">, b: TrailBattle, earned: readonly MarkId[]): HTMLElement {
  const row = document.createElement("span");
  row.className = "adv-marks";
  row.setAttribute("role", "img");
  const words = possibleMarks(b).map((id) => {
    const got = earned.includes(id);
    row.insertAdjacentHTML("beforeend", markArt(id, got));
    const w = ctx.tr(...markWords(b, id));
    return got ? `${w}: ${ctx.tr("done", "تم")}` : w;
  });
  row.setAttribute("aria-label", `${ctx.tr("Banner marks", "علامات الراية")}: ${words.join(ctx.tr(", ", "، "))}`);
  return row;
}

/** What a battle row is now. */
type StopState = "won" | "open" | "locked";

function stopState(b: TrailBattle, p: AdventureProgress): StopState {
  if (p.won.includes(b.id)) return "won";
  return isOpen(b.id, p) ? "open" : "locked";
}

/** One battle on the path: its picture, name, marks, and what can be done with it. */
function stopRow(ctx: AppCtx, b: TrailBattle, p: AdventureProgress, start: (b: TrailBattle, v: TrailVariant) => void): HTMLElement {
  const { tr } = ctx;
  const state = stopState(b, p);
  const li = document.createElement("li");
  li.className = `adv-stop is-${state}` + (b.gate ? " is-gate" : "");
  li.dataset.id = b.id;
  const node = document.createElement("span");
  node.className = "adv-node";
  const gk = b.gate ? gatekeeperById(b.gate) : null;
  if (gk) {
    node.innerHTML = gatekeeperPortrait(gk.id, ARABIC);
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", tr(...gatekeeperFull(gk)));
  } else {
    node.innerHTML = state === "locked" ? icon("lock") : icon(TWIST_ICON[b.twist]);
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", state === "locked" ? tr(...LOCKED) : tr(...TWIST_WORDS[b.twist]));
  }
  if (state === "won") node.insertAdjacentHTML("beforeend", `<i class="adv-node-check">${icon("check")}</i>`);
  li.appendChild(node);

  const body = document.createElement("div");
  body.className = "adv-stop-body";
  const head = document.createElement("div");
  head.className = "adv-stop-head";
  const name = document.createElement("b");
  name.className = "adv-stop-name";
  name.textContent = tr(...b.name);
  head.appendChild(name);
  head.appendChild(marksRow(ctx, b, p.marks[b.id] ?? []));
  body.appendChild(head);
  let who: HTMLElement | null = null;
  if (gk) {
    who = document.createElement("span");
    who.className = "adv-stop-who";
    who.textContent = `${tr(...gk.role)}: ${tr(...gatekeeperFull(gk))}`;
    body.appendChild(who);
  }
  if (state !== "locked") {
    const line = document.createElement("p");
    line.className = "adv-stop-line";
    line.textContent = tr(...b.blurb);
    // Read-aloud (S53): the battle's name, its Gatekeeper and its line, from a speaker at the line's end.
    const say = speakerButton({ id: `trail.${b.id}`, read: () => [name, who, line] });
    if (say) {
      const row = document.createElement("div");
      row.className = "ra-line";
      row.append(line, say);
      body.appendChild(row);
    } else body.appendChild(line);
  }
  // A flyer battle and a deck that cannot reach them: say so before the battle, with Change deck.
  const deck = ctx.meta?.playerDeck;
  if (state === "open" && deck) {
    const tip = flyerTip(b, deck, () => ctx.openDeckPicker({ mode: "deck", back: () => ctx.openAdventure() }));
    if (tip) body.appendChild(tip);
  }
  const actions = document.createElement("div");
  actions.className = "adv-stop-actions";
  const nameEn = b.name[0];
  const nameAr = b.name[1];
  if (state === "open") {
    const play = button({
      variant: "cta",
      icon: "play",
      label: tr(...playWithGold(b.gold)),
      ariaLabel: tr(`Play ${nameEn} for ${fmtNum(b.gold)} gold`, `العب ${nameAr} مقابل ${fmtNum(b.gold)} ذهب`),
      onClick: () => start(b, "normal"),
    });
    play.classList.add("adv-play");
    actions.appendChild(play);
    if (gentleOffered(b.id, p)) {
      const gentle = button({
        variant: "secondary",
        icon: "heart",
        label: tr(...GENTLER),
        ariaLabel: tr(`A gentler try at ${nameEn}`, `محاولة ألطف في ${nameAr}`),
        onClick: () => start(b, "gentle"),
      });
      gentle.classList.add("adv-gentle");
      actions.appendChild(gentle);
    }
  } else if (state === "won") {
    // The check on its picture says it is won (and the picture's label says so).
    node.setAttribute("aria-label", `${node.getAttribute("aria-label") ?? ""}: ${tr(...WON_WORD)}`);
    actions.appendChild(
      button({
        variant: "secondary",
        icon: "play",
        label: tr(...PLAY_AGAIN),
        ariaLabel: tr(`Play ${nameEn} again`, `العب ${nameAr} مجددًا`),
        onClick: () => start(b, "normal"),
      }),
    );
    actions.appendChild(
      button({
        variant: "secondary",
        icon: "bolt",
        label: tr(...HARDER),
        ariaLabel: tr(`The harder ${nameEn}`, `${nameAr}: المعركة الأصعب`),
        onClick: () => start(b, "hard"),
      }),
    );
  }
  if (actions.children.length > 0) body.appendChild(actions);
  li.appendChild(body);
  return li;
}

/** A part's header: its number and the Gatekeeper waiting at its end. */
function partHead(ctx: AppCtx, n: number, g: Gatekeeper, reached: boolean): HTMLElement {
  const { tr } = ctx;
  const h = document.createElement("header");
  h.className = "adv-part-head" + (reached ? "" : " is-ahead");
  const title = document.createElement("h3");
  title.textContent = tr(...partTitle(n));
  const who = document.createElement("span");
  who.textContent = tr(`To ${g.name[0]}'s Gate`, `إلى بوابة ${g.name[1]}`);
  h.append(title, who);
  return h;
}

/**
 * The Adventure screen. `start` begins a battle (main.ts, through the app
 * context); the screen opens at the battle to play next.
 */
export function openAdventure(ctx: AppCtx, start: (b: TrailBattle, v: TrailVariant) => void): void {
  const { tr } = ctx;
  markTileSeen("adventure");
  const p = loadAdventure();
  const go = (b: TrailBattle, v: TrailVariant): void => {
    sfx(ctx, "uiTap");
    start(b, v);
  };
  const { body } = mountSubscreen(ctx, {
    id: "adventure",
    title: tr(...ADVENTURE_TITLE),
    build: (host) => {
      const intro = document.createElement("p");
      intro.className = "v2-hint adv-intro";
      intro.textContent = tr(...ADVENTURE_INTRO);
      host.appendChild(intro);
      for (let c = 0; c < TRAIL_PARTS; c++) {
        const part = trailPart(c);
        const sec = document.createElement("section");
        sec.className = "adv-part";
        sec.dataset.part = String(c + 1);
        const reached = isOpen(part[0].id, p);
        sec.appendChild(partHead(ctx, c + 1, GATEKEEPERS[c], reached));
        const path = document.createElement("ol");
        path.className = "adv-path";
        for (const b of part) path.appendChild(stopRow(ctx, b, p, go));
        sec.appendChild(path);
        host.appendChild(sec);
      }
    },
  });
  // Open at the battle to play next (no smooth scroll: it is simply there).
  const next = nextBattle(p);
  const row = next ? body.querySelector<HTMLElement>(`.adv-stop[data-id="${next.id}"]`) : null;
  if (row && typeof row.scrollIntoView === "function") {
    try {
      row.scrollIntoView({ block: "center" });
    } catch {
      // an older browser: the list starts at the top
    }
  }
}

/** The Trail tab's Adventure tile: the next Gatekeeper's portrait and the next battle's name. */
export function adventureTile(ctx: AppCtx, onTap: () => void): HTMLButtonElement {
  const { tr } = ctx;
  const p = loadAdventure();
  const next = nextBattle(p);
  const part = next ? next.chapter : TRAIL_PARTS - 1;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "v2-event v2-event--adventure";
  const art = document.createElement("span");
  art.className = "v2-event-art adv-tile-art";
  art.innerHTML = gatekeeperPortrait(GATEKEEPERS[part].id, ARABIC);
  const text = document.createElement("span");
  text.className = "v2-event-text";
  const title = document.createElement("b");
  title.textContent = tr(...ADVENTURE_TITLE);
  const sub = document.createElement("small");
  sub.textContent = tr(...tileLine(next ? next.name[0] : null, next ? next.name[1] : null));
  text.append(title, sub);
  b.append(art, text);
  if (p.won.length === 0) b.dataset.fresh = "1";
  // A quiet NEW until the first visit (a trail already played counts as one).
  if (tileIsNew("adventure", p.won.length > 0 || Object.keys(p.misses).length > 0)) b.appendChild(quietNewBadge(ctx));
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    onTap();
  });
  return b;
}
