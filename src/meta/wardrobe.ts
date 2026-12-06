/**
 * The Tower wardrobe (S36): looks for your own towers that change how they
 * look and nothing else. Three kinds: the trim (string courses, merlon
 * caps, finials), the banner pattern and the crew's outfit. Every stat
 * stays the same: looks live in the drawing code only, never in src/game.
 *
 * Looks are EARNED, never sold: on the Trophy Trail (the best trophies
 * ever reached, so a season reset never takes one away), by winning
 * Challenges, on the Crown Pass (its tower decoration: the trims the
 * pass already paid, read from 'cr-clone-tower-flair'), from the
 * Adventure Trail's Gatekeepers (S38, 'cr-clone-adventure') and by
 * finishing a Four Banners run (S41, 'cr-clone-banners'). There is no
 * currency, no rarity grade and no "limited" look: what is earned stays.
 *
 * Owning is worked out from progress the save code already carries
 * (trophies, achievements, season, challenges won, the pass's flair), so
 * nothing new has to be stored to own a look. Only the CHOICE is stored,
 * in 'cr-clone-wardrobe' (progress class: it travels in save codes). With
 * no choice stored, the trim is the best of Gold and Gold-and-ruby the
 * child has, as the towers looked before the wardrobe, and the banner and
 * outfit are the usual ones. A choice the child does not own (a hand-made
 * code) falls back the same way.
 */
import { CHALLENGES, TRIAL_CHALLENGES } from "../game/challenges";
import type { GatekeeperId } from "../content/adventure";
import { EID_CREST, type KeepsakeId } from "./keepsakes";
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const WARDROBE_KEY = "cr-clone-wardrobe";

export type LookSlot = "trim" | "banner" | "outfit";
export const LOOK_SLOTS: readonly LookSlot[] = ["trim", "banner", "outfit"];

export const TRIM_IDS = ["stone", "gold", "ruby", "copper", "marble", "bronze", "silver", "jade", "emerald"] as const;
export const BANNER_IDS = ["usual", "stripes", "diamonds", "chevrons", "tree", "crest", "kite", "pennants", "quarters"] as const;
export const OUTFIT_IDS = ["usual", "forest", "sea", "plum", "olive", "violet"] as const;
export type TrimId = (typeof TRIM_IDS)[number];
export type BannerId = (typeof BANNER_IDS)[number];
export type OutfitId = (typeof OUTFIT_IDS)[number];

/** Where a look is earned. */
export type Earn =
  | { from: "start" }
  | { from: "trail"; trophies: number }
  | { from: "challenges"; wins: number }
  | { from: "pass"; flair: 1 | 2 }
  /** A keepsake (meta/keepsakes.ts): given once, kept forever, and shown only once the child has it. */
  | { from: "keepsake"; id: KeepsakeId }
  /** An Adventure Trail Gatekeeper beaten (meta/adventureProgress.ts, S38). */
  | { from: "gate"; gate: GatekeeperId }
  /**
   * A Four Banners run finished (meta/fourBanners.ts, S41): size 2 is any
   * finished run (a Four Banners run plants two banners and more), size 4
   * only a finished Four Banners run.
   */
  | { from: "banners"; size: 2 | 4 };

export interface LookDef {
  slot: LookSlot;
  id: string;
  /** Its name, in the edition's language (tr picks one). */
  name: [string, string];
  /** Any one of these earns it. */
  earn: readonly Earn[];
}

const START: readonly Earn[] = [{ from: "start" }];

/**
 * Every look, in the order the wardrobe shows them. The Trophy Trail and
 * Crown Pass trims are the tower decoration that already existed (600 and
 * 1,200 trophies, pass tiers 10 and 30); the rest are new.
 */
