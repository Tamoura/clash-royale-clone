/**
 * Blows, shots and landings: what a child sees the instant something hits.
 *
 * Every recipe here is a handful of quads in the shared particle pool (no
 * draw call of its own) plus, for a swing, one ribbon (ribbons.ts). The
 * shape says what kind of blow it was: a thin cut, a lobed pop, claw
 * strokes, a nip. The size says how heavy it was. Pieces knocked loose
 * bounce once on the ground; only heavy blows raise dust, and only the
 * heaviest crack the floor for a moment.
 *
 * Kept small on purpose: a pop is over in under 0.2 s, so it hides no
 * living troop, and the glow under it is one small core (art bible 5,
 * bloom contract).
 */
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { BattleEvent, Entity } from "../../../game/battle";
import { blowOf, BLOW_TINT, type Blow } from "../../impactfx";
import { MODE_BOUNCE, clearSpec, type ParticleSpec } from "../../particles";
import type { ProjectileStyle, ShotKind } from "../../projectiles";
import type { Battle3D } from "../../scene3d";
import { ARABIC } from "../../theme";
import { toWorld } from "../common";
import { CELL } from "./atlas";
import type { VfxPool } from "./pool";
import { OPEN, RibbonLayer, type Sweep } from "./ribbons";
import { fxTeamColor } from "./spells";

const S = clearSpec({} as ParticleSpec);
const C = new THREE.Color();
const WHITE = new THREE.Color(0xffffff);
/** Claw marks, a bowstring's twang. */
const CREAM = 0xfff0c8;

/**
 * Contact size (tiles) by weight class 1 to 4: light pops stay small, heavy
 * ones look heavy. Since the bodies tell a blow by themselves (cast/moves.ts)
 * a pop marks the spot and leaves both fighters in sight.
 */
export const POP_SIZE = [0, 0.6, 0.8, 0.96, 1.1] as const;
/** Seconds a pop's biggest shape is on screen: far under a quarter second. */
export const POP_LIFE = 0.16;
/**
 * Seconds between two pops on one body, unless the second blow is a heavier
 * one: under three a second however many fighters are round it, so a swarm's
 * nips never turn into a flicker (each fighter's own stroke still shows).
 */
export const POP_GAP = 0.34;
/** World units pops stand toward the camera: over the bodies they land on. */
const OVER = 1.5;

const RIBBONS = new WeakMap<Battle3D, RibbonLayer>();
/** The last pop on a body: when (pool time), and how heavy. */
const POPPED = new WeakMap<Entity, { at: number; weight: number }>();

/** Build the ribbon layer and hang it on the pool's clock (initFx, once per view). */
export function initHits(b: Battle3D, v: VfxPool): void {
  const ribbons = new RibbonLayer(() => b.camera);
  RIBBONS.set(b, ribbons);
  b.scene.add(ribbons.mesh);
  v.parts.push(ribbons);
}

/** The battle's ribbons (none in tests that draw without them). */
export const ribbonsOf = (b: Battle3D): RibbonLayer | undefined => RIBBONS.get(b);

/** The on-screen angle of a world direction (radians, 0 = right, up = PI / 2). */
export function viewAngle(b: Pick<Battle3D, "camera">, dx: number, dy: number, dz: number): number {
  const e = b.camera?.matrixWorldInverse.elements;
  return e ? Math.atan2(e[1] * dx + e[5] * dy + e[9] * dz, e[0] * dx + e[4] * dy + e[8] * dz) : 0;
}

/** One particle in one colour, `k` times as bright, the rest of its record as given. */
export function one(v: VfxPool, pool: "add" | "alpha", hex: number, k: number, spec: Partial<ParticleSpec>): void {
  const { r, g, b } = C.setHex(hex).multiplyScalar(k);
  v.spawn(pool, Object.assign(clearSpec(S), { r0: r, r1: r, g0: g, g1: g, b0: b, b1: b }, spec));
}

