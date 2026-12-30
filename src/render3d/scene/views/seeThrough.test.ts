import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { Entity } from "../../../game/battle";
import { CAM_HOME, cameraZForView, setViewSide, toWorld, type EntityView } from "../common";
import { SEE_SLOTS, makeSeeUniforms, materialSee } from "../../seeThroughShader";
import { TOWER_SCALE, buildTowerMesh, seeTowerOf, setTowerCrewProvider, updateTowerDeath, type TowerCrewProvider } from "./towers";
import {
  SEE_FADE,
  SEE_MIN_SHARE,
  SEE_STRENGTH,
  boxSoup,
  coverProfile,
  hiddenShare,
  seeStateOf,
  updateSeeThrough,
  type SeeTower,
  type SeeTroop,
  type TroopPlace,
} from "./seeThrough";
import { collectSee, makeSeeFrame, seeFrame } from "./seeCollect";
import scene3dSource from "../../scene3d.ts?raw";
import { screenUp } from "./towerStyles";

/** A Knight-sized troop at arena tile (x, y): foot on the ground, head-top 1.9, radius 0.5. */
function troopAt(x: number, y: number, head = 1.9, radius = 0.5): TroopPlace {
  const w = toWorld(x, y);
  return { x: w.x, z: w.z, foot: 0, head, radius };
}

function towerEntity(id: number, side: Side, kind: Entity["kind"], x: number, y: number): Entity {
  return { id, side, kind, x, y, hp: 1400, maxHp: 1400, active: true, radius: 1.5 } as Entity;
}

/** A tower view placed where the scene puts it (the sync loop sets the root's position). */
function placedTower(e: Entity): EntityView {
  const v = buildTowerMesh(e);
  const w = toWorld(e.x, e.y);
  v.root.position.set(w.x, 0, w.z);
  return v;
}

/** The battle's camera for the current viewpoint (orthographic, from CAM_HOME), framing the board. */
function battleCamera(): THREE.OrthographicCamera {
  const cam = new THREE.OrthographicCamera(-9, 9, 14, -14, -50, 120);
  cam.position.set(CAM_HOME.x, CAM_HOME.y, cameraZForView());
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return cam;
}

beforeEach(() => {
  // Node test env: a no-op 2D canvas for the stone, tile, crack, pill and badge textures.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  });
});

afterEach(() => {
  setViewSide("player");
  setTowerCrewProvider(null);
  vi.unstubAllGlobals();
});

describe("is it hidden: a tower's silhouette on the screen plane", () => {
  // A plain 2 x 4 x 2 block standing on its foot at the origin (tower-local units).
  const block = boxSoup(0, 0, 0, 1, 4, 1);
  const host = coverProfile([block], 1);
  const at = (camSide: number) => ({ x: 0, z: 0, scale: 1, camSide });

  it("rows carry the block's full width up its height", () => {
    const mid = Math.round((1.3 - host.s0) / host.step);
    expect(host.lo[mid]).toBeCloseTo(-1, 5);
    expect(host.hi[mid]).toBeCloseTo(1, 5);
    // From the front foot edge to the top's back edge, nothing more.
    expect(host.s0).toBeLessThanOrEqual(screenUp(0, 1, 1));
    expect(host.s0).toBeGreaterThan(screenUp(0, 1, 1) - host.step);
    const top = host.s0 + (host.lo.length - 1) * host.step;
    expect(top).toBeGreaterThanOrEqual(screenUp(4, -1, 1) - host.step);
    expect(top).toBeLessThan(screenUp(4, -1, 1) + host.step);
  });

  it("a troop just behind the block is hidden; in front, beside or far behind it is not", () => {
    const behind = { x: 0, z: -1.6, foot: 0, head: 1.6, radius: 0.5 };
    expect(hiddenShare(host, at(1), behind)).toBeGreaterThan(0.95);
    expect(hiddenShare(host, at(1), { ...behind, z: 1.6 })).toBe(0); // in front: drawn over the block
    expect(hiddenShare(host, at(1), { ...behind, z: 0 })).toBe(0); // level with its axis
    expect(hiddenShare(host, at(1), { ...behind, x: 3 })).toBe(0); // beside it
    expect(hiddenShare(host, at(1), { ...behind, z: -8 })).toBe(0); // far past its top on screen
  });

  it("a troop half past the block's edge is about half hidden", () => {
    const share = hiddenShare(host, at(1), { x: 1, z: -1.6, foot: 0, head: 1.6, radius: 0.5 });
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
  });

  it("the online guest's turned board gives the same answer, mirrored", () => {
    const guest = coverProfile([block], -1);
    const q = { x: 0.7, z: -1.6, foot: 0, head: 1.6, radius: 0.5 };
    const mirrored = { ...q, x: -q.x, z: -q.z };
    expect(hiddenShare(guest, at(-1), mirrored)).toBeCloseTo(hiddenShare(host, at(1), q), 5);
    // Behind for the host is in front for the guest.
    expect(hiddenShare(guest, at(-1), q)).toBe(0);
  });

  it("scales with the tower: world units in, tower-local maths inside", () => {
    const big = { x: 2, z: 5, scale: 1.1, camSide: 1 };
    const q = { x: 2, z: 5 - 1.6 * 1.1, foot: 0, head: 1.6 * 1.1, radius: 0.55 };
    expect(hiddenShare(host, big, q)).toBeCloseTo(hiddenShare(host, at(1), { x: 0, z: -1.6, foot: 0, head: 1.6, radius: 0.5 }), 5);
  });
});

