import type { CardId } from "../game/cards";
import type { TowerTroopId } from "../game/towers";
import type { EntityKind } from "../game/battle";
import { ARABIC } from "./theme";

/**
 * Visual recipe for one ranged attack's projectile (art bible 8: modelled
 * projectiles). The renderer (scene/fx/effects.ts) builds each form once
 * per style from cached geometry:
 * - fireball: a small emissive core on an inked ball of toon fire, three flame
 *   tongues streaming back from it, licks of flame shed behind (never a cone);
 * - arrow: a shaft, a steel head and fletching, one draw;
 * - tracer: a musket ball with a hot streak behind it;
 * - bolt: an electric core that crackles along its path;
 * - shard: a pale ice crystal shedding frost;
 * - orb: a ball with a lit side (cannonballs, magic orbs);
 * - axe: a double axe whirling flat through the air (round 12);
 * - bone: a tumbling bone (round 12);
 * - kite: the Kite Flyer's little delta kite swooping in (round 11);
 * - falcon: the falconer's falcon, wings spread, diving (round 11).
 */
export type ProjectileForm = "arrow" | "orb" | "fireball" | "tracer" | "bolt" | "shard" | "kite" | "falcon" | "axe" | "bone";

/**
 * What a shot is, for its tail, its flash at the start and its hit
 * (scene/fx/hits.ts): each kind lands in its own way.
 */
export type ShotKind = "arrow" | "bullet" | "ball" | "fire" | "frost" | "spark" | "magic" | "beam" | "axe" | "bone" | "wing";

export interface ProjectileStyle {
  form: ProjectileForm;
  kind: ShotKind;
  color: number;
  /** Whether it sheds licks of flame in flight and bursts into them. */
  flames: boolean;
  /** Color of the landing flash. */
  impactColor: number;
  /** Orb radius in world units (ignored for arrows). */
  size: number;
  /** Emissive core (the one part allowed past the bloom threshold). */
  glow: boolean;
  /** Peak height of the flight arc. */
  arc: number;
  /** Brief flash at the muzzle when fired. */
  muzzleFlash: boolean;
  /** Arrows: the fletching colour (feathers). */
  fletch?: number;
}

/**
 * The tail behind a shot (one ribbon each, scene/fx/ribbons.ts): how far
 * back it reaches in seconds, its width (tiles), its colour at the shot and
 * at the tail's end (null = the shooter's team colour). Wide enough to follow on a phone (a tile is about 20 px there), short enough to be gone with
 * the hit.
 */
export const SHOT_TAIL: Readonly<Record<ShotKind, readonly [seconds: number, width: number, core: number, end: number | null]>> = {
  arrow: [0.17, 0.26, 0xfbf0d2, null],
  bullet: [0.15, 0.32, 0xffd27a, null],
  ball: [0.18, 0.5, 0xd8d0c4, 0x8a8278],
  fire: [0.2, 0.62, 0xffb03a, 0xc8401a],
  frost: [0.22, 0.5, 0xdff5ff, 0x5aa8e0],
  spark: [0.13, 0.44, 0xd8f6ff, 0x3a8ae8],
  magic: [0.2, 0.46, 0xe2c8ff, 0x6a35b0],
  beam: [0.26, 0.34, 0xffefc0, 0xe0a030],
  axe: [0.12, 0.62, 0xfbf0d2, null],
  bone: [0.12, 0.24, 0xf6efdc, null],
  wing: [0.18, 0.36, 0xfbf0d2, null],
};

/** Cream goose feathers on a plain arrow (never white, never a team hue). */
export const FLETCH_CREAM = 0xe8dcc0;

/** What each form is, unless its style says otherwise. */
const KIND: Readonly<Record<ProjectileForm, ShotKind>> = {
  arrow: "arrow", orb: "ball", fireball: "fire", tracer: "bullet", bolt: "spark", shard: "frost", kite: "wing", falcon: "wing", axe: "axe", bone: "bone",
};

const shot = (form: ProjectileForm, color: number, impactColor: number, size: number, arc: number, more?: Partial<ProjectileStyle>): ProjectileStyle => ({
  form, kind: KIND[form], color, impactColor, size, arc, glow: false, muzzleFlash: false, flames: form === "fireball", ...more,
});
const CREAM = 0xfff1c4;
const IRON = 0x3a434d;
/** An arrow: its shaft, its feathers and how high it arcs. */
const arrow = (color: number, fletch: number, arc: number, more?: Partial<ProjectileStyle>): ProjectileStyle => shot("arrow", color, CREAM, 0.17, arc, { fletch, ...more });
const [glow, muzzleFlash] = [true, true];

