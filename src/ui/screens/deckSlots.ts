/**
 * Deck slots (meta/decks.ts) on screen: the 1 / 2 / 3 switcher that picks
 * the active deck (the one the next battle, bot or online, uses) and its
 * helpers. Home's Cards tab and the deck editor (./deckPicker.ts, which
 * loads on first use, src/app/pieces.ts) both show it.
 */
import type { AppCtx } from "../../app/ctx";
import { SLOT_COUNT, loadDeckSlots, playableDeck, saveDeckSlots, setActiveSlot, setSlotCards, type DeckSlotStore, type DeckSlots } from "../../meta/decks";
import { ownedSet } from "../../meta/progress";
import { fmtNum } from "../i18n";

/** The tablet's storage for the slots (null when blocked). */
export function store(): DeckSlotStore | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** The deck slots, reconciled with the live deck (meta.playerDeck). */
export function readSlots(ctx: AppCtx): DeckSlots {
  return loadDeckSlots(store(), ctx.meta.playerDeck);
}

/** "Deck 2" or the slot's custom name. */
export function slotName(ctx: AppCtx, slots: DeckSlots, i: number): string {
  return slots.slots[i]?.name || ctx.tr(`Deck ${i + 1}`, `تشكيلة ${fmtNum(i + 1)}`);
}

/**
 * Make slot i the active deck: the next battle (bot or online) uses it.
 * Returns the new slots.
 */
export function activateSlot(ctx: AppCtx, slots: DeckSlots, i: number): DeckSlots {
  const { meta } = ctx;
  const next = setActiveSlot(slots, i);
  if (next === slots) return slots;
  const deck = playableDeck(next, i, ownedSet(meta.profile.owned));
  const saved = setSlotCards(next, i, deck);
  // Save the slots before persistProfile: its mirror writes into the active slot.
  saveDeckSlots(saved, store());
  meta.playerDeck = deck;
  meta.profile = { ...meta.profile, deck };
  ctx.persistProfile();
  return saved;
}

/**
 * The 1 / 2 / 3 slot switcher (a radio group). `onPick` gets the tapped
 * slot; arrow keys move between slots.
 */
export function slotSwitcher(ctx: AppCtx, slots: DeckSlots, onPick: (i: number) => void): HTMLElement {
  const { tr } = ctx;
  const row = document.createElement("div");
  row.className = "dq-slots";
  row.setAttribute("role", "radiogroup");
  row.setAttribute("aria-label", tr("Deck slots", "خانات التشكيلات"));
  const buttons: HTMLButtonElement[] = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    const b = document.createElement("button");
    b.type = "button";
    const on = i === slots.active;
    b.className = "dq-slot" + (on ? " is-active" : "");
    b.dataset.slot = String(i);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
    const num = document.createElement("span");
    num.className = "dq-slot__num";
    num.textContent = fmtNum(i + 1);
    // The number is in the circle: an unnamed slot just says "Deck".
    const name = document.createElement("span");
    name.className = "dq-slot__name";
    name.textContent = slots.slots[i]?.name || tr("Deck", "تشكيلة");
    b.append(num, name);
    b.setAttribute("aria-label", slotName(ctx, slots, i));
    b.addEventListener("click", () => onPick(i));
    buttons.push(b);
    row.appendChild(b);
  }
  row.addEventListener("keydown", (e) => {
    const rtl = row.closest("[dir=rtl]") !== null;
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const dir = e.key === fwd ? 1 : e.key === back ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = ((at < 0 ? slots.active : at) + dir + SLOT_COUNT) % SLOT_COUNT;
    const host = row.parentElement;
    onPick(next);
    host?.querySelector<HTMLButtonElement>(`.dq-slot[data-slot="${next}"]`)?.focus();
  });
  return row;
}
