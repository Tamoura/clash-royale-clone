/**
 * What moves on a standing crown tower: small springs that write the keep's
 * part matrices (towerCraft.ts `uPose`), so a struck roof jolts, the walls
 * give a little, the banner sways and a damaged roof tips over with a
 * bounce, all inside the keep's one draw.
 *
 * Render only and frame-rate safe (fixed small steps). Under reduced motion
 * nothing shakes or sways: a damage tilt simply sits where it belongs.
 */
import * as THREE from "three";
import { KEEP_PARTS, PART } from "./towerCraft";
import type { FallPose, WallPose } from "../../towerCollapse";

/**
 * How far each corner roof has tipped at each damage stage, radians (front
 * left, front right, back left, back right as the camera sees them). They
 * tip outward along their corner's diagonal; no two stages look alike.
 */
export const ROOF_TILT: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 0, 0],
  [0.2, 0, 0, 0],
  [0.44, 0.1, 0, 0.26],
  [0.62, 0.3, 0.2, 0.42],
];
/** A tipped roof also slides off its tower and sinks a little (local units per radian of tilt). */
const TILT_SLIDE = 0.24;
const TILT_SINK = 0.12;

/** Spring stiffness (rad/s) and damping per part: walls firm, roofs loose, the banner slow. */
const OMEGA = [0, 36, 27, 27, 27, 27, 24, 11];
const DAMP = [0, 0.32, 0.2, 0.2, 0.2, 0.2, 0.24, 0.16];
/** The furthest a blow may push each part from its rest, radians. */
const REACH = [0, 0.05, 0.32, 0.32, 0.32, 0.32, 0.17, 0.6];
/** A jolted roof also hops off its seat: local units per radian of jolt. */
const HOP = 0.42;
const STEP = 1 / 120;
/** Parts that go down with the walls as they are. */
const RIDERS = [PART.canopy, PART.banner] as const;

/** Column-major matrix at `at` in `m`: turn by `angle` toward (dx, dz), then `yaw`, scaled, about pivot (px, py, pz), moved by (x, y, z). */
export function writeTilt(
  m: Float32Array, at: number, angle: number, dx: number, dz: number, yaw: number,
  sx: number, sy: number, px: number, py: number, pz: number, x: number, y: number, z: number,
): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const cy = Math.cos(yaw);
  const ny = Math.sin(yaw);
  // Turn about the level axis (dz, 0, -dx): up leans toward (dx, dz).
  const r00 = t * dz * dz + c;
  const r02 = -t * dz * dx;
  const r22 = t * dx * dx + c;
  const a0 = (r00 * cy - r02 * ny) * sx;
  const a1 = (-s * dx * cy + s * dz * ny) * sx;
  const a2 = (r02 * cy - r22 * ny) * sx;
  const b0 = s * dx * sy;
  const b1 = c * sy;
  const b2 = s * dz * sy;
  const c0 = (r00 * ny + r02 * cy) * sx;
  const c1 = (-s * dx * ny - s * dz * cy) * sx;
  const c2 = (r02 * ny + r22 * cy) * sx;
  m[at] = a0;
  m[at + 1] = a1;
  m[at + 2] = a2;
  m[at + 4] = b0;
  m[at + 5] = b1;
  m[at + 6] = b2;
  m[at + 8] = c0;
  m[at + 9] = c1;
  m[at + 10] = c2;
  m[at + 12] = px + x - (a0 * px + b0 * py + c0 * pz);
  m[at + 13] = py + y - (a1 * px + b1 * py + c1 * pz);
  m[at + 14] = pz + z - (a2 * px + b2 * py + c2 * pz);
  m[at + 15] = 1;
}

/** m[to] = m[body] * m[to]: a part riding on the walls. */
function ride(m: Float32Array, body: number, to: number): void {
  for (let col = 0; col < 4; col++) {
    const i = to + col * 4;
    const x = m[i];
    const y = m[i + 1];
    const z = m[i + 2];
    const w = col === 3 ? 1 : 0;
    m[i] = m[body] * x + m[body + 4] * y + m[body + 8] * z + m[body + 12] * w;
    m[i + 1] = m[body + 1] * x + m[body + 5] * y + m[body + 9] * z + m[body + 13] * w;
    m[i + 2] = m[body + 2] * x + m[body + 6] * y + m[body + 10] * z + m[body + 14] * w;
  }
}

