/**
 * The spell cards' 3D pictures (S07) are made in the background, so menus
 * stay quick: once Home is first on screen, each spell's picture is
 * rendered in a quiet moment, one at a time, by the same offscreen
 * renderer as the troop portraits, and cached (render3d/cardportraits.ts).
 * The Cards tab, card info, the deck builder and a battle's hand then only
 * copy finished pictures. A picture something asks for first is simply
 * made then, as before.
 *
 * Nothing is saved and nothing leaves the tablet. It stops for good once
 * every spell has its picture, waits while the tab is hidden or a battle
 * is on screen (the battle keeps every frame), carries on in the menus,
 * and does nothing once the page is gone.
 */
import { on } from "../app/hooks";
import { cardPortrait, portraitCached } from "../render3d/cardportraits";
import { SPELL_PICTURES } from "../render3d/spellPortraits";

/** Milliseconds between two pictures (and the longest wait for a quiet moment). */
export const WARM_GAP_MS = 200;

let started = false;
let queue: string[] = [];
/** A battle is on screen: the warm-up waits for the menus. */
let inBattle = false;

type IdleWindow = { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };

function later(fn: () => void): void {
  const w = globalThis as unknown as IdleWindow;
  setTimeout(() => {
    if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(fn, { timeout: WARM_GAP_MS * 5 });
    else fn();
  }, WARM_GAP_MS);
}

/** Make the next spell picture that is not made yet, then wait for the next quiet moment. */
function step(): void {
  if (typeof document === "undefined") return; // the page is gone
  if (document.hidden || inBattle) {
    later(step);
    return;
  }
  while (queue.length > 0) {
    const id = queue.shift() as (typeof SPELL_PICTURES)[number];
    if (portraitCached(id)) continue;
    try {
      cardPortrait(id);
    } catch {
      // A picture that cannot be made stays drawn: nothing to warm.
    }
    break;
  }
  if (queue.length > 0) later(step);
}

/** Start the warm-up (once per page). Exported for tests. */
export function warmSpellPictures(): void {
  if (started) return;
  started = true;
  queue = [...SPELL_PICTURES];
  later(step);
}

on("screen", ({ id, sceneMode }) => {
  inBattle = sceneMode === "battle";
  if (id === "home") warmSpellPictures();
});
