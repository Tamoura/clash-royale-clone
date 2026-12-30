import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { BONES, BONE_INDEX } from "./loader";
import { MOVES, ARM_BONES, moodArms, moveClip, moveContact, moveOf, type Fighter, type MoveId } from "./moves";
import { DEFAULT_CHAMPION } from "../../game/customcard";
import { championVariant } from "./champion";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";

/** The rig at rest (positions as the packs have them, no turns). */
const REST: Record<string, [string | null, number, number, number]> = {
  root: [null, 0, 0, 0], hips: ["root", 0, 0.41, 0], spine: ["hips", 0, 0.19, 0], chest: ["spine", 0, 0.37, 0], head: ["chest", 0, 0.27, 0],
  upperarml: ["chest", 0.21, 0.14, 0], lowerarml: ["upperarml", 0.24, 0, 0], wristl: ["lowerarml", 0.26, 0, 0], handl: ["wristl", 0.08, 0, 0], handslotl: ["handl", 0.09, -0.06, 0],
  upperarmr: ["chest", -0.21, 0.14, 0], lowerarmr: ["upperarmr", -0.24, 0, 0], wristr: ["lowerarmr", -0.26, 0, 0], handr: ["wristr", -0.08, 0, 0], handslotr: ["handr", -0.09, -0.06, 0],
  upperlegl: ["hips", 0.17, 0.11, 0], lowerlegl: ["upperlegl", 0, -0.23, 0], footl: ["lowerlegl", 0, -0.14, 0], toesl: ["footl", 0, -0.12, 0.1],
  upperlegr: ["hips", -0.17, 0.11, 0], lowerlegr: ["upperlegr", 0, -0.23, 0], footr: ["lowerlegr", 0, -0.14, 0], toesr: ["footr", 0, -0.12, 0.1],
};
function rig(): THREE.Bone[] {
  const bones = BONES.map((name) => Object.assign(new THREE.Bone(), { name }));
  for (const b of bones) {
    const [p, x, y, z] = REST[b.name];
    b.position.set(x, y, z);
    if (p) bones[BONE_INDEX.get(p)!].add(b);
  }
  return bones;
}

const STANCE = new THREE.AnimationClip("Test_Stance", 1, []);
/** A pack's sword: along the slot's own y. */
const SWORD: Fighter = { tip: new THREE.Vector3(0, 1.4, 0), rider: false };
const MELEE: MoveId[] = ["slice", "chop", "cleave", "thrust"];

/** Where the weapon points and how big it is, `t` seconds from the blow. */
function weaponAt(id: MoveId, t: number, v = SWORD): { tip: THREE.Vector3; size: number; bones: THREE.Bone[] } {
  const bones = rig();
  const clip = moveClip(id, v, STANCE, bones);
  const mixer = new THREE.AnimationMixer(bones[0]);
  mixer.clipAction(clip).play();
  mixer.setTime(Math.min(clip.duration - 1e-4, Math.max(0, moveContact(id) * clip.duration + t)));
  bones[0].updateMatrixWorld(true);
  const slot = bones[BONE_INDEX.get("handslotr")!];
  const q = slot.getWorldQuaternion(new THREE.Quaternion());
  return { tip: new THREE.Vector3(0, 1, 0).applyQuaternion(q), size: slot.scale.x, bones };
}

