import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { animateKitTroop } from "./animate";
import { ARMS, GLANCE_LEN, JOY_LEN, NECK, copyPose, dropAct, glancePose, helloPose, joyPose, layBones, newActPose, restAct, type ActPose, type Hello } from "./greet";
import { FACE, FACE_VERTEX, faceParts, onFace } from "./smile";
import { BONES, BONE_INDEX, HEAD_BONE } from "./loader";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";
import type { KitUnit } from "./unit";

const HELLOS: Hello[] = ["wave", "cheer", "proud", "shy", "stomp", "twirl", "loop", "toss"];
const LEN = 0.6;
/** How far an act has the body from standing still, whole turns aside. */
const moved = (o: ActPose): number => Math.abs(o.up) + Math.abs(o.roll) + Math.abs(Math.sin(o.nod / 2)) + Math.abs(Math.sin(o.yaw / 2)) + Math.abs(o.sy - 1) + Math.abs(o.sxz - 1) + Math.abs(o.toss) + o.armK;

describe("a hello", () => {
  it("starts and ends standing still, and moves in between, each kind in its own way", () => {
    const seen = new Set<string>();
    for (const kind of HELLOS) {
      const o = newActPose();
      expect(moved(helloPose(kind, 0, LEN, false, restAct(o))), kind).toBeCloseTo(0, 5);
      expect(moved(helloPose(kind, LEN, LEN, false, restAct(o))), kind).toBeCloseTo(0, 5);
      let most = 0;
      for (let t = 0; t <= LEN; t += 0.02) most = Math.max(most, moved(helloPose(kind, t, LEN, false, restAct(o))));
      expect(most, kind).toBeGreaterThan(0.2);
      helloPose(kind, LEN * 0.3, LEN, false, restAct(o));
      seen.add([o.arms, o.yaw, o.up, o.roll, o.nod].map(String).join());
      expect(o.face, kind).toBe(FACE.happy);
    }
    expect(seen.size).toBe(HELLOS.length);
  });

  it("under reduced motion is a turn, a smile and one still arm: no hop, sway, nod or spin", () => {
    for (const kind of HELLOS) {
      const a = helloPose(kind, 0.2, LEN, true, newActPose());
      const b = helloPose(kind, 0.35, LEN, true, newActPose());
      for (const o of [a, b]) expect([o.up, o.roll, o.nod, o.yaw, o.toss, o.sy, o.sxz, o.headTilt], kind).toEqual([0, 0, 0, 0, 0, 1, 1, 0]);
      expect(a.armAt).toBe(b.armAt);
      expect(a.face).toBe(FACE.happy);
    }
  });

  it("never sways to and fro 3 times a second", () => {
    for (const kind of HELLOS) {
      const o = newActPose();
      let turns = 0;
      let last = 0;
      for (let t = 0.01; t < LEN; t += 0.01) {
        const s = Math.sign(helloPose(kind, t, LEN, false, restAct(o)).roll);
        if (s && last && s !== last) turns++;
        if (s) last = s;
      }
      expect(turns / 2 / LEN, kind).toBeLessThan(3);
    }
  });
});

describe("no gesture is a salute or a prayer", () => {
  it("keeps every raised hand wide of the body: never forward, never at the brow, never two palms together", () => {
    for (const [act, keys] of Object.entries(ARMS)) {
      for (const k of keys!) {
        for (const [limb, d] of Object.entries(k.aim!)) {
          const [x, y, z] = d!;
          const out = limb.endsWith("l") ? x : -x;
          // An arm held up or level points out to its own side, never to the front.
          if (y > -0.1) {
            expect(out, `${act} ${limb}`).toBeGreaterThan(0.3);
            expect(z, `${act} ${limb}`).toBeLessThan(0.3);
          }
        }
      }
    }
  });

  it("a raised weapon arm is bent at the elbow, and the one-armed hellos swing", () => {
    // Where it is held (the first key is only the swing up from the side).
    const p = ARMS.proud![1];
    expect(ARMS.proud![2].aim).toEqual(p.aim);
    const a = new THREE.Vector3(...p.aim!.upperarmr!).normalize();
    expect(a.dot(new THREE.Vector3(...p.aim!.lowerarmr!).normalize())).toBeLessThan(0.85);
    for (const act of ["wave", "shy", "toss"] as const) {
      const ups = ARMS[act]!.map((k) => k.aim!.upperarml![1]);
      expect(Math.max(...ups) - Math.min(...ups), act).toBeGreaterThan(0.3);
    }
  });
});

describe("the hop and the glance", () => {
  it("both come home, and a head never turns further than it could", () => {
    const o = newActPose();
    expect(moved(joyPose(0, 2.6, restAct(o)))).toBeCloseTo(0, 5);
    expect(moved(joyPose(JOY_LEN, 2.6, restAct(o)))).toBeCloseTo(0, 5);
    expect(joyPose(JOY_LEN / 2, 2.6, restAct(o)).up).toBeGreaterThan(0.4);
    for (let t = 0; t <= GLANCE_LEN; t += 0.05) {
      restAct(o);
      o.yaw = 0.4;
      o.headYaw = 0.35;
      glancePose(t, 0.95, 1, o);
      expect(Math.abs(o.headYaw)).toBeLessThanOrEqual(NECK + 1e-9);
      if (t === 0) expect([o.yaw, o.headYaw]).toEqual([0.4, 0.35]);
    }
  });
});

