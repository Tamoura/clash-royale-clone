import type { CardId } from "../game/cards";
import { ARABIC } from "./theme";

/** The shape of a blow's contact: a cut, a crushing pop, a point going in, claws or a nip. */
export type BlowKind = "cut" | "crush" | "pierce" | "claw" | "bite";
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

/** A swing's reach, widest part and height by weight class (tiles): a bigger weapon sweeps wider. */
const SWEEPS = { 1: [1, 0.24, 0.8], 2: [1.55, 0.42, 1], 3: [1.9, 0.58, 1.2], 4: [2.35, 0.8, 1.4] } as const;
const blow = (kind: BlowKind, weight: BlowWeight, swing: SwingShape = "none", height?: number): Blow => {
  const [reach, width, h] = SWEEPS[weight];
  // A thrust reaches further and is half as broad.
  const k = swing === "thrust" ? 1.25 : 1;
  return { kind, weight, swing, reach: reach * k, width: width * (2 - k) ** 2, height: height ?? h };
};

const PLAIN_BLOW = blow("crush", 1);
const BONE_CHOP = blow("cut", 1, "chop");
const SPEAR = blow("pierce", 1, "thrust");

/**
 * The swings follow the weapons' own clips (measured on the rig, see
 * notes/features/r12-hits.md): one-handed slices and two-handed cleaves
 * come from the fighter's left shoulder across to the right hip, one-handed
 * chops come down on the right, spins go right round. A Balloon drops its
 * bomb straight down and a Giant just punches: no arc.
 */
const BLOWS: Partial<Record<CardId, Blow>> = {
  knight: blow("cut", 2, "slice"),
  champion: blow("cut", 2, "slice"),
  "mini-pekka": blow("cut", 3, "slice"),
  pekka: blow("cut", 4, "slice"),
  valkyrie: blow("cut", 2, "spin"),
  "hog-rider": blow("crush", 3, "chop", 1.6),
  prince: blow("pierce", 3, "thrust"),
  digger: blow("cut", 2, "chop"),
  toymaker: blow("crush", 2, "chop"),
  skeletons: BONE_CHOP,
  "skeleton-army": BONE_CHOP,
  giant: blow("crush", 3),
  "mega-knight": blow("crush", 4, "chop"),
  "stone-golem": blow("crush", 4, "chop"),
  "pebble-golem": blow("crush", 2, "chop"),
  gargoyles: blow("claw", 1, "slice", 1.9),
  bats: blow("claw", 1, "slice", 1.8),
  "wind-up-beetle": blow("bite", 1),
  balloon: blow("crush", 4),
};

/** The Golden Age dresses some cards with another weapon (archetypes.ts): spears and a couched lance. */
const GOLDEN_BLOWS: Partial<Record<CardId, Blow>> = { skeletons: SPEAR, "skeleton-army": SPEAR, pekka: blow("pierce", 4, "thrust") };

/** The blow a card lands with its own hands (never read for a shot). */
export function blowOf(cardId: CardId | null, golden = ARABIC): Blow {
  if (!cardId) return PLAIN_BLOW;
  return (golden ? GOLDEN_BLOWS[cardId] : undefined) ?? BLOWS[cardId] ?? PLAIN_BLOW;
}

/**
 * Warm tones for blows, per edition: orange and a yellow heart (cream is for
 * dust alone), gold and cream chips in Classic; saffron, brass and a
 * glazed-tile turquoise for the Golden Age's.
 */
export const BLOW_TINT = {
  pop: ARABIC ? 0xf59a2c : 0xff962e,
  heart: ARABIC ? 0xffdd80 : 0xffe27c,
  shards: ARABIC ? ([0xe2b23c, 0x2fa8a0, 0xf0d9a4] as const) : ([0xffd76a, 0xf4e6c8, 0xe8a04a] as const),
} as const;

/**
 * Camera trauma a landed blow adds (0 = none): only the bruisers shake the
 * screen; swarms and light troops never do. Shots land without one.
 */
const TRAUMA: Partial<Record<CardId, number>> = {
  pekka: 0.4, "mega-knight": 0.4, "mini-pekka": 0.28, prince: 0.28, giant: 0.28,
  knight: 0.18, valkyrie: 0.18, "hog-rider": 0.18, balloon: 0.18, witch: 0.08,
};
export function blowTrauma(cardId: CardId | null): number {
  return (cardId && TRAUMA[cardId]) || 0;
}
