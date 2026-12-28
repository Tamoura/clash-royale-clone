import type { CardId } from "../game/cards";
import type { TowerTroopId } from "../game/towers";
import type { EntityKind } from "../game/battle";
import { ARABIC } from "./theme";

/**
 * Visual recipe for one ranged attack's projectile (art bible 8: modelled
 * projectiles). The renderer (scene/fx/effects.ts) builds each form once
 * per style from cached geometry:
 * - fireball: an emissive core above the bloom threshold, three toon flame
 *   petals spinning round it and a smoke ribbon shed behind (never a cone);
 * - arrow: a shaft, a steel head and fletching, one draw;
 * - tracer: a musket ball with a hot streak behind it;
 * - bolt: an electric core that crackles along its path;
 * - shard: a pale ice crystal shedding frost;
 * - orb: a ball with a lit side (cannonballs, magic orbs);
 * - axe: a double axe whirling flat through the air (round 12);
 * - bone: a tumbling bone, and quill: a falcon's feather (round 12);
 * - kite: the Kite Flyer's little delta kite swooping in (round 11);
 * - falcon: the falconer's falcon, wings spread, diving (round 11).
 */
export type ProjectileForm = "arrow" | "orb" | "fireball" | "tracer" | "bolt" | "shard" | "kite" | "falcon" | "axe" | "bone" | "quill";

/**
 * What a shot is, for its tail, its flash at the start and its hit
 * (scene/fx/hits.ts): each kind lands in its own way.
 */
export type ShotKind = "arrow" | "bullet" | "ball" | "fire" | "frost" | "spark" | "magic" | "beam" | "axe" | "bone" | "wing";

export interface ProjectileStyle {
  form: ProjectileForm;
  kind: ShotKind;
  color: number;
  /** What the shot sheds in flight. */
  trail: "none" | "streak" | "embers" | "electric" | "smoke" | "frost" | "sparkle";
  /** Color of the landing flash. */
  impactColor: number;
  /** Orb radius in world units (ignored for arrows). */
  size: number;
  /** Emissive core (the one part allowed past the bloom threshold). */
  glow: boolean;
  /** Peak height of the flight arc. */
  arc: number;
  /** Flight time in seconds. */
  duration: number;
  /** Brief flash at the muzzle when fired. */
  muzzleFlash: boolean;
  /** Arrows: the fletching colour (feathers). */
  fletch?: number;
}

/** The tail behind a shot (one ribbon each, scene/fx/ribbons.ts): how far back it reaches in time, its width and colours. */
export interface ShotTail {
  seconds: number;
  width: number;
  /** Colour at the shot. */
  core: number;
  /** Colour at the tail's end; null = the shooter's team colour. */
  end: number | null;
  alpha: number;
}

/** Wide enough to follow on a phone (a tile is about 20 px there), short enough to be gone with the hit. */
export const SHOT_TAIL: Readonly<Record<ShotKind, ShotTail>> = {
  arrow: { seconds: 0.17, width: 0.26, core: 0xfbf0d2, end: null, alpha: 0.9 },
  bullet: { seconds: 0.15, width: 0.32, core: 0xffd27a, end: null, alpha: 0.95 },
  ball: { seconds: 0.18, width: 0.5, core: 0xd8d0c4, end: 0x8a8278, alpha: 0.75 },
  fire: { seconds: 0.2, width: 0.62, core: 0xffb03a, end: 0xc8401a, alpha: 0.95 },
  frost: { seconds: 0.22, width: 0.5, core: 0xdff5ff, end: 0x5aa8e0, alpha: 0.9 },
  spark: { seconds: 0.13, width: 0.44, core: 0xd8f6ff, end: 0x3a8ae8, alpha: 0.95 },
  magic: { seconds: 0.2, width: 0.46, core: 0xe2c8ff, end: 0x6a35b0, alpha: 0.9 },
  beam: { seconds: 0.26, width: 0.34, core: 0xffefc0, end: 0xe0a030, alpha: 0.95 },
  axe: { seconds: 0.12, width: 0.62, core: 0xfbf0d2, end: null, alpha: 0.75 },
  bone: { seconds: 0.12, width: 0.24, core: 0xf6efdc, end: null, alpha: 0.85 },
  wing: { seconds: 0.18, width: 0.36, core: 0xfbf0d2, end: null, alpha: 0.85 },
};

const ORB_DEFAULTS = {
  form: "orb" as ProjectileForm,
  kind: "ball" as ShotKind,
  trail: "none" as ProjectileStyle["trail"],
  impactColor: 0xfff1c4,
  size: 0.17,
  glow: false,
  arc: 0.25,
  duration: 0.16,
  muzzleFlash: false,
};

/** Cream goose feathers on a plain arrow (never white, never a team hue). */
export const FLETCH_CREAM = 0xe8dcc0;

