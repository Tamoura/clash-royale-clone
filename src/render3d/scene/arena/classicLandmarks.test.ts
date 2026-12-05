// The module's source is read from disk for the shape guard.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, BRIDGE_HALF_WIDTH, BRIDGE_XS, RIVER_HALF_WIDTH, canDeployTroopAt, inRiver, towerSpots } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS, lookForArena } from "../../arenaLooks";
import { ARENAS } from "../../../meta/arenas";
import { CLASSIC_LANDMARKS, EMBLEM_CONTRAST, EMBLEM_R, EMBLEM_Z, buildClassicEmblem, emblemTones } from "./classicLandmarks";
import {
  LANDMARK_HALF_X,
  LANDMARK_HALF_Z,
  LANDMARK_TRIANGLE_BUDGET,
  LEAP_REACH,
  buildGoldenLandmark,
  buildLandmark,
  landmarkHeightLimit,
  landmarkLeap,
  type BuiltLandmark,
} from "./landmarks";

/** S06, Classic: every Classic place has its own landmark, a centrepiece in the river and its floor emblem. */

const CLASSIC = Object.values(LOOKS);
const glow = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c });
const built = new Map<string, BuiltLandmark>(CLASSIC.map((l) => [l.id, buildLandmark(l, glow)!]));

function vertsOf(meshes: Array<THREE.Mesh | null | undefined>): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const m of meshes) {
    if (!m) continue;
    const pos = m.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  }
  return out;
}
const centrepiece = (b: BuiltLandmark): THREE.Vector3[] => vertsOf([b.solid, b.glow]);
const triangles = (m: THREE.Mesh | null | undefined): number => (m ? m.geometry.getAttribute("position").count / 3 : 0);

describe("one landmark per Classic place", () => {
  it("every Classic look has exactly one, each its own, and every arena on the Classic trail shows one", () => {
    expect(Object.keys(CLASSIC_LANDMARKS).sort()).toEqual(Object.keys(LOOKS).sort());
    const ids = CLASSIC.map((l) => built.get(l.id)!.id);
    expect(new Set(ids).size).toBe(CLASSIC.length);
    const trail = new Set<string | undefined>(ARENAS.map((a) => CLASSIC_LANDMARKS[lookForArena(a.id, false).id]?.id));
    expect(trail.has(undefined)).toBe(false);
    expect(trail.size).toBe(ARENAS.length);
  });

  it("the Golden Age keeps its own: no Classic centrepiece or emblem there, none of its landmarks here", () => {
    for (const l of Object.values(ISLAMIC_LOOKS)) {
      expect(buildClassicEmblem(l)).toBeNull();
      expect(buildLandmark(l, glow)!.emblem ?? null).toBeNull();
    }
    for (const l of CLASSIC) expect(buildGoldenLandmark(l, glow)).toBeNull();
    const golden = new Set(Object.values(ISLAMIC_LOOKS).map((l) => buildLandmark(l, glow)!.id));
    for (const b of built.values()) expect(golden.has(b.id)).toBe(false);
  });

  it.each(CLASSIC.map((l) => [l.id] as const))("%s: a lit centrepiece (a glow mesh with lamps) and an emblem, each tagged", (id) => {
    const b = built.get(id)!;
    expect(b.solid.userData.landmark).toBe(b.id);
    expect(b.emblem!.userData.emblem).toBe(b.id);
    if (b.glow) expect(b.lamps.length).toBeGreaterThan(0);
  });
});

