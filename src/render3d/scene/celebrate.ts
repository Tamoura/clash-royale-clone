/**
 * The moment on the field before the results card (S16).
 *
 * - A win: your King and your side towers' crews turn to you, hop and
 *   cheer with both arms up, and confetti in your team's colours pops over
 *   each of your standing towers.
 * - A loss: your King gives a kind shrug ("oh well!"). If his tower fell,
 *   he climbs up onto its rubble first, dusts off and shrugs: he is fine.
 *   Nothing on the other side cheers or mocks.
 * - A draw: both Kings give each other a friendly wave.
 *
 * Render only: it reads the battle and never writes it. The HUD starts it
 * once the winning blow has played (hud.ts), lets a tap skip to the card,
 * and never starts it under reduced motion. Its pieces are the towers' own
 * crews (towers.ts asks crewMoment each frame), the shared particle pool
 * (no new draw call) and, after a fallen King, one crew figure.
 */
import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH, towerSpots, type Side } from "../../game/arena";
import type { Entity } from "../../game/battle";
import { CHEER_HOP_SEC, type CrewPose } from "../cast/poses";
import { teamColor, teamPalette } from "../teamColors";
import type { Battle3D } from "../scene3d";
import { toWorld, viewSide } from "./common";
import type { VfxPool } from "./fx/pool";

export type FieldMoment = "win" | "loss" | "draw";

/** How long the moment lasts on the field (seconds of presentation time): the card waits for it. */
export const FIELD_MOMENT_SEC = 2.4;
/** How high a cheering crew hops (world units). */
export const HOP_HEIGHT = 0.34;
/** When the confetti pops over your towers (seconds into the moment): each tower in turn, twice. */
export const CONFETTI_AT: readonly number[] = [0.05, 0.8, 1.55];
/** The gap between one tower's burst and the next one's. */
export const CONFETTI_STAGGER = 0.18;
/** Seconds into the moment that a King whose tower fell climbs onto its rubble, and how long he takes. */
export const RUBBLE_KING_AT = 0.55;
export const RUBBLE_KING_RISE = 0.3;

/**
 * Which pose a crew takes in the moment: `mine` says whose tower it stands
 * on (from the player's point of view), `king` whether it is the King.
 */
export function crewPoseFor(moment: FieldMoment, mine: boolean, king: boolean): CrewPose | null {
  if (moment === "win") return mine ? "cheer" : null;
  if (moment === "loss") return mine && king ? "shrug" : null;
  return king ? "wave" : null;
}

/** How high a crew in `pose` stands off its deck `t` seconds into the moment (`phase` staggers the towers). */
export function hopAt(pose: CrewPose | null, t: number, phase = 0): number {
  if (pose !== "cheer" || t <= 0) return 0;
  // In for the first hop, out for the last, so it starts and ends on the deck.
  const env = Math.min(1, t / 0.15, Math.max(0, FIELD_MOMENT_SEC - t) / 0.25);
  return HOP_HEIGHT * env * Math.abs(Math.sin((Math.PI * (t + phase)) / CHEER_HOP_SEC));
}

/**
 * How much bigger a crew stands in the moment: a proud puff-up, so a small
 * figure on a phone reads (the King most). In over 0.25 s, out over the
 * last 0.3 s.
 */
export const KING_GROW = 1.22;
export const CREW_GROW = 1.12;
export function growAt(t: number, to: number): number {
  const k = Math.max(0, Math.min(1, t / 0.25, (FIELD_MOMENT_SEC - t) / 0.3));
  return 1 + (to - 1) * k * k * (3 - 2 * k);
}

/** The confetti's colours: mostly your team's colour and a light tint of it, with a little gold and cream. */
export function confettiPalette(team: Side = "player"): number[] {
  const palette = teamPalette();
  const main = teamColor(team, "main", palette);
  const light = new THREE.Color(main).lerp(new THREE.Color(0xffffff), 0.5).getHex();
  return [main, main, main, light, light, 0xffd23f, 0xfff1c4];
}

/** A crew figure made for the moment (towers.ts momentCrew): posed, stepped and freed by its maker. */
export interface MomentCrew {
  group: THREE.Object3D;
  pose(pose: CrewPose | null): void;
  animate(dt: number): void;
  dispose(): void;
}
/** Makes a crew figure for the moment: your King in your outfit, or null when none can be made. */
export type MomentCrewMaker = (kind: "tower-king") => MomentCrew | null;

interface RubbleKing {
  group: THREE.Group;
  crew: MomentCrew;
  baseY: number;
  born: number;
}

interface Party {
  moment: FieldMoment;
  t: number;
  /** Whose towers count as yours (the side drawn at the bottom). */
  mine: Side;
  bursts: number;
  king: RubbleKing | null;
  kingTried: boolean;
}

const parties = new WeakMap<Battle3D, Party>();

/** Start the moment (the HUD calls this once the winning blow has played). */
export function startFieldMoment(b: Battle3D, moment: FieldMoment): void {
  stopFieldMoment(b);
  parties.set(b, { moment, t: 0, mine: viewSide, bursts: 0, king: null, kingTried: false });
}

/** True while the moment plays. */
export function fieldMomentActive(b: Battle3D): boolean {
  const p = parties.get(b);
  return !!p && p.t < FIELD_MOMENT_SEC;
}

