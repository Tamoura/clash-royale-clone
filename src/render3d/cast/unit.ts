/**
 * A cast UNIT: one baked variant on its own skeleton (23 bones and one
 * bone texture), its own material instance (hit and status tints) and an
 * AnimationMixer. The view scales and squashes `group`; the bones and the
 * one skinned mesh live inside it.
 */
import * as THREE from "three";
import type { Side } from "../../game/arena";
import { reducedMotion } from "../../ui/prefs";
import { HEAD_SCALE, atlasFiles, castBeforeRender, castMaterial, type Baked } from "./bake";
import { BONE_INDEX, bodyClip, clipSpeed, clips, sitHipY, type Source } from "./loader";
import { makeMount, type Mount } from "./mounts";
import { moveClip, moveContact, moveOf } from "./moves";
import type { Variant } from "./types";

export interface KitUnit {
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  mixer: THREE.AnimationMixer;
  actions: {
    idle: THREE.AnimationAction;
    walk: THREE.AnimationAction;
    attack: THREE.AnimationAction;
    hit?: THREE.AnimationAction;
    death?: THREE.AnimationAction;
    /** A rider's sitting legs (always on). */
    lower?: THREE.AnimationAction;
  };
  /** A rider's mount (its own small skinned draw, sharing the material). */
  mount?: Mount;
  /** The one mesh that casts into the shadow map (the mount for a rider). */
  caster: THREE.Mesh;
  /** Seconds this unit has animated (the mount's breathing clock). */
  clock: number;
  /** Blend weights of idle / walk / attack. */
  weights: [number, number, number];
  /** Head-top height of the scaled model, for the HP bar and stars. */
  height: number;
  strike: number;
  /** Walk speed multiplier when no ground speed is given (B's API). */
  pace: number;
  /** The variant's resting scale (the view layers its entrance and hit squash on it). */
  scale: number;
  skeleton: THREE.Skeleton;
  /** The skeleton's bones in BONES order (swarm members copy their leader's). */
  bones: THREE.Bone[];
  /** Ground speed of the walk clip at time scale 1, rig units per second. */
  walkSpeed: number;
  /** Card+side key for swarm pose sharing ("" for crews and ghosts). */
  swarmKey: string;
  side: Side;
  cardId: string;
  /** The far end of its weapon, in the right hand slot's own space. */
  tip: THREE.Vector3;
  /** Its head's size about the neck, and how sooty it is (0..1, a live uniform: bake.ts). */
  headScale: number;
  soot: { value: number };
  /** A mood bends its arms and head right now, and the clips' own pose of those bones (animate.ts dressMood). */
  worn: boolean;
  kept: THREE.Quaternion[];
  /** Seconds left of the hit react. */
  hitT: number;
  /** Seconds accumulated since the mixer last stepped. */
  acc: number;
  /** Which beat of its swarm it steps to (mates.ts). */
  beat: number;
  dying: boolean;
  /** What a small act laid over the clips' pose (greet.ts): on this frame, and the bones as the clips had them. */
  over?: { on: boolean; was: Float32Array };
}

/**
 * Where in each attack clip (0..1) the weapon really reaches its target,
 * measured on the rig's weapon tip (notes/features/r12-hits.md). The
 * variants' own `strike` guesses put chops an eighth of a second late: the
 * sword was still overhead when the hit showed.
 */
export const CLIP_CONTACT: Readonly<Record<string, number>> = {
  "1H_Melee_Attack_Slice_Diagonal": 0.41,
  "2H_Melee_Attack_Chop": 0.52,
  "1H_Melee_Attack_Chop": 0.565,
  "1H_Melee_Attack_Stab": 0.27,
  "2H_Melee_Attack_Spin": 0.49,
  "Dualwield_Melee_Attack_Chop": 0.4,
  Unarmed_Melee_Attack_Punch_A: 0.35,
  Throw: 0.54,
};

const HAND = BONE_INDEX.get("handslotr")!;
/** The far end of what a variant's right hand holds, in the hand slot's space: found once a bake. */
function tipOf(b: Baked, inverse: THREE.Matrix4): THREE.Vector3 {
  if (b.tip) return b.tip;
  const tip = (b.tip = new THREE.Vector3());
  const at = b.geometry.getAttribute("position");
  const bone = b.geometry.getAttribute("skinIndex");
  const p = new THREE.Vector3();
  for (let i = 0; i < b.vertices; i++) {
    if (bone.getX(i) === HAND && p.fromBufferAttribute(at, i).applyMatrix4(inverse).lengthSq() > tip.lengthSq()) tip.copy(p);
  }
  return tip;
}

