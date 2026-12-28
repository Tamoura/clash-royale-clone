/**
 * Spell set pieces, built from pooled particles, decals and the spell stage's
 * living ground marks, pools of light and toon blasts (spellStage.ts), the
 * Freeze's ice (iceDome.ts) and the Tornado's funnel (whirl.ts): no meshes or
 * materials are made per cast. Each spell has a build-up, an impact and a
 * settle, and its area's edge is part of its own picture (burnt, frosted,
 * crackling) with a thin line in the caster's team colour at the true radius,
 * so the middle stays clear and troops keep their colours. Every area effect is drawn
 * at the radius the sim actually used: card radii come from getCard(), and
 * the few sim literals (Electro Wizard's landing zap, the Mega Knight slam)
 * are mirrored here and checked against battle.ts by fx.test.ts.
 */
import type { AbilityId } from "../../../game/abilities";
import { RALLY_SECONDS, SALVO_RADIUS } from "../../../game/abilities";
import { ARENA_HEIGHT, ARENA_WIDTH, type Side } from "../../../game/arena";
import { getCard, type CardId } from "../../../game/cards";
import { HOLD, MODE_GROUND, MODE_SEGMENT, clearSpec, makeRng, seedFrom, type ParticleSpec } from "../../particles";
import { arabic, toWorld, viewSide } from "../common";
import { teamColor as teamHex, teamPalette } from "../../teamColors";
import { CELL } from "./atlas";
import type { VfxPool } from "./pool";
import { cometCast } from "./comet";
import { RIBBON_LINGER } from "./presets";
import { ARROW_FLIGHT, ARROW_STAGGER, FIREBALL_FALL, spellLandDelay } from "../../spellTiming";
import { clearBall, type BallSpec, type MarkKind } from "./spellStage";
import { WHIRL_LIFE } from "./whirl";
import { ROOF_PUSH, overKeep, roofHit, towerUnder, towersStruck, type TowerHit } from "./roof";
import * as THREE from "three";

export { ARROW_FLIGHT, FIREBALL_FALL } from "../../spellTiming";
export { ON_TOWER_MARGIN, ROOF_PUSH, ROOF_RING_LIFE, roofHit, towerUnder, towersStruck, type TowerHit } from "./roof";

/** battle.ts deployCard: the Electro Wizard lands with a zap of this radius. */
export const EWIZ_ZAP_RADIUS = 2.5;
/** battle.ts deployCard: the Mega Knight's landing slam radius. */
export const MEGA_SLAM_RADIUS = 3;
/** The falling comet's orange glow stays at the bloom threshold's edge (a halo, not a core). */
export const COMET_GLOW_HDR = 1;
/** The comet's small hot core: the one part over the threshold. */
export const COMET_CORE_HDR = 1.8;
/** Seconds a Mega Knight drop takes to land (matches the spawn hop). */
export const SLAM_LAND = 0.26;

/** What else the sim did on the tick a spell event was raised. */
export interface SpellContext {
  /** A King's Salvo shot (smaller blast than a Fireball card). */
  salvo?: boolean;
  /** The Electro Wizard's landing zap. */
  ewiz?: boolean;
  /** Crown towers near the cast (the ones the spell reaches burst over their roofs). */
  towers?: readonly TowerHit[];
  /** Where the troops it beat were standing (arena tiles). */
  beaten?: readonly { x: number; y: number }[];
  /** Where the caster's own troops in its area are standing. */
  helped?: readonly { x: number; y: number }[];
}

/**
 * Spell hits keep at least this share of their pieces on every graphics
 * level (the lowest two cut particles to a half and a third).
 */
export const SPELL_MIN_PARTICLES = 0.75;

/** The colour a spell's flash and shock ring take over a roof. */
export function roofTint(cardId: CardId): number {
  switch (cardId) {
    case "zap":
      return ZAP_FLASH;
    case "arrows":
      return 0xffe7b0;
    case "tornado":
      return 0xc9d4e2;
    case "skeleton-barrel":
      return 0xd9a868;
    case "comet":
      return 0xff8a3c;
    default:
      return 0xffd08a; // a light warm ring that stands out from the flames
  }
}

/** The radius (tiles) the sim applied for this spell event. */
export function spellRadius(cardId: CardId, ctx: SpellContext = {}): number {
  if (cardId === "fireball" && ctx.salvo) return SALVO_RADIUS;
  if (cardId === "zap" && ctx.ewiz) return EWIZ_ZAP_RADIUS;
  if (cardId === "mega-knight") return MEGA_SLAM_RADIUS;
  const card = getCard(cardId);
  return card.kind === "spell" && card.radius > 0 ? card.radius : 1.5;
}

const S = clearSpec({} as ParticleSpec);
const TMP = new THREE.Color();
const DUST = new THREE.Color();

function color(s: ParticleSpec, c0: number, h0: number, a0: number, c1: number, h1: number, a1: number): void {
  TMP.setHex(c0);
  s.r0 = TMP.r * h0;
  s.g0 = TMP.g * h0;
  s.b0 = TMP.b * h0;
  s.a0 = a0;
  TMP.setHex(c1);
  s.r1 = TMP.r * h1;
  s.g1 = TMP.g * h1;
  s.b1 = TMP.b * h1;
  s.a1 = a1;
}

/**
 * The team colour an effect wears for `side` (a sim side), relative to the
 * viewer like every other team cue, in the player's palette.
 */
export function fxTeamColor(side: Side): number {
  return teamHex(side === viewSide ? "player" : "enemy", "main", teamPalette());
}

/**
 * A spell's area on the ground: its own living mark, with a thin line in the
 * caster's team colour along the exact radius the sim applied. Lasting spells
 * keep that line for their life.
 */
