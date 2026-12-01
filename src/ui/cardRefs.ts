/**
 * "Good vs" and "Watch out" as rows of small card pictures, each with its
 * name under it. The battle's long-press bubble (render3d/hud.ts) shows
 * them this way; card info builds the same row here, with the same parts
 * (a label, then one small picture and name per card), and makes each
 * picture a button that opens that card.
 */
import type { CardId } from "../game/cards";
import { cardDisplayName } from "../render/cardNames";

export interface CardRefRowOpts {
  /** "Good vs" / "Watch out", already in the edition's words. */
  label: string;
  ids: readonly CardId[];
  /** Extra class on the row ("good" / "watch"). */
  cls: string;
  /** The small card picture. */
  canvas: (id: CardId) => HTMLElement;
  /** Tapping a picture opens that card (buttons when set, plain pictures otherwise). */
  onTap?: (id: CardId) => void;
  /** The button's spoken label for card `name` (with onTap). */
  tapLabel?: (name: string) => string;
}

/** The row, or null when there are no cards to show. */
export function cardRefRow(o: CardRefRowOpts): HTMLElement | null {
  if (o.ids.length === 0) return null;
  const r = document.createElement("div");
  r.className = `cb-row ${o.cls}`;
  const l = document.createElement("span");
  l.className = "cb-label";
  l.textContent = o.label;
  r.appendChild(l);
  for (const ref of o.ids) {
    const name = cardDisplayName(ref);
    const onTap = o.onTap;
    const cell = document.createElement(onTap ? "button" : "span");
    cell.className = "cb-mini";
    cell.dataset.card = ref;
    if (onTap) {
      (cell as HTMLButtonElement).type = "button";
      cell.setAttribute("aria-label", o.tapLabel ? o.tapLabel(name) : name);
      cell.addEventListener("click", () => onTap(ref));
    } else {
      cell.title = name;
      cell.setAttribute("aria-label", name);
    }
    cell.appendChild(o.canvas(ref));
    const n = document.createElement("small");
    n.dir = "auto";
    n.textContent = name;
    cell.appendChild(n);
    r.appendChild(cell);
  }
  return r;
}
