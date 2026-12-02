/**
 * Spell set pieces, built from pooled particles, decals and the freeze dome
 * (no meshes or materials are made per cast). Every area effect is drawn
 * at the radius the sim actually used: card radii come from getCard(), and
 * the few sim literals (Electro Wizard's landing zap, the Mega Knight slam)
 * are mirrored here and checked against battle.ts by fx.test.ts.
 */
import type { AbilityId } from "../../../game/abilities";
import { RALLY_SECONDS, SALVO_RADIUS } from "../../../game/abilities";
import type { Side } from "../../../game/arena";
import { getCard, type CardId } from "../../../game/cards";
import { MODE_GROUND, MODE_SEGMENT, clearSpec, makeRng, seedFrom, type ParticleSpec } from "../../particles";
import { toWorld, viewSide } from "../common";
import { teamColor as teamHex, teamPalette } from "../../teamColors";
import { CELL, SMOKE_CELLS } from "./atlas";
import type { VfxPool } from "./pool";
import { cometCast } from "./comet";
import { RIBBON_LINGER, RIBBON_SPACING } from "./presets";
import { ARROW_FLIGHT, ARROW_STAGGER, FIREBALL_FALL, spellLandDelay } from "../../spellTiming";
import * as THREE from "three";

export { ARROW_FLIGHT, FIREBALL_FALL } from "../../spellTiming";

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

/** Seconds a one-shot spell's area ring stays on the ground. */
export const SPELL_RING_LIFE = 0.9;

/**
 * Art bible 8: every spell area shows a ring in the caster's team colour
 * with a white inner rim, drawn at the radius the sim applied (the decal
 * cell's band ends at its edge). Lasting spells keep it for their life.
 */
export function spellRing(v: VfxPool, x: number, y: number, r: number, side: Side, life = SPELL_RING_LIFE, delay = 0): void {
  v.decal("ring", x, y, r, { color: fxTeamColor(side), r0: r * 0.9, grow: 0.16, life, delay, alpha: 0.92 });
}

/** Where the fireball's fall starts (world units up). */
export const FIREBALL_TOP = 6.5;

/**
 * Fireball: a comet falls (a hot core above the bloom threshold inside a
 * pinwheel of three toon flame petals, shedding a smoke ribbon), then toon
 * flame tongues, a small hot core, outlined soot billows, embers, debris
 * and a scorch.
 */
export function fireball(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  const k = r / 2.5; // a Salvo shot is a smaller blast
  // A short fall (FIREBALL_FALL) from a little lower and nearer than it
  // was, so the comet still reads as it streaks in and bursts with the hit.
  const sx = w.x + 1.2 * k;
  const sy = FIREBALL_TOP;
  const sz = w.z - 3.2 * k;
  const vx = (w.x - sx) / FIREBALL_FALL;
  const vy = (0.35 - sy) / FIREBALL_FALL;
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
  // The smoke ribbon shed along the flight path: puffs at most half their
  // birth size apart (one ribbon, not beads), each gone soon after the comet
  // lands. A lower quality sheds fewer, bigger puffs.
  const path = Math.hypot(w.x - sx, 0.35 - sy, w.z - sz);
  const puff0 = 0.42 * k + 0.12;
  const want = Math.ceil(path / (puff0 * RIBBON_SPACING));
  const n = Math.max(6, Math.round(want * v.scale()));
  const grow = Math.max(1, want / n);
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const s = clearSpec(S);
    s.x = sx + (w.x - sx) * f;
    s.y = sy + (0.35 - sy) * f;
    s.z = sz + (w.z - sz) * f;
    s.vx = (v.rand() - 0.5) * 0.5;
    s.vy = 0.25 + v.rand() * 0.4;
    s.vz = (v.rand() - 0.5) * 0.5;
    s.drag = 1.5;
    s.delay = f * FIREBALL_FALL;
    // Fades by RIBBON_LINGER after the impact, wherever on the path it was born.
    s.life = Math.min(0.45 + v.rand() * 0.15, (1 - f) * FIREBALL_FALL + RIBBON_LINGER);
    s.rot = v.rand() * 6;
    s.spin = (v.rand() - 0.5) * 2;
    s.size0 = puff0 * grow;
    s.size1 = (0.85 * k + 0.25) * grow;
    s.push = 0.3;
    color(s, 0x86705f, 1, 0.62, 0x5e544d, 1, 0);
    s.cell = CELL.PUFF;
    v.spawn("alpha", s);
  }
  // A few embers along it.
  for (let i = 0; i < 4; i++) {
    const f = (i + 0.5) / 4;
    const s = clearSpec(S);
    s.x = sx + (w.x - sx) * f;
    s.y = sy + (0.35 - sy) * f;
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
  // Impact.
  const d = FIREBALL_FALL;
  // Billows and chips first, so the toon flames draw over them.
  v.emitWorld("shockwave", w.x, 0, w.z, { delay: d, radius: r, color: 0xffa04a });
  v.emitWorld("fire-billow", w.x, 0, w.z, { delay: d, radius: Math.max(0.6, k) });
  v.emitWorld("debris", w.x, 0, w.z, { delay: d, radius: Math.max(0.45, k * 0.6), color: 0x6b5a48, count: 4 });
  v.emitWorld("fire-core", w.x, 0, w.z, { delay: d, radius: Math.max(0.6, k) });
  v.emitWorld("embers", w.x, 0, w.z, { delay: d, radius: Math.max(0.6, k) });
  v.decal("scorch", x, y, r * 0.9, { delay: d, life: 7 });
  v.shake(k >= 0.9 ? 0.45 : 0.22, d);
}

