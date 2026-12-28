import { describe, expect, it, vi } from "vitest";
import type { BattleEvent, Entity } from "../../../game/battle";
import { getCard } from "../../../game/cards";
import { buildTroop } from "../../characters3d";
import type { Battle3D } from "../../scene3d";
import { SWARM_PUFF_CAP } from "../../swarmFx";
import { fxTeamColor } from "../fx/spells";
import { dropLanded, isFrozen, setFrozen, viewsOnEvent, type TroopAnim } from "./animate";

/** Just enough of a battle view for the status code. */
function fakeScene(time: number) {
  const emit = vi.fn();
  const b = {
    syncState: { time },
    byId: new Map<number, Entity>(),
    fx: { emit },
    hitStop: { punch: vi.fn(), active: false },
  } as unknown as Battle3D;
  return { b, emit };
}

function troop(x: number, y: number, stunTimer: number): Entity {
  return { kind: "troop", side: "enemy", x, y, radius: 0.5, stunTimer } as unknown as Entity;
}

function anim(): TroopAnim {
  return { frozen: false, ice: null } as unknown as TroopAnim;
}

/** One frame of the status block as updateTroop runs it. */
function frame(b: Battle3D, a: TroopAnim, rig: ReturnType<typeof buildTroop>, e: Entity): boolean {
  const frozen = isFrozen(b, e);
  setFrozen(b, a, rig, e, frozen);
  return frozen;
}

describe("freeze vs stun", () => {
  it("an on-hit stun of exactly one second dazes without icing over", () => {
    const ew = getCard("electro-wizard");
    if (ew.kind !== "troop") throw new Error("electro-wizard troop");
    const { b, emit } = fakeScene(10);
    const rig = buildTroop("knight");
    const a = anim();
    const e = troop(9, 20, 1); // the longest on-hit stun the game has had
    expect(ew.unit.stunOnHit).toBeLessThanOrEqual(1);
    expect(frame(b, a, rig, e)).toBe(false);
    expect(a.ice).toBeNull();
    e.stunTimer = 0;
    expect(frame(b, a, rig, e)).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it("a Freeze spell ices the units it caught and shards burst on thaw", () => {
    const { b, emit } = fakeScene(10);
    const freeze = getCard("freeze");
    const ev: BattleEvent = { type: "spell", side: "player", cardId: "freeze", x: 9, y: 20 };
    viewsOnEvent(b, ev);
    const rig = buildTroop("knight");
    const a = anim();
    const caught = troop(9.5, 20, freeze.kind === "spell" ? freeze.stunSeconds : 4);
    expect(frame(b, a, rig, caught)).toBe(true);
    expect(a.ice?.length).toBeGreaterThan(0);
    expect(a.ice!.every((m) => m.visible)).toBe(true);
    caught.stunTimer = 0;
    expect(frame(b, a, rig, caught)).toBe(false);
    expect(a.ice!.every((m) => !m.visible)).toBe(true);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0][0]).toBe("chips");

    // Stunned outside the blast: a daze, not ice.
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