/** Assemble a unit of a baked variant for a (viewer-relative) side. */
export function makeUnit(cardId: string, v: Variant, b: Baked, src: Source, side: Side, swarmKey: string, crew = false): KitUnit {
  const group = new THREE.Group();
  group.name = "kitTroop";
  group.scale.setScalar(v.scale);
  const bones = src.bones.map((s) => {
    const bone = new THREE.Bone();
    bone.name = s.name;
    bone.position.copy(s.position);
    bone.quaternion.copy(s.quaternion);
    bone.scale.copy(s.scale);
    return bone;
  });
  src.bones.forEach((s, i) => {
    const parent = s.parent ? BONE_INDEX.get(s.parent.name) : undefined;
    if (parent !== undefined && (s.parent as THREE.Bone).isBone) bones[parent].add(bones[i]);
    else group.add(bones[i]);
  });
  const skeleton = new THREE.Skeleton(bones, src.inverses.map((m) => m.clone()));
  // Only a tower's crew can show your troop through it (the see-through window).
  const material = castMaterial(b.atlas, side, { see: crew });
  const mesh = new THREE.SkinnedMesh(b.geometry, material);
  mesh.name = "kitBody";
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.onBeforeRender = castBeforeRender;
  group.add(mesh);

  // A rider sits on its mount: the body moves up to the seat, the mount (in world units) goes under it.
  let mount: Mount | undefined;
  let seatY = 0;
  if (v.mount) {
    const seat = new THREE.Group();
    seat.name = "seat";
    const size = v.mount.size ?? 1;
    seatY = (v.mount.seat * size) / v.scale - sitHipY;
    seat.position.set(0, seatY, ((v.mount.seatZ ?? 0) * size) / v.scale);
    for (const o of [...group.children]) seat.add(o);
    group.add(seat);
    const tiles = atlasFiles(v).length + 2;
    mount = makeMount(cardId, v.mount, material, tiles, tiles - 2, tiles - 1);
    mount.group.scale.setScalar(size / v.scale);
    group.add(mount.group);
  }

  const mixer = new THREE.AnimationMixer(group);
  const used = new Set<string>();
  const action = (name: string, play = true, own?: THREE.AnimationClip): THREE.AnimationAction => {
    let clip = own ? own : v.mount && name !== "Death_A" ? bodyClip(name, "upper") : (clips.get(name) ?? clips.get("Idle")!);
    // Two roles on one clip (a rider's idle and walk) need two actions: the mixer keeps one per clip.
    if (used.has(clip.name)) clip = roleCopy(clip, used.size);
    used.add(clip.name);
    const a = mixer.clipAction(clip);
    if (play) a.play();
    return a;
  };
  // Our own move over the stance it stands in, or the pack's clip.
  const tip = tipOf(b, src.inverses[HAND]);
  const calm = reducedMotion();
  const move = crew ? undefined : moveOf(v, calm);
  const own = move && moveClip(move, { tip, rider: v.mount !== undefined, calm }, clips.get(v.idle) ?? clips.get("Idle")!, src.bones);
  const actions: KitUnit["actions"] = { idle: action(v.idle), walk: action(v.walk), attack: action(v.attack, true, own) };
  if (v.mount) {
    actions.lower = mixer.clipAction(bodyClip("Sit_Chair_Idle", "lower"));
    actions.lower.play();
  }
  actions.attack.paused = true; // posed from the sim's attack timer, never by the mixer clock
  actions.walk.setEffectiveWeight(0);
  actions.attack.setEffectiveWeight(0);
  if (clips.has("Hit_A")) {
    actions.hit = action("Hit_A");
    actions.hit.paused = true;
    actions.hit.setEffectiveWeight(0);
  }
  if (clips.has("Death_A")) actions.death = action("Death_A", false);
  // Units start their idle at different points (a deterministic hash, not the sim's randomness).
  actions.idle.time = (((cardId.length * 7919 + bones.length * 104729 + mixerSeed++) % 997) / 997) * actions.idle.getClip().duration;
  mixer.update(0);
  const unit: KitUnit = {
    group,
    mesh,
    mixer,
    actions,
    weights: [1, 0, 0],
    height: (b.top + seatY) * v.scale,
    strike: move ? moveContact(move) : (CLIP_CONTACT[v.attack] ?? v.strike),
    pace: 1,
    scale: v.scale,
    skeleton,
    bones,
    walkSpeed: clipSpeed.get(v.walk) ?? 0,
    swarmKey,
    side,
    cardId,
    tip,
    headScale: v.headScale ?? HEAD_SCALE,
    soot: material.userData.soot as { value: number },
    worn: false,
    kept: [],
    hitT: 0,
    acc: 0,
    beat: 0,
    dying: false,
    mount,
    caster: mount ? mount.mesh : mesh,
    clock: 0,
  };
  group.userData.kitUnit = unit; // disposeDeep frees its skeleton and swarm slot
  return unit;
}

let mixerSeed = 1;

const copies = new Map<string, THREE.AnimationClip>();
/** A shared, renamed copy of a clip for a second role (cached: every unit reuses it). */
function roleCopy(clip: THREE.AnimationClip, role: number): THREE.AnimationClip {
  const key = `${clip.name}#${role}`;
  let c = copies.get(key);
  if (!c) {
    c = clip.clone();
    c.name = key;
    copies.set(key, c);
  }
  return c;
}
