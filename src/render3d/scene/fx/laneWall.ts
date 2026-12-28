/**
 * The lane shield's wall (S44, src/game/shield.ts), render-only: while a
 * side's shield stands, a row of round shields in that side's colour stands
 * across its lane, linked by a glowing band. The band shrinks from both
 * ends as the shield's seconds run out, so a child can see how long it
 * still stands; in its last half second the shields sink into the ground.
 *
 * Round shields with a plain boss in the middle: no stars, crosses or
 * writing (the ornament guard's rules). Both editions draw the same shape;
 * the Golden Age's boss and rim are brass, Classic's silver.
 *
 * Three draws per wall at most (the shields, their bosses and the band),
 * and at most two walls (one per side), built the first time one is raised
 * and kept for the next battle.
 */
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { BattleState } from "../../../game/battle";
import { SHIELD_SECONDS, laneSpan, wallY } from "../../../game/shield";
import { toon } from "../../characters3d";
import { teamColor } from "../../teamColors";
import type { Battle3D } from "../../scene3d";
import { arabic, disposeDeep, toWorld } from "../common";
import type { VfxPool } from "./pool";
import { clearBall, type BallSpec } from "./spellStage";
import { dustColor } from "./spells";

/** Shields across one lane. */
export const WALL_SHIELDS = 9;
/** A shield's radius and its middle's height above the ground (world units = tiles). */
const SHIELD_R = 0.62;
const SHIELD_Y = 0.86;
/** Seconds the wall takes to rise when raised, and to sink at its end. */
export const WALL_RISE = 0.35;
const WALL_SINK = 0.5;
const BOSS = arabic ? 0xd6a548 : 0xdfe6ee;

interface Wall {
  root: THREE.Group;
  shields: THREE.InstancedMesh;
  bosses: THREE.InstancedMesh;
  band: THREE.Mesh;
  bandMat: THREE.MeshBasicMaterial;
  shieldMat: THREE.MeshToonMaterial;
  /** Seconds since it rose (render time). */
  t: number;
}

interface WallState {
  walls: Partial<Record<Side, Wall>>;
  battle: BattleState | null;
}

const STATES = new WeakMap<Battle3D, WallState>();

function wallState(b: Battle3D): WallState {
  let s = STATES.get(b);
  if (!s) {
    s = { walls: {}, battle: null };
    STATES.set(b, s);
  }
  return s;
}

/** How high the wall stands (0..1): rising for WALL_RISE, sinking in its last WALL_SINK seconds. */
export function wallHeight(t: number, left: number): number {
  const rise = Math.min(1, Math.max(0, t / WALL_RISE));
  const sink = Math.min(1, Math.max(0, left / WALL_SINK));
  return Math.min(rise, sink);
}

/** How much of the band still glows (1 when raised, 0 when gone). */
export function bandShare(left: number): number {
  return Math.min(1, Math.max(0, left / SHIELD_SECONDS));
}

const tmp = new THREE.Object3D();

/** The band's glow: the side's colour, halfway to white. */
function bandColor(side: Side): THREE.Color {
  return new THREE.Color(teamColor(side, "main")).lerp(new THREE.Color(0xffffff), 0.5);
}

function buildWall(side: Side): Wall {
  const root = new THREE.Group();
  root.name = "lane-wall";
  root.visible = false; // placed and shown by syncLaneWalls when its shield rises
  const shieldMat = toon(teamColor(side, "main"));
  const disc = new THREE.CylinderGeometry(SHIELD_R, SHIELD_R, 0.12, 20);
  disc.rotateX(Math.PI / 2); // stands up, facing along the lane
  const shields = new THREE.InstancedMesh(disc, shieldMat, WALL_SHIELDS);
  const boss = new THREE.SphereGeometry(0.15, 12, 8);
  const bosses = new THREE.InstancedMesh(boss, toon(BOSS), WALL_SHIELDS);
  const bandMat = new THREE.MeshBasicMaterial({ color: bandColor(side), transparent: true, opacity: 0.7, depthWrite: false });
  const band = new THREE.Mesh(new THREE.BoxGeometry(1, 0.36, 0.08), bandMat);
  root.add(shields, bosses, band);
  return { root, shields, bosses, band, bandMat, shieldMat, t: 0 };
}

