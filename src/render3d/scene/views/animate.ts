/**
 * Per-frame unit animation: interpolated placement between sim ticks, the
 * drop-in entrance, hit reactions (directional recoil, flash, squint),
 * status poses (stun daze, freeze in an ice shell, slow), the attack in
 * each unit's own style, speed-matched walking, living faces, and the
 * knockout / shatter / tumble when a unit leaves the field.
 *
 * Everything here reads the battle state and never writes it: lockstep
 * and replays are untouched by anything a frame does.
 */
import * as THREE from "three";
import { DEPLOY_DELAY, distance, type BattleEvent, type Entity } from "../../../game/battle";
import { getCard } from "../../../game/cards";
import { HOLD_SLACK, RAGE_BOOST, isRaged, moveGoal } from "../../../game/sim";
import { reducedMotion } from "../../../ui/prefs";
import { animateTroop, type TroopRig } from "../../characters3d";
import { damageLabel } from "../../popups";
import { blobShadowScale, DUST_INTERVAL } from "../../ground";
import { blowOf, blowTrauma, type Blow } from "../../impactfx";
import { deathMotion, toppleDirection } from "../../deathfx";
import { CAMP_FALL_WINDOW, DROP_FALL, campDoorFor, dropDelay, dropDuration, dropPose, fromCamp, isCamp, popDuration, popPose, riseDelay, type CampFall, type DropPose, type PopPose } from "../../spawnfx";
import { ARABIC } from "../../theme";
import type { Battle3D } from "../../scene3d";
import { SIM_DT, animClock, clampAlpha, pushSample, sampleTrack } from "../../anim/interp";
import {
  TOWER_ARCHETYPE,
  MAX_WINDUP,
  archetypeFor,
  attackSwing as swingCurve,
  newSwingPose,
  rigArchetype,
  setRigArchetype,
  type Archetype,
  type SwingPose,
} from "../../anim/archetypes";
import { gaitCadence } from "../../anim/gait";
import { REEL_TIME, newReelPose, newStrikePose, reelPose, reelPower, strikePose } from "../../anim/react";
import {
  SQUINT_TIME,
  blinkShut,
  dropSkinGrain,
  faceOf,
  newBlinkClock,
  poseFace,
  type BlinkClock,
  type FaceRig,
} from "../../anim/face";
import { startDeath, stepDeath } from "../../anim/deaths";
import {
  FLASH_TIME,
  HOP_TIME,
  LOOK,
  SPAWN_POP_TIME,
  TOWER_DEATH_TIME,
  TROOP_DEATH_TIME,
  easeOutBack,
  targetOf,
  toWorld,
  viewSide,
  type DyingView,
  type EntityView,
} from "../common";
import { addShake } from "../camera";
import { landmarkLeap } from "../arena/landmarks";
import { contactRing, damagePopup, megaSlam, swarmPuff, swarmSized } from "../fx/effects";
import { gather, pieces, ribbonsOf, swing, swingLead } from "../fx/hits";
import { projectileStyle } from "../../projectiles";
import { BONE_INDEX } from "../../cast/loader";
import type { KitUnit } from "../../cast/unit";
import { CELL } from "../fx/atlas";
import type { VfxPool } from "../fx/pool";
import { fxTeamColor, rageLick } from "../fx/spells";
import { spellLandDelay } from "../../spellTiming";
import { beforeClips, endMood, flingArms, lastLook, moodOf, moodsOnEvent, playMood } from "./moods";
import { CONTACT_SHADOW, hpBarVisible, makeStunSprite, setHpFill } from "./troops";
import { troopShadowLevel } from "../post";
import { SHADOW_SLOPE } from "../sky";
import { animateKitTroop, LEAN, leanQuaternion, startKitDeath, stepKitDeath, swarmLeader, VIEW_DIR } from "../../cast/index";
import { TOWER_FLASH_MAX, TROOP_FLASH_MAX, syncRim } from "../../look/material";
import { currentQuality } from "../../quality";
import { layAct, restAct } from "../../cast/greet";
import { FACE } from "../../cast/smile";
import { liven, livenOnEvent, type Lively } from "./hello";

/** A troop view's animation state (created on its first frame). */
export interface TroopAnim {
  cardId: Entity["cardId"];
  side: Entity["side"];
  arch: Archetype;
  /** Rig scale as built (the size class), for gait cadence. */
  rigScale: number;
  /** Stride rate at the unit's own speed, rad/s. */
  cadence: number;
  /** Per-view animation time: stops while stunned or frozen. */
  clock: number;
  /** The shared animation clock as of last frame. */
  seen: number;
  /** Walk-cycle angle. */
  stride: number;
  /** Walking, as fed to the pose (held through a stun). */
  moving: boolean;
  pose: SwingPose;
  face: FaceRig | null;
  blink: BlinkClock;
  /** The head's own roll, restored after a daze wobble. */
  headRoll: number;
  squintT: number;
  /** Recoil of the latest blow (world, attacker -> victim) and when it landed. */
  recoilX: number;
  recoilZ: number;
  recoilAt: number;
  /** Battle time a spell that hurts last reached it, and how long that spell's picture takes to land. */
  tossedAt: number;
  tossWait: number;
  /** Enraged: seconds to the next lick at its feet, and which side comes next. */
  lickT: number;
  lickSide: number;
  /** Direction of the reel now playing (world, unit or zero), its time so far and how hard the hit was. */
  jigX: number;
  jigZ: number;
  reelT: number;
  reelP: number;
  /** A melee fighter's blow (null for shooters): its swing's stroke and its weight. */
  blow: Blow | null;
  /** A caster's light is already gathering for this spell. */
  lit: boolean;
  /** The attack timer last frame, and whether this blow's stroke is already in the air. */
  cd: number;
  swung: boolean;
  /** Seconds this unit waits in its deploy group's drop stagger. */
  dropDelay: number;
  landed: boolean;
  /**
   * World point a unit hops out from: a Pebble Golem from its Stone Golem's
   * last spot, a camp's unit from the camp's door; null for every other
   * entrance.
   */
  popFrom: { x: number; z: number } | null;
  /** Walk-cycle half-steps taken (a heavy stomper thuds on each new one). */
  steps: number;
  /** Its hello, its glances back and its joys (hello.ts), from its first frame on. */
  live?: Lively;
}

/** A troop that drops in from the sky (not risers or the slam entrance). */
function drops(view: EntityView): boolean {
  return view.spawnStyle === "drop" || view.spawnStyle === "pop";
}

/** How much of the lunges and reels is left under reduced motion (they are small, but there are many). */
const STILL_SHARE = 0.4;
/** A body flashes at most once in this many seconds, however many blows land (safe for light-sensitive children: under 3 a second). */
export const FLASH_GAP = 0.36;
/** Seconds a blow's direction stays fresh (covers projectile flight). */
const RECOIL_FRESH = 1.2;
/** A troop gone this soon after a spell reached it was beaten by that spell (seconds). */
const SAME_HIT = 0.12;
/** Seconds between two licks of flame at an enraged troop's feet (they come up left and right in turn). */
const RAGE_LICK = 0.2;
/** Emissive tints for status poses. */
/** Iced over, but still itself: a breath of cold light on it (the block of ice round it says the rest: moods.ts). */
const FROZEN_TINT = [0.01, 0.05, 0.09] as const;
const SLOW_TINT = [0.12, 0.04, 0.17] as const;
/** Hit flash on troops: a mix toward #FFF4E0 of at most HIT_FLASH_PEAK (art bible 6: never white, never blooms). */
export const HIT_FLASH = [1, 0.957, 0.878] as const;
export const HIT_FLASH_PEAK = TROOP_FLASH_MAX;
/**
 * Towers and buildings take many hits: a full-white emissive frame turned
 * the whole tower into a solid white block on every one. They get a soft
 * warm pulse instead (peak TOWER_FLASH_PEAK), rising and falling over
 * TOWER_FLASH_TIME, a little longer than a troop's snap so it reads as a throb.
 */
