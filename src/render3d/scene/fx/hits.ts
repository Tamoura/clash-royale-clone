/**
 * Blows, shots and landings: what a child sees the instant something hits.
 *
 * Every recipe here is a handful of quads in the shared particle pool (no
 * draw call of its own) plus, for a swing, one ribbon (ribbons.ts). The
 * shape says what kind of blow it was: a leaf-shaped cut, a lobed pop, a
 * pointed dart, claw strokes, a nip, a hoop of magic. The size says how
 * heavy it was. Pieces bounce once on the ground; only heavy blows raise
 * dust, and only the heaviest crack the floor for a moment.
 *
 * Kept small on purpose: a pop is over in under 0.2 s and never wider than
 * the body it lands on, so it hides no living troop, and the glow under it
 * is one small core (art bible 5, bloom contract).
 */
import type { Side } from "../../../game/arena";
import type { BattleEvent, Entity } from "../../../game/battle";
import { blowOf, BLOW_TINT, type Blow, type BlowKind, type BlowWeight } from "../../impactfx";
import { MODE_BILLBOARD, MODE_BOUNCE, clearSpec, type ParticleSpec } from "../../particles";
import type { ProjectileStyle } from "../../projectiles";
import { particleScale } from "../../quality";
import type { Battle3D } from "../../scene3d";
import { toWorld } from "../common";
import { CELL } from "./atlas";
import type { VfxPool } from "./pool";
import { PIECE_LIFE } from "./presetsHits";
import { RIBBON_POINTS, RibbonLayer, blankSweep } from "./ribbons";
import { fxTeamColor } from "./spells";
import * as THREE from "three";

const S = clearSpec({} as ParticleSpec);
const C = new THREE.Color();

/** Contact size (tiles) by weight class: light pops stay small, heavy ones look heavy. */
export const POP_SIZE: Record<BlowWeight, number> = { 1: 0.78, 2: 1.2, 3: 1.6, 4: 2.0 };
/** Bouncing pieces a blow knocks loose, by weight class. */
export const POP_PIECES: Record<BlowWeight, number> = { 1: 1, 2: 2, 3: 3, 4: 4 };
/** Seconds a pop's biggest shape is on screen: far under a quarter second. */
export const POP_LIFE = 0.16;
/** Two light pops closer than this (tiles, seconds) show as one: a swarm's nips never turn into a flicker. */
const POP_NEAR = 0.55;
const POP_GAP = 0.1;

/** What this module keeps per battle view. */
interface HitState {
  ribbons: RibbonLayer | null;
  /** Recent pops: arena x, y and pool time, round and round. */
  recent: Float32Array;
  at: number;
}
const RECENT = 12;
const STATE = new WeakMap<Battle3D, HitState>();

function hitState(b: Battle3D): HitState {
  let s = STATE.get(b);
  if (!s) STATE.set(b, (s = { ribbons: null, recent: new Float32Array(RECENT * 3).fill(-1e6), at: 0 }));
  return s;
}

/** Build the ribbon layer and hang it on the pool's clock (initFx, once per view). */
export function initHits(b: Battle3D, v: VfxPool): void {
  const s = hitState(b);
  const layer = new RibbonLayer(() => b.camera);
  s.ribbons = layer;
  b.scene.add(layer.mesh);
  v.parts.push({
    flush: (now) => {
      // The lowest level draws each stroke with half the cuts.
      layer.points = particleScale() < 0.4 ? RIBBON_POINTS / 2 : RIBBON_POINTS;
      layer.flush(now);
    },
    reset: () => {
      layer.reset();
      s.recent.fill(-1e6);
    },
  });
}

/** The battle's ribbons (null in tests that draw without them). */
export function ribbonsOf(b: Battle3D): RibbonLayer | null {
  return STATE.get(b)?.ribbons ?? null;
}

/** Whether a light pop may show at arena (x, y) now; counts it if so. */
function admitPop(b: Battle3D, x: number, y: number, now: number): boolean {
  const s = hitState(b);
  const r = s.recent;
  for (let i = 0; i < RECENT; i++) {
    if (now - r[i * 3 + 2] < POP_GAP && Math.abs(r[i * 3] - x) < POP_NEAR && Math.abs(r[i * 3 + 1] - y) < POP_NEAR) return false;
  }
  r[s.at * 3] = x;
  r[s.at * 3 + 1] = y;
  r[s.at * 3 + 2] = now;
  s.at = (s.at + 1) % RECENT;
  return true;
}

