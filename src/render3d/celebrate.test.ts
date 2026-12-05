/**
 * The moment on the field (S16): who does what (nothing on the other side
 * cheers at a child's loss), the hops and the puff-up start and end on the
 * deck, the confetti wears your team colour, and the poses point the arms
 * where they say, whatever way a crew's bones are turned.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BONES } from "./cast/loader";
import { CHEER_HOP_SEC, CREW_POSES, poseClip, type CrewPose } from "./cast/poses";
import {
  CONFETTI_AT,
  CREW_GROW,
  FIELD_MOMENT_SEC,
  HOP_HEIGHT,
  KING_GROW,
  confettiPalette,
  crewPoseFor,
  growAt,
  hopAt,
} from "./scene/celebrate";
import { BLOW_MS, MOMENT_MS, revealPlan, skipsToCard } from "./celebration";
import { TEAM } from "./teamColors";

describe("who does what", () => {
  it("a win: all your crews cheer, nobody on the other side does anything", () => {
    for (const king of [true, false]) {
      expect(crewPoseFor("win", true, king)).toBe("cheer");
      expect(crewPoseFor("win", false, king)).toBeNull();
    }
  });

  it("a loss: only your King, a kind shrug; the winners never cheer at the child", () => {
    expect(crewPoseFor("loss", true, true)).toBe("shrug");
    expect(crewPoseFor("loss", true, false)).toBeNull();
    expect(crewPoseFor("loss", false, true)).toBeNull();
    expect(crewPoseFor("loss", false, false)).toBeNull();
  });

  it("a draw: both Kings wave to each other", () => {
    expect(crewPoseFor("draw", true, true)).toBe("wave");
    expect(crewPoseFor("draw", false, true)).toBe("wave");
    expect(crewPoseFor("draw", true, false)).toBeNull();
  });
});

describe("timing", () => {
  it("the moment lasts 2 to 3 seconds, after a shorter slow motion than before", () => {
    expect(FIELD_MOMENT_SEC).toBeGreaterThanOrEqual(2);
    expect(FIELD_MOMENT_SEC).toBeLessThanOrEqual(3);
    expect(MOMENT_MS).toBe(FIELD_MOMENT_SEC * 1000);
    expect(revealPlan(false, true)).toEqual({ blowMs: BLOW_MS, momentMs: MOMENT_MS });
    expect(revealPlan(true, true).momentMs).toBe(0);
    expect(BLOW_MS).toBeLessThan(1600);
    expect(skipsToCard("Enter") && skipsToCard(" ") && skipsToCard("Escape")).toBe(true);
    expect(skipsToCard("Tab") || skipsToCard("a")).toBe(false);
  });

  it("a cheering crew hops, never higher than HOP_HEIGHT, and lands at both ends", () => {
    expect(hopAt("cheer", 0)).toBe(0);
    expect(hopAt("cheer", FIELD_MOMENT_SEC)).toBe(0);
    let top = 0;
    for (let t = 0; t <= FIELD_MOMENT_SEC; t += 0.01) {
      const h = hopAt("cheer", t);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(HOP_HEIGHT + 1e-9);
      top = Math.max(top, h);
    }
    expect(top).toBeGreaterThan(HOP_HEIGHT * 0.9);
    // One hop per arm pump: at its middle the crew is up.
    expect(hopAt("cheer", CHEER_HOP_SEC * 1.5)).toBeGreaterThan(HOP_HEIGHT * 0.8);
    // The shrug and the wave stand still.
    for (const pose of ["shrug", "wave"] as const) for (let t = 0; t < 3; t += 0.1) expect(hopAt(pose, t)).toBe(0);
  });

  it("the puff-up grows in and goes back by the end", () => {
    expect(growAt(0, KING_GROW)).toBe(1);
    expect(growAt(FIELD_MOMENT_SEC, KING_GROW)).toBe(1);
    expect(growAt(1, KING_GROW)).toBeCloseTo(KING_GROW);
    expect(growAt(1, CREW_GROW)).toBeCloseTo(CREW_GROW);
    expect(KING_GROW).toBeGreaterThan(CREW_GROW);
  });

  it("the confetti pops over your towers inside the moment", () => {
    for (const at of CONFETTI_AT) expect(at).toBeLessThan(FIELD_MOMENT_SEC - 0.5);
  });
});

describe("the confetti's colours", () => {
  it("mostly your team's colour (in the colour-blind palette too), with a little gold and cream", () => {
    const p = confettiPalette("player");
    const main = TEAM.default.player.main;
    expect(p.filter((c) => c === main).length).toBeGreaterThanOrEqual(3);
    expect(p).toContain(0xffd23f);
    // Never the other team's red or orange.
    for (const c of p) expect([TEAM.default.enemy.main, TEAM.cb.enemy.main]).not.toContain(c);
  });
});

/**
 * A small rig with the cast's bone names and parents, its chest and arms
 * turned odd ways (as a real rig's are), and an idle clip that holds them.
 */
