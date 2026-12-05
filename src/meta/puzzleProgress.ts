/**
 * Attack puzzle progress (S39): which puzzles a player has solved, and how
 * many tries at each one missed (two misses bring the puzzle's hint). A
 * miss costs nothing: no gold, no trophies, nothing locks; the count only
 * decides when the hint shows.
 *
 * Stored as 'cr-clone-puzzles' (progress: each player's own, and it travels
 * in save codes), as {"solved":["atk-first-crown"],"misses":{"atk-six-cards":2}}.
 * Anything that does not look like that is dropped when read.
 */
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const PUZZLES_KEY = "cr-clone-puzzles";

/** Tries that missed before a puzzle's hint shows. */
export const HINT_AFTER_MISSES = 2;

/** The most misses kept per puzzle (the hint only needs two). */
const MISS_CAP = 99;
/** The most puzzle ids kept (there are far fewer puzzles). */
const ID_CAP = 64;
const ID = /^[a-z0-9-]{1,40}$/;

export interface PuzzleProgress {
  solved: string[];
  misses: Record<string, number>;
}

/** Known-looking ids, whole counts: anything else is dropped. */
export function sanitizePuzzleProgress(raw: unknown): PuzzleProgress {
  const out: PuzzleProgress = { solved: [], misses: {} };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.solved)) {
    for (const id of r.solved) {
      if (typeof id === "string" && ID.test(id) && !out.solved.includes(id) && out.solved.length < ID_CAP) out.solved.push(id);
    }
  }
  if (r.misses && typeof r.misses === "object" && !Array.isArray(r.misses)) {
    let n = 0;
    for (const [id, v] of Object.entries(r.misses as Record<string, unknown>)) {
      if (n >= ID_CAP) break;
      if (!ID.test(id) || typeof v !== "number" || !Number.isFinite(v) || v < 1) continue;
      out.misses[id] = Math.min(MISS_CAP, Math.floor(v));
      n++;
    }
  }
  return out;
}

export function loadPuzzleProgress(kv: KV | null = defaultKV()): PuzzleProgress {
  return sanitizePuzzleProgress(readJson<unknown>(PUZZLES_KEY, null, kv));
}

export function puzzlesSolved(kv: KV | null = defaultKV()): Set<string> {
  return new Set(loadPuzzleProgress(kv).solved);
}

/** Record a solve. True the first time (the first-solve gold is paid then). */
export function markPuzzleSolved(id: string, kv: KV | null = defaultKV()): boolean {
  if (!kv || !ID.test(id)) return false;
  const now = loadPuzzleProgress(kv);
  if (now.solved.includes(id)) return false;
  writeJson(PUZZLES_KEY, { ...now, solved: [...now.solved, id] }, kv);
  return loadPuzzleProgress(kv).solved.includes(id);
}

/** Record a try that missed; returns the misses so far (0 when nothing could be written). */
export function notePuzzleMiss(id: string, kv: KV | null = defaultKV()): number {
  if (!kv || !ID.test(id)) return 0;
  const now = loadPuzzleProgress(kv);
  const n = Math.min(MISS_CAP, (now.misses[id] ?? 0) + 1);
  writeJson(PUZZLES_KEY, { ...now, misses: { ...now.misses, [id]: n } }, kv);
  return loadPuzzleProgress(kv).misses[id] ?? 0;
}

export function puzzleMisses(id: string, kv: KV | null = defaultKV()): number {
  return loadPuzzleProgress(kv).misses[id] ?? 0;
}

/** Two tries have missed: the puzzle's hint shows (and keeps showing). */
export function hintReady(id: string, kv: KV | null = defaultKV()): boolean {
  return puzzleMisses(id, kv) >= HINT_AFTER_MISSES;
}
