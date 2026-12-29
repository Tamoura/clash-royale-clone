/**
 * The wires between the battle and the round 12 look, pulled through the real
 * entry points (updateTroop, fxOnEvent, buildArena...): each recipe has tests
 * of its own, but a recipe nobody calls draws nothing.
 */
import * as THREE from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createBattle, spawnUnits, type BattleState, type Entity } from "../../game/battle";
import type { CardId } from "../../game/cards";
import type { ParticleSpec } from "../particles";
import type { Battle3D } from "../scene3d";
import { ISLAMIC_LOOKS, type ArenaLook } from "../arenaLooks";
import { QUALITY_LEVELS } from "../quality";
import { CAM_HOME, LOOK, setLook, setViewSide, type EntityView } from "./common";
import { CELL } from "./fx/atlas";
import { applyArenaQuality, arenaArt, arenaOnEvent, buildArena, updateRiver } from "./arena/build";
import { LAMP_UNIFORMS, WAKE_FROM, WAKE_SEC } from "./arena/lamplight";
import { fxOnEvent, initFx } from "./fx/effects";
import { ribbonsOf } from "./fx/hits";
import type { VfxPool } from "./fx/pool";
import { updateTroop } from "./views/animate";
import { buildTroopMesh } from "./views/troops";

beforeAll(() => {
  // vitest runs in node: a 2D context that does nothing and answers what the painters ask.
  const answers: Record<string, unknown> = {
    measureText: () => ({ width: 50 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  const ctx = new Proxy({}, { get: (_t, k) => answers[String(k)] ?? (() => undefined), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 300, height: 150, getContext: () => ctx }) });
});
const HOME_LOOK = LOOK;
afterEach(() => {
  setViewSide("player");
  setLook(HOME_LOOK);
});

interface Stage {
  b: Battle3D;
  v: VfxPool;
  state: BattleState;
  spawned: { pool: string; s: ParticleSpec }[];
  add: (side: "player" | "enemy", card: CardId, x: number, y: number) => { e: Entity; view: EntityView };
}

function stage(): Stage {
  const camera = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
  camera.position.copy(CAM_HOME);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const state = createBattle();
  state.entities.length = 0;
  const b = {
    scene: new THREE.Scene(), camera, container: { clientWidth: 390 }, byId: new Map<number, Entity>(), projSeen: new Set<number>(), projViews: new Map(),
    towerRoofOf: () => null, shakeCtl: { add: () => undefined, raise: () => undefined }, effects: [], hitStop: { active: false, punch: () => undefined }, syncState: state, dayPhase: 0, still: false,
  } as unknown as Battle3D;
  const v = initFx(b);
  const spawned: Stage["spawned"] = [];
  const spawn = v.spawn.bind(v);
  v.spawn = (pool, s) => {
    spawned.push({ pool, s: { ...s } });
    spawn(pool, s);
  };
  return {
    b, v, state, spawned,
    add(side, card, x, y) {
      const [e] = spawnUnits(state, side, card, x, y);
      e.deployTimer = 0;
      b.byId.set(e.id, e);
      const view = buildTroopMesh(e);
      view.spawnT = 99;
      return { e, view };
    },
  };
}

describe("the battle drives the new look", () => {
  it("a fighter whose timer runs out leaves exactly one stroke a blow", () => {
    const { b, v, state, add } = stage();
    const knight = add("player", "knight", 9, 14);
    const foe = add("enemy", "giant", 9, 12.9);
    knight.e.targetId = foe.e.id;
    knight.e.cooldown = 0.6;
    const sweep = vi.spyOn(ribbonsOf(b)!, "sweep");
    const dt = 1 / 30;
    for (let i = 0; i < 60; i++) {
      state.time += dt;
      knight.e.cooldown -= dt;
      if (knight.e.cooldown <= 0) knight.e.cooldown = knight.e.hitSpeed; // the blow lands
      v.update(dt);
      updateTroop(b, knight.view, knight.e, dt, 1);
    }
    // Two seconds, blows at 0.6 s and one swing later: a stroke for each, and none for the giant (he punches).
    const blows = 1 + Math.floor((2 - 0.6) / knight.e.hitSpeed);
    expect(sweep).toHaveBeenCalledTimes(blows);
  });

  it.each([1, 4])("many hits on one body flash it under three times a second of watching, at %ix speed", (speed) => {
    const { b, v, state, add } = stage();
    const { e, view } = add("enemy", "giant", 9, 12);
    const dt = 1 / 60;
    let starts = 0;
    let was = 0;
    for (let i = 0; i < 120; i++) {
      state.time += dt * speed;
      e.hp -= 5;
      v.update(dt);
      updateTroop(b, view, e, dt, 1);
      if (view.flashT > was) starts++;
      was = view.flashT;
    }
    expect(starts).toBeGreaterThan(2);
    expect(starts).toBeLessThanOrEqual(6); // two seconds
  });

  it("an enraged troop walks in small flames at its sides, never over its middle; the others do not", () => {
    const { b, v, state, spawned, add } = stage();
    const { e, view } = add("player", "knight", 9, 20);
    const run = (): ParticleSpec[] => {
      spawned.length = 0;
      for (let i = 0; i < 60; i++) {
        state.time += 1 / 60;
        v.update(1 / 60);
        updateTroop(b, view, e, 1 / 60, 1);
      }
      return spawned.map((p) => p.s).filter((s) => s.cell === CELL.TONGUE);
    };
    expect(run()).toHaveLength(0);
    state.buffZones.push({ x: 9, y: 20, radius: 3, until: state.time + 5, side: "player", ttl: 5 } as never);
    const licks = run();
    expect(licks.length).toBeGreaterThan(3);
    for (const s of licks) expect(Math.abs(s.x - view.root.position.x)).toBeGreaterThan(e.radius);
    expect(new Set(licks.map((s) => Math.sign(s.x - view.root.position.x))).size).toBe(2);
  });

  it("the volley leaves no arrow standing in or by anyone it beat, and stands the rest behind bodies", () => {
    const { b, v, spawned, add } = stage();
    const down = add("enemy", "knight", 9, 12).e;
    add("enemy", "giant", 7, 11);
    down.hp = 0;
    fxOnEvent(b, { type: "spell", cardId: "arrows", side: "player", x: 9, y: 12 } as never);
    v.update(1 / 60);
    const standing = spawned.map((p) => p.s).filter((s) => s.cell === CELL.ARROW && s.vx * s.vx + s.vy * s.vy + s.vz * s.vz < 4);
    expect(standing.length).toBeGreaterThan(5);
    for (const s of standing) {
      // Its tip, 72% along the segment from its middle, is where it stands.
      expect(Math.hypot(s.x + s.vx * 0.72, s.z + s.vz * 0.72 - (12 - 16))).toBeGreaterThan(0.79);
      expect(s.push).toBe(0);
    }
  });

  it("the Fireball falls just as far down the screen for the online guest as for the host", () => {
    const fall = (side: "player" | "enemy"): number => {
      setViewSide(side);
      const { b, v, spawned } = stage();
      b.camera.position.set(CAM_HOME.x, CAM_HOME.y, side === "player" ? CAM_HOME.z : -CAM_HOME.z);
      b.camera.lookAt(0, 0, 0);
      b.camera.updateMatrixWorld(true);
      fxOnEvent(b, { type: "spell", cardId: "fireball", side: "player", x: 9, y: 12 } as never);
      v.update(1 / 60);
      const s = spawned.map((p) => p.s).find((q) => q.cell === CELL.FPETAL)!;
      const at = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(b.camera.matrixWorldInverse);
      const to = new THREE.Vector3(s.x + s.vx * s.life, s.y + s.vy * s.life, s.z + s.vz * s.life).applyMatrix4(b.camera.matrixWorldInverse);
      return at.y - to.y;
    };
    expect(fall("player")).toBeGreaterThan(4);
    expect(fall("enemy")).toBeCloseTo(fall("player"), 3);
  });

  it("one comet waits hidden in the scene from the start, so its shaders are warm", () => {
    const { b } = stage();
    const comets = b.scene.children.filter((o) => o.name === "comet-fall");
    expect(comets).toHaveLength(1);
    expect(comets[0].visible).toBe(false);
  });
});

/** A battle's arena without a GPU: what buildArena and updateRiver touch. */
function arenaStage(look: ArenaLook = LOOK, more: Record<string, unknown> = {}): Battle3D {
  setLook(look);
  const b = {
    scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-10, 10, 18, -18), arenaGroup: new THREE.Group(), glowMats: [], quality: { level: QUALITY_LEVELS[0], index: 0 },
    renderer: { capabilities: {}, shadowMap: {}, domElement: { height: 844 } }, waterTime: 0, dayPhase: 0, gustT: 0, cheer: 0, still: false, festive: false,
    glow: (c: number) => new THREE.MeshBasicMaterial({ color: c, fog: false }),
    hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight(), fillLight: new THREE.DirectionalLight(), // the street's walls follow them
    syncState: { time: 0, entities: [] },
    ...more,
  } as unknown as Battle3D;
  b.scene.add(b.arenaGroup);
  buildArena(b);
  return b;
}

