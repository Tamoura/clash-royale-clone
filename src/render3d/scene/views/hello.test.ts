import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BattleEvent, Entity } from "../../../game/battle";
import { CARDS } from "../../../game/cards";
import { VIEW_DIR } from "../../cast/index";
import { FACE } from "../../cast/smile";
import { RIDER_NECK, type ActPose } from "../../cast/greet";
import { STARE_TIME } from "../../anim/moods";
import type { Battle3D } from "../../scene3d";
import { setViewSide, type EntityView } from "../common";
import { JOY_AFTER, JOY_GAP, STROLL, helloOf, liven, livenOnEvent, type Lively } from "./hello";
import { moodNow, moodSpeaks, moodsOnEvent } from "./moods";

const prefs = { still: false };

const DT = 1 / 30;
let nextId = 1;

/** A troop as the battle has it, frozen: the drawing may not write a thing on it. */
function troop(side: "player" | "enemy", over: Partial<Entity> = {}): Entity {
  return Object.freeze({
    id: nextId++, kind: "troop", side, cardId: "knight", sourceCardId: "knight", x: 3.5, y: side === "player" ? 24 : 8, radius: 0.45,
    attackRange: 0.8, deployTimer: 0, stunTimer: 0, targetId: null, hp: 100, maxHp: 100, ...over,
  }) as Entity;
}

function view(e: Entity): EntityView {
  return {
    root: { rotation: { y: e.side === "player" ? Math.PI : 0 }, position: { x: e.x - 9, y: 0, z: e.y - 16 } },
    spawnStyle: "drop", spawnT: 1, isTroop: true, anim: { landed: true, reelT: 9, reelP: 0 },
  } as unknown as EntityView;
}

const battle = (...es: Entity[]): Battle3D => ({ still: prefs.still, byId: new Map(es.map((e) => [e.id, e])) }) as unknown as Battle3D;
const live = (v: EntityView): Lively => v.anim!.live!;
/** Which way (x, z) a drawn body looks. */
const looks = (v: EntityView, o: ActPose): [number, number] => [Math.sin(v.root.rotation.y + o.yaw), Math.cos(v.root.rotation.y + o.yaw)];

/** Run a troop's whole deploy second; `at` sees every frame. */
function deploy(v: EntityView, e: Entity, at: (o: ActPose, left: number) => void, hurtAt = -1): void {
  const b = battle(e);
  for (let f = 0; f <= 30; f++) {
    const left = 1 - f * DT;
    v.anim!.landed = f > 6;
    at(liven(b, v, { ...e, deployTimer: Math.max(0, left) }, DT, 0, f === hurtAt, f * DT)!, left);
  }
}

beforeEach(() => {
  prefs.still = false;
  setViewSide("player");
  VIEW_DIR.x = 0;
  VIEW_DIR.z = -0.65;
});
afterEach(() => setViewSide("player"));