/** How high a zap bolt starts: low, so the strike reads inside its ring on screen. */
export const ZAP_TOP = 4.2;
/** The zap bolt's core: an electric blue under the bloom threshold (never a pure white stroke). */
export const ZAP_CORE = 0x86c8ff;
export const ZAP_CORE_HDR = 0.8;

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
): void {
  const SEG = 8;
  const top = ZAP_TOP;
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
  let px = P.x;
  let pz = P.z;
  let py = top;
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, wMul: number, life: number): void => {
    // Core, halo and a dark under-stroke (keeps the bolt legible on pale sand).
    for (let layer = 0; layer < 3; layer++) {
      const s = clearSpec(S);
      s.x = (ax + bx) / 2;
      s.y = (ay + by) / 2;
      s.z = (az + bz) / 2;
      s.vx = bx - ax;
      s.vy = by - ay;
      s.vz = bz - az;
      s.mode = MODE_SEGMENT;
      s.life = life;
      s.delay = delay;
      s.cell = layer === 1 ? CELL.SOFT : CELL.BOLT;
      const sz = width * wMul * (layer === 0 ? 1 : layer === 1 ? 2.4 : 1.9);
      s.size0 = s.size1 = sz;
      if (layer === 2) {
        color(s, 0x0b1838, 1, 0.6, 0x0b1838, 1, 0);
        v.spawn("alpha", s);
        continue;
      }
      // An electric-blue core in a saturated blue halo, under the threshold, so it reads on pale sand too.
      if (layer === 0) color(s, ZAP_CORE, ZAP_CORE_HDR, 1, 0x6fb8ff, 0.7, 0);
      else color(s, 0x2f8dff, 0.28, 0.2, 0x2f8dff, 0.22, 0);
      v.spawn("add", s);
    }
  };
  for (let i = 1; i <= SEG; i++) {
    const f = i / SEG;
    // Wander narrows toward the strike point so every bolt lands true.
    const wander = 0.5 * (1 - f * 0.85);
    const N = {
      x: i === SEG ? gx : px + (gx - px) / (SEG - i + 1) + (rnd() - 0.5) * wander * 2,
      z: i === SEG ? gz : pz + (gz - pz) / (SEG - i + 1) + (rnd() - 0.5) * wander * 2,
    };
    inside(N);
    const ny = top * (1 - f);
    seg(px, py, pz, N.x, ny, N.z, 1 - f * 0.25, 0.24);
    // Forks: short branches that die in the air, inside the ring.
    if (i > 1 && i < SEG - 1 && rnd() < 0.42) {
      const B = { x: N.x, z: N.z };
      let by = ny;
      const dir = rnd() < 0.5 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const F = { x: B.x + dir * (0.25 + rnd() * 0.3), z: B.z + (rnd() - 0.5) * 0.4 };
        inside(F);
        const fy = by - (0.3 + rnd() * 0.3);
        seg(B.x, by, B.z, F.x, fy, F.z, 0.55 - j * 0.12, 0.18);
        B.x = F.x;
        B.z = F.z;
        by = fy;
      }
    }
    px = N.x;
    py = ny;
    pz = N.z;
  }
  // A blue glow where it lands (under the threshold: a halo, not a core).
  const s = clearSpec(S);
  s.x = gx;
  s.y = 0.25;
  s.z = gz;
  s.life = 0.2;
  s.delay = delay;
  s.size0 = 0.8;
  s.size1 = 0.45;
  s.cell = CELL.SOFT;
  s.push = 1.5;
  color(s, 0x9fe7ff, 0.85, 0.8, 0x6fb8ff, 0.7, 0);
  v.spawn("add", s);
}

