import { describe, expect, it } from "vitest";
import { CHALLENGES, TRIAL_CHALLENGES } from "../game/challenges";
import { EID_CREST, KEEPSAKES_KEY, keepsakesOwned } from "./keepsakes";
import { memoryKV } from "./kv";
import { FLAIR_KEY, passRewards } from "./pass";
import { isProgressKey } from "./saveKeys";
import { applySave, decodeSave, encodeSave, gatherSave, readSaveJson, type SaveStore } from "./saveCode";
import {
  BANNER_IDS,
  DEFAULT_LOOKS,
  LOOKS,
  LOOK_SLOTS,
  OUTFIT_IDS,
  TRIM_IDS,
  WARDROBE_KEY,
  autoTrim,
  countChallengesWon,
  isKeepsakeLook,
  loadWardrobe,
  looksIn,
  ownedIn,
  resolveLooks,
  sanitizeChoice,
  saveWardrobe,
  shownIn,
  surpriseMe,
  type LookFacts,
} from "./wardrobe";

const NEW: LookFacts = { reached: 0, challengesWon: 0, passFlair: 0 };
const ALL: LookFacts = { reached: 3000, challengesWon: 99, passFlair: 2 };

describe("the wardrobe's looks", () => {
  it("are a small set in three kinds, each with one look owned from the start", () => {
    for (const slot of LOOK_SLOTS) {
      const looks = looksIn(slot);
      expect(looks.length).toBeGreaterThanOrEqual(4);
      // Round 9 (S38): the Adventure Trail's six Gatekeepers each give one look;
      // (S41) Four Banners adds three: the banners are nine.
      expect(looks.length).toBeLessThanOrEqual(9);
      expect(looks[0].earn).toEqual([{ from: "start" }]);
    }
    expect(looksIn("trim").map((l) => l.id)).toEqual([...TRIM_IDS]);
    expect(looksIn("banner").map((l) => l.id)).toEqual([...BANNER_IDS]);
    expect(looksIn("outfit").map((l) => l.id)).toEqual([...OUTFIT_IDS]);
  });

  it("are earned on the Trophy Trail, in Challenges, on the Crown Pass, from the Gatekeepers and in Four Banners, or given as a keepsake, never bought", () => {
    // Round 7 (S50) added the keepsake: the Eid crest, given once at Eid and kept.
    // Round 9 (S38): the Adventure Trail's Gatekeepers each give one look;
    // (S41) a finished Four Banners run earns its looks.
    const sources = new Set(LOOKS.flatMap((l) => l.earn.map((e) => e.from)));
    expect([...sources].sort()).toEqual(["banners", "challenges", "gate", "keepsake", "pass", "start", "trail"]);
    for (const l of LOOKS) for (const e of l.earn) expect(["start", "trail", "challenges", "pass", "keepsake", "gate", "banners"]).toContain(e.from);
  });

  it("Four Banners: any finished run earns the pennants; the full run the four squares and emerald", () => {
    const ids = (f: LookFacts) => [...ownedIn("banner", f), ...ownedIn("trim", f)].map((l) => l.id);
    expect(ids({ ...NEW, bannerRuns: { two: 0, four: 0 } })).toEqual(["usual", "stone"]);
    expect(ids({ ...NEW, bannerRuns: { two: 1, four: 0 } })).toEqual(["usual", "pennants", "stone"]);
    expect(ids({ ...NEW, bannerRuns: { two: 0, four: 2 } })).toEqual(["usual", "pennants", "quarters", "stone", "emerald"]);
    // Only worn while owned.
    expect(resolveLooks({ banner: "quarters", trim: "emerald" }, { ...NEW, bannerRuns: { two: 3, four: 0 } })).toEqual(DEFAULT_LOOKS);
  });

  it("carry no grade, no 'limited' and no price: a name and where it is earned, nothing else", () => {
    for (const l of LOOKS) {
      expect(Object.keys(l).sort()).toEqual(["earn", "id", "name", "slot"]);
      for (const word of l.name) expect(word).not.toMatch(/rare|epic|legend|limited|exclusive|premium|gem|price|buy|نادر|أسطوري|محدود|حصري/i);
    }
  });

  it("the Crown Pass trims are the tower decoration it already pays, at the same tiers", () => {
    const flairTiers = Array.from({ length: 30 }, (_, i) => i + 1).flatMap((t) =>
      passRewards(t).flatMap((r) => (r.kind === "flair" ? [r.tier] : [])),
    );
    expect(flairTiers.sort()).toEqual([1, 2]);
    expect(ownedIn("trim", { ...NEW, passFlair: 1 }).map((l) => l.id)).toEqual(["stone", "gold"]);
    expect(ownedIn("trim", { ...NEW, passFlair: 2 }).map((l) => l.id)).toEqual(["stone", "gold", "ruby"]);
  });

  it("the Trophy Trail trims open where the towers were gilded before (600 and 1,200)", () => {
    expect(ownedIn("trim", { ...NEW, reached: 599 }).map((l) => l.id)).toEqual(["stone"]);
    expect(ownedIn("trim", { ...NEW, reached: 600 }).map((l) => l.id)).toEqual(["stone", "gold"]);
    expect(ownedIn("trim", { ...NEW, reached: 1200 }).map((l) => l.id)).toEqual(["stone", "gold", "ruby"]);
  });

  it("every look can be earned: everything but a keepsake is owned at the top of the trail with the challenges won and a Four Banners run", () => {
    // Since round 7 (S50) one look is a keepsake, given at Eid, not earned on the trail.
    const most: LookFacts = {
      reached: 3000,
      challengesWon: CHALLENGES.length + TRIAL_CHALLENGES.length,
      passFlair: 0,
      gates: ["gk1", "gk2", "gk3", "gk4", "gk5", "gk6"],
      bannerRuns: { two: 0, four: 1 },
    };
    for (const slot of LOOK_SLOTS) expect(ownedIn(slot, most)).toEqual(looksIn(slot).filter((l) => !isKeepsakeLook(l)));
    const withCrest: LookFacts = { ...most, keepsakes: [EID_CREST] };
    for (const slot of LOOK_SLOTS) expect(ownedIn(slot, withCrest)).toEqual(looksIn(slot));
  });
});

