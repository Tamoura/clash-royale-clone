/**
 * The computer opponents of a Four Banners run (S41, meta/fourBanners.ts):
 * the normal bot, each with a theme the child can read in its deck and one
 * plain line about it, at a level that rises along the run. Data only: a
 * fixed deck and a bot level the game already has (match/difficulty.ts
 * tiers). Every battle plays by the usual rules, with no card levels, like
 * every special battle.
 *
 * Every name says "Bot" (روبوت), as all the game's computer opponents do,
 * so a child always knows it is the computer; none boasts or threatens.
 *
 * Two Banners meets two of them with the first cards a child finds (up to
 * the fourth arena), so nothing on its field is a card the child cannot
 * own yet. Four Banners meets all four with the cards up to the eighth
 * arena, where a child who owns 32 cards stands at the earliest.
 *
 * src/content/bannerFoes.test.ts proves every battle is winnable and is
 * neither a wall nor a walkover for a typical deck at that point, and
 * bannerBalance2/4.test.ts check it for children (a Steady-level and a
 * Friendly-level child) with several collections a child could own. The
 * levels are gentle: Two Banners meets Friendly then Steady, Four Banners
 * Steady, Steady, Friendly, Steady; after a loss the same bot plays one
 * step gentler (meta/fourBanners.ts nextFoe).
 */
import type { BotProfile } from "../game/bot";
import { getCard, type CardId } from "../game/cards";
import { themedProfile, type Tier } from "../match/difficulty";
import type { RunSize } from "../meta/fourBanners";

export type FoeTheme = "walls" | "swift" | "sky" | "giants";

export interface BannerFoe {
  /** Stable id (tests, the run screen's picture). */
  id: string;
  theme: FoeTheme;
  /** [English, Arabic]. */
  name: readonly [string, string];
  /** One short line: what this bot does, so the child can plan. */
  blurb: readonly [string, string];
  deck: readonly CardId[];
  /** The bot's level (match/difficulty.ts). */
  tier: Tier;
  /**
   * Its theme cards (S44, round 11): it leads its pushes with one of these
   * when it can (src/game/bot.ts leadWith), so it plays the way its line
   * says. Troops and buildings of its own deck (bannerFoes.test.ts).
   */
  leadWith: readonly CardId[];
}

const NAMES: Readonly<Record<FoeTheme, readonly [string, string]>> = {
  walls: ["Wall Bot", "روبوت الأسوار"],
  swift: ["Swift Bot", "روبوت خاطف"],
  sky: ["Sky Bot", "روبوت السماء"],
  giants: ["Giant Bot", "روبوت العمالقة"],
};

const BLURBS: Readonly<Record<FoeTheme, readonly [string, string]>> = {
  walls: ["Builds towers and hides behind them.", "يبني أبراجًا ويختبئ خلفها."],
  swift: ["Plays lots of quick, cheap cards.", "يلعب بطاقات سريعة ورخيصة كثيرة."],
  sky: ["Its troops fly. Bring cards that hit the air!", "جنوده تطير. خذ بطاقات تصيب الجو!"],
  giants: ["Big, slow troops. Stop them early!", "جنود كبار وبطيئون. أوقفهم مبكرًا!"],
};

function foe(id: string, theme: FoeTheme, tier: Tier, deck: CardId[], leadWith: CardId[]): BannerFoe {
  return { id, theme, name: NAMES[theme], blurb: BLURBS[theme], deck, tier, leadWith };
}

/**
 * Two Banners: the first cards a child finds (arenas 1 to 4). Round 11
 * (the new cards): Wall Bot keeps a Lamp Keeper behind its walls instead
 * of Skeletons, and Sky Bot lets its flyers lead (Skeletons for its Boar
 * Rider), so a child's new cards meet a fair fight
 * (notes/features/new-cards.md).
 */
export const TWO_BANNER_FOES: readonly BannerFoe[] = [
  foe("walls-2", "walls", "rookie", ["cannon", "tombstone", "archers", "knight", "musketeer", "arrows", "lamp-keeper", "giant"], ["cannon"]),
  foe("sky-2", "sky", "easy", ["baby-dragon", "bats", "gargoyles", "musketeer", "archers", "zap", "skeletons", "knight"], ["gargoyles"]),
];

/**
 * Four Banners: the cards up to the eighth arena (Castle Court). Round 11:
 * Swift Bot plays a Kite Flyer for its Archers, and Giant Bot a Lamp Keeper
 * for its Musketeer.
 */