describe("our own attack moves", () => {
  const ids = Object.keys(MOVES) as MoveId[];

  it("start and end in the same stance, wind up under six tenths of a second and are over soon after", () => {
    for (const id of ids) {
      const { beats: b, end } = MOVES[id];
      expect(b[0].t, id).toBeLessThan(-0.35);
      expect(b[0].t, id).toBeGreaterThanOrEqual(-0.6);
      expect(end, id).toBeLessThanOrEqual(0.8);
      expect(end, id).toBeGreaterThan(b[b.length - 1].t);
      for (let i = 1; i < b.length; i++) expect(b[i].t, `${id} beat ${i}`).toBeGreaterThan(b[i - 1].t);
      expect(b.some((k) => k.t === 0) || id === "whirl" || id === "bow" || id === "gun", id).toBe(true);
      const clip = moveClip(id, SWORD, STANCE, rig());
      for (const t of clip.tracks) {
        const n = t.getValueSize();
        const [a, z] = [Array.from(t.values.slice(0, n)), Array.from(t.values.slice(-n))];
        // The same turn may come back as its negative (a quaternion's other name).
        const same = (k: number): boolean => a.every((v, i) => Math.abs(v - k * z[i]) < 1e-4);
        expect(same(1) || same(-1), `${id} ${t.name}`).toBe(true);
      }
      expect(moveContact(id), id).toBeGreaterThan(0.3);
      expect(moveContact(id), id).toBeLessThan(0.62);
    }
  });

  it("a blade points straight ahead, grown, on the very frame the blow lands", () => {
    for (const id of MELEE) {
      const { tip, size } = weaponAt(id, 0);
      expect(tip.z, id).toBeGreaterThan(0.95);
      expect(size, id).toBeGreaterThan(1.2);
    }
  });

  it("the outline changes: in the wind-up the weapon is out to the right or behind, never hidden overhead or in front", () => {
    for (const id of [...MELEE, "whirl", "hurl", "cast"] as MoveId[]) {
      const { tip } = weaponAt(id, id === "whirl" ? -0.24 : -0.1);
      // Seen from behind and above, only what leaves the body sideways or toward us shows.
      expect(Math.max(Math.abs(tip.x), -tip.z), id).toBeGreaterThan(0.6);
    }
  });

  it("each blow goes somewhere of its own: from the wind-up to the follow-through the weapon swings a long way", () => {
    for (const id of ["slice", "chop", "cleave", "cast"] as MoveId[]) {
      const a = weaponAt(id, -0.1).tip;
      const b = weaponAt(id, 0.15).tip;
      expect((a.angleTo(b) * 180) / Math.PI, id).toBeGreaterThan(75);
      expect(a.x, id).toBeLessThan(-0.4); // from its right
      expect(b.x, id).toBeGreaterThan(0.4); // to its left
    }
  });

  it("the spinner goes right round, more than once and under three times a second on the whole", () => {
    const { beats } = MOVES.whirl;
    const turn = beats.map((b) => b.body?.[1] ?? 0);
    const swept = Math.max(...turn) - Math.min(...turn);
    expect(swept).toBeGreaterThan(360);
    expect(swept / 360 / 1.5).toBeLessThan(3); // one move every 1.5 s (the swordswoman's hit speed)
  });

  it("with less motion nobody goes round and nobody hops in its own blow", () => {
    for (const cast of [CLASSIC, GOLDEN]) for (const [id, v] of Object.entries(cast)) {
      const move = moveOf(v, true)!;
      expect(move, id).not.toBe("whirl");
      expect(move === moveOf(v) || moveOf(v) === "whirl", id).toBe(true);
    }
    for (const id of ids) {
      const hips = (calm: boolean): number[] => {
        const { times, values } = moveClip(id, { ...SWORD, calm }, STANCE, rig()).tracks.find((t) => t.name === "hips.position") ?? { times: [0], values: [0, 0, 0] };
        return Array.from(times, (_, i) => values[i * 3 + 1]);
      };
      expect(Math.max(...hips(true)) - Math.min(...hips(true)), id).toBe(0);
      if (id === "cleave" || id === "smash") expect(Math.max(...hips(false)) - Math.min(...hips(false)), id).toBeGreaterThan(0.3);
    }
  });

  it("a rider's legs stay on its mount; everyone else's whole body turns", () => {
    const rider = moveClip("thrust", { ...SWORD, rider: true }, STANCE, rig());
    expect(rider.tracks.some((t) => /^(root|hips|upperleg)/.test(t.name))).toBe(false);
    expect(rider.tracks.some((t) => t.name === "spine.quaternion" && t.times.length > 3)).toBe(true);
    const foot = moveClip("thrust", SWORD, STANCE, rig());
    expect(foot.tracks.find((t) => t.name === "hips.quaternion")!.times.length).toBeGreaterThan(3);
  });

  it("is made once and shared", () => {
    expect(moveClip("slice", SWORD, STANCE, rig())).toBe(moveClip("slice", { tip: new THREE.Vector3(0.1, 1.9, 0), rider: false }, STANCE, rig()));
  });

  it("points a weapon the way it is held: a pack's sword, our own tipped props and the crossbow alike", () => {
    for (const tip of [new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, -0.6, -0.84), new THREE.Vector3(1.06, 0, 0)]) {
      const bones = rig();
      const clip = moveClip("thrust", { tip, rider: false }, STANCE, bones);
      const mixer = new THREE.AnimationMixer(bones[0]);
      mixer.clipAction(clip).play();
      mixer.setTime(moveContact("thrust") * clip.duration);
      bones[0].updateMatrixWorld(true);
      const q = bones[BONE_INDEX.get("handslotr")!].getWorldQuaternion(new THREE.Quaternion());
      expect(tip.clone().normalize().applyQuaternion(q).z).toBeGreaterThan(0.95);
    }
  });

  it("a gun points up or at the one it aims at, never at a friend beside it (round 14)", () => {
    for (let t = -0.44; t < 0.44; t += 0.02) {
      const { tip } = weaponAt("gun", t);
      expect(Math.abs(tip.x), t.toFixed(2)).toBeLessThan(0.45);
    }
    expect(weaponAt("gun", -0.05).tip.z).toBeGreaterThan(0.9); // it aims
    expect(weaponAt("gun", 0.1).tip.y).toBeGreaterThan(0.85); // and kicks up
  });

  it("one of a swarm keeps its small weapon by itself: it never grows, swings wide or hides the face", () => {
    for (const cast of [CLASSIC, GOLDEN]) for (const id of ["skeletons", "skeleton-army"]) expect(moveOf(cast[id])).toBe("jab");
    for (const b of MOVES.jab.beats) {
      expect(b.grow ?? 1).toBe(1);
      if (b.body) expect(b.body[0]).toBeLessThanOrEqual(10); // bowed over, its cap would cover it
    }
    for (let t = -0.34; t < 0.34; t += 0.02) expect(Math.abs(weaponAt("jab", t).tip.x), t.toFixed(2)).toBeLessThan(0.5);
  });

  it("two blades never cross, and after the blow they do not stick out beside the one they struck", () => {
    for (const t of [0.08, 0.2]) expect(Math.abs(weaponAt("dual", t).tip.x)).toBeLessThan(0.35);
    for (const b of MOVES.dual.beats) if (b.tip && b.tipL) {
      expect(b.tip[0]).toBeLessThan(0);
      expect(b.tipL[0]).toBeGreaterThan(0);
    }
  });

  it("every fighting card of both editions has one, and the ten played most do not all share it", () => {
    for (const [ed, cast] of [["classic", CLASSIC], ["golden", GOLDEN]] as const) {
      for (const [id, v] of Object.entries(cast)) {
        expect(MOVES[moveOf(v)!], `${ed}:${id}`).toBeTruthy();
      }
    }
    // The Studio's champion too, whatever it holds.
    for (const weapon of ["sword", "axe", "hammer", "spear", "bow", "staff", "none"] as const) {
      const v = championVariant({ ...DEFAULT_CHAMPION, look: { ...DEFAULT_CHAMPION.look, weapon } }, "classic");
      if (v) expect(MOVES[moveOf(v)!], weapon).toBeTruthy();
    }
    const ten = ["knight", "archers", "giant", "musketeer", "mini-pekka", "skeletons", "wizard", "valkyrie", "hog-rider", "prince"];
    expect(new Set(ten.map((id) => moveOf(CLASSIC[id]))).size).toBeGreaterThanOrEqual(8);
  });
});

describe("the arms of a mood", () => {
  let bones: THREE.Bone[];
  beforeAll(() => {
    bones = rig();
  });
  it("one turn for each arm bone, made once", () => {
    const duck = moodArms("duck", STANCE, bones)!;
    expect(duck).toHaveLength(ARM_BONES.length);
    expect(moodArms("duck", STANCE, bones)).toBe(duck);
  });
});