describe("challenges won", () => {
  it("count each listed challenge and trial once; the guided first battle and unknown ids do not count", () => {
    expect(countChallengesWon(["first-defense", "first-defense", "tutorial", "made-up", TRIAL_CHALLENGES[0].id])).toBe(2);
    expect(countChallengesWon([])).toBe(0);
  });
});

describe("what the towers wear", () => {
  it("with nothing chosen: the trim the towers had before the wardrobe, and the usual banner and outfit", () => {
    expect(resolveLooks({}, NEW)).toEqual(DEFAULT_LOOKS);
    expect(resolveLooks({}, { ...NEW, reached: 700 })).toEqual({ ...DEFAULT_LOOKS, trim: "gold" });
    expect(resolveLooks({}, { ...NEW, passFlair: 2 })).toEqual({ ...DEFAULT_LOOKS, trim: "ruby" });
    // Copper and Marble are only worn when chosen.
    expect(autoTrim(ALL)).toBe("ruby");
  });

  it("a choice the child owns is worn; one they do not own falls back, never a look they lack", () => {
    expect(resolveLooks({ trim: "stone", banner: "stripes", outfit: "forest" }, { ...NEW, reached: 1300 })).toEqual({
      trim: "stone",
      banner: "stripes",
      outfit: "forest",
    });
    expect(resolveLooks({ trim: "marble", banner: "tree", outfit: "plum" }, { ...NEW, reached: 700 })).toEqual({
      trim: "gold",
      banner: "usual",
      outfit: "usual",
    });
  });

  it("a season reset never takes a look away: owning reads the best trophies ever reached", () => {
    const facts: LookFacts = { reached: 1250, challengesWon: 0, passFlair: 0 };
    expect(resolveLooks({ trim: "ruby" }, facts).trim).toBe("ruby");
  });
});

