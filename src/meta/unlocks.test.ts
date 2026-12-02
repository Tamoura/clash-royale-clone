import { describe, expect, it } from "vitest";
import { ARENAS } from "./arenas";
import {
  FEATURES,
  FEATURE_ARENA,
  FEATURE_LABEL,
  SEEN_UNLOCKS_KEY,
  featureArena,
  featureUnlocked,
  isNew,
  loadSeen,
  markSeen,
  markToasted,
  modeFeature,
  parseSeen,
  pendingToasts,
  reachedArenaIndex,
  unlockedFeatures,
  EARLY_GATE,
  nextUnlock,
  type SeenStorage,
  type UnlockFacts,
} from "./unlocks";

function memStorage(init: Record<string, string> = {}): SeenStorage & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("feature unlock thresholds", () => {
  // Changed on purpose (the calm first Home): Triple, Mega and Crazy open
  // from the start, as they already were in friend games, so the locks match.
  it("opens each feature at its arena", () => {
    expect(FEATURE_ARENA).toEqual({
      sandbox: 1,
      challenges: 1,
      towerTroops: 2,
      abilities: 3,
      triple: 0,
      mirror: 4,
      mega: 0,
      crazy: 0,
      draft: 5,
    });
    for (const f of FEATURES) {
      expect(featureUnlocked(f, featureArena(f) - 1)).toBe(false);
      expect(featureUnlocked(f, featureArena(f))).toBe(true);
      expect(featureUnlocked(f, ARENAS.length - 1)).toBe(true);
    }
  });

  it("a fresh profile has only the modes a friend game offers; Draft needs arena 5", () => {
    expect(unlockedFeatures(0)).toEqual(["triple", "mega", "crazy"]);
    expect(featureUnlocked("crazy", 0)).toBe(true);
    expect(featureUnlocked("draft", 0)).toBe(false);
    expect(featureUnlocked("mirror", 0)).toBe(false);
    expect(featureArena("draft")).toBe(5);
  });

  it("lists features in a stable order as arenas rise", () => {
    expect(unlockedFeatures(1)).toEqual(["sandbox", "challenges", "triple", "mega", "crazy"]);
    expect(unlockedFeatures(3)).toEqual(["sandbox", "challenges", "towerTroops", "abilities", "triple", "mega", "crazy"]);
    expect(unlockedFeatures(5)).toEqual(FEATURES);
  });

  it("maps game modes to their features", () => {
    expect(modeFeature("classic")).toBeNull();
    expect(modeFeature("sandbox")).toBe("sandbox");
    expect(modeFeature("triple")).toBe("triple");
    expect(modeFeature("mega")).toBe("mega");
    expect(modeFeature("mirror")).toBe("mirror");
    expect(modeFeature("crazy")).toBe("crazy");
    expect(modeFeature("nonsense")).toBeNull();
  });

  it("keeps features open after trophies drop below the gate", () => {
    const gate = ARENAS[5].trophies;
    expect(reachedArenaIndex(gate - 50, gate + 10)).toBe(5);
    expect(reachedArenaIndex(0, 0)).toBe(0);
    expect(reachedArenaIndex(ARENAS[2].trophies)).toBe(2);
  });

  it("has a label in both languages for every feature", () => {
    for (const f of FEATURES) {
      const [en, ar] = FEATURE_LABEL[f];
      expect(en.length).toBeGreaterThan(0);
      expect(ar).toMatch(/[؀-ۿ]/);
    }
  });
});