export function areaMark(v: VfxPool, kind: MarkKind, x: number, y: number, r: number, side: Side | undefined, o: { life: number; delay?: number; teamLife?: number; color?: number }): void {
  v.mark(kind, x, y, r, { ...o, team: side ? fxTeamColor(side) : undefined });
}

const BALL = clearBall({} as BallSpec);

/** How a toon blast is thrown (blast). */
export interface BlastLook {
  delay?: number;
  /** World units toward the camera (over a roof). */
  push?: number;
  /** 1 a fire's, 0 plain dust or smoke. */
  heat?: number;
  /** The smoke's (or dust's) colour. */
  color?: number;
  /** How much taller than wide it goes up. */
  tall?: number;
  /** Seconds the longest ball lives. */
  life?: number;
}

/** Soot: a soft ash-brown in Classic, a warm umber in the Golden Age. */
export const FIRE_SOOT = arabic ? 0x9a7450 : 0x86746a;
/** A fire's smoke over this arena: soot in the air's own dust, so it belongs with every other cloud. */
export function fireSmoke(v: Pick<VfxPool, "dustColor">): number {
  return TMP.setHex(FIRE_SOOT).lerp(DUST.setHex(v.dustColor()), 0.35).getHex();
}

/**
 * A rolling toon blast about `size` world units in radius: a low skirt of
 * balls rolling outward, hotter ones bursting up from the middle. It opens in
 * a tenth of a second, and a third of the way through its life it is already
 * being eaten away, so nothing under it is hidden for long.
 */
export function blast(v: VfxPool, wx: number, wy: number, wz: number, size: number, o: BlastLook = {}): void {
  const heat = o.heat ?? 1;
  const life = o.life ?? 0.54;
  const tall = o.tall ?? 1;
  const smoke = o.color ?? fireSmoke(v);
  const put = (a: number, d: number, up: number, out: number, rise: number, s0: number, s1: number, h: number, l: number, wait: number): void => {
    const b = clearBall(BALL);
    b.x = wx + Math.cos(a) * d;
    b.y = wy + up;
    b.z = wz + Math.sin(a) * d;
    b.vx = Math.cos(a) * out;
    b.vz = Math.sin(a) * out;
    b.vy = rise;
    b.drag = 9;
    b.delay = (o.delay ?? 0) + wait;
    b.life = l * life;
    b.size0 = s0;
    b.size1 = s1;
    b.heat = h * heat;
    b.color = smoke;
    b.push = o.push ?? s1 * 0.85;
    v.stage.ball(b);
  };
  const n = Math.max(5, Math.round(8 * v.scale()));
  const a0 = v.rand() * 6;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (v.rand() - 0.5) * 0.5) / n) * Math.PI * 2;
    const k = 0.8 + v.rand() * 0.4;
    put(a, size * 0.22, size * 0.2, size * 5.8 * k, size * (0.9 + v.rand() * 1.4) * tall, size * 0.2, size * 0.5 * k, 0.72, 0.75 + v.rand() * 0.25, v.rand() * 0.03);
  }
  const m = Math.max(2, Math.round(3 * v.scale()));
  for (let i = 0; i < m; i++) {
    const a = a0 + (i / m) * Math.PI * 2;
    put(a, size * 0.12, size * 0.35, size * 1.7, size * (3.6 + v.rand() * 1.8) * tall, size * 0.4, size * (0.72 + v.rand() * 0.14), 1, 0.68 + v.rand() * 0.15, 0.01);
  }
  put(0, 0, size * 0.4, 0, size * 6.4 * tall, size * 0.3, size * 0.56, 0.95, 0.95, 0.02);
}

/**
 * A low skirt of dust rolling out from `r0` to about `r1` (tiles): under a
 * comet, a barrel, a sky slam, a digger and a falling tower alike. `push` 0
 * keeps it at its own depth, behind whoever stands in front.
 */
export function dustSkirt(v: VfxPool, wx: number, wz: number, r0: number, r1: number, delay = 0, count = 11, push = 0.8): void {
  const n = Math.max(5, Math.round(count * v.scale()));
  const a0 = v.rand() * 6;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (v.rand() - 0.5) * 0.6) / n) * Math.PI * 2;
    const b = clearBall(BALL);
    b.x = wx + Math.cos(a) * r0;
    b.z = wz + Math.sin(a) * r0;
    b.y = 0.2;
    b.drag = 4;
    b.vx = Math.cos(a) * (r1 - r0) * 4 * (0.85 + v.rand() * 0.3);
    b.vz = Math.sin(a) * (r1 - r0) * 4 * (0.85 + v.rand() * 0.3);
    b.vy = 0.5 + v.rand() * 0.6;
    b.delay = delay + v.rand() * 0.04;
    b.life = 0.42 + v.rand() * 0.25;
    b.size0 = 0.16;
    b.size1 = 0.3 + v.rand() * 0.24 + (r1 - r0) * 0.05;
    b.color = v.dustColor();
    b.push = b.size1 * push;
    v.stage.ball(b);
  }
}

/** Where the fireball's fall starts (world units up). */
export const FIREBALL_TOP = 6.5;

/**
 * Fireball: a comet falls (a hot core above the bloom threshold inside a
 * pinwheel of three toon flame petals, shedding balls of fire that run
 * together into one tail), then a rolling toon blast bursts, a shock ring races over the
 * ground to the true edge and leaves it glowing, embers fly, and a burnt
 * stain cools. The fire lights the ground and the troops round it.
 */