describe("the hello", () => {
  it("your troop drops in and greets looking at you, and faces its way when it may march", () => {
    const e = troop("player");
    const v = view(e);
    let smiled = 0;
    deploy(v, e, (o, left) => {
      const [, z] = looks(v, o);
      if (left > 0.3) {
        expect(z, `at ${left}`).toBeGreaterThan(0.99);
        expect(o.face).toBe(FACE.happy);
        smiled++;
      }
      if (left <= 0) {
        expect(z).toBeLessThan(-0.95);
        expect(o.face).toBe(FACE.own);
      }
    });
    expect(smiled).toBeGreaterThan(15);
    expect(live(v).done).toBe(true);
  });

  it("in a friend game each child is greeted by their own troops", () => {
    setViewSide("enemy");
    VIEW_DIR.z = 0.65;
    const e = troop("enemy");
    const v = view(e);
    deploy(v, e, (o, left) => {
      if (left > 0.3) expect(looks(v, o)[1]).toBeLessThan(-0.99);
      if (left <= 0) expect(looks(v, o)[1]).toBeGreaterThan(0.95);
    });
  });

  it("their troops greet across the river: they never show you their backs", () => {
    const e = troop("enemy", { cardId: "wizard", sourceCardId: "wizard" });
    const v = view(e);
    let moved = 0;
    deploy(v, e, (o) => {
      expect(looks(v, o)[1]).toBeGreaterThan(0.99);
      moved = Math.max(moved, o.up);
    });
    expect(moved).toBeGreaterThan(0.05);
  });

  it("a blow in the middle of it ends it at once", () => {
    const e = troop("player");
    const v = view(e);
    deploy(
      v,
      e,
      (o, left) => {
        if (left < 0.2) expect(looks(v, o)[1]).toBeLessThan(-0.85);
      },
      10,
    );
    expect(live(v).done).toBe(true);
  });

  it("only a troop its own card brought greets", () => {
    const e = troop("player", { cardId: "skeletons", sourceCardId: "witch", radius: 0.28 });
    const v = view(e);
    deploy(v, e, (o) => {
      expect(o.face).toBe(FACE.own);
      expect(looks(v, o)[1]).toBeLessThan(-0.8);
    });
  });

  it("a pair of archers are twins, not one picture twice; a swarm's heads pop up one after another", () => {
    const start = (id: number, over: Partial<Entity>): Lively => {
      const e = troop("player", { id, deployTimer: 1, ...over });
      const v = view(e);
      liven(battle(e), v, e, DT, 0, false, 0);
      return live(v);
    };
    expect(new Set([1, 2].map((id) => start(id, { cardId: "archers" }).hello)).size).toBe(2);
    const beats = new Set([1, 2, 3].map((id) => start(id, { cardId: "skeletons", radius: 0.3 }).beat));
    expect(beats.size).toBe(3);
  });

  it("every troop card has one, and the kinds are shared by at most a third of the cards", () => {
    const n: Record<string, number> = {};
    let all = 0;
    for (const c of Object.values(CARDS)) {
      if (c.kind !== "troop") continue;
      all++;
      const h = helloOf(c.id, false);
      n[h] = (n[h] ?? 0) + 1;
      expect(helloOf(c.id, true)).toBeTruthy();
    }
    expect(Object.keys(n).length).toBeGreaterThanOrEqual(7);
    expect(Math.max(...Object.values(n))).toBeLessThanOrEqual(all / 3);
  });
});

/** Walk a troop for `sec` seconds; returns every frame's act (a copy of what a test asks). */
function walk(b: Battle3D, v: EntityView, e: Entity, sec: number, from = 0): { yaw: number; up: number; face: number; head: number }[] {
  const out = [];
  for (let f = 0; f < sec / DT; f++) {
    const o = liven(b, v, e, DT, 0, false, from + f * DT)!;
    out.push({ yaw: o.yaw, up: o.up, face: o.face, head: o.headYaw });
  }
  return out;
}

describe("on the way", () => {
  it("strolls turned to the middle of the board and looks back now and then, for a while", () => {
    for (const [x, side] of [[3.5, 1], [14.5, -1]] as const) {
      const e = troop("player", { x });
      const v = view(e);
      const fs = walk(battle(e), v, e, 20);
      const calm = fs.filter((o) => o.face === FACE.own && Math.abs(o.yaw) > STROLL * 0.98 && Math.abs(o.yaw) < STROLL * 1.02);
      expect(calm.length).toBeGreaterThan(fs.length * 0.4);
      // Still plainly marching up the board, turned to the middle.
      expect(looks(v, { yaw: calm[0].yaw } as ActPose)[1]).toBeLessThan(-0.85);
      expect(Math.sign(looks(v, { yaw: calm[0].yaw } as ActPose)[0])).toBe(side);
      const back = fs.filter((o) => o.face === FACE.happy).length / fs.length;
      expect(back).toBeGreaterThan(0.1);
      expect(back).toBeLessThan(0.4);
    }
  });

  it("a mount never goes sideways: its rider looks back, it does not turn off its way", () => {
    const e = troop("player", { cardId: "prince", sourceCardId: "prince" });
    const v = view(e);
    Object.assign(v.anim!, { arch: { attackStyle: "thrust", weight: "medium", quad: "trot" } });
    const fs = walk(battle(e), v, e, 12);
    expect(Math.max(...fs.map((o) => Math.abs(o.yaw)))).toBeLessThan(0.45);
    expect(Math.max(...fs.map((o) => Math.abs(o.head)))).toBeGreaterThan(1);
    // Its chest sways with the beast, so its neck turns less than a walker's.
    expect(Math.max(...fs.map((o) => Math.abs(o.head)))).toBeLessThanOrEqual(RIDER_NECK + 1e-9);
  });

  it("goes straight at the one it fights", () => {
    const foe = troop("enemy", { x: 3.5, y: 22.6 });
    const e = troop("player", { targetId: foe.id });
    const v = view(e);
    const fs = walk(battle(e, foe), v, e, 2);
    for (const o of fs) expect(Math.abs(o.yaw) + Math.abs(o.head)).toBeLessThan(1e-6);
  });

  it("their troops only walk: no stroll, no glance, no hop", () => {
    const e = troop("enemy");
    const v = view(e);
    for (const o of walk(battle(e), v, e, 12)) expect(o).toEqual({ yaw: 0, up: 0, face: FACE.own, head: 0 });
  });
});

