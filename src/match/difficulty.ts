/**
 * Bot difficulty: the tier presets, the "auto" pseudo-option that tracks
 * how the player is doing, and the bot's card levels (pegged to the
 * player's own deck, so a new card never meets a bot that outgrew it).
 */
import type { CardLevels } from "../game/battle";
import type { BotProfile } from "../game/bot";
import { DECK, type CardId } from "../game/cards";
import { MAX_CARD_LEVEL } from "../meta/progress";
import { on } from "../app/hooks";
import { installCoachTips } from "./coachTips";
import { installTierBanner, noteFriendlierOffer, noteTierStep } from "./tierBanner";

export const DIFF_KEY = "cr-clone-difficulty";
export const AUTO_KEY = "cr-clone-auto-history";

/** Real bot tiers, weakest first. */
export type Tier = "practice" | "rookie" | "easy" | "normal" | "hard";
export const TIERS: readonly Tier[] = ["practice", "rookie", "easy", "normal", "hard"];

/**
 * The ladder is an even staircase (ladder.test.ts pins it; the numbers are
 * in notes/features/bot-ladder.md). Each tier beats the one below it in
 * most bot-against-bot games, and a near-random "kid" player (pilot.ts,
 * novice.test.ts) wins about 9 in 10 against practice, 2 in 3 against
 * rookie, 1 in 3 against easy, 1 in 7 against normal and almost never
 * against hard.
 *
 * Every knob moves one way up the ladder: the bot thinks more often,
 * slips up less (mistakeRate), notices invaders sooner (reactionDelay),
 * spells smaller clusters (spellIQ) and, from normal up, finishes a tower
 * with a spell. Every tier banks a full bar before it pushes: a bot that
 * pushes on less sends half a push and loses to one that waits (the old
 * hard pushed at 6 and lost to the old easy). Hard is the old normal's
 * pace with that patience: it wins about four games in five against it.
 * Practice is where auto steps a kid down to after two straight losses.
 */
const TIER_PROFILES: Record<Tier, BotProfile> = {
  practice: {
    thinkInterval: 10,
    pushAt: 10,
    mistakeRate: 0.6,
    allowFinisher: false,
    spellIQ: 3,
    reactionDelay: 2.5,
  },
  rookie: {
    thinkInterval: 6.5,
    pushAt: 10,
    mistakeRate: 0.45,
    allowFinisher: false,
    spellIQ: 2.5,
    reactionDelay: 1.8,
  },
  easy: {
    thinkInterval: 5,
    pushAt: 10,
    mistakeRate: 0.35,
    allowFinisher: false,
    spellIQ: 2,
    reactionDelay: 1.5,
  },
  normal: {
    thinkInterval: 4,
    pushAt: 10,
    mistakeRate: 0.25,
    allowFinisher: true,
    spellIQ: 1.5,
    reactionDelay: 1,
  },
  hard: {
    thinkInterval: 1,
    pushAt: 10,
    mistakeRate: 0,
    allowFinisher: true,
    spellIQ: 1,
    reactionDelay: 0,
  },
};

/**
 * Every option the difficulty picker offers, in display order. "auto" is a
 * pseudo-option: its entry here is only a fallback, and a match resolves
 * it with resolveTier() to whichever tier the player's results call for.
 */
export const DIFFICULTIES: Record<string, BotProfile> = {
  auto: TIER_PROFILES.normal,
  ...TIER_PROFILES,
};

/**
 * The puzzle solver: the bot that proves every challenge can be cleared
 * and checks its star rating (challenges.test.ts). It is frozen at the
 * Normal tier as it stood when the stars were set (think every 1 s, push
 * at 8 elixir, no slips, no reaction delay) and never follows the ladder
 * tiers, so re-tuning a tier can't move a puzzle's rating. Copy it before
 * adding a side: `{ ...SOLVER_PROFILE, side: "player" }`.
 */
export const SOLVER_PROFILE: Readonly<BotProfile> = Object.freeze({ thinkInterval: 1.0, pushAt: 8 });

/**
 * What each option is called, by how the match feels, never by age or by
 * "easy": [English, Arabic]. The ids stay (saved choices and tests use
 * them). The Arabic names are a first choice for the family's native
 * reader to confirm.
 */
export const DIFF_NAMES: Record<string, [string, string]> = {
  auto: ["Auto", "تلقائي"],
  practice: ["Warm-up", "إحماء"],
  rookie: ["Friendly", "ودود"],
  easy: ["Steady", "متمهّل"],
  normal: ["Fair", "متكافئ"],
  hard: ["Tough", "قوي"],
};

