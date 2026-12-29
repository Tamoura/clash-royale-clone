import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { BattleEvent, Entity } from "../../../game/battle";
import { getCard } from "../../../game/cards";
import { buildTroop } from "../../characters3d";
import type { Battle3D } from "../../scene3d";
import { SWARM_PUFF_CAP } from "../../swarmFx";
import { fxTeamColor } from "../fx/spells";
import { faceOf } from "../../anim/face";
import type { EntityView } from "../common";
import type { FaceLayer } from "../fx/faces";
import type { VfxPart, VfxPool } from "../fx/pool";
import { dropLanded, isFrozen, viewsOnEvent } from "./animate";
import { endMood, initMoods, moodOf, moodsOnEvent, playMood } from "./moods";

beforeAll(() => {
  // No canvas in node: the eyes' picture stays blank (faces.ts draws only where it can).
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
});
afterAll(() => vi.unstubAllGlobals());

/** Just enough of a battle view for the status code. */
function fakeScene(time: number) {
  const emit = vi.fn();
  const fx = { emit, emitWorld: vi.fn(), spawn: vi.fn(), parts: [] as VfxPart[] };
  const b = {
    syncState: { time },
    byId: new Map<number, Entity>(),
    fx,
    scene: new THREE.Scene(),
    hitStop: { punch: vi.fn(), active: false },
  } as unknown as Battle3D;
  initMoods(b, fx as unknown as VfxPool, false);
  return { b, emit, fx };
}

function troop(x: number, y: number, stunTimer: number, side = "enemy", id = 3): Entity {
  return { id, kind: "troop", side, x, y, radius: 0.5, stunTimer } as unknown as Entity;
}

function viewOf(): EntityView {
  const rig = buildTroop("knight");
  const root = new THREE.Group();
  root.add(rig.group);
  return { root, rig, isTroop: true, anim: { face: faceOf(rig.group) } } as unknown as EntityView;
}

/** One frame of the status block as updateTroop runs it; returns the mood and how many drawings (eyes, ice) it put up. */
function frame(b: Battle3D, view: EntityView, e: Entity, clock = b.syncState.time) {
  const frozen = isFrozen(b, e);
  view.rig!.group.position.set(0, 0, 0);
  view.rig!.group.rotation.set(0, 0, 0);
  playMood(b, view, e, { clock, stunned: e.stunTimer > 0, frozen, raged: false, busy: 0, move: true });
  const layer = (b.fx as unknown as { parts: FaceLayer[] }).parts[0];
  layer.flush();
  return { frozen, mood: moodOf(view), drawn: layer.mesh.visible ? (layer.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount : 0 };
}

describe("freeze vs stun", () => {
  it("an on-hit stun of exactly one second jolts without icing over", () => {
    const ew = getCard("electro-wizard");
    if (ew.kind !== "troop") throw new Error("electro-wizard troop");
    const { b, emit } = fakeScene(10);
    const view = viewOf();
    const e = troop(9, 20, 1); // the longest on-hit stun the game has had
    expect(ew.unit.stunOnHit).toBeLessThanOrEqual(1);
    expect(frame(b, view, e)).toMatchObject({ frozen: false, mood: "jolt" });
    e.stunTimer = 0;
    expect(frame(b, view, e, 11).mood).toBe("jolt"); // springing back
    expect(frame(b, view, e, 12)).toMatchObject({ mood: null, drawn: 0 });
    expect(emit).not.toHaveBeenCalled();
  });

  it("a Freeze spell stands the units it caught in a block of ice, and shards burst on thaw", () => {
    const { b, emit } = fakeScene(10);
    const freeze = getCard("freeze");
    const ev: BattleEvent = { type: "spell", side: "player", cardId: "freeze", x: 9, y: 20 };
    viewsOnEvent(b, ev);
    const view = viewOf();
    const caught = troop(9.5, 20, freeze.kind === "spell" ? freeze.stunSeconds : 4);
    const held = frame(b, view, caught);
    expect(held).toMatchObject({ frozen: true, mood: "ice" });
    expect(held.drawn).toBeGreaterThan(0);
    expect(emit).not.toHaveBeenCalled();
    caught.stunTimer = 0;
    expect(frame(b, view, caught, 14).frozen).toBe(false);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0][0]).toBe("chips");
    expect(frame(b, view, caught, 16)).toMatchObject({ mood: null, drawn: 0 });

    // Stunned outside the blast: a jolt, not ice.
    const far = troop(2, 5, 1);
    expect(isFrozen(b, far)).toBe(false);
  });

  it("an expired freeze zone no longer ices a fresh stun", () => {
    const { b } = fakeScene(10);
    viewsOnEvent(b, { type: "spell", side: "player", cardId: "freeze", x: 9, y: 20 });
    (b.syncState as { time: number }).time = 30;
    expect(isFrozen(b, troop(9, 20, 1))).toBe(false);
  });
});

