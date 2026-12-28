import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { KEEP_PARTS, PART, restPoses } from "./towerCraft";
import { ROOF_TILT, TowerMotion, writeTilt } from "./towerMotion";

const PIVOTS = ((): THREE.Vector3[] => {
  const p = Array.from({ length: KEEP_PARTS }, () => new THREE.Vector3(0, 0.7, 0));
  p[PART.capFL].set(-0.84, 2.6, 0.84);
  p[PART.capFR].set(0.84, 2.6, 0.84);
  p[PART.capBL].set(-0.84, 2.6, -0.84);
  p[PART.capBR].set(0.84, 2.6, -0.84);
  p[PART.banner].set(0, 2.4, 1.04);
  return p;
})();

const matrix = (pose: Float32Array, part: number): THREE.Matrix4 => new THREE.Matrix4().fromArray(pose, part * 16);
/** Where a roof's tip (0.9 over its hinge) sits now, from its hinge. */
const tip = (pose: Float32Array, part: number): THREE.Vector3 => {
  const p = PIVOTS[part];
  return new THREE.Vector3(p.x, p.y + 0.9, p.z).applyMatrix4(matrix(pose, part)).sub(p);
};
const make = (): { pose: Float32Array; m: TowerMotion } => {
  const pose = restPoses();
  return { pose, m: new TowerMotion(pose, PIVOTS, 1) };
};
const run = (m: TowerMotion, seconds: number, still = false, fps = 60): void => {
  for (let i = 0; i < Math.round(seconds * fps); i++) m.update(1 / fps, still);
};

describe("a tower's springs", () => {
  it("writes the matrix three.js would: a tilt about a level axis, a turn, a scale, about a hinge", () => {
    const m = new Float32Array(16);
    const [dx, dz] = [0.6, 0.8];
    writeTilt(m, 0, 0.7, dx, dz, 0.4, 1.2, 0.8, 1, 2, 3, 0.1, 0.2, 0.3);
    const want = new THREE.Matrix4()
      .makeTranslation(1.1, 2.2, 3.3)
      .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(dz, 0, -dx), 0.7))
      .multiply(new THREE.Matrix4().makeRotationY(0.4))
      .multiply(new THREE.Matrix4().makeScale(1.2, 0.8, 1.2))
      .multiply(new THREE.Matrix4().makeTranslation(-1, -2, -3));
    want.elements.forEach((v, i) => expect(m[i], `element ${i}`).toBeCloseTo(v, 5));
  });

  it("a blow jolts the roof nearest it away from the attacker, the far ones less, and all settle again", () => {
    const { pose, m } = make();
    run(m, 0.1);
    // Struck from the front right.
    m.hit(Math.SQRT1_2, Math.SQRT1_2, 1);
    run(m, 0.05);
    const near = tip(pose, PART.capFR);
    const far = tip(pose, PART.capBL);
    expect(near.x).toBeLessThan(-0.03);
    expect(near.z).toBeLessThan(-0.03);
    expect(Math.hypot(near.x, near.z)).toBeGreaterThan(2 * Math.hypot(far.x, far.z));
    // A jolt, not a wreck: under a fifth of a tile at the tip.
    expect(Math.hypot(near.x, near.z)).toBeLessThan(0.42);
    run(m, 0.9);
    expect(tip(pose, PART.capFR).x).toBeCloseTo(0, 2); // the roof within a second
    run(m, 2.5);
    expect(m.busy).toBe(false); // the banner a little later
  });

  it("many blows a second never build into a bigger shake", () => {
    const { pose, m } = make();
    let most = 0;
    for (let i = 0; i < 180; i++) {
      if (i % 4 === 0) m.hit(0, 1, 1);
      m.update(1 / 60, false);
      for (const part of [PART.capFL, PART.capFR]) most = Math.max(most, Math.hypot(tip(pose, part).x, tip(pose, part).z));
      expect(pose.every((v) => Number.isFinite(v))).toBe(true);
    }
    expect(most).toBeLessThan(0.42);
  });

  it("each stage tips the roofs further outward, and they stay tipped", () => {
    const { pose, m } = make();
    let was = 0;
    for (let stage = 1; stage < ROOF_TILT.length; stage++) {
      m.setStage(stage);
      run(m, 1.5);
      const sum = [0, 1, 2, 3].reduce((a, i) => a + m.roofTilt(i), 0);
      expect(sum).toBeGreaterThan(was + 0.1);
      was = sum;
      const fl = tip(pose, PART.capFL);
      expect(fl.x).toBeLessThan(-0.05); // out over its own corner
      expect(fl.z).toBeGreaterThan(0.05);
      // It never tips over the crew or off the tower.
      expect(m.roofTilt(0)).toBeLessThan(0.8);
    }
  });

  it("a tower that starts the battle hurt is already tipped on its first frame", () => {
    const { m } = make();
    m.setStage(2, true);
    m.update(1 / 60, false);
    expect(m.roofTilt(0)).toBeCloseTo(ROOF_TILT[2][0], 3);
  });

  it("reduced motion: nothing shakes or sways, a damaged roof simply sits tipped", () => {
    const { pose, m } = make();
    m.setStage(1);
    m.hit(1, 0, 1);
    m.update(1 / 60, true);
    const first = [...pose];
    expect(m.roofTilt(0)).toBeCloseTo(ROOF_TILT[1][0], 6);
    m.hit(1, 0, 1);
    run(m, 0.5, true);
    expect([...pose]).toEqual(first);
  });

  it("the same motion at 30 and at 120 frames a second", () => {
    const a = make();
    const b = make();
    a.m.hit(1, 0, 1);
    b.m.hit(1, 0, 1);
    run(a.m, 0.2, false, 30);
    run(b.m, 0.2, false, 120);
    expect(tip(a.pose, PART.capFR).x).toBeCloseTo(tip(b.pose, PART.capFR).x, 3);
  });
});