/** A falling heap piece's matrix (towerCollapse.ts fallPose). */
export function writeFall(m: Float32Array, part: number, p: FallPose, dx: number, dz: number): void {
  writeTilt(m, part * 16, p.turn, dx, dz, p.yaw, p.scale, p.scale, 0, 0, 0, p.x, p.y, p.z);
}

export class TowerMotion {
  /** Tilt toward x and z per part: the pushed offset from rest and its speed. */
  private readonly off = new Float32Array(KEEP_PARTS * 2);
  private readonly vel = new Float32Array(KEEP_PARTS * 2);
  /** Each roof's damage tilt now, its speed, and where it is going. */
  private readonly tilt = new Float32Array(4);
  private readonly tiltV = new Float32Array(4);
  private stage = 0;
  private time = 0;
  private moving = true;

  constructor(
    private readonly pose: Float32Array,
    private readonly pivots: readonly THREE.Vector3[],
    private readonly camSide: number,
    private readonly phase = 0,
  ) {}

  /** How far roof `i` (0..3) leans outward right now, radians. */
  roofTilt(i: number): number {
    return this.tilt[i];
  }

  /** Turn to damage stage `stage`; `now`: it was already so (a battle that starts with a hurt tower), no tumble. */
  setStage(stage: number, now = false): void {
    this.stage = Math.min(ROOF_TILT.length - 1, stage);
    if (now) {
      for (let i = 0; i < 4; i++) {
        this.tilt[i] = ROOF_TILT[this.stage][i];
        this.tiltV[i] = 0;
      }
    }
    this.moving = true;
  }

  /** Push `part` toward (dx, dz) (a unit vector), `k` 0..1 of its reach. */
  push(part: number, dx: number, dz: number, k: number): void {
    const v = REACH[part] * OMEGA[part] * 1.35 * k;
    this.vel[part * 2] += dx * v;
    this.vel[part * 2 + 1] += dz * v;
    this.moving = true;
  }

  /**
   * A blow from the side (dx, dz) (a unit vector from the tower toward the
   * attacker; 0, 0 from above), strength 0..1: the roof nearest the blow
   * jolts away from it, the others a little, the walls give, the banner swings.
   */
  hit(dx: number, dz: number, k: number): void {
    const above = dx === 0 && dz === 0;
    let near = 0;
    let best = -Infinity;
    for (let i = 0; i < 4; i++) {
      const p = this.pivots[PART.capFL + i];
      const d = p.x * dx + p.z * dz;
      if (d > best) {
        best = d;
        near = i;
      }
    }
    for (let i = 0; i < 4; i++) {
      const p = this.pivots[PART.capFL + i];
      const l = Math.hypot(p.x, p.z) || 1;
      // From above every roof bounces outward; from the side the struck one rocks away.
      if (above) this.push(PART.capFL + i, p.x / l, p.z / l, 0.8 * k);
      else this.push(PART.capFL + i, -dx, -dz, i === near ? k : 0.3 * k);
    }
    this.push(PART.body, above ? 0.6 : -dx, above ? 0.4 : -dz, k);
    this.push(PART.canopy, above ? 0.5 : -dx, above ? 0.5 : -dz, 0.6 * k);
    this.push(PART.banner, 0, this.camSide, 0.45 * k);
  }

  /** Advance by `dt` and write the matrices; `still`: reduced motion (no shake, no sway). */
  update(dt: number, still: boolean): void {
    this.time += dt;
    const goal = ROOF_TILT[this.stage];
    if (still) {
      if (!this.moving) return;
      this.off.fill(0);
      this.vel.fill(0);
      for (let i = 0; i < 4; i++) this.tilt[i] = goal[i];
      this.write(0);
      this.moving = false;
      return;
    }
    let left = Math.min(0.1, dt);
    let energy = 0;
    while (left > 1e-6) {
      const h = Math.min(STEP, left);
      left -= h;
      energy = 0;
      for (let p = 1; p < KEEP_PARTS; p++) {
        const w = OMEGA[p];
        for (let a = 0; a < 2; a++) {
          const i = p * 2 + a;
          this.vel[i] += (-w * w * this.off[i] - 2 * DAMP[p] * w * this.vel[i]) * h;
          this.off[i] = Math.max(-REACH[p], Math.min(REACH[p], this.off[i] + this.vel[i] * h));
          energy += Math.abs(this.off[i]) + Math.abs(this.vel[i]) * 0.05;
        }
      }
      for (let i = 0; i < 4; i++) {
        // A roof tips past its new rest, knocks back and settles.
        this.tiltV[i] += (420 * (goal[i] - this.tilt[i]) - 11 * this.tiltV[i]) * h;
        this.tilt[i] += this.tiltV[i] * h;
        energy += Math.abs(goal[i] - this.tilt[i]) + Math.abs(this.tiltV[i]) * 0.05;
      }
    }
    // The banner breathes in the wind: a slow sway of a degree or two, always.
    this.write(Math.sin(this.time * 1.9 + this.phase) * 0.035);
    this.moving = energy > 1e-3;
  }

