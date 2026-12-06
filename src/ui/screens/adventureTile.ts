/**
 * The Adventure Trail (S38) outside its screen: the Trail tab's tile (the
 * next Gatekeeper's portrait and the next battle's name), a banner mark's
 * words and the flyer tip, which the results card shows too
 * (ui/adventureWire.ts). The screen itself (./adventure.ts) loads on first
 * use (src/app/pieces.ts).
 */
import type { AppCtx } from "../../app/ctx";
import { GATEKEEPERS, TRAIL_PARTS, needsAirHitters, type MarkId, type TrailBattle } from "../../content/adventure";
import type { CardId } from "../../game/cards";
import { loadAdventure, nextBattle } from "../../meta/adventureProgress";
import { ARABIC } from "../../render3d/theme";
import { gatekeeperPortrait } from "../adventureArt";
import { ADVENTURE_TITLE, FLYER_WORDS, MARK_WORDS, cardsMarkWords, tileLine, type Pair } from "../adventureWords";
import { button } from "../components";
import { tr } from "../i18n";
import { icon } from "../icons";
import { quietNewBadge, sfx } from "./frame";
import { tileIsNew } from "../../meta/tilesSeen";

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