describe("your real towers hide the field just past them", () => {
  it("a Knight right behind each of your towers is hidden, and in front of it is not (host)", () => {
    const left = seeTowerOf(placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5)))!;
    const right = seeTowerOf(placedTower(towerEntity(2, "player", "princess-tower", 14.5, 25.5)))!;
    const king = seeTowerOf(placedTower(towerEntity(3, "player", "king-tower", 9, 29.5)))!;
    for (const t of [left, right, king]) expect(t).not.toBeNull();
    expect(hiddenShare(left.profile, left.place, troopAt(3.5, 23))).toBeGreaterThan(SEE_MIN_SHARE);
    expect(hiddenShare(right.profile, right.place, troopAt(14.5, 23))).toBeGreaterThan(SEE_MIN_SHARE);
    expect(hiddenShare(king.profile, king.place, troopAt(9, 26.6))).toBeGreaterThan(SEE_MIN_SHARE);
    // In front of the tower (nearer the camera), or well up the lane: nothing to show.
    expect(hiddenShare(left.profile, left.place, troopAt(3.5, 28))).toBe(0);
    expect(hiddenShare(left.profile, left.place, troopAt(3.5, 18))).toBe(0);
  });

  it("the guest's own towers (sim 'enemy', board turned) hide the same field, mirrored", () => {
    const host = seeTowerOf(placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5)))!;
    const hostShare = hiddenShare(host.profile, host.place, troopAt(3.5, 23));
    setViewSide("enemy");
    const guest = seeTowerOf(placedTower(towerEntity(4, "enemy", "princess-tower", 3.5, 6.5)))!;
    expect(guest).not.toBeNull();
    expect(guest.place.camSide).toBe(-1);
    const guestShare = hiddenShare(guest.profile, guest.place, troopAt(3.5, 9));
    expect(guestShare).toBeGreaterThan(SEE_MIN_SHARE);
    expect(Math.abs(guestShare - hostShare)).toBeLessThan(0.2);
    // From the guest's side the host's old "behind" is in front.
    expect(hiddenShare(guest.profile, guest.place, troopAt(3.5, 4))).toBe(0);
  });

  it("enemy towers never get a window, in either view", () => {
    expect(seeTowerOf(placedTower(towerEntity(5, "enemy", "princess-tower", 3.5, 6.5)))).toBeNull();
    expect(seeTowerOf(placedTower(towerEntity(6, "enemy", "king-tower", 9, 2.5)))).toBeNull();
    setViewSide("enemy");
    expect(seeTowerOf(placedTower(towerEntity(7, "player", "princess-tower", 3.5, 25.5)))).toBeNull();
    expect(seeTowerOf(placedTower(towerEntity(8, "player", "king-tower", 9, 29.5)))).toBeNull();
  });

  it("the keep's window rides its own material, and a provider's crew carries one too", () => {
    const crewMat = new THREE.MeshBasicMaterial();
    const crewWindows = makeSeeUniforms();
    crewMat.userData.see = crewWindows;
    const provider: TowerCrewProvider = {
      make: () => {
        const group = new THREE.Group();
        group.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), crewMat));
        return { group, height: 1.5 };
      },
      animate: () => undefined,
      dispose: () => undefined,
    };
    setTowerCrewProvider(provider);
    const t = seeTowerOf(placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5)))!;
    expect(t.windows).toHaveLength(2);
    expect(t.windows).toContain(crewWindows);
    expect(materialSee(crewMat)).toBe(crewWindows);
  });

  it("a falling tower shuts its windows (its chunks share the keep's material)", () => {
    const view = placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5));
    const t = seeTowerOf(view)!;
    for (const w of t.windows) w.uSeeN.value = 2;
    updateTowerDeath({ view, t: 0, duration: 1, topple: 0, fadeMats: [] }, 0);
    for (const w of t.windows) expect(w.uSeeN.value).toBe(0);
    expect(seeTowerOf(view)).toBeNull();
  });
});