/** The on-screen angle of a world direction (radians, 0 = right, up = PI / 2). */
export function viewAngle(b: Pick<Battle3D, "camera">, dx: number, dy: number, dz: number): number {
  const e = b.camera?.matrixWorldInverse?.elements;
  if (!e) return Math.atan2(dy - dz, dx);
  return Math.atan2(e[1] * dx + e[5] * dy + e[9] * dz, e[0] * dx + e[4] * dy + e[8] * dz);
}

/** One quad of the pool, the shape a blow is made of. */
function quad(
  v: VfxPool, cell: number, x: number, y: number, z: number, size0: number, size1: number, life: number,
  hex: number, a0: number, a1: number, rot = 0, push = 1, delay = 0, mode = MODE_BILLBOARD,
): void {
  const s = clearSpec(S);
  s.x = x;
  s.y = y;
  s.z = z;
  s.size0 = size0;
  s.size1 = size1;
  s.life = life;
  s.delay = delay;
  C.setHex(hex);
  s.r0 = s.r1 = C.r;
  s.g0 = s.g1 = C.g;
  s.b0 = s.b1 = C.b;
  s.a0 = a0;
  s.a1 = a1;
  s.rot = rot;
  s.cell = cell;
  s.mode = mode;
  s.push = -push;
  v.spawn("alpha", s);
}

/** A small hot core under a pop: the only part that may glow. */
function core(v: VfxPool, x: number, y: number, z: number, size: number, hex: number, push: number): void {
  const s = clearSpec(S);
  s.x = x;
  s.y = y;
  s.z = z;
  s.size0 = size;
  s.size1 = size * 0.4;
  s.life = 0.08;
  C.setHex(hex);
  s.r0 = C.r * 1.25;
  s.g0 = C.g * 1.25;
  s.b0 = C.b * 1.25;
  s.r1 = C.r * 0.6;
  s.g1 = C.g * 0.6;
  s.b1 = C.b * 0.6;
  s.a0 = 0.9;
  s.cell = CELL.SOFT;
  s.push = -push;
  v.spawn("add", s);
}

/**
 * Knock `n` pieces loose along (dx, dz): they fly up, bounce once and lie
 * still a moment (particles.ts MODE_BOUNCE). Fewer on lower graphics.
 */
function pieces(v: VfxPool, n: number, cell: number, x: number, y: number, z: number, dx: number, dz: number, size: number, tints: readonly number[], speed = 1): void {
  const k = Math.max(1, Math.round(n * v.scale()));
  for (let i = 0; i < k; i++) {
    const s = clearSpec(S);
    s.x = x;
    s.y = y;
    s.z = z;
    // Mostly the way the blow went, fanned out to both sides.
    const fan = (i % 2 ? 1 : -1) * (0.5 + v.rand() * 0.9);
    const go = (1.1 + v.rand() * 1.3) * speed;
    s.vx = (dx - dz * fan) * go;
    s.vz = (dz + dx * fan) * go;
    s.vy = (3.1 + v.rand() * 1.8) * speed;
    s.gravity = 15;
    s.drag = 1.1;
    s.life = PIECE_LIFE * (0.8 + v.rand() * 0.35);
    s.size0 = size * (0.85 + v.rand() * 0.4);
    s.size1 = s.size0 * 0.8;
    s.rot = v.rand() * 6.28;
    s.spin = (v.rand() < 0.5 ? -1 : 1) * (9 + v.rand() * 8);
    C.setHex(tints[Math.floor(v.rand() * tints.length)]);
    s.r0 = s.r1 = C.r;
    s.g0 = s.g1 = C.g;
    s.b0 = s.b1 = C.b;
    s.a0 = 1;
    s.a1 = 0.35;
    s.cell = cell;
    s.mode = MODE_BOUNCE;
    s.push = 0.6;
    v.spawn("alpha", s);
  }
}

