/**
 * Trophy ladder arenas and per-card unlock thresholds.
 * Combat stats stay in src/game — this is meta identity + gate only.
 */
import { DEFAULT_DECK, type CardId } from "../game/cards";

/** Index of the arena a trophy count stands in (0 = the first arena). */
export function arenaIndexAt(trophies: number): number {
  let idx = 0;
  for (let i = 0; i < ARENAS.length; i++) {
    if (trophies >= ARENAS[i].trophies) idx = i;
  }
  return idx;
}

export interface ArenaDef {
  /** Stored and matched by id (arena looks, saves): never renamed. */
  id: string;
  /**
   * The Classic edition's name, matched to the arena's look: the Classic
   * trail climbs through our own kites-and-pebbles world (S06), from the
   * kite workshop where your first kite is built to the kite festival.
   */
  name: string;
  /** Name in the Islamic edition, where each arena is its own Islamic world. */
  ar: string;
  /** Minimum trophies to stand in this arena. */
  trophies: number;
  /** Cards that become findable in chests at this arena. */
  unlocks: CardId[];
}

/** Ordered low → high. Last band is the cap (full pool). */
export const ARENAS: ArenaDef[] = [
  {
    id: "training-camp",
    name: "Kite Workshop",
    ar: "ساحة التدريب",
    trophies: 0,
    unlocks: [...DEFAULT_DECK],
  },
  {
    id: "goblin-stadium",
    name: "Pebble Lighthouse",
    ar: "واحة النخيل",
    trophies: 100,
    // Round 11: the Lamp Keeper at the lighthouse (the astronomer under the oasis sky).
    unlocks: ["skeletons", "zap", "cannon", "lamp-keeper"],
  },
  {
    id: "bone-pit",
    name: "Windmill Gate",
    ar: "وادي الرمال",
    trophies: 200,
    // Round 11: the Kite Flyer where the windmills turn (the falconer in the
    // desert valley), with the Bats she answers.
    unlocks: ["tombstone", "valkyrie", "bats", "stone-golem", "kite-flyer"],
  },
  {
    id: "barbarian-bowl",
    name: "Lavender Fields",
    ar: "سوق التوابل",
    trophies: 400,
    unlocks: ["hog-rider", "wizard", "gargoyles", "digger"],
  },
  {
    id: "pekka-playhouse",
    name: "Firefly Marsh",
    ar: "قلعة النحاس",
    trophies: 700,
    unlocks: ["prince", "minions", "elixir-collector"],
  },
  {
    id: "spell-valley",
    name: "Treehouse Woods",
    ar: "حدائق الأندلس",
    trophies: 1000,
    unlocks: ["witch", "freeze", "rage"],
  },
  {
    id: "builders-workshop",
    name: "Glass Kilns",
    ar: "دار الصنّاع",
    trophies: 1300,
    // Round 11: the Toymaker among the kilns (the engineer in the house of craftsmen).
    unlocks: ["balloon", "royal-giant", "firecracker", "heal", "toymaker"],
  },
  {
    id: "royal-arena",
    name: "Penguin Bay",
    ar: "قصر الحمراء",
    trophies: 1600,
    unlocks: ["skeleton-army", "ice-wizard", "pekka", "tornado"],
  },
  {
    id: "frozen-peak",
    name: "Marble Run",
    ar: "قمم الأطلس",
    trophies: 2000,
    unlocks: ["electro-wizard", "magic-archer", "princess"],
  },
  {
    id: "jungle-arena",
    name: "Sledge Hill",
    // Round 10: pomegranate orchards of our own (the old name recalled a real place at war for adult readers).
    ar: "بساتين الرمّان",
    trophies: 2400,
    unlocks: ["executioner", "mega-knight", "skeleton-barrel", "mirror"],
  },
  {
    id: "legendary-peak",
    name: "Kite Festival",
    // The city of lanterns, as its lantern-makers' stalls show (it was named
    // for crescents: the game draws and names none).
    ar: "مدينة الفوانيس",
    trophies: 3000,
    unlocks: ["comet"],
  },
];

/** Trophy threshold at which each card becomes findable. */
export const CARD_UNLOCK_TROPHIES: Record<CardId, number> = (() => {
  const out = {} as Record<CardId, number>;
  for (const arena of ARENAS) {
    for (const id of arena.unlocks) out[id] = arena.trophies;
  }
  return out;
})();

/** Arena the player currently stands in (highest band they qualify for). */
export function arenaForTrophies(trophies: number): ArenaDef {
  let current = ARENAS[0];
  for (const a of ARENAS) {
    if (trophies >= a.trophies) current = a;
  }
  return current;
}

/** Next arena above the current band, or null at the peak. */
export function nextArena(trophies: number): ArenaDef | null {
  const cur = arenaForTrophies(trophies);
  const i = ARENAS.findIndex((a) => a.id === cur.id);
  return i >= 0 && i < ARENAS.length - 1 ? ARENAS[i + 1] : null;
}

/** Progress 0–1 toward the next arena (1 at peak). */
export function trophyProgress(trophies: number): {
  current: ArenaDef;
  next: ArenaDef | null;
  intoBand: number;
  bandSize: number;
  ratio: number;
} {
  const current = arenaForTrophies(trophies);
  const next = nextArena(trophies);
  if (!next) {
    return { current, next: null, intoBand: 0, bandSize: 0, ratio: 1 };
  }
  const intoBand = trophies - current.trophies;
  const bandSize = next.trophies - current.trophies;
  return {
    current,
    next,
    intoBand,
    bandSize,
    ratio: Math.min(1, Math.max(0, intoBand / bandSize)),
  };
}

/** Cards findable in chests / usable once owned at this trophy count. */
export function cardsAvailableAt(trophies: number): CardId[] {
  return (Object.keys(CARD_UNLOCK_TROPHIES) as CardId[]).filter(
    (id) => CARD_UNLOCK_TROPHIES[id] <= trophies,
  );
}

export function unlockTrophiesFor(id: CardId): number {
  return CARD_UNLOCK_TROPHIES[id] ?? 0;
}

export function arenaArForUnlock(id: CardId): string {
  const need = unlockTrophiesFor(id);
  return (ARENAS.find((a) => a.trophies === need) ?? ARENAS[0]).ar;
}

export function arenaNameForUnlock(id: CardId): string {
  const need = unlockTrophiesFor(id);
  const arena = ARENAS.find((a) => a.trophies === need) ?? ARENAS[0];
  return arena.name;
}