describe("Surprise me", () => {
  it("only ever picks looks the child owns, and changes each slot that has another look", () => {
    const facts: LookFacts = { reached: 700, challengesWon: 3, passFlair: 0 };
    const owned = Object.fromEntries(LOOK_SLOTS.map((s) => [s, ownedIn(s, facts).map((l) => l.id)]));
    let now = resolveLooks({}, facts);
    for (let i = 0; i < 200; i++) {
      const seed = (i * 0.618) % 1;
      const next = surpriseMe(now, facts, () => seed);
      for (const slot of LOOK_SLOTS) {
        expect(owned[slot]).toContain(next[slot]);
        if (owned[slot].length > 1) expect(next[slot]).not.toBe(now[slot]);
      }
      now = next;
    }
  });

  it("with one look in a slot, that slot stays as it is", () => {
    expect(surpriseMe(DEFAULT_LOOKS, NEW, () => 0.5)).toEqual(DEFAULT_LOOKS);
  });
});

describe("the stored choice", () => {
  it("keeps known looks only; anything else is dropped", () => {
    expect(sanitizeChoice({ trim: "gold", banner: "skull", outfit: 3, extra: 1 })).toEqual({ trim: "gold" });
    expect(sanitizeChoice(null)).toEqual({});
    expect(sanitizeChoice([1, 2])).toEqual({});
    const kv = memoryKV({ [WARDROBE_KEY]: "{not json" });
    expect(loadWardrobe(kv)).toEqual({});
    saveWardrobe({ trim: "copper", banner: "tree", outfit: "sea" }, kv);
    expect(JSON.parse(kv.data[WARDROBE_KEY])).toEqual({ trim: "copper", banner: "tree", outfit: "sea" });
    expect(loadWardrobe(kv)).toEqual({ trim: "copper", banner: "tree", outfit: "sea" });
  });

  it("is progress: it travels in save codes, with the facts that own its looks", () => {
    expect(isProgressKey(WARDROBE_KEY)).toBe(true);
    for (const k of ["cr-clone-trophies", "cr-clone-achievements", "cr-clone-season", "cr-clone-challenges-done", FLAIR_KEY]) {
      expect(isProgressKey(k), k).toBe(true);
    }
  });
});

/** A localStorage stand-in for the save code. */
function device(seed: Record<string, string> = {}): SaveStore & { data: Record<string, string> } {
  const kv = memoryKV(seed);
  return {
    data: kv.data,
    getItem: kv.getItem,
    setItem: kv.setItem,
    removeItem: (k) => void delete kv.data[k],
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i) => Object.keys(kv.data)[i] ?? null,
  };
}

describe("chosen looks move to a new tablet in a save code", () => {
  it("a code made here carries the choice and loads it on another tablet", async () => {
    const a = device({ "cr-clone-trophies": "1300", [WARDROBE_KEY]: JSON.stringify({ trim: "stone", banner: "stripes", outfit: "forest" }) });
    const code = await encodeSave(gatherSave(a, 1_800_000_000_000));
    const back = await decodeSave(code);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.dropped).toEqual([]);
    const b = device({ "cr-clone-trophies": "5" });
    expect(applySave(b, back.data).ok).toBe(true);
    expect(loadWardrobe(b)).toEqual({ trim: "stone", banner: "stripes", outfit: "forest" });
    expect(b.data["cr-clone-trophies"]).toBe("1300");
  });

  it("a code from before the wardrobe loads, and the tablet's old choice goes with the rest of its progress", async () => {
    // What a 6a916e7 build writes: progress keys only, no wardrobe.
    const old = readSaveJson({ g: "crown-rush", v: 1, t: 1, k: { "cr-clone-trophies": "700", "cr-clone-tower-flair": "1" } });
    expect(old.ok).toBe(true);
    if (!old.ok) return;
    const b = device({ [WARDROBE_KEY]: JSON.stringify({ trim: "marble" }) });
    expect(applySave(b, old.data).ok).toBe(true);
    expect(b.data[WARDROBE_KEY]).toBeUndefined();
    expect(loadWardrobe(b)).toEqual({});
    // With nothing chosen, its towers wear the Gold trim they had.
    expect(resolveLooks(loadWardrobe(b), { reached: 700, challengesWon: 0, passFlair: 1 }).trim).toBe("gold");
  });
});

