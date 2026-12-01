/**
 * The board's edge glows softly for one second as a match phase begins
 * (the last minute, overtime): a warm white that belongs to neither team,
 * no brighter than the game's full-screen flash cap, and still (it just
 * shows and goes) with reduced motion. One element, reused.
 */
import { SCREEN_FLASH_MAX } from "../render3d/look/material";

/** How long the glow lasts. */
export const PHASE_GLOW_MS = 1000;
/** Its strongest alpha: the screen-flash cap, never more. */
export const PHASE_GLOW_ALPHA = SCREEN_FLASH_MAX;
/** Warm white (r, g, b): neither the blue nor the red (or colour-blind orange) of a team. */
export const PHASE_GLOW_RGB: readonly [number, number, number] = [255, 244, 222];

export interface GlowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

let el: HTMLElement | null = null;
let elDoc: Document | null = null;
let timer = 0;

/** Glow round `rect` (page px, the board on screen) for PHASE_GLOW_MS. */
export function showPhaseGlow(doc: Document, rect: GlowRect, still: boolean): void {
  if (!(rect.w > 0 && rect.h > 0)) return;
  if (!el || elDoc !== doc || !el.isConnected) {
    elDoc = doc;
    el = doc.createElement("div");
    el.className = "phase-glow";
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--glow-rgb", PHASE_GLOW_RGB.join(", "));
    el.style.setProperty("--glow-a", String(PHASE_GLOW_ALPHA));
    doc.body.appendChild(el);
  }
  const s = el.style;
  s.left = `${Math.round(rect.x)}px`;
  s.top = `${Math.round(rect.y)}px`;
  s.width = `${Math.round(rect.w)}px`;
  s.height = `${Math.round(rect.h)}px`;
  el.classList.remove("on", "still");
  void el.offsetWidth; // restart the animation
  el.classList.add("on");
  el.classList.toggle("still", still);
  const view = doc.defaultView ?? window;
  view.clearTimeout(timer);
  timer = view.setTimeout(() => el?.classList.remove("on", "still"), PHASE_GLOW_MS);
}

/** Take the glow down now (leaving the battle). */
export function hidePhaseGlow(): void {
  el?.classList.remove("on", "still");
}
