/**
 * Champion Studio as picture choices (S29): three steps per number, the
 * drop-downs' own values as chips, presets on the steps, a Surprise that
 * only picks what is on screen, and champions saved before the steps that
 * load and save unchanged.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAMPION_LIMITS,
  CHAMPION_STORAGE_KEY,
  DEFAULT_CHAMPION,
  championCostInfo,
  loadChampion,
  normalizeChampion,
  saveChampion,
  type ChampionDef,
} from "../../game/customcard";
import {
  FACE_CHOICES,
  HEADGEAR_CHOICES,
  PRESETS,
  REACH_CHOICES,
  STEP_STATS,
  STUDIO_STEPS,
  WEAPON_CHOICES,
  applyPreset,
  nearestStep,
  stepOf,
  stepsInLimits,
  surprise,
  withStep,
  type StepIndex,
} from "./studioSteps";

/**
 * Champions as the Studio on 8fcfbcc saved them (JSON.stringify of
 * normalizeChampion, through saveChampion): slider values between the new
 * steps (1,750 health, 260 damage, a hit every 1.7 s), the old Tank
 * preset, an old Surprise with a float-sum hit speed, an Arabic name, a
 * flyer, and the untouched default.
 */
const SAVED_ON_8FCFBCC: readonly string[] = [
  '{"name":"Rocky","count":2,"hp":1750,"damage":260,"hitSpeed":1.7,"range":4,"speed":"fast","abilities":{"flying":false,"targetsAir":false,"splash":true,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":3107800,"trim":15909198,"headgear":"crown","weapon":"axe","mood":"cute"}}',
  '{"name":"بطلي","count":1,"hp":3400,"damage":230,"hitSpeed":1.6,"range":0.8,"speed":"slow","abilities":{"flying":false,"targetsAir":false,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":true,"summoner":false},"look":{"body":9060290,"trim":5953480,"headgear":"horns","weapon":"hammer","mood":"angry"}}',
  '{"name":"Zed","count":4,"hp":450,"damage":110,"hitSpeed":1.2000000000000002,"range":6,"speed":"medium","abilities":{"flying":true,"targetsAir":true,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":9315498,"trim":1745824,"headgear":"none","weapon":"staff","mood":"wicked"}}',
  '{"name":"Champion","count":1,"hp":1200,"damage":180,"hitSpeed":1.3,"range":0.8,"speed":"medium","abilities":{"flying":false,"targetsAir":false,"splash":false,"charge":false,"stun":false,"chill":false,"pierce":false,"jumpsRiver":false,"deathBomb":false,"buildingsOnly":false,"summoner":false},"look":{"body":9060290,"trim":5953480,"headgear":"horns","weapon":"hammer","mood":"angry"}}',
];

function stubStorage(init: Record<string, string>): Map<string, string> {
  const m = new Map(Object.entries(init));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
  return m;
}

