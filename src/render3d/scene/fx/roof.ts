/**
 * Spell hits on crown towers: a burst at a tower's foot is hidden by the
 * tower itself, so a spell that reaches a crown tower also flashes over its
 * roof, and one that lands on it bursts there. Everything over a roof is
 * nudged toward the camera (ROOF_PUSH world units), past the keep's front
 * turrets and domes, from either end of the arena.
 */
import { toWorld } from "../common";
import type { VfxPool } from "./pool";

/** What the roof helpers read from a spell's context: the towers near it. */
interface Near {
  towers?: readonly TowerHit[];
}

/** A crown tower near a spell: where it stands and where its roof is. */
export interface TowerHit {
  /** Arena tiles. */
  x: number;
  y: number;
  /** The battle's radius for it (tiles): a spell reaches it within its own radius plus this. */
  reach: number;
  /** World units over the tower's foot: the crew's deck and the highest point. */
  deck: number;
  top: number;
  /** The keep's radius (world units). */
  radius: number;
}

/** A spell centred this far (tiles) past a tower's reach still lands on it. */
export const ON_TOWER_MARGIN = 0.4;
/**
 * World units a burst over a roof is nudged toward the camera: past the
 * keep's front turrets and domes (a king's keep is 1.4 across from its
 * middle), so the tower never hides it, from either end of the arena.
 */
export const ROOF_PUSH = 2.4;

/** The towers a spell of radius `r` at (x, y) reaches (the battle's own test), nearest first. */
export function towersStruck(ctx: Near, x: number, y: number, r: number): TowerHit[] {
  const out: TowerHit[] = [];
  for (const t of ctx.towers ?? []) if (Math.hypot(t.x - x, t.y - y) <= r + t.reach) out.push(t);
  return out.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
}

/** The tower a spell at (x, y) lands on (its centre over the keep), or null. */
export function towerUnder(ctx: Near, x: number, y: number): TowerHit | null {
  for (const t of ctx.towers ?? []) if (Math.hypot(t.x - x, t.y - y) <= t.reach + ON_TOWER_MARGIN) return t;
  return null;
}

/** Whether arena point (x, y) lies over tower `t`'s keep. */
export function overKeep(t: TowerHit, x: number, y: number): boolean {
  return Math.hypot(t.x - x, t.y - y) <= t.reach;
}

/** Seconds a roof's shock ring lasts (short: a beat, not a halo). */
export const ROOF_RING_LIFE = 0.3;

/**
 * A spell reached a crown tower: a flash, a short shock ring and a few
 * chips of its stone, all over the roof and nudged in front of it, so the
 * tower never hides the hit (both editions, every tower style and look,
 * and the guest's flipped view: the nudge is toward whichever camera).
 */
export function roofHit(v: VfxPool, t: TowerHit, tint: number, delay = 0, glow = true): void {
  const w = toWorld(t.x, t.y);
  const y = t.deck + 0.35;
  // (A Zap brings its own flat flash: a second glow on it would add up to white.)
  if (glow) v.emitWorld("flash", w.x, t.deck, w.z, { radius: 0.8, color: tint, delay, push: ROOF_PUSH });
  v.emitWorld("roof-ring", w.x, y, w.z, { radius: t.radius * 1.3, color: tint, delay, push: ROOF_PUSH });
  v.emitWorld("chips", w.x, y, w.z, { radius: 0.6, count: 5, delay, push: ROOF_PUSH });
}
