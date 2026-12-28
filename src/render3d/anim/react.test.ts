import { describe, expect, it } from "vitest";
import { LUNGE_BACK, LUNGE_MAX, LUNGE_OUT, REEL_TIME, newReelPose, newStrikePose, reelPose, reelPower, strikePose } from "./react";

const STYLES = ["chop", "thrust", "spin", "shoot", "cast", "slam"] as const;
const WEIGHTS = ["light", "medium", "heavy"] as const;

describe("a body strikes", () => {
  it("gathers back before a melee blow, then lunges through it and comes home", () => {
    const p = newStrikePose();
    for (const w of WEIGHTS) {
      strikePose(1, Infinity, "chop", w, 1, p);
      expect(p.fwd, w).toBeLessThan(0);
      expect(p.nod, w).toBeLessThan(0);
      strikePose(0, LUNGE_OUT, "chop", w, 1, p);
      expect(p.fwd, w).toBeGreaterThan(0.25);
      expect(p.nod, w).toBeGreaterThan(0.1);
      strikePose(0, LUNGE_OUT + LUNGE_BACK, "chop", w, 1, p);
      expect(p.fwd, w).toBeCloseTo(0, 6);
    }
  });

  it("a shot kicks the body back; a spell rocks it forward", () => {
    const p = newStrikePose();
    expect(strikePose(0, 0, "shoot", "medium", 1, p).fwd).toBeLessThan(-0.1);
    expect(strikePose(0, 0, "cast", "medium", 1, p).fwd).toBeGreaterThan(0);
  });

  it("never carries a body far from the spot the battle says, and never squashes it past comic", () => {
    const p = newStrikePose();
    for (const s of STYLES) for (const w of WEIGHTS) {
      for (let k = 0; k <= 1; k += 0.1) for (const since of [Infinity, 0, 0.03, 0.07, 0.15, 0.3]) {
        strikePose(k, since, s, w, 1, p);
        expect(Math.abs(p.fwd)).toBeLessThanOrEqual(LUNGE_MAX);
        expect(p.sy).toBeGreaterThan(0.8);
        expect(p.sy).toBeLessThan(1.15);
        expect(p.up).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("holds still when told to (a stun)", () => {
    expect(strikePose(1, 0, "slam", "heavy", 0, newStrikePose())).toEqual(newStrikePose());
  });
});

describe("a body is struck", () => {
  it("squashes, leans away and is home again in under a third of a second", () => {
    const p = newReelPose();
    reelPose(REEL_TIME * 0.14, 1, "medium", p);
    expect(p.sy).toBeLessThan(0.8);
    expect(p.lean).toBeGreaterThan(0.2);
    expect(p.push).toBeGreaterThan(0.1);
    expect(reelPose(REEL_TIME, 1, "medium", p)).toEqual(newReelPose());
    expect(REEL_TIME).toBeLessThan(0.34);
  });

  it("a light troop is thrown more than a heavy one, and only light ones really hop", () => {
    const l = reelPose(0.08, 1, "light", newReelPose());
    const h = reelPose(0.08, 1, "heavy", newReelPose());
    expect(l.push).toBeGreaterThan(h.push);
    expect(l.lean).toBeGreaterThan(h.lean);
    expect(l.up).toBeGreaterThan(0.1);
    expect(h.up).toBe(0);
  });

  it("a scratch on a giant barely moves it; a blow of a third of its health throws it in full", () => {
    expect(reelPower(40, 4000)).toBeLessThan(0.4);
    expect(reelPower(300, 900)).toBeCloseTo(1);
    expect(reelPower(5000, 100)).toBe(1);
  });
});