/**
 * Zap: two or three forked bolts (camera-facing ribbons at least 4 CSS px
 * wide, shaped by a seed from the cast point), an electric ground ring,
 * sparks and a two-frame screen flash (skipped under reduced motion).
 */
export function zap(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  const rnd = makeRng(seedFrom(x, y));
  // Core ribbon: the bolt cell's hot band is ~45% of the quad.
  const width = Math.max(0.24, 9 * v.worldPerPixel());
  const bolts = r >= 2 ? 3 : 2;
  for (let i = 0; i < bolts; i++) {
    const a = rnd() * Math.PI * 2;
    const d = i === 0 ? 0 : r * (0.35 + rnd() * 0.3);
    bolt(v, rnd, w.x + Math.cos(a) * d, w.z + Math.sin(a) * d, width, i * 0.035, w.x, w.z, r);
  }
  // A re-strike flicker down the middle.
  bolt(v, rnd, w.x, w.z, width * 0.8, 0.11, w.x, w.z, r);
  v.emitWorld("zap-ring", w.x, 0, w.z, { radius: r });
  v.emitWorld("zap-sparks", w.x, 0, w.z, { radius: r / 2 });
  v.decal("crack", x, y, r * 0.55, { life: 3.5, alpha: 0.7 });
  v.flash(0.22, 2);
  v.shake(0.15);
}

/** Freeze: an ice dome over the radius, snowfall, frost mist and a frost decal. */
export function freeze(v: VfxPool, x: number, y: number, r: number, seconds: number): void {
  const w = toWorld(x, y);
  v.dome(x, y, r, seconds);
  v.emitWorld("flash", w.x, 0, w.z, { radius: r / 3, color: 0xcff6ff });
  v.emitWorld("snow", w.x, 0, w.z, { radius: r });
  v.emitWorld("frost-mist", w.x, 0, w.z, { radius: r * 0.8 });
  // Glints popping on the shell.
  for (let i = 0; i < Math.round(10 * v.scale()); i++) {
    const a = v.rand() * Math.PI * 2;
    const el = v.rand() * 1.2;
    const s = clearSpec(S);
    s.x = w.x + Math.cos(a) * Math.cos(el) * r;
    s.y = Math.sin(el) * r * 0.62;
    s.z = w.z + Math.sin(a) * Math.cos(el) * r;
    s.delay = 0.3 + v.rand() * (seconds - 0.6);
    s.life = 0.35;
    s.size0 = 0.55;
    s.size1 = 0.1;
    s.spin = 3;
    s.cell = CELL.STAR;
    s.push = 1;
    color(s, 0xeefaff, 1.6, 1, 0xbdf3ff, 1, 0);
    v.spawn("add", s);
  }
  v.decal("frost", x, y, r, { life: seconds + 1.5 });
}

/**
 * Arrows: a volley of fletched arrows (an inked arrow sprite turned along
 * its flight) plunging in from the caster's side of the arena, raining over
 * the radius with floor-dust kicks where they land. The volley is short
 * (ARROW_FLIGHT, all of it gone in ARROW_STAGGER steps): it lands with the
 * hit, so it starts close and high and dives steeply.
 */
export function arrows(v: VfxPool, x: number, y: number, r: number, side: Side): void {
  const w = toWorld(x, y);
  // World +z is the player's half; the volley flies in from the caster's side.
  const dir = side === "player" ? 1 : -1;
  const G = 80;
  const n = Math.max(8, Math.round(18 * v.scale()));
  for (let i = 0; i < n; i++) {
    const a = v.rand() * Math.PI * 2;
    const rr = Math.sqrt(v.rand()) * r * 0.92;
    const tx = w.x + Math.cos(a) * rr;
    const tz = w.z + Math.sin(a) * rr;
    const sx = tx + ((i % 5) - 2) * 0.3;
    const sz = tz + dir * (3.6 + (i % 4) * 0.45);
    const sy = 3.4;
    const T = ARROW_FLIGHT * (0.92 + v.rand() * 0.16);
    const delay = i * ARROW_STAGGER;
    const s = clearSpec(S);
    s.x = sx;
    s.y = sy;
    s.z = sz;
    s.vx = (tx - sx) / T;
    s.vz = (tz - sz) / T;
    s.vy = (0.05 - sy + 0.5 * G * T * T) / T;
    s.gravity = G;
    s.delay = delay;
    s.life = T;
    s.cell = CELL.ARROW;
    s.size0 = s.size1 = 0.62;
    // A token stretch: turns the sprite along its flight without smearing it.
    s.stretch = 0.004;
    s.push = 0.2;
    color(s, 0xffffff, 1, 1, 0xffffff, 1, 1);
    v.spawn("alpha", s);
    v.emitWorld("dust-kick", tx, 0, tz, { delay: delay + T });
  }
}

