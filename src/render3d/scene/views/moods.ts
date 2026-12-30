/**
 * The moods a spell leaves on the troops that live through it, put on the
 * bodies (anim/moods.ts has the poses, fx/faces.ts the eyes and the ice).
 *
 * Reads the battle and never writes it. Everything here happens to the BODY:
 * the disc, the shadow, the health bar and the aim stay on the true spot. A
 * troop that strikes strikes: its arms leave the mood for the blow.
 */
import * as THREE from "three";
import { getCard, type CardId } from "../../../game/cards";
import type { BattleEvent, Entity } from "../../../game/battle";
import { dressMood, undressMood, VIEW_DIR } from "../../cast/animate";
import { castRoster, HEAD_BONE } from "../../cast/loader";
import { MOOD_TIME, SHAKE_AT, SHOWS, STARE_TIME, moodPose, newMoodPose, type EyeKind, type MoodKind } from "../../anim/moods";
import type { Battle3D } from "../../scene3d";
import { spellLandDelay } from "../../spellTiming";
import { CELL } from "../fx/atlas";
import { FaceLayer } from "../fx/faces";
import { one } from "../fx/hits";
import type { VfxPool } from "../fx/pool";
import type { EntityView } from "../common";
import type { KitUnit } from "../../cast/unit";
import { isSwarmSized } from "./troops";

/** What each spell leaves behind. (A Zap's jolt and a Freeze's ice follow the battle's own stun.) */
const LEAVES: Readonly<Partial<Record<CardId, MoodKind>>> = { fireball: "soot", comet: "soot", arrows: "duck", heal: "glee", tornado: "dizzy" };

/** A troop's mood: which, since when (drawing time), whether the battle still holds it, and when its next puff is due. */
interface Mood {
  kind: MoodKind | null;
  at: number;
  held: boolean;
  puff: number;
  /** The arms' own pose in this mood (cast/moves.ts), for a modelled figure. */
  arms: readonly THREE.Quaternion[] | null;
}
const MOODS = new WeakMap<EntityView, Mood>();
/** By the battle's effects pool (a dying troop knows that, not its battle). */
const LAYERS = new WeakMap<object, FaceLayer>();

/** Hang the eyes and the ice on the pool's clock (once per view). */
export function initMoods(b: Battle3D, v: VfxPool, golden: boolean): void {
  const layer = new FaceLayer(golden);
  LAYERS.set(v, layer);
  b.scene.add(layer.mesh);
  v.parts.push(layer);
}

function begin(view: EntityView, e: Entity, kind: MoodKind, at: number, held = false): Mood {
  let m = MOODS.get(view);
  if (!m) MOODS.set(view, (m = { kind, at, held, puff: at, arms: null }));
  const { kit } = view;
  // (One of a swarm keeps its arms, and the blade in one of them, to itself: fifteen flung up are a fence.)
  const arms = kit && !isSwarmSized(e) ? (castRoster()?.moodArms(kind, kit.actions.idle.getClip(), kit.bones) ?? null) : null;
  return Object.assign(m, { kind, at, held, puff: at + 0.12, arms });
}

/** The mood a troop is in (null for none). */
export const moodOf = (view: EntityView): MoodKind | null => MOODS.get(view)?.kind ?? null;

/** The mood that shows on a troop now (one still on its way does not), and whether it would look round at its player with it. */
export function moodNow(view: EntityView, clock: number): MoodKind | null {
  const m = MOODS.get(view);
  return m?.kind && clock >= m.at ? m.kind : null;
}
/** Whether its mouth still goes with that mood: a sooty one shuts with its wide eyes, or the open mouth under its own brows looks upset. */
export function moodSpeaks(view: EntityView, clock: number): boolean {
  const m = MOODS.get(view);
  return !!m && (m.kind !== "soot" || clock - m.at < STARE_TIME);
}
export function moodShows(view: EntityView, clock: number): boolean {
  const m = MOODS.get(view);
  const when = m?.kind ? SHOWS[m.kind] : undefined;
  return !!when && clock - m!.at > when[0] && clock - m!.at < when[1];
}

/** A spell reaches everyone in its circle: whoever it is for falls into its mood a moment later, not all at once. */
export function moodsOnEvent(b: Battle3D, ev: BattleEvent, now: number, viewOf: (e: Entity) => EntityView | undefined): void {
  if (ev.type !== "spell" && ev.type !== "spell-land") return;
  const kind = LEAVES[ev.cardId];
  const card = getCard(ev.cardId);
  if (!kind || card.kind !== "spell" || ((card.landDelay ?? 0) > 0 && ev.type === "spell")) return;
  for (const e of b.byId.values()) {
    if (e.kind !== "troop" || (e.side === ev.side) !== (kind === "glee")) continue;
    const past = Math.hypot(e.x - ev.x, e.y - ev.y) - card.radius - e.radius;
    if (past > card.knockback + 0.01) continue;
    const view = viewOf(e);
    // One the blast has already pushed out of its circle: hit if it lost health since it was last drawn.
    if (past > 0 && !(view && view.lastHp - e.hp > 0.5)) continue;
    // Ice holds whatever comes.
    if (!view || (moodOf(view) === "ice" && MOODS.get(view)!.held)) continue;
    begin(view, e, kind, now + (ev.type === "spell" ? spellLandDelay(ev.cardId) : 0) + (kind === "dizzy" ? 0 : (e.id % 5) * 0.03));
  }
}

