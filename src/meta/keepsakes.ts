/**
 * Keepsakes (S50): things a child is given once and keeps forever. Today
 * there is one, the Eid crest, a banner for the Tower wardrobe drawn from
 * our own motifs (a rosette, a band of diamonds, a kite and a banner; no
 * crescent, star, building or writing).
 *
 * It is given the first time the Golden Age opens during an Eid window
 * (meta/festive.ts) with "Seasonal decorations" on. Nothing announces it
 * before, there is no count and no deadline: a child who does not play at
 * one Eid is given it at the next. Once given it stays, also when the
 * switch is turned off later.
 *
 * Stored in 'cr-clone-keepsakes' (progress class: it travels in save
 * codes), as { "<keepsake id>": "<the occasion it came at>" }.
 */
import type { Festive } from "./festive";
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const KEEPSAKES_KEY = "cr-clone-keepsakes";

/** Every keepsake there is. */
export const KEEPSAKE_IDS = ["eid-crest"] as const;
export type KeepsakeId = (typeof KEEPSAKE_IDS)[number];

/** The Eid crest: the wardrobe banner it becomes (meta/wardrobe.ts) is called "crest". */
export const EID_CREST: KeepsakeId = "eid-crest";

/** Known keepsake ids with a short occasion id; anything else is dropped. */
export function sanitizeKeepsakes(raw: unknown): Partial<Record<KeepsakeId, string>> {
  const out: Partial<Record<KeepsakeId, string>> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  for (const id of KEEPSAKE_IDS) {
    const v = r[id];
    if (typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v)) out[id] = v;
  }
  return out;
}

export function loadKeepsakes(kv: KV | null = defaultKV()): Partial<Record<KeepsakeId, string>> {
  return sanitizeKeepsakes(readJson<unknown>(KEEPSAKES_KEY, null, kv));
}

/** The ids the child has, in catalogue order. */
export function keepsakesOwned(kv: KV | null = defaultKV()): KeepsakeId[] {
  const k = loadKeepsakes(kv);
  return KEEPSAKE_IDS.filter((id) => id in k);
}

/**
 * Give the Eid crest if today is in an Eid window and the child does not
 * have it yet. `allowed`: the Golden Age with "Seasonal decorations" on.
 * Returns true when it was given now. Never takes one away.
 */
export function giveEidCrest(festive: Festive | null, allowed: boolean, kv: KV | null = defaultKV()): boolean {
  if (!allowed || festive?.day !== "eid" || !kv) return false;
  const now = loadKeepsakes(kv);
  if (now[EID_CREST]) return false;
  writeJson(KEEPSAKES_KEY, { ...now, [EID_CREST]: festive.id }, kv);
  return loadKeepsakes(kv)[EID_CREST] === festive.id;
}