export const FOUR_BANNER_FOES: readonly BannerFoe[] = [
  foe("swift-4", "swift", "easy", ["skeletons", "bats", "zap", "knight", "kite-flyer", "hog-rider", "firecracker", "ice-wizard"], ["hog-rider", "bats", "firecracker"]),
  foe("walls-4", "walls", "easy", ["cannon", "tombstone", "fireball", "archers", "musketeer", "knight", "arrows", "royal-giant"], ["cannon", "tombstone"]),
  foe("sky-4", "sky", "rookie", ["balloon", "minions", "baby-dragon", "gargoyles", "musketeer", "zap", "valkyrie", "arrows"], ["balloon", "baby-dragon", "minions", "gargoyles"]),
  foe("giants-4", "giants", "easy", ["giant", "royal-giant", "knight", "valkyrie", "lamp-keeper", "mini-pekka", "arrows", "skeletons"], ["giant", "royal-giant"]),
];

/**
 * The computer a banner battle meets: the normal bot at the foe's level,
 * leading its pushes with its theme cards (S44). The game (main.ts) and
 * the balance tests (bannerBalance.testkit.ts) both play this one.
 */
export function foeProfile(f: Pick<BannerFoe, "tier" | "leadWith">): BotProfile {
  return themedProfile(f.tier, f.leadWith);
}

export function foesFor(size: RunSize): readonly BannerFoe[] {
  return size === 4 ? FOUR_BANNER_FOES : TWO_BANNER_FOES;
}

// ---- Which deck meets which bot ------------------------------------------------------

/**
 * How well a deck suits a bot's theme, by counting the cards that answer
 * it: cards that hit the air against Sky Bot, hard hitters against Giant
 * Bot (they melt big troops, and flyers it cannot touch), tower-breakers
 * and big spells against Wall Bot, area damage against Swift Bot's crowds.
 */
export function suitScore(deck: readonly CardId[], theme: FoeTheme): number {
  let n = 0;
  for (const id of deck) {
    const c = getCard(id);
    if (c.kind === "spell") {
      if (c.damage <= 0) continue;
      if (theme === "sky") n += 0.5;
      else if (theme === "walls" && c.damage >= 300) n += 1;
      else if (theme === "swift" && c.radius >= 2) n += 1;
      continue;
    }
    const u = c.unit;
    const dps = (u.damage * (c.kind === "troop" ? c.count : 1)) / Math.max(0.1, u.hitSpeed);
    if (theme === "sky" && u.targetsAir) n += 1;
    else if (theme === "giants" && !u.targetsBuildingsOnly && (dps >= 220 || (u.flying && u.damage > 0))) n += 1;
    else if (theme === "walls" && u.targetsBuildingsOnly) n += 1;
    else if (theme === "swift" && u.splashRadius > 0) n += 1;
  }
  return n;
}

function permutations(n: number): number[][] {
  if (n <= 1) return [Array.from({ length: n }, (_, i) => i)];
  const out: number[][] = [];
  for (const rest of permutations(n - 1)) {
    for (let at = 0; at <= rest.length; at++) out.push([...rest.slice(0, at), n - 1, ...rest.slice(at)]);
  }
  return out;
}

/**
 * Put each deck against the bot it suits best (Auto-fill's last step):
 * the order of `decks` that makes the total suitScore highest, the given
 * order winning a tie. `foes[i]` is the bot deck i will meet.
 */
export function orderForFoes(decks: readonly (readonly CardId[])[], foes: readonly BannerFoe[]): CardId[][] {
  const n = Math.min(decks.length, foes.length);
  let best = Array.from({ length: n }, (_, i) => i);
  let bestScore = -Infinity;
  const perms = permutations(n).sort((a, b) => a.join().localeCompare(b.join()));
  for (const p of perms) {
    const score = p.reduce((s, d, i) => s + suitScore(decks[d], foes[i].theme), 0);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = p;
    }
  }
  return [...best.map((d) => [...decks[d]]), ...decks.slice(n).map((d) => [...d])];
}

/** Every opponent's words (the guards read them). */
export function foeWords(): [string, string][] {
  const out: [string, string][] = [];
  for (const f of [...TWO_BANNER_FOES, ...FOUR_BANNER_FOES]) {
    out.push([f.name[0], f.name[1]], [f.blurb[0], f.blurb[1]]);
  }
  return out;
}
