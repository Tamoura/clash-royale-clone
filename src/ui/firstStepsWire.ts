/**
 * Keeps the first-steps record (meta/firstSteps.ts) for this tablet: read
 * once at boot (seeding an older save from its wins and losses before any
 * battle can add to them), then one more trophy battle on each finished
 * ladder match against the computer. Friend games, the sandbox, replays,
 * challenges and the guided first battle do not count.
 */
import { on, type MatchEndPayload } from "../app/hooks";
import { tutorialPaid } from "../game/tutorial";
import { ACHIEVEMENTS_STORAGE_KEY } from "../meta/achievements";
import {
  loadFirstSteps,
  recordTrophyBattle,
  saveFirstSteps,
  type FirstSteps,
  type FirstStepsStorage,
  type SeedFacts,
} from "../meta/firstSteps";

const LOSSES_KEY = "cr-clone-losses";

function storage(): FirstStepsStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** What an older save already holds, read straight from storage. */
export function seedFactsFrom(store: FirstStepsStorage | null): SeedFacts {
  const read = (k: string): string | null => {
    try {
      return store?.getItem(k) ?? null;
    } catch {
      return null;
    }
  };
  let wins = 0;
  try {
    const a = JSON.parse(read(ACHIEVEMENTS_STORAGE_KEY) ?? "null") as { counters?: { wins?: unknown } } | null;
    const w = Number(a?.counters?.wins);
    wins = Number.isFinite(w) ? w : 0;
  } catch {
    wins = 0;
  }
  const l = Number(read(LOSSES_KEY) ?? 0);
  return { wins, losses: Number.isFinite(l) ? l : 0, tutorialPaid: store ? tutorialPaid(store) : false };
}

let current: FirstSteps | null = null;

/** The record for this save (loaded, or seeded, on first use). */
export function firstSteps(): FirstSteps {
  if (!current) {
    const st = storage();
    current = loadFirstSteps(st, () => seedFactsFrom(st));
  }
  return current;
}

/** A finished match that counts as a trophy battle. */
export function isTrophyBattle(m: Pick<MatchEndPayload, "kind" | "online" | "replay" | "sandbox">): boolean {
  return m.kind === "ladder" && !m.online && !m.replay && !m.sandbox;
}

/** Fold one finished match into the record (tests call this with their own match). */
export function noteMatchEnd(m: Pick<MatchEndPayload, "kind" | "online" | "replay" | "sandbox" | "winner" | "mySide">): void {
  if (!isTrophyBattle(m)) return;
  current = recordTrophyBattle(firstSteps(), m.winner === m.mySide);
  saveFirstSteps(storage(), current);
}

/** Forget the cached record (tests, and a save loaded from a code reloads the page anyway). */
export function resetFirstStepsCache(): void {
  current = null;
}

// Seed at boot, before any battle adds to the counters it reads.
firstSteps();
on("matchEnd", noteMatchEnd);