export function fireball(v: VfxPool, x: number, y: number, r: number, side: Side, on: TowerHit | null = null): void {
  const w = toWorld(x, y);
  const k = r / 2.5; // a Salvo shot is a smaller blast
  // On a tower the comet lands on its roof, and the flames, embers and
  // chips burst there, in front of its turrets (the billows and the scorch
  // stay round its foot, where they always were).
  const up = on ? on.deck + 0.15 : 0;
  const push = on ? ROOF_PUSH : undefined;
  const ey = up + 0.35;
  // A short fall (FIREBALL_FALL) from a little lower and nearer than it
  // was, so the comet still reads as it streaks in and bursts with the hit.
  const sx = w.x + 1.2 * k;
  const sy = FIREBALL_TOP;
  // From the far side for whoever is watching: the guest's screen is turned round.
  const sz = w.z - 3.2 * k * (viewSide === "player" ? 1 : -1);
  const vx = (w.x - sx) / FIREBALL_FALL;
  const vy = (ey - sy) / FIREBALL_FALL;
  const vz = (w.z - sz) / FIREBALL_FALL;
  const comet = (pool: "add" | "alpha", cell: number, size: number, c: number, h: number, rot: number, spin: number, push: number): void => {
    const s = clearSpec(S);
    s.x = sx;
    s.y = sy;
    s.z = sz;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.life = FIREBALL_FALL;
    s.size0 = size;
    s.size1 = size * 0.92;
    s.rot = rot;
    s.spin = spin;
    color(s, c, h, 1, c, h, 1);
    s.cell = cell;
    s.push = push;
    v.spawn(pool, s);
  };
  // Three petals, 120 degrees apart, spinning; an orange glow under the
  // bloom threshold and a small hot core in front of them, so the petals
  // read round the core instead of under a white bloom star.
  const r0 = v.rand() * 6;
  for (let i = 0; i < 3; i++) comet("alpha", CELL.FPETAL, 1.25 * k + 0.45, 0xffffff, 1, r0 + (i * Math.PI * 2) / 3, 9, 0.8);
  comet("add", CELL.SOFT, 0.7 * k + 0.2, 0xff9a3c, COMET_GLOW_HDR, 0, 0, 1.4);
  comet("add", CELL.EMBER, 0.4 * k + 0.14, 0xffd27a, COMET_CORE_HDR, 0, 0, 1.6);
  // A few embers along it.
  for (let i = 0; i < 4; i++) {
    const f = (i + 0.5) / 4;
    const s = clearSpec(S);
    s.x = sx + (w.x - sx) * f;
    s.y = sy + (ey - sy) * f;
    s.z = sz + (w.z - sz) * f;
    s.vx = (v.rand() - 0.5) * 0.6;
    s.vy = 0.3 + v.rand() * 0.5;
    s.vz = (v.rand() - 0.5) * 0.6;
    s.drag = 1.5;
    s.delay = f * FIREBALL_FALL;
    s.life = Math.min(0.4, (1 - f) * FIREBALL_FALL + RIBBON_LINGER);
    s.size0 = 0.24 * k + 0.08;
    s.size1 = 0.04;
    color(s, 0xffc061, 1.8, 1, 0xff3d00, 1, 0);
    s.cell = CELL.EMBER;
    v.spawn("add", s);
  }
  // Balls of fire torn off along the fall, close enough to overlap: one tail of flame.
  const tail = Math.max(8, Math.round(11 * v.scale()));
  const smoke = fireSmoke(v);
  for (let i = 0; i < tail; i++) {
    const f = 0.12 + (i / tail) * 0.86;
    const b = clearBall(BALL);
    b.x = sx + (w.x - sx) * f;
    b.y = sy + (ey - sy) * f;
    b.z = sz + (w.z - sz) * f;
    b.vy = 0.8;
    b.delay = f * FIREBALL_FALL;
    b.life = 0.15 + 0.08 * f;
    b.size0 = (0.2 + 0.26 * f) * k;
    b.size1 = (0.34 + 0.32 * f) * k;
    b.heat = 0.95;
    b.color = smoke;
    b.push = on ? ROOF_PUSH : 0.6;
    v.stage.ball(b);
  }
  // Impact.
  const d = FIREBALL_FALL;
  areaMark(v, "burn", x, y, r, side, { life: 1.7, delay: d });
  v.stage.light(w.x, up + 0.1, w.z, r * 2, 0xff8a30, 0.95, 0.6, d);
  blast(v, w.x, up + 0.1, w.z, on ? Math.min(r * 0.62, 1.35) : r * 0.66, { delay: d, push: on ? ROOF_PUSH + 0.6 : undefined });
  // Small flames linger: over the roof it struck, or here and there on the burnt ground.
  for (let i = 0; i < 6; i++) {
    const a = v.rand() * 6.28;
    const q = on ? 0.4 : r * (0.3 + 0.55 * v.rand());
    v.emitWorld("flame-lick", w.x + Math.cos(a) * q, up, w.z + Math.sin(a) * q, { delay: d + 0.24 + i * 0.15, radius: on ? 1.5 : 1.25, count: 2, push });
  }
  v.emitWorld("debris", w.x, up, w.z, { delay: d, radius: Math.max(0.45, k * 0.7), color: 0x6b5a48, count: 7, push });
  v.emitWorld("fire-core", w.x, up, w.z, { delay: d, radius: Math.max(0.6, k), push });
  v.emitWorld("embers", w.x, up, w.z, { delay: d, radius: Math.max(0.6, k * 1.15), count: 18, push });
  v.decal("scorch", x, y, r * 0.9, { delay: d, life: 7 });
  v.shake(k >= 0.9 ? 0.45 : 0.22, d);
}

