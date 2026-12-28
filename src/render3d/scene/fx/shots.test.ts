import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { BattleState, Entity } from "../../../game/battle";
import type { CardId } from "../../../game/cards";
import type { Battle3D } from "../../scene3d";
import { projectileStyle } from "../../projectiles";

/** Just enough of a battle view for shots: a scene, a camera and the pool. */
async function stage(): Promise<{ b: Battle3D; children: () => number }> {
  const { initFx } = await import("./effects");
  const camera = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
  camera.position.set(0, 30, 26);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const scene = new THREE.Scene();
  const b = {
    scene, camera, container: { clientWidth: 390 }, byId: new Map<number, Entity>(), projSeen: new Set<number>(),
    projViews: new Map<number, THREE.Object3D>(), towerRoofOf: () => null, shakeCtl: { add: vi.fn() }, effects: [],
  } as unknown as Battle3D;
  initFx(b);
  return { b, children: () => scene.children.length };
}

const giant = { id: 1, kind: "troop", side: "enemy", cardId: "giant", x: 9, y: 12, radius: 0.75, hp: 900, flying: false } as unknown as Entity;

function shot(id: number, cardId: CardId, y: number, more: object = {}) {
  return { id, side: "player", cardId, sourceKind: "troop", towerTroop: null, sx: 9, sy: 20, x: 9, y, targetId: 1, speed: 9, splashRadius: 0, dirX: 0, dirY: -1, hitIds: [], pierce: false, ...more };
}

beforeAll(() => {
  // vitest runs in node: canvases without a 2D context (the atlases stay blank).
  vi.stubGlobal("document", { createElement: () => ({ width: 300, height: 150, getContext: () => null }) });
});

describe("shots in the air", () => {
  it("glide between the battle's steps, whatever the frame rate", async () => {
    const { b } = await stage();
    const { syncProjectiles } = await import("./effects");
    b.byId.set(1, giant);
    const at = (time: number, y: number, alpha: number): number => {
      syncProjectiles(b, { time, projectiles: [shot(7, "archers", y)] } as unknown as BattleState, alpha);
      return b.projViews.get(7)!.position.z;
    };
    at(1, 19.7, 1);
    const a = at(1.033, 19.4, 0);
    const m = at(1.033, 19.4, 0.5);
    const z = at(1.033, 19.4, 1);
    expect(m).toBeCloseTo((a + z) / 2, 5);
    expect(z).toBeLessThan(a);
  });

  it("a volley of every kind lands, its views and records go back to their pools, and a reset leaves nothing behind", async () => {
    const { b, children } = await stage();
    const { syncProjectiles } = await import("./effects");
    b.byId.set(1, giant);
    const kinds: CardId[] = ["archers", "musketeer", "wizard", "ice-wizard", "electro-wizard", "witch", "executioner", "minions", "royal-giant", "lamp-keeper", "kite-flyer"];
    let time = 0;
    const volley = (): number => {
      let most = 0;
      for (let step = 0; step < 30; step++) {
        time += 1 / 30;
        const y = 20 - 0.3 * step;
        const projectiles = y > 12.6 ? kinds.map((k, i) => shot(100 + i, k, y)) : [];
        syncProjectiles(b, { time, projectiles } as unknown as BattleState, 1);
        most = Math.max(most, children());
        b.fx.update(1 / 30);
      }
      return most;
    };
    const idle = children();
    const first = volley();
    expect(first).toBeGreaterThan(idle);
    expect(children()).toBe(idle);
    // The second volley reuses the first one's objects: the scene never holds more.
    const made = vi.spyOn(THREE.BufferGeometry.prototype, "setAttribute");
    expect(volley()).toBe(first);
    expect(made).not.toHaveBeenCalled();
    made.mockRestore();
    b.fx.reset();
    expect(b.scene.getObjectByName("ribbons")!.visible).toBe(false);
  });

  it("every kind drags one unbroken tail, never a dotted chain, at 60 or 30 frames a second", async () => {
    const { syncProjectiles } = await import("./effects");
    const { RibbonLayer } = await import("./ribbons");
    const { SHOT_TAIL } = await import("../../projectiles");
    const drawn = vi.spyOn(RibbonLayer.prototype, "strip");
    for (const id of ["archers", "wizard", "ice-wizard", "cannon", "executioner"] as CardId[]) {
      for (const fps of [30, 60]) {
        const { b } = await stage();
        b.byId.set(1, giant);
        drawn.mockClear();
        for (let f = 1; f <= fps * 0.6; f++) {
          syncProjectiles(b, { time: f / fps, projectiles: [shot(3, id, 20 - (9 * f) / fps)] } as unknown as BattleState, 1);
          b.fx.update(1 / fps);
        }
        const [pts, n, width, , , , , from] = drawn.mock.calls.at(-1)! as unknown as [Float32Array, number, number, number, number, number, number, number];
        expect(width).toBe(SHOT_TAIL[projectileStyle(id, "troop").kind][1]);
        expect(n, id).toBeGreaterThanOrEqual(4);
        let long = 0;
        for (let i = from + 1; i < from + n; i++) {
          const gap = Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
          expect(gap, `${id} ${fps}`).toBeLessThan(0.7);
          long += gap;
        }
        // Long enough to see on a phone, about as far as the shot flew in its tail's time.
        expect(long, id).toBeGreaterThan(0.8);
        expect(long, id).toBeLessThan(9 * SHOT_TAIL[projectileStyle(id, "troop").kind][0] + 1);
      }
    }
    drawn.mockRestore();
  });

  it("an axe goes through a line of bodies and bursts on each one once", async () => {
    const { b } = await stage();
    const { syncProjectiles } = await import("./effects");
    const { CELL } = await import("./atlas");
    b.byId.set(1, giant);
    b.byId.set(2, { ...giant, id: 2, y: 14 } as Entity);
    const cuts: number[] = [];
    const v = b.fx as unknown as { spawn: (k: string, s: { cell: number; mode: number }) => void };
    v.spawn = (k, s) => void (k === "alpha" && s.cell === CELL.SLASH && cuts.push(s.cell));
    let t = 0;
    const step = (y: number, hitIds: number[]): void => syncProjectiles(b, { time: (t += 1 / 30), projectiles: [shot(9, "executioner", y, { pierce: true, hitIds })] } as unknown as BattleState, 1);
    step(19, []);
    step(14.5, [2]);
    step(14.2, [2]);
    step(12.5, [2, 1]);
    expect(cuts).toHaveLength(2);
  });

  it("each kind is its own shape, a tile or so long: big enough to know on a phone", async () => {
    const { buildProjectileView } = await import("./effects");
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    for (const id of ["archers", "musketeer", "wizard", "ice-wizard", "electro-wizard", "witch", "executioner", "minions", "cannon", "royal-giant"] as CardId[]) {
      const style = projectileStyle(id, "troop");
      box.setFromObject(buildProjectileView(style)).getSize(size);
      const longest = Math.max(size.x, size.y, size.z);
      expect(longest, id).toBeGreaterThan(0.45);
      expect(longest, id).toBeLessThan(1.7);
    }
    const kinds = (["archers", "musketeer", "wizard", "ice-wizard", "electro-wizard", "witch", "executioner", "cannon"] as CardId[]).map((id) => projectileStyle(id, "troop").kind);
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});
