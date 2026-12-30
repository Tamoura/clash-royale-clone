import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createBattle, spawnUnits, type BattleState, type Entity } from "../../../game/battle";
import type { CardId } from "../../../game/cards";
import { tick } from "../../../game/sim";
import { MOOD_TIME } from "../../anim/moods";
import type { Baked } from "../../cast/bake";
import { BONES, BONE_INDEX, clips, type Source } from "../../cast/loader";
import { MATE_HOVER } from "../../cast/mates";
import { moveContact } from "../../cast/moves";
import { makeUnit, type KitUnit } from "../../cast/unit";
import { CLASSIC } from "../../cast/variants.classic";
import type { Battle3D } from "../../scene3d";
import { disposeDeep, type EntityView } from "../common";
import type { FaceLayer } from "../fx/faces";
import type { VfxPart, VfxPool } from "../fx/pool";
import { updateTroop, viewsOnEvent } from "./animate";
import { SWARM_ICE, initMoods, moodOf } from "./moods";
import { buildTroopMesh } from "./troops";

/*
 * Whole troops in a real battle, drawn frame by frame (updateTroop) with the
 * drawing itself left out: what the parts do together.
 */

const DT = 1 / 60;
const SIM = 1 / 30;

beforeAll(() => {
  // Enough of a canvas for the discs and the bars.
  const ctx: object = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 1 }) : k === "createImageData" || k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : () => ({ addColorStop() {} })), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  for (const name of ["Idle", "Walking_A", "Hit_A", "Death_A"]) if (!clips.has(name)) clips.set(name, new THREE.AnimationClip(name, 1, []));
});
afterAll(() => vi.unstubAllGlobals());

/** The 23 bones in their real chain, a little way from each other (no pack in node). */
function source(): Source {
  const under: Record<string, string> = { hips: "root", spine: "hips", chest: "spine", head: "chest", upperlegl: "hips", upperlegr: "hips" };
  const chain = (names: string[]): void => names.forEach((n, i) => i && (under[n] = names[i - 1]));
  for (const s of ["l", "r"]) {
    chain(["chest", `upperarm${s}`, `lowerarm${s}`, `wrist${s}`, `hand${s}`, `handslot${s}`]);
    chain(["hips", `upperleg${s}`, `lowerleg${s}`, `foot${s}`, `toes${s}`]);
  }
  const bones = BONES.map((name) => Object.assign(new THREE.Bone(), { name }));
  for (const b of bones) {
    b.position.set(b.name.endsWith("l") ? 0.2 : b.name.endsWith("r") ? -0.2 : 0, 0.2, 0);
    if (under[b.name]) bones[BONE_INDEX.get(under[b.name])!].add(b);
  }
  return { rig: bones[0], image: null as unknown as CanvasImageSource, bones, inverses: bones.map(() => new THREE.Matrix4()), remap: [] };
}

function figure(id: CardId): KitUnit {
  const baked: Baked = { geometry: new THREE.BufferGeometry(), top: 2.3, halfWidth: 0.6, bodyCount: 0, vertices: 0, atlas: new THREE.Texture(), tip: new THREE.Vector3(0, 1.4, 0) };
  return makeUnit(id, CLASSIC[id], baked, source(), "player", "");
}

/** A battle and its drawing: `run` steps both as main.ts does, 60 frames a second. */
class Stage {
  readonly battle: BattleState = createBattle();
  readonly views = new Map<number, EntityView>();
  readonly layer: FaceLayer;
  readonly fx: { now: number; parts: VfxPart[] };
  readonly b: Battle3D;
  private acc = 0;