/** What a tower's crew does this frame: its pose, how high it hops and whether it turns to you; null when nothing. */
export function crewMoment(b: Battle3D, e: Pick<Entity, "side" | "kind" | "id">): { pose: CrewPose; hop: number; faceCamera: boolean; grow: number } | null {
  const p = parties.get(b);
  if (!p || p.t >= FIELD_MOMENT_SEC) return null;
  const king = e.kind === "king-tower";
  const pose = crewPoseFor(p.moment, e.side === p.mine, king);
  if (!pose) return null;
  // Each tower hops a little out of step with the next, like a happy crowd.
  return { pose, hop: hopAt(pose, p.t, king ? 0 : (e.id % 3) * 0.13), faceCamera: true, grow: growAt(p.t, king ? KING_GROW : CREW_GROW) };
}

/** Advance the moment (every frame, presentation time); `make` makes a King for the rubble after a loss. */
export function updateFieldMoment(b: Battle3D, dt: number, make: MomentCrewMaker | null = null): void {
  const p = parties.get(b);
  if (!p) return;
  const was = p.t;
  p.t += dt;
  if (p.moment === "win") popConfetti(b, p, was);
  if (p.moment === "loss" && !p.kingTried && p.t >= RUBBLE_KING_AT) {
    p.kingTried = true;
    p.king = make ? rubbleKing(b, p.mine, make) : null;
  }
  const k = p.king;
  if (k) {
    const age = p.t - k.born;
    const u = Math.min(1, Math.max(0, age / RUBBLE_KING_RISE));
    // Up out of the rubble with a little overshoot, then he stands.
    const lift = u < 1 ? Math.sin(u * Math.PI * 0.5) * 1.12 - 0.12 * u : 1;
    k.group.position.y = k.baseY - 0.6 * (1 - lift);
    k.group.scale.setScalar(growAt(p.t, KING_GROW));
    k.crew.animate(dt);
  }
  if (p.t >= FIELD_MOMENT_SEC + 0.5 && !k) parties.delete(b);
}

/** End the moment now (a new battle, the scene's reset); a King on the rubble goes too. */
export function stopFieldMoment(b: Battle3D): void {
  const p = parties.get(b);
  if (!p) return;
  if (p.king) {
    b.scene.remove(p.king.group);
    p.king.crew.dispose();
  }
  parties.delete(b);
}

/** Confetti over each of your standing towers, King first, at each CONFETTI_AT. */
function popConfetti(b: Battle3D, p: Party, was: number): void {
  const towers = (b.syncState?.entities ?? []).filter(
    (e) => e.side === p.mine && (e.kind === "king-tower" || e.kind === "princess-tower") && e.hp > 0,
  );
  towers.sort((a, c) => (a.kind === "king-tower" ? -1 : c.kind === "king-tower" ? 1 : a.x - c.x));
  const v = b.fx as VfxPool;
  if (typeof v.emitWorld !== "function") return;
  const palette = confettiPalette("player");
  CONFETTI_AT.forEach((at, round) => {
    towers.forEach((e, i) => {
      const when = at + i * CONFETTI_STAGGER;
      if (was >= when || p.t < when) return;
      const w = toWorld(e.x, e.y);
      const king = e.kind === "king-tower";
      v.emitWorld("team-confetti", w.x, king ? 3.6 : 3.0, w.z, { palette, radius: king ? 1.2 : 1, count: round === 0 ? 40 : 30 });
      p.bursts++;
    });
  });
}

/**
 * Your King, standing up on his fallen tower's rubble: the towers' own crew
 * (in your wardrobe outfit), so he looks as he did on his tower. Null when
 * no crew can be made (the cast is not in), and then the moment simply has
 * no King.
 */
function rubbleKing(b: Battle3D, mine: Side, make: MomentCrewMaker): RubbleKing | null {
  const spot = towerSpots(mine).find((s) => s.kind === "king");
  if (!spot) return null;
  const crew = make("tower-king");
  if (!crew) return null;
  const w = toWorld(spot.x, spot.y);
  // Stand on the heap where the keep was: the ruin's top, near its middle.
  let top = 0.8;
  const pile = b.rubble.find((r) => Math.hypot(r.position.x - w.x, r.position.z - w.z) < 1);
  if (pile) {
    const box = new THREE.Box3().setFromObject(pile);
    if (Number.isFinite(box.max.y)) top = Math.max(0.4, Math.min(1.6, box.max.y * 0.72));
  }
  const group = new THREE.Group();
  group.name = "rubbleKing";
  group.position.set(w.x, top - 0.6, w.z);
  // He faces you (the camera's side of the board).
  group.rotation.y = mine === "player" ? 0 : Math.PI;
  group.add(crew.group);
  b.scene.add(group);
  crew.pose("shrug");
  if (pile) (b.fx as VfxPool).emitWorld?.("dust", w.x, top, w.z, { radius: 1 });
  return { group, crew, baseY: top, born: RUBBLE_KING_AT };
}

/** The King's spot on the board for a side (tile units), for tests and the HUD. */
export function kingSpot(side: Side): { x: number; y: number } {
  const s = towerSpots(side).find((t) => t.kind === "king");
  return s ? { x: s.x, y: s.y } : { x: ARENA_WIDTH / 2, y: side === "player" ? ARENA_HEIGHT - 2.5 : 2.5 };
}