/** Heal: plus signs float up over a glowing heal glyph. */
export function heal(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  v.emitWorld("heal-plus", w.x, 0, w.z, { radius: r });
  const s = clearSpec(S);
  s.x = w.x;
  s.y = 0.06;
  s.z = w.z;
  s.mode = MODE_GROUND;
  s.life = 0.9;
  s.size0 = r * 1.6;
  s.size1 = r * 2.1;
  s.cell = CELL.SOFT;
  color(s, 0x6ee7a0, 0.6, 0.5, 0x6ee7a0, 0.4, 0);
  v.spawn("add", s);
  v.decal("heal", x, y, r * 0.9, { color: 0x7dffb0, life: 3, alpha: 0.8 });
}

/** Rage: a rune circle for the zone's life, pulsing rings and purple embers. */
export function rage(v: VfxPool, x: number, y: number, r: number, seconds: number): void {
  const w = toWorld(x, y);
  v.decal("rune", x, y, r * 0.9, { color: 0xe07bff, life: seconds, alpha: 0.9 });
  v.emitWorld("flash", w.x, 0, w.z, { radius: r / 3, color: 0xd36bff });
  const PULSE = 0.6;
  const pulses = Math.max(1, Math.floor(seconds / PULSE));
  for (let i = 0; i < pulses; i++) {
    const s = clearSpec(S);
    s.x = w.x;
    s.y = 0.07;
    s.z = w.z;
    s.mode = MODE_GROUND;
    s.delay = i * PULSE;
    s.life = PULSE;
    s.size0 = r * 1.7;
    s.size1 = r * 2.04;
    s.cell = CELL.RING;
    color(s, 0xff4db8, 1, 0.75, 0xd36bff, 1, 0);
    v.spawn("alpha", s);
    v.emitWorld("rage-ember", w.x, 0, w.z, { radius: r, delay: i * PULSE, count: 6 });
  }
}

/** Tornado: a spinning ground vortex with debris spiralling into the eye. */
export function tornado(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  const s = clearSpec(S);
  s.x = w.x;
  s.y = 0.07;
  s.z = w.z;
  s.mode = MODE_GROUND;
  s.life = 1.2;
  s.size0 = r * 2;
  s.size1 = r * 1.2;
  s.spin = -7;
  s.cell = CELL.SWIRL;
  color(s, 0xdfe7f2, 1, 0.85, 0xb7c0cc, 1, 0);
  v.spawn("alpha", s);
  const ARMS = 3;
  const per = Math.max(8, Math.round(22 * v.scale()));
  for (let arm = 0; arm < ARMS; arm++) {
    for (let j = 0; j < per; j++) {
      const f = j / per;
      const ang = (arm / ARMS) * Math.PI * 2 - f * 7; // the spiral turns as it climbs
      const rad = r * (1 - f * 0.75);
      const p = clearSpec(S);
      p.x = w.x + Math.cos(ang) * rad;
      p.z = w.z + Math.sin(ang) * rad;
      p.y = 0.2 + f * 1.8;
      // Swirl tangentially (clockwise from above) and drift inward and up.
      const sp = 3 + f * 2;
      p.vx = Math.sin(ang) * sp - Math.cos(ang) * 1.2;
      p.vz = -Math.cos(ang) * sp - Math.sin(ang) * 1.2;
      p.vy = 1.4;
      p.drag = 1.2;
      p.delay = f * 0.8;
      p.life = 0.45;
      p.rot = v.rand() * 6;
      p.spin = -5;
      if (j % 2 === 0) {
        p.cell = SMOKE_CELLS[j % 3];
        p.size0 = 0.45;
        p.size1 = 0.85;
        p.push = 0.4;
        color(p, 0xc7cfda, 1, 0.75, 0x9aa3ad, 1, 0);
        v.spawn("alpha", p);
      } else {
        p.cell = CELL.STREAK;
        p.size0 = p.size1 = 0.12;
        p.stretch = 0.5;
        color(p, 0xeef3f9, 1, 0.9, 0xcfd6e0, 0.8, 0);
        v.spawn("add", p);
      }
    }
  }
  v.emitWorld("tornado-dust", w.x, 0, w.z, { radius: r });
}