  constructor() {
    for (const s of ["player", "enemy"] as const) this.battle[s].elixir = { ...this.battle[s].elixir, amount: 0 };
    for (const e of this.battle.entities) e.damage = 0;
    this.fx = new Proxy({ now: 0, parts: [] as VfxPart[] } as object, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => 0.5) }) as Stage["fx"];
    this.b = { syncState: this.battle, byId: new Map(), fx: this.fx, scene: new THREE.Scene(), still: false, hitStop: { punch() {}, active: false }, shakeCtl: { add() {} }, dying: [] } as unknown as Battle3D;
    initMoods(this.b, this.fx as unknown as VfxPool, false);
    this.layer = this.fx.parts[0] as FaceLayer;
  }

  /** Put a card on the field; with `cast` its modelled figure (as the pack would have it). */
  add(side: "player" | "enemy", id: CardId, x: number, y: number, cast = true): Entity[] {
    const had = this.battle.entities.length;
    spawnUnits(this.battle, side, id, x, y);
    const added = this.battle.entities.slice(had);
    for (const e of added) {
      const v = buildTroopMesh(e);
      if (cast) {
        v.kit = figure(id);
        v.rig = null;
        v.lean = new THREE.Group().add(v.kit.group);
        v.root.add(v.lean);
      }
      this.views.set(e.id, v);
    }
    return added;
  }

  frame(dt = DT): void {
    const { battle, b } = this;
    for (this.acc += dt; this.acc >= SIM; this.acc -= SIM) {
      tick(battle, SIM);
      for (const ev of battle.events) viewsOnEvent(b, ev);
      battle.events.length = 0;
    }
    b.byId.clear();
    for (const e of battle.entities) b.byId.set(e.id, e);
    // (As the scene did before round 14's last fixes: the part-tick swings on after the result too.)
    for (const e of battle.entities) if (this.views.has(e.id)) updateTroop(b, this.views.get(e.id)!, e, dt, this.acc / SIM);
    this.fx.now += dt;
    this.layer.flush();
  }
  run(sec: number, each?: () => void): void {
    for (let t = 0; t < sec; t += DT) {
      this.frame();
      each?.();
    }
  }
  /** The heights (tiles) of the lumps of ice in this frame's drawing. */
  lumps(put: () => void = () => this.frame()): number[] {
    const spy = vi.spyOn(this.layer, "ice");
    put();
    const out = spy.mock.calls.map((c) => c[4]);
    spy.mockRestore();
    return out;
  }
  end(): void {
    for (const v of this.views.values()) disposeDeep(v.root);
  }
}

/** Cast a spell on the spot, as the battle tells the drawing of it. */
const cast = (s: Stage, side: "player" | "enemy", cardId: "tornado" | "fireball" | "heal" | "freeze", at: Entity): void => viewsOnEvent(s.b, { type: "spell", side, cardId, x: at.x, y: at.y });

describe("the blow that beats the last one in reach", () => {
  for (const last of [false, true]) {
    it(last ? "swings right through when the battle ends with it" : "swings right through with nobody left to aim at", () => {
      const s = new Stage();
      const [me] = s.add("player", "mini-pekka", 9, 20);
      const [foe] = s.add("enemy", "knight", 9, 17);
      foe.hp = foe.maxHp = 1e6;
      foe.damage = 0;
      const v = s.views.get(me.id)!;
      const u = v.kit!;
      const { attack } = u.actions;
      /** Seconds from the blow in the attack clip. */
      const past = (): number => attack.time - u.strike * attack.getClip().duration;
      for (let i = 0; i < 600 && foe.hp === 1e6; i++) s.frame();
      foe.hp = 1; // the next one beats it
      for (let i = 0; i < 600 && s.battle.entities.includes(foe); i++) s.frame();
      if (last) s.battle.result = { winner: "player", playerCrowns: 3, enemyCrowns: 0 };
      // On the very frame it is gone the blade is down and the body in its lunge.
      expect(past()).toBeGreaterThanOrEqual(0);
      expect(past()).toBeLessThan(0.05);
      expect(v.anim!.pose.strike).toBeGreaterThan(0.85);
      let before = past();
      for (let i = 0; i < 24; i++) {
        s.frame();
        // Never back up to its first beat while it can be seen.
        if (u.weights[2] > 0.1) expect(past(), `frame ${i}`).toBeGreaterThanOrEqual(before - 1e-6);
        before = past();
      }
      expect(before).toBeGreaterThan(0.2);
      s.run(1);
      expect(u.weights[2]).toBeLessThan(0.01);
      s.end();
    });
  }
});

