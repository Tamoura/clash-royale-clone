/**
 * Quests: up to three goals from a pool, gold on claim. Nothing expires:
 * a quest stays open until it is done, and a finished one waits until the
 * child collects it, whenever they like. A collected quest's place is
 * filled with a new quest the next day (refreshQuests). Progress persists
 * in localStorage; a save from before kept quests for one day only, and
 * its quests carry over the same way (the shape is the same).
 */

export type QuestMeasure = "wins" | "plays" | "damage";

export interface QuestDef {
  id: string;
  /** English + Arabic labels (the UI picks by edition). */
  en: string;
  ar: string;
  measure: QuestMeasure;
  target: number;
  /** Gold granted on claim. */
  reward: number;
}

export const QUEST_POOL: QuestDef[] = [
  { id: "win2", en: "Win 2 battles", ar: "فُز في معركتين", measure: "wins", target: 2, reward: 40 },
  { id: "win3", en: "Win 3 battles", ar: "فُز في ٣ معارك", measure: "wins", target: 3, reward: 70 },
  { id: "play20", en: "Play 20 cards", ar: "العب ٢٠ بطاقة", measure: "plays", target: 20, reward: 30 },
  { id: "play40", en: "Play 40 cards", ar: "العب ٤٠ بطاقة", measure: "plays", target: 40, reward: 60 },
  { id: "dmg30", en: "Deal 30,000 damage", ar: "ألحق ٣٠ ألف ضرر", measure: "damage", target: 30000, reward: 40 },
  { id: "dmg80", en: "Deal 80,000 damage", ar: "ألحق ٨٠ ألف ضرر", measure: "damage", target: 80000, reward: 80 },
];

export interface QuestState {
  /** The day the board was last filled (YYYY-MM-DD). */
  date: string;
  /** The open quests (up to three), collected ones included until the next day. */
  active: string[];
  progress: Record<string, number>;
  /** Collected quests: their places fill with new quests the next day. */
  claimed: string[];
}

/** Open quests at most. */
export const QUEST_SLOTS = 3;

/** Deterministic small hash for date-seeded quest selection. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** `count` quests for `date`, chosen deterministically from the pool, none of `exclude`. */
function pickQuests(date: string, count: number, exclude: readonly string[] = []): string[] {
  const ids = QUEST_POOL.map((q) => q.id).filter((id) => !exclude.includes(id));
  const picked: string[] = [];
  let h = hash(date);
  while (picked.length < count && ids.length > 0) {
    h = hash(String(h) + date);
    const idx = h % ids.length;
    picked.push(ids.splice(idx, 1)[0]);
  }
  return picked;
}

/** A fresh board of three quests for `date` (a new profile). */
export function rollQuests(date: string): QuestState {
  return { date, active: pickQuests(date, QUEST_SLOTS), progress: {}, claimed: [] };
}

/**
 * The board on `today`: unchanged on the same day. On a later day the
 * collected quests leave and new ones fill the free places; open quests,
 * finished or not, stay with their progress.
 */
export function refreshQuests(state: QuestState, today: string): QuestState {
  if (state.date === today) return state;
  const keep = state.active.filter((id) => !state.claimed.includes(id));
  const fresh = pickQuests(today, Math.max(0, QUEST_SLOTS - keep.length), keep);
  const progress: Record<string, number> = {};
  for (const id of keep) if (state.progress[id] !== undefined) progress[id] = state.progress[id];
  return { date: today, active: [...keep, ...fresh], progress, claimed: [] };
}

export function questDef(id: string): QuestDef | undefined {
  return QUEST_POOL.find((q) => q.id === id);
}

/** Fold a finished match into quest progress (capped at each target). */
export function recordMatch(
  state: QuestState,
  result: { won: boolean; cardsPlayed: number; damage: number },
): QuestState {
  const progress = { ...state.progress };
  for (const id of state.active) {
    const def = questDef(id);
    if (!def || state.claimed.includes(id)) continue;
    const gain =
      def.measure === "wins" ? (result.won ? 1 : 0)
      : def.measure === "plays" ? result.cardsPlayed
      : result.damage;
    if (gain <= 0) continue;
    progress[id] = Math.min(def.target, (progress[id] ?? 0) + gain);
  }
  return { ...state, progress };
}

export function isComplete(state: QuestState, id: string): boolean {
  const def = questDef(id);
  return !!def && (state.progress[id] ?? 0) >= def.target;
}

/**
 * Claim a completed quest; returns the gold reward and the new state, or
 * null when the quest isn't complete or was already claimed.
 */
export function claimQuest(
  state: QuestState,
  id: string,
): { state: QuestState; reward: number } | null {
  if (!isComplete(state, id) || state.claimed.includes(id)) return null;
  const def = questDef(id)!;
  return { state: { ...state, claimed: [...state.claimed, id] }, reward: def.reward };
}

export const QUESTS_STORAGE_KEY = "cr-clone-quests";

/** A stored quest state, cleaned: known quests only (up to three), progress capped. Null when unusable. */
export function sanitizeQuests(raw: unknown): QuestState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Partial<QuestState>;
  if (typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Array.isArray(r.active)) return null;
  const active = [...new Set(r.active.filter((id): id is string => typeof id === "string" && !!questDef(id)))].slice(0, QUEST_SLOTS);
  const progress: Record<string, number> = {};
  const p = r.progress && typeof r.progress === "object" ? (r.progress as Record<string, unknown>) : {};
  for (const id of active) {
    const n = Number(p[id]);
    if (Number.isFinite(n) && n > 0) progress[id] = Math.min(questDef(id)!.target, Math.floor(n));
  }
  const claimed = Array.isArray(r.claimed) ? active.filter((id) => (r.claimed as unknown[]).includes(id)) : [];
  return { date: r.date, active, progress, claimed };
}

/**
 * The quest board for `today` (a new profile gets a fresh one). Quests in
 * a save, from any day, carry over: refreshQuests keeps every open quest.
 * Node-safe.
 */
export function loadQuests(today: string): QuestState {
  let saved: QuestState | null = null;
  try {
    const raw = localStorage.getItem(QUESTS_STORAGE_KEY);
    if (raw) saved = sanitizeQuests(JSON.parse(raw));
  } catch {
    saved = null;
  }
  return saved ? refreshQuests(saved, today) : rollQuests(today);
}

export function saveQuests(state: QuestState): void {
  try {
    localStorage.setItem(QUESTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable — quests just won't persist
  }
}
