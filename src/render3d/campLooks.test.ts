/**
 * The Tombstone card is a camp in both editions (the Classic Bone Camp, the
 * Golden Age المعسكر), never a grave: its units march out of its door
 * instead of rising from the ground, and it folds up in canvas scraps
 * instead of a tower's dust. Render only: the sim (src/game) is untouched,
 * so these read the sim's own entities and events.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createBattle, deployCard, type BattleEvent, type BattleState } from "../game/battle";
import { createHand } from "../game/hand";
import { tick } from "../game/sim";
import { SIM_DT } from "./anim/interp";
import type { Battle3D } from "./scene3d";
import {
  CAMP_CARD,
  CAMP_DOOR,
  CAMP_FALL_WINDOW,
  CAMP_REACH,
  campDoorFor,
  campDoorTile,
  fromCamp,
  isCamp,
  spawnRecipe,
  spawnRecipeFor,
  type CampFall,
} from "./spawnfx";

vi.mock("./quality", () => ({ particleScale: () => 1 }));

// vitest runs in node: a do-nothing 2D canvas for the particle atlases.
beforeAll(() => {
  const ctx = (): CanvasRenderingContext2D =>
    new Proxy({} as Record<string | symbol, unknown>, {
      get(t, prop) {
        if (prop in t) return t[prop];
        if (prop === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        if (prop === "measureText") return () => ({ width: 40 });
        if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
      set(t, prop, v) {
        t[prop] = v;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("document", { createElement: () => ({ width: 300, height: 150, getContext: ctx }) });
});

/** A battle where the player has just put a camp down at (x, y). */
function withCamp(x: number, y: number): BattleState {
  const b = createBattle();
  b.player.hand = createHand(["tombstone", "knight", "archers", "giant", "fireball", "musketeer", "zap", "bats"]);
  b.player.elixir = { amount: 10 };
  expect(deployCard(b, "player", "tombstone", x, y)).toBe(true);
  return b;
}

function runUntil(b: BattleState, done: () => boolean, seconds: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < seconds && !done(); t += SIM_DT) {
    tick(b, SIM_DT);
    events.push(...b.events);
  }
  return events;
}

