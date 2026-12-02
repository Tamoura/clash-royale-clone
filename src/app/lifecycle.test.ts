import { describe, expect, it } from "vitest";
import { FramePacer, MAX_DRAW_DT, STILL_REDRAWS, STILL_SETTLE, renderThisFrame, stillDiorama } from "./lifecycle";

/** Feeds `frames` frames of `dt` and returns the total dt drawn and the draw count. */
function run(pacer: FramePacer, frames: number, dt: number): { time: number; draws: number } {
  let time = 0;
  let draws = 0;
  for (let i = 0; i < frames; i++) {
    const d = pacer.step(dt);
    if (d !== null) {
      time += d;
      draws++;
    }
  }
  return { time, draws };
}

describe("idle rendering", () => {
  it("never draws behind an opaque screen", () => {
    for (let t = 0; t < 10; t++) expect(renderThisFrame("none", t)).toBe(false);
  });

  it("draws every frame in battle", () => {
    for (let t = 0; t < 10; t++) expect(renderThisFrame("battle", t)).toBe(true);
  });

  it("draws the home diorama on every other frame, starting with the first", () => {
    const drawn = Array.from({ length: 8 }, (_, t) => renderThisFrame("diorama", t));
    expect(drawn).toEqual([true, false, true, false, true, false, true, false]);
  });
});

describe("frame pacing", () => {
  it("advances the diorama as much time per wall-second as battle mode", () => {
    const battle = new FramePacer();
    const diorama = new FramePacer();
    diorama.setMode("diorama");
    // One wall-second at 60 Hz (plus one frame, so the last skipped frame lands).
    const b = run(battle, 61, 1 / 60);
    const d = run(diorama, 61, 1 / 60);
    expect(b.draws).toBe(61);
    expect(d.draws).toBe(31);
    expect(d.time).toBeCloseTo(b.time, 9);
  });

  it("keeps wall-clock speed on a slow device too", () => {
    const battle = new FramePacer();
    const diorama = new FramePacer();
    diorama.setMode("diorama");
    // Software GL: about 6 fps, frames already clamped by main.ts.
    const b = run(battle, 41, 0.2);
    const d = run(diorama, 41, 0.2);
    expect(d.time).toBeCloseTo(b.time, 9);
  });

  it("carries a skipped frame's dt into the next drawn one", () => {
    const p = new FramePacer();
    p.setMode("diorama");
    expect(p.step(0.016)).toBeCloseTo(0.016);
    expect(p.step(0.02)).toBeNull();
    expect(p.step(0.017)).toBeCloseTo(0.037);
  });

  it("caps a drawn step and drops time spent behind other screens", () => {
    const p = new FramePacer();
    p.setMode("diorama");
    p.step(0.25);
    p.step(0.3); // skipped
    expect(p.step(0.3)).toBe(MAX_DRAW_DT);
    p.step(0.1); // skipped, then the screen changes
    p.setMode("none");
    expect(p.step(0.1)).toBeNull();
    p.setMode("diorama");
    expect(p.step(0.016)).toBeCloseTo(0.016);
  });
});

describe("a still diorama (Low graphics with the tablet menus)", () => {
  it("is still on the Low level (pinned, or Auto's) only with the tablet menus", () => {
    expect(stillDiorama(4, true)).toBe(true);
    expect(stillDiorama(3, true)).toBe(false);
    expect(stillDiorama(0, true)).toBe(false);
    // Phones keep their live diorama at every level.
    expect(stillDiorama(4, false)).toBe(false);
  });

  it("draws as usual while it settles, then stops drawing", () => {
    const p = new FramePacer();
    p.setMode("diorama");
    p.setStill(true);
    // (Two frames over the settle time: sums of 1/60 round a hair short.)
    const settle = run(p, Math.round(STILL_SETTLE * 60) + 2, 1 / 60);
    // Every other frame, at wall-clock speed, like the live diorama.
    expect(settle.draws).toBeGreaterThan(STILL_SETTLE * 25);
    expect(settle.time).toBeCloseTo(STILL_SETTLE, 1);
    expect(p.frozen).toBe(true);
    expect(run(p, 600, 1 / 60)).toEqual({ time: 0, draws: 0 });
  });

  it("a disturbance draws it again a couple of times with no time passing", () => {
    const p = new FramePacer();
    p.setMode("diorama");
    p.setStill(true);
    run(p, 200, 1 / 60);
    p.invalidate();
    const drawn: (number | null)[] = [];
    for (let i = 0; i < 10; i++) drawn.push(p.step(1 / 60));
    expect(drawn.filter((d) => d !== null)).toEqual(Array(STILL_REDRAWS).fill(0));
  });

  it("a new screen settles again; leaving Low brings the live diorama back", () => {
    const p = new FramePacer();
    p.setMode("diorama");
    p.setStill(true);
    run(p, 200, 1 / 60);
    expect(p.frozen).toBe(true);
    p.setMode("none");
    p.setMode("diorama");
    expect(p.frozen).toBe(false);
    expect(p.step(1 / 60)).toBeCloseTo(1 / 60);
    run(p, 200, 1 / 60);
    p.setStill(false);
    // Live again: every other frame (which of the pair depends on the count so far).
    expect(run(p, 60, 1 / 60).draws).toBe(30);
  });

  it("never touches a battle: every frame draws there, still or not", () => {
    const p = new FramePacer();
    p.setStill(true);
    expect(run(p, 600, 1 / 60).draws).toBe(600);
    p.setMode("battle");
    expect(run(p, 600, 1 / 60).draws).toBe(600);
  });
});
