/**
 * The Helper on screen in a battle (S55): it is always visible, never a
 * hidden hand.
 *
 * - A crest on the child's side: a small pill at the start corner of the
 *   board, just above the hand tray (the child's own end of the field),
 *   with the helper crest and the word "Helper". With Slower pace on, the
 *   same pill shows a turtle and "Slower". It is shown for the whole battle
 *   while either is on, and gone in every other battle.
 * - Its next card, about a second ahead: the helper crest as a small badge
 *   on that card's top corner, growing to its full size as the second runs,
 *   and a thin teal frame round the card. It says "the Helper's next card",
 *   never "tap here": no pointing finger and no glow, so it never looks like
 *   the guided battle's white glove over a glowing card (round 10 review: a
 *   child who followed a hand over a card was led from card to card). The
 *   child can still pick that card up: the Helper then puts it away, rests
 *   its two seconds and lets the child play first (match/helper.ts).
 *
 * main.ts calls setBattle at each battle start and frame() every frame; it
 * reads nothing from the battle itself. With reduced motion the badge does
 * not grow (it is simply there for the second).
 */
import type { CardId } from "../game/cards";
import { ARABIC } from "../render3d/theme";
import { tr } from "./i18n";
import { icon } from "./icons";
import { helperCrestArt } from "./helperArt";
import { HELPER_WORDS as W } from "./helperWords";
import "./styles/helper.css";

const say = (w: readonly [string, string]): string => tr(w[0], w[1]);

export interface HelperHudState {
  /** The Helper plays in this battle. */
  helper: boolean;
  /** This battle runs at Slower pace. */
  slower: boolean;
}

export class HelperHud {
  /** The pill on the child's side (the crest, the pace sign). */
  readonly pill: HTMLElement;
  private readonly crest: HTMLElement;
  private readonly pace: HTMLElement;
  /** The helper crest's badge, moved onto the card the Helper will play next. */
  readonly badge: HTMLElement;
  /** The hand card it is on now, or null. */
  private marked: HTMLElement | null = null;
  private on: HelperHudState = { helper: false, slower: false };

  /**
   * `tray` is the hand tray (#hud): the pill sits on its top edge at the
   * start side, so it is on the child's end of the board in every layout.
   */
  constructor(private readonly tray: HTMLElement) {
    this.pill = document.createElement("div");
    this.pill.className = "helper-pill";
    this.pill.hidden = true;
    // Each part reads in the edition's own direction (the crest before the word).
    this.pill.dir = ARABIC ? "rtl" : "ltr";
    this.crest = document.createElement("span");
    this.crest.className = "helper-pill__part helper-pill__crest";
    this.crest.setAttribute("role", "img");
    this.crest.setAttribute("aria-label", say(W.crestSaid));
    this.crest.innerHTML = helperCrestArt("helper-pill__art");
    const word = document.createElement("span");
    word.className = "helper-pill__word";
    word.setAttribute("aria-hidden", "true");
    word.textContent = say(W.crest);
    this.crest.appendChild(word);
    this.pace = document.createElement("span");
    this.pace.className = "helper-pill__part helper-pill__pace";
    this.pace.setAttribute("role", "img");
    this.pace.setAttribute("aria-label", say(W.paceSaid));
    this.pace.innerHTML = icon("turtle");
    const paceWord = document.createElement("span");
    paceWord.className = "helper-pill__word";
    paceWord.setAttribute("aria-hidden", "true");
    paceWord.textContent = say(W.pace);
    this.pace.appendChild(paceWord);
    this.pill.append(this.crest, this.pace);
    tray.appendChild(this.pill);

    this.badge = document.createElement("span");
    this.badge.className = "helper-badge";
    this.badge.setAttribute("aria-hidden", "true");
    this.badge.innerHTML = helperCrestArt("helper-badge__art");
  }

  /** A battle starts (or a non-battle screen shows: null): what to show for it. */
  setBattle(on: HelperHudState | null): void {
    this.on = on ?? { helper: false, slower: false };
    this.crest.hidden = !this.on.helper;
    this.pace.hidden = !this.on.slower;
    this.pill.hidden = !this.on.helper && !this.on.slower;
    this.frame(null, 0);
  }

  /**
   * Every frame: the card the Helper will play next (null: none), and how
   * far its second has run (0 to 1). The badge goes onto that card in the
   * hand tray, wherever the tray has put it.
   */
  frame(next: CardId | null, progress: number): void {
    const btn = next && this.on.helper ? this.tray.querySelector<HTMLElement>(`button.card[data-card="${cssEscape(next)}"]`) : null;
    if (btn !== this.marked) {
      if (this.marked) {
        this.marked.classList.remove("helper-next");
        this.marked.removeAttribute("aria-description");
      }
      this.marked = btn;
      if (btn) {
        btn.classList.add("helper-next");
        btn.setAttribute("aria-description", say(W.nextSaid));
      }
    }
    if (!btn) {
      this.badge.remove();
      return;
    }
    // The tray redraws a card's insides when a new card is dealt: put the badge back.
    if (this.badge.parentElement !== btn) btn.appendChild(this.badge);
    this.badge.style.setProperty("--helper-t", String(Math.max(0, Math.min(1, progress))));
  }
}

/** A card id as a CSS attribute value (ids are plain words and dashes; this keeps any other safe). */
function cssEscape(id: string): string {
  return id.replace(/["\\]/g, "\\$&");
}