export const TOWER_FLASH = [1, 0.82, 0.62] as const;
export const TOWER_FLASH_PEAK = TOWER_FLASH_MAX;
export const TOWER_FLASH_TIME = 0.22;

/**
 * The emissive tint of a hit flash, written into `out` (r, g, b). A tower
 * or building swells to a soft warm tint (peak TOWER_FLASH_PEAK, 0.25) and
 * back over TOWER_FLASH_TIME; a troop takes troopFlashTint (peak
 * HIT_FLASH_PEAK, never white). `left` is the flash time left; `_fresh`
 * (the blow landed this frame) is kept for the old signature.
 */
export function hitFlashTint(structure: boolean, left: number, _fresh: boolean, out: number[]): number[] {
  if (!structure) return troopFlashTint(left, out);
  const u = Math.min(1, Math.max(0, 1 - left / TOWER_FLASH_TIME)); // 0 -> 1 over the pulse
  const k = TOWER_FLASH_PEAK * Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.1));
  out[0] = TOWER_FLASH[0] * k;
  out[1] = TOWER_FLASH[1] * k;
  out[2] = TOWER_FLASH[2] * k;
  return out;
}

/**
 * A troop's hit flash (art bible 6), written into `out`: it jumps to
 * HIT_FLASH_PEAK (0.35) of a warm white (#FFF4E0) when the blow lands and
 * fades over FLASH_TIME (80 ms). The cast's shader MIXES toward it; the
 * procedural rigs add it as emissive. Never white, never past the bloom
 * threshold. `left` is the flash time left.
 */
export function troopFlashTint(left: number, out: number[]): number[] {
  const k = HIT_FLASH_PEAK * Math.min(1, Math.max(0, left / FLASH_TIME));
  out[0] = HIT_FLASH[0] * k;
  out[1] = HIT_FLASH[1] * k;
  out[2] = HIT_FLASH[2] * k;
  return out;
}

/** Cards whose footfalls thud: a dust burst and a little camera bump per step. */
const STOMPERS = new Set<Entity["cardId"]>(["stone-golem"]);
/** Seconds after a Stone Golem falls that its pebbles count as bursting out of it. */
const POP_WINDOW = 0.5;

/** Freeze spells in force, tracked render-side from 'spell' events. */
interface FreezeZone {
  x: number;
  y: number;
  r: number;
  start: number;
  until: number;
}

/** Per-battle-view render state the scene class doesn't carry itself. */
interface SceneAnim {
  /** The shared animation clock (sim time + alpha, held by hit-stop). */
  clock: number;
  freezes: FreezeZone[];
  /** Recent Stone Golem deaths (sim time, arena spot): their pebbles pop out. */
  golemFalls: { x: number; y: number; at: number }[];
  /** Recent camp (Tombstone) falls: the units it releases hop out of its door. */
  campFalls: CampFall[];
  /** How far bodies lunge and reel this frame (1, or STILL_SHARE under reduced motion), read once a frame. */
  move: number;
  moveAt: number;
  /** How much faster than the drawing clock the battle runs: 1, or 2 and 4 in Watch again. */
  rush: number;
}

const SCENES = new WeakMap<Battle3D, SceneAnim>();
/** Entity -> its view, for event handlers that only know a position. */
const VIEW_OF = new WeakMap<Entity, EntityView>();

function sceneAnim(b: Battle3D): SceneAnim {
  let s = SCENES.get(b);
  if (!s) {
    s = { clock: 0, freezes: [], golemFalls: [], campFalls: [], move: 1, moveAt: NaN, rush: 1 };
    SCENES.set(b, s);
  }
  return s;
}

// Render-loop scratch (render-avoid-allocations).
const POS = { x: 0, z: 0 };
const DIR = { x: 0, z: 0 };
const DROP: DropPose = { visible: true, y: 0, sx: 1, sy: 1, sz: 1 };
const POP: PopPose = { visible: true, y: 0, sx: 1, sy: 1, sz: 1, f: 0 };
const TINT = [0, 0, 0];
const TOWER_POSE = newSwingPose();
const MOOD = { clock: 0, stunned: false, frozen: false, raged: false, busy: 0, move: true };
const STRIKE = newStrikePose();
const REEL = newReelPose();
const WIDE = new THREE.Vector3();
const HAND = BONE_INDEX.get("handslotr")!;
/** A speed line over a troop falling in: its top and its foot. */
const STREAK = new Float32Array(6);

/**
 * Signed attack swing for callers that animate a rig straight from an
 * entity (the tower crews): see archetypes.attackSwing for the curve.
 */
export function attackSwing(e: Entity, engaged: boolean): number {
  return swingCurve(e.cooldown, e.hitSpeed, engaged, "shoot", TOWER_POSE).swing;
}

/** Start the death motion for a removed entity. */
export function beginDeath(b: Battle3D, view: EntityView): void {
  if (!view.isTroop) {
    // Towers and buildings keep their sink-and-fade.
    const fadeMats: DyingView["fadeMats"] = [];
    view.root.traverse((o) => {
      const sprite = o as THREE.Sprite;
      if (sprite.isSprite) {
        // Label materials are shared between units — hide, don't fade.
        sprite.visible = false;
        return;
      }
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.Material & { opacity: number };
        // A shared material (a baked rig's template, the outline) must never fade.
        if (mat.userData.shared || fadeMats.includes(mat)) return;
        mat.transparent = true;
        fadeMats.push(mat);
      }
    });
    b.dying.push({ view, t: 0, duration: TOWER_DEATH_TIME, topple: 0.12, fadeMats });
    return;
  }

  // Troops leave by motion and scale, never by transparency.
  const anim = view.anim;
  view.root.visible = true;
  view.hpGroup.visible = false;
  if (view.stunSwirls) view.stunSwirls.visible = false;
  if (view.deployRing) view.deployRing.visible = false;
  view.root.traverse((o) => {
    if ((o as THREE.Sprite).isSprite) o.visible = false;
  });
  if (view.glowing) {
    for (const f of view.flashMats) f.mat.emissive.setHex(f.orig);
    view.glowing = false;
  }
  if (anim?.face?.head) anim.face.head.rotation.z = anim.headRoll;
  endMood(view);
  // A cast character goes with its arms flung wide, twirling (or tossed by a spell); with less motion it falls (Death_A).
  const still = reducedMotion();
  if (view.kit) {
    startKitDeath(view.kit, still);
    if (!still) flingArms(view.kit);
  }
  // Out of any hop it was in: it goes from its feet.
  if (view.lean && anim?.live) layAct(view.lean, view.rig?.hover ?? 0, restAct(anim.live.pose));

  const now = b.syncState?.time ?? 0;
  const fresh = anim && now - anim.recoilAt <= RECOIL_FRESH;
  toppleDirection(
    fresh ? anim.recoilX : 0,
    fresh ? anim.recoilZ : 0,
    view.root.position.x,
    view.root.position.z,
    DIR,
  );
  const marks: THREE.Object3D[] = [];
  for (const c of view.root.children) {
    if ((c as THREE.Mesh).isMesh) marks.push(c);
  }
  let active = 0;
  for (const d of b.dying) active += d.anim?.parts?.length ?? 0;
  const rig = view.rig;
  const fall = rig?.hover ? rig.group.position.y : 0;
  // World -> arena tiles (toWorld() just recentres the board).
  const origin = toWorld(0, 0);
  // A cast body is one mesh: it never shatters into parts (it falls over instead).
  const motion = view.kit
    ? still
      ? "ko"
      : "twirl"
    : deathMotion(anim?.cardId ?? null, {
        flying: !!rig?.hover,
        hasFace: !!anim?.face,
      });
  const da = startDeath({
    motion,
    root: view.root,
    body: rig?.group ?? view.kit?.group ?? view.root,
    dirX: DIR.x,
    dirZ: DIR.z,
    fall,
    height: rig ? rig.height * rig.group.scale.y : view.kit ? view.kit.height : 1.5,
    face: anim?.face ?? null,
    marks,
    ax: view.root.position.x - origin.x,
    ay: view.root.position.z - origin.z,
    fx: b.fx,
    seed: (anim?.blink.seed ?? 1) * 7919,
    tossIn: anim && Math.abs(now - anim.tossedAt) <= SAME_HIT ? anim.tossWait : undefined,
    activeParts: active,
  });
  b.dying.push({ view, t: 0, duration: da.duration || TROOP_DEATH_TIME, topple: 0, fadeMats: [], anim: da });
}

