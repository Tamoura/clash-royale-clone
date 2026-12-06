/**
 * How a reward feels: the stings the sound engine plays, a short buzz, and
 * the rarity words. The gift reveal (./chestReveal.ts, which loads on first
 * use, src/app/pieces.ts), the Trophy Trail, the Crown Pass and the results
 * screen's claims all use them.
 */
import type { AppCtx } from "../../app/ctx";
import type { Rarity } from "../../game/cards";
import { getPrefs } from "../prefs";

/**
 * Stings the audio package adds to the sound engine. Every call goes
 * through optional chaining, so the reveal is silent (not broken) on an
 * engine without them.
 */
export interface RewardSound {
  chestShake?(): void;
  chestOpen?(): void;
  cardFlip?(rarity: Rarity): void;
  sting?(rarity?: string): void;
  newCard?(): void;
  claim?(): void;
}

export function rewardSound(ctx: AppCtx): RewardSound {
  return ctx.sound as unknown as RewardSound;
}

// The haptics module (ui/feel.ts) lands with the audio package; pick it up
// when it exists, and fall back to a guarded navigator.vibrate otherwise.
const feelModule = Object.values(
  import.meta.glob<{ buzz?: (kind: string) => void }>("../feel.ts", { eager: true }),
)[0];

const FALLBACK_BUZZ: Record<string, number | number[]> = { claim: [10, 30, 10], select: 6, deploy: 12 };

/** A short vibration, if the player allows haptics and the device has them. */
export function buzz(kind: "claim" | "select" | "deploy"): void {
  try {
    if (feelModule?.buzz) {
      feelModule.buzz(kind);
      return;
    }
    if (!getPrefs().haptics || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    navigator.vibrate(FALLBACK_BUZZ[kind]);
  } catch {
    // vibration is a nicety; never let it break a reward
  }
}

export function rarityLabel(r: Rarity, tr: AppCtx["tr"]): string {
  switch (r) {
    case "legendary":
      return tr("Legendary", "أسطورية");
    case "epic":
      return tr("Epic", "ملحمية");
    case "rare":
      return tr("Rare", "نادرة");
    default:
      return tr("Common", "شائعة");
  }
}
