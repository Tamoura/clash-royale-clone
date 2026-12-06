import { describe, expect, it } from "vitest";
import {
  AMBIENT_KINDS,
  BACKDROP_KINDS,
  BAND_KINDS,
  ISLAMIC_LOOKS,
  LOOKS,
  lookForArena,
  stagePalette,
  type ArenaLook,
} from "./arenaLooks";
import { ARENAS } from "../meta/arenas";

const ALL: ArenaLook[] = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];

describe("arena looks", () => {
  it("has 22 distinct looks, 11 per edition", () => {
    expect(Object.keys(LOOKS)).toHaveLength(11);
    expect(Object.keys(ISLAMIC_LOOKS)).toHaveLength(11);
    expect(new Set(ALL.map((l) => l.id)).size).toBe(22);
  });

  it.each(ALL.map((l) => [l.id, l] as const))("%s has a valid backdrop, ambient, band and sky", (_id, look) => {
    expect(BACKDROP_KINDS).toContain(look.backdrop);
    expect(AMBIENT_KINDS).toContain(look.ambient);
    expect(BAND_KINDS).toContain(look.band.kind);
    expect(typeof look.nightPools).toBe("boolean");
    for (const c of [look.skyTop, look.skyHorizon]) {
      expect(Number.isInteger(c)).toBe(true);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(0xffffff);
    }
  });

  it("night-native sets are the souk, the medina and the copper citadel", () => {
    const night = ALL.filter((l) => l.nightPools).map((l) => l.id).sort();
    expect(night).toEqual(["copper", "medina", "souk"]);
  });

  it("lava glows in the forge and the copper citadel", () => {
    expect(LOOKS.forge.band.kind).toBe("lava");
    expect(ISLAMIC_LOOKS.copper.band.kind).toBe("lava");
  });

  it("every edition stages its own backdrops", () => {
    expect(lookForArena("training-camp").backdrop).toBe("kiteworks");
    expect(lookForArena("barbarian-bowl", true).backdrop).toBe("minaret");
    expect(lookForArena("royal-arena", true).backdrop).toBe("alhambra");
  });

  it.each(ALL.map((l) => [l.id, l] as const))("%s carries the stage palette (kerb, awning, banks, crowd)", (_id, look) => {
    expect(look.stage).toBeDefined();
    const pal = stagePalette(look);
    for (const c of [pal.kerb, pal.awning]) {
      expect(Number.isInteger(c)).toBe(true);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(0xffffff);
    }
    expect(pal.bankNear).toMatch(/^#[0-9a-f]{6}$/i);
    expect(pal.bankFar).toMatch(/^#[0-9a-f]{6}$/i);
    expect(pal.crowdTeamShare).toBeGreaterThan(0.2);
    expect(pal.crowdTeamShare).toBeLessThan(0.7);
  });

  it("keeps the exports the rest of the game imports", () => {
    expect(lookForArena("training-camp").id).toBe("workshop");
    expect(lookForArena("training-camp", true).id).toBe("courtyard");
  });
});

describe("the Classic trail is our own (S06)", () => {
  /** The Classic looks up the trail before S06, which followed another game's arena themes in its order. */
  const BEFORE = ["meadow", "swamp", "bone", "snow", "forge", "mystic", "workshop", "royal", "ice", "jungle", "neon"];
  const now = ARENAS.map((a) => lookForArena(a.id).id);

  it("keeps every arena id, so saves, replays and friend games find their arena", () => {
    expect(ARENAS.map((a) => a.id)).toEqual([
      "training-camp", "goblin-stadium", "bone-pit", "barbarian-bowl", "pekka-playhouse", "spell-valley",
      "builders-workshop", "royal-arena", "frozen-peak", "jungle-arena", "legendary-peak",
    ]);
    expect(ARENAS.map((a) => a.trophies)).toEqual([0, 100, 200, 400, 700, 1000, 1300, 1600, 2000, 2400, 3000]);
  });

  it("climbs from the kite workshop to the kite festival, every arena its own place with its own far set", () => {
    expect(ARENAS.map((a) => a.name)).toEqual([
      "Kite Workshop", "Pebble Lighthouse", "Windmill Gate", "Lavender Fields", "Firefly Marsh", "Treehouse Woods",
      "Glass Kilns", "Penguin Bay", "Marble Run", "Sledge Hill", "Kite Festival",
    ]);
    expect(new Set(now).size).toBe(ARENAS.length);
    const kits = ARENAS.map((a) => lookForArena(a.id).backdrop);
    expect(new Set(kits).size).toBe(ARENAS.length);
    // None of them is a Golden Age set.
    const golden = new Set(ARENAS.map((a) => lookForArena(a.id, true).backdrop));
    for (const k of kits) expect(golden.has(k), k).toBe(false);
  });

  it("moved every place and broke every old run: no look where it stood, no two neighbours that were neighbours", () => {
    for (let i = 0; i < now.length; i++) expect(now[i], `arena ${i}`).not.toBe(BEFORE[i]);
    const pair = (a: string, b: string): string => [a, b].sort().join("+");
    const oldPairs = new Set(BEFORE.slice(1).map((l, i) => pair(BEFORE[i], l)));
    for (let i = 1; i < now.length; i++) expect(oldPairs.has(pair(now[i - 1], now[i])), `${now[i - 1]} then ${now[i]}`).toBe(false);
  });

  it("names are short and friendly: two words, our own", () => {
    for (const a of ARENAS) {
      expect(a.name.split(" ")).toHaveLength(2);
      expect(a.name.length).toBeLessThanOrEqual(17);
    }
  });
});