describe("the arena follows whoever is watching", () => {
  it("the guest's river is lit from his end, and the fans who jump are the winner's, in the viewer's colours", () => {
    const b = arenaStage();
    const art = arenaArt(b)!;
    const crown = (winner: "player" | "enemy"): unknown => {
      arenaOnEvent(b, { type: "crown", winner } as never);
      return art.fans;
    };
    updateRiver(b, 1 / 60);
    expect(art.river.material.uniforms.uView.value).toBe(1);
    expect([crown("player"), crown("enemy")]).toEqual(["player", "enemy"]);
    setViewSide("enemy");
    updateRiver(b, 1 / 60);
    expect(art.river.material.uniforms.uView.value).toBe(-1);
    // The guest is the battle's "enemy": when he takes a crown, the near stand (blue) jumps.
    expect([crown("enemy"), crown("player")]).toEqual(["player", "enemy"]);
  });
});

describe("the lamps of round 13 are wired to the battle", () => {
  /** Where each lamp lies on the ground, as drawn (x, z; null: not drawn). */
  const lampsAt = (b: Battle3D): ([number, number] | null)[] => {
    const mesh = b.arenaGroup.getObjectByName("floor light") as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, m);
      return Math.abs(m.elements[0]) > 0 ? [m.elements[12], m.elements[14]] : null;
    });
  };

  it("a night place wakes in the battle's first seconds; by day the lamps wait for the evening", () => {
    const night = arenaStage(ISLAMIC_LOOKS.souk);
    const eve = (b: Battle3D, time: number): number => {
      b.syncState!.time = time;
      updateRiver(b, 1 / 60);
      return LAMP_UNIFORMS.uEve.value;
    };
    expect(eve(night, 0)).toBeCloseTo(WAKE_FROM, 5);
    expect(eve(night, WAKE_SEC / 2)).toBeGreaterThan(WAKE_FROM);
    expect(eve(night, WAKE_SEC)).toBe(1);
    const day = arenaStage(ISLAMIC_LOOKS.courtyard);
    expect(eve(day, 0)).toBe(0);
    day.dayPhase = 1;
    expect(eve(day, 60)).toBe(1);
  });

  it("with reduced motion every lamp of a night place burns from the first frame, and none of them breathes", () => {
    const b = arenaStage(ISLAMIC_LOOKS.souk, { still: true });
    const clock = LAMP_UNIFORMS.uLampT.value;
    updateRiver(b, 0.1);
    expect(LAMP_UNIFORMS.uEve.value).toBe(1);
    expect(LAMP_UNIFORMS.uLampT.value).toBe(clock);
    b.still = false;
    updateRiver(b, 0.1);
    expect(LAMP_UNIFORMS.uLampT.value).toBeCloseTo(clock + 0.1, 6);
  });

  it("the guest's street lamps stand where his street does: at his far end, turned with the set", () => {
    const host = lampsAt(arenaStage(ISLAMIC_LOOKS.souk));
    setViewSide("enemy");
    const guest = lampsAt(arenaStage(ISLAMIC_LOOKS.souk));
    expect(guest).toHaveLength(host.length);
    const turned = host.filter((p, i) => p && guest[i] && Math.hypot(p[0] + guest[i][0], p[1] + guest[i][1]) < 1e-4);
    expect(turned.length).toBeGreaterThan(50);
    // Behind the host's far King, z is negative; behind the guest's, positive.
    const behind = (at: typeof host, s: number): number => at.filter((p) => p && Math.abs(p[0]) < 6 && p[1] * s > 16.5).length;
    expect([behind(host, -1), behind(host, 1)]).toEqual([behind(guest, 1), behind(guest, -1)]);
    expect(behind(host, -1)).toBeGreaterThan(3);
  });

  it("the rays of moonlight are drawn at the levels that have them, and at no other", () => {
    const b = arenaStage(ISLAMIC_LOOKS.souk);
    const rays = b.arenaGroup.getObjectByName("beams")!;
    for (const level of [...QUALITY_LEVELS].reverse()) {
      applyArenaQuality(b, level);
      expect(rays.visible).toBe(level.beams);
    }
    expect(QUALITY_LEVELS.map((l) => l.beams)).toEqual([true, true, false, false, false]);
  });

  it("the lamps are in the set before its shaders are made ready, and the last arena's are freed", () => {
    const seen: boolean[] = [];
    const b = arenaStage(ISLAMIC_LOOKS.souk, {
      composer: { readBuffer: {} },
      renderer: {
        capabilities: {}, shadowMap: {}, domElement: { height: 844 }, getRenderTarget: () => null, setRenderTarget: () => undefined,
        compile: (scene: THREE.Scene) => void seen.push(!!scene.getObjectByName("light pools") && !!scene.getObjectByName("beams")),
      },
    });
    expect(seen).toEqual([true]);
    const freed = vi.spyOn(arenaArt(b)!.pools!, "dispose");
    b.arenaGroup.clear();
    buildArena(b);
    expect(freed).toHaveBeenCalledTimes(1);
  });
});
