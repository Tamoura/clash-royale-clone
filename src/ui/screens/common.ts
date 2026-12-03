/** Small pieces shared by several menu screens. */
import type { CardId } from "../../game/cards";
import { cardDisplayName } from "../../render/cardNames";
import { makeCardCanvas } from "../cardFrame";
import { queueNameFit } from "./nameFit";

/**
 * Card tile canvas reused in the deck tray and collection grid. `pips`
 * paints the rarity gems into it, for a tile with no picture box of its
 * own (a .v2-tile-art box gets the DOM gems, rarityPips.ts).
 */
export function cardTileCanvas(id: CardId, pips = false): HTMLCanvasElement {
  return makeCardCanvas(id, { style: "tile", size: 128, pips });
}

/**
 * How many letters the widest line of `name` holds when the name may wrap
 * onto two lines at a space: the best split, never a broken word.
 * "Little Steel Guard" is 11 ("Little" / "Steel Guard"), "Knight" is 6.
 */
export function nameFitChars(name: string): number {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const len = (s: string): number => [...s].length;
  let best = len(words.join(" "));
  for (let i = 1; i < words.length; i++) {
    const a = len(words.slice(0, i).join(" "));
    const b = len(words.slice(i).join(" "));
    best = Math.min(best, Math.max(a, b));
  }
  return Math.max(1, best);
}

/**
 * The name ribbon under a card tile: the edition's own card name, on at
 * most two lines. CSS makes a first guess at its size from its letters
 * (styles/home.css .v2-tile-name reads --fit-ch); once on screen it is
 * measured and fitted to its real width (nameFit.ts), never below 12 px.
 */
export function tileName(id: CardId, extraClass = ""): HTMLSpanElement {
  const name = cardDisplayName(id);
  const s = document.createElement("span");
  s.className = "v2-tile-name" + (extraClass ? ` ${extraClass}` : "");
  s.dir = "auto";
  s.textContent = name;
  s.style.setProperty("--fit-ch", String(nameFitChars(name)));
  queueNameFit(s);
  return s;
}