/** One quad of the pool, growing from `size0` to `size1`, solid until it is nearly gone: the shape a blow is made of. */
function quad(v: VfxPool, cell: number, x: number, y: number, z: number, size0: number, size1: number, life: number, hex: number, a1 = 0.85, rot = 0, push = OVER): void {
  one(v, "alpha", hex, 1, { x, y, z, size0, size1, life, a1, rot, cell, push: -push });
}

/** A small hot core: the only part of a hit that may glow. */
function core(v: VfxPool, x: number, y: number, z: number, size: number, hex: number, cell: number = CELL.SOFT, rot = 0, a0 = 0.9): void {
  one(v, "add", hex, 1.2, { x, y, z, size0: size, size1: size * (rot ? 1.6 : 0.4), life: 0.09, a0, rot, cell, push: -OVER - 0.5 });
}

/**
 * Knock `n` pieces loose along (dx, dz): they fly up, bounce once and lie
 * still a moment (particles.ts MODE_BOUNCE). Fewer on lower graphics.
 */
export function pieces(v: VfxPool, n: number, cell: number, x: number, y: number, z: number, dx: number, dz: number, size: number, tints: readonly number[], speed = 1): void {
  for (let i = Math.max(1, Math.round(n * v.scale())); i > 0; i--) {
    // Mostly the way the blow went, fanned out to both sides; from a landing (0, 0), all round.
    const fan = (i % 2 ? 1 : -1) * (0.5 + v.rand() * 0.9);
    const go = (1.1 + v.rand() * 1.3) * speed;
    const round = dx || dz ? 0 : v.rand() * 6.28;
    const hx = round ? Math.cos(round) : dx;
    const hz = round ? Math.sin(round) : dz;
    const s = size * (0.85 + v.rand() * 0.4);
    one(v, "alpha", tints[Math.floor(v.rand() * tints.length)], 1, {
      x, y, z, vx: (hx - hz * fan) * go, vz: (hz + hx * fan) * go, vy: (3.1 + v.rand() * 1.8) * speed, gravity: 15, drag: 1.1,
      life: 0.5 + v.rand() * 0.22, size0: s, size1: s * 0.8, rot: v.rand() * 6.28, spin: fan * 13, a1: 0.35, cell, mode: MODE_BOUNCE, push: 0.6,
    });
  }
}

/** The lobed pop under a blow: a coloured cloud, and a light heart that opens until it has nearly eaten it. Then all of it is gone at once: a pop, not a fade. */
function burst(v: VfxPool, x: number, y: number, z: number, size: number, hex: number, heart: number): void {
  const turn = v.rand() * 6.28;
  quad(v, CELL.POW, x, y, z, size * 0.75, size * 1.4, POP_LIFE, hex, 0.85, turn);
  quad(v, CELL.POW, x, y, z, size * 0.4, size * 1.02, POP_LIFE, heart, 0.9, turn + 0.4, OVER + 0.2);
}

/** A thin bright cut through a pop along the screen angle `a`, with a hair of glow down its middle (never longer than a tile or so: bloom contract). */
function slit(v: VfxPool, x: number, y: number, z: number, size: number, a: number): void {
  quad(v, CELL.SLASH, x, y, z, size * 1.3, size * 2.05, POP_LIFE * 0.66, 0xffffff, 0.9, a, OVER + 0.4);
  core(v, x, y, z, Math.min(1, size * 0.8), 0xffe8b8, CELL.SLASH, a, 0.45);
}

/** Where on a body a blow lands: height by what it is (tiles). */
export function contactHeight(e: Pick<Entity, "kind" | "flying" | "radius"> | null): number {
  if (e?.kind !== "troop") return e && e.kind !== "building" ? 1.5 : 1;
  return (e.flying ? 1.6 : 0.45) + Math.min(0.9, e.radius) * 1.55;
}

/** The living thing standing nearest arena (x, y), within `reach` (null when it is gone). */
export function whoStands(b: Battle3D, x: number, y: number, reach = 0.5): Entity | null {
  let best: Entity | null = null;
  for (const e of b.byId.values()) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > reach) continue;
    reach = d;
    best = e;
  }
  return best;
}