describe("seen unlocks (toast + NEW badge)", () => {
  it("seeds an old save with everything it already has", () => {
    const s = parseSeen(null, 4);
    expect(s.toasted).toEqual(unlockedFeatures(4));
    expect(pendingToasts(s, 4)).toEqual([]);
    expect(FEATURES.some((f) => isNew(f, s, 4))).toBe(false);
    // ...but the arena-5 feature still arrives as new.
    expect(pendingToasts(s, 5)).toEqual(["draft"]);
    expect(isNew("draft", s, 5)).toBe(true);
  });

  it("seeds a fresh profile with the friend-game modes only, so later unlocks toast once", () => {
    let s = parseSeen(null, 0);
    expect(s).toEqual({ toasted: ["triple", "mega", "crazy"], seen: ["triple", "mega", "crazy"] });
    expect(pendingToasts(s, 1)).toEqual(["sandbox", "challenges"]);
    s = markToasted(s, pendingToasts(s, 1));
    expect(pendingToasts(s, 1)).toEqual([]);
    expect(isNew("challenges", s, 1)).toBe(true);
    s = markSeen(s, ["challenges"], 1);
    expect(isNew("challenges", s, 1)).toBe(false);
    expect(isNew("sandbox", s, 1)).toBe(true);
  });

  it("never marks a locked feature as seen", () => {
    const s = markSeen({ toasted: [], seen: [] }, ["draft", "sandbox"], 1);
    expect(s.seen).toEqual(["sandbox"]);
    expect(isNew("draft", s, 5)).toBe(true);
  });

  it("drops unknown and corrupt entries", () => {
    expect(parseSeen('{"toasted":["crazy","bogus",3],"seen":"x"}', 0)).toEqual({ toasted: ["crazy"], seen: [] });
    expect(parseSeen("not json", 1).toasted).toEqual(["sandbox", "challenges", "triple", "mega", "crazy"]);
  });

  it("persists the seed on first load and round-trips", () => {
    const st = memStorage();
    const s = loadSeen(st, 2);
    expect(JSON.parse(st.data[SEEN_UNLOCKS_KEY])).toEqual(s);
    const again = loadSeen(st, 5);
    expect(again).toEqual(s);
    expect(pendingToasts(again, 5)).toEqual(["abilities", "mirror", "draft"]);
  });

  it("survives storage that throws", () => {
    const bad: SeenStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => loadSeen(bad, 3)).not.toThrow();
    expect(loadSeen(null, 0)).toEqual({ toasted: ["triple", "mega", "crazy"], seen: ["triple", "mega", "crazy"] });
  });
});

describe("the calm first Home: first steps open features one at a time", () => {
  const at = (arena: number, tutored: boolean, trophyWins: number): UnlockFacts => ({ arena, tutored, trophyWins });

  it("Sandbox opens when the guided first battle ends, Challenges after the first trophy win", () => {
    expect(featureUnlocked("sandbox", at(0, false, 0))).toBe(false);
    expect(featureUnlocked("sandbox", at(0, true, 0))).toBe(true);
    expect(featureUnlocked("challenges", at(0, true, 0))).toBe(false);
    expect(featureUnlocked("challenges", at(0, true, 1))).toBe(true);
    // Older saves that reached the arena keep both, whatever the record says.
    expect(featureUnlocked("sandbox", at(1, false, 0))).toBe(true);
    expect(featureUnlocked("challenges", at(1, false, 0))).toBe(true);
    // Nothing else opens early.
    expect(featureUnlocked("towerTroops", at(0, true, 9))).toBe(false);
  });

  it("names only the next unlock: Sandbox, then Challenges, then by arena", () => {
    expect(nextUnlock(at(0, false, 0))).toBe("sandbox");
    expect(nextUnlock(at(0, true, 0))).toBe("challenges");
    expect(nextUnlock(at(0, true, 1))).toBe("towerTroops");
    expect(nextUnlock(at(2, true, 3))).toBe("abilities");
    expect(nextUnlock(at(3, true, 3))).toBe("mirror");
    expect(nextUnlock(at(4, true, 3))).toBe("draft");
    expect(nextUnlock(at(ARENAS.length - 1, true, 3))).toBeNull();
    expect(Object.keys(EARLY_GATE).sort()).toEqual(["challenges", "sandbox"]);
  });

  it("a first step's feature is never seeded as seen: it still gets its moment", () => {
    // A save that predates the seen state, read just after the guided battle.
    const s = parseSeen(null, at(0, true, 0));
    expect(s.toasted).not.toContain("sandbox");
    expect(pendingToasts(s, at(0, true, 0))).toEqual(["sandbox"]);
    expect(pendingToasts(markToasted(s, ["sandbox"]), at(0, true, 1))).toEqual(["challenges"]);
  });

  it("the bot only uses tower troops and King's abilities by arena, as before", () => {
    expect(featureUnlocked("towerTroops", 1)).toBe(false);
    expect(featureUnlocked("abilities", 3)).toBe(true);
  });
});