describe("whoever lives through a spell shows it", () => {
  const cast = (cardId: "fireball" | "arrows" | "heal" | "tornado" | "comet", type: "spell" | "spell-land" = "spell"): BattleEvent =>
    ({ type, side: "player", cardId, x: 9, y: 20 }) as BattleEvent;

  it("each spell its own mood, for those it is meant for, inside its circle", () => {
    const { b } = fakeScene(10);
    const near = troop(9.5, 20, 0);
    const far = troop(2, 5, 0, "enemy", 4);
    const mine = troop(9, 21, 0, "player", 5);
    const views = new Map([near, far, mine].map((e) => [e, viewOf()]));
    for (const e of views.keys()) b.byId.set(e.id, e);
    const after = (ev: BattleEvent): (string | null)[] => {
      for (const v of views.values()) endMood(v);
      moodsOnEvent(b, ev, 10, (e) => views.get(e));
      return [near, far, mine].map((e) => moodOf(views.get(e)!));
    };
    expect(after(cast("fireball"))).toEqual(["soot", null, null]);
    expect(after(cast("arrows"))).toEqual(["duck", null, null]);
    expect(after(cast("tornado"))).toEqual(["dizzy", null, null]);
    expect(after(cast("heal"))).toEqual([null, null, "glee"]);
    // The Comet leaves its soot when it lands, not when it is cast.
    expect(after(cast("comet"))).toEqual([null, null, null]);
    expect(after(cast("comet", "spell-land"))).toEqual(["soot", null, null]);
  });

  it("one the blast pushed out of its circle is sooty too, one that stood just outside is not", () => {
    const { b } = fakeScene(10);
    const { radius } = getCard("fireball") as { radius: number };
    const hit = { ...troop(9 + radius + 0.5 + 0.6, 20, 0), hp: 50 } as Entity;
    const by = { ...troop(9 - radius - 0.5 - 0.6, 20, 0, "enemy", 4), hp: 100 } as Entity;
    const views = new Map([hit, by].map((e) => [e, Object.assign(viewOf(), { lastHp: 100 })]));
    for (const e of views.keys()) b.byId.set(e.id, e);
    moodsOnEvent(b, cast("fireball"), 10, (e) => views.get(e));
    expect([hit, by].map((e) => moodOf(views.get(e)!))).toEqual(["soot", null]);
  });

  it("ice holds whatever else comes", () => {
    const { b } = fakeScene(10);
    viewsOnEvent(b, { type: "spell", side: "player", cardId: "freeze", x: 9, y: 20 });
    const e = troop(9, 20, 4);
    const view = viewOf();
    b.byId.set(e.id, e);
    frame(b, view, e);
    moodsOnEvent(b, cast("fireball"), 10, () => view);
    expect(moodOf(view)).toBe("ice");
  });

  it("the body is bent, never the spot: the root stays where the battle says", () => {
    const { b } = fakeScene(10);
    const e = troop(9, 20, 0);
    const view = viewOf();
    view.root.position.set(1, 0, 2);
    b.byId.set(e.id, e);
    moodsOnEvent(b, cast("tornado"), 10, () => view);
    let bent = 0;
    for (let t = 10; t < 13; t += 1 / 30) {
      frame(b, view, e, t);
      expect(view.root.position.toArray()).toEqual([1, 0, 2]);
      bent = Math.max(bent, Math.abs(view.rig!.group.rotation.z));
    }
    expect(bent).toBeGreaterThan(0.1);
  });
});

