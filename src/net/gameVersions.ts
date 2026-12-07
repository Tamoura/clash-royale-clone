/**
 * The game versions this server welcomes, and what each one may bring to a
 * friend game: the cards a deck may hold, the tower troops and King's powers
 * a loadout may name, and the Sparks rates its modes use.
 *
 * Plain lists on purpose. The server is published before the game that
 * brings a new version (families' friend games never break that way), so it
 * must know a new version's cards before the game's own card list has them.
 *
 * Version 3 is the game up to round 10. Its lists are frozen: a version 3
 * game keeps meeting version 3 games exactly as before, whatever later
 * versions add. Version 4 is the rules update (round 11, S44). A version 3
 * game and a version 4 game never meet: each side is told kindly who needs
 * to update (src/net/rooms.ts).
 *
 * Adding a card to version 4: add its id to V4_NEW_CARDS here (on the
 * server-first branch too, which is published first), as well as to the
 * game's own card list. src/net/gameVersions.test.ts fails until the two
 * match.
 */

export interface VersionRules {
  /** Card ids a deck may hold (no per-tablet champion, no tokens). */
  readonly cards: readonly string[];
  /** Tower troops a loadout may name. */
  readonly towers: readonly string[];
  /** King's powers a loadout may name (or none). */
  readonly abilities: readonly string[];
  /** Flat Sparks rates a friend game's mode may use. */
  readonly sparksRates: readonly number[];
  /**
   * Head start sizes the room's maker may give the friend who joins (a
   * mode's `guestHeadStart`, S44). Version 3 has none: any it sent would be
   * dropped, so a version 3 game plays exactly as before.
   */
  readonly headStarts: readonly number[];
  /**
   * The computer's levels a team game may choose (a mode's `teamFoe`,
   * S44: two friends on one side against the computer). Version 3 has
   * none: any it sent would be dropped, so a version 3 game plays exactly
   * as before. A team game never carries a head start (validate.ts).
   */
  readonly teamFoes: readonly number[];
}

/** Every card a version 3 deck may hold (the 41 deckable cards of round 10). Frozen. */
export const V3_CARDS: readonly string[] = Object.freeze([
  "knight",
  "archers",
  "firecracker",
  "magic-archer",
  "giant",
  "musketeer",
  "mini-pekka",
  "skeletons",
  "wizard",
  "witch",
  "hog-rider",
  "balloon",
  "baby-dragon",
  "gargoyles",
  "bats",
  "minions",
  "skeleton-army",
  "executioner",
  "electro-wizard",
  "ice-wizard",
  "princess",
  "mega-knight",
  "royal-giant",
  "valkyrie",
  "prince",
  "pekka",
  "cannon",
  "tombstone",
  "elixir-collector",
  "heal",
  "tornado",
  "skeleton-barrel",
  "mirror",
  "fireball",
  "arrows",
  "zap",
  "rage",
  "freeze",
  "stone-golem",
  "digger",
  "comet",
]);

/**
 * The cards version 4 adds to version 3's (round 11's new cards go here):
 * the Lamp Keeper (the astronomer in the Golden Age), the Toymaker (the
 * engineer) and the Kite Flyer (the falconer). The Toymaker's wind-up
 * beetle is a token, never in a deck, so it is not listed.
 */
export const V4_NEW_CARDS: readonly string[] = Object.freeze(["lamp-keeper", "toymaker", "kite-flyer"]);

export const V3: VersionRules = Object.freeze({
  cards: V3_CARDS,
  towers: Object.freeze(["princess", "cannoneer", "duchess"]),
  abilities: Object.freeze(["rally", "restore", "salvo"]),
  sparksRates: Object.freeze([1, 3, 7]),
  headStarts: Object.freeze([]),
  teamFoes: Object.freeze([]),
});

export const V4: VersionRules = Object.freeze({
  cards: Object.freeze([...V3_CARDS, ...V4_NEW_CARDS]),
  towers: V3.towers,
  abilities: V3.abilities,
  sparksRates: V3.sparksRates,
  // A head start the room's maker gives the friend (S44): 1 a head start, 2 a big one.
  headStarts: Object.freeze([1, 2]),
  // Team up (S44): the computer's five levels, Warm-up (0) to Tough (4).
  teamFoes: Object.freeze([0, 1, 2, 3, 4]),
});

/** The versions this server welcomes, oldest first. */
export const GAME_VERSIONS: ReadonlyMap<number, VersionRules> = new Map([
  [3, V3],
  [4, V4],
]);