function placeWall(w: Wall, side: Side, lane: "left" | "right"): void {
  const { x0, x1 } = laneSpan(lane);
  const y = wallY(side);
  const step = (x1 - x0) / WALL_SHIELDS;
  // The face looks across the river, at the side it holds back.
  const facing = side === "player" ? -1 : 1;
  for (let i = 0; i < WALL_SHIELDS; i++) {
    const p = toWorld(x0 + step * (i + 0.5), y);
    tmp.position.set(p.x, SHIELD_Y, p.z);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
    tmp.updateMatrix();
    w.shields.setMatrixAt(i, tmp.matrix);
    tmp.position.set(p.x, SHIELD_Y, p.z + facing * 0.08);
    tmp.updateMatrix();
    w.bosses.setMatrixAt(i, tmp.matrix);
  }
  w.shields.instanceMatrix.needsUpdate = true;
  w.bosses.instanceMatrix.needsUpdate = true;
  // The bounds follow the instances, so the wall is never culled as if it stood at the middle.
  w.shields.computeBoundingSphere();
  w.bosses.computeBoundingSphere();
  const mid = toWorld((x0 + x1) / 2, y);
  w.band.position.set(mid.x, SHIELD_Y, mid.z - facing * 0.02);
  w.band.userData.width = x1 - x0;
}

const PUFF = {} as BallSpec;

/** The wall comes up: its side's light over the lane for a moment, and a puff of dust rolling out from each shield's foot, front and back by turns. */
function riseFlourish(b: Battle3D, side: Side, lane: "left" | "right"): void {
  const v = b.fx as VfxPool | undefined;
  if (!v?.stage) return;
  const { x0, x1 } = laneSpan(lane);
  const mid = toWorld((x0 + x1) / 2, wallY(side));
  v.stage.light(mid.x, 0.4, mid.z, (x1 - x0) * 0.75, teamColor(side, "main"), 0.8, 0.9, 0, 0.12);
  const color = dustColor(v);
  const step = (x1 - x0) / WALL_SHIELDS;
  const first = mid.x - ((WALL_SHIELDS - 1) / 2) * step;
  for (let i = 0; i < WALL_SHIELDS; i++) {
    const out = i % 2 ? -1 : 1;
    const b = clearBall(PUFF);
    b.x = first + i * step;
    b.y = 0.15;
    b.z = mid.z + out * 0.2;
    b.drag = 4;
    b.vx = (v.rand() - 0.5) * 1.2;
    b.vy = 0.5;
    b.vz = out * (1.6 + v.rand() * 0.8);
    b.life = 0.45 + v.rand() * 0.2;
    b.size0 = 0.16;
    b.size1 = 0.34 + v.rand() * 0.16;
    b.color = color;
    b.push = 0.3;
    v.stage.ball(b);
  }
}

/**
 * Mirror each standing lane shield as its wall. Call once per frame after
 * the state was ticked (Battle3D.sync).
 */
export function syncLaneWalls(b: Battle3D, state: BattleState, dt: number): void {
  const st = wallState(b);
  if (st.battle !== state) {
    st.battle = state;
    for (const w of Object.values(st.walls)) if (w) w.root.visible = false;
  }
  for (const side of ["player", "enemy"] as const) {
    const s = state.shields?.[side];
    const up = s !== undefined && s.lane !== null && s.left > 0;
    let w = st.walls[side];
    if (!up) {
      if (w) w.root.visible = false;
      continue;
    }
    if (!w) {
      w = buildWall(side);
      st.walls[side] = w;
      b.scene.add(w.root);
    }
    if (!w.root.visible) {
      // Raised now (or seen for the first time this battle): in its side's colour, in its lane.
      w.t = 0;
      w.shieldMat.color.setHex(teamColor(side, "main"));
      w.bandMat.color.copy(bandColor(side));
      placeWall(w, side, s.lane!);
      w.root.visible = true;
      riseFlourish(b, side, s.lane!);
    }
    w.t += dt;
    const h = wallHeight(w.t, s.left);
    w.root.scale.set(1, Math.max(0.001, h), 1);
    const width = (w.band.userData.width as number) * bandShare(s.left);
    w.band.scale.set(Math.max(0.001, width), 1, 1);
  }
}

/** Hide every wall (a battle restart); they are kept for the next raise. */
export function resetLaneWalls(b: Battle3D): void {
  const st = wallState(b);
  st.battle = null;
  for (const w of Object.values(st.walls)) if (w) w.root.visible = false;
}

/** Drop the walls for good (tests, teardown). */
export function disposeLaneWalls(b: Battle3D): void {
  const st = wallState(b);
  for (const w of Object.values(st.walls)) {
    if (!w) continue;
    b.scene.remove(w.root);
    disposeDeep(w.root);
  }
  st.walls = {};
}