/** The state of a troop this frame, as updateTroop knows it. */
export interface MoodInput {
  /** The shared drawing clock (seconds). */
  clock: number;
  stunned: boolean;
  frozen: boolean;
  /** 0..1: how busy the arms are with a blow. */
  busy: number;
  /** False under less motion. */
  move: boolean;
}

const POSE = newMoodPose();
const P = new THREE.Vector3();
const F = new THREE.Vector3();
/**
 * One of a swarm is only stuck by its feet, in a lump this high (tiles), and only every other one: fifteen
 * whole blocks were one white heap, and nobody could see whose they were or how many.
 */
export const SWARM_ICE = 0.95;
/** The ash that flies off a sooty head when it shakes. */
const SHAKEN = { radius: 1.8, count: 5, color: 0x7a7678 };

/** Give a unit its bones back before its clips play on. */
export function beforeClips(view: EntityView): void {
  if (view.kit) undressMood(view.kit);
}

/** How far the face looking along F looks our way: 1 straight at us, 0 side on. */
const facing = (): number => -(F.x * VIEW_DIR.x + F.z * VIEW_DIR.z) + F.y * 0.5;

/** A figure's face: its middle into P, the way it looks into F; returns how wide its eyes go. */
function findFace(kit: KitUnit): number {
  const head = kit.bones[HEAD_BONE];
  head.updateWorldMatrix(true, false);
  F.setFromMatrixColumn(head.matrixWorld, 2).normalize();
  // A face turned aside: its eyes sit further round the head, so further in from its edge.
  P.set(0, 0.45 * kit.headScale, (0.5 - 0.2 * (1 - Math.min(1, facing()))) * kit.headScale).applyMatrix4(head.matrixWorld);
  return 1.12 * kit.headScale * kit.scale;
}

/** The same surprise looks a little different on everyone: by its card, how large its eyes go, how they tilt, and whether one stays small (and which). */
interface Eyes {
  size: number;
  tilt: number;
  odd: boolean;
  flip: number;
}
const EYES = new Map<CardId | null, Eyes>();
function eyesOf(card: CardId | null): Eyes {
  let y = EYES.get(card);
  if (!y) {
    let n = 7;
    for (const c of card ?? "") n = (n * 31 + c.charCodeAt(0)) % 9973;
    EYES.set(card, (y = { size: 0.9 + 0.05 * (n % 4), tilt: 0.09 * ((n % 3) - 1), odd: n % 5 < 2, flip: n % 2 ? 1 : -1 }));
  }
  return y;
}
const ODD: Readonly<Partial<Record<EyeKind, EyeKind>>> = { wide: "wideOdd", soot: "sootOdd" };

/** Eyes on the face just found, as far as it looks our way. */
function drawEyes(layer: FaceLayer | undefined, eyes: EyeKind, wide: number, card: CardId | null): void {
  const see = facing();
  if (!wide || see <= 0.2) return;
  const y = eyesOf(card);
  const kind = (y.odd && ODD[eyes]) || eyes;
  layer?.eyes(kind, P.x, P.y, P.z, wide * y.size, Math.min(1, see * 1.15) * (kind === eyes ? 1 : y.flip), y.tilt);
}