/** `blow` lands on `target` at arena (tx, ty), coming from (fromX, fromY). */
export function contact(b: Battle3D, v: VfxPool, blow: Pick<Blow, "kind" | "weight">, target: Entity | null, tx: number, ty: number, fromX: number, fromY: number): void {
  const { kind, weight } = blow;
  if (target) {
    let last = POPPED.get(target);
    if (!last) POPPED.set(target, (last = { at: -1, weight: 0 }));
    if (Math.abs(v.now - last.at) < POP_GAP && weight <= last.weight) return;
    last.at = v.now;
    last.weight = weight;
  }
  const d = Math.max(1e-3, Math.hypot(tx - fromX, ty - fromY));
  const dx = (tx - fromX) / d;
  const dz = (ty - fromY) / d;
  const w = toWorld(tx, ty);
  // On the near side of the body, never past the attacker. A fighter with his
  // back to us stands in front of what he strikes: there the blow lands
  // higher, on the head that shows over his, so it never looks like his own.
  const m = b.camera?.matrixWorldInverse.elements;
  const away = m ? Math.max(0, -(m[2] * dx + m[10] * dz)) : 0;
  const back = Math.min(d * 0.45, (target?.radius ?? 0.5) * 0.75) * (1 - away);
  // And to the side the weapon comes from (the attacker's right hand): beside the body, so both faces
  // and the swing itself stay in sight.
  const aside = target?.kind === "troop" ? 0.16 + target.radius * 0.8 : 0;
  const x = w.x - dx * back - dz * aside;
  const z = w.z - dz * back + dx * aside;
  const y = contactHeight(target) + (target?.kind === "troop" ? 0.7 : 0.35) * away;
  const size = POP_SIZE[weight];
  v.layered(8);
  // Along the swing: from the attacker's right shoulder down to the left.
  const along = viewAngle(b, dz, -0.4, -dx);
  if (kind === "claw") quad(v, CELL.CLAW, x, y, z, size, size * 1.5, POP_LIFE, CREAM, 0.6, along);
  // The teeth close: the quad shrinks as it bites.
  else if (kind === "bite") quad(v, CELL.CHOMP, x, y, z, size * 1.6, size, POP_LIFE, CREAM);
  else {
    burst(v, x, y, z, size * (kind === "crush" ? 1 : 0.8), BLOW_TINT.pop, BLOW_TINT.heart);
    if (kind !== "crush") slit(v, x, y, z, size * 0.95, kind === "cut" ? along : viewAngle(b, dx, 0, dz));
    if (weight > 1) core(v, x, y, z, size * 0.5, BLOW_TINT.heart);
  }
  if (kind !== "bite") pieces(v, weight, CELL.SHARD, x, y, z, dx, dz, 0.2 + 0.05 * weight, BLOW_TINT.shards, 0.85 + 0.1 * weight);
  if (weight < 3) return;
  const ground = { radius: weight * 0.35, color: v.dustColor() };
  v.emitWorld("hit-dust", w.x, 0, w.z, ground);
  v.emitWorld("hit-hoop", w.x, 0, w.z, ground);
  if (weight > 3) v.decal("crack", tx, ty, 1, { life: 1.4, grow: 0.08, alpha: 0.6 });
}

/** A melee blow lands (its 'attack' event): its shape on whoever stood there. */
export function meleeContact(b: Battle3D, v: VfxPool, ev: Extract<BattleEvent, { type: "attack" }>): void {
  contact(b, v, blowOf(ev.cardId), whoStands(b, ev.targetX, ev.targetY), ev.targetX, ev.targetY, ev.x, ev.y);
}

const SWEEP = {} as Sweep;
/** A swing's own colour: the side's, let far down with white, so it stands off dust, birds and pale stone. */
export const strokeTint = (side: Side): number => C.setHex(fxTeamColor(side)).lerp(WHITE, 0.5).getHex();
/** Seconds a swing's head takes along its path: a big weapon is slower. */
const swingTime = (blow: Blow): number => (0.08 + 0.02 * blow.weight) * (blow.swing === "spin" ? 2 : 1);

