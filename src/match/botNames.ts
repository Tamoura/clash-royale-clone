/**
 * What the computer opponents are called. Every name says "Bot" (روبوت),
 * so a child always knows the opponent is the computer, and none boasts or
 * threatens: the child reads it on the result screen after a loss.
 *
 * Each ladder opponent has a personality (main.ts picks one per match and
 * match/difficulty.ts tunes it); the special battles have their own bot.
 * The Arabic names are a first choice for the family's native reader.
 */
import { tr } from "../ui/i18n";

export type ArchetypeId = "balanced" | "beatdown" | "cycle" | "siege";

/** A ladder opponent's name by personality: [English, Arabic]. */
export const ARCHETYPE_NAMES: Record<ArchetypeId, [string, string]> = {
  balanced: ["Duelist Bot", "روبوت مبارز"],
  // Big, slow pushes behind heavy troops: a big friendly bear of a bot.
  beatdown: ["Teddy Bot", "روبوت دبدوب"],
  cycle: ["Cycler Bot", "روبوت سريع"],
  // Plays buildings first and waits behind them.
  siege: ["Builder Bot", "روبوت البنّاء"],
};

/** Names older replay tapes stored (before they kept the personality's id), and today's. */
const RENAMED: Record<string, ArchetypeId> = {
  "Crusher Bot": "beatdown",
  "روبوت ساحق": "beatdown",
  "Siege Bot": "siege",
  "روبوت حصار": "siege",
};

/** A ladder opponent's name in the current edition. */
export function archetypeName(id: ArchetypeId): string {
  const [en, ar] = ARCHETYPE_NAMES[id];
  return tr(en, ar);
}

/**
 * The name a replay shows: the personality's name today when the tape has
 * its id; else the stored name, with the old boastful ones renamed too.
 */
export function replayOpponentName(opponentId: ArchetypeId | undefined, stored: string): string {
  if (opponentId && opponentId in ARCHETYPE_NAMES) return archetypeName(opponentId);
  const old = RENAMED[stored.trim()];
  return old ? archetypeName(old) : stored;
}

/** The draft battle's opponent. */
export function draftBotName(): string {
  return tr("Draft Bot", "روبوت الانتقاء");
}

/** The daily battle's opponent. */
export function dailyBotName(): string {
  return tr("Daily Bot", "روبوت المعركة اليومية");
}
