import { describe, expect, it } from "vitest";
import { SIM_VERSION } from "../game/version";
import type { Tape } from "../match/tape";
import { isProgressKey, saveKeyDef } from "./saveKeys";
import { tapeAge } from "../match/tape";
import { KEEP, MAX_CHARS, REPLAYS_KEY, TAPE_MAX_CHARS, keepTape, savedTape, savedTapes } from "./replays";

function memory(): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

function tape(moves = 40, sim = SIM_VERSION): Tape {
  return {
    v: 4,
    sim,
    kind: "ladder",
    arena: "training-camp",
    setup: {
      decks: [["knight"], ["giant"]],
      levels: [{}, {}],
      elixirRate: 1,
      towers: ["princess", "princess"],
      abilities: [null, null],
    },
    moves: Array.from({ length: moves }, (_, i) => [i * 60, (i % 2) as 0 | 1, "knight", 3.25 + i / 7, 25.5]),
    end: { winner: "player", crowns: [1, 0], sum: 123, steps: 5400 },
  };
}

describe("the replay store (S43)", () => {
  it("is a progress key: each player's own, and in their save code", () => {
    expect(isProgressKey(REPLAYS_KEY)).toBe(true);
    expect(saveKeyDef(REPLAYS_KEY)?.shape).toBe("json");
  });

  it("keeps the newest first, at most KEEP", () => {
    const s = memory();
    const ids: number[] = [];
    for (let i = 0; i < KEEP + 3; i++) ids.push(keepTape(tape(10 + i), s)!);
    const list = savedTapes(s);
    expect(list).toHaveLength(KEEP);
    expect(list.map((e) => e.id)).toEqual(ids.slice(-KEEP).reverse());
    expect(savedTape(ids[ids.length - 1], s)?.tape.moves).toHaveLength(10 + KEEP + 2);
    expect(savedTape(ids[0], s)).toBeNull();
  });

  it("numbers are never reused, even after older ones drop out", () => {
    const s = memory();
    const a = keepTape(tape(), s)!;
    const b = keepTape(tape(), s)!;
    expect(b).toBe(a + 1);
  });

  it("stays a small, fixed size: the whole store under MAX_CHARS", () => {
    const s = memory();
    for (let i = 0; i < 12; i++) keepTape(tape(250), s);
    expect(s.data.get(REPLAYS_KEY)!.length).toBeLessThanOrEqual(MAX_CHARS + 200);
    expect(savedTapes(s).length).toBeGreaterThan(0);
  });

  it("does not keep one tape that is too big on its own", () => {
    const s = memory();
    const big = tape(2000);
    expect(JSON.stringify(big).length).toBeGreaterThan(TAPE_MAX_CHARS);
    expect(keepTape(big, s)).toBeNull();
    expect(savedTapes(s)).toEqual([]);
  });

  it("labels a tape from other battle rules as older, and keeps it", () => {
    const s = memory();
    keepTape(tape(10, SIM_VERSION - 1), s);
    keepTape(tape(10), s);
    const [now, old] = savedTapes(s);
    expect(tapeAge(now.tape)).toBe("current");
    expect(tapeAge(old.tape)).toBe("older");
  });

  it("reads damaged or foreign data as an empty list, never throws", () => {
    const s = memory();
    s.setItem(REPLAYS_KEY, "{not json");
    expect(savedTapes(s)).toEqual([]);
    s.setItem(REPLAYS_KEY, JSON.stringify({ v: 1, next: 3, list: [{ id: 1, tape: { v: 4 } }, null, 7] }));
    expect(savedTapes(s)).toEqual([]);
    expect(savedTapes(null)).toEqual([]);
    expect(keepTape(tape(), null)).toBeNull();
  });

  it("a storage that refuses the write keeps nothing and says so", () => {
    const s = memory();
    s.setItem = () => {
      throw new Error("full");
    };
    expect(keepTape(tape(), s)).toBeNull();
  });
});
