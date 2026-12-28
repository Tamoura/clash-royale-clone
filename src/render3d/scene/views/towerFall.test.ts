import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Battle3D } from "../../scene3d";
import type { ParticleSpec } from "../../particles";
import type { BallSpec } from "../fx/spellStage";
import type { Entity } from "../../../game/battle";
import { FALL_BUCKLE, FALL_TIME } from "../../towerCollapse";
import type { DyingView, EntityView } from "../common";
import { HEAP, PART, STAGE_FALL, keepUniformsOf } from "./towerCraft";
import { TOWER_FLASH_GAP, buildTowerMesh, towerKeepUniforms, towersOnEvent, updateTower, updateTowerDeath } from "./towers";

vi.mock("../../quality", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../quality")>()), particleScale: () => 1 }));

beforeEach(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterEach(() => vi.unstubAllGlobals());

type Effect = { ttl: number; update: (frac: number) => void };

/** A scene with just enough of Battle3D for a tower to stand, be hit and fall; it keeps every particle it is given. */
function stage() {
  const spawned: { kind: string; s: ParticleSpec }[] = [];
  const balls: BallSpec[] = [];
  const presets: string[] = [];
  const effects: Effect[] = [];
  let shaken = 0;
  let dice = 0;
  const cam = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
  cam.position.set(0, 30, 26);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const entities: Entity[] = [];
  const b = {
    scene: new THREE.Scene(),
    camera: cam,
    renderer: { domElement: { clientHeight: 720, clientWidth: 390 }, shadowMap: { needsUpdate: false } },
    rubble: [] as THREE.Object3D[],
    byId: new Map<number, Entity>(),
    syncState: { time: 1, entities },
    hitStop: { punch() {} },
    shakeCtl: { add: (a: number) => void (shaken += a), raise: (a: number) => void (shaken = Math.max(shaken, a)) },
    addEffect: (_o: THREE.Object3D, ttl: number, update: (frac: number) => void) => effects.push({ ttl, update }),
    fx: {
      emit: (p: string) => presets.push(p),
      emitWorld: (p: string) => presets.push(p),
      decal() {},
      crown() {},
      scale: () => 1,
      rand: () => (dice = (dice * 16807 + 11) % 2147483647) / 2147483647,
      dustColor: () => 0xe8dcc0,
      stage: { ball: (s: BallSpec) => balls.push({ ...s }) },
      spawn: (kind: string, s: ParticleSpec) => spawned.push({ kind, s: { ...s } }),
    },
  } as unknown as Battle3D;
  return { b, spawned, balls, presets, effects, entities, shaken: () => shaken };
}

const tower = (hp = 2000): Entity =>
  ({ id: 2, side: "enemy", kind: "princess-tower", hp, maxHp: 2000, x: 3.5, y: 6.5, active: true, radius: 1.5, cooldown: 0, hitSpeed: 0.8, targetId: null }) as unknown as Entity;

function stand(st: ReturnType<typeof stage>, e: Entity): EntityView {
  const v = buildTowerMesh(e);
  st.b.scene.add(v.root);
  v.root.position.set(e.x - 9, 0, e.y - 16);
  st.entities.push(e);
  updateTower(st.b, v, e, 1 / 60);
  return v;
}

describe("a crown tower takes a blow", () => {
  it("throws chips from the side it was struck, toward the attacker", () => {
    const st = stage();
    const e = tower();
    const v = stand(st, e);
    // A fighter on the tower's right (arena x grows to the right).
    st.entities.push({ id: 9, side: "player", kind: "troop", hp: 100, x: 6, y: 6.5, radius: 0.5, targetId: 2, cooldown: 1, hitSpeed: 1, attackRange: 1.2 } as unknown as Entity);
    e.hp -= 200;
    updateTower(st.b, v, e, 1 / 60);
    const chips = st.spawned.filter((p) => p.s.vy > 0);
    expect(chips.length).toBeGreaterThanOrEqual(3);
    for (const { s } of chips) expect(s.x).toBeGreaterThan(3.5 - 9 + 0.6);
    const mean = chips.reduce((a, p) => a + p.s.vx, 0) / chips.length;
    expect(mean).toBeGreaterThan(0.5);
    // A small blow never shakes the screen.
    expect(st.shaken()).toBe(0);
  });

  it("flashes under three times a second however many blows land, and only by the blow", () => {
    expect(TOWER_FLASH_GAP).toBeGreaterThan(1 / 3);
    const st = stage();
    const e = tower();
    const v = stand(st, e);
    const hit = towerKeepUniforms(v)!.uHit.value;
    let lit = 0;
    let was = false;
    for (let i = 0; i < 120; i++) {
      // Four blows between two frames of a flash's length: animate.ts restarts the flash each time.
      if (i % 4 === 0) {
        e.hp -= 1;
        v.flashT = 0.22;
      } else v.flashT = Math.max(0, v.flashT - 1 / 60);
      updateTower(st.b, v, e, 1 / 60);
      const near = hit.w > 0 && hit.length() < 20;
      if (near && !was) lit++;
      was = near;
    }
    expect(lit).toBeGreaterThan(2);
    expect(lit).toBeLessThanOrEqual(6); // two seconds
  });

  it("turns through its three stages with its health, and starts hurt without a burst when the battle does", () => {
    const st = stage();
    const e = tower();
    const v = stand(st, e);
    const u = towerKeepUniforms(v)!;
    for (const [hp, stageWant] of [[1400, 0], [1300, 1], [600, 2], [200, 3]] as const) {
      e.hp = hp;
      updateTower(st.b, v, e, 1 / 60);
      expect(u.uStage.value, `${hp} left`).toBe(stageWant);
    }
    const quiet = stage();
    const hurt = stand(quiet, tower(500));
    expect(towerKeepUniforms(hurt)!.uStage.value).toBe(2);
    expect(quiet.spawned).toHaveLength(0);
    expect(quiet.shaken()).toBe(0);
    // The next battle builds its towers new: whole again.
    expect(towerKeepUniforms(stand(stage(), tower()))!.uStage.value).toBe(0);
  });
});

describe("a crown tower falls", () => {
  function fall() {
    const st = stage();
    const e = tower(10);
    const v = stand(st, e);
    towersOnEvent(st.b, { type: "death", kind: "princess-tower", cardId: null, side: "enemy", x: 3.5, y: 6.5 } as never);
    const pile = st.b.rubble[0] as THREE.Group;
    const [stump, heap] = pile.children as THREE.Mesh[];
    const d: DyingView = { view: v, t: 0, duration: 1, topple: 0, fadeMats: [v.root.children[0]].map((m) => (m as THREE.Mesh).material as never) };
    /** Every frame as scene3d.render plays it: effects first, then the dying views. */
    const play = (until: number, dt = 1 / 30): void => {
      while (d.t < until - 1e-9) {
        const t = d.t + dt;
        for (const f of st.effects) if (t < f.ttl) f.update(1 - t / f.ttl);
        d.t = t;
        if (t < d.duration) updateTowerDeath(d, t / d.duration);
      }
    };
    return { st, v, d, stump, heap, play, pose: keepUniformsOf(heap)!.uPose.value };
  }

  it("the standing roofs hand over to the heap's in one frame: never two, never none", () => {
    const { v, play, pose } = fall();
    const keep = towerKeepUniforms(v)!;
    const heapRoof = (): number => Math.hypot(pose[HEAP.caps * 16], pose[HEAP.caps * 16 + 1], pose[HEAP.caps * 16 + 2]);
    let handed = 0;
    for (let t = 1 / 30; t < 0.6; t += 1 / 30) {
      play(t);
      const onKeep = keep.uStage.value < STAGE_FALL;
      expect(heapRoof() > 0.5, `t ${t.toFixed(2)}`).toBe(!onKeep);
      if (!onKeep) handed++;
      if (t < FALL_BUCKLE - 0.02) expect(onKeep).toBe(true);
    }
    expect(handed).toBeGreaterThan(5);
  });

  it("its walls are gone and every piece lies still by the end, whatever the frame rate", () => {
    const smooth = fall();
    smooth.play(FALL_TIME + 0.3, 1 / 60);
    const jerky = fall();
    jerky.play(FALL_TIME + 0.3, 0.25); // the longest frame the game ever plays
    expect(smooth.stump.visible).toBe(true);
    [...smooth.pose].forEach((x, i) => expect(jerky.pose[i], `element ${i}`).toBeCloseTo(x, 5));
    // The keep never fades or turns see-through (that would build a new shader mid-battle).
    const mat = (smooth.v.root.children[0] as THREE.Mesh).material as THREE.Material;
    expect(mat.transparent).toBe(false);
    expect(mat.opacity).toBe(1);
    expect(smooth.d.duration).toBeLessThan(0.8);
  });

  it("its dust is low, stays at its own depth and clears in under 0.8 s, so it never hides a troop for long", () => {
    const { st, play } = fall();
    play(FALL_TIME + 0.3);
    const dust = st.balls;
    expect(dust.length).toBeGreaterThan(10);
    for (const s of dust) {
      expect(s.delay + s.life).toBeLessThan(0.8);
      expect(s.push).toBe(0);
      expect(s.y).toBeLessThan(0.5);
    }
    expect(st.presets).not.toContain("smoke-column");
  });

  it("nobody takes a ruin for a tower: once the crown is out it goes dull and dusty, and a standing tower never does", async () => {
    const { RUIN_DUST, RUIN_STONE, RUIN_TEAM } = await import("./towerCraft");
    const { v, stump, heap, play } = fall();
    const dull = (): number[] => [stump, heap].map((m) => keepUniformsOf(m)!.uRuin.value.w);
    expect(towerKeepUniforms(v)!.uRuin.value.w).toBe(0);
    play(0.7);
    expect(dull()).toEqual([0, 0]); // the tumble keeps its colours
    play(FALL_TIME);
    expect(dull()).toEqual([1, 1]);
    // Roof red under a third as strong as a living tower's, and the stone a good third darker (as the shader mixes them).
    const team = new THREE.Color(0xe53935);
    const grey = 0.3 * team.r + 0.59 * team.g + 0.11 * team.b;
    const dust = keepUniformsOf(heap)!.uRuin.value;
    const mix = (c: number, d: number): number => ((grey + (c - grey) * RUIN_TEAM) * (1 - RUIN_DUST) + d * RUIN_DUST) * 0.78;
    const red = mix(team.r, dust.x) - Math.max(mix(team.g, dust.y), mix(team.b, dust.z));
    expect(red).toBeLessThan((team.r - Math.max(team.g, team.b)) / 3);
    expect(RUIN_STONE).toBeLessThanOrEqual(0.67);
  });

  it("a ruin with no fall to play (a battle opened with the tower already down) lies finished", async () => {
    const { dropRubble } = await import("./towers");
    const st = stage();
    const pile = dropRubble(st.b, 3.5, 6.5, false, "enemy");
    const pose = keepUniformsOf(pile.children[1])!.uPose.value;
    for (let i = HEAP.caps; i < HEAP.caps + 4; i++) {
      expect(Math.hypot(pose[i * 16], pose[i * 16 + 1], pose[i * 16 + 2])).toBeCloseTo(1, 5);
      expect(pose[i * 16 + 13]).toBeLessThan(1.7); // low
    }
    expect(PART.capBR - PART.capFL).toBe(3);
  });
});
