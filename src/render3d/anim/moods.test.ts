import { describe, expect, it } from "vitest";
import { MOOD_TIME, SHAKE_AT, STARE_TIME, moodPose, newMoodPose, type MoodKind } from "./moods";

const KINDS = ["soot", "jolt", "ice", "duck", "glee", "dizzy"] as const satisfies readonly MoodKind[];
const DT = 1 / 120;

/** One channel over a mood, sampled. */
function over(kind: MoodKind, held: boolean, move: boolean, pick: (p: ReturnType<typeof newMoodPose>) => number): number[] {
  const p = newMoodPose();
  const out: number[] = [];
  for (let t = 0; t < 3; t += DT) out.push(pick(moodPose(kind, t, held, move, p)));
  return out;
}
/** Times a second a channel swings back and forth (sign changes of what it does round its rest). */
function swings(v: number[]): number {
  let n = 0;
  for (let i = 1; i < v.length; i++) if (v[i] * v[i - 1] < 0) n++;
  return n / 2;
}

describe("the moods a spell leaves", () => {
  it("every one ends at rest, within two seconds or so", () => {
    const p = newMoodPose();
    for (const k of KINDS) {
      expect(MOOD_TIME[k], k).toBeLessThanOrEqual(2.2);
      moodPose(k, MOOD_TIME[k], false, true, p);
      expect(Math.abs(p.x) + Math.abs(p.up) + Math.abs(p.tilt) + Math.abs(p.headTurn) + p.soot + p.arms, k).toBeLessThan(0.02);
      expect(p.sy, k).toBeCloseTo(1, 1);
      expect(p.headTall, k).toBeCloseTo(1, 1);
      expect(Math.abs(Math.sin(p.turn / 2)), k).toBeLessThan(0.01); // a whole number of turns: it faces where it went
    }
  });

  it("its last frame is rest itself, whenever it comes: no troop is missing for a frame when a mood is over", () => {
    for (const k of KINDS) for (const t of [MOOD_TIME[k] + 0.001, 60, Infinity]) {
      expect(moodPose(k, t, false, true, newMoodPose()), `${k} ${t}`).toEqual(newMoodPose());
    }
  });

  it("never carries a body off its spot, nor squashes it out of shape", () => {
    const p = newMoodPose();
    for (const k of KINDS) for (const held of [false, true]) for (let t = 0; t < 3; t += DT) {
      moodPose(k, t, held, true, p);
      expect(Math.abs(p.x)).toBeLessThan(0.08);
      expect(p.up).toBeGreaterThanOrEqual(-0.001);
      expect(p.up).toBeLessThan(0.4);
      expect(p.sy).toBeGreaterThan(0.6);
      expect(p.sy).toBeLessThan(1.3);
    }
  });

  it("nothing blinks or shakes more than three times a second", () => {
    // The shake of a sooty head: under two wags in its half second.
    expect(swings(over("soot", false, true, (p) => p.headTurn)) / (MOOD_TIME.soot - SHAKE_AT)).toBeLessThanOrEqual(3);
    for (const k of KINDS) for (const held of [false, true]) {
      const p = newMoodPose();
      const at: number[] = [];
      let last: string | null = null;
      for (let t = 0; t < 4; t += DT) {
        const { eyes } = moodPose(k, t, held, true, p);
        if (eyes !== last) at.push(t);
        last = eyes;
      }
      // At most three pairs of changes (shut and open again) inside any second.
      for (const t of at) expect(at.filter((x) => x >= t && x < t + 1).length, `${k} ${held}`).toBeLessThanOrEqual(6);
    }
  });

  it("with less motion no hop, shake, spin or shiver is left; the soot, the eyes and the ice stay", () => {
    for (const k of KINDS) for (const held of [false, true]) {
      for (const pick of [(p: ReturnType<typeof newMoodPose>) => p.x, (p: ReturnType<typeof newMoodPose>) => p.up, (p: ReturnType<typeof newMoodPose>) => p.turn, (p: ReturnType<typeof newMoodPose>) => p.tilt, (p: ReturnType<typeof newMoodPose>) => p.headTurn]) {
        expect(over(k, held, false, pick).every((v) => v === 0), k).toBe(true);
      }
    }
    expect(moodPose("soot", 0.5, false, false, newMoodPose())).toMatchObject({ soot: 1, eyes: "sootShut" });
    expect(moodPose("ice", 0.2, true, false, newMoodPose()).eyes).toBe("left");
    expect(moodPose("dizzy", 0.2, false, false, newMoodPose()).eyes).toBe("swirl");
  });

  it("sooty, the body tells it too: it rocks back on its heels with its face up and its arms out, until the shake", () => {
    for (const move of [true, false]) {
      const p = moodPose("soot", 0.7, false, move, newMoodPose());
      expect(p.nod).toBeLessThan(-0.15); // back, so a face under a brim comes up to the camera
      expect(p.headUp).toBeGreaterThan(0.25);
      expect(p.arms).toBeGreaterThan(0.9);
    }
    expect(Math.abs(moodPose("soot", SHAKE_AT + 0.3, false, true, newMoodPose()).nod)).toBeLessThan(0.02);
  });

  it("a sooty stare is short, with one blink in it, and the ash stays on longer than the eyes", () => {
    for (const move of [true, false]) {
      const seen: (string | null)[] = [];
      for (let t = 0.01; t < MOOD_TIME.soot; t += DT) {
        const { eyes } = moodPose("soot", t, false, move, newMoodPose());
        if (eyes !== seen[seen.length - 1]) seen.push(eyes);
        if (t > STARE_TIME) expect(eyes).toBeNull();
      }
      expect(seen).toEqual(["soot", "sootShut", "soot", null]);
    }
    expect(STARE_TIME).toBeLessThanOrEqual(1);
    expect(moodPose("soot", STARE_TIME + 0.3, false, true, newMoodPose()).soot).toBe(1);
  });

  it("each is told apart by its eyes", () => {
    const seen = new Set<string>();
    for (const k of KINDS) seen.add(moodPose(k, k === "dizzy" ? 1 : 0.3, k === "jolt" || k === "ice", true, newMoodPose()).eyes!);
    expect(seen.size).toBe(KINDS.length);
  });

  it("nothing shows before it begins", () => {
    for (const k of KINDS) expect(moodPose(k, -0.1, false, true, newMoodPose())).toEqual(newMoodPose());
  });
});
