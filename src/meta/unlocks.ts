/**
 * Feature unlocks along the trophy trail. New players start with the plain
 * ladder; extra modes and loadout choices open up arena by arena, so the
 * menus grow with the player instead of all landing on day one.
 *
 * Arena numbers are trophy-road indices (0 = Practice Meadow). A feature
 * stays unlocked once the player has reached its arena, even if trophies
 * later drop (losses, the season soft reset).
 *
 * Two features open earlier, one at a time, each with its own moment on
 * Home: Sandbox when the guided first battle ends, Challenges after the
 * first trophy win (EARLY_GATE). The party modes (Triple, Mega, Crazy) are
 * open from the start, the same as in a friend game, so the locks match.
 *
 * "Seen" state ('cr-clone-seen-unlocks') drives the one-time toast and the
 * NEW badge. A save that predates this file is seeded with everything it
 * already has, so long-time players are not flooded with toasts for
 * features they have always had.
 */
import { arenaIndexAt } from "./arenas";

export type Feature =
  | "sandbox"
  | "challenges"
  | "towerTroops"
  | "abilities"
  | "triple"
  | "mirror"
  | "mega"
  | "crazy"
  | "draft";

/** The arena index at which each feature opens. */
export const FEATURE_ARENA: Readonly<Record<Feature, number>> = Object.freeze({
  sandbox: 1,
  challenges: 1,
  towerTroops: 2,
  abilities: 3,
  // Friend games offer these three from the first day: so does Battle setup.
  triple: 0,
  mirror: 4,
  mega: 0,
  crazy: 0,
  draft: 5,
});

/** What the unlocks look at: the arena reached, and two first steps. */
export interface UnlockFacts {
  /** The highest arena reached (reachedArenaIndex). */
  arena: number;
  /** The guided first battle is done (finished or skipped). */
  tutored: boolean;
  /** Trophy battles won (meta/firstSteps.ts). */
  trophyWins: number;
}

/** A feature that can open before its arena, and on which first step. */
export const EARLY_GATE: Readonly<Partial<Record<Feature, "tutorial" | "trophyWin">>> = Object.freeze({
  sandbox: "tutorial",
  challenges: "trophyWin",
});

/** A bare arena index reads as that arena with no first steps taken. */
function facts(at: number | UnlockFacts): UnlockFacts {
  return typeof at === "number" ? { arena: at, tutored: false, trophyWins: 0 } : at;
}

/** Only the arena counts (the seed for a save that predates the seen state). */
const arenaOnly = (at: number | UnlockFacts): UnlockFacts => ({ arena: facts(at).arena, tutored: false, trophyWins: 0 });

export const FEATURES = Object.keys(FEATURE_ARENA) as Feature[];

/** English / Arabic display names (toasts and lock captions). */
export const FEATURE_LABEL: Readonly<Record<Feature, readonly [string, string]>> = Object.freeze({
  sandbox: ["Sandbox", "ساحة التجربة"],
  challenges: ["Challenges", "التحديات"],
  towerTroops: ["Tower troops", "حماة الأبراج"],
  abilities: ["King's abilities", "قدرات الملك"],
  triple: ["Triple Sparks", "الشرارات الثلاثية"],
  mirror: ["Mirror Match", "مباراة المرآة"],
  mega: ["Mega Sparks", "الشرارات الهائلة"],
  crazy: ["Crazy mode", "نمط الجنون"],
  draft: ["Draft", "الانتقاء"],
});

/** The arena index a feature needs. */
export function featureArena(f: Feature): number {
  return FEATURE_ARENA[f];
}

/** True once the player has reached the feature's arena, or taken its first step (EARLY_GATE). */
export function featureUnlocked(f: Feature, at: number | UnlockFacts): boolean {
  const x = facts(at);
  if (x.arena >= FEATURE_ARENA[f]) return true;
  const gate = EARLY_GATE[f];
  if (gate === "tutorial") return x.tutored;
  if (gate === "trophyWin") return x.trophyWins >= 1;
  return false;
}

/** Every feature open now, in declaration order. */
export function unlockedFeatures(at: number | UnlockFacts): Feature[] {
  return FEATURES.filter((f) => featureUnlocked(f, at));
}