/** A troop that has just seen the last of `foe`; `others` are still about. */
function won(e: Entity, others: Entity[] = [], v = view(e), from = 0): { yaw: number; up: number }[] {
  const foe = troop("enemy", { x: e.x, y: e.y - 1.4 });
  const fight = { ...e, targetId: foe.id };
  walk(battle(e, foe, ...others), v, fight, 0.5, from);
  return walk(battle(e, ...others), v, e, 0.9, from + 0.5);
}

describe("the joy", () => {
  it("one hop after a win, and it shows you its face at the top", () => {
    const e = troop("player");
    const v = view(e);
    const fs = won(e, [], v);
    const top = fs.reduce((a, o) => (o.up > a.up ? o : a));
    expect(top.up).toBeGreaterThan(0.45);
    expect(looks(v, top as ActPose)[1]).toBeGreaterThan(0.6);
    // The winning blow swings out first.
    for (const o of fs.slice(0, 6)) expect(Math.abs(o.up) + Math.max(0, Math.abs(o.yaw) - STROLL)).toBeLessThan(0.01);
    // Not again until a while later.
    expect(Math.max(...won(e, [], v, 1.6).map((o) => o.up))).toBe(0);
    expect(Math.max(...won(e, [], v, JOY_GAP + 2).map((o) => o.up))).toBeGreaterThan(0.45);
  });

  it("never with another enemy near", () => {
    const e = troop("player");
    expect(Math.max(...won(e, [troop("enemy", { x: 5, y: 22 })]).map((o) => o.up))).toBe(0);
  });

  it("never a whole crowd at once", () => {
    const foe = troop("enemy", { x: 3.5, y: 23 });
    const pack = Array.from({ length: 15 }, (_, i) => troop("player", { cardId: "skeleton-army", radius: 0.28, x: 3 + (i % 5) * 0.3, y: 24 + Math.floor(i / 5) * 0.3 }));
    const views = pack.map(view);
    const with_ = battle(...pack, foe);
    const without = battle(...pack);
    (without as unknown as { byId: Map<number, Entity> }).byId.delete(foe.id);
    for (let f = 0; f < 6; f++) pack.forEach((e, i) => liven(with_, views[i], { ...e, targetId: foe.id }, DT, 0, false, f * DT));
    let most = 0;
    for (let f = 6; f < 40; f++) most = Math.max(most, pack.filter((e, i) => liven(f < 6 ? with_ : without, views[i], e, DT, 0, false, f * DT)!.up > 0).length);
    expect(most).toBeLessThanOrEqual(3);
  });

  it("friends who beat one enemy together hop one after another, three at most, in every battle", () => {
    const foe = troop("enemy", { x: 3.5, y: 22.6 });
    const pals = [2.6, 3.2, 3.8, 4.4].map((x) => troop("player", { x, y: 24 }));
    // The same field for two battles: the second one's clock starts over.
    const b = battle(...pals, foe);
    for (const from of [40, 0]) {
      const views = pals.map(view);
      b.byId.set(foe.id, foe);
      for (let f = 0; f < 6; f++) pals.forEach((e, i) => liven(b, views[i], { ...e, targetId: foe.id }, DT, 0, false, from + f * DT));
      b.byId.delete(foe.id);
      const off: number[] = [];
      for (let f = 6; f < 60; f++) pals.forEach((e, i) => liven(b, views[i], e, DT, 0, false, from + f * DT)!.up > 0 && (off[i] ??= f * DT));
      const times = off.filter((t) => t !== undefined).sort((p, q) => p - q);
      expect(times, `from ${from}`).toHaveLength(3);
      for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(0.24);
      // The blow swings out before the first of them.
      expect(times[0] - 6 * DT).toBeGreaterThan(0.2);
    }
  });

  it("a tower of theirs that falls gladdens the nearest few; one of yours nobody", () => {
    const near = [0, 1, 2, 3, 4].map((i) => troop("player", { x: 3 + i * 0.6, y: 9 }));
    const far = troop("player", { x: 14, y: 28 });
    const all = [...near, far];
    const views = new Map(all.map((e) => [e, view(e)]));
    const b = battle(...all);
    for (const e of all) liven(b, views.get(e)!, e, DT, 0, false, 0);
    const fall = (side: "player" | "enemy"): BattleEvent => ({ type: "death", kind: "princess-tower", cardId: null, side, x: 3.5, y: 6.5 });
    livenOnEvent(b, fall("player"), 0, (e) => views.get(e)?.anim?.live);
    expect(all.filter((e) => live(views.get(e)!).act === "joy")).toHaveLength(0);
    livenOnEvent(b, fall("enemy"), 0, (e) => views.get(e)?.anim?.live);
    const glad = all.filter((e) => live(views.get(e)!).act === "joy");
    expect(glad).toHaveLength(3);
    expect(glad).not.toContain(far);
    // One after another, never in step.
    expect(new Set(glad.map((e) => live(views.get(e)!).actT)).size).toBe(3);
    // The blow that felled it swings out first.
    expect(Math.max(...glad.map((e) => live(views.get(e)!).actT))).toBe(-JOY_AFTER);
  });

  it("under reduced motion nobody hops or glances", () => {
    prefs.still = true;
    const e = troop("player");
    const v = view(e);
    for (const o of [...won(e, [], v), ...walk(battle(e), v, e, 12, 3)]) {
      expect(o.up).toBe(0);
      expect(Math.abs(o.yaw)).toBeLessThanOrEqual(STROLL + 1e-9);
    }
  });
});