/** The Arabic names alone (older callers). */
export const DIFF_AR: Record<string, string> = Object.fromEntries(
  Object.entries(DIFF_NAMES).map(([k, [, ar]]) => [k, ar]),
);

/** One-line explanation per option: [English, Arabic]. */
export const DIFF_BLURB: Record<string, [string, string]> = {
  auto: ["Adjusts to how you play", "يتكيّف مع طريقة لعبك"],
  practice: ["A sleepy sparring partner", "شريك تدريب نعسان"],
  rookie: ["Gentle and forgiving", "لطيف ومتسامح"],
  easy: ["Slow to react", "بطيء في الرد"],
  normal: ["A fair fight", "قتال متكافئ"],
  hard: ["Fast and tough", "سريع وقوي"],
};

/** The saved choice, or "auto" (the default for new profiles). */
export function loadDifficulty(): string {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(DIFF_KEY);
  } catch {
    // storage blocked: fall back to auto
  }
  return saved !== null && saved in DIFFICULTIES ? saved : "auto";
}

// ---- Auto difficulty --------------------------------------------------------

export type MatchOutcome = "win" | "loss" | "draw";

export interface MatchSample {
  /** My crowns minus theirs. */
  crownDiff: number;
  /** How it ended for me (a 0-0 tiebreak can still be a loss). Older saves lack it. */
  outcome?: MatchOutcome;
}

export interface AutoState {
  v: 1;
  /** Ladder matches finished since auto tracking began. */
  ladderMatches: number;
  /** The tier auto currently plays at. */
  tier: Tier;
  /** The last few ladder results, oldest first (at most HISTORY_SIZE). */
  history: MatchSample[];
}

/** Results a crown window adds up (the last WINDOW ladder matches). */
export const WINDOW = 3;
/** A window adding up to this many crowns or more (or minus this) is decisive. */
export const DECISIVE_CROWNS = 3;
/** Results kept: two back-to-back windows, for the step up. */
export const HISTORY_SIZE = 2 * WINDOW;
/**
 * Auto never climbs above rookie for this many ladder matches. A brand-new
 * player starts below it, at practice, and stays there until their first
 * trophy win.
 */
export const ROOKIE_MATCHES = 5;
/** Bots keep their taunts to themselves for this many ladder matches. */
export const POLITE_MATCHES = 10;
/** Straight losses at a QUICK_STEP_DOWN tier that drop auto one tier at once. */
export const STEP_DOWN_LOSSES = 2;
/** The first-hour tiers where a losing streak steps down without waiting for the window. */
const QUICK_STEP_DOWN: readonly Tier[] = ["rookie", "easy"];

/** A sample's outcome; older samples only know their crown difference. */
export function sampleOutcome(m: MatchSample): MatchOutcome {
  if (m.outcome === "win" || m.outcome === "loss" || m.outcome === "draw") return m.outcome;
  return m.crownDiff > 0 ? "win" : m.crownDiff < 0 ? "loss" : "draw";
}

const crownSum = (window: readonly MatchSample[]): number => window.reduce((s, m) => s + m.crownDiff, 0);

/**
 * The tier auto should play next, given the results so far at `current`
 * (the history restarts at every tier change):
 * - practice is a short breather: one win there returns to rookie;
 * - STEP_DOWN_LOSSES straight losses at rookie or easy drop one tier;
 * - the first ROOKIE_MATCHES ladder matches never climb above rookie;
 * - otherwise one step down when the last 3 crown diffs add up to -3 or
 *   less, as before;
 * - and one step up only after two decisive windows in a row: the last 3
 *   crown diffs add up to +3 or more, and so do the 3 before them. So a
 *   kid climbs after six good matches at a tier, not on one lucky run
 *   (with one window, a big win plus two draws was enough), and lands on
 *   the next step ready for it. Never on a defeat, though: the result
 *   screen would show "The bot is getting smarter!" under DEFEAT, so the
 *   climb waits for a match that is not lost and still closes two
 *   decisive windows. Else stay at `current`.
 */
