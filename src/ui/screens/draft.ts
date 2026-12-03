/**
 * Draft: keep one of three offered cards per round; the bot takes another.
 * After the 8th pick the child sees "Your deck": the eight cards as big
 * pictures and one Go! button, before the battle starts.
 */
import type { AppCtx } from "../../app/ctx";
import { getCard, type CardId } from "../../game/cards";
import {
  DRAFT_ROUNDS,
  createDraft,
  isDraftComplete,
  pickCard as pickDraftCard,
  type DraftState,
} from "../../game/draft";
import { cardDisplayName } from "../../render/cardNames";
import { button } from "../components";
import { fmtNum, sparksAr, sparksEn } from "../i18n";
import { rarityPips } from "../rarityPips";
import { cardTileCanvas, tileName } from "./common";
import { fitTileArt, keepFitted } from "./tileFit";
import { mountSubscreen, section } from "./frame";

let draftState: DraftState | null = null;

export function openDraft(ctx: AppCtx): void {
  draftState = createDraft(Date.now() | 0);
  buildDraft(ctx);
}

/** A big picture card of the drafted deck (not a button: Go! is the one thing to press). Party modes' Mixed-up deck shows the same. */
export function deckCard(ctx: AppCtx, id: CardId): HTMLElement {
  const card = getCard(id);
  const t = document.createElement("div");
  t.className = `v2-tile v2-tile--big v2-tile--static rarity-${card.rarity}`;
  t.setAttribute("role", "img");
  t.setAttribute("aria-label", ctx.tr(`${cardDisplayName(id)}, ${sparksEn(card.cost)}`, `${cardDisplayName(id)}، ${sparksAr(card.cost)}`));
  const art = document.createElement("div");
  art.className = "v2-tile-art";
  art.appendChild(cardTileCanvas(id));
  art.appendChild(rarityPips(card.rarity));
  t.appendChild(art);
  const cost = document.createElement("span");
  cost.className = "v2-cost";
  cost.textContent = fmtNum(card.cost);
  t.appendChild(cost);
  t.appendChild(tileName(id));
  return t;
}

/** The shortest a picture of "Your deck" gets on a short screen: its height over its width. Past that the deck scrolls. */
export const DECK_ART_MIN = 0.6;

/**
 * "Your deck" on a short phone: its pictures get shorter (tileFit.ts) until
 * every row sits above `bar`, Go!'s footer. False once the grid has gone.
 */
export function fitDeckArt(grid: HTMLElement, bar: HTMLElement): boolean {
  return fitTileArt(grid, bar.getBoundingClientRect().top, DECK_ART_MIN, grid.closest<HTMLElement>(".v2-screen-body"));
}

/** The finished draft: "Your deck" as eight big pictures, then Go! starts the battle. */
function buildDraftDeck(ctx: AppCtx, d: DraftState): void {
  const { tr } = ctx;
  const go = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("Go!", "هيا!"),
    ariaLabel: tr("Go! Battle with this deck", "هيا! قاتل بهذه التشكيلة"),
    onClick: () => {
      if (draftState !== d) return; // one battle per draft, however fast the taps
      draftState = null;
      ctx.startDraft(d.picks, d.botPicks);
    },
  });
  go.classList.add("v2-draft-go");
  const footer = document.createElement("div");
  footer.appendChild(go);
  // The screen's own title says "Your deck", so the eight cards get the room.
  // On a short phone their pictures get shorter until all eight sit above
  // Go!, two-line names and all (fitDeckArt); wherever there is room they
  // stay square.
  let grid: HTMLElement | null = null;
  mountSubscreen(ctx, {
    id: "draft",
    title: tr("Your deck", "تشكيلتك"),
    footer,
    build: (body) => {
      const s = document.createElement("section");
      s.className = "v2-section v2-draft-deck";
      const hint = document.createElement("p");
      hint.className = "v2-hint";
      hint.textContent = tr("These eight cards fight for you.", "هذه البطاقات الثماني تقاتل معك.");
      s.appendChild(hint);
      const g = document.createElement("div");
      g.className = "v2-grid v2-draft-deck__grid";
      for (const id of d.picks) g.appendChild(deckCard(ctx, id));
      s.appendChild(g);
      body.appendChild(s);
      grid = g;
    },
  });
  const deck = grid as HTMLElement | null;
  // Fitted once laid out, and again when the window, the fonts or a name's
  // fitted size change; it stops once the screen has gone.
  if (deck) keepFitted([deck], () => fitDeckArt(deck, footer));
}

