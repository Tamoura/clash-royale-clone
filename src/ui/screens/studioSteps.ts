/**
 * Champion Studio as picture choices (S29): the number sliders become three
 * steps (small, medium, big), the drop-downs become chips, and the presets
 * become picture cards. Every step is one exact value of the champion's
 * existing fields, inside CHAMPION_LIMITS, so the saved design keeps its
 * format and the price model (game/customcard.ts) is untouched.
 *
 * A champion saved before the steps may hold a value between them (a slider
 * once allowed 1,750 health). Nothing snaps it: it loads unchanged and is
 * saved unchanged until the child taps a step. The Studio shows the
 * nearest step outlined, not chosen (nearestStep).
 *
 * Pure: no DOM. studio.ts draws what these return.
 */
import {
  CHAMPION_LIMITS,
  DEFAULT_CHAMPION,
  championCostInfo,
  normalizeChampion,
  type ChampionAbilities,
  type ChampionDef,
  type FaceMood,
  type Headgear,
  type WeaponKind,
} from "../../game/customcard";
import type { Speed } from "../../game/cards";
import type { IconName } from "../icons";

/** The four numbers that were sliders. */
export type StepStat = "count" | "hp" | "damage" | "hitSpeed";
export type StepIndex = 0 | 1 | 2;

/**
 * The three values of each step choice, small to big (for hitSpeed: slow
 * hits, medium, fast hits; fewer seconds between hits is faster). The
 * middle steps are the default champion's own numbers.
 */
export const STUDIO_STEPS: Readonly<Record<StepStat, readonly [number, number, number]>> = Object.freeze({
  count: [1, 3, 5],
  hp: [300, 1200, 3000],
  damage: [80, 180, 400],
  hitSpeed: [2, 1.3, 0.9],
});

export const STEP_STATS: readonly StepStat[] = ["count", "hp", "damage", "hitSpeed"];

/** Two stored values count as the same step if they differ by less than this (a slider's 1.2000000000000002). */
const SAME = 1e-6;

/** The step a stored value is, exactly, or null for a value between steps (an older champion's). */
export function stepOf(stat: StepStat, value: number): StepIndex | null {
  const i = STUDIO_STEPS[stat].findIndex((v) => Math.abs(v - value) < SAME);
  return i < 0 ? null : (i as StepIndex);
}

/** The step nearest a stored value (shown outlined, never chosen, for a value between steps). */
export function nearestStep(stat: StepStat, value: number): StepIndex {
  let best: StepIndex = 0;
  STUDIO_STEPS[stat].forEach((v, i) => {
    if (Math.abs(v - value) < Math.abs(STUDIO_STEPS[stat][best] - value)) best = i as StepIndex;
  });
  return best;
}

/** The design with one stat set to a step's exact value (everything else as it was). */
export function withStep(def: ChampionDef, stat: StepStat, i: StepIndex): ChampionDef {
  return normalizeChampion({ ...def, [stat]: STUDIO_STEPS[stat][i] });
}

/** Reach: the drop-down's own choices, as chips. 0.8 is close up; 3 to 8 are tiles. */
export const REACH_CHOICES: readonly number[] = Object.freeze([0.8, 3, 4, 5, 6, 7, 8]);
export const SPEED_CHOICES: readonly Speed[] = Object.freeze(["slow", "medium", "fast"]);
export const HEADGEAR_CHOICES: readonly Headgear[] = Object.freeze(["helmet", "hood", "crown", "horns", "turban", "none"]);
export const WEAPON_CHOICES: readonly WeaponKind[] = Object.freeze(["sword", "axe", "hammer", "spear", "bow", "staff", "none"]);
export const FACE_CHOICES: readonly FaceMood[] = Object.freeze(["brave", "angry", "cute", "wicked", "calm"]);

// ---- Presets --------------------------------------------------------------------

export type PresetId = "tank" | "sniper" | "swarm" | "surprise";

