/**
 * Four Banners balance for children, not only stand-ins (S41, review FB-1
 * and FB-2): a child who plays about like the Steady computer (the
 * ladder's level 2) and one who plays about like the Friendly computer
 * (level 1), with the decks Auto-fill builds from several collections a
 * child could own at that point (the typical ones and seeded random ones),
 * over 40 seeds never used to set the bots' levels.
 *
 * - First try: a Steady-level child wins each battle at least FIRST_TRY_MIN
 *   of the time (no wall), and a Friendly-level child at most FIRST_TRY_MAX
 *   (no walkover: even a weaker child does not win every time).
 * - After a loss the same bot plays one step gentler (meta/fourBanners.ts
 *   nextFoe): a Friendly-level child wins that try at least SOFTER_MIN of
 *   the time.
 */
import { createBattle } from "../game/battle";
import { createBot, tickBot } from "../game/bot";
import type { CardId } from "../game/cards";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "../game/sim";
import { levelProfile } from "../match/adventureRun";
import type { Tier } from "../match/difficulty";
import { ARENAS } from "../meta/arenas";
import { BANNER_CARDS, autoFillDecks, bannerPool, nextFoe, type RunSize } from "../meta/fourBanners";
import { foeProfile, foesFor, orderForFoes, type BannerFoe } from "./bannerFoes";

const DT = 1 / 30;
export const SEEDS = 40;
export const FIRST_SEED = 1000;
export const FIRST_TRY_MIN = 0.3;
export const FIRST_TRY_MAX = 0.9;
export const SOFTER_MIN = 0.3;
export const STEADY_CHILD = 2;
export const FRIENDLY_CHILD = 1;

/** The banner cards found up to arena `arena` (0-based). */
export const cardsUpTo = (arena: number): CardId[] =>
  ARENAS.slice(0, arena + 1)
    .flatMap((a) => a.unlocks)
    .filter((c) => BANNER_CARDS.includes(c));

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` cards of `pool`, picked by `seed` (a collection a child could own). */
export function sampleCards(pool: readonly CardId[], n: number, seed: number): CardId[] {
  const r = rng(seed);
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** The collections a run is checked with: exactly enough cards, all the cards at that point, and `random` seeded picks. */
export function collections(size: RunSize, random: number): [string, CardId[]][] {
  const pool = size === 2 ? cardsUpTo(3) : cardsUpTo(7);
  const need = size === 2 ? 16 : 32;
  const out: [string, CardId[]][] = [
    [`${need} cards`, pool.slice(0, need)],
    [`all ${pool.length}`, pool],
  ];
  for (let k = 0; k < random; k++) out.push([`random ${need} #${k + 1}`, sampleCards(pool, need, 31 + k * 17)]);
  return out;
}

/** The decks a new run builds from `owned`, each against its bot. */
export function runDecks(owned: readonly CardId[], size: RunSize): CardId[][] {
  const made = autoFillDecks(bannerPool(owned), size);
  if (!made) throw new Error("too few cards");
  return orderForFoes(made, foesFor(size));
}

/** One battle (no card levels) between a child at `level` and the bot at `tier`, leading with its theme cards (S44). */
export function childWins(
  mine: readonly CardId[],
  foeDeck: readonly CardId[],
  tier: Tier,
  level: number,
  seed: number,
  leadWith: readonly CardId[] = [],
): boolean {
  const b = createBattle([...mine], [...foeDeck], {}, 1);
  const bot = createBot(100 + seed, foeProfile({ tier, leadWith }));
  const me = createBot(500 + seed, { ...levelProfile(level), side: "player" });
  while (!b.result && b.time < BATTLE_DURATION + OVERTIME_DURATION + 1) {
    tick(b, DT);
    tickBot(b, me, DT);
    tickBot(b, bot, DT);
    b.events.length = 0;
  }
  return b.result?.winner === "player";
}

export function childRate(deck: readonly CardId[], f: Pick<BannerFoe, "deck" | "tier" | "leadWith">, level: number): number {
  let n = 0;
  for (let s = 0; s < SEEDS; s++) if (childWins(deck, f.deck, f.tier, level, FIRST_SEED + s, f.leadWith)) n++;
  return n / SEEDS;
}

/** The bot a second try meets: the run's own rule (one step gentler after a loss). */
export function softerFoe(size: RunSize, index: number): BannerFoe {
  return nextFoe({ size, planted: index, softer: true });
}