/** A fake troop view on stage at arena tile (x, y). */
function troopView(x: number, y: number, lift = 1.9): EntityView {
  const root = new THREE.Group();
  const w = toWorld(x, y);
  root.position.set(w.x, 0, w.z);
  const hpGroup = new THREE.Group();
  hpGroup.userData.lift = lift;
  return { root, rig: null, hpGroup, isTroop: true } as unknown as EntityView;
}

function troopEntity(id: number, side: Side, x: number, y: number, kind: Entity["kind"] = "troop"): Entity {
  return { id, side, kind, x, y, radius: 0.5, hp: 600, maxHp: 600 } as Entity;
}

describe("only YOUR towers and YOUR troops take part", () => {
  function board(): { views: Map<number, EntityView>; byId: Map<number, Entity> } {
    const ents = [
      towerEntity(1, "player", "princess-tower", 3.5, 25.5),
      towerEntity(2, "player", "princess-tower", 14.5, 25.5),
      towerEntity(3, "player", "king-tower", 9, 29.5),
      towerEntity(4, "enemy", "princess-tower", 3.5, 6.5),
      towerEntity(5, "enemy", "princess-tower", 14.5, 6.5),
      towerEntity(6, "enemy", "king-tower", 9, 2.5),
      troopEntity(10, "player", 3.5, 23),
      troopEntity(11, "enemy", 3.5, 9), // right behind the enemy's left tower
      troopEntity(12, "player", 9, 26.6, "building"),
    ];
    const views = new Map<number, EntityView>();
    for (const e of ents) views.set(e.id, e.kind === "troop" || e.kind === "building" ? troopView(e.x, e.y) : placedTower(e));
    return { views, byId: new Map(ents.map((e) => [e.id, e])) };
  }

  it("host: your three towers and your troop; never the opponent's, never a building", () => {
    const { views, byId } = board();
    const towers: SeeTower[] = [];
    const troops: SeeTroop[] = [];
    collectSee(views, byId, "player", true, towers, troops, new WeakMap());
    expect(towers.map((t) => t.key)).toEqual([views.get(1)!.root, views.get(2)!.root, views.get(3)!.root]);
    expect(troops.map((t) => t.key)).toEqual([views.get(10)]);
  });

  it("guest (board turned): the sim 'enemy' side is yours, the host's is not", () => {
    setViewSide("enemy");
    const { views, byId } = board();
    const towers: SeeTower[] = [];
    const troops: SeeTroop[] = [];
    collectSee(views, byId, "enemy", true, towers, troops, new WeakMap());
    expect(towers.map((t) => t.key)).toEqual([views.get(4)!.root, views.get(5)!.root, views.get(6)!.root]);
    expect(troops.map((t) => t.key)).toEqual([views.get(11)]);
  });

  it("off, or a troop off stage (a burrowed Digger), collects no troop; the towers stay so windows can shut", () => {
    const { views, byId } = board();
    const towers: SeeTower[] = [];
    const troops: SeeTroop[] = [];
    collectSee(views, byId, "player", false, towers, troops, new WeakMap());
    expect(towers).toHaveLength(3);
    expect(troops).toHaveLength(0);
    views.get(10)!.root.visible = false;
    collectSee(views, byId, "player", true, towers, troops, new WeakMap());
    expect(troops).toHaveLength(0);
  });

  it("the opponent's troop behind the opponent's tower opens nothing, and their tower stays shut", () => {
    const { views, byId } = board();
    const towers: SeeTower[] = [];
    const troops: SeeTroop[] = [];
    collectSee(views, byId, "player", true, towers, troops, new WeakMap());
    const enemyTowerWindows = buildTowerMesh(towerEntity(4, "enemy", "princess-tower", 3.5, 6.5));
    expect(seeTowerOf(enemyTowerWindows)).toBeNull();
    updateSeeThrough(battleCamera(), 390, 844, towers, troops, 1, true);
    // Your left tower shows your troop; the king and right tower show nothing.
    expect(towers[0].windows[0].uSeeN.value).toBe(1);
    expect(towers[1].windows[0].uSeeN.value).toBe(0);
    expect(towers[2].windows[0].uSeeN.value).toBe(0);
  });
});

