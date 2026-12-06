/**
 * Adventure Trail progress (S38): which trail battles a player has won,
 * which harder versions, the banner marks earned, and how many tries at a
 * battle missed (two misses offer a gentler try). Any win opens the next
 * battle; nothing waits on a count of marks.
 *
 * Stored as 'cr-clone-adventure' (progress: each player's own, and it
 * travels in save codes), as
 * {"won":["adv-first-steps"],"hard":[],"marks":{"adv-first-steps":["towers"]},"misses":{"adv-little-ones":1}}.
 * Anything that does not look like that is dropped when read.
 */
import { GATEKEEPERS, TRAIL, type GatekeeperId, type MarkId, type TrailBattle } from "../content/adventure";
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const ADVENTURE_KEY = "cr-clone-adventure";

/** Tries that missed before a gentler try is offered. */
export const GENTLE_AFTER_MISSES = 2;
/** Tries that missed before the gentler try takes its second step. */
export const GENTLER_AFTER_MISSES = 4;

const MISS_CAP = 99;
const ID_CAP = 96;
const ID = /^[a-z0-9-]{1,40}$/;
const MARK_IDS: readonly MarkId[] = ["towers", "crowns", "cards", "hard"];

export interface AdventureProgress {
  /** Battles won at least once (any version). */
  won: string[];
  /** Battles whose harder version was won. */
  hard: string[];
  /** Banner marks earned, per battle. */
  marks: Record<string, MarkId[]>;
  /** Tries that missed, per battle, until it is won. */
  misses: Record<string, number>;
}

const empty = (): AdventureProgress => ({ won: [], hard: [], marks: {}, misses: {} });

function idList(raw: unknown): string[] {
  const out: string[] = [];
  if (!Array.isArray(raw)) return out;
  for (const id of raw) {
    if (typeof id === "string" && ID.test(id) && !out.includes(id) && out.length < ID_CAP) out.push(id);
  }
  return out;
}

/** Known-looking ids, known marks, whole counts: anything else is dropped. */
export function sanitizeAdventure(raw: unknown): AdventureProgress {
  const out = empty();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  out.won = idList(r.won);
  out.hard = idList(r.hard);
  if (r.marks && typeof r.marks === "object" && !Array.isArray(r.marks)) {
    let n = 0;
    for (const [id, v] of Object.entries(r.marks as Record<string, unknown>)) {
      if (n >= ID_CAP) break;
      if (!ID.test(id) || !Array.isArray(v)) continue;
      const marks = MARK_IDS.filter((m) => v.includes(m));
      if (marks.length === 0) continue;
      out.marks[id] = marks;
      n++;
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

export function loadAdventure(kv: KV | null = defaultKV()): AdventureProgress {
  return sanitizeAdventure(readJson<unknown>(ADVENTURE_KEY, null, kv));
}

/** What a win changed, for the results screen. */
export interface TrailWin {
  /** The battle's first win (its gold is paid, the next battle opens). */
  first: boolean;
  /** The harder version's first win (its gold is paid). */
  firstHard: boolean;
  /** Marks earned for the first time now. */
  newMarks: MarkId[];
}

/** Record a win (with the marks it earned). Nothing is written without a store. */
export function recordTrailWin(id: string, hard: boolean, marks: readonly MarkId[], kv: KV | null = defaultKV()): TrailWin {
  const none: TrailWin = { first: false, firstHard: false, newMarks: [] };
  if (!kv || !ID.test(id)) return none;
  const now = loadAdventure(kv);
  const first = !now.won.includes(id);
  const firstHard = hard && !now.hard.includes(id);
  const had = now.marks[id] ?? [];
  const newMarks = MARK_IDS.filter((m) => marks.includes(m) && !had.includes(m));
  const misses = { ...now.misses };
  delete misses[id];
  const next: AdventureProgress = {
    won: first ? [...now.won, id] : now.won,
    hard: firstHard ? [...now.hard, id] : now.hard,
    marks: newMarks.length ? { ...now.marks, [id]: MARK_IDS.filter((m) => had.includes(m) || newMarks.includes(m)) } : now.marks,
    misses,
  };
  writeJson(ADVENTURE_KEY, next, kv);
  const saved = loadAdventure(kv);
  if (!saved.won.includes(id)) return none;
  return { first, firstHard: firstHard && saved.hard.includes(id), newMarks };
}

/** Record a try that missed (a battle not yet won); returns the misses so far. */
export function noteTrailMiss(id: string, kv: KV | null = defaultKV()): number {
  if (!kv || !ID.test(id)) return 0;
  const now = loadAdventure(kv);
  if (now.won.includes(id)) return 0;
  const n = Math.min(MISS_CAP, (now.misses[id] ?? 0) + 1);
  writeJson(ADVENTURE_KEY, { ...now, misses: { ...now.misses, [id]: n } }, kv);
  return loadAdventure(kv).misses[id] ?? 0;
}

/**
 * How many steps gentler the gentler try plays (match/adventureRun.ts
 * foeLevel): one after two misses, two after two more. 0: not offered.
 */
export function gentleSteps(id: string, p: AdventureProgress): number {
  if (!gentleOffered(id, p)) return 0;
  return (p.misses[id] ?? 0) >= GENTLER_AFTER_MISSES ? 2 : 1;
}

/** Two tries have missed and it is not won yet: a gentler try is offered. */
export function gentleOffered(id: string, p: AdventureProgress): boolean {
  return !p.won.includes(id) && (p.misses[id] ?? 0) >= GENTLE_AFTER_MISSES;
}

/** Is this battle open? The first always is; any other once the battle before it is won. */
export function isOpen(id: string, p: AdventureProgress, trail: readonly TrailBattle[] = TRAIL): boolean {
  const i = trail.findIndex((b) => b.id === id);
  if (i < 0) return false;
  return i === 0 || p.won.includes(trail[i - 1].id);
}

/** The battle to play next: the first open one not yet won, or null once the whole trail is won. */
export function nextBattle(p: AdventureProgress, trail: readonly TrailBattle[] = TRAIL): TrailBattle | null {
  return trail.find((b) => isOpen(b.id, p, trail) && !p.won.includes(b.id)) ?? null;
}

/** The battle after `id` on the trail, if it is open now (for "Next battle"). */
export function battleAfter(id: string, p: AdventureProgress, trail: readonly TrailBattle[] = TRAIL): TrailBattle | null {
  const i = trail.findIndex((b) => b.id === id);
  const next = i >= 0 ? trail[i + 1] : undefined;
  return next && isOpen(next.id, p, trail) ? next : null;
}

/** The Gatekeepers beaten (in trail order). */
export function gatesBeaten(p: AdventureProgress): GatekeeperId[] {
  return GATEKEEPERS.filter((g) => TRAIL.some((b) => b.gate === g.id && p.won.includes(b.id))).map((g) => g.id);
}

/** The Gatekeepers beaten, read from the store (the wardrobe's looks). */
export function loadGatesBeaten(kv: KV | null = defaultKV()): GatekeeperId[] {
  return gatesBeaten(loadAdventure(kv));
}
