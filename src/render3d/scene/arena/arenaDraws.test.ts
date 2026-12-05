import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { toon } from "../../characters3d";
import { batchStatic } from "../../staticBatch";
import { batchGlow, fieldSlab, goldenBridgeDecks, joinSculpt, shareGoldenShadows, type DimGlow } from "./build";

/** S10: the arena's static pieces draw in as few calls as their looks allow. */

const glowMat = (list: DimGlow[], hex: number): THREE.MeshBasicMaterial => {
  const mat = new THREE.MeshBasicMaterial({ color: hex, fog: false });
  mat.toneMapped = false;
  list.push({ mat, base: new THREE.Color(hex) });
  return mat;
};
const box = (mat: THREE.Material, x = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
  m.position.x = x;
  return m;
};
const meshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

describe("the playfield slab", () => {
  it("draws in two groups: the floor paint on top, one stone for the sides", () => {
    const paint = new THREE.MeshToonMaterial();
    const stone = toon(0x8a6a3c);
    const slab = fieldSlab(paint, stone);
    const geo = slab.geometry;
    expect(geo.groups).toEqual([
      { start: 0, count: 6, materialIndex: 0 },
      { start: 6, count: 24, materialIndex: 1 },
    ]);
    expect(slab.material).toEqual([paint, stone]);
    // The first group is the top face: every corner faces up and sits on top.
    const idx = geo.getIndex()!;
    const nor = geo.getAttribute("normal");
    const pos = geo.getAttribute("position");
    for (let i = 0; i < 6; i++) {
      expect(nor.getY(idx.getX(i))).toBe(1);
      expect(pos.getY(idx.getX(i))).toBeCloseTo(0.2);
    }
    // The four sides, and no bottom (it is never seen).
    for (let i = 6; i < 30; i++) expect(nor.getY(idx.getX(i))).toBe(0);
    // The paint keeps its orientation: the top face's v is flipped, as before.
    const uv = geo.getAttribute("uv");
    const plain = new THREE.BoxGeometry(1, 1, 1).getAttribute("uv");
    for (let v = 8; v < 12; v++) expect(uv.getY(v)).toBe(1 - plain.getY(v));
  });
});

describe("Golden Age set: one shadow setting for its static props", () => {
  it("makes every loose lit prop a shadow receiver, leaving batch roots and unbatched parts alone", () => {
    const root = new THREE.Group();
    const caster = box(toon(0xc8a050));
    caster.castShadow = true;
    const plain = box(toon(0x806040), 1);
    const nested = new THREE.Group();
    nested.add(box(toon(0x806040), 2));
    const own = new THREE.Group();
    own.userData.batchRoot = true;
    const ownPart = box(toon(0x806040), 3);
    own.add(ownPart);
    const kept = box(toon(0x806040), 4);
    kept.userData.noBatch = true;
    const glow = box(new THREE.MeshBasicMaterial({ color: 0xffaa00 }), 5);
    root.add(caster, plain, nested, own, kept, glow);
    shareGoldenShadows(root);
    expect(caster.receiveShadow).toBe(true);
    expect(plain.receiveShadow).toBe(true);
    expect(nested.children[0].receiveShadow).toBe(true);
    expect(ownPart.receiveShadow).toBe(false);
    expect(kept.receiveShadow).toBe(false);
    expect(glow.receiveShadow).toBe(false);
    // Casters and non-casters now make two buckets, not four.
    const extra1 = box(toon(0x123456), 6);
    extra1.castShadow = true;
    const extra2 = box(toon(0x654321), 7);
    root.add(extra1, extra2);
    shareGoldenShadows(root);
    batchStatic(root, (o) => o.userData.noBatch === true || ((o as THREE.Mesh).isMesh === true && !((o as THREE.Mesh).material as THREE.MeshToonMaterial).isMeshToonMaterial), { tint: true });
    const lit = root.children.filter((c) => (c as THREE.Mesh).isMesh && ((c as THREE.Mesh).material as THREE.MeshToonMaterial).isMeshToonMaterial && !c.userData.noBatch);
    expect(lit.map((m) => `${m.castShadow}/${m.receiveShadow}`).sort()).toEqual(["false/true", "true/true"]);
  });
});