describe("the Eid crest, a keepsake banner (S50)", () => {
  const crest = LOOKS.find((l) => l.slot === "banner" && l.id === "crest")!;

  it("is a banner given only as a keepsake, and the wardrobe shows it only once the child has it", () => {
    expect(crest.earn).toEqual([{ from: "keepsake", id: EID_CREST }]);
    expect(isKeepsakeLook(crest)).toBe(true);
    expect(LOOKS.filter(isKeepsakeLook)).toEqual([crest]);
    expect(shownIn("banner", ALL).map((l) => l.id)).not.toContain("crest");
    expect(shownIn("banner", { ...NEW, keepsakes: [EID_CREST] }).map((l) => l.id)).toEqual([...BANNER_IDS]);
    // Every other look shows as before, earned or not.
    expect(shownIn("trim", NEW)).toEqual(looksIn("trim"));
    expect(shownIn("banner", NEW).map((l) => l.id)).toEqual(["usual", "stripes", "diamonds", "chevrons", "tree", "kite", "pennants", "quarters"]);
  });

  it("dresses the towers only while the child has it (Classic passes no keepsakes)", () => {
    const choice = sanitizeChoice({ banner: "crest" });
    expect(choice).toEqual({ banner: "crest" });
    expect(resolveLooks(choice, { ...ALL, keepsakes: [EID_CREST] }).banner).toBe("crest");
    expect(resolveLooks(choice, ALL).banner).toBe("usual");
    expect(resolveLooks(choice, { ...ALL, keepsakes: [] }).banner).toBe("usual");
  });

  it("Surprise me picks it only when the child has it", () => {
    const now = { ...DEFAULT_LOOKS };
    for (let i = 0; i < 20; i++) expect(surpriseMe(now, NEW, () => i / 20).banner).toBe("usual");
    const got = new Set<string>();
    for (let i = 0; i < 20; i++) got.add(surpriseMe(now, { ...NEW, keepsakes: [EID_CREST] }, () => i / 20).banner);
    expect([...got]).toEqual(["crest"]);
  });

  it("travels in a save code with the banner chosen, and a code without it leaves no crest", async () => {
    const a = device({
      "cr-clone-trophies": "40",
      [KEEPSAKES_KEY]: JSON.stringify({ [EID_CREST]: "eid-1447-10" }),
      [WARDROBE_KEY]: JSON.stringify({ banner: "crest" }),
    });
    expect(isProgressKey(KEEPSAKES_KEY)).toBe(true);
    const back = await decodeSave(await encodeSave(gatherSave(a, 1_800_000_000_000)));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.dropped).toEqual([]);
    const b = device({ "cr-clone-trophies": "5" });
    expect(applySave(b, back.data).ok).toBe(true);
    expect(keepsakesOwned(b)).toEqual([EID_CREST]);
    expect(loadWardrobe(b)).toEqual({ banner: "crest" });
    expect(resolveLooks(loadWardrobe(b), { ...NEW, keepsakes: keepsakesOwned(b) }).banner).toBe("crest");
  });
});

describe("the Gatekeepers' looks (S38)", () => {
  it("each Gatekeeper gives the look the trail names, owned once beaten and kept", async () => {
    const { GATEKEEPERS } = await import("../content/adventure");
    for (const g of GATEKEEPERS) {
      const def = LOOKS.find((l) => l.slot === g.look.slot && l.id === g.look.id);
      expect(def, `${g.id} ${g.look.id}`).toBeDefined();
      expect(def!.earn).toEqual([{ from: "gate", gate: g.id }]);
      expect(ownedIn(g.look.slot, NEW).map((l) => l.id)).not.toContain(g.look.id);
      expect(ownedIn(g.look.slot, { ...NEW, gates: [g.id] }).map((l) => l.id)).toContain(g.look.id);
    }
    // Six looks, six Gatekeepers, none shared.
    expect(new Set(GATEKEEPERS.map((g) => `${g.look.slot}:${g.look.id}`)).size).toBe(6);
  });

  it("a chosen Gatekeeper look dresses the towers only while it is owned", () => {
    const choice = sanitizeChoice({ trim: "jade", banner: "kite", outfit: "olive" });
    expect(choice).toEqual({ trim: "jade", banner: "kite", outfit: "olive" });
    expect(resolveLooks(choice, { ...NEW, gates: ["gk1", "gk5", "gk6"] })).toEqual({ trim: "jade", banner: "kite", outfit: "olive" });
    expect(resolveLooks(choice, NEW)).toEqual(DEFAULT_LOOKS);
  });
});
