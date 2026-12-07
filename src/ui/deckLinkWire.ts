/**
 * Deck links opened on this tablet (S21): a friend's deck QR code, read by
 * this tablet's camera app, opens the game with ?deck=K7Q2-M9XA-3FB1.
 *
 * - The parameter leaves the address bar at once, so a reload does not ask
 *   again.
 * - Once Home is on screen with nothing else open (no sheet, dialog or gift
 *   reveal, and the guided first battle done), a sheet shows the deck and
 *   asks: "Use in Deck 1" or "Not now". Nothing changes until the child
 *   says yes (screens/deckPicker.ts openDeckLinkSheet).
 * - Both editions. No network: the deck is in the link itself. A deck link
 *   is not a friend game, so the Grown-ups corner's friend games switch
 *   does not hide it (a deck code typed in by hand works the same way).
 *
 * Before an edition is picked the edition gate reloads the page with the
 * link intact; the sheet waits for the next load (ctx.variant set).
 */
import type { AppCtx } from "../app/ctx";
import { on } from "../app/hooks";
import type { CardId } from "../game/cards";
import { tutorialDone } from "../game/tutorial";
import { deckFromSearch, withoutDeckParam } from "../meta/deckLink";
// The deck editor (and the deck link's sheet) loads on first use (src/app/pieces.ts).
import { deckPickerPiece } from "../app/pieces";
import { lazyCall } from "./pieceWait";
const openDeckLinkSheet = lazyCall(deckPickerPiece, (m) => m.openDeckLinkSheet);

/** While a sheet, dialog or the gift reveal is up, look again this often. */
export const DECK_LINK_POLL_MS = 700;
/** What owns the screen: a sheet, a dialog, the gift reveal. The deck sheet waits for them. */
const BUSY = ".ui-sheet, .ui-modal, .rw-reveal";

let pending: CardId[] | null = null;
let screenNow = "";
let timer = 0;
let ctxRef: AppCtx | null = null;

on("screen", ({ id }) => {
  screenNow = id;
  if (id === "home") look();
});

function busy(): boolean {
  try {
    return document.querySelector(BUSY) !== null;
  } catch {
    return false;
  }
}

/** Open the waiting deck once Home is clear; give up quietly if Home is left (it tries again next Home). */
function look(): void {
  if (timer) window.clearTimeout(timer);
  timer = 0;
  if (!pending || !ctxRef || screenNow !== "home") return;
  if (busy() || !tutorialDone()) {
    timer = window.setTimeout(look, DECK_LINK_POLL_MS);
    return;
  }
  const cards = pending;
  pending = null;
  openDeckLinkSheet(ctxRef, cards);
}

/**
 * Boot: a ?deck= link. Reads it, takes it out of the address bar, and asks
 * on Home (see above). Waits for the edition pick on a first visit.
 */
export function handleDeckLink(ctx: AppCtx): void {
  if (!ctx.variant || typeof location === "undefined") return;
  if (!new URLSearchParams(location.search).has("deck")) return;
  const found = deckFromSearch(location.search);
  try {
    history.replaceState(history.state, "", withoutDeckParam(location.pathname, location.search, location.hash));
  } catch {
    // replaceState can throw in sandboxed frames; the sheet still asks once
  }
  if (!found) return;
  ctxRef = ctx;
  pending = found.cards;
  look();
}

/** Tests only: forget a waiting deck. */
export function resetDeckLinkForTests(): void {
  if (timer) window.clearTimeout(timer);
  timer = 0;
  pending = null;
  screenNow = "";
  ctxRef = null;
}