  /** Whether anything but the banner's breeze is moving. */
  get busy(): boolean {
    return this.moving;
  }

  /** One part's matrix: its spring's push, plus `extra` radians of damage tilt toward (ex, ez), sliding off its hinge (x, y, z). */
  private lean(p: number, at: number, x: number, z: number, y: number, extra = 0, ex = 0, ez = 0): void {
    const tx = this.off[p * 2] + ex * extra;
    const tz = this.off[p * 2 + 1] + ez * extra;
    const a = Math.hypot(tx, tz);
    const still = a <= 1e-5;
    const hop = p >= PART.capFL && p <= PART.capBR ? HOP * Math.hypot(this.off[p * 2], this.off[p * 2 + 1]) : 0;
    writeTilt(this.pose, at, a, still ? 1 : tx / a, still ? 0 : tz / a, 0, 1, 1, x, y, z, ex * extra * TILT_SLIDE, hop - extra * TILT_SINK, ez * extra * TILT_SLIDE);
  }

  private write(breeze: number): void {
    const m = this.pose;
    const o = this.off;
    const body = PART.body * 16;
    const pb = this.pivots[PART.body];
    this.lean(PART.body, body, pb.x, pb.z, pb.y);
    for (let i = 0; i < 4; i++) {
      const p = this.pivots[PART.capFL + i];
      const l = Math.hypot(p.x, p.z) || 1;
      const at = (PART.capFL + i) * 16;
      this.lean(PART.capFL + i, at, p.x, p.z, p.y, this.tilt[i], p.x / l, p.z / l);
      ride(m, body, at);
    }
    const pc = this.pivots[PART.canopy];
    this.lean(PART.canopy, PART.canopy * 16, pc.x, pc.z, pc.y);
    ride(m, body, PART.canopy * 16);
    // The banner only swings out from the wall and back (never into it).
    const pn = this.pivots[PART.banner];
    const out = Math.abs(o[PART.banner * 2 + 1]) + breeze + 0.035;
    writeTilt(m, PART.banner * 16, -out, 0, this.camSide, 0, 1, 1, pn.x, pn.y, pn.z, 0, 0, 0);
    ride(m, body, PART.banner * 16);
  }

  /** The walls as they fall (towerCollapse.ts wallPose): everything standing on them rides along. */
  fall(w: WallPose): void {
    const m = this.pose;
    const body = PART.body * 16;
    const a = Math.hypot(w.leanX, w.leanZ);
    const pb = this.pivots[PART.body];
    writeTilt(m, body, a, a > 1e-5 ? w.leanX / a : 1, a > 1e-5 ? w.leanZ / a : 0, 0, w.wide, Math.max(1e-3, w.tall), pb.x, pb.y, pb.z, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const p = this.pivots[PART.capFL + i];
      const l = Math.hypot(p.x, p.z) || 1;
      const t = this.tilt[i] + (1 - w.tall) * 1.2;
      writeTilt(m, (PART.capFL + i) * 16, t, p.x / l, p.z / l, 0, 1, 1, p.x, p.y, p.z, (p.x / l) * t * TILT_SLIDE, -t * TILT_SINK, (p.z / l) * t * TILT_SLIDE);
      ride(m, body, (PART.capFL + i) * 16);
    }
    for (const part of RIDERS) {
      for (let i = 0; i < 16; i++) m[part * 16 + i] = m[body + i];
    }
  }
}