export const LOOKS: readonly LookDef[] = [
  { slot: "trim", id: "stone", name: ["Stone", "حجر"], earn: START },
  { slot: "trim", id: "gold", name: ["Gold", "ذهب"], earn: [{ from: "trail", trophies: 600 }, { from: "pass", flair: 1 }] },
  { slot: "trim", id: "ruby", name: ["Gold and ruby", "ذهب وياقوت"], earn: [{ from: "trail", trophies: 1200 }, { from: "pass", flair: 2 }] },
  { slot: "trim", id: "copper", name: ["Copper", "نحاس"], earn: [{ from: "challenges", wins: 8 }] },
  { slot: "trim", id: "marble", name: ["Marble", "رخام"], earn: [{ from: "trail", trophies: 2000 }] },
  // The Adventure Trail's Gatekeepers (S38): each gives one look the first time.
  { slot: "trim", id: "bronze", name: ["Bronze", "برونز"], earn: [{ from: "gate", gate: "gk2" }] },
  { slot: "trim", id: "silver", name: ["Silver", "فضة"], earn: [{ from: "gate", gate: "gk3" }] },
  { slot: "trim", id: "jade", name: ["Jade", "يشم"], earn: [{ from: "gate", gate: "gk5" }] },
  // Four Banners (S41): a green stone for finishing the full run.
  { slot: "trim", id: "emerald", name: ["Emerald", "زمرّد"], earn: [{ from: "banners", size: 4 }] },
  { slot: "banner", id: "usual", name: ["Usual", "المعتاد"], earn: START },
  { slot: "banner", id: "stripes", name: ["Stripes", "خطوط"], earn: [{ from: "trail", trophies: 200 }] },
  { slot: "banner", id: "diamonds", name: ["Diamonds", "معيّنات"], earn: [{ from: "challenges", wins: 2 }] },
  { slot: "banner", id: "chevrons", name: ["Arrows", "أسهم"], earn: [{ from: "trail", trophies: 1000 }] },
  { slot: "banner", id: "tree", name: ["Tree", "شجرة"], earn: [{ from: "challenges", wins: 5 }] },
  // The Eid keepsake (S50): a rosette over a band of diamonds. Golden Age only.
  { slot: "banner", id: "crest", name: ["Eid crest", "شعار العيد"], earn: [{ from: "keepsake", id: EID_CREST }] },
  // The last Gatekeeper's look (S38): a kite with a ribbon tail.
  { slot: "banner", id: "kite", name: ["Kite", "طائرة ورقية"], earn: [{ from: "gate", gate: "gk6" }] },
  // Four Banners (S41): two small pennants for any finished run, four squares for the full one.
  { slot: "banner", id: "pennants", name: ["Pennants", "رايات صغيرة"], earn: [{ from: "banners", size: 2 }] },
  { slot: "banner", id: "quarters", name: ["Four squares", "أربعة مربعات"], earn: [{ from: "banners", size: 4 }] },
  { slot: "outfit", id: "usual", name: ["Usual", "المعتاد"], earn: START },
  { slot: "outfit", id: "forest", name: ["Forest", "غابة"], earn: [{ from: "trail", trophies: 400 }] },
  { slot: "outfit", id: "sea", name: ["Sea", "بحر"], earn: [{ from: "challenges", wins: 3 }] },
  { slot: "outfit", id: "plum", name: ["Plum", "برقوق"], earn: [{ from: "trail", trophies: 1600 }] },
  { slot: "outfit", id: "olive", name: ["Olive", "زيتوني"], earn: [{ from: "gate", gate: "gk1" }] },
  { slot: "outfit", id: "violet", name: ["Violet", "بنفسجي"], earn: [{ from: "gate", gate: "gk4" }] },
];

export function lookDef(slot: LookSlot, id: string): LookDef | undefined {
  return LOOKS.find((l) => l.slot === slot && l.id === id);
}

export function looksIn(slot: LookSlot): LookDef[] {
  return LOOKS.filter((l) => l.slot === slot);
}

/**
 * The trim the Crown Pass's tower decoration pays (flair 1 or 2), so the
 * pass and its month-end payout name it as the wardrobe does.
 */
export function passTrim(flair: number): LookDef {
  const def = LOOKS.find((l) => l.slot === "trim" && l.earn.some((e) => e.from === "pass" && e.flair === flair));
  if (!def) throw new Error(`no trim for pass flair ${flair}`);
  return def;
}

// ---- Owning -------------------------------------------------------------------------

/** What owning looks at: all of it already travels in a save code. */
export interface LookFacts {
  /** The best trophies ever reached (current, lifetime best, season best). */
  reached: number;
  /** Challenges and card trials won at least once. */
  challengesWon: number;
  /** The tower decoration the Crown Pass paid: 0, 1 (Gold) or 2 (Gold and ruby). */
  passFlair: number;
  /**
   * The keepsakes the child has (meta/keepsakes.ts). The Golden Age passes
   * them; Classic passes none, so a keepsake look never shows or dresses a
   * tower there.
   */
  keepsakes?: readonly KeepsakeId[];
  /** The Adventure Trail's Gatekeepers beaten (S38); none when absent. */
  gates?: readonly GatekeeperId[];
  /** Four Banners runs finished, by size (meta/fourBanners.ts); none when absent. */
  bannerRuns?: { two: number; four: number };
}

const CHALLENGE_IDS = new Set([...CHALLENGES, ...TRIAL_CHALLENGES].map((c) => c.id));

/** Challenges won, from the stored list of cleared ids (the guided first battle is not one). */
export function countChallengesWon(done: Iterable<string>): number {
  let n = 0;
  for (const id of new Set(done)) if (CHALLENGE_IDS.has(id)) n++;
  return n;
}