export function autoTier(
  history: readonly MatchSample[],
  ladderMatches: number,
  current: Tier = "rookie",
): Tier {
  const i = TIERS.indexOf(current);
  const down = TIERS[Math.max(0, i - 1)];
  const last = history[history.length - 1];
  if (current === "practice" && last && sampleOutcome(last) === "win") return "rookie";
  if (
    QUICK_STEP_DOWN.includes(current) &&
    history.length >= STEP_DOWN_LOSSES &&
    history.slice(-STEP_DOWN_LOSSES).every((m) => sampleOutcome(m) === "loss")
  ) {
    return down;
  }
  if (ladderMatches < ROOKIE_MATCHES) return current === "practice" ? "practice" : "rookie";
  if (history.length < WINDOW) return current;
  const latest = crownSum(history.slice(-WINDOW));
  if (latest <= -DECISIVE_CROWNS) return down;
  if (
    history.length >= 2 * WINDOW &&
    sampleOutcome(last) !== "loss" &&
    latest >= DECISIVE_CROWNS &&
    crownSum(history.slice(-2 * WINDOW, -WINDOW)) >= DECISIVE_CROWNS
  ) {
    return TIERS[Math.min(TIERS.length - 1, i + 1)];
  }
  return current;
}

/** Which way a tier change goes: "up" to a stronger bot, "down" to a softer one, or null. */
export function tierStep(before: Tier, after: Tier): "up" | "down" | null {
  const d = TIERS.indexOf(after) - TIERS.indexOf(before);
  return d > 0 ? "up" : d < 0 ? "down" : null;
}

/**
 * Fold one finished ladder match into the auto state. A tier change starts
 * a fresh window, so the next step needs new results.
 */
export function recordAutoResult(s: AutoState, crownDiff: number, outcome?: MatchOutcome): AutoState {
  const ladderMatches = s.ladderMatches + 1;
  const sample: MatchSample = outcome ? { crownDiff, outcome } : { crownDiff };
  const history = [...s.history, sample].slice(-HISTORY_SIZE);
  const tier = autoTier(history, ladderMatches, s.tier);
  return { v: 1, ladderMatches, tier, history: tier === s.tier ? history : [] };
}

// ---- Asking before a friendlier opponent ----------------------------------------

/** One finished ladder match on the auto option, and what it offers the player. */
export interface AutoMatchResult {
  /** The record to save now. */
  state: AutoState;
  /** A friendlier tier the result screen offers ("Yes" / "Keep it"), or null. */
  offer: Tier | null;
}

/**
 * Fold one finished ladder match into the auto state for a player on the
 * auto option. Steps up happen as before (with their cheer). A step down is
 * never made silently: the player is asked, and the record keeps its tier
 * until they answer "Yes" (acceptFriendlier). It is asked after two losses
 * in a row at any tier above practice, and whenever the crown window would
 * have stepped down. Unanswered, nothing changes and the next loss asks again.
 */
export function recordAutoMatch(s: AutoState, crownDiff: number, outcome?: MatchOutcome): AutoMatchResult {
  const next = recordAutoResult(s, crownDiff, outcome);
  const i = TIERS.indexOf(s.tier);
  const lower = i > 0 ? TIERS[i - 1] : null;
  const kept: AutoState = {
    v: 1,
    ladderMatches: next.ladderMatches,
    tier: s.tier,
    history: [...s.history, outcome ? { crownDiff, outcome } : { crownDiff }].slice(-HISTORY_SIZE),
  };
  if (tierStep(s.tier, next.tier) === "down") return { state: kept, offer: next.tier };
  const twoLosses =
    kept.history.length >= STEP_DOWN_LOSSES &&
    kept.history.slice(-STEP_DOWN_LOSSES).every((m) => sampleOutcome(m) === "loss");
  if (next.tier === s.tier && twoLosses && lower) return { state: kept, offer: lower };
  return { state: next, offer: null };
}

/** "Yes": the auto option plays `tier` from the next match, with a fresh window. */
export function acceptFriendlier(s: AutoState, tier: Tier): AutoState {
  return { v: 1, ladderMatches: s.ladderMatches, tier, history: [] };
}

/** "Keep it": the same opponent, and the question waits for two new losses in a row. */
export function keepTier(s: AutoState): AutoState {
  return { v: 1, ladderMatches: s.ladderMatches, tier: s.tier, history: [] };
}

/**
 * A brand-new player starts at the gentlest tier, practice, and one trophy
 * win there moves them to rookie (autoTier). A profile from before auto
 * existed has no record: one with trophies has clearly played, so it starts
 * where the old default left it (normal).
 */