/** Just the bones, an idle and a material, as layBones reads them. */
function unit(): KitUnit {
  const bones = BONES.map((name, i) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(i % 3 ? 0.1 : -0.1, 0.2, 0.05);
    b.quaternion.setFromEuler(new THREE.Euler(i * 0.1, 0.05, -0.1));
    return b;
  });
  const parent: Partial<Record<string, string>> = { upperarml: "chest", lowerarml: "upperarml", wristl: "lowerarml", upperarmr: "chest", lowerarmr: "upperarmr", wristr: "lowerarmr", head: "chest" };
  for (const b of bones) if (parent[b.name]) bones[BONE_INDEX.get(parent[b.name]!)!].add(b);
  const material = new THREE.MeshToonMaterial();
  material.userData.face = { value: 0 };
  return { bones, tip: new THREE.Vector3(0, 1.4, 0), mesh: new THREE.Mesh(new THREE.BufferGeometry(), material), actions: { idle: { getClip: () => new THREE.AnimationClip("TestIdle", 1, []) } } } as unknown as KitUnit;
}

describe("an act laid over the clips", () => {
  it("leaves the bones exactly as the clips had them once it is taken off", () => {
    const u = unit();
    const before = u.bones.map((b) => b.quaternion.toArray());
    const o = helloPose("cheer", 0.3, LEN, false, newActPose());
    for (let i = 0; i < 5; i++) {
      dropAct(u);
      layBones(u, o);
    }
    expect(u.bones[HEAD_BONE].quaternion.toArray()).not.toEqual(before[HEAD_BONE]);
    dropAct(u);
    layBones(u, undefined);
    u.bones.forEach((b, i) => b.quaternion.toArray().forEach((v, k) => expect(v).toBeCloseTo(before[i][k], 5)));
  });

  it("a stunned troop holds its pose but wears its \"oh!\"", () => {
    const u = unit();
    const held = u.bones.map((b) => b.quaternion.toArray());
    const act = newActPose();
    act.face = FACE.oh;
    animateKitTroop(u, { moving: false, attacking: false, cooldown: 1, hitSpeed: 1, rate: 1, frozen: true, act }, 1 / 30);
    expect((u.mesh.material as THREE.Material).userData.face.value).toBe(FACE.oh);
    expect(u.bones.map((b) => b.quaternion.toArray())).toEqual(held);
  });

  it("a swarm copies its leader's walk, not the leader's own hop", () => {
    const leader = unit();
    const member = unit();
    const walk = leader.bones.map((b) => b.quaternion.toArray());
    layBones(leader, joyPose(0.3, 2, newActPose()));
    copyPose(member, leader);
    member.bones.forEach((b, i) => b.quaternion.toArray().forEach((v, k) => expect(v).toBeCloseTo(walk[i][k], 5)));
  });
});

describe("the faces", () => {
  it("every character has a smile, an oh and two eyes, small and flat", () => {
    for (const roster of [CLASSIC, GOLDEN]) {
      for (const [id, v] of Object.entries(roster)) {
        const parts = faceParts(v);
        const codes = new Set(parts.map((p) => p.code));
        expect([...codes].sort(), id).toEqual([-1, -2, -3]);
        expect(codes.has(-FACE.happy) && codes.has(-FACE.oh), id).toBe(true);
        const n = parts.reduce((s, p) => s + p.geo.getAttribute("position").count, 0);
        expect(n, id).toBeLessThan(120);
      }
    }
  });

  it("are folded away until they are asked for, one at a time, the eyes with both", () => {
    // The shader's own rule, run as it is written.
    const fold = new Function("teamCode", "uFace", `let transformed = 1; const min = Math.min, max = Math.max, abs = Math.abs, mod = (a, b) => a % b, step = (e, x) => (x < e ? 0 : 1); ${FACE_VERTEX} return transformed;`) as (c: number, f: number) => number;
    for (const code of [0, 1, 2]) for (const f of Object.values(FACE)) expect(fold(code, f)).toBe(1);
    // own, happy, oh; then the two mouths alone, for eyes a spell draws (fx/faces.ts).
    const all = [FACE.own, FACE.happy, FACE.oh, FACE.smile, FACE.gasp];
    expect(all.map((f) => fold(-1, f))).toEqual([0, 1, 0, 1, 0]);
    expect(all.map((f) => fold(-2, f))).toEqual([0, 0, 1, 0, 1]);
    expect(all.map((f) => Math.abs(fold(-3, f)))).toEqual([0, 1, 1, 0, 0]);
  });

  it("lie on the front of whatever the head wears", () => {
    // Two walls across the face: the mouth goes on the nearer one; a hand in front is not the head.
    const wall = (z: number): number[] => [-1, 0, z, 1, 0, z, 1, 3, z, -1, 3, z];
    const position = new Float32Array([...wall(0.4), ...wall(0.7), ...wall(2)]);
    const skin = new Uint16Array(12 * 4).fill(HEAD_BONE).fill(3, 8 * 4);
    const index = [0, 1, 2].flatMap((w) => [0, 1, 2, 0, 2, 3].map((i) => i + w * 4));
    const p = new THREE.Vector3(0.1, 1.4, 0);
    onFace(p, position, skin, index, HEAD_BONE);
    expect(p.z).toBeGreaterThan(0.7);
    expect(p.z).toBeLessThan(0.75);
  });
});