export interface Preset {
  id: PresetId;
  icon: IconName;
  name: [string, string];
}

/** The picture cards, in order. Surprise has a sparkle: no dice anywhere. */
export const PRESETS: readonly Preset[] = Object.freeze([
  { id: "tank", icon: "shield", name: ["Tank", "درع"] },
  { id: "sniper", icon: "target", name: ["Sniper", "قنّاص"] },
  { id: "swarm", icon: "users", name: ["Swarm", "حشد"] },
  { id: "surprise", icon: "sparkle", name: ["Surprise", "مفاجأة"] },
] as Preset[]);

type Numbers = Pick<ChampionDef, "count" | "hp" | "damage" | "hitSpeed" | "range" | "speed">;
const S = STUDIO_STEPS;

/** Each fixed preset on the step values, so its choices light up when picked. */
const FIXED: Record<Exclude<PresetId, "surprise">, { numbers: Numbers; caps: Partial<ChampionAbilities> }> = {
  // Slow and tough, and hunts buildings (the one capability that makes it cheaper).
  tank: { numbers: { count: S.count[0], hp: S.hp[2], damage: S.damage[2], hitSpeed: S.hitSpeed[0], range: 0.8, speed: "slow" }, caps: { buildingsOnly: true } },
  // Fragile, from the longest reach, and it can hit flyers.
  sniper: { numbers: { count: S.count[0], hp: S.hp[0], damage: S.damage[1], hitSpeed: S.hitSpeed[1], range: 8, speed: "medium" }, caps: { targetsAir: true } },
  // Five small, quick fighters.
  swarm: { numbers: { count: S.count[2], hp: S.hp[0], damage: S.damage[0], hitSpeed: S.hitSpeed[2], range: 0.8, speed: "fast" }, caps: {} },
};

const NO_CAPS: ChampionAbilities = normalizeChampion(DEFAULT_CHAMPION).abilities;

/** The design after a fixed preset: its numbers and capabilities; the name and look stay the child's. */
export function applyPreset(def: ChampionDef, id: Exclude<PresetId, "surprise">): ChampionDef {
  const p = FIXED[id];
  return normalizeChampion({ ...def, ...p.numbers, abilities: { ...NO_CAPS, ...p.caps } });
}

/**
 * Surprise: a random design made only of the choices on screen (steps,
 * reach, speed and a few capabilities) that the Sparks bar can pay for.
 * The name and look stay the child's. Up to 40 tries, then the default's
 * numbers, which always fit.
 */
export function surprise(def: ChampionDef, rand: () => number = Math.random): ChampionDef {
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
  const idx = [0, 1, 2] as StepIndex[];
  for (let tries = 0; tries < 40; tries++) {
    const caps = { ...NO_CAPS };
    for (const k of Object.keys(caps) as (keyof ChampionAbilities)[]) caps[k] = rand() < 0.22;
    const next = normalizeChampion({
      ...def,
      count: S.count[pick(idx)],
      hp: S.hp[pick(idx)],
      damage: S.damage[pick(idx)],
      hitSpeed: S.hitSpeed[pick(idx)],
      range: pick(REACH_CHOICES),
      speed: pick(SPEED_CHOICES),
      abilities: caps,
    });
    if (!championCostInfo(next).overBudget) return next;
  }
  return normalizeChampion({ ...def, ...pickNumbers(DEFAULT_CHAMPION), abilities: { ...NO_CAPS } });
}

function pickNumbers(d: ChampionDef): Numbers {
  return { count: d.count, hp: d.hp, damage: d.damage, hitSpeed: d.hitSpeed, range: d.range, speed: d.speed };
}

/** True when every step value is a legal stored value (checked by the tests against CHAMPION_LIMITS). */
export function stepsInLimits(): boolean {
  return STEP_STATS.every((stat) => STUDIO_STEPS[stat].every((v) => v >= CHAMPION_LIMITS[stat].min && v <= CHAMPION_LIMITS[stat].max));
}
