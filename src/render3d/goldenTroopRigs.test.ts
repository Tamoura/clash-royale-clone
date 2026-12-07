import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { CARDS, type CardId } from "../game/cards";
import { isTeamPart } from "./teamColors";
import { LEAN_DEG } from "./cast/animate";

/**
 * The Golden Age's own creature and fallback rigs (characters3d.ts): no
 * crescent, star or sign on any troop (owner rule), and every creature that
 * stood pale on the sand courts wears its side in the top third of its body,
 * where the battle camera looks (S02, TOP-THIRD RULE in cast/rules.ts).
 * ARABIC is fixed when the theme module loads, so the edition gets a fresh
 * module graph.
 */
type Mod = typeof import("./characters3d");

async function golden(): Promise<Mod> {
  vi.resetModules();
  vi.doMock("./theme", async (orig) => ({ ...(await orig<typeof import("./theme")>()), ARABIC: true }));
  try {
    return await import("./characters3d");
  } finally {
    vi.doUnmock("./theme");
    vi.resetModules();
  }
}

const TROOPS = (Object.values(CARDS) as { id: CardId; kind: string }[]).filter((c) => c.kind === "troop" && c.id !== "champion").map((c) => c.id);

/** Visible body meshes of a rig (no ink hulls). */
function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name !== "outline" && m.visible) out.push(m);
  });
  return out;
}

describe("Golden Age troop rigs carry no crescent, star or sign", () => {
  it("no crescent (a disc with a hole), no eight-point star (two squares turned 45 degrees) and no such name", async () => {
    const m = await golden();
    for (const id of TROOPS) {
      const rig = m.buildTroop(id);
      const boxes: { w: number; h: number; p: THREE.Vector3; rz: number; id: string }[] = [];
      for (const mesh of meshes(rig.group)) {
        const name = String(mesh.userData.part ?? mesh.name);
        expect(/crescent|girih|star/i.test(name), `${id}: ${name}`).toBe(false);
        const geo = mesh.geometry as THREE.BufferGeometry & { parameters?: Record<string, unknown> };
        if (geo.type === "ExtrudeGeometry" || geo.type === "ShapeGeometry") {
          const shapes = ([] as THREE.Shape[]).concat((geo.parameters?.shapes as THREE.Shape | THREE.Shape[]) ?? []);
          expect(shapes.some((s) => s.holes.length > 0), `${id}: a shape with a hole`).toBe(false);
        }
        if (geo.type === "BoxGeometry") {
          const { width, height } = geo.parameters as { width: number; height: number };
          boxes.push({ w: width * mesh.scale.x, h: height * mesh.scale.y, p: mesh.getWorldPosition(new THREE.Vector3()), rz: mesh.rotation.z, id: name });
        }
      }
      for (const a of boxes) {
        for (const b of boxes) {
          if (a === b || Math.abs(a.w - a.h) > 1e-6 || Math.abs(a.w - b.w) > 1e-6 || Math.abs(b.w - b.h) > 1e-6 || a.p.distanceTo(b.p) > 1e-3) continue;
          const turn = Math.abs(((a.rz - b.rz) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
          expect(Math.abs(turn - Math.PI / 4) < 0.05, `${id}: two squares turned 45 degrees (${a.id}, ${b.id})`).toBe(false);
        }
      }
    }
  });
});

/**
 * Projected area (rig units squared, before the field scale) of a rig's team
 * parts in the top third of its body, seen from the battle camera from the
 * front or from behind (35 degrees above level, the lean included), on the
 * camera's half of the body.
 */
function topThirdTeam(root: THREE.Object3D, from: "front" | "back", held: THREE.Object3D[] = []): number {
  const all = meshes(root);
  // The body's box: what a troop holds out (`held`: its arms, with a musket or lance) does not move its middle.
  const inHand = new Set<THREE.Object3D>();
  for (const h of held) h.traverse((o) => void inHand.add(o));
  const box = new THREE.Box3();
  for (const m of all) if (!inHand.has(m)) box.expandByObject(m);
  const minY = box.min.y + ((box.max.y - box.min.y) * 2) / 3;
  const cz = (box.min.z + box.max.z) / 2;
  const e = ((49 - LEAN_DEG) * Math.PI) / 180;
  const toCam = new THREE.Vector3(0, Math.sin(e), Math.cos(e) * (from === "front" ? 1 : -1));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  let area = 0;
  for (const m of all) {
    if (!isTeamPart(m)) continue;
    const pos = m.geometry.getAttribute("position");
    const idx = m.geometry.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const at = (k: number): number => (idx ? idx.getX(i + k) : i + k);
      a.fromBufferAttribute(pos, at(0)).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, at(1)).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, at(2)).applyMatrix4(m.matrixWorld);
      if ((a.y + b.y + c.y) / 3 < minY) continue;
      if ((((a.z + b.z + c.z) / 3 - cz) * (from === "front" ? 1 : -1)) < 0) continue;
      const f = n.subVectors(b, a).cross(c.clone().sub(a)).dot(toCam) / 2;
      if (f > 0) area += f;
    }
  }
  return area;
}