/** Per-card projectile looks; towers and archers loose arrows. */
export function projectileStyle(
  cardId: CardId | null,
  kind: EntityKind,
  towerTroop: TowerTroopId | null = null,
): ProjectileStyle {
  if (kind !== "troop" && kind !== "building") {
    if (towerTroop === "cannoneer") {
      // Heavy iron shell lobbed high, trailing smoke.
      return { ...ORB_DEFAULTS, color: 0x3a434d, impactColor: 0xffb300, trail: "smoke", size: 0.34, arc: 1.0, duration: 0.3 };
    }
    if (towerTroop === "duchess") {
      // A flat, fast, silver dagger.
      return { ...ORB_DEFAULTS, form: "arrow", kind: "arrow", color: 0xc9d2dc, fletch: 0x6b4fa0, impactColor: 0xfff1c4, trail: "streak", arc: 0.15, duration: 0.1 };
    }
    // Tower arrows: a dark shaft and cream fletching, so they read against the sandy floor.
    return { ...ORB_DEFAULTS, form: "arrow", kind: "arrow", color: 0x5a3a22, fletch: FLETCH_CREAM, trail: "streak", arc: 0.8, duration: 0.22 };
  }
  switch (cardId) {
    case "archers":
      // Dark wooden shaft — a light grey one vanished on the sand.
      return { ...ORB_DEFAULTS, form: "arrow", kind: "arrow", color: 0x4e342e, fletch: FLETCH_CREAM, trail: "streak", arc: 0.8, duration: 0.22 };
    case "wizard":
      return { ...ORB_DEFAULTS, form: "fireball", kind: "fire", color: 0xff8c1a, impactColor: 0xffd54f, trail: "embers", size: 0.3, glow: true };
    case "witch":
      return { ...ORB_DEFAULTS, kind: "magic", color: 0x9a5ae0, impactColor: 0xb98bff, trail: "sparkle", size: 0.27, glow: true };
    case "baby-dragon":
      // A small breath fireball (the dragon itself never blooms).
      return { ...ORB_DEFAULTS, form: "fireball", kind: "fire", color: 0xff9a2e, impactColor: 0xffb347, trail: "embers", size: 0.25, glow: true };
    case "cannon":
      return { ...ORB_DEFAULTS, color: 0x3a434d, size: 0.29, arc: 0.8, trail: "smoke", muzzleFlash: true };
    case "musketeer":
      return { ...ORB_DEFAULTS, form: "tracer", kind: "bullet", color: 0xffc35a, impactColor: 0xffb300, trail: "streak", size: 0.15, duration: 0.12, muzzleFlash: true };
    case "magic-archer":
      // A piercing magic arrow: violet fletching and glow, flying flat and far.
      return { ...ORB_DEFAULTS, form: "arrow", kind: "arrow", color: 0x5b3d8a, fletch: 0xb98bff, impactColor: 0xd7b3ff, trail: "sparkle", glow: true, arc: 0.12, duration: 0.3 };
    case "firecracker":
      // A spitting firework spark with a bright muzzle flash.
      return { ...ORB_DEFAULTS, form: "fireball", kind: "fire", color: 0xff7a18, impactColor: 0xffe066, trail: "embers", size: 0.21, glow: true, arc: 0.4, muzzleFlash: true };
    case "electro-wizard":
      // Crackling blue-white bolt, flat and fast.
      return { ...ORB_DEFAULTS, form: "bolt", kind: "spark", color: 0x5ad1ff, impactColor: 0xe8fbff, trail: "electric", size: 0.26, glow: true, arc: 0.1, duration: 0.1, muzzleFlash: true };
    case "ice-wizard":
      // A pale ice shard shedding frost.
      return { ...ORB_DEFAULTS, form: "shard", kind: "frost", color: 0xbfeaff, impactColor: 0xe6f8ff, trail: "frost", size: 0.3, glow: true, arc: 0.2 };
    case "princess":
      // A long, high flaming arrow lobbed across the arena.
      return { ...ORB_DEFAULTS, form: "arrow", kind: "arrow", color: 0x6b3a1e, fletch: 0xffb347, impactColor: 0xffd54f, trail: "embers", glow: true, arc: 1.1, duration: 0.34 };
    case "lamp-keeper":
      // A beam of light down the line: the lamp's warm white (Classic), the
      // astrolabe's sun-gold flash (the Golden Age). Flat and straight.
      return { ...ORB_DEFAULTS, form: "tracer", kind: "beam", color: ARABIC ? 0xffd27a : 0xffe9a8, impactColor: 0xfff3c4, trail: "streak", size: 0.12, glow: true, arc: 0.05, duration: 0.3 };
    case "kite-flyer":
      // Her kite swoops in (Classic); his falcon dives (the Golden Age).
      return ARABIC
        ? { ...ORB_DEFAULTS, form: "falcon", kind: "wing", color: 0x86694f, impactColor: 0xf2ead8, trail: "none", size: 0.38, arc: 0.7, duration: 0.3 }
        : { ...ORB_DEFAULTS, form: "kite", kind: "wing", color: 0xb06ad8, impactColor: 0xf2d24a, trail: "streak", size: 0.38, arc: 0.6, duration: 0.3 };
    case "royal-giant":
      // Heavy dark cannonball with a puff of smoke behind.
      return { ...ORB_DEFAULTS, color: 0x3a434d, size: 0.36, arc: 0.5, duration: 0.2, trail: "smoke", muzzleFlash: true };
    case "executioner":
      // His own axe, whirling flat down the line (it was a small dark ball).
      return { ...ORB_DEFAULTS, form: "axe", kind: "axe", color: 0xc3ccd8, trail: "streak", size: 0.62, arc: 0.1, duration: 0.3 };
    case "minions":
      // Classic's winged imps toss a bone; the Golden Age's falcons shoot a feather.
      return ARABIC
        ? { ...ORB_DEFAULTS, form: "quill", kind: "arrow", color: 0x8a6a4a, trail: "streak", size: 0.4, arc: 0.12, duration: 0.2 }
        : { ...ORB_DEFAULTS, form: "bone", kind: "bone", color: 0xf2ead4, trail: "streak", size: 0.34, arc: 0.35, duration: 0.2 };
    default:
      return { ...ORB_DEFAULTS, color: 0x46505a };
  }
}
