/**
 * Puffs for swarm troops: the small ones that come many at once (a Bone
 * Swarm's 15, Skeletons, Bats, the skeletons a Witch or a Bone Barrel
 * brings). Each used to land and fall with a cream puff that lived most of
 * a second, so a swarm in a fight became one white cloud over the Giant and
 * the tower. Now a swarm member's puffs:
 *
 * - wear a soft version of its team's colour (viewer-relative, in the
 *   player's palette, so the colour-blind palette holds), and in the Golden
 *   Age a sand puff tinted toward it (still no bones there);
 * - are gone within SWARM_PUFF_LIFE (under 0.4 s);
 * - show at most SWARM_PUFF_CAP members' worth at once (SwarmPuffGate);
 *   the rest land or fall with their bodies alone.
 *
 * Drawing only: where the troops are and what they do never changes.
 */
import * as THREE from "three";
import { getCard, type CardId } from "../game/cards";

/** Troops this small (tiles) are swarm-sized (the same rule as the swarm's single level shield). */
export const SWARM_RADIUS = 0.3;
/** Every swarm puff is gone this many seconds after it starts. */
export const SWARM_PUFF_LIFE = 0.36;
/** At most this many swarm members' puffs show at once. */
export const SWARM_PUFF_CAP = 6;

/** Whether a card's troops are swarm-sized. */
export function isSwarmCard(cardId: CardId | null): boolean {
  if (!cardId) return false;
  const card = getCard(cardId);
  return card.kind === "troop" && card.unit.radius <= SWARM_RADIUS;
}

const HSL = { h: 0, s: 0, l: 0 };
const C = new THREE.Color();
const D = new THREE.Color();

/**
 * A soft version of a team colour (sRGB hex): the same hue, half its
 * saturation at most, and a middle lightness, so it reads as that team
 * without glaring, and never as cream or white.
 */
export function softTeam(team: number): number {
  C.setHex(team).getHSL(HSL, THREE.SRGBColorSpace);
  C.setHSL(HSL.h, Math.min(0.46, HSL.s * 0.55), 0.6, THREE.SRGBColorSpace);
  return C.getHex();
}

/** The Golden Age's sand puff, tinted halfway toward a soft team colour and kept off white. */
export const GOLDEN_SAND = 0xd8c49a;
export function sandTeam(team: number): number {
  C.setHex(GOLDEN_SAND).lerp(D.setHex(softTeam(team)), 0.5);
  C.getHSL(HSL, THREE.SRGBColorSpace);
  C.setHSL(HSL.h, HSL.s, Math.min(HSL.l, 0.62), THREE.SRGBColorSpace);
  return C.getHex();
}

/**
 * Lets at most `cap` swarm puffs show at once: each admitted one holds a
 * place for `life` seconds of presented time.
 */
export class SwarmPuffGate {
  private readonly until: number[] = [];

  constructor(
    private readonly cap = SWARM_PUFF_CAP,
    private readonly life = SWARM_PUFF_LIFE,
  ) {}

  /** Whether one more swarm puff may start at `now` (and if so, it is counted). */
  admit(now: number): boolean {
    let live = 0;
    for (let i = 0; i < this.until.length; i++) if (this.until[i] > now) live++;
    if (live >= this.cap) return false;
    const free = this.until.findIndex((t) => t <= now);
    if (free >= 0) this.until[free] = now + this.life;
    else this.until.push(now + this.life);
    return true;
  }

  /** Puffs showing at `now`. */
  showing(now: number): number {
    return this.until.filter((t) => t > now).length;
  }

  reset(): void {
    this.until.length = 0;
  }
}