describe("the oh", () => {
  it("a stun and a heavy blow show it on both sides, a scratch does not", () => {
    for (const side of ["player", "enemy"] as const) {
      const e = troop(side);
      const v = view(e);
      const b = battle(e);
      expect(liven(b, v, e, DT, 0, false, 0)!.face).toBe(FACE.own);
      expect(liven(b, v, { ...e, stunTimer: 0.5 }, DT, 0, false, 0)!.face).toBe(FACE.oh);
      Object.assign(v.anim!, { reelT: 0.1, reelP: 0.9 });
      expect(liven(b, v, e, DT, 0, false, 0)!.face).toBe(FACE.oh);
      Object.assign(v.anim!, { reelT: 0.1, reelP: 0.35 });
      expect(liven(b, v, e, DT, 0, false, 0)!.face).toBe(FACE.own);
    }
  });
});

describe("a spell and a hello, a glance or a joy on the same troop", () => {
  const spell = (cardId: "fireball" | "heal" | "tornado" | "arrows", e: Entity): BattleEvent => ({ type: "spell", side: cardId === "heal" ? e.side : e.side === "player" ? "enemy" : "player", cardId, x: e.x, y: e.y }) as BattleEvent;

  it("a hello caught by a stun or a spell is over in a moment", () => {
    for (const how of ["stun", "fireball"] as const) {
      const e = troop("player");
      const v = view(e);
      const b = battle(e);
      if (how === "fireball") moodsOnEvent(b, spell("fireball", e), 0.3, () => v);
      let left = 1;
      for (let f = 0; f < 30; f++, left -= DT) {
        v.anim!.landed = f > 6;
        const now = f * DT;
        const o = liven(b, v, { ...e, deployTimer: left, stunTimer: how === "stun" && now > 0.4 ? 0.5 : 0 }, DT, 0, false, now)!;
        // The Fireball itself takes a moment to come down (spellTiming.ts).
        if (now > 0.4 + (how === "fireball" ? 0.5 : 0.2)) {
          expect(live(v).done).toBe(true);
          expect(o.up).toBe(0);
          expect(o.arms).toBeNull();
        }
      }
    }
  });

  it("a stun in the middle of a hop or a glance brings it home: nobody hangs in the air for as long as the ice holds", () => {
    const hop = troop("player");
    const v = view(hop);
    const foe = troop("enemy", { x: hop.x, y: hop.y - 1.4 });
    walk(battle(hop, foe), v, { ...hop, targetId: foe.id }, 0.5);
    const b = battle(hop);
    const up = walk(b, v, hop, 0.55, 0.5);
    expect(up[up.length - 1].up).toBeGreaterThan(0.4);
    const back = troop("player");
    const w = view(back);
    let f = 0;
    for (; f < 200 && !(live(w)?.act === "glance" && live(w).actT > 0.6); f++) liven(battle(back), w, back, DT, 0, false, f * DT);
    expect(live(w).act).toBe("glance");
    for (const [e, view_, from] of [[hop, v, 1.05], [back, w, f * DT]] as const) {
      const held = walk(battle(e), view_, { ...e, stunTimer: 4 }, 4, from);
      for (const o of held.slice(6)) {
        expect(o.up).toBe(0);
        expect(Math.abs(o.head)).toBeLessThan(0.5);
      }
      expect(live(view_).act).toBeNull();
    }
  });

  it("a sooty mouth shuts with the wide eyes: no open mouth is left under its own brows", () => {
    const e = troop("enemy");
    const v = view(e);
    const b = battle(e);
    moodsOnEvent(b, spell("fireball", e), 0, () => v);
    let gasped = 0;
    for (let t = 0; t < 3; t += DT) {
      const { face } = liven(b, v, e, DT, 0, false, t)!;
      if (face === FACE.gasp) gasped = t;
      if (moodNow(v, t) === "soot" && !moodSpeaks(v, t)) expect(face, t.toFixed(2)).toBe(FACE.own);
    }
    // (Its eyes begin as the ball bursts, a third of a second after it is cast.)
    expect(gasped).toBeGreaterThan(STARE_TIME);
    expect(gasped).toBeLessThan(STARE_TIME + 0.5);
  });

  it("sooty, dizzy or healed on its way, a troop of yours looks round at you; in a fight it does not, and theirs never need to", () => {
    for (const card of ["fireball", "tornado", "heal"] as const) {
      const run = (e: Entity, foe?: Entity): number => {
        const v = view(e);
        const b = foe ? battle(e, foe) : battle(e);
        liven(b, v, e, DT, 0, false, 0);
        moodsOnEvent(b, spell(card, e), 0, () => v);
        let most = -1;
        for (let t = DT; t < 1.9; t += DT) {
          const o = liven(b, v, e, DT, 0, false, t)!;
          // It turns the short way, never past the player, and its neck never past what a neck can.
          expect(Math.abs(o.headYaw)).toBeLessThan(1.6);
          const at = v.root.rotation.y + o.yaw + o.headYaw;
          most = Math.max(most, Math.cos(at));
        }
        return most;
      };
      expect(run(troop("player"))).toBeGreaterThan(0.6);
      const foe = troop("enemy", { x: 3.5, y: 22.6 });
      expect(run(troop("player", { targetId: foe.id }), foe)).toBeLessThan(-0.9);
      expect(run(troop("enemy"))).toBeCloseTo(1, 5);
    }
  });

  it("the eyes are the mood's own: beside them the face only opens or curls its mouth", () => {
    const e = troop("enemy");
    const faces = (card: "fireball" | "heal"): Set<number> => {
      const v = view(e);
      const b = battle(e);
      moodsOnEvent(b, spell(card, e), 0, () => v);
      Object.assign(v.anim!, { reelT: 0.1, reelP: 0.9 });
      return new Set([0.8, 0.9, 1].map((t) => liven(b, v, e, DT, 0, false, t)!.face));
    };
    expect([...faces("fireball")]).toEqual([FACE.gasp]);
    expect([...faces("heal")]).toEqual([FACE.smile]);
  });

  it("Watch again at 2x and 4x: a hello fits its shorter second and ends at rest, and nothing hops or looks round", () => {
    for (const rush of [2, 4]) {
      const e = troop("player");
      const v = view(e);
      const b = battle(e);
      let smiled = 0;
      let last = 0;
      for (let f = 0; f < 60; f++) {
        const left = Math.max(0, 1 - f * DT * rush);
        v.anim!.landed = f * DT * rush > 0.2;
        const o = liven(b, v, { ...e, deployTimer: left }, DT, 0, false, f * DT, f * DT * rush, rush)!;
        expect(o.up).toBe(0);
        if (o.face === FACE.happy) smiled++;
        // No jump from the hello to the march: the arm is home when it is over.
        if (left <= 0 && last > 0) expect(o.armK).toBeLessThan(0.05);
        last = left;
      }
      expect(smiled * rush).toBeGreaterThan(8);
      for (let f = 0; f < 300; f++) expect(Math.abs(liven(b, v, e, DT, 0, false, 5 + f * DT, 5 + f * DT * rush, rush)!.headYaw)).toBeLessThan(0.5);
    }
  });
});