describe("a battle that ends with a troop in a mood", () => {
  for (const spell of ["tornado", "heal", "fireball"] as const) {
    it(`${spell}: the mood runs out all the same, and nothing trembles`, () => {
      const s = new Stage();
      const [e] = s.add("player", "knight", 9, 24);
      s.run(1.5);
      cast(s, spell === "heal" ? "player" : "enemy", spell, e);
      s.run(0.6);
      s.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
      const v = s.views.get(e.id)!;
      const g = v.kit!.group;
      const { time } = s.battle;
      expect(moodOf(v)).not.toBeNull();
      let back = 0;
      let turn = g.rotation.y;
      const first = g.rotation.y;
      s.run(MOOD_TIME[({ tornado: "dizzy", heal: "glee", fireball: "soot" } as const)[spell]] + 0.4, () => {
        if (g.rotation.y < turn - 1e-6 && g.rotation.y > first - 1) back++;
        turn = g.rotation.y;
      });
      expect(s.battle.time).toBe(time);
      expect(moodOf(v)).toBeNull();
      if (spell === "tornado") expect(back).toBe(0);
      expect(v.kit!.soot.value).toBe(0);
      s.end();
    });
  }
});

describe("less motion", () => {
  it("reaches a figure's own blows: the spinner sweeps and nobody's feet leave the ground, on the frame the blow lands all the same", () => {
    for (const calm of [true, false]) {
      vi.stubGlobal("matchMedia", () => ({ matches: calm }));
      const u = figure("valkyrie");
      const clip = u.actions.attack.getClip();
      expect(clip.name).toMatch(calm ? /^slice:.*calm/ : /^whirl:/);
      expect(u.strike).toBe(moveContact(calm ? "slice" : "whirl"));
    }
    vi.stubGlobal("matchMedia", undefined);
  });

  it("reaches the moods: a Tornado neither whirls nor lifts a body, a Heal does not make it hop", () => {
    for (const calm of [true, false]) {
      vi.stubGlobal("matchMedia", () => ({ matches: calm }));
      const s = new Stage();
      (s.b as { still: boolean }).still = calm;
      const [e] = s.add("player", "knight", 9, 24);
      s.run(2);
      const { group } = s.views.get(e.id)!.kit!;
      for (const spell of ["tornado", "heal"] as const) {
        cast(s, spell === "heal" ? "player" : "enemy", spell, e);
        let turned = 0;
        let up = 0;
        s.run(1.5, () => {
          turned = Math.max(turned, Math.abs(group.rotation.y));
          up = Math.max(up, group.position.y);
        });
        if (calm) expect([turned, up], spell).toEqual([0, 0]);
        else expect(Math.max(turned, up), spell).toBeGreaterThan(0.2);
      }
      s.end();
    }
    vi.stubGlobal("matchMedia", undefined);
  });
});

describe("a swarm", () => {
  it("under a Freeze is stuck by its feet, every other one, so its colours and heads stay in sight; anyone bigger stands in a whole block", () => {
    const s = new Stage();
    const pack = s.add("enemy", "skeleton-army", 9, 9);
    s.run(1.5);
    cast(s, "player", "freeze", pack[0]);
    for (const e of pack) e.stunTimer = 4;
    s.run(0.3);
    const low = s.lumps();
    expect(low.length).toBe(pack.filter((e) => e.id % 2).length);
    expect(Math.max(...low)).toBe(SWARM_ICE);
    s.end();

    const t = new Stage();
    const [big] = t.add("enemy", "knight", 9, 9);
    t.run(1.5);
    cast(t, "player", "freeze", big);
    big.stunTimer = 4;
    t.run(0.3);
    const whole = t.lumps();
    expect(whole).toHaveLength(1);
    expect(whole[0]).toBeGreaterThan(t.views.get(big.id)!.kit!.height);
    expect(SWARM_ICE).toBeLessThan(t.views.get(big.id)!.kit!.height / 2);
    t.end();
  });

  it("of bats flies at three heights, bodies and bars alike", () => {
    const s = new Stage();
    const bats = s.add("player", "bats", 9, 24, false);
    s.run(1.6);
    const high = new Map<number, number>();
    for (const e of bats) {
      const v = s.views.get(e.id)!;
      v.root.updateMatrixWorld(true);
      // The body hangs in its lean node at the height that node pivots about.
      expect(v.lean!.position.y, "node").toBeCloseTo(v.rig!.hover!, 1);
      high.set(MATE_HOVER[e.id % MATE_HOVER.length], v.lean!.position.y);
    }
    expect(high.size).toBe(3);
    for (const [up, y] of high) expect(y - high.get(0)!).toBeCloseTo(up, 5);
    s.end();
  });
});
