import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { toon } from "../../characters3d";
import { LOOK } from "../common";
import { EMBLEM_CONTRAST, MEDALLION_BEADS, makeRosetteEmblem, rosetteShapes } from "./build";

/** The crescent this replaced: 97 outline points, one mesh of 95 triangles, 1.55 across its disc. */
const CRESCENT_TRIANGLES = 95;
const CRESCENT_RADIUS = 1.55;

const meshes = (g: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

/** An outline's corners, without the closing repeat of the first. */
const corners = (pts: THREE.Vector2[]): THREE.Vector2[] => (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-9 ? pts.slice(0, -1) : pts);

/** How far each corner of an outline lies from the outline's own centre. */
const radii = (all: THREE.Vector2[]): number[] => {
  const pts = corners(all);
  const c = pts.reduce((a, p) => a.add(p), new THREE.Vector2()).divideScalar(pts.length);
  return pts.map((p) => p.distanceTo(c));
};

describe("Golden Age floor emblem: a round medallion, not a crescent and not a star", () => {
  it("is one flat mesh with one material, so it still merges into the static batch", () => {
    const m = meshes(makeRosetteEmblem(8.5));
    expect(m).toHaveLength(1);
    expect(Array.isArray(m[0].material)).toBe(false);
    expect(m[0].receiveShadow).toBe(true);
    expect(m[0].rotation.x).toBeCloseTo(-Math.PI / 2);
    expect(m[0].position.toArray()).toEqual([0, 0.03, 8.5]);
  });

  it("costs about what the crescent did (a few triangles more), at the same size", () => {
    const geo = meshes(makeRosetteEmblem(0))[0].geometry;
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    expect(tris).toBeLessThanOrEqual(CRESCENT_TRIANGLES + 30);
    geo.computeBoundingSphere();
    expect(geo.boundingSphere!.radius).toBeCloseTo(CRESCENT_RADIUS, 2);
  });

  it("keeps the inlay colour: the floor plaster a quarter of the way to the look's emblem gold", () => {
    const want = new THREE.Color(LOOK.islamic?.plaster ?? "#efe7cf").lerp(new THREE.Color(LOOK.islamic?.emblem ?? 0xe8b948), EMBLEM_CONTRAST);
    const mat = meshes(makeRosetteEmblem(0))[0].material as THREE.MeshToonMaterial;
    // The same toon() material the crescent used (it lifts saturation a little).
    expect(mat.color.getHex()).toBe(toon(want.getHex()).color.getHex());
  });

  it("is made only of round pieces: a heart, an inner ring, ten beads and a rim, with no point anywhere", () => {
    const shapes = rosetteShapes();
    const rings = shapes.filter((s) => s.holes.length === 1);
    const discs = shapes.filter((s) => s.holes.length === 0);
    expect(rings).toHaveLength(2);
    expect(discs).toHaveLength(1 + MEDALLION_BEADS);
    // Every outline and every hole keeps one distance from its centre all the
    // way round (a star's corners step in and out: this one's never do).
    for (const s of shapes) {
      for (const outline of [s.getPoints(), ...s.holes.map((h) => h.getPoints())]) {
        const r = radii(outline);
        expect(Math.min(...r) / Math.max(...r)).toBeGreaterThan(0.98);
      }
    }
    // The ten beads stand evenly round one ring, one on the board's long axis
    // (at a King), so both players see the same medallion.
    const centres = discs.map((d) => {
      const p = corners(d.getPoints());
      return p.reduce((a, q) => a.add(q), new THREE.Vector2()).divideScalar(p.length);
    });
    const beads = centres.filter((c) => c.length() > 0.1);
    expect(beads).toHaveLength(MEDALLION_BEADS);
    const far = beads.map((c) => c.length());
    expect(Math.max(...far) - Math.min(...far)).toBeLessThan(1e-6);
    expect(beads.some((c) => Math.abs(c.x) < 1e-6 && c.y > 0)).toBe(true);
  });
});
