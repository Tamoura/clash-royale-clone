/**
 * Stand-ins for localStorage in the players tests: a store that lists its
 * keys (like the real one), counts its writes, can stop taking writes after
 * a number of them (a tab closed half way), and can be full.
 */
import { PROGRESS_KEYS, PER_PLAYER_DEVICE_KEYS, saveKeyDef } from "./saveKeys";

export interface TestStore {
  data: Record<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
  /** Writes so far (set and remove), in order. */
  log: { op: "set" | "remove"; key: string }[];
  /** After this many more writes, writes are dropped silently (the tab is gone). */
  dieAfter: number;
  /** Characters the store holds at most (keys and values); a write past it throws. */
  quota: number;
}

export function testStore(seed: Record<string, string> = {}): TestStore {
  const data: Record<string, string> = { ...seed };
  const size = (): number => Object.entries(data).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const s: TestStore = {
    data,
    log: [],
    dieAfter: Infinity,
    quota: Infinity,
    getItem: (k) => (k in data ? data[k] : null),
    setItem(k, v) {
      if (s.dieAfter <= 0) return;
      const before = data[k];
      data[k] = String(v);
      if (size() > s.quota) {
        if (before === undefined) delete data[k];
        else data[k] = before;
        throw new Error("QuotaExceededError");
      }
      s.dieAfter -= 1;
      s.log.push({ op: "set", key: k });
    },
    removeItem(k) {
      if (s.dieAfter <= 0) return;
      s.dieAfter -= 1;
      delete data[k];
      s.log.push({ op: "remove", key: k });
    },
    get length() {
      return Object.keys(data).length;
    },
    key: (i) => Object.keys(data)[i] ?? null,
  };
  return s;
}

/** A value that fits `key`'s shape, different for each tag. */
export function valueFor(key: string, tag: string): string {
  const d = saveKeyDef(key);
  if (d?.values) return d.values[tag.length % d.values.length];
  if (d?.shape === "number") return String(100 + tag.length * 7 + key.length);
  if (d?.shape === "json") return JSON.stringify({ k: key, tag });
  return `${key}:${tag}`;
}

/** Every progress key and every per-player device key filled for one child. */
export function fullGame(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of [...PROGRESS_KEYS, ...PER_PLAYER_DEVICE_KEYS]) out[k] = valueFor(k, tag);
  return out;
}