/**
 * How the weapon travels: the curve's other axis (toward the attacker's
 * right hand, and up) and its angles from the front, as the figures' own moves
 * go (cast/moves.ts). A slice goes level from far right to far left; a chop from over the right shoulder down
 * across the front (leaned out to the side: straight down the middle the
 * stroke would fold up on itself); a spin right round; a thrust straight
 * out (a0 and a1 are shares of its reach).
 */
const PATHS = {
  slice: [0.97, 0.2, 1.8, -1.6],
  chop: [0.86, 0.55, 1.85, -1],
  spin: [1, 0, 3.9, -3],
  thrust: [0, 0, 0.1, 1],
} as const;

/** How long before the blow a swing starts, so its head crosses the target as the blow lands. */
export const swingLead = (blow: Blow): number => swingTime(blow) * 0.36;

/**
 * The stroke `blow` leaves in the air, struck along the ground direction
 * (dx, dz) from world (x, z), `lift` higher for a flyer. `late` starts it a
 * little way in (a first blow that came with no windup).
 */
export function swing(b: Battle3D, blow: Blow, side: Side, x: number, z: number, dx: number, dz: number, lift: number, late: boolean): void {
  if (blow.swing === "none") return;
  const [right, up, a0, a1] = PATHS[blow.swing];
  const time = swingTime(blow);
  Object.assign(SWEEP, {
    x, y: blow.height + lift, z, fx: dx, fz: dz, ux: -dz * right, uy: up, uz: dx * right, a0, a1, reach: blow.reach, width: blow.width,
    core: strokeTint(side), side: fxTeamColor(side), time, lag: 0.075 + 0.012 * blow.weight, skip: late ? time * 0.2 : 0,
    // A spin's far half passes behind the spinner.
    push: blow.swing === "spin" ? 0.35 : 1.4,
    lanes: blow.swing === "thrust" ? 0 : blow.kind === "claw" ? 3 : ARABIC ? OPEN : 1,
  });
  ribbonsOf(b)?.sweep(SWEEP, (b.fx as VfxPool).now);
}

/** A shot's hit: its pop's size, colour and heart, and the pieces that fly (cell, count, size, colours). */
type Hit = readonly [size: number, hex: number, heart: number, cell: number, n: number, piece: number, tints: readonly number[]];
const { pop: GOLD, heart: WARM, shards: SHARDS } = BLOW_TINT;
export const SHOT_HIT: Readonly<Record<ShotKind, Hit>> = {
  arrow: [0.6, GOLD, WARM, CELL.SHARD, 1, 0.24, SHARDS],
  bullet: [0.75, 0xffa83a, WARM, CELL.SHARD, 2, 0.26, SHARDS],
  ball: [1.0, 0xe8a85a, WARM, CELL.SHARD, 3, 0.3, SHARDS],
  axe: [0.82, GOLD, WARM, CELL.SHARD, 2, 0.3, SHARDS],
  bone: [0.65, GOLD, WARM, CELL.BONE, 1, 0.42, [0xf2ead4]],
  fire: [1.02, 0xff8a2a, 0xffe08a, CELL.SPARK, 2, 0.24, [0xff9a2e, 0xffc24a]],
  frost: [0.9, 0x7cc4f0, 0xdcf1fc, CELL.SHARD, 3, 0.3, [0xd8f4ff, 0x9fdcfa]],
  spark: [0.72, 0x4ab8f0, 0xdaf2fc, CELL.ZAG, 3, 0.55, [0xbdf0ff]],
  magic: [0.8, 0x9a5ae0, 0xf1e4ff, CELL.SPARK, 3, 0.3, [0xb98bff]],
  beam: [0.7, 0xf0b840, WARM, CELL.SPARK, 1, 0.24, [0xffe08a]],
  wing: [0.68, GOLD, WARM, CELL.PETAL, 3, 0.34, SHARDS],
};

/**
 * A shot arrives at world (x, y, z), flying along (dx, dz): its own kind of
 * hit. `splash` is the battle's splash radius (tiles) for shots that burst.
 */