/** How high a zap bolt starts over what it strikes: low, so the strike reads inside its ring on screen. */
export const ZAP_TOP = 5.2;
/** The zap bolt's three tones, painted one over the other: a dark blue edge, an electric body and a pale core (never pure white). */
export const ZAP_INK = 0x17206e;
export const ZAP_BODY = 0x2f86ff;
export const ZAP_CORE = 0xc4ecff;
/** The bolt's whole width in CSS px at the top, edge to edge (it was a 9 px thin line, then a soft smear). */
export const ZAP_WIDTH_PX = 17;
/** Seconds a bolt's main path stays lit (it was 0.24), and its forks (0.18). */
export const ZAP_LIFE = 0.34;
export const ZAP_FORK_LIFE = 0.26;
/**
 * The short flash a Zap leaves on the ground (or a roof): a blue-white
 * wash laid over it (normal blending, so it tints a pale floor or a white
 * dome blue instead of adding up to white), under the bloom threshold.
 */
export const ZAP_FLASH = 0xa9dcff;
export const ZAP_FLASH_ALPHA = 0.34;
export const ZAP_FLASH_LIFE = 0.16;
/**
 * The Zap's full-screen flash: two rendered frames at this lift. Well under
 * the flash cap (it was 0.22, which washed the bolt itself out): the blue
 * light on the ground carries the strike now.
 */
export const ZAP_SCREEN_FLASH = 0.09;
export const ZAP_SCREEN_FLASH_FRAMES = 2;
/**
 * Seconds a Zap's light over a crown tower's roof (its flat flash, its
 * sparks, the roof hit's flash and ring) waits: past the two-frame screen
 * flash at 30 fps or faster, so the two never add up to a white spark on a
 * pale roof or a white dome. The bolts still strike at once.
 */
export const ZAP_ROOF_DELAY = 0.07;
/** The bolt's edge: how solid it is. */
export const ZAP_INK_ALPHA = 0.9;

/** The bolts' segments while one is being drawn: ends, width share, seconds lit. */
const SEGS: number[] = [];

/**
 * One jagged lightning path from the sky to (gx, gz), plus forks, kept
 * within `r` of the spell's centre (cx, cz) so no stroke strays past the ring.
 */
function bolt(
  v: VfxPool,
  rnd: () => number,
  gx: number,
  gz: number,
  width: number,
  delay: number,
  cx: number,
  cz: number,
  r: number,
  roofs: readonly { wx: number; wz: number; t: TowerHit }[] = [],
): void {
  const SEG = 7;
  let forks = width > 0.4 ? 3 : 1; // the main stroke branches, the side ones hardly
  const inside = (p: { x: number; z: number }): void => {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    const max = r * 0.9;
    if (d > max) {
      p.x = cx + (dx / d) * max;
      p.z = cz + (dz / d) * max;
    }
  };
  const P = { x: gx + (rnd() - 0.5) * 0.8, z: gz + (rnd() - 0.5) * 0.8 };
  inside(P);
  // A bolt that strikes over a tower's keep strikes its roof, not the hidden floor.
  let base = 0;
  let push = -0.9; // a step in front of the troop it strikes
  let roof = false;
  for (const k of roofs) {
    if (Math.hypot(gx - k.wx, gz - k.wz) <= k.t.reach) {
      base = k.t.deck;
      push = -ROOF_PUSH;
      roof = true;
    }
  }
  const top = base + ZAP_TOP;
  let px = P.x;
  let pz = P.z;
  let py = top;
  SEGS.length = 0;
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, wMul: number, life: number): void => {
    SEGS.push(ax, ay, az, bx, by, bz, wMul, life);
  };
  for (let i = 1; i <= SEG; i++) {
    const f = i === SEG ? 1 : (i + (rnd() - 0.5) * 0.6) / SEG; // uneven steps: lightning, not a spring
    // Wander narrows toward the strike point so every bolt lands true.
    const wander = 0.85 * (1 - f * 0.65);
    const zig = (i % 2 ? 1 : -1) * wander * (0.2 + rnd() * 0.85);
    const N = {
      x: i === SEG ? gx : px + (gx - px) / (SEG - i + 1) + zig,
      z: i === SEG ? gz : pz + (gz - pz) / (SEG - i + 1) + (rnd() - 0.5) * wander,
    };
    inside(N);
    const ny = base + ZAP_TOP * (1 - f);
    // Thin where it leaves the sky, whole from its third stretch, a little slimmer again at the ground.
    seg(px, py, pz, N.x, ny, N.z, i < 3 ? 0.35 + i * 0.22 : 1 - ((i - 3) / SEG) * 0.3, ZAP_LIFE);
    // Forks: short branches that die in the air, inside the ring.
    if (i > 1 && i < SEG && forks > 0 && rnd() < 0.5) {
      forks--;
      const B = { x: N.x, z: N.z };
      let by = ny;
      const dir = rnd() < 0.5 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const F = { x: B.x + dir * (0.28 + rnd() * 0.36), z: B.z + (rnd() - 0.5) * 0.5 };
        inside(F);
        const fy = by - (0.3 + rnd() * 0.3);
        seg(B.x, by, B.z, F.x, Math.max(base, fy), F.z, 0.62 - j * 0.14, ZAP_FORK_LIFE);
        B.x = F.x;
        B.z = F.z;
        by = fy;
      }
    }
    px = N.x;
    py = ny;
    pz = N.z;
  }
  // Three passes, so the pale core runs unbroken through every joint: the dark
  // edge, the electric body, the core. Each stroke thins to a hair as it dies
  // (it stays crisp instead of fading to a smear); a soft blue halo lies under it.
  v.layered((SEGS.length / 8) * 3);
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < SEGS.length; i += 8) {
      const t = clearSpec(S);
      t.x = (SEGS[i] + SEGS[i + 3]) / 2;
      t.y = (SEGS[i + 1] + SEGS[i + 4]) / 2;
      t.z = (SEGS[i + 2] + SEGS[i + 5]) / 2;
      t.vx = SEGS[i + 3] - SEGS[i];
      t.vy = SEGS[i + 4] - SEGS[i + 1];
      t.vz = SEGS[i + 5] - SEGS[i + 2];
      t.mode = MODE_SEGMENT;
      t.life = SEGS[i + 7];
      t.delay = delay;
      t.push = push;
      t.cell = pass === 0 ? CELL.SOFT : CELL.WIRE;
      t.size0 = width * SEGS[i + 6] * (pass === 0 ? 3.4 : pass === 1 ? 1 : pass === 2 ? 0.66 : 0.3);
      t.size1 = t.size0 * (pass === 0 ? 0.8 : 0.4);
      if (pass === 0) color(t, 0x2f8dff, 0.3, 0.2, 0x2f8dff, 0.2, 0);
      else if (pass === 1) color(t, ZAP_INK, 1, ZAP_INK_ALPHA, ZAP_INK, 1, 0.6);
      else if (pass === 2) color(t, ZAP_BODY, 1, 1, ZAP_BODY, 1, 0.8);
      else color(t, ZAP_CORE, 1, 1, ZAP_CORE, 0.9, 1);
      v.spawn(pass === 0 ? "add" : "alpha", t);
    }
  }
  // A blue glow where it lands (under the threshold: a halo, not a core);
  // on a roof it waits out the screen flash, like the roof's own flash.
  const s = clearSpec(S);
  s.x = gx;
  s.y = base + 0.25;
  s.z = gz;
  s.life = 0.24;
  s.delay = roof ? Math.max(delay, ZAP_ROOF_DELAY) : delay;
  s.size0 = 0.95;
  s.size1 = 0.5;
  s.cell = CELL.SOFT;
  s.push = roof ? push : 1.5;
  color(s, 0x7fd0ff, 0.6, 0.8, 0x4f9aff, 0.5, 0);
  v.spawn("add", s);
}