/** Put this frame's mood on a troop's body: call last, over its pose, its lunge and its lean. */
export function playMood(b: Battle3D, view: EntityView, e: Entity, s: MoodInput): void {
  let m = MOODS.get(view);
  // The battle's own hold comes first: ice, then a stun; let go, the mood runs out from there.
  const held: MoodKind | null = s.frozen ? "ice" : s.stunned ? "jolt" : null;
  if (held && !(m?.held && m.kind === held)) m = begin(view, e, held, s.clock, true);
  else if (!held && m?.held) {
    if (m.kind === "ice") b.fx.emit("chips", e.x, e.y, { count: 6, color: 0xcff4ff, radius: 0.45 });
    begin(view, e, m.kind!, s.clock);
  }
  if (!m?.kind) return;
  const { kind } = m;
  const t = s.clock - m.at;
  if (!m.held && t >= MOOD_TIME[kind]) m.kind = null;
  const p = moodPose(m.kind ?? kind, m.kind ? t : Infinity, m.held, s.move, POSE);
  const kit = view.kit;
  const g = view.rig?.group ?? kit?.group;
  if (!g) return;
  g.position.x += p.x;
  g.position.y += p.up;
  g.rotation.x += p.nod;
  g.rotation.y += p.turn;
  g.rotation.z += p.tilt;
  g.scale.x *= p.sxz;
  g.scale.y *= p.sy;
  g.scale.z *= p.sxz;
  if (kit) {
    kit.soot.value = p.soot;
    dressMood(kit, m.arms, p.arms * (1 - s.busy), p.headTurn, p.headUp, p.headTall, kind === "duck" ? 1.5 : 1.2);
  }
  if (!m.kind || t < 0) return;
  const layer = LAYERS.get(b.fx);
  const v = b.fx as VfxPool;
  // Where the face is, how much of it we see, and how wide its eyes go.
  let wide = 0;
  if (kit) wide = findFace(kit);
  else {
    const eyes = view.anim?.face?.eyes;
    if (eyes?.length === 2) {
      eyes[0].getWorldPosition(P);
      eyes[1].getWorldPosition(F);
      wide = (P.distanceTo(F) * 128) / 50;
      P.lerp(F, 0.5);
    } else P.copy(view.root.position).y += (view.rig!.hover ?? 0) + view.rig!.height;
    F.set(Math.sin(view.root.rotation.y), 0.4, Math.cos(view.root.rotation.y));
  }
  const small = isSwarmSized(e);
  if (kind === "ice" && m.held && (!small || e.id % 2)) {
    const tall = small ? SWARM_ICE : (kit ? kit.height + (kit.mount ? 0.8 : 0) : view.rig!.height * 1.25) + 0.6;
    const r = view.root.position;
    // The body leans back along the view: its block stands over the middle of it.
    layer?.ice(r.x, (view.rig?.hover ?? 0) + tall * 0.47, r.z, 1 + e.radius * 2, tall, Math.min(1, t / 0.12));
  }
  // (After the ice: its eyes are the clearest thing in the block.)
  if (p.eyes) drawEyes(layer, p.eyes, wide, e.cardId);
  if (s.clock < m.puff || (e.radius < 0.45 && e.id % 3)) return;
  if (kind === "soot" && t < SHAKE_AT + 0.4) {
    const last = t >= SHAKE_AT;
    m.puff = last ? Infinity : Math.min(s.clock + 0.42, m.at + SHAKE_AT + 0.06);
    // A curl of smoke off the top of the head, leaning one way and then the other.
    if (last) v.emitWorld("shot-smoke", P.x, P.y + 0.3, P.z, SHAKEN);
    else {
      if (kit) P.set(0, 1.1 * kit.headScale, 0).applyMatrix4(kit.bones[HEAD_BONE].matrixWorld);
      const lean = m.puff % 0.84 < 0.42 ? 0.25 : -0.25;
      one(v, "alpha", 0x6a6872, 1, { x: P.x, y: P.y + 0.3, z: P.z, vx: lean, vy: 1.3, size0: 0.7 * (wide || 1), size1: 1.4 * (wide || 1), life: 0.8, a0: 1, a1: 0, rot: lean, cell: CELL.WISP, push: -2.2 });
    }
  }
}

/** A beaten troop takes its mood off (its soot goes with it). */
export function endMood(view: EntityView): void {
  if (view.kit) undressMood(view.kit);
  MOODS.delete(view);
}

/** A beaten figure flings its arms out for its last twirl (anim/deaths.ts). */
export function flingArms(kit: KitUnit): void {
  dressMood(kit, castRoster()?.moodArms("dizzy", kit.actions.idle.getClip(), kit.bones) ?? null, 1, 0, 0, 1, 1.3);
}

/** Its eyes swirl on the way out, and it is gone in one round cloud. */
export function lastLook(view: EntityView, d: { fx: object; puffed: boolean }, went: boolean, small: boolean): void {
  if (view.kit && !d.puffed) drawEyes(LAYERS.get(d.fx), "swirl", findFace(view.kit), view.anim?.cardId ?? null);
  if (!went) return;
  const v = d.fx as VfxPool;
  const at = view.root.position;
  // One round cartoon cloud with an inked edge: it shows on a pale road, where the dust alone does not.
  const cloud = small ? 0.95 : 1.75;
  one(v, "alpha", 0xefe3cc, 1, { x: at.x, y: at.y + (small ? 0.6 : 1.1), z: at.z, vy: 0.8, size0: cloud * 0.7, size1: cloud, life: 0.26, a0: 1, a1: 0.7, rot: v.rand() * 6, spin: 1.2, cell: CELL.POW, push: -1 });
}