/** The lobed pop under a blow: a coloured cloud and a light heart opening inside it. */
function burst(v: VfxPool, x: number, y: number, z: number, size: number, life: number, tint: number, heart: number, turn: number, push: number): void {
  quad(v, CELL.POW, x, y, z, size * 0.75, size * 1.4, life, tint, 1, 0.85, turn, push);
  // The light opens until it has nearly eaten the colour, then all of it is gone at once: a pop, not a fade.
  quad(v, CELL.POW, x, y, z, size * 0.4, size * 1.12, life, heart, 1, 0.9, turn + 0.4, push + 0.2);
}

/** A thin bright cut through a pop along the screen angle `a`, with a hair of glow down its middle. */
function slit(v: VfxPool, x: number, y: number, z: number, size: number, life: number, a: number, push: number): void {
  quad(v, CELL.SLASH, x, y, z, size * 1.3, size * 2.05, life, 0xffffff, 1, 0.9, a, push);
  const s = clearSpec(S);
  s.x = x;
  s.y = y;
  s.z = z;
  s.size0 = size * 0.9;
  s.size1 = size * 1.5;
  s.life = life * 0.6;
  s.r0 = 1;
  s.g0 = 0.94;
  s.b0 = 0.8;
  s.r1 = 0.5;
  s.g1 = 0.4;
  s.b1 = 0.25;
  s.a0 = 0.45;
  s.rot = a;
  s.cell = CELL.SLASH;
  s.push = -push - 0.1;
  v.spawn("add", s);
}

/** The shape of a contact at world (x, y, z), hit from the ground direction (dx, dz). */
function pop(b: Battle3D, v: VfxPool, kind: BlowKind, size: number, x: number, y: number, z: number, dx: number, dz: number, tint: number, heart: number): void {
  const push = 1.6;
  const turn = v.rand() * 6.28;
  switch (kind) {
    case "cut": {
      // Along the swing: from the attacker's left shoulder down to the right.
      const a = viewAngle(b, -dz * 0.9, -0.42, dx * 0.9);
      burst(v, x, y, z, size * 0.82, POP_LIFE, tint, heart, turn, push);
      slit(v, x, y, z, size, POP_LIFE * 0.65, a, push + 0.4);
      return;
    }
    case "pierce": {
      const a = viewAngle(b, dx, 0.05, dz);
      burst(v, x, y, z, size * 0.7, POP_LIFE, tint, heart, turn, push);
      slit(v, x, y, z, size * 0.85, POP_LIFE * 0.7, a, push + 0.4);
      return;
    }
    case "claw":
      quad(v, CELL.CLAW, x, y, z, size * 1.0, size * 1.5, POP_LIFE, heart, 1, 0.45, viewAngle(b, -dz * 0.8, -0.6, dx * 0.8), push);
      return;
    case "bite":
      // The teeth close: the quad shrinks as it bites.
      quad(v, CELL.CHOMP, x, y, z, size * 1.6, size * 1.0, POP_LIFE, heart, 1, 0.6, 0, push);
      return;
    case "magic":
      quad(v, CELL.HOOP, x, y, z, size * 0.5, size * 1.6, POP_LIFE * 1.2, tint, 1, 0.1, 0, push);
      quad(v, CELL.SWIRL, x, y, z, size * 1.3, size * 0.8, POP_LIFE * 1.3, heart, 1, 0.2, turn, push + 0.2);
      return;
    default:
      burst(v, x, y, z, size, POP_LIFE, tint, heart, turn, push);
  }
}

/** Where on a body a blow lands: height by what it is (tiles). */
export function contactHeight(e: Pick<Entity, "kind" | "flying" | "radius"> | null): number {
  if (!e) return 1;
  if (e.kind === "princess-tower" || e.kind === "king-tower") return 1.5;
  if (e.kind === "building") return 1;
  return (e.flying ? 1.6 : 0.45) + Math.min(0.9, e.radius) * 1.55;
}

/** The living thing standing on arena (x, y), nearest first (null when it is gone). */
export function whoStands(b: Battle3D, x: number, y: number, reach = 0.5): Entity | null {
  let best: Entity | null = null;
  let d2 = reach * reach;
  for (const e of b.byId.values()) {
    const dx = e.x - x;
    const dy = e.y - y;
    const d = dx * dx + dy * dy;
    if (d <= d2) {
      d2 = d;
      best = e;
    }
  }
  return best;
}