/** Skeleton Barrel: the barrel bursts in splinters, bones and smoke. */
export function skeletonBarrel(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  v.emitWorld("debris", w.x, 0, w.z, { color: 0x8a5a30, radius: 0.8 });
  v.emitWorld("boneShards", w.x, 0, w.z);
  v.emitWorld("smoke", w.x, 0, w.z, { color: 0xa88a66, radius: Math.min(1.1, r) });
}

/** Mega Knight sky-slam: shockwave, debris and a crater, timed to his landing. */
export function megaSlam(v: VfxPool, x: number, y: number): void {
  const w = toWorld(x, y);
  const r = MEGA_SLAM_RADIUS;
  const d = SLAM_LAND;
  v.emitWorld("shockwave", w.x, 0, w.z, { radius: r, color: 0xd8c39a, delay: d });
  v.emitWorld("debris", w.x, 0, w.z, { radius: 1.1, delay: d });
  v.emitWorld("deployPuff", w.x, 0, w.z, { radius: 2.2, color: 0xcdbd9c, delay: d });
  v.emitWorld("flash", w.x, 0, w.z, { radius: 0.8, color: 0xffe7b0, delay: d });
  v.decal("crater", x, y, 1.5, { delay: d, life: 7 });
  v.shake(0.85, d);
}

/** Generic cast for anything without its own recipe: a flash plus a ring. */
export function fallback(v: VfxPool, x: number, y: number, r: number, tint = 0xffd36b): void {
  const w = toWorld(x, y);
  v.emitWorld("flash", w.x, 0, w.z, { radius: Math.max(0.6, r / 2.5), color: tint });
  v.emitWorld("ring", w.x, 0, w.z, { radius: r * 0.8, color: tint });
}

/** Run the recipe for a 'spell' event. */
export function castSpell(v: VfxPool, cardId: CardId, x: number, y: number, side: Side, ctx: SpellContext = {}): void {
  const r = spellRadius(cardId, ctx);
  const card = getCard(cardId);
  // The caster's team ring at the true radius (lasting spells keep it up).
  // The Mega Knight's slam is timed from his spawn; the comet rings its
  // own telegraph and impact.
  if (cardId !== "mega-knight" && cardId !== "comet") {
    const lasting = card.kind === "spell" ? Math.max(card.rageSeconds, cardId === "freeze" ? card.stunSeconds : 0) : 0;
    spellRing(v, x, y, r, side, lasting > 0 ? lasting + 0.3 : SPELL_RING_LIFE, spellLandDelay(cardId));
  }
  switch (cardId) {
    case "fireball":
      return fireball(v, x, y, r);
    case "zap":
      return zap(v, x, y, r);
    case "freeze":
      return freeze(v, x, y, r, card.kind === "spell" && card.stunSeconds > 0 ? card.stunSeconds : 4);
    case "arrows":
      return arrows(v, x, y, r, side);
    case "heal":
      return heal(v, x, y, r);
    case "rage":
      return rage(v, x, y, r, card.kind === "spell" && card.rageSeconds > 0 ? card.rageSeconds : 6);
    case "tornado":
      return tornado(v, x, y, r);
    case "skeleton-barrel":
      return skeletonBarrel(v, x, y, r);
    case "mega-knight":
      return; // the slam is timed from his sky-drop spawn (spawnFlourish)
    case "comet":
      return cometCast(v, x, y, r); // the fall and impact follow the sim (comet.ts)
    default:
      return fallback(v, x, y, r);
  }
}

/** King's abilities reuse the spell recipes, centred on the king. */
export function castAbility(v: VfxPool, ability: AbilityId, x: number, y: number, side?: Side): void {
  const w = toWorld(x, y);
  if (ability === "rally") {
    rage(v, x, y, 4, RALLY_SECONDS);
    if (side) spellRing(v, x, y, 4, side, RALLY_SECONDS + 0.3);
  } else if (ability === "restore") {
    heal(v, x, y, 3.5);
    if (side) spellRing(v, x, y, 3.5, side);
  }
  else {
    // Salvo: the launch; each shot lands as its own fireball event.
    v.emitWorld("muzzle", w.x, 3.2, w.z, { radius: 2.2 });
    v.emitWorld("smoke", w.x, 3, w.z, { radius: 1.4 });
  }
}
