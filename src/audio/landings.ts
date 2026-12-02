/**
 * Ranged shots landing, for their soft "thup" (SoundEngine.onLanding).
 *
 * The battle reports a shot when it is fired (an 'attack' event) but not
 * when it lands: the shot just leaves the projectile list. This watch
 * looks at that list each frame, from outside the battle, and reports a
 * shot that left it as landed when it would have reached its target by
 * then. A shot whose target fell to something else first vanishes early,
 * far from it, and stays silent. Shots that fly through a line (pierce)
 * have no one spot to land on and are left out.
 *
 * It only reads the battle state; nothing here can change a battle.
 */
import type { BattleState } from "../game/battle";
import type { LandFamily, Landing } from "./sound";

/** Tiles a vanished shot may still have had to fly and count as landed (a tick's flight and the target's size). */
export const LAND_SLACK = 0.6;

interface Track {
  /** Distance left to the target's edge when last seen (tiles). */
  remaining: number;
  /** Battle time when last seen. */
  time: number;
  speed: number;
  /** Where the target was when last seen. */
  x: number;
  y: number;
  family: LandFamily;
}

type Watched = Pick<BattleState, "projectiles" | "entities" | "time">;

export class LandingWatch {
  private tracks = new Map<number, Track>();
  private seen = new Set<number>();
  private spots = new Map<number, { x: number; y: number; radius: number }>();
  private battle: Watched | null = null;
  private out: Landing[] = [];

  /** The shots that landed since the last call. A new battle starts fresh. */
  update(b: Watched): readonly Landing[] {
    this.out.length = 0;
    if (b !== this.battle || (this.tracks.size > 0 && b.time < this.lastTime)) {
      this.battle = b;
      this.tracks.clear();
    }
    this.lastTime = b.time;
    this.spots.clear();
    for (const e of b.entities ?? []) this.spots.set(e.id, e);
    this.seen.clear();
    for (const p of b.projectiles ?? []) {
      if (p.pierce) continue;
      this.seen.add(p.id);
      let t = this.tracks.get(p.id);
      if (!t) {
        t = { remaining: Infinity, time: b.time, speed: p.speed, x: p.x, y: p.y, family: p.sourceKind === "troop" ? "troop" : "tower" };
        this.tracks.set(p.id, t);
      }
      const target = this.spots.get(p.targetId);
      if (target) {
        t.remaining = Math.max(0, Math.hypot(target.x - p.x, target.y - p.y) - target.radius * 0.5);
        t.x = target.x;
        t.y = target.y;
      }
      t.time = b.time;
    }
    for (const [id, t] of this.tracks) {
      if (this.seen.has(id)) continue;
      this.tracks.delete(id);
      if ((b.time - t.time) * t.speed + LAND_SLACK >= t.remaining) this.out.push({ x: t.x, y: t.y, family: t.family });
    }
    return this.out;
  }

  private lastTime = 0;
}