export function freshAutoState(trophies: number): AutoState {
  return trophies > 0
    ? { v: 1, ladderMatches: POLITE_MATCHES, tier: "normal", history: [] }
    : { v: 1, ladderMatches: 0, tier: "practice", history: [] };
}

/**
 * The record a new player got before the gentlest start: rookie with no
 * ladder match played. Read as practice, so a kid who finished the tutorial
 * but has not played a trophy battle yet starts gentlest too.
 */
function isOldFreshStart(tier: Tier, ladderMatches: number, history: readonly MatchSample[]): boolean {
  return tier === "rookie" && ladderMatches === 0 && history.length === 0;
}

function isTier(v: unknown): v is Tier {
  return typeof v === "string" && (TIERS as readonly string[]).includes(v);
}

/** Parse a stored record, falling back to a fresh one on anything odd. */
export function parseAutoState(raw: string | null, trophies: number): AutoState {
  if (!raw) return freshAutoState(trophies);
  try {
    const o = JSON.parse(raw) as Partial<AutoState>;
    const n = Number(o.ladderMatches);
    if (!Number.isFinite(n) || n < 0 || !isTier(o.tier) || !Array.isArray(o.history)) {
      return freshAutoState(trophies);
    }
    const history = o.history
      .map((m): MatchSample => {
        const raw = m as Partial<MatchSample> | null;
        const crownDiff = Number(raw?.crownDiff);
        const outcome = raw?.outcome;
        return outcome === "win" || outcome === "loss" || outcome === "draw" ? { crownDiff, outcome } : { crownDiff };
      })
      .filter((m) => Number.isFinite(m.crownDiff))
      .slice(-HISTORY_SIZE);
    const ladderMatches = Math.floor(n);
    const tier = isOldFreshStart(o.tier, ladderMatches, history) ? "practice" : o.tier;
    return { v: 1, ladderMatches, tier, history };
  } catch {
    return freshAutoState(trophies);
  }
}

export function loadAutoState(trophies: number): AutoState {
  try {
    return parseAutoState(localStorage.getItem(AUTO_KEY), trophies);
  } catch {
    return freshAutoState(trophies);
  }
}

/**
 * Pin the auto record once, before anything can grant trophies. A brand-new
 * profile is saved at practice with no matches played, so the tutorial payout
 * (or a first ladder win) cannot make it look like a veteran later. A profile
 * that already has trophies, or `playedBefore`, keeps the veteran start.
 * An existing record is never touched.
 */
export function ensureAutoState(trophies: number, playedBefore = false): void {
  try {
    if (localStorage.getItem(AUTO_KEY) !== null) return;
  } catch {
    return;
  }
  saveAutoState(freshAutoState(playedBefore ? Math.max(1, trophies) : trophies));
}

export function saveAutoState(s: AutoState): void {
  try {
    localStorage.setItem(AUTO_KEY, JSON.stringify(s));
  } catch {
    // storage unavailable: auto just restarts next session
  }
}

/** The real tier a difficulty option plays at right now. */
export function resolveTier(option: string, auto: AutoState): Tier {
  if (option === "auto") return autoTier([], auto.ladderMatches, auto.tier);
  return isTier(option) ? option : "normal";
}

/** The bot profile for a tier. */
export function tierProfile(tier: Tier): BotProfile {
  return TIER_PROFILES[tier];
}

/**
 * A themed computer (S44: Four Banners' bots): the tier's bot, leading its
 * pushes with its theme cards (src/game/bot.ts leadWith). With no theme
 * cards it is the tier's bot exactly.
 */
export function themedProfile(tier: Tier, leadWith: readonly CardId[]): BotProfile {
  return leadWith.length ? { ...TIER_PROFILES[tier], leadWith: [...leadWith] } : TIER_PROFILES[tier];
}

// ---- Ladder personalities ----------------------------------------------------

/** A ladder bot's personality (main.ts picks one per match). */
export type BotArchetype = "balanced" | "beatdown" | "cycle" | "siege";

/**
 * Practice to normal are calibrated as a whole against a novice
 * (ladder.test.ts), so a ladder personality never changes their pace: the
 * cycle speed-up (push at 8) alone made the novice's 1-in-3 easy bot a
 * 1-in-10 one. Their personality still shows in the deck it drafts. Hard,
 * the top step, keeps the personality tweaks for variety.
 */
export function keepsOwnPace(tier: Tier): boolean {
  return tier !== "hard";
}