/** A blow of `weight` and `kind` lands on `target`, coming from arena (fromX, fromY). */
export function contact(b: Battle3D, v: VfxPool, kind: BlowKind, weight: BlowWeight, target: Entity | null, tx: number, ty: number, fromX: number, fromY: number): void {
  if (weight === 1 && !admitPop(b, tx, ty, v.now)) return;
  let dx = tx - fromX;
  let dz = ty - fromY;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) dz = 1;
  else {
    dx /= d;
    dz /= d;
  }
  const w = toWorld(tx, ty);
  // On the near side of the body, never past the attacker.
  const back = Math.min(d * 0.45, (target?.radius ?? 0.5) * 0.75);
  const x = w.x - dx * back;
  const z = w.z - dz * back;
  const y = contactHeight(target);
  const size = POP_SIZE[weight];
  if (weight >= 2) core(v, x, y, z, size * 0.5, BLOW_TINT.heart, 1.5);
  pop(b, v, kind, size, x, y, z, dx, dz, BLOW_TINT.pop, BLOW_TINT.heart);
  if (kind !== "bite") pieces(v, POP_PIECES[weight], CELL.SHARD, x, y, z, dx, dz, 0.2 + 0.05 * weight, BLOW_TINT.shards, 0.85 + 0.1 * weight);
  if (weight >= 3) {
    v.emitWorld("hit-dust", w.x, 0, w.z, { radius: weight === 4 ? 1.35 : 1, color: litDust(v) });
    v.emitWorld("hit-hoop", w.x, 0, w.z, { radius: weight === 4 ? 1.7 : 1.25, color: litDust(v) });
  }
  if (weight === 4) v.decal("crack", tx, ty, 1.0, { life: 1.4, grow: 0.08, alpha: 0.6 });
}

const SWEEP = blankSweep();

/** Seconds a swing's head takes along its path, by weight class: a big weapon is slower. */
const SWING_TIME: Record<BlowWeight, number> = { 1: 0.1, 2: 0.12, 3: 0.14, 4: 0.16 };

/** How long before the blow a swing starts, so its head crosses the target as the blow lands. */
export function swingLead(blow: Blow): number {
  return blow.swing === "none" ? 0 : SWING_TIME[blow.weight] * (blow.swing === "spin" ? 0.7 : 0.36);
}

/**
 * The stroke a weapon leaves in the air as `e` strikes along the ground
 * direction (dx, dz) from world (x, z). `late` starts it already half way
 * (a first blow that came with no windup).
 */
export function swing(b: Battle3D, blow: Blow, side: Side, x: number, z: number, dx: number, dz: number, lift: number, late: boolean): void {
  const layer = STATE.get(b)?.ribbons;
  if (!layer || blow.swing === "none") return;
  const s = SWEEP;
  const time = SWING_TIME[blow.weight];
  s.x = x;
  s.y = blow.height + lift;
  s.z = z;
  s.fx = dx;
  s.fz = dz;
  s.reach = blow.reach;
  s.width = blow.width;
  s.time = time;
  s.lag = 0.075 + 0.012 * blow.weight;
  s.skip = late ? time * 0.2 : 0;
  s.core = BLOW_TINT.stroke;
  s.side = fxTeamColor(side);
  s.alpha = 0.96;
  s.push = 1.4;
  s.lanes = blow.kind === "claw" ? 3 : 1;
  s.straight = false;
  // The attacker's right hand side on the ground.
  const rx = -dz;
  const rz = dx;
  switch (blow.swing) {
    case "slice":
      // From high on the left, across the front, to low on the right.
      s.ux = -rx * 0.93;
      s.uy = 0.38;
      s.uz = -rz * 0.93;
      s.a0 = 1.75;
      s.a1 = -1.45;
      break;
    case "chop":
      // From over the right shoulder down to the front.
      s.ux = rx * 0.66;
      s.uy = 0.75;
      s.uz = rz * 0.66;
      s.a0 = 2.0;
      s.a1 = -0.55;
      break;
    case "spin":
      s.ux = -rx;
      s.uy = 0;
      s.uz = -rz;
      s.a0 = Math.PI * 1.25;
      s.a1 = -Math.PI * 0.95;
      s.time = time * 2;
      s.lag = 0.13;
      s.push = 0.35; // the far half passes behind the spinner
      break;
    case "thrust":
      s.straight = true;
      s.a0 = 0.1;
      s.a1 = 1;
      s.lanes = 0;
      s.time = time * 0.8;
      break;
  }
  layer.sweep(s, STATE.get(b) ? (b.fx as VfxPool).now : 0);
}