/** A dark wooden shaft and cream feathers read against the sandy floor (a light grey one vanished on it). */
const TOWER_ARROW = arrow(0x5a3a22, FLETCH_CREAM, 0.8);
/** The Cannoneer's heavy iron shell, lobbed high; the Duchess's flat, fast, silver dagger. */
const TOWER_SHOTS: Partial<Record<TowerTroopId, ProjectileStyle>> = { cannoneer: shot("orb", IRON, 0xffb300, 0.34, 1), duchess: arrow(0xc9d2dc, 0x6b4fa0, 0.15) };
const PLAIN_SHOT = shot("orb", 0x46505a, CREAM, 0.17, 0.25);

const CARD_SHOTS: Partial<Record<CardId, ProjectileStyle>> = {
  archers: arrow(0x4e342e, FLETCH_CREAM, 0.8),
  wizard: shot("fireball", 0xff8c1a, 0xffd54f, 0.3, 0.25, { glow }),
  witch: shot("orb", 0x9a5ae0, 0xb98bff, 0.27, 0.25, { glow, kind: "magic" }),
  // A small breath fireball (the dragon itself never blooms).
  "baby-dragon": shot("fireball", 0xff9a2e, 0xffb347, 0.25, 0.25, { glow }),
  cannon: shot("orb", IRON, CREAM, 0.29, 0.8, { muzzleFlash }),
  musketeer: shot("tracer", 0xffc35a, 0xffb300, 0.15, 0.25, { muzzleFlash }),
  // A piercing magic arrow: violet fletching and glow, flying flat and far.
  "magic-archer": arrow(0x5b3d8a, 0xb98bff, 0.12, { glow, impactColor: 0xd7b3ff }),
  // A spitting firework spark with a bright muzzle flash.
  firecracker: shot("fireball", 0xff7a18, 0xffe066, 0.21, 0.4, { glow, muzzleFlash }),
  // Crackling blue-white bolt, flat and fast.
  "electro-wizard": shot("bolt", 0x5ad1ff, 0xe8fbff, 0.26, 0.1, { glow, muzzleFlash }),
  // A pale ice shard shedding frost.
  "ice-wizard": shot("shard", 0xbfeaff, 0xe6f8ff, 0.3, 0.2, { glow }),
  // A long, high flaming arrow lobbed across the arena.
  princess: arrow(0x6b3a1e, 0xffb347, 1.1, { glow, impactColor: 0xffd54f, flames: true }),
  // A beam of light down the line: the lamp's warm white (Classic), the
  // astrolabe's sun-gold flash (the Golden Age). Flat and straight.
  "lamp-keeper": shot("tracer", ARABIC ? 0xffd27a : 0xffe9a8, 0xfff3c4, 0.12, 0.05, { glow, kind: "beam" }),
  // Her kite swoops in (Classic); his falcon dives (the Golden Age).
  "kite-flyer": ARABIC ? shot("falcon", 0x86694f, 0xf2ead8, 0.38, 0.7) : shot("kite", 0xb06ad8, 0xf2d24a, 0.38, 0.6),
  "royal-giant": shot("orb", IRON, CREAM, 0.36, 0.5, { muzzleFlash }),
  // His own axe, whirling flat down the line (it was a small dark ball).
  executioner: shot("axe", 0xc3ccd8, CREAM, 0.62, 0.1),
  // Classic's winged imps toss a bone; the Golden Age's falcons shoot a brown-feathered quill.
  minions: ARABIC ? arrow(0xe8dcc0, 0x8a6a4a, 0.12) : shot("bone", 0xf2ead4, CREAM, 0.34, 0.35),
};

/** Per-card projectile looks; towers and archers loose arrows. */
export function projectileStyle(cardId: CardId | null, kind: EntityKind, towerTroop: TowerTroopId | null = null): ProjectileStyle {
  if (kind !== "troop" && kind !== "building") return (towerTroop && TOWER_SHOTS[towerTroop]) ?? TOWER_ARROW;
  return (cardId && CARD_SHOTS[cardId]) ?? PLAIN_SHOT;
}