const toV = (p: TroopPlace): THREE.Vector3 => new THREE.Vector3(p.x, (p.foot + p.head) / 2, p.z);

describe("the windows open, fade and close", () => {
  function setup(): { cam: THREE.OrthographicCamera; tower: SeeTower; troop: SeeTroop } {
    const tower = seeTowerOf(placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5)))!;
    const troop: SeeTroop = { key: {}, place: troopAt(3.5, 23) };
    return { cam: battleCamera(), tower, troop };
  }

  it("opens over SEE_FADE to SEE_STRENGTH, shaped foot to head, then closes when the troop walks out", () => {
    const { cam, tower, troop } = setup();
    const w = tower.windows[0];
    updateSeeThrough(cam, 390, 844, [tower], [troop], SEE_FADE / 2, false);
    expect(w.uSeeN.value).toBe(1);
    expect(w.uSeeB.value[0].z).toBeCloseTo(SEE_STRENGTH / 2, 5);
    updateSeeThrough(cam, 390, 844, [tower], [troop], SEE_FADE, false);
    expect(w.uSeeB.value[0].z).toBeCloseTo(SEE_STRENGTH, 5);
    expect(seeStateOf(troop.key)).toEqual({ amt: 1, tower: tower.key });
    const a = w.uSeeA.value[0];
    expect(a.w).toBeGreaterThan(a.y); // the head is higher on screen than the foot
    expect(w.uSeeB.value[0].x).toBeGreaterThan(0); // a radius in px
    // Walks out in front of the tower: the window closes over SEE_FADE.
    troop.place = troopAt(3.5, 28);
    updateSeeThrough(cam, 390, 844, [tower], [troop], SEE_FADE / 2, false);
    expect(w.uSeeN.value).toBe(1);
    updateSeeThrough(cam, 390, 844, [tower], [troop], SEE_FADE, false);
    expect(w.uSeeN.value).toBe(0);
  });

  it("under reduced motion it opens and shuts at once", () => {
    const { cam, tower, troop } = setup();
    updateSeeThrough(cam, 390, 844, [tower], [troop], 0.001, true);
    expect(tower.windows[0].uSeeB.value[0].z).toBeCloseTo(SEE_STRENGTH, 5);
    updateSeeThrough(cam, 390, 844, [tower], [], 0.001, true);
    expect(tower.windows[0].uSeeN.value).toBe(0);
  });

  it("shows at most SEE_SLOTS troops through one tower", () => {
    const { cam, tower } = setup();
    const many: SeeTroop[] = [2.9, 3.2, 3.5, 3.8, 4.1, 4.4].map((x) => ({ key: {}, place: troopAt(x, 23, 1.9, 0.5) }));
    updateSeeThrough(cam, 390, 844, [tower], many, 1, true);
    expect(tower.windows[0].uSeeN.value).toBe(SEE_SLOTS);
  });

  it("shows a whole swarm through one window as wide as the pack, and one more for the Knight beside it", () => {
    const { cam, tower, troop } = setup();
    const xs = [2.9, 3.2, 3.5, 3.8, 4.1, 4.4];
    const pack: SeeTroop[] = xs.map((x) => ({ key: {}, place: troopAt(x, 23, 1.9, 0.3) }));
    const w = tower.windows[0];
    updateSeeThrough(cam, 390, 844, [tower], pack, 1, true);
    expect(w.uSeeN.value).toBe(1);
    // Every member's middle is inside the part that is fully open or on its soft edge.
    const v = new THREE.Vector3();
    const [a, b] = [w.uSeeA.value[0], w.uSeeB.value[0]];
    for (const q of pack) {
      v.set(q.place.x, (q.place.foot + q.place.head) / 2, q.place.z).project(cam);
      expect(Math.abs((v.x * 390) / 2 - a.x)).toBeLessThan(b.x);
      expect(v.z).toBeLessThan(1);
    }
    expect(b.w).toBeGreaterThan(b.x * 0.5);
    updateSeeThrough(cam, 390, 844, [tower], [...pack, troop], 1, true);
    expect(w.uSeeN.value).toBe(2);
  });

  it("a swarm that has parted round the tower opens a window each side and leaves what stands between them whole", () => {
    const { cam, tower } = setup();
    const at = (gap: number): SeeTroop[] => [-0.3, -0.15, 0, gap, gap + 0.15, gap + 0.3].map((x) => ({ key: {}, place: troopAt(3.5 - gap / 2 + x, 23, 1.9, 0.3) }));
    const w = tower.windows[0];
    const inner = (): number => Math.min(...[0, 1].map((i) => Math.abs(w.uSeeA.value[i].x - mid) - w.uSeeB.value[i].x));
    const mid = (toV(troopAt(3.5, 23)).project(cam).x * 390) / 2;
    // Just parted: the two windows still meet in the middle, so nothing jumps.
    updateSeeThrough(cam, 390, 844, [tower], at(0.76), 1, true);
    expect(w.uSeeN.value).toBe(2);
    expect(inner()).toBeLessThan(0.5);
    const pack = at(1.8);
    updateSeeThrough(cam, 390, 844, [tower], pack, 1, true);
    expect(w.uSeeN.value).toBe(2);
    expect(inner()).toBeGreaterThan(3);
  });

  it("a tower that is no longer passed (it fell) drops the troop's window", () => {
    const { cam, tower, troop } = setup();
    updateSeeThrough(cam, 390, 844, [tower], [troop], 1, true);
    updateSeeThrough(cam, 390, 844, [], [troop], 0.001, false);
    expect(seeStateOf(troop.key)!.amt).toBe(0);
  });
});