const FIRE = [0xff9a2e, 0xffc24a] as const;
const ICE = [0xd8f4ff, 0x9fdcfa] as const;
const BONE = [0xf2ead4] as const;

/**
 * A shot arrives at world (x, y, z), flying along (dx, dz): its own kind of
 * hit. `splash` is the battle's splash radius (tiles) for shots that burst.
 */
export function shotImpact(b: Battle3D, v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, dx: number, dz: number, splash: number): void {
  const big = Math.min(1.5, Math.max(0, splash));
  const turn = v.rand() * 6.28;
  switch (style.kind) {
    case "fire":
      burst(v, x, y, z, 1.05 + big * 0.4, 0.2, 0xff8a2a, 0xffe08a, turn, 1.4);
      core(v, x, y, z, 0.7, 0xffc860, 1.6);
      v.emitWorld("shot-flames", x, y * 0.6, z, { radius: 0.85 + big * 0.3 });
      if (big > 0.5) v.emitWorld("hit-hoop", x, 0, z, { radius: big, color: 0xff9a3c });
      pieces(v, 2, CELL.SPARK, x, y, z, dx, dz, 0.24, FIRE);
      return;
    case "frost":
      burst(v, x, y, z, 0.95 + big * 0.2, 0.2, 0x8fd0f4, 0xf4fcff, turn, 1.4);
      quad(v, CELL.SNOW, x, y, z, 0.8, 1.5, 0.26, 0xf4fcff, 1, 0.25, turn, 1.8);
      if (big > 0.5) v.emitWorld("hit-hoop", x, 0, z, { radius: big, color: 0xa8e0fa });
      pieces(v, 3, CELL.SHARD, x, y, z, dx, dz, 0.3, ICE);
      return;
    case "spark":
      burst(v, x, y, z, 0.8, 0.16, 0x4ab8f0, 0xf0fbff, turn, 1.4);
      core(v, x, y, z, 0.55, 0xbfefff, 1.6);
      v.emitWorld("shot-zags", x, y, z);
      return;
    case "magic":
      burst(v, x, y, z, 0.9, 0.18, 0x9a5ae0, 0xf1e4ff, turn, 1.4);
      quad(v, CELL.SWIRL, x, y, z, 1.7, 1.0, 0.26, style.impactColor, 1, 0.3, turn, 1.8);
      v.emitWorld("shot-motes", x, y, z, { color: style.impactColor });
      return;
    case "ball":
      burst(v, x, y, z, 1.35, 0.18, 0xe8a85a, BLOW_TINT.heart, turn, 1.4);
      pieces(v, 2, CELL.SHARD, x, y, z, dx, dz, 0.3, BLOW_TINT.shards);
      v.emitWorld("hit-dust", x, 0, z, { radius: 0.9, color: litDust(v) });
      return;
    case "axe":
      pop(b, v, "cut", 1.3, x, y, z, dx, dz, BLOW_TINT.pop, BLOW_TINT.heart);
      pieces(v, 2, CELL.SHARD, x, y, z, dx, dz, 0.3, BLOW_TINT.shards);
      return;
    case "bone":
      burst(v, x, y, z, 0.7, 0.15, BLOW_TINT.pop, BLOW_TINT.heart, turn, 1.4);
      pieces(v, 1, CELL.BONE, x, y, z, dx, dz, 0.42, BONE);
      return;
    case "wing":
      burst(v, x, y, z, 0.8, 0.16, style.color, style.impactColor, turn, 1.4);
      v.emitWorld("shot-petals", x, y, z, { color: style.color });
      return;
    case "beam":
      burst(v, x, y, z, 0.85, 0.18, 0xf0b840, style.impactColor, turn, 1.4);
      core(v, x, y, z, 0.55, style.impactColor, 1.6);
      return;
    case "bullet":
      burst(v, x, y, z, 0.95, 0.16, 0xffa83a, BLOW_TINT.heart, turn, 1.4);
      pieces(v, 2, CELL.SHARD, x, y, z, dx, dz, 0.26, BLOW_TINT.shards);
      return;
    default:
      // An arrow: a point going in, and a splinter off the shaft.
      burst(v, x, y, z, 0.7, 0.15, style.glow ? style.impactColor : BLOW_TINT.pop, BLOW_TINT.heart, turn, 1.4);
      slit(v, x, y, z, 0.55, 0.13, viewAngle(b, dx, -0.2, dz), 1.8);
      if (style.trail === "embers") v.emitWorld("shot-flames", x, y * 0.6, z, { radius: 0.8 });
      else pieces(v, 1, CELL.SHARD, x, y, z, dx, dz, 0.24, style.glow ? [style.impactColor] : BLOW_TINT.shards);
  }
}