/**
 * A personality's tweak to a profile: beatdown banks bigger pushes, cycle
 * plays faster, siege turtles behind buildings and only commits when
 * fully loaded. Balanced plays the profile as it is.
 */
export function archetypeTweak(base: BotProfile, archetype: BotArchetype): BotProfile {
  switch (archetype) {
    case "beatdown":
      return { ...base, pushAt: Math.min(10, base.pushAt + 1) };
    case "cycle":
      return { ...base, thinkInterval: base.thinkInterval * 0.85, pushAt: Math.max(4, base.pushAt - 2) };
    case "siege":
      return { ...base, thinkInterval: base.thinkInterval * 1.1, pushAt: 10 };
    default:
      return base;
  }
}

/**
 * The ladder bot's profile for a tier and personality, before the champion
 * or mercy banding: practice to normal keep their own pace, hard gets the
 * personality's tweak.
 */
export function ladderProfile(tier: Tier, archetype: BotArchetype): BotProfile {
  const base = tierProfile(tier);
  return keepsOwnPace(tier) ? base : archetypeTweak(base, archetype);
}

/** Ladder matches the player has finished (for the bots' manners). */
export function ladderMatchesPlayed(trophies: number): number {
  return loadAutoState(trophies).ladderMatches;
}

/** My outcome for a finished match. */
export function outcomeFor(winner: string, mySide: string): MatchOutcome {
  return winner === "draw" ? "draw" : winner === mySide ? "win" : "loss";
}

/** Which way the bot the auto option plays moved between two auto records, if at all. */
export function autoStep(before: AutoState, after: AutoState): "up" | "down" | null {
  return tierStep(resolveTier("auto", before), resolveTier("auto", after));
}

/**
 * Keep the auto record current: every finished solo ladder match (not a
 * sandbox, replay or online game) adds its crown difference and outcome.
 * For a player on the auto option, a step up shows a cheer on the result
 * screen, and a step down is asked first: "Want a friendlier opponent next
 * time?" with Yes and Keep it (src/match/tierBanner.ts). A tier the player
 * picked never moves, so it never asks (the record still follows the
 * results, for when they pick auto). Also installs the defeat coaching tips
 * (src/match/coachTips.ts), which speak up after the same solo ladder
 * matches, so main.ts wires all three at once.
 */
export function installAutoDifficulty(trophies: () => number): () => void {
  const off = on("matchEnd", (m) => {
    if (m.kind !== "ladder" || m.online || m.sandbox || m.replay) return;
    const before = loadAutoState(trophies());
    const diff = m.myCrowns - m.theirCrowns;
    const outcome = outcomeFor(m.winner, m.mySide);
    if (loadDifficulty() !== "auto") {
      saveAutoState(recordAutoResult(before, diff, outcome));
      noteTierStep(m.battle, null);
      return;
    }
    const { state, offer } = recordAutoMatch(before, diff, outcome);
    saveAutoState(state);
    noteTierStep(m.battle, offer ? null : autoStep(before, state));
    noteFriendlierOffer(m.battle, offer, (yes) => {
      const now = loadAutoState(trophies());
      saveAutoState(yes && offer ? acceptFriendlier(now, offer) : keepTier(now));
    });
  });
  // The banner first: on a loss that steps down it sits above the coach tip.
  const offBanner = installTierBanner();
  const offTips = installCoachTips();
  return () => {
    off();
    offTips();
    offBanner();
  };
}

// ---- Bot card levels --------------------------------------------------------

const LEVEL_OFFSET: Record<Tier, number> = { practice: -2, rookie: -2, easy: -1, normal: 0, hard: 1 };

/** Mean level of a deck (a missing level is 1). */
export function avgDeckLevel(deck: readonly CardId[], levels: CardLevels): number {
  if (deck.length === 0) return 1;
  return deck.reduce((s, id) => s + (levels[id] ?? 1), 0) / deck.length;
}

/** The bot's level for every card: the player's deck average, shifted by tier. */
export function botLevel(avg: number, tier: Tier): number {
  return Math.min(MAX_CARD_LEVEL, Math.max(1, Math.round(avg) + LEVEL_OFFSET[tier]));
}

/** botLevel for every card; `bonus` adds the champion bot's extra level. */
export function botLevels(avg: number, tier: Tier, bonus = 0): CardLevels {
  const lvl = Math.min(MAX_CARD_LEVEL, botLevel(avg, tier) + bonus);
  const out: CardLevels = {};
  for (const id of DECK) out[id] = lvl;
  return out;
}