describe("lantern glow merges across colours", () => {
  it("draws every dimmable lantern colour of a batch root once, and the sky still dims it", () => {
    const glowMats: DimGlow[] = [];
    const root = new THREE.Group();
    const colours = [0xffc46b, 0x5ad7c8, 0xffe08a];
    colours.forEach((c, i) => root.add(box(glowMat(glowMats, c), i), box(glowMat(glowMats, c), i + 0.5)));
    // An end string: its own batch root, merged on its own.
    const end = new THREE.Group();
    end.userData.batchRoot = true;
    end.add(box(glowMat(glowMats, 0xffc46b), 8), box(glowMat(glowMats, 0x5ad7c8), 9));
    root.add(end);
    // Not dimmed by the sky (a bridge lantern's glass): left alone.
    const fixed = box(new THREE.MeshBasicMaterial({ color: 0xffb347 }), 10);
    // Already one draw: left alone.
    const kit = box(glowMat(glowMats, 0xffffff), 11);
    kit.userData.noBatch = true;
    root.add(fixed, kit);
    // The sky had dimmed them before the merge: the merge bakes the base colours.
    for (const g of glowMats) g.mat.color.multiplyScalar(0.3);

    batchGlow(root, glowMats);

    const merged = root.children.filter((c) => c.name === "batched") as THREE.Mesh[];
    expect(merged).toHaveLength(1);
    const endMerged = end.children.filter((c) => c.name === "batched");
    expect(end.children).toHaveLength(1);
    expect(endMerged).toHaveLength(1);
    expect(root.children).toContain(fixed);
    expect(root.children).toContain(kit);
    const mat = merged[0].material as THREE.MeshBasicMaterial;
    expect(mat.vertexColors).toBe(true);
    expect(mat.toneMapped).toBe(false);
    expect(mat.fog).toBe(false);
    // Each lantern keeps its own colour in the vertices (linear, as the material held it).
    const col = merged[0].geometry.getAttribute("color");
    const seen = new Set<string>();
    for (let i = 0; i < col.count; i++) seen.add(new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHexString());
    expect([...seen].sort()).toEqual(colours.map((c) => new THREE.Color(c).getHexString()).sort());
    // The sky drives the merged materials (white base) and no longer the merged-away ones.
    const drivers = glowMats.map((g) => g.mat);
    expect(drivers).toContain(mat);
    expect(drivers).toContain((endMerged[0] as THREE.Mesh).material);
    expect(drivers).toContain(kit.material);
    expect(glowMats).toHaveLength(3);
    for (const g of glowMats) if (g.mat !== kit.material) expect(g.base.getHex()).toBe(0xffffff);
    // Draws: two merged lantern meshes, the fixed glass and the kit.
    expect(meshes(root)).toHaveLength(4);
  });
});

describe("Golden bridge decks", () => {
  it("look the same from either end, so they can turn with the surround for the guest", () => {
    const decks = goldenBridgeDecks()!;
    const pos = decks.geometry.getAttribute("position");
    const col = decks.geometry.getAttribute("color");
    const key = (x: number, y: number, z: number, i: number): string =>
      `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}|${col.getX(i).toFixed(3)},${col.getY(i).toFixed(3)},${col.getZ(i).toFixed(3)}`;
    const here = new Set<string>();
    const turned = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      here.add(key(pos.getX(i) + 0, pos.getY(i), pos.getZ(i) + 0, i));
      turned.add(key(-pos.getX(i) + 0, pos.getY(i), -pos.getZ(i) + 0, i));
    }
    expect([...turned].filter((k) => !here.has(k))).toEqual([]);
  });

  it("join the galleries' mesh: one draw for both", () => {
    const host = new THREE.Mesh(goldenBridgeDecks()!.geometry.clone(), new THREE.MeshToonMaterial({ vertexColors: true }));
    const before = host.geometry.getAttribute("position").count;
    const decks = goldenBridgeDecks()!;
    const add = decks.geometry.getAttribute("position").count;
    expect(joinSculpt(host, decks)).toBe(true);
    expect(host.geometry.getAttribute("position").count).toBe(before + add);
    expect(host.geometry.getAttribute("color").count).toBe(before + add);
    expect(joinSculpt(undefined, goldenBridgeDecks()!)).toBe(false);
  });
});
