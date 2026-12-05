// The landmark module's source is read from disk for the shape guard.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, BRIDGE_HALF_WIDTH, BRIDGE_XS, canDeployTroopAt, inRiver, towerSpots } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS, lookForArena } from "../../arenaLooks";
import { ARENAS } from "../../../meta/arenas";
import {
  GOLDEN_LANDMARKS,
  LANDMARK_HALF_X,
  LANDMARK_HALF_Z,
  LANDMARK_MAX_Y,
  LANDMARK_TRIANGLE_BUDGET,
  SIGHT_SLOPE,
  LEAP_REACH,
  buildGoldenLandmark,
  landmarkHeightLimit,
  landmarkLeap,
  type BuiltLandmark,
} from "./landmarks";
import { CAM_HOME } from "../common";

/** S06: one landmark per Golden Age arena look, where every screen shows it and nothing hides. */

const GOLDEN = Object.values(ISLAMIC_LOOKS);
const glow = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c });
const built = new Map<string, BuiltLandmark>(GOLDEN.map((l) => [l.id, buildGoldenLandmark(l, glow)!]));

/** Every vertex of a landmark, world units (host view). */
function vertices(b: BuiltLandmark): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const m of [b.solid, b.glow]) {
    if (!m) continue;
    const pos = m.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  }
  return out;
}
const triangles = (b: BuiltLandmark): number =>
  [b.solid, b.glow].reduce((n, m) => n + (m ? m.geometry.getAttribute("position").count / 3 : 0), 0);

describe("one landmark per Golden Age arena look", () => {
  it("every Golden look has exactly one, each its own, and no Classic look has any", () => {
    expect(Object.keys(GOLDEN_LANDMARKS).sort()).toEqual(Object.keys(ISLAMIC_LOOKS).sort());
    const ids = GOLDEN.map((l) => built.get(l.id)!.id);
    expect(new Set(ids).size).toBe(GOLDEN.length);
    for (const l of Object.values(LOOKS)) expect(buildGoldenLandmark(l, glow)).toBeNull();
    // Every arena on the Golden Trophy Trail stages a look with its landmark.
    const trail = new Set<string | undefined>(ARENAS.map((a) => GOLDEN_LANDMARKS[lookForArena(a.id, true).id]?.id));
    expect(trail.has(undefined)).toBe(false);
    expect(trail.size).toBe(ARENAS.length);
  });

  it.each(GOLDEN.map((l) => [l.id] as const))("%s: one lit mesh (and one glow mesh with lamps), tagged with its landmark", (id) => {
    const b = built.get(id)!;
    expect(b.solid.userData.landmark).toBe(b.id);
    expect(b.solid.name).toBe(`landmark-${b.id}`);
    if (b.glow) {
      expect(b.lamps.length).toBeGreaterThan(0);
      expect(b.glow.userData.landmark).toBe(b.id);
      expect((b.glow.material as THREE.MeshBasicMaterial).vertexColors).toBe(true);
    } else {
      expect(b.lamps).toEqual([]);
    }
  });
});

describe("landmarks sit outside the lanes and the drop zones", () => {
  it.each(GOLDEN.map((l) => [l.id] as const))("%s: in the canal between the bridges, where no troop is ever dropped or walks", (id) => {
    for (const v of vertices(built.get(id)!)) {
      // World → arena tiles (scene/common.ts toWorld).
      const ax = v.x + ARENA_WIDTH / 2;
      const ay = v.z + ARENA_HEIGHT / 2;
      expect(Math.abs(v.x)).toBeLessThanOrEqual(LANDMARK_HALF_X + 1e-6);
      expect(Math.abs(v.z)).toBeLessThanOrEqual(LANDMARK_HALF_Z + 1e-6);
      expect(inRiver(ay), `(${v.x.toFixed(2)}, ${v.z.toFixed(2)})`).toBe(true);
      // Never a drop zone for either side, even with both lanes opened by fallen towers.
      for (const side of ["player", "enemy"] as const) {
        expect(canDeployTroopAt(side, ax, ay, { left: true, right: true })).toBe(false);
      }
      // Clear of both bridges and the lanes that run onto them, by more than a tile.
      for (const bx of BRIDGE_XS) expect(Math.abs(ax - bx)).toBeGreaterThan(BRIDGE_HALF_WIDTH + 1.2);
      // Nowhere near a tower.
      for (const side of ["player", "enemy"] as const) {
        for (const t of towerSpots(side)) expect(Math.hypot(ax - t.x, ay - t.y)).toBeGreaterThan(5);
      }
    }
  });
});