/**
 * A Zap's short blue-white flash, flat on the ground (or a roof, nudged in
 * front of the tower), gone in ZAP_FLASH_LIFE.
 */
export function zapFlash(v: VfxPool, wx: number, wy: number, wz: number, r: number, push = 0, delay = 0): void {
  const s = clearSpec(S);
  s.x = wx;
  s.y = wy + 0.08;
  s.z = wz;
  s.mode = MODE_GROUND;
  s.life = ZAP_FLASH_LIFE;
  s.delay = delay;
  s.size0 = r * 1.7;
  s.size1 = r * 2.1;
  s.cell = CELL.SOFT;
  s.push = push > 0 ? -push : 0;
  color(s, ZAP_FLASH, 1, ZAP_FLASH_ALPHA, ZAP_FLASH, 1, 0);
  v.spawn("alpha", s);
}

/**
 * Zap: two or three crisp forked bolts (inked ribbons ZAP_WIDTH_PX wide,
 * shaped by a seed from the cast point) that thin out over ZAP_LIFE, sparks
 * crawling over the ground out to a crackling edge at the true radius, blue
 * light on everything near, spark beads and a faint two-frame screen flash
 * (skipped under reduced motion). Over a tower the bolts strike its roof and
 * the light falls there.
 */
export function zap(v: VfxPool, x: number, y: number, r: number, side: Side, ctx: SpellContext = {}): void {
  const w = toWorld(x, y);
  const rnd = makeRng(seedFrom(x, y));
  const roofs = towersStruck(ctx, x, y, r).map((t) => {
    const tw = toWorld(t.x, t.y);
    return { wx: tw.x, wz: tw.z, t };
  });
  const width = Math.max(0.32, ZAP_WIDTH_PX * v.worldPerPixel());
  const main = (delay: number, w1: number): void => bolt(v, makeRng(seedFrom(y, x)), w.x, w.z, w1, delay, w.x, w.z, r, roofs);
  const a = rnd() * Math.PI * 2;
  const d = r * (0.5 + rnd() * 0.2);
  bolt(v, rnd, w.x + Math.cos(a) * d, w.z + Math.sin(a) * d, width * 0.55, 0.05, w.x, w.z, r, roofs);
  main(0, width);
  // It strikes twice down the same path (two beats in a third of a second, never a flicker).
  main(0.15, width * 0.8);
  const on = towerUnder(ctx, x, y);
  zapFlash(v, w.x, 0, w.z, r);
  // Over a roof, its flash and sparks wait out the screen flash (ZAP_ROOF_DELAY).
  if (on) zapFlash(v, toWorld(on.x, on.y).x, on.deck, toWorld(on.x, on.y).z, Math.min(r, on.radius * 1.2), ROOF_PUSH, ZAP_ROOF_DELAY);
  areaMark(v, "zap", x, y, r, side, { life: 0.75 });
  v.stage.light(w.x, on ? on.deck : 0.1, w.z, r * 2.1, 0x3f86ff, 0.95, 0.42, on ? ZAP_ROOF_DELAY : 0);
  v.emitWorld("zap-sparks", w.x, on ? on.deck : 0, w.z, { radius: r / 2, push: on ? ROOF_PUSH : undefined, delay: on ? ZAP_ROOF_DELAY : 0 });
  v.decal("crack", x, y, r * 0.55, { life: 3.5, alpha: 0.7 });
  v.flash(ZAP_SCREEN_FLASH, ZAP_SCREEN_FLASH_FRAMES);
  v.shake(0.15);
}

/** Seconds before the end the thaw's drops fall. */
const THAW = 0.75;