export function earned(e: Earn, f: LookFacts): boolean {
  switch (e.from) {
    case "start":
      return true;
    case "trail":
      return f.reached >= e.trophies;
    case "challenges":
      return f.challengesWon >= e.wins;
    case "pass":
      return f.passFlair >= e.flair;
    case "keepsake":
      return (f.keepsakes ?? []).includes(e.id);
    case "gate":
      return (f.gates ?? []).includes(e.gate);
    case "banners": {
      const runs = f.bannerRuns ?? { two: 0, four: 0 };
      return e.size === 4 ? runs.four > 0 : runs.two + runs.four > 0;
    }
  }
}

/** A look that is only ever a keepsake: never announced, it shows in the wardrobe only once the child has it. */
export function isKeepsakeLook(def: LookDef): boolean {
  return def.earn.length > 0 && def.earn.every((e) => e.from === "keepsake");
}

/** The looks the wardrobe shows in a slot: every look, except a keepsake the child does not have. */
export function shownIn(slot: LookSlot, f: LookFacts): LookDef[] {
  return looksIn(slot).filter((l) => !isKeepsakeLook(l) || ownsLook(l, f));
}

export function ownsLook(def: LookDef, f: LookFacts): boolean {
  return def.earn.some((e) => earned(e, f));
}

/** The looks owned in a slot, in wardrobe order (the usual one is always first). */
export function ownedIn(slot: LookSlot, f: LookFacts): LookDef[] {
  return looksIn(slot).filter((l) => ownsLook(l, f));
}

// ---- Choosing -------------------------------------------------------------------------

/** What is stored: a chosen look per slot (missing = the default). */
export interface WardrobeChoice {
  trim?: TrimId;
  banner?: BannerId;
  outfit?: OutfitId;
}

/** The looks a battle draws on your side. */
export interface TowerLooks {
  trim: TrimId;
  banner: BannerId;
  outfit: OutfitId;
}

export const DEFAULT_LOOKS: TowerLooks = { trim: "stone", banner: "usual", outfit: "usual" };

const pick = <T extends string>(ids: readonly T[], v: unknown): T | undefined =>
  typeof v === "string" && (ids as readonly string[]).includes(v) ? (v as T) : undefined;

/** A stored value as a choice: known ids only, anything else dropped. */
export function sanitizeChoice(raw: unknown): WardrobeChoice {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const out: WardrobeChoice = {};
  const trim = pick(TRIM_IDS, r.trim);
  const banner = pick(BANNER_IDS, r.banner);
  const outfit = pick(OUTFIT_IDS, r.outfit);
  if (trim) out.trim = trim;
  if (banner) out.banner = banner;
  if (outfit) out.outfit = outfit;
  return out;
}

export function loadWardrobe(kv: KV | null = defaultKV()): WardrobeChoice {
  return sanitizeChoice(readJson<unknown>(WARDROBE_KEY, null, kv));
}

export function saveWardrobe(choice: WardrobeChoice, kv: KV | null = defaultKV()): void {
  writeJson(WARDROBE_KEY, sanitizeChoice(choice), kv);
}

/** The trim with no choice stored: Gold and ruby, else Gold, else Stone (the towers before the wardrobe). */
export function autoTrim(f: LookFacts): TrimId {
  for (const id of ["ruby", "gold"] as const) if (ownsLook(lookDef("trim", id)!, f)) return id;
  return "stone";
}

/** The looks to draw: each choice the child owns, else the default for that slot. */
export function resolveLooks(choice: WardrobeChoice, f: LookFacts): TowerLooks {
  const owned = (slot: LookSlot, id: string | undefined): boolean => {
    const d = id ? lookDef(slot, id) : undefined;
    return !!d && ownsLook(d, f);
  };
  return {
    trim: choice.trim && owned("trim", choice.trim) ? choice.trim : autoTrim(f),
    banner: choice.banner && owned("banner", choice.banner) ? choice.banner : "usual",
    outfit: choice.outfit && owned("outfit", choice.outfit) ? choice.outfit : "usual",
  };
}

/**
 * "Surprise me": for each slot, one of the looks the child owns, picked
 * with `random` (0..1); a different one from now where there are two or
 * more. Never a look they do not have, and no reveal: the caller shows the
 * result straight away.
 */
export function surpriseMe(now: TowerLooks, f: LookFacts, random: () => number = Math.random): TowerLooks {
  const out = { ...now };
  for (const slot of LOOK_SLOTS) {
    const ids = ownedIn(slot, f)
      .map((l) => l.id)
      .filter((id) => id !== now[slot]);
    if (ids.length === 0) continue;
    const i = Math.min(ids.length - 1, Math.floor(random() * ids.length));
    (out as Record<LookSlot, string>)[slot] = ids[i];
  }
  return out;
}