export function shotImpact(b: Battle3D, v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, dx: number, dz: number, splash: number): void {
  const kind = style.kind;
  const [size, hex, heart, cell, n, piece, tints] = SHOT_HIT[kind];
  // A kite, a falcon and a magic arrow burst in their own colours.
  v.layered(8);
  const own = kind === "wing" ? style.color : kind === "arrow" && style.glow ? style.impactColor : 0;
  burst(v, x, y, z, size, own || hex, heart);
  pieces(v, n, cell, x, y, z, dx, dz, piece, own ? [own, style.impactColor] : tints);
  if (kind === "arrow" || kind === "axe") slit(v, x, y, z, size * 0.9, viewAngle(b, kind === "axe" ? -dz : dx, -0.3, kind === "axe" ? dx : dz));
  if (style.glow) core(v, x, y, z, size * 0.5, heart);
  if (splash > 0.5) v.emitWorld("hit-hoop", x, 0, z, { radius: Math.min(1.5, splash), color: hex });
  if (style.flames) v.emitWorld("shot-flames", x, y * 0.6, z, { radius: size * 0.8 });
  if (kind === "ball") v.emitWorld("hit-dust", x, 0, z, { radius: 0.9, color: v.dustColor() });
  if (kind === "frost") quad(v, CELL.SNOW, x, y, z, 0.8, 1.5, 0.26, heart, 0.25, 0, OVER + 0.4);
  if (kind === "magic") quad(v, CELL.HOOP, x, y, z, 1.7, 0.7, 0.22, tints[0], 0.3, 0, OVER + 0.4);
}

/**
 * Light gathers over a caster's raised hand at world (x, y, z), for the
 * `time` its spell takes to come: motes drawn in from both sides, and a soft
 * ball that swells and is flung with the shot. In the shot's own colour.
 */
export function gather(v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, time: number): void {
  const [, hex, heart] = SHOT_HIT[style.kind];
  v.layered(5);
  one(v, "alpha", hex, 1, { x, y, z, size0: 0.25, size1: 1.35, life: time, a0: 0.55, a1: 0.9, cell: CELL.SOFT, push: -OVER });
  one(v, "add", heart, 0.8, { x, y, z, size0: 0.1, size1: 0.6, life: time, a0: 0.7, a1: 0.9, cell: CELL.SOFT, push: -OVER - 0.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i * 1.7 + v.rand()) * 1.57;
    const [dx, dy] = [Math.cos(a), Math.sin(a) * 0.8];
    one(v, "alpha", heart, 1, { x: x + dx, y: y + dy, z, vx: -dx / time, vy: -dy / time, size0: 0.26, size1: 0.12, life: time * 0.95, a0: 0.4, a1: 1, cell: CELL.DROP, push: -OVER - 0.3 });
  }
}

/** A shot leaves the hand, the bow or the barrel at world (x, y, z) toward (dx, dz). */
export function shotFlash(b: Battle3D, v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, dx: number, dz: number): void {
  const { glow, impactColor, kind } = style;
  if (style.muzzleFlash && !glow) {
    // Gunpowder: a tongue of flame out of the barrel, and smoke.
    const k = kind === "ball" ? 1.7 : 1.2;
    quad(v, CELL.FPETAL, x, y, z, k, k * 1.6, 0.1, 0xffffff, 0.7, viewAngle(b, dx, 0, dz) - Math.PI / 2);
    v.emitWorld("shot-smoke", x + dx * 0.3, y, z + dz * 0.3, { radius: k * 0.8 });
  } else {
    // A bowstring's twang, a throw's flick; a caster's hand lights up too.
    quad(v, CELL.HOOP, x, y, z, 0.25, 0.8, 0.13, glow ? impactColor : CREAM, 0.2);
    if (glow) burst(v, x, y, z, 0.45, SHOT_HIT[kind][1], impactColor);
  }
  if (style.muzzleFlash || glow) core(v, x, y, z, 0.45, impactColor);
}
