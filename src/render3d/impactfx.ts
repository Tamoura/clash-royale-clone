import type { CardId } from "../game/cards";
import { ARABIC } from "./theme";

/** How a landed melee hit reads: a spark burst plus optional camera kick. */
export interface ImpactStyle {
  /** Silhouette of the hit response. */
  kind: "cut" | "crush" | "magic";
  /** Number of spark particles to throw. */
  particles: number;
  /** Spark launch speed (world units/sec). */
  speed: number;
  /** Spray cone half-angle (radians). */
  spread: number;
  color: number;
  size: number;
  /** Secondary flash/ring color. */
  accent: number;
  /** Expanding contact ring radius (0 disables it). */
  ringRadius: number;
  /** Camera trauma to add (0 = no shake). */
  trauma: number;
}

const CRUSH: ImpactStyle = {
  kind: "crush",
  particles: 18,
  speed: 5.8,
  spread: 1.5,
  // Warm gold stars (art bible 8): they read on grass, sand and snow alike.
  color: 0xffc94a,
  size: 0.14,
  accent: 0xf6c14e,
  ringRadius: 1.15,
  trauma: 0.4,
};
const MEDIUM: ImpactStyle = {
  kind: "cut",
  particles: 10,
  speed: 4.4,
  spread: 1.25,
  color: 0xffd76a,
  size: 0.1,
  accent: 0xff9f43,
  ringRadius: 0.6,
  trauma: 0.18,
};
const LIGHT: ImpactStyle = {
  kind: "cut",
  particles: 4,
  speed: 3,
  spread: 1.5,
  color: 0xffe28a,
  size: 0.075,
  accent: 0xffffff,
  ringRadius: 0,
  trauma: 0,
};
const ARCANE: ImpactStyle = {
  ...MEDIUM,
  kind: "magic",
  color: 0xb98bff,
  accent: 0x7c4dff,
  ringRadius: 0.7,
  trauma: 0.08,
};

/** The shape of a blow's contact: a cut, a crushing pop, a point going in, magic, claws or a nip. */
export type BlowKind = "cut" | "crush" | "pierce" | "magic" | "claw" | "bite";
/** How heavy a blow looks: 1 light (small pop), 2 solid, 3 heavy (dust, shards), 4 the biggest (a cracked floor too). */
export type BlowWeight = 1 | 2 | 3 | 4;
/** How the weapon travels: across the body, down from overhead, right round, straight out; "none" leaves no arc. */
export type SwingShape = "slice" | "chop" | "spin" | "thrust" | "none";

/** One melee attacker's blow, as the renderer draws it (scene/fx/hits.ts). */
export interface Blow {
  kind: BlowKind;
  weight: BlowWeight;
  swing: SwingShape;
  /** Reach of the swing's stroke (tiles), its widest part, and the height it turns about. */
  reach: number;
  width: number;
  height: number;
}

const blow = (kind: BlowKind, weight: BlowWeight, swing: SwingShape, reach: number, width: number, height: number): Blow => ({ kind, weight, swing, reach, width, height });

/**
 * The swings follow the weapons' own clips (measured on the rig, see
 * notes/features/r12-hits.md): one-handed slices and two-handed cleaves
 * come from the fighter's left shoulder across to the right hip, one-handed
 * chops come down on the right, spins go right round.
 */
const BLOWS: Partial<Record<CardId, Blow>> = {
  knight: blow("cut", 2, "slice", 1.6, 0.62, 1.05),
  "mini-pekka": blow("cut", 3, "slice", 1.9, 0.92, 1.1),
  pekka: blow("cut", 4, "slice", 2.4, 1.3, 1.35),
  valkyrie: blow("cut", 2, "spin", 1.55, 0.72, 0.95),
  "hog-rider": blow("crush", 3, "chop", 1.75, 0.8, 1.6),
  prince: blow("pierce", 3, "thrust", 2.3, 0.62, 1.3),
  digger: blow("cut", 2, "chop", 1.5, 0.52, 1),
  toymaker: blow("crush", 2, "chop", 1.5, 0.58, 1),
  skeletons: blow("cut", 1, "chop", 1.0, 0.3, 0.8),
  "skeleton-army": blow("cut", 1, "chop", 1.0, 0.3, 0.8),
  giant: blow("crush", 3, "none", 1.6, 0.8, 1.3),
  "mega-knight": blow("crush", 4, "chop", 2.0, 1.1, 1.5),
  "stone-golem": blow("crush", 4, "chop", 1.9, 1.1, 1.5),
  "pebble-golem": blow("crush", 2, "chop", 1.2, 0.6, 0.9),
  gargoyles: blow("claw", 1, "slice", 1.05, 0.5, 1.9),
  bats: blow("claw", 1, "slice", 0.85, 0.4, 1.8),
  "wind-up-beetle": blow("bite", 1, "none", 0.8, 0.3, 0.5),
  // It drops its bomb straight down: no swing, a heavy pop.
  balloon: blow("crush", 4, "none", 1, 0.5, 1),
  champion: blow("cut", 2, "slice", 1.6, 0.62, 1.05),
};

/** The Golden Age dresses some cards with another weapon (archetypes.ts): spears, a couched lance, a pair of sabres, a tusk. */
const GOLDEN_BLOWS: Partial<Record<CardId, Blow>> = {
  skeletons: blow("pierce", 1, "thrust", 1.15, 0.26, 0.75),
  "skeleton-army": blow("pierce", 1, "thrust", 1.15, 0.26, 0.75),
  pekka: blow("pierce", 4, "thrust", 2.9, 0.95, 1.5),
  "mini-pekka": blow("cut", 3, "slice", 1.95, 0.85, 0.95),
};

const PLAIN_BLOW: Blow = blow("crush", 1, "none", 1, 0.4, 1);

/** The blow a card lands with its own hands (never read for a shot). */
export function blowOf(cardId: CardId | null, golden = ARABIC): Blow {
  if (!cardId) return PLAIN_BLOW;
  return (golden ? GOLDEN_BLOWS[cardId] : undefined) ?? BLOWS[cardId] ?? PLAIN_BLOW;
}

/**
 * Warm neutrals for blows, per edition: cream steel and gold in Classic;
 * lamp gold, brass and a glazed-tile turquoise for the Golden Age's shards.
 */
export const BLOW_TINT = {
  stroke: ARABIC ? 0xf7e2b0 : 0xfbf0d2,
  pop: ARABIC ? 0xf0b648 : 0xffc24a,
  heart: ARABIC ? 0xfbe9bf : 0xfff0c8,
  shards: ARABIC ? ([0xe2b23c, 0x2fa8a0, 0xf0d9a4] as const) : ([0xffd76a, 0xf4e6c8, 0xe8a04a] as const),
} as const;

/**
 * Per-card melee impact recipe. Bruisers land with a screen-shaking burst;
 * swarm units just flick a few sparks. Ranged units don't use this — their
 * shots are projectiles.
 */
export function impactStyle(cardId: CardId | null): ImpactStyle {
  switch (cardId) {
    case "pekka":
    case "mega-knight":
      return CRUSH;
    case "mini-pekka":
    case "prince":
    case "giant":
      return { ...CRUSH, trauma: 0.28, particles: 14, ringRadius: 0.95 };
    case "witch":
      return ARCANE;
    case "knight":
    case "valkyrie":
    case "hog-rider":
    case "balloon":
      return MEDIUM;
    default:
      return LIGHT;
  }
}
