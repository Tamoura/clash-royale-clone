import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { CARDS, type CardId } from "../../game/cards";
import { helloOf } from "../scene/views/hello";
import { HEAD_SCALE } from "./bake";
import { ARMS, JOY_LEN, armsFor, dropAct, helloPose, joyPose, layBones, newActPose, restAct, type ActPose } from "./greet";
import { BONES, BONE_INDEX, HEAD_BONE } from "./loader";
import { FILES, type Variant } from "./types";
import type { KitUnit } from "./unit";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";

/*
 * The real rig, the real clips and the real weapons, posed by the acts of
 * greet.ts. The Cannon Giant once said hello with the mouth of his cannon on
 * his own eye: nothing a troop holds may come before its face, or its head,
 * while it greets or hops for joy.
 */

const rigs = new Map<string, THREE.Object3D>();
const clips = new Map<string, THREE.AnimationClip>();

beforeAll(async () => {
  vi.stubGlobal("self", globalThis); // the loader asks it for the pictures, which nobody needs here
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  for (const f of ["anims", ...FILES]) {
    const b = readFileSync(new URL(`../../../public/models/troops/${f}.glb`, import.meta.url));
    const gltf = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
    gltf.scene.updateMatrixWorld(true);
    rigs.set(f, gltf.scene);
    for (const c of gltf.animations) clips.set(c.name, c);
  }
  quiet.mockRestore();
});
afterAll(() => vi.unstubAllGlobals());

const SLOT = BONE_INDEX.get("handslotr")!;

/** The far end of what a variant's right hand holds, in the hand slot's space (unit.ts tipOf). */
function tipOf(v: Variant): THREE.Vector3 {
  const tip = new THREE.Vector3();
  const p = new THREE.Vector3();
  const reach = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4): void => {
    for (let i = 0; i < at.count; i++) if (p.fromBufferAttribute(at, i).applyMatrix4(m).lengthSq() > tip.lengthSq()) tip.copy(p);
  };
  for (const prop of v.props) {
    const [file, node] = prop.includes(":") ? prop.split(":") : [v.file, prop];
    const slot = rigs.get(file)!.getObjectByName("handslotr")!;
    const home = slot.matrixWorld.clone().invert();
    slot.getObjectByName(node)?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) reach((o as THREE.Mesh).geometry.getAttribute("position"), home.clone().multiply(o.matrixWorld));
    });
  }
  const home = rigs.get(v.file)!.getObjectByName("handslotr")!.matrixWorld.clone().invert();
  for (const x of v.extras ?? []) if (x.bone === "handslotr") reach(x.geo().getAttribute("position"), x.local ? new THREE.Matrix4() : home);
  return tip;
}

/** A figure's own bones at rest. */
function bonesOf(v: Variant): THREE.Bone[] {
  const rig = rigs.get(v.file)!;
  const bones = BONES.map((name) => {
    const s = rig.getObjectByName(name)!;
    const b = Object.assign(new THREE.Bone(), { name });
    b.position.copy(s.position);
    b.quaternion.copy(s.quaternion);
    return b;
  });
  BONES.forEach((name, i) => bones[BONE_INDEX.get(rig.getObjectByName(name)!.parent!.name) ?? -1]?.add(bones[i]));
  return bones;
}

/** The way the battle camera looks at a troop that has turned to it (it looks down some 55 degrees). */
const VIEW = new THREE.Vector3(0, -0.82, -0.57).normalize();

/** How near a weapon comes (in head sizes): its shaft to the middle of the face as we see it, where it is in front of it, and its far end to the middle of the head. */
function near(bones: THREE.Bone[], tip: THREE.Vector3, head: number): { face: number; tip: number } {
  bones[0].updateMatrixWorld(true);
  const at = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(0, y * head, z * head).applyMatrix4(bones[HEAD_BONE].matrixWorld);
  const face = at(0.42, 0.5);
  const hand = new THREE.Vector3().setFromMatrixPosition(bones[SLOT].matrixWorld);
  const end = tip.clone().applyMatrix4(bones[SLOT].matrixWorld);
  let best = Infinity;
  for (let i = 0; i <= 20; i++) {
    const p = hand.clone().lerp(end, i / 20).sub(face);
    const deep = p.dot(VIEW);
    if (deep < 0) best = Math.min(best, p.addScaledVector(VIEW, -deep).length());
  }
  return { face: best / head, tip: end.distanceTo(at(0.45, 0)) / head };
}