/** A small deterministic random source. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return s / 4294967296;
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("three picture steps per number", () => {
  it("every step is a legal stored value that survives normalizing exactly", () => {
    expect(stepsInLimits()).toBe(true);
    for (const stat of STEP_STATS) {
      expect(STUDIO_STEPS[stat]).toHaveLength(3);
      for (const i of [0, 1, 2] as StepIndex[]) {
        const v = STUDIO_STEPS[stat][i];
        expect(v, `${stat} ${i}`).toBeGreaterThanOrEqual(CHAMPION_LIMITS[stat].min);
        expect(v, `${stat} ${i}`).toBeLessThanOrEqual(CHAMPION_LIMITS[stat].max);
        const d = withStep(normalizeChampion(DEFAULT_CHAMPION), stat, i);
        expect(d[stat], `${stat} ${i}`).toBe(v);
        expect(stepOf(stat, d[stat]), `${stat} ${i}`).toBe(i);
      }
    }
  });

  it("small, medium, big run in order (hits: slow to fast, fewer seconds)", () => {
    for (const stat of ["count", "hp", "damage"] as const) {
      const [a, b, c] = STUDIO_STEPS[stat];
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(c);
    }
    const [slow, mid, fast] = STUDIO_STEPS.hitSpeed;
    expect(slow).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(fast);
  });

  it("the default champion sits on the middle steps, so a new Studio shows them chosen", () => {
    const d = normalizeChampion(DEFAULT_CHAMPION);
    expect(stepOf("count", d.count)).toBe(0);
    expect(stepOf("hp", d.hp)).toBe(1);
    expect(stepOf("damage", d.damage)).toBe(1);
    expect(stepOf("hitSpeed", d.hitSpeed)).toBe(1);
  });

  it("a step changes only its own number", () => {
    const d = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[0]));
    const e = withStep(d, "hp", 2);
    expect(e.hp).toBe(STUDIO_STEPS.hp[2]);
    expect({ ...e, hp: d.hp }).toEqual(d);
  });

  it("the drop-downs' values become chips, every one the old list had", () => {
    expect(REACH_CHOICES).toEqual([0.8, 3, 4, 5, 6, 7, 8]);
    expect(HEADGEAR_CHOICES).toHaveLength(6);
    expect(WEAPON_CHOICES).toHaveLength(7);
    expect(FACE_CHOICES).toHaveLength(5);
    // Every reach a saved champion can hold (normalizeChampion snaps to 0.8 or a whole 3..8) is a chip.
    for (let r = 0; r <= 9; r += 0.25) expect(REACH_CHOICES, String(r)).toContain(normalizeChampion({ range: r }).range);
  });
});

describe("presets as picture cards", () => {
  it("Tank, Sniper, Swarm and a Surprise with a sparkle (no dice)", () => {
    expect(PRESETS.map((p) => p.id)).toEqual(["tank", "sniper", "swarm", "surprise"]);
    expect(PRESETS.find((p) => p.id === "surprise")!.icon).toBe("sparkle");
    for (const p of PRESETS) expect(p.icon).not.toBe("dice");
  });

  it("each fixed preset lands on the steps, fits the Sparks bar, and keeps the child's name and look", () => {
    const mine = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[0]));
    for (const id of ["tank", "sniper", "swarm"] as const) {
      const d = applyPreset(mine, id);
      for (const stat of STEP_STATS) expect(stepOf(stat, d[stat]), `${id} ${stat}`).not.toBeNull();
      expect(REACH_CHOICES).toContain(d.range);
      expect(championCostInfo(d).overBudget, id).toBe(false);
      expect(d.name).toBe("Rocky");
      expect(d.look).toEqual(mine.look);
    }
    expect(applyPreset(mine, "tank").abilities.buildingsOnly).toBe(true);
    expect(applyPreset(mine, "sniper").abilities.targetsAir).toBe(true);
    expect(applyPreset(mine, "sniper").range).toBe(8);
    expect(applyPreset(mine, "swarm").count).toBe(5);
    // A preset clears the powers it does not have.
    expect(applyPreset(mine, "swarm").abilities.splash).toBe(false);
  });

  it("Surprise picks only what is on screen and always fits the bar", () => {
    const mine = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[1]));
    for (let seed = 1; seed <= 300; seed++) {
      const d = surprise(mine, seeded(seed));
      expect(championCostInfo(d).overBudget, `seed ${seed}`).toBe(false);
      for (const stat of STEP_STATS) expect(stepOf(stat, d[stat]), `seed ${seed} ${stat}`).not.toBeNull();
      expect(REACH_CHOICES).toContain(d.range);
      expect(d.name).toBe(mine.name);
      expect(d.look).toEqual(mine.look);
    }
    // Even a random source that always says "big" ends inside the bar.
    expect(championCostInfo(surprise(mine, () => 0.99)).overBudget).toBe(false);
  });
});

describe("champions saved before the steps load and save unchanged", () => {
  it("each loads exactly as stored, and saving it untouched writes the same text", () => {
    for (const raw of SAVED_ON_8FCFBCC) {
      const store = stubStorage({ [CHAMPION_STORAGE_KEY]: raw });
      // What the Studio opens with (studio.ts: normalizeChampion(loadChampion())).
      const cur: ChampionDef = normalizeChampion(loadChampion());
      expect(cur).toEqual(JSON.parse(raw));
      // Opening the Studio draws the steps but changes nothing.
      for (const stat of STEP_STATS) {
        const exact = stepOf(stat, cur[stat]);
        if (exact === null) expect([0, 1, 2]).toContain(nearestStep(stat, cur[stat]));
      }
      expect(saveChampion(cur)).not.toBeNull();
      expect(store.get(CHAMPION_STORAGE_KEY)).toBe(raw);
    }
  });

  it("values between steps show the nearest step outlined, not chosen", () => {
    const rocky = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[0]));
    expect(stepOf("hp", rocky.hp)).toBeNull();
    expect(nearestStep("hp", rocky.hp)).toBe(1); // 1,750 is nearer 1,200 than 3,000
    expect(stepOf("damage", rocky.damage)).toBeNull();
    expect(nearestStep("damage", rocky.damage)).toBe(1);
    expect(stepOf("hitSpeed", rocky.hitSpeed)).toBeNull();
    expect(nearestStep("hitSpeed", rocky.hitSpeed)).toBe(0); // a hit every 1.7 s is nearer 2 s (slow) than 1.3 s
    const tank = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[1]));
    expect(nearestStep("hp", tank.hp)).toBe(2);
    const zed = normalizeChampion(JSON.parse(SAVED_ON_8FCFBCC[2]));
    expect(stepOf("hitSpeed", zed.hitSpeed)).toBeNull(); // 1.2000000000000002 is no step
    expect(nearestStep("hitSpeed", zed.hitSpeed)).toBe(1);
  });
});