describe("the Golden Age fallback rigs wear their side in the top third too (S02)", () => {
  // The whole battle uses these when the troop pack is late (main.ts
  // CAST_WAIT_MS), so they keep the TOP-THIRD RULE like the pack's troops:
  // a turban's middle roll, a helmet's wrap, a band on the hat.
  const MIN_SHARE = 0.06;
  it("the musket bearer, war drummer, cataphract, thunder horseman and camel raider, front and back", async () => {
    const m = await golden();
    for (const id of ["musketeer", "witch", "pekka", "mega-knight", "hog-rider"] as CardId[]) {
      for (const from of ["front", "back"] as const) {
        const rig = m.buildTroop(id);
        // The arms hold a musket, a lance, maces or reins out in front: the body is measured without them.
        const held: THREE.Object3D[] = [];
        for (const a of [rig.arm, rig.offArm]) if (a) held.push(a);
        const inHand = new Set<THREE.Object3D>();
        for (const h of held) h.traverse((o) => void inHand.add(o));
        const box = new THREE.Box3();
        for (const x of meshes(rig.group)) if (!inHand.has(x)) box.expandByObject(x);
        const size = box.getSize(new THREE.Vector3());
        const share = topThirdTeam(rig.group, from, held) / ((size.x * size.y) / 3);
        expect(share, `${id} ${from}`).toBeGreaterThan(MIN_SHARE);
      }
    }
  });
});

describe("Golden Age creatures wear their side in the top third (S02)", () => {
  // The share of the top third's box (width x a third of the height) that its
  // camera-facing team cloth covers. Before S02 the sandstone golem, its
  // pebble and the fire kite had none up there from at least one side.
  const MIN_SHARE = 0.06;
  it("the war elephant, the fire kite, the sandstone golem and its pebble, the roc and the war falcons, front and back", async () => {
    const m = await golden();
    for (const id of ["giant", "balloon", "stone-golem", "pebble-golem", "baby-dragon", "minions", "gargoyles"] as CardId[]) {
      for (const from of ["front", "back"] as const) {
        const rig = m.buildTroop(id);
        // The kite's sail turns to the camera every frame (yawTowardCamera): from behind it turns round.
        const mount = rig.group.getObjectByName("kite-mount");
        if (mount && from === "back") mount.rotation.y = Math.PI;
        const box = new THREE.Box3();
        for (const x of meshes(rig.group)) box.expandByObject(x);
        const size = box.getSize(new THREE.Vector3());
        const share = topThirdTeam(rig.group, from) / ((size.x * size.y) / 3);
        expect(share, `${id} ${from}`).toBeGreaterThan(MIN_SHARE);
      }
    }
  });
});

describe("the astronomer's astrolabe never reads as a 'no entry' sign (round 11)", () => {
  it("its one pointer runs from the middle of the disc out to the rim, like a clock's hand, never rim to rim", async () => {
    const m = await golden();
    const rig = m.buildTroop("lamp-keeper");
    let pointer: THREE.Mesh | undefined;
    rig.group.traverse((o) => {
      if (o.name === "alidade") pointer = o as THREE.Mesh;
    });
    expect(pointer).toBeDefined();
    const g = pointer!.geometry as THREE.BoxGeometry;
    const half = (g.parameters.width * pointer!.scale.x) / 2;
    // Its two ends, along its slant, in the astrolabe's own frame (the disc's middle is 0,0).
    const dir = new THREE.Vector2(Math.cos(pointer!.rotation.z), Math.sin(pointer!.rotation.z));
    const mid = new THREE.Vector2(pointer!.position.x, pointer!.position.y);
    const ends = [mid.clone().addScaledVector(dir, -half), mid.clone().addScaledVector(dir, half)].map((p) => p.length());
    // One end at the middle, the other inside the disc's 0.2 radius.
    expect(Math.min(...ends)).toBeLessThan(0.02);
    expect(Math.max(...ends)).toBeLessThanOrEqual(0.2);
  });
});