/** A shot leaves the hand, the bow or the barrel at world (x, y, z) toward (dx, dz). */
export function shotFlash(b: Battle3D, v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, dx: number, dz: number): void {
  const a = viewAngle(b, dx, 0, dz);
  switch (style.kind) {
    case "bullet":
    case "ball": {
      const k = style.kind === "ball" ? 1.5 : 1;
      quad(v, CELL.DART, x + dx * 0.35 * k, y, z + dz * 0.35 * k, 0.75 * k, 1.25 * k, 0.1, 0xffa83a, 1, 0.6, a, 1.2);
      quad(v, CELL.DART, x + dx * 0.25 * k, y, z + dz * 0.25 * k, 0.45 * k, 0.75 * k, 0.08, 0xfff0c0, 1, 0.7, a, 1.4);
      core(v, x, y, z, 0.5 * k, 0xffc860, 1.2);
      v.emitWorld("shot-smoke", x + dx * 0.3, y, z + dz * 0.3, { radius: k });
      return;
    }
    case "fire":
    case "frost":
    case "spark":
    case "magic":
    case "beam":
      quad(v, CELL.HOOP, x, y, z, 0.9, 0.3, 0.16, style.impactColor, 0.2, 1, 0, 1.2);
      quad(v, CELL.POW, x, y, z, 0.3, 0.75, 0.13, style.kind === "magic" ? style.impactColor : style.color, 0.95, 0.4, v.rand() * 6, 1.2);
      core(v, x, y, z, 0.45, style.impactColor, 1.3);
      return;
    default:
      // A bowstring's twang, a throw's flick.
      quad(v, CELL.HOOP, x, y, z, 0.25, 0.75, 0.13, BLOW_TINT.heart, 0.85, 0.1, 0, 1.2);
  }
}

const HSL = { h: 0, s: 0, l: 0 };
/**
 * The floor's dust with the light in it (its own hue, warmer and pale): the
 * cloud off a landing or a heavy blow reads as dust thrown up, not as dark
 * clods. Snow throws up pale blue, sand a sandy cream.
 */
export function litDust(v: Pick<VfxPool, "floorColor">): number {
  C.setHex(v.floorColor()).getHSL(HSL, THREE.SRGBColorSpace);
  return C.setHSL(HSL.h, Math.min(0.62, HSL.s * 1.5), 0.82, THREE.SRGBColorSpace).getHex();
}

/** How heavily a troop comes down: 0 one of a swarm, 1 light, 2 solid, 3 heavy. */
export function landingWeight(e: Pick<Entity, "radius">, heavy: boolean): 1 | 2 | 3 {
  return heavy || e.radius >= 0.7 ? 3 : e.radius < 0.45 ? 1 : 2;
}

/** A blow lands ('attack' event of a melee attacker): its shape on the target. */
export function meleeContact(b: Battle3D, v: VfxPool, ev: Extract<BattleEvent, { type: "attack" }>): void {
  const blow = blowOf(ev.cardId);
  contact(b, v, blow.kind, blow.weight, whoStands(b, ev.targetX, ev.targetY), ev.targetX, ev.targetY, ev.x, ev.y);
}

