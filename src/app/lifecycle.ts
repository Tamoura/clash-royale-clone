/**
 * Idle rendering: the 3D scene only draws what the player can see.
 * - An opaque screen (Collection, Chests, deck editor...) covers the arena
 *   completely, so nothing renders behind it.
 * - The home diorama is a small framed window behind the menus: it renders
 *   every other frame at a capped resolution without bloom. The time of each
 *   skipped frame carries into the next drawn one, so its motion (camera
 *   sway, river, crowd, birds) keeps wall-clock speed.
 * - On the Low graphics level with the tablet menus (S28, ui/tabletMenus.ts)
 *   the arena fills the whole window, so the diorama is a still picture: it
 *   draws as usual for STILL_SETTLE seconds (the fit settles, a lightning
 *   flash or lantern flare fades), then stops. A new canvas size (a turned
 *   tablet) or a settings change draws it again with no time passing, so it
 *   looks the same.
 * - A hidden tab holds the solo sim, so a match never runs on unseen.
 * Driven by the 'screen' hook; registered once from main.ts.
 */
import { on, registerSimHold, setRenderGate, type Hooks } from "./hooks";
import type { Battle3D } from "../render3d/scene3d";
import { PIN_LEVEL } from "../render3d/quality";
import { setDioramaQuality } from "../render3d/scene/post";
import { onPrefs } from "../ui/prefs";
import { tabletMenus } from "../ui/tabletMenus";

type SceneMode = Hooks["screen"]["sceneMode"];

/**
 * Longest step one drawn frame may take: a drawn diorama frame plus the
 * skipped one before it, each already clamped to 0.25 s by main.ts.
 */
export const MAX_DRAW_DT = 0.5;

/** Seconds a still diorama draws as usual before it stops. */
export const STILL_SETTLE = 1.5;
/** Frames a still diorama draws (with no time passing) once disturbed. */
export const STILL_REDRAWS = 2;

/**
 * Whether to draw this frame for the current screen mode. `tick` counts
 * frames; the diorama draws on every other one.
 */
export function renderThisFrame(mode: SceneMode, tick: number): boolean {
  if (mode === "none") return false;
  if (mode === "diorama") return tick % 2 === 0;
  return true;
}

/**
 * Paces scene draws for the current screen mode. step() takes every
 * frame's presentation dt and returns the dt to draw with, or null to skip
 * the frame; skipped time is summed into the next drawn frame.
 */
export class FramePacer {
  private mode: SceneMode = "battle";
  private tick = 0;
  private pending = 0;
  /** The diorama is a still picture (Low graphics, tablet menus). */
  private still = false;
  /** Seconds the still has left to draw as usual. */
  private settle = STILL_SETTLE;
  /** Frames the still owes after a disturbance. */
  private redraws = 0;

  get sceneMode(): SceneMode {
    return this.mode;
  }

  /** Whether the still has stopped drawing (for tests and logs). */
  get frozen(): boolean {
    return this.mode === "diorama" && this.still && this.settle <= 0;
  }

  setMode(mode: SceneMode): void {
    this.mode = mode;
    this.tick = 0; // the first frame of any screen always draws
    this.pending = 0; // time spent on another screen is not replayed
    this.settle = STILL_SETTLE;
    this.redraws = 0;
  }

  /** Make the diorama a still picture (or a live one again). */
  setStill(on: boolean): void {
    if (on === this.still) return;
    this.still = on;
    this.settle = STILL_SETTLE;
    this.redraws = 0;
  }

  /** The still must be drawn again (a new canvas size, new settings). */
  invalidate(): void {
    this.redraws = STILL_REDRAWS;
  }

  step(dt: number): number | null {
    if (this.mode === "none") {
      this.pending = 0;
      return null;
    }
    if (this.frozen) {
      // Time stands still: a redraw shows the same picture.
      this.pending = 0;
      if (this.redraws <= 0) return null;
      this.redraws--;
      return 0;
    }
    if (this.mode === "diorama" && this.still) this.settle -= dt;
    this.pending += dt;
    if (!renderThisFrame(this.mode, this.tick++)) return null;
    const drawDt = Math.min(MAX_DRAW_DT, this.pending);
    this.pending = 0;
    return drawDt;
  }
}

/** Whether the home diorama should be a still: the Low level (pinned or Auto's) with the tablet menus. */
export function stillDiorama(levelIndex: number, tablet: boolean): boolean {
  return tablet && levelIndex >= PIN_LEVEL.low;
}

export function registerLifecycle(scene: Battle3D): void {
  const pacer = new FramePacer();
  on("screen", (s) => {
    pacer.setMode(s.sceneMode);
    setDioramaQuality(scene, s.sceneMode === "diorama");
  });
  // A still diorama is drawn again after anything that changes its picture
  // or clears its canvas: new settings (the team colours), a new canvas
  // size, a lost and restored GPU.
  onPrefs(() => pacer.invalidate());
  const canvas = scene.renderer.domElement;
  canvas.addEventListener("webglcontextrestored", () => pacer.invalidate());
  let size = "";
  // Opaque screens skip the call outright. Otherwise every frame reaches
  // scene.render, which the pacer wraps so a skipped diorama frame keeps
  // its dt for the next drawn one.
  setRenderGate(() => pacer.sceneMode !== "none");
  const draw = scene.render.bind(scene);
  scene.render = (dt: number): void => {
    pacer.setStill(stillDiorama(scene.quality.index, tabletMenus()));
    const now = `${canvas.width}x${canvas.height}`;
    if (now !== size) {
      size = now;
      pacer.invalidate();
    }
    const drawDt = pacer.step(dt);
    if (drawDt !== null) draw(drawDt);
  };
  // Solo play only consults sim holds; online lockstep keeps its clock.
  registerSimHold(() => typeof document !== "undefined" && document.hidden);
}