/** First-frame setup of a troop view's animation state. */
function initTroopAnim(b: Battle3D, view: EntityView, e: Entity): TroopAnim {
  const rig = view.rig;
  const arch = archetypeFor(e.cardId, {
    arabic: ARABIC,
    champion: e.cardId === "champion" ? { range: e.attackRange, hp: e.maxHp } : undefined,
  });
  const rigScale = rig ? rig.group.scale.x : 1.25;
  const face = rig ? faceOf(rig.group) : null;
  if (rig) {
    setRigArchetype(rig, arch);
    dropSkinGrain(rig.group, face);
  }
  // Which unit of its deploy group is this? (Same card, side and deploy
  // moment; lower ids landed first.) Spaces the swarm's drop-in.
  let index = 0;
  const rises = view.spawnStyle === "rise" && swarmSized(e);
  if ((drops(view) || rises) && e.deployTimer > 0) {
    for (const o of b.syncState.entities) {
      if (
        o.id < e.id &&
        o.cardId === e.cardId &&
        o.side === e.side &&
        o.kind === "troop" &&
        Math.abs(o.deployTimer - e.deployTimer) < 1e-6
      ) {
        index++;
      }
    }
  }
  // A Pebble Golem fresh out of a fallen Stone Golem hops out of its middle.
  let popFrom: TroopAnim["popFrom"] = null;
  if (e.cardId === "pebble-golem" && drops(view)) {
    const now = b.syncState.time;
    for (const f of sceneAnim(b).golemFalls) {
      if (now - f.at <= POP_WINDOW && Math.hypot(f.x - e.x, f.y - e.y) <= 2.5) {
        popFrom = toWorld(f.x, f.y);
        break;
      }
    }
  }
  // A camp's unit (the Bone Camp, the Golden Age camp) marches out of its door.
  if (!popFrom && fromCamp(e.sourceCardId) && drops(view)) popFrom = campDoor(b, e);
  // A swarm that rises comes up one after another: a ripple, not a wall.
  if (rises) view.spawnT = -riseDelay(index, e.deployTimer);
  const speed = e.speed > 0 ? e.speed : 1.1;
  const anim: TroopAnim = {
    cardId: e.cardId,
    side: e.side,
    arch,
    rigScale,
    cadence: gaitCadence(speed, rigScale),
    clock: sceneAnim(b).clock,
    seen: sceneAnim(b).clock,
    stride: 0,
    moving: false,
    pose: newSwingPose(),
    face,
    blink: newBlinkClock(e.id),
    headRoll: face?.head?.rotation.z ?? 0,
    squintT: 0,
    recoilX: 0,
    recoilZ: 0,
    recoilAt: -Infinity,
    tossedAt: -Infinity,
    tossWait: 0,
    lickT: 0,
    lickSide: 1,
    jigX: 0,
    jigZ: 0,
    reelT: REEL_TIME,
    reelP: 0,
    blow: e.attackRange > 1 ? null : blowOf(e.cardId),
    lit: false,
    cd: e.cooldown,
    swung: false,
    dropDelay: drops(view) && !popFrom ? dropDelay(index, e.deployTimer) : 0,
    landed: !drops(view),
    popFrom,
    steps: 0,
  };
  return anim;
}

/** The world point of the door a camp sent `e` out of (campDoorFor), or null. */
function campDoor(b: Battle3D, e: Entity): { x: number; z: number } | null {
  const door = campDoorFor(e, b.syncState.entities, sceneAnim(b).campFalls, b.syncState.time);
  return door ? toWorld(door.x, door.y) : null;
}