describe("landmarks never cover a troop", () => {
  it("the height limit follows the battle camera's sight line", () => {
    expect(SIGHT_SLOPE).toBeCloseTo(CAM_HOME.y / CAM_HOME.z, 6);
    expect(landmarkHeightLimit(0)).toBe(LANDMARK_MAX_Y);
    // At the bank (|z| = 1) a troop's feet show over anything under the limit.
    expect(landmarkHeightLimit(1)).toBeLessThan(0);
    expect(landmarkHeightLimit(-0.6)).toBeCloseTo(landmarkHeightLimit(0.6), 9);
  });

  it.each(GOLDEN.map((l) => [l.id] as const))("%s: under every flyer and under the sight line to a troop on either bank", (id) => {
    const b = built.get(id)!;
    for (const v of vertices(b)) {
      expect(v.y, `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`).toBeLessThanOrEqual(landmarkHeightLimit(v.z) + 1e-6);
      expect(v.y).toBeGreaterThan(-0.2);
    }
    // Low and level: it casts no shadow (the water takes none) and stands on the canal.
    expect(b.solid.castShadow).toBe(false);
  });

  it("the lowest flyer hovers above every landmark", () => {
    // characters3d.ts: the lowest hover is the bats' 0.85.
    expect(LANDMARK_MAX_Y).toBeLessThan(0.85);
  });
});

describe("a river jumper leaps the island, never walks through it", () => {
  it.each(GOLDEN.map((l) => [l.id] as const))("%s: wherever a jumper's body is over the island, its feet are above every part under it", (id) => {
    const look = ISLAMIC_LOOKS[id];
    const verts = vertices(built.get(id)!);
    for (let tx = -LANDMARK_HALF_X - 1.2; tx <= LANDMARK_HALF_X + 1.2; tx += 0.1) {
      for (let tz = -2.4; tz <= 2.4; tz += 0.1) {
        let under = 0;
        for (const v of verts) if (Math.hypot(v.x - tx, v.z - tz) <= LEAP_REACH && v.y > under) under = v.y;
        expect(landmarkLeap(tx, tz, look), `(${tx.toFixed(1)}, ${tz.toFixed(1)})`).toBeGreaterThanOrEqual(under);
      }
    }
  });

  it("stays on the ground on the bridges and on the banks (Classic's islands: classicLandmarks.test.ts)", () => {
    const look = ISLAMIC_LOOKS.courtyard;
    for (const bx of BRIDGE_XS) for (let z = -3; z <= 3; z += 0.25) expect(landmarkLeap(bx - ARENA_WIDTH / 2, z, look)).toBe(0);
    for (let x = -9; x <= 9; x += 0.5) {
      expect(landmarkLeap(x, 2.3, look)).toBe(0);
      expect(landmarkLeap(x, -2.3, look)).toBe(0);
    }
    // Over the island's middle it rides above everything a landmark may hold.
    expect(landmarkLeap(0, 0, look)).toBeGreaterThan(LANDMARK_MAX_Y);
  });
});

describe("landmark speed", () => {
  it.each(GOLDEN.map((l) => [l.id] as const))("%s stays within its triangle budget and at most two draws", (id) => {
    const b = built.get(id)!;
    expect(triangles(b)).toBeGreaterThan(150);
    expect(triangles(b)).toBeLessThanOrEqual(LANDMARK_TRIANGLE_BUDGET);
    expect([b.solid, b.glow].filter(Boolean).length).toBeLessThanOrEqual(2);
  });

  it("never moves: nothing in the landmark modules animates (both editions)", () => {
    for (const file of ["./landmarks.ts", "./landmarkKit.ts", "./classicLandmarks.ts"]) {
      const src = readFileSync(new URL(file, import.meta.url), "utf8") as string;
      expect(src, file).not.toMatch(/uTime|update\(|requestAnimationFrame|performance\.now|Date\.now/);
    }
  });
});

describe("landmark shapes (owner rules)", () => {
  it("draws no part ring or cut circle (a crescent cannot come in by any route)", () => {
    const src = ["./landmarks.ts", "./landmarkKit.ts"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8") as string).join("\n");
    // Every torus is a whole ring (four arguments, no arc), and no ring or circle shapes at all.
    for (const m of src.matchAll(/TorusGeometry\(([^)]*)\)/g)) expect(m[1].split(",").length, m[0]).toBeLessThanOrEqual(4);
    expect(src).not.toMatch(/RingGeometry|CircleGeometry|ShapeGeometry|ExtrudeGeometry|LatheGeometry/);
    // Spheres and cylinders are whole round, or a bowl's lower half.
    for (const m of src.matchAll(/(?:Sphere|Cylinder)Geometry\(([^)]*)\)/g)) {
      const args = m[1].split(",").map((a) => a.trim());
      if (m[0].startsWith("Sphere") && args.length > 3) expect(args.slice(3)).toEqual(["0", "Math.PI * 2", "Math.PI / 2", "Math.PI / 2"]);
      if (m[0].startsWith("Cylinder")) expect(args.length, m[0]).toBeLessThanOrEqual(5);
    }
  });

  it("names nothing of worship, no tower and no sign", () => {
    for (const { id, what } of Object.values(GOLDEN_LANDMARKS)) {
      expect(`${id} ${what}`).not.toMatch(/mosque|minaret|shrine|tomb|dome|crescent|star|moon|temple|church|prayer|holy|sacred|tower|writing|letter|word/i);
    }
  });
});