function buildDraft(ctx: AppCtx): void {
  const { tr } = ctx;
  const d = draftState;
  if (!d) return;
  if (isDraftComplete(d)) {
    buildDraftDeck(ctx, d);
    return;
  }
  const round = d.picks.length + 1;
  mountSubscreen(ctx, {
    id: "draft",
    title: tr("Draft", "الانتقاء"),
    build: (body) => {
      const steps = document.createElement("div");
      steps.className = "v2-draft-steps";
      steps.setAttribute("role", "progressbar");
      steps.setAttribute("aria-valuemin", "0");
      steps.setAttribute("aria-valuemax", String(DRAFT_ROUNDS));
      steps.setAttribute("aria-valuenow", String(d.picks.length));
      for (let i = 0; i < DRAFT_ROUNDS; i++) {
        const dot = document.createElement("i");
        if (i < d.picks.length) dot.className = "is-done";
        else if (i === d.picks.length) dot.className = "is-now";
        steps.appendChild(dot);
      }
      body.appendChild(steps);

      const s = section(
        tr(`Pick ${fmtNum(round)} of ${fmtNum(DRAFT_ROUNDS)}`, `الاختيار ${fmtNum(round)} من ${fmtNum(DRAFT_ROUNDS)}`),
      );
      const hint = document.createElement("p");
      hint.className = "v2-hint";
      hint.textContent = tr("Keep one card. The bot grabs one of the others!", "احتفظ ببطاقة، والروبوت يأخذ إحدى البقية!");
      s.el.appendChild(hint);
      const row = document.createElement("div");
      row.className = "v2-grid v2-draft-offers";
      for (const id of d.offers) {
        const card = getCard(id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `v2-tile v2-tile--big rarity-${card.rarity}`;
        btn.setAttribute("aria-label", tr(`Keep ${cardDisplayName(id)}, ${sparksEn(card.cost)}`, `احتفظ بـ ${cardDisplayName(id)}، ${sparksAr(card.cost)}`));
        const art = document.createElement("div");
        art.className = "v2-tile-art";
        art.appendChild(cardTileCanvas(id));
        art.appendChild(rarityPips(card.rarity));
        btn.appendChild(art);
        const cost = document.createElement("span");
        cost.className = "v2-cost";
        cost.textContent = fmtNum(card.cost);
        btn.appendChild(cost);
        btn.appendChild(tileName(id));
        btn.addEventListener("click", () => {
          const next = pickDraftCard(d, id);
          if (!next) return;
          draftState = next;
          // The last pick shows the finished deck first (buildDraftDeck).
          buildDraft(ctx);
        });
        row.appendChild(btn);
      }
      s.el.appendChild(row);
      body.appendChild(s.el);

      if (d.picks.length > 0) {
        const mine = section(tr("Your deck so far", "تشكيلتك حتى الآن"));
        const g = document.createElement("div");
        g.className = "v2-grid v2-grid--deck";
        for (const id of d.picks) {
          const t = document.createElement("div");
          t.className = `v2-tile v2-tile--static rarity-${getCard(id).rarity}`;
          t.setAttribute("role", "img");
          t.setAttribute("aria-label", cardDisplayName(id));
          const art = document.createElement("div");
          art.className = "v2-tile-art";
          art.appendChild(cardTileCanvas(id));
          art.appendChild(rarityPips(getCard(id).rarity));
          t.appendChild(art);
          t.appendChild(tileName(id));
          g.appendChild(t);
        }
        mine.el.appendChild(g);
        body.appendChild(mine.el);
      }
    },
  });
}