function insideFreeze(s: SceneAnim, e: Entity, now: number): boolean {
  for (const z of s.freezes) {
    if (now < z.start || now >= z.until) continue;
    const dx = e.x - z.x;
    const dy = e.y - z.y;
    const r = z.r + e.radius;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/**
 * A stunned troop reads as frozen only inside a Freeze spell tracked from
 * its 'spell' event. The stun timer alone can't tell: an Electro Wizard
 * bolt stuns for a full second too, and must daze, not ice over.
 */
export function isFrozen(b: Battle3D, e: Entity): boolean {
  if (e.kind !== "troop" || e.stunTimer <= 0) return false;
  return insideFreeze(sceneAnim(b), e, b.syncState.time);
}

/**
 * A troop dropped in from the sky touches the ground. One of a swarm lands
 * with a quick soft puff and a small hoop in its team's colour (a few at a
 * time, swarmFx.ts), so the pack lands as a ripple. Anything else throws
 * the floor's dust out from under its feet inside a crisp team-coloured
 * hoop, both as big as it is heavy; a card with a colour of its own (a
 * spark, a spell) adds a second hoop in it. A heavy one kicks up clods,
 * cracks the floor for a moment and shakes the camera a little.
 */
export function dropLanded(b: Battle3D, view: Pick<EntityView, "spawnColor" | "spawnBurst">, e: Entity, heavy: boolean): void {
  const v = b.fx as VfxPool;
  const team = fxTeamColor(e.side);
  if (swarmSized(e)) {
    if (swarmPuff(b, e.x, e.y, e.side, false)) v.emit("hit-hoop", e.x, e.y, { radius: 0.6, color: team });
    return;
  }
  // 1 light, 2 solid, 3 heavy.
  const w = heavy || e.radius >= 0.7 ? 3 : e.radius < 0.45 ? 1 : 2;
  const r = 0.55 + 0.35 * w + e.radius * 0.5;
  const dust = v.dustColor();
  v.emit("hit-dust", e.x, e.y, { radius: 0.65 + 0.35 * w, count: 3 + w, color: dust });
  v.emit("hit-hoop", e.x, e.y, { radius: r, color: team });
  if ((view.spawnBurst ?? 0) >= 0.7) v.emit("hit-hoop", e.x, e.y, { radius: r * 0.68, color: view.spawnColor });
  if (w < 3) return;
  const at = toWorld(e.x, e.y);
  pieces(v, 6, CELL.CHIP, at.x, 0.2, at.z, 0, 0, 0.3, [dust], 1.3);
  v.decal("crack", e.x, e.y, e.radius + 0.55, { life: 1.6, alpha: 0.6 });
  shake(b, 0.2);
}

/** Camera kick that honours the reduced-motion preference. */
function shake(b: Battle3D, amount: number): void {
  if (!reducedMotion()) addShake(b, amount);
}

/**
 * The shared per-frame update for every entity view (troops, buildings and
 * towers): placement, entrance, hit feedback, status sprites and the HP bar,
 * then the rig or glTF animation for troops. `alpha` is the fraction of a
 * sim tick elapsed since `b.syncState` (positions blend between the last
 * two ticks by it). Tower-only work follows in updateTower.
 */
export function updateTroop(b: Battle3D, view: EntityView, e: Entity, dt: number, alpha: number): void {
  const state = b.syncState;
  const sa = sceneAnim(b);
  const before = sa.clock;
  sa.clock = animClock(before, state.time, alpha, b.hitStop.active);
  const drawn = (b.fx as { now?: number }).now ?? sa.clock;
  if (sa.moveAt !== drawn) {
    sa.moveAt = drawn;
    sa.move = reducedMotion() ? STILL_SHARE : 1;
    if (dt > 0) sa.rush += (Math.min(5, Math.max(0, (sa.clock - before) / dt)) - sa.rush) * 0.2;
  }
  const w = toWorld(e.x, e.y);
  VIEW_OF.set(e, view);
  syncRim(currentQuality()); // the shared cool rim (cast and rigs) follows the live quality level

  if (view.isTroop && !view.anim) view.anim = initTroopAnim(b, view, e);
  const anim = view.anim;
  // Tower crews fire (towers.ts animates them without knowing a card).
  if (view.defender && !rigArchetype(view.defender)) setRigArchetype(view.defender, TOWER_ARCHETYPE);

  // Smooth placement between sim ticks; long jumps snap, shoves ease.
  const maxStep = Math.max(0.12, e.speed * SIM_DT * RAGE_BOOST * 2.2);
  const drawnX = view.drawnX ?? w.x;
  const drawnZ = view.drawnZ ?? w.z;
  const sample = pushSample(view, w.x, w.z, state.time, maxStep);
  sampleTrack(view, alpha, dt, POS);
  // A leaper that teleported a long way (Mega Knight jump): arc it through
  // the air from where it was drawn and slam the ground where it lands.
  if (
    sample === "snap" &&
    e.cardId === "mega-knight" &&
    view.spawnT >= SPAWN_POP_TIME &&
    Math.hypot(w.x - drawnX, w.z - drawnZ) > 1.4
  ) {
    view.hopT = HOP_TIME;
    view.hopFromX = drawnX;
    view.hopFromZ = drawnZ;
    megaSlam(b, e.x, e.y);
  }
  view.root.position.x = POS.x;
  view.root.position.z = POS.z;


  // Entrance: risers climb out of the ground, the Mega Knight plummets,
  // everyone else drops in from just overhead.
  const baseScale = view.baseScale ?? 1;
  let dropY = 0;
  let dsx = 1;
  let dsy = 1;
  if (e.burrowTimer > 0) {
    // Tunnelling (the Digger): hidden underground; the entrance waits for
    // the surface (hpBarVisible keeps the root hidden, burrow.ts draws the mound).
  } else if (anim?.popFrom) {
    // Bursting out of a fallen Stone Golem: hop from its middle to our spot.
    const total = popDuration();
    if (view.spawnT < total) {
      const before = view.spawnT;
      view.spawnT = Math.min(total, view.spawnT + dt);
      popPose(view.spawnT, POP);
      view.root.visible = POP.visible;
      dropY = POP.y;
      dsx = POP.sx;
      dsy = POP.sy;
      view.root.position.x = anim.popFrom.x + (POS.x - anim.popFrom.x) * POP.f;
      view.root.position.z = anim.popFrom.z + (POS.z - anim.popFrom.z) * POP.f;
      if (!anim.landed && POP.f >= 1 && before < total) {
        anim.landed = true;
        if (fromCamp(e.sourceCardId)) {
          // Out of the camp's door: lands like any dropped-in unit (a swarm
          // member's small team puff, a few at a time).
          dropLanded(b, view, e, false);
        } else {
          b.fx.emit("dust", e.x, e.y, { radius: 0.6, color: view.spawnColor ?? 0xd9cdb8 });
          contactRing(b, e.x, e.y, 0.7, 0xffffff);
        }
      }
    } else if (!view.root.visible) {
      view.root.visible = true;
    }
  } else if (anim && drops(view)) {
    const total = dropDuration(anim.dropDelay);
    if (view.spawnT < total) {
      const before = view.spawnT;
      view.spawnT = Math.min(total, view.spawnT + dt);
      dropPose(view.spawnT, anim.dropDelay, DROP, anim.arch.weight);
      view.root.visible = DROP.visible;
      dropY = DROP.y;
      dsx = DROP.sx;
      dsy = DROP.sy;
      const landAt = anim.dropDelay + DROP_FALL;
      if (DROP.visible && view.spawnT < landAt) fallStreak(b, view, e, dropY);
      if (!anim.landed && before < landAt && view.spawnT >= landAt) {
        anim.landed = true;
        dropLanded(b, view, e, anim.arch.weight === "heavy");
      }
    } else if (!view.root.visible) {
      view.root.visible = true;
    }
  } else if (view.spawnT < SPAWN_POP_TIME) {
    view.spawnT += dt;
    const f = Math.min(1, Math.max(0, view.spawnT) / SPAWN_POP_TIME);
    if (view.spawnStyle === "rise") {
      view.root.visible = view.spawnT > 0; // a Digger was hidden through its tunnel, a swarm's last ones wait their turn
      view.root.position.y = -1.0 * (1 - f) * (1 - f);
      view.root.scale.setScalar(baseScale);
    } else if (view.spawnStyle === "slam") {
      // Plummet from the sky, accelerating into a ground-shaking landing.
      view.root.position.y = 8 * (1 - f * f);
      view.root.scale.setScalar(baseScale);
    } else {
      view.root.scale.setScalar(Math.max(0.05, easeOutBack(f) * baseScale));
    }
  } else if (!(view.hopT && view.hopT > 0) && view.root.position.y !== 0) {
    view.root.position.y = 0;
  }

  // Leap arc: sail from the launch point to the landing on a parabola.
  if (view.hopT && view.hopT > 0) {
    view.hopT -= dt;
    const f = Math.min(1, 1 - Math.max(0, view.hopT) / HOP_TIME);
    view.root.position.x = (view.hopFromX ?? w.x) + (w.x - (view.hopFromX ?? w.x)) * f;
    view.root.position.z = (view.hopFromZ ?? w.z) + (w.z - (view.hopFromZ ?? w.z)) * f;
    view.root.position.y = Math.sin(f * Math.PI) * 2.4;
  }

  // A river jumper crossing by a Golden Age landmark leaps the island (S06,
  // arena/landmarks.ts) instead of walking through it, so it is never hidden.
  if (e.jumpsRiver && !e.flying && !(view.hopT && view.hopT > 0)) {
    const leap = landmarkLeap(view.root.position.x, view.root.position.z, LOOK);
    if (leap > view.root.position.y) view.root.position.y = leap;
  }

  // A landed blow: flash, squint, and a reel away from the attacker.
  const lost = view.lastHp - e.hp;
  const structure = !view.isTroop;
  // A card building wears down a little every tick: that is not a blow.
  if (lost > (e.kind === "building" ? 5 : 0.5)) {
    // By the drawing clock: a replay at 4x must not flash four times as often.
    const flashed = view.flashAt ?? -1;
    if (drawn - flashed >= FLASH_GAP || drawn < flashed) {
      view.flashT = structure ? TOWER_FLASH_TIME : FLASH_TIME;
      view.flashAt = drawn;
    }
    // Troops reel bodily; towers/buildings show damage other ways.
    if (e.kind === "troop" && anim) {
      anim.squintT = SQUINT_TIME;
      // A light tap never cuts a harder reel short: a swarm's nips do not make a giant tremble.
      const power = reelPower(lost, e.maxHp);
      if (anim.reelT >= REEL_TIME * 0.6 || power > anim.reelP + 0.1) {
        const fresh = state.time - anim.recoilAt <= RECOIL_FRESH;
        anim.jigX = fresh ? anim.recoilX : 0;
        anim.jigZ = fresh ? anim.recoilZ : 0;
        anim.reelT = 0;
        anim.reelP = power;
      }
    }
  }
  view.lastHp = e.hp;
  if (anim) {
    reelPose(anim.reelT, anim.reelP * sa.move, anim.arch.weight, REEL);
    if (sa.move < 1) REEL.up = 0;
    anim.reelT += dt;
  }

  // Deploy freeze countdown: a ring in the unit's team colour (viewer-relative,
  // colour-blind aware, like the deploy telegraph ring) shrinking around its
  // feet so the "why isn't it moving yet" second reads as a timer. Never white.
  if (e.kind === "troop") {
    if (e.deployTimer > 0) {
      if (!view.deployRing) {
        view.deployRing = new THREE.Mesh(
          new THREE.RingGeometry(0.78, 0.92, 28),
          new THREE.MeshBasicMaterial({
            color: fxTeamColor(e.side),
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        view.deployRing.rotation.x = -Math.PI / 2;
        view.deployRing.position.y = 0.035;
        view.root.add(view.deployRing);
      }
      view.deployRing.visible = true;
      const f = Math.max(0.05, e.deployTimer / DEPLOY_DELAY);
      view.deployRing.scale.setScalar((0.5 + 0.9 * f) * (e.radius / 0.5));
      (view.deployRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.45 * f;
    } else if (view.deployRing) {
      view.deployRing.visible = false;
    }
  }

  // Floating combat text, batched so swarms don't spam numbers.
  if (lost > 0.5) view.pendingDmg = (view.pendingDmg ?? 0) + lost;
  view.popupT = Math.max(0, (view.popupT ?? 0) - dt);
  if ((view.pendingDmg ?? 0) > 0 && view.popupT === 0) {
    const label = damageLabel(view.pendingDmg!);
    view.pendingDmg = 0;
    view.popupT = 0.35;
    if (label) {
      const lift = view.rig
        ? (view.rig.hover ?? 0) + view.rig.height
        : view.kit
          ? view.kit.height * 1.24 + 0.2 + 0.72 * label.scale // clear above the HP bar, which rides above the leaned head
          : // A building's or tower's HP plate: its top, not inside the keep (a
            // tower floats its plate toward the camera and says where it shows).
            ((view.hpGroup.userData.popupY as number | undefined) ?? view.hpGroup.position.y);
      damagePopup(b, w.x, lift, w.z, label, e.id);
    }
  }

  // Status: stunned units daze, frozen ones turn to ice, slowed ones tint.
  const stunned = e.kind === "troop" && e.stunTimer > 0;
  const frozen = isFrozen(b, e);
  const slowed = e.kind === "troop" && e.slowTimer > 0;

  // Emissive glow chain: damage flash > frozen > rage pink > charge gold > slow.
  const raged = e.kind === "troop" && isRaged(state, e);
  const charging = e.chargeDistance > 0 && e.chargeProgress >= e.chargeDistance;
  if (view.flashT > 0) {
    // A troop: a capped warm flash that dies away in 80 ms. A tower or
    // building: a soft warm throb (see hitFlashTint).
    view.flashT = Math.max(0, view.flashT - dt);
    if (structure) hitFlashTint(true, view.flashT, false, TINT);
    else {
      // A tap barely lights the body up; a heavy blow flashes it in full (never past HIT_FLASH_PEAK).
      troopFlashTint(view.flashT, TINT);
      const k = anim ? 0.35 + 0.65 * anim.reelP : 1;
      for (let i = 0; i < 3; i++) TINT[i] *= k;
    }
    for (const f of view.flashMats) f.mat.emissive.setRGB(TINT[0], TINT[1], TINT[2]);
    view.glowing = true;
  } else if (frozen) {
    for (const f of view.flashMats) f.mat.emissive.setRGB(FROZEN_TINT[0], FROZEN_TINT[1], FROZEN_TINT[2]);
    view.glowing = true;
  } else if (raged) {
    // A warm glow over its own colours, never a coat of pink: whose it is comes first (rageLicks says it is faster).
    const pulse = 0.018 + Math.sin(state.time * 7.5) * 0.012;
    for (const f of view.flashMats) f.mat.emissive.setRGB(pulse, 0.001, 0.008);
    view.glowing = true;
  } else if (charging) {
    const k = 0.25 + Math.sin(state.time * 14) * 0.12;
    for (const f of view.flashMats) f.mat.emissive.setRGB(k, k * 0.75, 0);
    view.glowing = true;
  } else if (slowed) {
    for (const f of view.flashMats) f.mat.emissive.setRGB(SLOW_TINT[0], SLOW_TINT[1], SLOW_TINT[2]);
    view.glowing = true;
  } else if (view.glowing) {
    for (const f of view.flashMats) f.mat.emissive.setHex(f.orig);
    view.glowing = false;
  }

  if (raged && anim && view.spawnT >= SPAWN_POP_TIME) rageLicks(b, view, e, anim, dt);

  // Swirls over a head the Tornado has turned (moods.ts).
  if (moodOf(view) === "dizzy") {
    if (!view.stunSwirls) {
      view.stunSwirls = makeStunSprite();
      const lift = view.rig ? (view.rig.hover ?? 0) + view.rig.height : view.kit ? view.kit.height : 1.4;
      view.stunSwirls.position.y = lift + 0.35;
      view.root.add(view.stunSwirls);
    }
    view.stunSwirls.visible = true;
    view.stunSwirls.material.rotation = state.time * 4;
  } else if (view.stunSwirls) {
    view.stunSwirls.visible = false;
  }

  setHpFill(view, e.hp / e.maxHp, hpBarWidth(view, e));
  view.hpGroup.visible = hpBarVisible(view, e);
  // Troop bars stay square to the camera whichever way the body turns, and ride above the
  // leaned head (the lean tips it back along the view): never over the face or hat.
  if (view.isTroop && view.hpGroup.visible) {
    const yaw = view.root.rotation.y;
    view.hpGroup.rotation.set(view.hpGroup.rotation.x, (viewSide === "enemy" ? Math.PI : 0) - yaw, 0, "YXZ");
    const lift = view.hpGroup.userData.lift as number | undefined;
    if (lift !== undefined) {
      const len = Math.hypot(VIEW_DIR.x, VIEW_DIR.z) || 1;
      const back = lift * Math.sin(LEAN);
      const wx = (VIEW_DIR.x / len) * back;
      const wz = (VIEW_DIR.z / len) * back;
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      view.hpGroup.position.set(wx * c - wz * sn, lift * Math.cos(LEAN) + 0.42, wx * sn + wz * c);
    }
  }

  // Your own troops show their faces: a hello, a glance back, a happy hop (hello.ts).
  const act = anim ? liven(b, view, e, dt, alpha, lost > 0.5, drawn, sa.clock, sa.rush) : null;
  if (view.rig && anim) {
    const rig = view.rig;
    const target = targetOf(b, e);
    const inRange =
      !!target &&
      distance(e, target) - e.radius - target.radius <= e.attackRange + 0.05;
    const walking = !inRange && e.deployTimer <= 0 && !stunned;

    // Per-view time runs with the shared clock, except while stunned:
    // the whole body (legs, breathing, attack) holds its pose.
    const step = Math.min(0.25, Math.max(0, sa.clock - anim.seen));
    anim.seen = sa.clock;
    if (!stunned) {
      anim.clock += step;
      if (walking && !anim.moving) anim.stride = 0; // start from a neutral stance
      anim.moving = walking;
      const pace = (slowed ? 0.5 : 1) * (raged ? RAGE_BOOST : 1);
      if (walking) anim.stride += step * anim.cadence * pace;
      // Blend the attack timer forward by alpha so the swing is 60 Hz smooth.
      const cd = e.cooldown - clampAlpha(alpha) * SIM_DT * pace;
      swingCurve(cd, e.hitSpeed, inRange && e.deployTimer <= 0, anim.arch.attackStyle, anim.pose);
      anim.squintT = Math.max(0, anim.squintT - dt);
    }
    animateTroop(rig, {
      moving: anim.moving,
      swing: anim.pose.swing,
      windup: anim.pose.windup,
      ready: anim.pose.ready,
      time: anim.clock,
      phase: e.id * 1.7,
      charging,
      style: anim.arch.attackStyle,
      weight: anim.arch.weight,
      quad: anim.arch.quad,
      stride: anim.stride,
    });

    if (anim.face) {
      if (!stunned || act?.face !== FACE.own) {
        poseFace(anim.face, {
          blink: blinkShut(anim.blink, anim.clock),
          squint: anim.squintT / SQUINT_TIME,
          anger: anim.pose.windup,
          ko: false,
          joy: act?.face === FACE.happy || act?.face === FACE.smile ? 1 : 0,
          oh: act?.face === FACE.oh || act?.face === FACE.gasp ? 1 : 0,
        });
      }
      // Dazed: the head lolls in a slow circle (frozen heads don't).
      if (anim.face.head) {
        anim.face.head.rotation.z =
          anim.headRoll + (stunned && !frozen ? Math.sin(sa.clock * Math.PI * 3) * 0.2 : 0);
      }
    } else if (stunned && !frozen) {
      rig.group.rotation.z += Math.sin(sa.clock * Math.PI * 3) * 0.1;
    }

    // Layer the entrance, the strike's lunge and the hit's reel on top of the pose.
    strikePose(anim.pose.windup, anim.pose.since, anim.arch.attackStyle, anim.arch.weight, stunned ? 0 : 0.85 * sa.move, STRIKE);
    drawSwing(b, view, e, anim, target, inRange && !stunned, alpha, rig.hover ?? 0);
    layBody(rig.group, view.root.rotation.y + (act?.yaw ?? 0), anim, dsx, dsy, dropY);

    // Flyer blob shadow tracks the bob; walkers kick up dust.
    if (view.blobShadow && rig.hover) {
      const sh = blobShadowScale(rig.hover, rig.group.position.y);
      view.blobShadow.scale.setScalar(sh);
    }
    if (!rig.hover && walking) {
      view.dustT = (view.dustT ?? Math.random() * DUST_INTERVAL) - dt;
      if (view.dustT <= 0) {
        view.dustT = DUST_INTERVAL;
        b.fx.emit("dust", e.x, e.y);
      }
      // A golem's every footfall thuds (a half walk cycle is one step).
      if (STOMPERS.has(e.cardId)) {
        const steps = Math.floor(anim.stride / Math.PI);
        if (steps > anim.steps) {
          b.fx.emit("dust", e.x, e.y, { radius: 1.1, count: 4 });
          shake(b, 0.05);
        }
        anim.steps = steps;
      }
    }
    // Face the attack target, or the spot being walked toward —
    // turning smoothly rather than snapping (frozen units can't turn).
    if (!stunned) turnToward(view, e, target, inRange, w, dt);
  } else if (view.kit) {
    // A cast character plays its real clips: the attack locked to the sim's timer, the walk to the ground speed.
    const kit = view.kit;
    beforeClips(view);
    const target = targetOf(b, e);
    const inRange =
      !!target &&
      distance(e, target) - e.radius - target.radius <= e.attackRange + 0.05;
    const acting = e.deployTimer <= 0 && !stunned;
    const pace = (slowed ? 0.5 : 1) * (raged ? RAGE_BOOST : 1);
    const soon = !inRange && acting && target ? firstBlowIn(e, target) : Infinity;
    const striking = acting && (inRange || soon < MAX_WINDUP);
    const next = !inRange ? soon : e.cooldown > 0 ? Math.max(0, e.cooldown - clampAlpha(alpha) * SIM_DT * pace) : HOLD_UP;
    animateKitTroop(
      kit,
      {
        moving: !inRange && acting,
        attacking: striking,
        cooldown: next,
        hitSpeed: e.hitSpeed,
        rate: pace,
        frozen: stunned,
        speed: e.speed * pace,
        hit: lost > 0.5,
        charging,
        act: act ?? undefined,
      },
      dt,
    );
    // The entrance, the strike's lunge and the hit's reel ride the model, like the rigs'.
    if (anim) {
      swingCurve(next, e.hitSpeed, striking, anim.arch.attackStyle, anim.pose);
      strikePose(anim.pose.windup, anim.pose.since, anim.arch.attackStyle, anim.arch.weight, stunned ? 0 : sa.move, STRIKE);
      drawSwing(b, view, e, anim, target, inRange && acting, alpha, 0);
      if (anim.arch.attackStyle === "cast") gatherLight(b, kit, e, anim, next);
      kit.group.position.set(0, 0, 0);
      kit.group.rotation.set(0, 0, 0);
      kit.group.scale.setScalar(kit.scale);
      layBody(kit.group, view.root.rotation.y + (act?.yaw ?? 0), anim, dsx, dsy, dropY);
      if (sa.move === 1) march(kit);
    }
    if (!inRange && acting) {
      view.dustT = (view.dustT ?? Math.random() * DUST_INTERVAL) - dt;
      if (view.dustT <= 0) {
        view.dustT = DUST_INTERVAL;
        b.fx.emit("dust", e.x, e.y);
      }
    }
    if (!stunned) turnToward(view, e, target, inRange, w, dt);
  } else if (view.defender && view.defender.group) {
    // Tower crews blink too.
    const face = faceOf(view.defender.group);
    if (face) {
      let clock = DEFENDER_BLINKS.get(view.defender);
      if (!clock) {
        clock = newBlinkClock(e.id);
        DEFENDER_BLINKS.set(view.defender, clock);
      }
      poseFace(face, { blink: blinkShut(clock, sa.clock), squint: 0, anger: 0, ko: false });
    }
  }
  // Render-only lean toward the camera (the body only: disc, shadow and bar stay flat).
  if (view.lean) {
    leanQuaternion(VIEW_DIR.x, VIEW_DIR.z, view.root.rotation.y, view.lean.quaternion);
    if (act) layAct(view.lean, view.rig?.hover ?? 0, act);
  }
  if (anim) {
    MOOD.clock = sa.clock;
    MOOD.stunned = stunned;
    MOOD.frozen = frozen;
    MOOD.raged = raged;
    MOOD.busy = Math.max(anim.pose.windup, anim.pose.strike);
    MOOD.move = sa.move === 1 && sa.rush < 3; // at four times the speed a shiver would be a flicker
    playMood(b, view, e, MOOD);
  }
  if (view.isTroop) sunBlob(view);
}

/**
 * Share of a walker's height its blob shadow slides away from the sun
 * (SHADOW_SLOPE) on the levels where troops cast no real shadow (L1-L4,
 * art bible 5): enough to read the sun's direction, while the blob still
 * covers the feet. On L0 the shadow map draws the real shadow and the blob
 * sits centred as contact occlusion.
 */
export const SUN_BLOB_SHARE = 0.32;
/** How much the slid blob stretches along the sun's slope per world unit slid. */
export const SUN_BLOB_STRETCH = 0.35;

/** The sun-offset blob (world x/z offset, stretch along it) for a walker of height `lift`. */
export function sunBlobOffset(lift: number, real: boolean): { x: number; z: number; stretch: number } {
  if (real) return { x: 0, z: 0, stretch: 1 };
  const x = SHADOW_SLOPE.x * lift * SUN_BLOB_SHARE;
  const z = SHADOW_SLOPE.y * lift * SUN_BLOB_SHARE;
  return { x, z, stretch: 1 + SUN_BLOB_STRETCH * Math.hypot(x, z) };
}

/** Keep a walker's blob under the live level's rule (follows the governor and Settings). */
function sunBlob(view: EntityView): void {
  const blob = view.root.getObjectByName(CONTACT_SHADOW) as THREE.Mesh | undefined;
  const spec = blob?.userData.sunBlob as { size: number; lift: number } | undefined;
  if (!blob || !spec) return;
  const o = sunBlobOffset(spec.lift, troopShadowLevel());
  // The blob is a child of the yawing root: turn the world offset into its frame.
  const yaw = view.root.rotation.y;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const lx = c * o.x - sn * o.z;
  const lz = sn * o.x + c * o.z;
  blob.position.x = lx;
  blob.position.z = lz;
  // Stretch along the slope: the plane's own z spin (applied before it is laid
  // flat by rotation.x = -PI/2, which sends its y axis to -z) aims its x axis.
  blob.rotation.z = o.stretch > 1 ? Math.atan2(-lz, lx) : 0;
  blob.scale.set(spec.size * o.stretch, spec.size, 1);
}

/**
 * Layer this frame's entrance (its squash and height), lunge (STRIKE) and
 * reel (REEL) on a posed body. Only the body moves: the disc, the shadow
 * and the bar stay on the spot the battle says.
 */
function layBody(g: THREE.Object3D, yaw: number, anim: TroopAnim, dsx: number, dsy: number, dropY: number): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // The blow's direction in the body's own frame.
  const lx = anim.jigX * c - anim.jigZ * s;
  const lz = anim.jigX * s + anim.jigZ * c;
  const wide = dsx * REEL.sxz * STRIKE.sxz;
  g.scale.multiply(WIDE.set(wide, dsy * REEL.sy * STRIKE.sy, wide));
  g.position.x = REEL.push * lx;
  g.position.y += dropY + REEL.up + STRIKE.up;
  g.position.z += STRIKE.fwd + REEL.push * lz;
  g.rotation.x += STRIKE.nod + REEL.lean * lz;
  g.rotation.z -= REEL.lean * lx;
}

/** How far a figure on the march rolls from foot to foot (radians) and bobs (tiles). */
const MARCH_ROLL = 0.085;
const MARCH_BOB = 0.07;
/** A figure on the march waddles in step with its own legs: from behind that is most of what shows of its walk. A rider's beast does the walking. */
function march(kit: KitUnit): void {
  const { weights, actions } = swarmLeader(kit) ?? kit;
  if (kit.mount || weights[1] < 0.01) return;
  const a = Math.sin((actions.walk.time / actions.walk.getClip().duration) * Math.PI * 2);
  kit.group.rotation.z += MARCH_ROLL * weights[1] * a;
  kit.group.position.y += MARCH_BOB * weights[1] * Math.abs(a);
}

/**
 * Start a melee fighter's stroke (hits.ts swing) so its head crosses the
 * target as the blow lands: a moment before the attack timer runs out, or,
 * for a first blow that came with no windup, as it lands.
 */
function drawSwing(b: Battle3D, view: EntityView, e: Entity, anim: TroopAnim, target: Entity | undefined, engaged: boolean, alpha: number, hover: number): void {
  const landed = e.cooldown > anim.cd + 1e-6;
  anim.cd = e.cooldown;
  const blow = anim.blow;
  if (!blow) return;
  const early = engaged && e.cooldown > 0 && e.cooldown - clampAlpha(alpha) * SIM_DT <= swingLead(blow);
  if (landed ? !anim.swung : early && !anim.swung) {
    const p = view.root.position;
    const to = target ? toWorld(target.x, target.y) : p;
    const yaw = target ? Math.atan2(to.x - p.x, to.z - p.z) : view.root.rotation.y;
    swing(b, blow, e.side, p.x, p.z, Math.sin(yaw), Math.cos(yaw), hover && hover - 1.6, landed);
  }
  anim.swung = !landed && engaged && (early || anim.swung);
}

/**
 * An enraged troop walks in small flames of Rage's own colour: one after the
 * other they come up on its left and its right, beside its feet and never
 * over its body or its disc's middle, for as long as it is faster.
 */
function rageLicks(b: Battle3D, view: EntityView, e: Entity, anim: TroopAnim, dt: number): void {
  anim.lickT -= dt;
  if (anim.lickT > 0) return;
  anim.lickT = RAGE_LICK;
  anim.lickSide = -anim.lickSide;
  const p = view.root.position;
  rageLick(b.fx as VfxPool, p.x + anim.lickSide * (e.radius + 0.22), p.y + (view.rig?.hover ?? 0) * 0.8, p.z, 0.85 + e.radius * 0.7);
}

/** As a caster's hand goes up, light gathers over it until the spell goes (hits.ts gather), once for each cast. */
function gatherLight(b: Battle3D, kit: KitUnit, e: Entity, anim: TroopAnim, next: number): void {
  const up = anim.pose.windup > 0.45;
  if (up && !anim.lit) {
    const hand = kit.bones[HAND];
    hand.updateWorldMatrix(true, false);
    WIDE.copy(kit.tip).applyMatrix4(hand.matrixWorld); // a staff's head, or the bare palm
    gather(b.fx as VfxPool, projectileStyle(e.cardId, e.kind), WIDE.x, WIDE.y, WIDE.z, Math.max(0.1, next));
  }
  anim.lit = up;
}

/** A first blow waits at the top of its wind-up (seconds before the blow, moves.ts), however long the last steps take: never half way down. */
const HOLD_UP = 0.07;
/**
 * Seconds until a troop on its way to `target` could land its first blow
 * (Infinity while its arm still rests from the last one). The battle strikes
 * the moment it is in reach, so the drawing winds up on the last steps there.
 */
function firstBlowIn(e: Entity, target: Entity): number {
  if (e.cooldown > 0) return Infinity;
  const gap = distance(e, target) - e.radius - target.radius - e.attackRange;
  return Math.max(HOLD_UP, gap / (e.speed + (target.kind === "troop" ? target.speed : 0) || 1));
}

/** Three speed lines behind a troop falling in, cream running to its team's colour, so the eye follows it down. */
function fallStreak(b: Battle3D, view: EntityView, e: Entity, y: number): void {
  const { x, z } = view.root.position;
  const top = y + (view.kit?.height ?? (view.rig?.height ?? 1.6) * 1.3) * 0.85;
  for (let k = -1; k < 2; k++) {
    const at = x + k * (0.3 + e.radius);
    STREAK[0] = STREAK[3] = at;
    STREAK[1] = top + 1.5 + e.radius;
    STREAK[4] = top + (k ? 0 : 0.3);
    STREAK[2] = STREAK[5] = z;
    ribbonsOf(b)?.strip(STREAK, 2, 0.13 + e.radius * 0.12, 0xfbf0d2, fxTeamColor(e.side), 0.85, -1);
  }
}

const DEFENDER_BLINKS = new WeakMap<TroopRig, BlinkClock>();

/** Ease the unit's yaw toward its target, or the spot it walks toward. */
function turnToward(
  view: EntityView,
  e: Entity,
  target: Entity | undefined,
  inRange: boolean,
  w: { x: number; z: number },
  dt: number,
): void {
  let targetYaw: number | null = null;
  if (target) {
    const goal = inRange ? target : moveGoal(e, target);
    const gw = toWorld(goal.x, goal.y);
    if (Math.hypot(gw.x - w.x, gw.z - w.z) > 1e-3) {
      targetYaw = Math.atan2(gw.x - w.x, gw.z - w.z);
    }
  } else if (e.holdAt && Math.hypot(e.x - e.holdAt.x, e.y - e.holdAt.y) > HOLD_SLACK) {
    // A guard walking back to its post (src/game/setup.ts) faces the way it walks.
    const goal = moveGoal(e, e.holdAt);
    const gw = toWorld(goal.x, goal.y);
    targetYaw = Math.atan2(gw.x - w.x, gw.z - w.z);
  } else {
    targetYaw = e.side === "player" ? Math.PI : 0;
  }
  if (targetYaw !== null) {
    const cur = view.root.rotation.y;
    let delta = targetYaw - cur;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    view.root.rotation.y = cur + delta * Math.min(1, dt * 10);
  }
}

/** A dying entity's motion, `f` running 0 -> 1 over its death time. */
export function updateTroopDeath(d: DyingView, f: number, dt: number): void {
  const had = d.anim?.puffed;
  if (d.anim && d.view.kit && d.anim.motion === "ko") {
    // Death_A does the fall; the KO beat only takes the body away (no second topple).
    stepKitDeath(d.view.kit, dt);
    stepDeath(d.anim, d.view.root, f * d.duration, dt);
    const keepYaw = d.anim.yaw;
    d.view.root.rotation.set(0, keepYaw, 0);
    d.view.root.position.y = Math.min(0, d.view.root.position.y);
    return;
  }
  if (d.anim) {
    if (d.view.kit?.actions.death?.isRunning()) stepKitDeath(d.view.kit, dt); // less motion: it falls as it is tossed
    stepDeath(d.anim, d.view.root, f * d.duration, dt);
    if (d.view.anim) lastLook(d.view, d.anim, !had && d.anim.puffed, d.anim.height < 2);
    return;
  }
  const ease = f * f;
  d.view.root.rotation.z = d.topple * ease;
  d.view.root.rotation.y += dt * 7 * Math.sign(d.topple);
  d.view.root.position.y = Math.sin(Math.min(1, f * 1.5) * Math.PI) * 0.45 - 0.5 * ease;
}

/** Point a living troop's recoil away from (fromX, fromY), arena tiles. */
function setRecoil(e: Entity, fromX: number, fromY: number, at: number): void {
  const anim = VIEW_OF.get(e)?.anim;
  if (!anim) return;
  const dx = e.x - fromX;
  const dy = e.y - fromY;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-3) return;
  // Arena x/y map straight onto world x/z (toWorld only shifts the origin).
  anim.recoilX = dx / len;
  anim.recoilZ = dy / len;
  anim.recoilAt = at;
}

/**
 * Gameplay events seen by the unit views: a landed melee blow kicks the
 * camera (heavies) and holds a render-only hit-stop; every attack marks
 * its victim's recoil direction; spells push recoil outward and freezes
 * are remembered for the ice pose.
 */
export function viewsOnEvent(b: Battle3D, ev: BattleEvent): void {
  if (!b.syncState) return;
  const now = b.syncState.time;
  moodsOnEvent(b, ev, now, (e) => VIEW_OF.get(e));
  livenOnEvent(b, ev, (b.fx as { now?: number }).now ?? now, (e) => VIEW_OF.get(e)?.anim?.live);
  if (ev.type === "death" && ev.cardId === "stone-golem") {
    const s = sceneAnim(b);
    s.golemFalls = s.golemFalls.filter((f) => now - f.at <= POP_WINDOW);
    s.golemFalls.push({ x: ev.x, y: ev.y, at: now });
    return;
  }
  if (ev.type === "death" && ev.kind === "building" && isCamp(ev.cardId)) {
    const s = sceneAnim(b);
    s.campFalls = s.campFalls.filter((f) => now - f.at <= CAMP_FALL_WINDOW);
    s.campFalls.push({ x: ev.x, y: ev.y, side: ev.side, at: now });
    return;
  }
  if (ev.type === "spell" || ev.type === "spell-land") {
    const card = getCard(ev.cardId);
    if (card.kind !== "spell") return;
    // A delayed spell (the Comet) blasts when it lands, not when it is cast.
    if ((card.landDelay ?? 0) > 0 && ev.type === "spell") return;
    if (ev.cardId === "freeze") {
      const s = sceneAnim(b);
      s.freezes = s.freezes.filter((z) => z.until > now && z.start <= now);
      s.freezes.push({ x: ev.x, y: ev.y, r: card.radius, start: now, until: now + card.stunSeconds });
    }
    if (card.damage > 0 || card.knockback > 0) {
      // Everyone caught in the blast reels away from its centre.
      for (const e of b.byId.values()) {
        if (e.kind !== "troop" || e.side === ev.side) continue;
        const dx = e.x - ev.x;
        const dy = e.y - ev.y;
        if (dx * dx + dy * dy <= (card.radius + e.radius) ** 2) {
          setRecoil(e, ev.x, ev.y, now);
          const anim = VIEW_OF.get(e)?.anim;
          if (anim && card.damage > 0) {
            anim.tossedAt = now;
            anim.tossWait = ev.type === "spell" ? spellLandDelay(ev.cardId) : 0;
          }
        }
      }
    }
    return;
  }
  if (ev.type !== "attack") return;

  // The victim is whoever stands nearest the struck point.
  let victim: Entity | undefined;
  let best = Infinity;
  for (const e of b.byId.values()) {
    if (e.kind !== "troop") continue;
    const dx = e.x - ev.targetX;
    const dy = e.y - ev.targetY;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      victim = e;
    }
  }
  if (victim && best <= (victim.radius + 0.6) ** 2) {
    setRecoil(victim, ev.x, ev.y, now);
  }

  if (ev.ranged) return;
  const trauma = blowTrauma(ev.cardId);
  if (trauma > 0) shake(b, trauma);
  if (
    ev.cardId === "pekka" ||
    ev.cardId === "mega-knight" ||
    ev.cardId === "giant" ||
    ev.cardId === "prince"
  ) {
    b.hitStop.punch(0.055);
  }
  // A whirling blade sweeps a ring around the spinner.
  const arch = archetypeFor(ev.cardId, { arabic: ARABIC });
  if (ev.cardId && arch.attackStyle === "spin") {
    const card = getCard(ev.cardId);
    const radius = card.kind === "spell" ? 1 : Math.max(0.8, card.unit.splashRadius);
    b.fx.emit("hit-hoop", ev.x, ev.y, { radius, color: 0xf0dcae });
  }
}

/**
 * An HP bar's width as built (troops.ts records it on the bar), so its fill
 * keeps its left edge as it drains: a tower's bar is wider than the old
 * fixed guesses here were (2.8 against 2.2 for a king), and its fill used
 * to drift right as the tower lost health.
 */
export function hpBarWidth(view: Pick<EntityView, "hpGroup">, e: Pick<Entity, "kind">): number {
  const built = view.hpGroup.userData.barW as number | undefined;
  return built ?? (e.kind === "troop" ? 0.9 : e.kind === "building" ? 1.4 : e.kind === "king-tower" ? 2.2 : 1.8);
}