describe("a camp's units march out of its door", () => {
  it("the card whose building is a camp is the Tombstone, by id", () => {
    expect(CAMP_CARD).toBe("tombstone");
    expect(isCamp("tombstone")).toBe(true);
    expect(isCamp("cannon")).toBe(false);
    expect(isCamp(null)).toBe(false);
  });

  it("drop out of the camp, while a Skeletons card from the hand and a Witch's still enter their own way", () => {
    expect(spawnRecipeFor("skeletons", "tombstone").kind).toBe("drop");
    // Unchanged for every other source.
    expect(spawnRecipeFor("skeletons", "skeletons")).toEqual(spawnRecipe("skeletons"));
    expect(spawnRecipeFor("skeletons", "witch")).toEqual(spawnRecipe("skeletons"));
    expect(spawnRecipeFor("skeleton-army", "skeleton-army")).toEqual(spawnRecipe("skeleton-army"));
    expect(spawnRecipeFor("knight", null)).toEqual(spawnRecipe("knight"));
    // No green grave glow on the way out.
    expect(spawnRecipeFor("skeletons", "tombstone").color).not.toBe(spawnRecipe("skeletons").color);
  });

  it("the sim's own wave from a camp is marked as the camp's, and comes out of the door facing the enemy", () => {
    const b = withCamp(6, 22);
    const camp = b.entities.find((e) => e.kind === "building" && e.cardId === "tombstone")!;
    runUntil(b, () => b.entities.some((e) => e.cardId === "skeletons"), 3);
    const wave = b.entities.filter((e) => e.cardId === "skeletons");
    expect(wave.length).toBeGreaterThan(0);
    for (const s of wave) {
      expect(fromCamp(s.sourceCardId)).toBe(true);
      expect(spawnRecipeFor(s.cardId, s.sourceCardId).kind).toBe("drop");
      const door = campDoorFor(s, b.entities, [], b.time)!;
      expect(door).not.toBeNull();
      // The player's camp sends its units up the field (toward the enemy): its far door.
      expect(door.x).toBe(camp.x);
      expect(door.y).toBeCloseTo(camp.y - CAMP_DOOR);
    }
  });

  it("an enemy camp's units come out of its near door, and never out of the other side's camp", () => {
    expect(campDoorTile(12, 10, 12.3, 11.1)).toEqual({ x: 12, y: 10 + CAMP_DOOR });
    expect(campDoorTile(6, 22, 5.7, 20.9)).toEqual({ x: 6, y: 22 - CAMP_DOOR });
    const camps = [{ kind: "building", cardId: "tombstone" as const, x: 9, y: 16, side: "enemy" as const }];
    expect(campDoorFor({ x: 9, y: 17, side: "player" }, camps, [], 0)).toBeNull();
    expect(campDoorFor({ x: 9, y: 17, side: "enemy" }, camps, [], 0)).toEqual({ x: 9, y: 16 + CAMP_DOOR });
    // Too far away to be the camp's: it drops in like anyone else.
    expect(campDoorFor({ x: 9, y: 16 + CAMP_REACH + 0.5, side: "enemy" }, camps, [], 0)).toBeNull();
    // A cannon is not a camp.
    expect(campDoorFor({ x: 9, y: 17, side: "enemy" }, [{ ...camps[0], cardId: "cannon" as const }], [], 0)).toBeNull();
  });

  it("the units a camp releases as it folds hop out of where it stood, for a moment only", () => {
    const b = withCamp(12, 24);
    const camp = b.entities.find((e) => e.kind === "building" && e.cardId === "tombstone")!;
    camp.hp = 0;
    const events = runUntil(b, () => !b.entities.includes(camp), 1);
    const fell = events.find((ev): ev is Extract<BattleEvent, { type: "death" }> => ev.type === "death" && ev.kind === "building");
    expect(fell?.cardId).toBe("tombstone");
    const released = b.entities.filter((e) => e.cardId === "skeletons" && fromCamp(e.sourceCardId));
    expect(released).toHaveLength(4);
    const falls: CampFall[] = [{ x: fell!.x, y: fell!.y, side: fell!.side, at: b.time }];
    for (const s of released) expect(campDoorFor(s, b.entities, falls, b.time)).not.toBeNull();
    // Long after the fall, nothing comes out of it any more.
    expect(campDoorFor(released[0], b.entities, falls, b.time + CAMP_FALL_WINDOW + 0.1)).toBeNull();
  });
});

describe("a camp folds up, it does not crumble like a tower", () => {
  function fakeBattle(): { b: Battle3D; emitted: { preset: string; color?: number }[] } {
    const emitted: { preset: string; color?: number }[] = [];
    const fx = {
      emit: (preset: string, _x: number, _y: number, opts?: { color?: number }) => emitted.push({ preset, color: opts?.color }),
      emitWorld: (preset: string) => emitted.push({ preset }),
      decal: () => undefined,
      shake: () => undefined,
    };
    return { b: { scene: new THREE.Scene(), fx } as unknown as Battle3D, emitted };
  }

  it("canvas scraps and a little dust for a camp; dust alone for any other building", async () => {
    const { towersOnEvent } = await import("./scene/views/towers");
    const { campCanvas } = await import("./scene/fx/effects");
    const camp = fakeBattle();
    towersOnEvent(camp.b, { type: "death", kind: "building", cardId: "tombstone", side: "player", x: 6, y: 22 });
    expect(camp.emitted.map((e) => e.preset)).toEqual(["smoke", "deflate"]);
    expect(camp.emitted[1].color).toBe(campCanvas());
    const cannon = fakeBattle();
    towersOnEvent(cannon.b, { type: "death", kind: "building", cardId: "cannon", side: "player", x: 6, y: 22 });
    expect(cannon.emitted.map((e) => e.preset)).toEqual(["smoke"]);
  });

  it("its canvas is a warm cream (never a grave's grey or green)", async () => {
    const { campCanvas } = await import("./scene/fx/effects");
    const c = new THREE.Color(campCanvas());
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.l).toBeGreaterThan(0.75);
    expect(c.r).toBeGreaterThan(c.b);
  });
});