function testRig(): { root: THREE.Group; bones: THREE.Bone[]; idle: THREE.AnimationClip; parents: number[] } {
  const parentOf: Record<string, string | null> = {
    root: null, hips: "root", spine: "hips", chest: "spine", head: "chest",
    upperarml: "chest", lowerarml: "upperarml", wristl: "lowerarml", handl: "wristl", handslotl: "handl",
    upperarmr: "chest", lowerarmr: "upperarmr", wristr: "lowerarmr", handr: "wristr", handslotr: "handr",
    upperlegl: "hips", lowerlegl: "upperlegl", footl: "lowerlegl", toesl: "footl",
    upperlegr: "hips", lowerlegr: "upperlegr", footr: "lowerlegr", toesr: "footr",
  };
  const bones = BONES.map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  });
  const at = (n: string): THREE.Bone => bones[BONES.indexOf(n as (typeof BONES)[number])];
  BONES.forEach((name) => {
    const p = parentOf[name];
    if (p) at(p).add(at(name));
  });
  // Offsets: arms hang from the shoulders (down their own -y), legs under the hips.
  at("hips").position.set(0, 0.5, 0);
  at("spine").position.set(0, 0.1, 0);
  at("chest").position.set(0, 0.15, 0);
  at("head").position.set(0, 0.2, 0);
  at("upperarml").position.set(0.2, 0.12, 0);
  at("upperarmr").position.set(-0.2, 0.12, 0);
  for (const s of ["l", "r"]) {
    at(`lowerarm${s}`).position.set(0, -0.25, 0);
    at(`wrist${s}`).position.set(0, -0.22, 0);
    at(`hand${s}`).position.set(0, -0.05, 0);
  }
  // Odd frames, as an exported rig has: the chest turned about y, the arms rolled.
  at("root").quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
  at("chest").quaternion.setFromEuler(new THREE.Euler(0, 0.4, 0.1));
  at("upperarml").quaternion.setFromEuler(new THREE.Euler(0.3, 1.1, 0.5));
  at("upperarmr").quaternion.setFromEuler(new THREE.Euler(-0.2, -0.7, -0.4));
  at("lowerarml").quaternion.setFromEuler(new THREE.Euler(0.6, 0.2, 0));
  const root = new THREE.Group();
  root.add(at("root"));
  const tracks = bones.map((b) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, [0, 1], [...b.quaternion.toArray(), ...b.quaternion.toArray()]));
  const idle = new THREE.AnimationClip("TestIdle", 1, tracks);
  const parents = bones.map((b) => (b.parent && (b.parent as THREE.Bone).isBone ? bones.indexOf(b.parent as THREE.Bone) : -1));
  return { root, bones, idle, parents };
}

/** Where a limb points in the rig's frame after its pose's clip has played to `t`. */
function limbAt(pose: CrewPose, t: number, from: string, to: string): THREE.Vector3 {
  const r = testRig();
  const clip = poseClip(pose, r.idle, r.parents, r.bones.map((b) => b.quaternion.clone()), r.bones.map((b) => b.position.clone()));
  const mixer = new THREE.AnimationMixer(r.root);
  mixer.clipAction(clip).play();
  mixer.setTime(t);
  r.root.updateMatrixWorld(true);
  const p = (n: string): THREE.Vector3 => r.bones[BONES.indexOf(n as (typeof BONES)[number])].getWorldPosition(new THREE.Vector3());
  return p(to).sub(p(from)).normalize();
}

describe("the poses", () => {
  it("each starts and ends on the idle, its keys in order and inside its length", () => {
    for (const pose of ["cheer", "shrug", "wave"] as const) {
      const def = CREW_POSES[pose];
      expect(def.keys[0].aim).toBeUndefined();
      expect(def.keys.at(-1)!.aim).toBeUndefined();
      expect(def.keys.at(-1)!.t).toBe(def.length);
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i].t).toBeGreaterThan(def.keys[i - 1].t);
      expect(def.length).toBeLessThanOrEqual(FIELD_MOMENT_SEC + 1e-9);
    }
  });

  it("point the arms where their keys say, however the bones are turned", () => {
    for (const pose of ["cheer", "shrug", "wave"] as const) {
      const key = CREW_POSES[pose].keys[1];
      for (const [bone, end] of [["upperarml", "lowerarml"], ["lowerarml", "wristl"], ["upperarmr", "lowerarmr"], ["lowerarmr", "wristr"]] as const) {
        const want = key.aim?.[bone];
        if (!want) continue;
        const got = limbAt(pose, key.t, bone, end);
        const w = new THREE.Vector3(...want).normalize();
        expect(got.angleTo(w), `${pose} ${bone}`).toBeLessThan(0.02);
      }
    }
  });

  it("the cheer holds both hands up and wide, mirrored; the shrug's forearms go out low; the wave raises one arm", () => {
    const cheer = CREW_POSES.cheer.keys[1].aim!;
    expect(cheer.lowerarml![1]).toBeGreaterThan(0.7);
    expect(cheer.upperarml![0]).toBeGreaterThan(0.3);
    expect(cheer.upperarmr![0]).toBeCloseTo(-cheer.upperarml![0]);
    const shrug = CREW_POSES.shrug.keys[1].aim!;
    expect(shrug.lowerarml![0]).toBeGreaterThan(0.7);
    expect(shrug.lowerarml![1]).toBeLessThan(0.5);
    expect(shrug.upperarml![1]).toBeLessThan(0);
    const wave = CREW_POSES.wave.keys[1].aim!;
    expect(wave.upperarml![1]).toBeGreaterThan(0.4);
    expect(wave.upperarmr).toBeUndefined();
  });

  it("a bone no key aims keeps its idle (the legs never move)", () => {
    const r = testRig();
    const clip = poseClip("cheer", r.idle, r.parents, r.bones.map((b) => b.quaternion.clone()), r.bones.map((b) => b.position.clone()));
    const track = clip.tracks.find((t) => t.name === "upperlegl.quaternion")!;
    const q0 = r.bones[BONES.indexOf("upperlegl")].quaternion;
    for (let i = 0; i < track.values.length; i += 4) {
      const q = new THREE.Quaternion().fromArray(track.values as unknown as number[], i);
      expect(q.angleTo(q0)).toBeLessThan(1e-6);
    }
  });
});