describe("the centrepiece: in the river, out of every lane and drop zone, never over a troop", () => {
  it.each(CLASSIC.map((l) => [l.id] as const))("%s keeps the river rules", (id) => {
    for (const v of centrepiece(built.get(id)!)) {
      const ax = v.x + ARENA_WIDTH / 2;
      const ay = v.z + ARENA_HEIGHT / 2;
      const at = `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
      expect(Math.abs(v.x), at).toBeLessThanOrEqual(LANDMARK_HALF_X + 1e-6);
      expect(Math.abs(v.z), at).toBeLessThanOrEqual(LANDMARK_HALF_Z + 1e-6);
      expect(inRiver(ay), at).toBe(true);
      for (const side of ["player", "enemy"] as const) expect(canDeployTroopAt(side, ax, ay, { left: true, right: true })).toBe(false);
      for (const bx of BRIDGE_XS) expect(Math.abs(ax - bx)).toBeGreaterThan(BRIDGE_HALF_WIDTH + 1.2);
      // Under the lowest flyer and under the sight line to a troop on either bank.
      expect(v.y, at).toBeLessThanOrEqual(landmarkHeightLimit(v.z) + 1e-6);
      expect(v.y).toBeGreaterThan(-0.2);
    }
    expect(built.get(id)!.solid.castShadow).toBe(false);
  });

  it.each(CLASSIC.map((l) => [l.id] as const))("%s: a river jumper leaps it, never walks through it", (id) => {
    const verts = centrepiece(built.get(id)!);
    for (let tx = -LANDMARK_HALF_X - 1.2; tx <= LANDMARK_HALF_X + 1.2; tx += 0.1) {
      for (let tz = -2.4; tz <= 2.4; tz += 0.1) {
        let under = 0;
        for (const v of verts) if (Math.hypot(v.x - tx, v.z - tz) <= LEAP_REACH && v.y > under) under = v.y;
        expect(landmarkLeap(tx, tz, LOOKS[id]), `(${tx.toFixed(1)}, ${tz.toFixed(1)})`).toBeGreaterThanOrEqual(under);
      }
    }
    // On the bridges and the banks it keeps to the ground.
    for (const bx of BRIDGE_XS) for (let z = -3; z <= 3; z += 0.25) expect(landmarkLeap(bx - ARENA_WIDTH / 2, z, LOOKS[id])).toBe(0);
  });

  it.each(CLASSIC.map((l) => [l.id] as const))("%s: within its triangle budget, one draw (two with lamps)", (id) => {
    const b = built.get(id)!;
    const tris = triangles(b.solid) + triangles(b.glow);
    expect(tris).toBeGreaterThan(150);
    expect(tris).toBeLessThanOrEqual(LANDMARK_TRIANGLE_BUDGET);
    expect([b.solid, b.glow].filter(Boolean).length).toBeLessThanOrEqual(2);
  });
});

describe("the floor emblem: a quiet inlay in the middle of each half", () => {
  it.each(CLASSIC.map((l) => [l.id] as const))("%s: flat on the floor, twice, upright for the host, clear of towers, lanes and the river", (id) => {
    const b = built.get(id)!;
    const verts = vertsOf([b.emblem]);
    expect(verts.length).toBeGreaterThan(0);
    let far = 0;
    let near = 0;
    for (const v of verts) {
      const at = `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
      // Flat: just over the floor (the slab's top is y = 0), never over a troop's feet.
      expect(v.y, at).toBeGreaterThan(0.005);
      expect(v.y, at).toBeLessThan(0.025);
      const cz = v.z < 0 ? -EMBLEM_Z : EMBLEM_Z;
      if (v.z < 0) far++;
      else near++;
      expect(Math.hypot(v.x, v.z - cz), at).toBeLessThanOrEqual(EMBLEM_R + 1e-6);
      const ax = v.x + ARENA_WIDTH / 2;
      const ay = v.z + ARENA_HEIGHT / 2;
      // On open court: out of the river and its banks, off both lanes, far from every tower.
      expect(Math.abs(ay - ARENA_HEIGHT / 2)).toBeGreaterThan(RIVER_HALF_WIDTH + 1.2);
      for (const bx of BRIDGE_XS) expect(Math.abs(ax - bx)).toBeGreaterThan(2.5);
      for (const side of ["player", "enemy"] as const) for (const t of towerSpots(side)) expect(Math.hypot(ax - t.x, ay - t.y), at).toBeGreaterThan(3.2);
    }
    expect(far).toBe(near);
    // It costs no draw of its own (build.ts joins it to the scenery's mesh) and few triangles.
    expect(triangles(b.emblem)).toBeLessThanOrEqual(900);
    expect(b.emblem!.castShadow).toBe(false);
  });

  it.each(CLASSIC.map((l) => [l.id] as const))("%s: its tones sit close to the floor's own colour, the details a step further", (id) => {
    const look = LOOKS[id];
    const floor = new THREE.Color(look.floor.a).lerp(new THREE.Color(look.floor.b), 0.5);
    const { main, accent } = emblemTones(look);
    const d = (c: number): number => {
      const x = new THREE.Color(c);
      return Math.hypot(x.r - floor.r, x.g - floor.g, x.b - floor.b);
    };
    // Visible (not the floor itself), calm (never a bright target), the details stronger.
    expect(d(main)).toBeGreaterThan(0.05);
    expect(d(main)).toBeLessThan(EMBLEM_CONTRAST * 1.8);
    expect(d(accent)).toBeGreaterThan(d(main));
  });
});

describe("owner rules: shapes and words", () => {
  it("draws no part ring, cut circle, hole or arc: every round shape is whole", () => {
    for (const file of ["./classicLandmarks.ts", "./landmarkKit.ts"]) {
      const src = readFileSync(new URL(file, import.meta.url), "utf8") as string;
      for (const m of src.matchAll(/TorusGeometry\(([^)]*)\)/g)) expect(m[1].split(",").length, m[0]).toBeLessThanOrEqual(4);
      expect(src).not.toMatch(/RingGeometry|CircleGeometry|ExtrudeGeometry|LatheGeometry|\.holes|absarc|absellipse|\.arc\(|\.ellipse\(/);
      for (const m of src.matchAll(/(?:Sphere|Cylinder)Geometry\(([^)]*)\)/g)) {
        const args = m[1].split(",").map((a) => a.trim());
        // A sphere is whole, or a dome or a bowl (a half, cut level); a cylinder is whole round.
        if (m[0].startsWith("Sphere") && args.length > 3) expect(args.slice(3, 5), m[0]).toEqual(["0", "Math.PI * 2"]);
        if (m[0].startsWith("Cylinder")) expect(args.length, m[0]).toBeLessThanOrEqual(5);
      }
    }
  });

  it("names nothing of worship, no star or moon, no writing", () => {
    for (const spec of Object.values(CLASSIC_LANDMARKS)) {
      expect(`${spec.id} ${spec.what} ${spec.emblemWhat}`).not.toMatch(/mosque|minaret|shrine|tomb|crescent|\bstar|moon|temple|church|chapel|cross|prayer|holy|sacred|angel|writing|letter|word/i);
    }
  });
});