describe("sun-offset blob shadows (art bible 5: L1-L4 have no real troop shadow)", () => {
  it("stays centred where the shadow map draws real troop shadows", async () => {
    const { sunBlobOffset } = await import("./animate");
    expect(sunBlobOffset(2.5, true)).toEqual({ x: 0, z: 0, stretch: 1 });
  });

  it("slides away from the sun (to the right on screen, like the shadow map's) and stays under the feet", async () => {
    const { sunBlobOffset, SUN_BLOB_SHARE } = await import("./animate");
    const { SHADOW_SLOPE } = await import("../sky");
    const o = sunBlobOffset(2.5, false);
    // The light rig's sun stands to the left (sky.ts LIGHT_RIG): shadows fall mostly to +x.
    expect(o.x).toBeGreaterThan(0);
    expect(Math.abs(o.z)).toBeLessThan(o.x);
    expect(Math.hypot(o.x, o.z)).toBeCloseTo(SHADOW_SLOPE.length() * 2.5 * SUN_BLOB_SHARE, 9);
    // A standard troop's blob (about 1.2 to 1.6 world units across) still overlaps its feet.
    expect(Math.hypot(o.x, o.z)).toBeLessThan(0.8);
    expect(o.stretch).toBeGreaterThan(1);
    // Taller units throw it further.
    expect(Math.hypot(sunBlobOffset(3.6, false).x, sunBlobOffset(3.6, false).z)).toBeGreaterThan(Math.hypot(o.x, o.z));
  });
});

describe("a troop dropped in from the sky lands", () => {
  function landing() {
    const emit = vi.fn();
    const spawn = vi.fn();
    const decal = vi.fn();
    const add = vi.fn();
    const b = { fx: { emit, spawn, decal, now: 4, rand: () => 0.5, scale: () => 1, floorColor: () => 0x9a8a6a, dustColor: () => 0xe8dcc0 }, shakeCtl: { add } } as unknown as Battle3D;
    const names = (): string[] => emit.mock.calls.map((c) => c[0] as string);
    const opts = (i: number): { color: number; radius: number; count: number } => emit.mock.calls[i][3];
    return { b, names, opts, spawn, decal, add };
  }
  const unit = (id: "skeleton-army" | "bats" | "knight", radius?: number): Entity => {
    const card = getCard(id);
    if (card.kind !== "troop") throw new Error(id);
    return { kind: "troop", side: "player", x: 4, y: 20, radius: radius ?? card.unit.radius, cardId: id } as unknown as Entity;
  };

  it("one of a swarm lands with a soft puff and a small hoop, both in its team's colour, not a big landing's dust", () => {
    for (const id of ["skeleton-army", "bats"] as const) {
      const l = landing();
      dropLanded(l.b, {}, unit(id), false);
      expect(l.names(), id).toEqual(["swarm-puff", "hit-hoop"]);
      expect(l.opts(1).color).toBe(fxTeamColor("player"));
      expect(l.opts(1).radius).toBeLessThan(0.8);
    }
  });

  it("a whole swarm landing at once shows only a few puffs and hoops (the gate)", () => {
    const l = landing();
    for (let i = 0; i < 15; i++) dropLanded(l.b, {}, unit("skeleton-army"), false);
    expect(l.names().filter((n) => n === "swarm-puff")).toHaveLength(SWARM_PUFF_CAP);
    expect(l.names().filter((n) => n === "hit-hoop")).toHaveLength(SWARM_PUFF_CAP);
    expect(l.names()).not.toContain("hit-dust");
  });

  it("a Knight lands in floor dust inside a hoop of his team's colour; a card with its own colour adds a hoop in it", () => {
    const l = landing();
    dropLanded(l.b, { spawnColor: 0x123456, spawnBurst: 0.45 }, unit("knight"), false);
    expect(l.names()).toEqual(["hit-dust", "hit-hoop"]);
    expect(l.opts(1).color).toBe(fxTeamColor("player"));
    const own = landing();
    dropLanded(own.b, { spawnColor: 0x123456, spawnBurst: 0.85 }, unit("knight"), false);
    expect(own.names()).toEqual(["hit-dust", "hit-hoop", "hit-hoop"]);
    expect(own.opts(2).color).toBe(0x123456);
  });

  it("a heavy one lands in more: a bigger hoop, more dust, clods, a cracked floor and a nudge of the camera", () => {
    const light = landing();
    dropLanded(light.b, {}, unit("knight"), false);
    expect(light.spawn).not.toHaveBeenCalled();
    expect(light.decal).not.toHaveBeenCalled();
    const heavy = landing();
    dropLanded(heavy.b, {}, unit("knight", 0.95), true);
    expect(heavy.opts(1).radius).toBeGreaterThan(light.opts(1).radius);
    expect(heavy.opts(0).count).toBeGreaterThan(light.opts(0).count);
    expect(heavy.spawn).toHaveBeenCalled();
    expect(heavy.decal).toHaveBeenCalledTimes(1);
    expect(heavy.add).toHaveBeenCalledTimes(1);
  });
});
