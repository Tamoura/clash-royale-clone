import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { linearLuminance } from "./decals";
import { BLOW_TINT, blowOf } from "../../impactfx";
import { SHOT_TAIL, type ShotKind } from "../../projectiles";
import { DECK, TOKEN_IDS, getCard, type CardId } from "../../../game/cards";
import { SHOT_HIT, strokeTint } from "./hits";
import { CLIP_CONTACT } from "../../cast/unit";
import { CLASSIC } from "../../cast/variants.classic";
import { GOLDEN } from "../../cast/variants.golden";
import { OPEN, RIBBON_CAP, RIBBON_POINTS, RibbonLayer, SWEEP_CAP, strokeWidth, sweepLife, type Sweep } from "./ribbons";

const blankSweep = (): Sweep => ({
  x: 0, y: 0, z: 0, fx: 0, fz: 1, ux: 1, uy: 0, uz: 0, reach: 1, a0: 1.5, a1: -1.2,
  width: 0.4, core: 0xfff1c4, side: 0xfff1c4, push: 1, lanes: 1, time: 0.12, lag: 0.07, skip: 0, birth: -1,
});

function layer(): RibbonLayer {
  const cam = new THREE.OrthographicCamera();
  cam.position.set(0, 30, 26);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return new RibbonLayer(() => cam);
}

describe("ribbons (swing arcs and shot tails)", () => {
  it("one mesh draws them all, and it is hidden when nothing is in the air", () => {
    const l = layer();
    l.flush(0);
    expect(l.mesh.visible).toBe(false);
    for (let i = 0; i < 5; i++) l.sweep({ ...blankSweep(), x: i }, 0);
    l.flush(0.1);
    expect(l.mesh.visible).toBe(true);
    expect(l.mesh.geometry.drawRange.count).toBe(5 * (RIBBON_POINTS - 1) * 6);
    l.reset();
    expect(l.mesh.visible).toBe(false);
    expect(l.sweeps).toBe(0);
  });

  it("a swing is gone in about a fifth of a second", () => {
    const l = layer();
    l.sweep(blankSweep(), 1);
    expect(sweepLife(blankSweep())).toBeLessThanOrEqual(0.25);
    l.flush(1 + sweepLife(blankSweep()) + 0.001);
    expect(l.sweeps).toBe(0);
    l.flush(1.5);
    expect(l.mesh.visible).toBe(false);
  });

  it("never grows: more swings than slots recycle the oldest, more strips than the cap are left out", () => {
    const l = layer();
    const n = (l.mesh.geometry.getAttribute("position").array as Float32Array).length;
    for (let i = 0; i < SWEEP_CAP + 9; i++) l.sweep({ ...blankSweep(), x: i }, i * 1e-3);
    expect(l.sweeps).toBe(SWEEP_CAP);
    const line = new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]);
    for (let i = 0; i < RIBBON_CAP * 2; i++) l.strip(line, 3, 0.3, 0xffffff, 0x3b82f6, 1, 0);
    l.flush(0.09);
    expect(l.mesh.geometry.drawRange.count).toBeLessThanOrEqual(RIBBON_CAP * (RIBBON_POINTS - 1) * 6);
    expect((l.mesh.geometry.getAttribute("position").array as Float32Array).length).toBe(n);
  });

  it("a stroke is thin and lopsided, with no cut-off end: a brush stroke, never a tusk and never a crescent", () => {
    expect(strokeWidth(0)).toBe(0);
    expect(strokeWidth(0.76)).toBeCloseTo(1);
    // The blade's end is a sliver, not a sawn-off pipe, and it narrows three times as fast as the tail.
    expect(strokeWidth(1)).toBeGreaterThan(0.1);
    expect(strokeWidth(1)).toBeLessThan(0.25);
    expect(strokeWidth(0.24)).toBeLessThan(strokeWidth(0.9));
    // A crescent is fat for its length: no swing is wider than a third of its reach.
    for (const id of ["knight", "mini-pekka", "pekka", "valkyrie", "hog-rider", "mega-knight", "skeletons"] as const) {
      const b = blowOf(id);
      expect(b.width / b.reach, id).toBeLessThan(0.36);
    }
  });

  it("the Golden Age's curved strokes keep a broad tail: no arc comes to a point at both ends", () => {
    for (const u of [0, 0.2, 0.5]) expect(strokeWidth(u, true)).toBe(1);
    expect(strokeWidth(1, true)).toBe(strokeWidth(1));
    // How wide the drawn strip is at its tail, against its widest place.
    const tail = (lanes: number): number => {
      const l = layer();
      l.sweep({ ...blankSweep(), lanes }, 0);
      l.flush(0.1);
      const p = l.mesh.geometry.getAttribute("position");
      const w = Array.from({ length: RIBBON_POINTS }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i * 2).distanceTo(new THREE.Vector3().fromBufferAttribute(p, i * 2 + 1)));
      return w[0] / Math.max(...w);
    };
    expect(tail(1)).toBeLessThan(0.05);
    expect(tail(OPEN)).toBeGreaterThan(0.9);
  });

  it("strokes and tails stay under the bloom threshold in both ends' colours", () => {
    for (const hex of [strokeTint("player"), strokeTint("enemy"), BLOW_TINT.heart, BLOW_TINT.pop]) expect(linearLuminance(hex)).toBeLessThan(0.92);
    for (const k of Object.keys(SHOT_TAIL) as ShotKind[]) {
      const [, pop, heart] = SHOT_HIT[k];
      expect(Math.max(linearLuminance(pop), linearLuminance(heart)), k).toBeLessThan(0.9);
      const [seconds, width, core] = SHOT_TAIL[k];
      expect(linearLuminance(core), k).toBeLessThan(0.92);
      // Wide enough to follow on a phone, gone with the hit.
      expect(width, k).toBeGreaterThanOrEqual(0.24);
      expect(seconds, k).toBeLessThanOrEqual(0.3);
    }
  });
});

describe("every melee card's blow", () => {
  it("has a shape and a weight, in both editions; bigger weapons reach further", () => {
    for (const golden of [false, true]) {
      for (const id of [...DECK, ...TOKEN_IDS] as CardId[]) {
        const card = getCard(id);
        if (card.kind !== "troop" || card.unit.attackRange > 1) continue;
        const b = blowOf(id, golden);
        expect(b.weight, id).toBeGreaterThanOrEqual(1);
        expect(b.width, id).toBeLessThan(b.reach);
      }
      expect(blowOf("pekka", golden).reach).toBeGreaterThan(blowOf("knight", golden).reach);
      expect(blowOf("pekka", golden).weight).toBe(4);
    }
    expect(blowOf("valkyrie").swing).toBe("spin");
    expect(blowOf("bats").kind).toBe("claw");
    // The Golden Age's foot soldiers thrust spears; Classic's skeletons poke with their small blades (moves.ts jab).
    for (const golden of [false, true]) expect(blowOf("skeletons", golden).swing).toBe("thrust");
  });

  it("lands on the frame the battle says: every melee clip's contact moment is measured, not guessed", () => {
    for (const roster of [CLASSIC, GOLDEN]) {
      for (const [id, v] of Object.entries(roster)) {
        const card = (DECK as readonly string[]).includes(id) ? getCard(id as CardId) : null;
        if (!v.attack || !card || card.kind !== "troop" || card.unit.attackRange > 1) continue;
        expect(CLIP_CONTACT[v.attack], `${id}: ${v.attack}`).toBeGreaterThan(0.2);
        expect(CLIP_CONTACT[v.attack], id).toBeLessThan(0.6);
      }
    }
  });
});