it("TOWER_SCALE is what the windows assume for a tower's local units", () => {
  const t = seeTowerOf(placedTower(towerEntity(1, "player", "princess-tower", 3.5, 25.5)))!;
  expect(t.place.scale).toBe(TOWER_SCALE);
});

describe("every drawn frame opens the windows (Battle3D.render)", () => {
  it("one frame with your Knight behind your left tower opens that tower's window, and only that one", () => {
    const ents = [
      towerEntity(1, "player", "princess-tower", 3.5, 25.5),
      towerEntity(2, "player", "princess-tower", 14.5, 25.5),
      towerEntity(3, "player", "king-tower", 9, 29.5),
      troopEntity(10, "player", 3.5, 23),
    ];
    const views = new Map<number, EntityView>();
    for (const e of ents) views.set(e.id, e.kind === "troop" ? troopView(e.x, e.y) : placedTower(e));
    const byId = new Map(ents.map((e) => [e.id, e]));
    const f = makeSeeFrame();
    seeFrame(f, views, byId, "player", true, battleCamera(), 390, 844, 1, true);
    const left = seeTowerOf(views.get(1)!)!;
    expect(left.windows[0].uSeeN.value).toBe(1);
    expect(seeTowerOf(views.get(2)!)!.windows[0].uSeeN.value).toBe(0);
    expect(seeTowerOf(views.get(3)!)!.windows[0].uSeeN.value).toBe(0);
    // Switched off (or the home diorama): the next frame shuts it.
    seeFrame(f, views, byId, "player", false, battleCamera(), 390, 844, 1, true);
    expect(left.windows[0].uSeeN.value).toBe(0);
  });

  it("render() runs the windows' frame before it draws", () => {
    const render = scene3dSource.slice(scene3dSource.indexOf("  render(dt: number"));
    const body = render.slice(0, render.indexOf("\n  }\n"));
    const see = body.indexOf("this.updateSee(dt);");
    expect(see).toBeGreaterThan(0);
    expect(see).toBeLessThan(body.indexOf("this.composer.render();"));
    const update = scene3dSource.slice(scene3dSource.indexOf("  private updateSee(dt: number): void {"));
    expect(update.slice(0, update.indexOf("\n  }\n"))).toContain("seeFrame(this.see,");
  });
});