/**
 * Freeze: cold light, then faceted ice shoots up from the middle outward to a
 * broken ring at the true edge, frost plates spread over the ground under it,
 * chips fly and glints wander over the ice; at the end it sinks away in a
 * fall of small drops. No cloud: the frozen troops stay in plain view.
 */
export function freeze(v: VfxPool, x: number, y: number, r: number, side: Side, seconds: number): void {
  const w = toWorld(x, y);
  v.dome(x, y, r, seconds);
  areaMark(v, "frost", x, y, r, side, { life: seconds + 0.5, teamLife: seconds + 0.3 });
  v.stage.light(w.x, 0.3, w.z, r * 1.7, 0x5ab4ff, 0.6, 0.7);
  v.emitWorld("snow", w.x, 0, w.z, { radius: r, count: 12 });
  v.emitWorld("ice-chips", w.x, 0, w.z, { radius: r });
  v.emitWorld("thaw-drops", w.x, 0, w.z, { radius: r, delay: Math.max(0.5, seconds - THAW) });
  // Glints popping on the crystals of the ring.
  for (let i = 0; i < Math.round(12 * v.scale()); i++) {
    const a = v.rand() * Math.PI * 2;
    const s = clearSpec(S);
    s.x = w.x + Math.cos(a) * r * 0.95;
    s.y = 0.3 + v.rand() * 0.6;
    s.z = w.z + Math.sin(a) * r * 0.95;
    s.delay = 0.3 + v.rand() * (seconds - 1);
    s.life = 0.4;
    s.size0 = 0.5;
    s.size1 = 0.1;
    s.spin = 3;
    s.cell = CELL.GLINT;
    s.push = 1.5;
    color(s, 0xeefaff, 1.5, 1, 0xbdf3ff, 1, 0);
    v.spawn("add", s);
  }
}

/** How long a landed arrow stands in the ground, at least and at most (they go one by one). */
export const ARROW_STANDS: readonly [number, number] = [0.75, 1.25];
/** No arrow is left standing this near a troop the volley beat (tiles). */
export const ARROW_CLEAR = 0.8;
/** An arrow of the volley, tip to feathers (tiles). */
export const ARROW_SIZE = 1.02;
/** Where an arrow of the volley starts, from where it lands: aside, up, and toward its caster (tiles). */
export const ARROW_SLANT: readonly [number, number, number] = [2.4, 8, 1.2];

/**
 * Arrows: a volley of fletched arrows (an inked arrow sprite turned along
 * its flight, a pale streak behind it) plunging in from the caster's side of
 * the arena and pattering over the radius, each with a small ring and a kick
 * of dust; then they stand in the ground a moment, so a child sees what fell,
 * at their own depth (whoever stands before one hides it) and never on or by
 * someone the volley beat.
 * The volley is short (ARROW_FLIGHT, all of it gone in ARROW_STAGGER steps):
 * it lands with the hit, so it starts close and high and dives steeply, every
 * arrow on the same slant.
 */
export function arrows(v: VfxPool, x: number, y: number, r: number, side: Side, ctx: SpellContext = {}): void {
  const w = toWorld(x, y);
  const struck = towersStruck(ctx, x, y, r);
  areaMark(v, "rain", x, y, r, side, { life: 0.95, delay: spellLandDelay("arrows"), color: v.floorColor() });
  // World +z is the player's half; the volley flies in from the caster's side.
  const dir = side === "player" ? 1 : -1;
  const n = Math.max(9, Math.round(22 * v.scale()));
  for (let i = 0; i < n; i++) {
    // Spread evenly (a golden-angle spiral, jittered), so the whole area is seen to be hit.
    const a = i * 2.39996 + v.rand() * 0.7;
    const rr = Math.sqrt((i + 0.35 + v.rand() * 0.3) / n) * r * 0.92;
    const tx = w.x + Math.cos(a) * rr;
    const tz = w.z + Math.sin(a) * rr;
    // All on one slant, from high up and a little toward the caster: side by
    // side they read as one volley, and on screen they come down (a flatter
    // flight from that side hardly moved, seen from above).
    const sx = tx + dir * ARROW_SLANT[0];
    const sz = tz + dir * ARROW_SLANT[2];
    const sy = ARROW_SLANT[1] + (i % 3) * 0.6;
    const T = ARROW_FLIGHT * (0.92 + v.rand() * 0.16);
    const delay = i * ARROW_STAGGER;
    // An arrow over a tower's keep stops on its roof (the roof hit shows it).
    const roof = struck.find((t) => overKeep(t, tx + ARENA_WIDTH / 2, tz + ARENA_HEIGHT / 2));
    const ty = roof ? roof.deck + 0.05 : 0.05;
    const push = roof ? -ROOF_PUSH : 0.3;
    const y0 = sy + (roof ? roof.deck : 0);
    const vx = (tx - sx) / T;
    const vz = (tz - sz) / T;
    const vy = (ty - y0) / T;
    v.layered(3);
    for (const streak of [true, false]) {
      const s = clearSpec(S);
      s.x = sx;
      s.y = y0;
      s.z = sz;
      s.vx = vx;
      s.vz = vz;
      s.vy = vy;
      s.delay = delay;
      s.life = T;
      s.cell = streak ? CELL.DART : CELL.ARROW;
      s.size0 = s.size1 = streak ? 0.3 : ARROW_SIZE;
      // A token stretch turns the arrow along its flight without smearing it; the streak trails a tile or two.
      s.stretch = streak ? 0.16 : 0.004;
      s.push = push;
      color(s, 0xffffff, 1, streak ? 0.75 : 1, 0xffffff, 1, streak ? 0.75 : 1);
      v.spawn("alpha", s);
    }
    if (!roof) v.emitWorld("dust-kick", tx, 0, tz, { delay: delay + T });
    const ax = tx + ARENA_WIDTH / 2;
    const ay = tz + ARENA_HEIGHT / 2;
    if (ctx.beaten?.some((e) => Math.hypot(e.x - ax, e.y - ay) < ARROW_CLEAR)) continue;
    // Stuck in the ground (or the roof), feathers up the way it came.
    const len = Math.hypot(vx, vy, vz);
    const seg = ARROW_SIZE * 0.95;
    const s = clearSpec(S);
    s.vx = (vx / len) * seg;
    s.vy = (vy / len) * seg;
    s.vz = (vz / len) * seg;
    s.x = tx - s.vx * 0.72;
    s.y = ty - s.vy * 0.72;
    s.z = tz - s.vz * 0.72;
    s.mode = MODE_SEGMENT;
    s.delay = delay + T;
    s.life = ARROW_STANDS[0] + v.rand() * (ARROW_STANDS[1] - ARROW_STANDS[0]);
    s.cell = CELL.ARROW;
    s.size0 = s.size1 = ARROW_SIZE;
    s.push = roof ? push : 0;
    color(s, 0xffffff, 1, 1, 0xffffff, 1, HOLD);
    v.spawn("alpha", s);
  }
}