describe("no weapon comes before a face, or near a head, in a hello or a joy", () => {
  for (const [edition, cast] of [["classic", CLASSIC], ["golden", GOLDEN]] as const) {
    it(`${edition}: every card, over the whole act`, () => {
      let seen = 0;
      for (const [id, v] of Object.entries(cast)) {
        if (!(id in CARDS)) continue;
        const tip = tipOf(v);
        if (tip.length() < 0.35) continue; // a bare fist, a gauntlet
        seen++;
        const bones = bonesOf(v);
        const idle = clips.get(v.idle)!;
        const u = { bones, tip, actions: { idle: { getClip: () => idle } } } as unknown as KitUnit;
        const hello = helloOf(id as CardId, edition === "golden");
        const acts: [string, THREE.AnimationClip, number, (t: number, o: ActPose) => ActPose][] = [
          [hello, idle, 0.6, (t, o) => helloPose(hello, t, 0.6, false, o)],
          // On its way when it hops: over the walk.
          ["joy", clips.get(v.walk)!, JOY_LEN, (t, o) => joyPose(t, 0, o)],
          ...(id === "archers" ? [["cheer", idle, 0.6, (t: number, o: ActPose) => helloPose("cheer", t, 0.6, false, o)] as [string, THREE.AnimationClip, number, (t: number, o: ActPose) => ActPose]] : []),
        ];
        for (const [act, clip, len, pose] of acts) {
          const mixer = new THREE.AnimationMixer(bones[0]);
          mixer.clipAction(clip).play();
          // Wherever in its clip the act finds it.
          for (const from of [0, 0.25, 0.5, 0.75]) {
            let hidden = 0;
            for (let t = 0; t <= len; t += 1 / 30) {
              dropAct(u);
              mixer.setTime((from * clip.duration + t) % clip.duration);
              layBones(u, pose(t, restAct(newActPose())));
              const n = near(bones, tip, v.headScale ?? HEAD_SCALE);
              if (n.face < 0.4) hidden++;
              expect(n.tip, `${id} ${act} at ${t.toFixed(2)}: the far end from the head`).toBeGreaterThan(0.5);
            }
            // (A sword on its way down may pass for one frame.)
            expect(hidden, `${id} ${act}: frames with the weapon before the face`).toBeLessThanOrEqual(1);
          }
        }
      }
      expect(seen).toBeGreaterThan(14);
    });
  }

  for (const [edition, cast] of [["classic", CLASSIC], ["golden", GOLDEN]] as const) {
    it(`${edition}: every card, standing and on its way`, () => {
      for (const [id, v] of Object.entries(cast)) {
        if (!(id in CARDS)) continue;
        const tip = tipOf(v);
        if (tip.length() < 0.35) continue;
        // At rest its far end keeps well off (the Cannon Giant used to stand with the mouth of his
        // cannon at his temple, 0.57); on its way the arm swings it a little nearer.
        for (const [clip, far] of [[clips.get(v.idle)!, 0.85], [clips.get(v.walk)!, 0.7]] as const) {
          const bones = bonesOf(v);
          const mixer = new THREE.AnimationMixer(bones[0]);
          mixer.clipAction(clip).play();
          for (let t = 0; t < clip.duration; t += 1 / 30) {
            mixer.setTime(t);
            const n = near(bones, tip, v.headScale ?? HEAD_SCALE);
            expect(n.tip, `${id} ${clip.name} at ${t.toFixed(2)}: the far end from the head`).toBeGreaterThan(far);
            expect(n.face, `${id} ${clip.name} at ${t.toFixed(2)}: before the face`).toBeGreaterThan(0.4);
          }
        }
      }
    });
  }

  it("a weapon that stands up out of the fist stays low in a joy; anything else goes up with the arm", () => {
    const up = (v: Variant): string => armsFor({ tip: tipOf(v) }, "joy");
    for (const id of ["royal-giant", "executioner", "pekka", "mini-pekka", "valkyrie", "knight", "witch"]) expect(up(CLASSIC[id]), id).toBe("joyLow");
    for (const id of ["archers", "musketeer", "wizard", "prince", "mega-knight"]) expect(up(CLASSIC[id]), id).toBe("joy");
    for (const k of ARMS.joyLow!) for (const limb of ["upperarmr", "lowerarmr"] as const) expect(k.aim![limb]![1]).toBeLessThan(-0.8);
  });
});