/**
 * The one feature still ahead that opens next: the first steps (Sandbox,
 * then Challenges) before any arena, then by arena. null when all are open.
 */
export function nextUnlock(at: number | UnlockFacts): Feature | null {
  const order = (f: Feature): number =>
    EARLY_GATE[f] === "tutorial" ? -2 : EARLY_GATE[f] === "trophyWin" ? -1 : FEATURE_ARENA[f];
  const ahead = FEATURES.filter((f) => !featureUnlocked(f, at)).sort((a, b) => order(a) - order(b));
  return ahead[0] ?? null;
}

/** The feature gating an in-match game mode (null = always open). */
export function modeFeature(modeId: string): Feature | null {
  switch (modeId) {
    case "sandbox":
    case "triple":
    case "mirror":
    case "mega":
    case "crazy":
      return modeId;
    default:
      return null;
  }
}

/**
 * The highest arena the player has stood in: the current trophies or the
 * best ever recorded, whichever is higher.
 */
export function reachedArenaIndex(trophies: number, bestTrophies = 0): number {
  return arenaIndexAt(Math.max(trophies, bestTrophies));
}

// ---- Seen / NEW state --------------------------------------------------------

export const SEEN_UNLOCKS_KEY = "cr-clone-seen-unlocks";

export interface SeenUnlocks {
  /** Features whose "unlocked!" toast has been shown. */
  toasted: Feature[];
  /** Features the player has looked at (NEW badge cleared). */
  seen: Feature[];
}

const isFeature = (v: unknown): v is Feature =>
  typeof v === "string" && (FEATURES as string[]).includes(v);

/**
 * Parse the stored state. Nothing stored yet means this save predates
 * unlocks: everything its arena already opened counts as toasted and seen
 * (a first step's feature still gets its own moment).
 */
export function parseSeen(raw: string | null, at: number | UnlockFacts): SeenUnlocks {
  if (raw) {
    try {
      const v = JSON.parse(raw) as Partial<SeenUnlocks> | null;
      if (v && typeof v === "object") {
        return {
          toasted: Array.isArray(v.toasted) ? v.toasted.filter(isFeature) : [],
          seen: Array.isArray(v.seen) ? v.seen.filter(isFeature) : [],
        };
      }
    } catch {
      // corrupt: fall through to the seed
    }
  }
  const have = unlockedFeatures(arenaOnly(at));
  return { toasted: [...have], seen: [...have] };
}

/** Unlocked features still owed their one-time toast. */
export function pendingToasts(state: SeenUnlocks, at: number | UnlockFacts): Feature[] {
  return unlockedFeatures(at).filter((f) => !state.toasted.includes(f));
}

/** Unlocked but not yet looked at: show a NEW badge. */
export function isNew(f: Feature, state: SeenUnlocks, at: number | UnlockFacts): boolean {
  return featureUnlocked(f, at) && !state.seen.includes(f);
}

const union = (a: readonly Feature[], b: readonly Feature[]): Feature[] => [...new Set([...a, ...b])];

export function markToasted(state: SeenUnlocks, fs: readonly Feature[]): SeenUnlocks {
  return { ...state, toasted: union(state.toasted, fs) };
}

/** Clear the NEW badge; only features that are actually unlocked are recorded. */
export function markSeen(state: SeenUnlocks, fs: readonly Feature[], at: number | UnlockFacts): SeenUnlocks {
  return { ...state, seen: union(state.seen, fs.filter((f) => featureUnlocked(f, at))) };
}

export interface SeenStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSeen(storage: SeenStorage | null, at: number | UnlockFacts): SeenUnlocks {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(SEEN_UNLOCKS_KEY) ?? null;
  } catch {
    raw = null;
  }
  const state = parseSeen(raw, at);
  // Persist the seed straight away so it is computed only once.
  if (raw === null) saveSeen(storage, state);
  return state;
}

export function saveSeen(storage: SeenStorage | null, state: SeenUnlocks): void {
  try {
    storage?.setItem(SEEN_UNLOCKS_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: the badge just shows again next time
  }
}