/** Hearts a Heal shows at most: one over each troop it helps (none helped: three over the ground). */
export const HEAL_HEARTS = 6;

/** Heal: ripples of green light run out, leaves (petals in the Golden Age) drift to the edge and a small heart floats up from each troop it helps. */
export function heal(v: VfxPool, x: number, y: number, r: number, side?: Side, helped: readonly { x: number; y: number }[] = []): void {
  const w = toWorld(x, y);
  areaMark(v, "heal", x, y, r, side, { life: 2.6, teamLife: 2.2 });
  v.stage.light(w.x, 0.3, w.z, r * 1.6, 0x58e07a, 0.5, 2.2, 0, 0.25, 1.4);
  if (!helped.length) v.emitWorld("heal-plus", w.x, 0.4, w.z, { radius: r * 0.6 });
  for (let i = 0; i < Math.min(HEAL_HEARTS, helped.length); i++) {
    const at = toWorld(helped[i].x, helped[i].y);
    v.emitWorld("heal-plus", at.x + 0.55, 1.6, at.z, { radius: 0.2, count: 1, delay: i * 0.12 });
  }
  v.emitWorld("mote", w.x, 0, w.z, { radius: r, color: arabic ? 0xffd97a : 0xc8ff8a });
}

/** Rage: a living ring of licking light for the zone's life, warm light on the troops in it, and embers rising in slow waves. */
export function rage(v: VfxPool, x: number, y: number, r: number, seconds: number, side?: Side): void {
  const w = toWorld(x, y);
  const hue = RAGE_HUE;
  areaMark(v, "rage", x, y, r, side, { life: seconds + 0.3, teamLife: seconds + 0.3 });
  v.stage.light(w.x, 0.3, w.z, r * 1.7, hue, 0.8, 0.6);
  v.stage.light(w.x, 0.3, w.z, r * 1.35, hue, 0.18, seconds, 0, 0.4, 0.6);
  v.emitWorld("ring", w.x, 0, w.z, { radius: r, color: hue });
  const PULSE = 0.6;
  const pulses = Math.max(1, Math.floor(seconds / PULSE));
  for (let i = 0; i < pulses; i++) v.emitWorld("rage-ember", w.x, 0, w.z, { radius: r, delay: i * PULSE, count: 8, color: arabic ? 0xffb45a : undefined });
}

/** Rage's own colour, on its ring and on the troops it drives. */
const RAGE_HUE = arabic ? 0xb860f0 : 0xe04dff;

/** One small flame coming up beside an enraged troop's feet at world (x, y, z), `size` tiles tall. */
export function rageLick(v: VfxPool, x: number, y: number, z: number, size: number): void {
  const s = clearSpec(S);
  s.x = x;
  s.y = y + size * 0.42;
  s.z = z;
  s.vy = 0.55;
  s.life = 0.5;
  s.size0 = size;
  s.size1 = size * 0.72;
  s.rot = (v.rand() - 0.5) * 0.3;
  s.cell = CELL.TONGUE;
  s.push = 0.2;
  color(s, RAGE_HUE, 1, 1, RAGE_HUE, 1, HOLD);
  v.spawn("alpha", s);
}

/** Tornado: a real funnel over the eye, wind streaming in over the ground from the true edge, and scraps drawn up round it. */
export function tornado(v: VfxPool, x: number, y: number, r: number, side: Side): void {
  const w = toWorld(x, y);
  const dust = windColor(v.floorColor());
  v.whirl(x, y, r, dust);
  areaMark(v, "wind", x, y, r, side, { life: WHIRL_LIFE + 0.1, color: dust });
  v.emitWorld("tornado-dust", w.x, 0, w.z, { radius: r * 0.3, color: dust });
}

/**
 * The funnel's colour: the arena's own dust, lifted and cooled a little so it
 * stands out from the floor it came from. Off a cold pale floor (snow, ice,
 * marble) it is a clear mid blue instead, or it would melt into it.
 */
export function windColor(floor: number): number {
  const c = new THREE.Color(floor);
  return c.b > c.r ? c.lerp(new THREE.Color(0x5b9be0), 0.62).getHex() : c.lerp(new THREE.Color(0xdfe8f4), 0.42).getHex();
}

/** Bone Barrel (the Golden Age: soldiers', so no bones): staves and hoops fly, dust rolls out and the ground cracks. */
export function skeletonBarrel(v: VfxPool, x: number, y: number, r: number, side: Side): void {
  const w = toWorld(x, y);
  areaMark(v, "quake", x, y, r, side, { life: 1.1, color: v.dustColor() });
  v.emitWorld("staves", w.x, 0, w.z);
  v.emitWorld("debris", w.x, 0, w.z, { color: 0x8a5a30, radius: 0.7, count: 6 });
  if (!arabic) v.emitWorld("boneShards", w.x, 0, w.z);
  blast(v, w.x, 0.2, w.z, 0.8, { heat: 0, color: v.dustColor(), life: 0.5 });
  dustSkirt(v, w.x, w.z, 0.4, r, 0, 8);
  v.shake(0.16);
}

/** Mega Knight sky-slam: the ground cracks, a shock ring and a skirt of dust race out, and clods jump, timed to his landing. */
export function megaSlam(v: VfxPool, x: number, y: number): void {
  const w = toWorld(x, y);
  const r = MEGA_SLAM_RADIUS;
  const d = SLAM_LAND;
  v.mark("quake", x, y, r, { life: 2.4, delay: d, color: v.dustColor() });
  v.stage.light(w.x, 0.2, w.z, r * 1.4, 0xffc070, 0.55, 0.35, d);
  dustSkirt(v, w.x, w.z, 0.8, r * 0.95, d, 14);
  v.emitWorld("shockwave", w.x, 0, w.z, { radius: r, color: 0xd8c39a, delay: d });
  v.emitWorld("debris", w.x, 0, w.z, { radius: 1.1, delay: d });
  v.emitWorld("dirt-burst", w.x, 0, w.z, { radius: 0.8, delay: d, count: 10, color: v.floorColor() });
  v.decal("crater", x, y, 1.5, { delay: d, life: 7 });
  v.shake(0.85, d);
}

/** Generic cast for anything without its own recipe: a flash, a ring and the area's edge. */
export function fallback(v: VfxPool, x: number, y: number, r: number, side: Side, tint = 0xffd36b): void {
  const w = toWorld(x, y);
  areaMark(v, "rain", x, y, r, side, { life: 0.95, color: tint });
  v.emitWorld("flash", w.x, 0, w.z, { radius: Math.max(0.6, r / 2.5), color: tint });
  v.emitWorld("ring", w.x, 0, w.z, { radius: r * 0.8, color: tint });
}

/** Run the recipe for a 'spell' event. */
export function castSpell(v: VfxPool, cardId: CardId, x: number, y: number, side: Side, ctx: SpellContext = {}): void {
  v.atLeast(SPELL_MIN_PARTICLES, () => castSpellNow(v, cardId, x, y, side, ctx));
}

/** Whether a spell card (or a spell event) can hurt a tower it reaches. */
function hurtsTowers(cardId: CardId): boolean {
  if (cardId === "mega-knight") return true;
  const card = getCard(cardId);
  return card.kind === "spell" && card.damage > 0;
}

function castSpellNow(v: VfxPool, cardId: CardId, x: number, y: number, side: Side, ctx: SpellContext): void {
  const r = spellRadius(cardId, ctx);
  const card = getCard(cardId);
  // Every crown tower the hit reaches flashes over its roof as it lands (the
  // Comet's lands later, with its blast).
  if (cardId !== "comet" && hurtsTowers(cardId)) {
    // (A Zap's light over a roof waits out its screen flash.)
    const land = cardId === "mega-knight" ? SLAM_LAND : cardId === "zap" ? ZAP_ROOF_DELAY : spellLandDelay(cardId);
    // A Zap landing on a tower lights the roof with its own flat flash instead.
    const under = cardId === "zap" ? towerUnder(ctx, x, y) : null;
    for (const t of towersStruck(ctx, x, y, r)) roofHit(v, t, roofTint(cardId), land, t !== under);
  }
  // (Each recipe lays its own area mark, which wears the caster's team line at
  // the true radius. The Mega Knight's slam is timed from his spawn; the comet
  // marks its own telegraph and impact.)
  switch (cardId) {
    case "fireball":
      return fireball(v, x, y, r, side, towerUnder(ctx, x, y));
    case "zap":
      return zap(v, x, y, r, side, ctx);
    case "freeze":
      return freeze(v, x, y, r, side, card.kind === "spell" && card.stunSeconds > 0 ? card.stunSeconds : 4);
    case "arrows":
      return arrows(v, x, y, r, side, ctx);
    case "heal":
      return heal(v, x, y, r, side, ctx.helped);
    case "rage":
      return rage(v, x, y, r, card.kind === "spell" && card.rageSeconds > 0 ? card.rageSeconds : 6, side);
    case "tornado":
      return tornado(v, x, y, r, side);
    case "skeleton-barrel":
      return skeletonBarrel(v, x, y, r, side);
    case "mega-knight":
      return; // the slam is timed from his sky-drop spawn (spawnFlourish)
    case "comet":
      return cometCast(v, x, y, r); // the fall and impact follow the sim (comet.ts)
    default:
      return fallback(v, x, y, r, side);
  }
}

/** King's abilities reuse the spell recipes, centred on the king. */
export function castAbility(v: VfxPool, ability: AbilityId, x: number, y: number, side?: Side): void {
  const w = toWorld(x, y);
  if (ability === "rally") rage(v, x, y, 4, RALLY_SECONDS, side);
  else if (ability === "restore") heal(v, x, y, 3.5, side);
  else {
    // Salvo: the launch; each shot lands as its own fireball event.
    v.emitWorld("muzzle", w.x, 3.2, w.z, { radius: 2.2 });
    blast(v, w.x, 3, w.z, 0.75, { push: ROOF_PUSH, life: 0.5, tall: 1.6 });
    v.stage.light(w.x, 3, w.z, 3.4, 0xff9a40, 0.7, 0.4);
  }
}
