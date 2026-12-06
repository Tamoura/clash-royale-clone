import { describe, expect, it } from "vitest";
import { piece, warmPieces, WARM_RECHECK_MS, WARM_START_MS, type Piece, type WarmDeps } from "./lazy";

/** A piece whose loads the test settles by hand. */
function handPiece(name: string): { p: Piece<{ name: string }>; loads: () => number; settle: (ok: boolean) => Promise<void> } {
  let n = 0;
  let pending: { resolve: (m: { name: string }) => void; reject: (e: Error) => void } | null = null;
  const p = piece(name, () => {
    n++;
    return new Promise<{ name: string }>((resolve, reject) => {
      pending = { resolve, reject };
    });
  });
  return {
    p,
    loads: () => n,
    settle: async (ok) => {
      const at = pending!;
      pending = null;
      if (ok) at.resolve({ name });
      else at.reject(new Error("Failed to fetch dynamically imported module"));
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

describe("a piece that loads on first use", () => {
  it("loads once, then is there at once (now)", async () => {
    const h = handPiece("one");
    expect(h.p.now()).toBeNull();
    const a = h.p.load();
    const b = h.p.load();
    expect(h.loads()).toBe(1); // one load at a time
    await h.settle(true);
    expect(await a).toEqual({ name: "one" });
    expect(await b).toBe(await a);
    expect(h.p.now()).toEqual({ name: "one" });
    await h.p.load();
    expect(h.loads()).toBe(1); // kept once in
  });

  it("forgets a load that failed, so the next try asks the network again", async () => {
    const h = handPiece("two");
    const first = h.p.load();
    await h.settle(false);
    await expect(first).rejects.toThrow(/dynamically imported module/);
    expect(h.p.now()).toBeNull();
    const again = h.p.load();
    expect(h.loads()).toBe(2);
    await h.settle(true);
    expect(await again).toEqual({ name: "two" });
  });
});

/** Timers and idle time the test runs by hand. */
function fakeWarm(): WarmDeps & { run: () => void; calmNow: boolean; aliveNow: boolean; delays: number[] } {
  const queue: (() => void)[] = [];
  const d = {
    calmNow: true,
    aliveNow: true,
    delays: [] as number[],
    idle: (fn: () => void) => queue.push(fn),
    later: (fn: () => void, ms: number) => {
      d.delays.push(ms);
      queue.push(fn);
    },
    calm: () => d.calmNow,
    alive: () => d.aliveNow,
    run: () => {
      const fn = queue.shift();
      fn?.();
    },
  };
  return d;
}

describe("the quiet warm-up after Home", () => {
  it("loads every piece one at a time in idle time, skipping ones already in", async () => {
    const a = handPiece("a");
    const b = handPiece("b");
    const c = handPiece("c");
    const done = b.p.load();
    await b.settle(true);
    await done;
    const d = fakeWarm();
    warmPieces([a.p, b.p, c.p], d);
    expect(d.delays).toEqual([WARM_START_MS]);
    d.run(); // the start: asks for idle time
    expect(a.loads()).toBe(0);
    d.run(); // idle: a loads
    expect(a.loads()).toBe(1);
    d.run(); // nothing queued until a settles
    expect(c.loads()).toBe(0);
    await a.settle(true);
    d.run(); // idle: b is in already, so c
    expect(b.loads()).toBe(1);
    expect(c.loads()).toBe(1);
    await c.settle(true);
    expect([a.p.now(), c.p.now()]).toEqual([{ name: "a" }, { name: "c" }]);
  });

  it("waits while a battle is on screen, and skips a piece that failed (it loads when opened)", async () => {
    const a = handPiece("a2");
    const b = handPiece("b2");
    const d = fakeWarm();
    warmPieces([a.p, b.p], d);
    d.calmNow = false;
    d.run();
    expect(d.delays).toEqual([WARM_START_MS, WARM_RECHECK_MS]);
    expect(a.loads()).toBe(0);
    d.calmNow = true;
    d.run(); // looks again: asks for idle time
    d.run();
    expect(a.loads()).toBe(1);
    await a.settle(false);
    d.run();
    expect(b.loads()).toBe(1);
    await b.settle(true);
    expect(a.p.now()).toBeNull();
    expect(b.p.now()).toEqual({ name: "b2" });
  });

  // Round 10 review: the page going away between the steps (after the idle
  // time was asked for, or after a piece came in) was not tested.
  it("stops when the page goes away after its idle time was asked for, or after a piece came in", async () => {
    const a = handPiece("a4");
    const b = handPiece("b4");
    const d = fakeWarm();
    warmPieces([a.p, b.p], d);
    d.run(); // the start: asks for idle time
    d.aliveNow = false; // the page goes before that idle time comes
    d.run();
    expect(a.loads()).toBe(0);

    const c = handPiece("c4");
    const e = handPiece("e4");
    const d2 = fakeWarm();
    warmPieces([c.p, e.p], d2);
    d2.run();
    d2.run(); // idle: c loads
    expect(c.loads()).toBe(1);
    d2.aliveNow = false; // the page goes while c is coming in
    await c.settle(true);
    d2.run();
    d2.run();
    expect(e.loads()).toBe(0);
  });

  it("does nothing once the page is gone or it was stopped", () => {
    const a = handPiece("a3");
    const d = fakeWarm();
    warmPieces([a.p], d);
    d.aliveNow = false;
    d.run();
    d.run();
    expect(a.loads()).toBe(0);
    const d2 = fakeWarm();
    const stop = warmPieces([a.p], d2);
    d2.run();
    stop();
    d2.run();
    expect(a.loads()).toBe(0);
  });
});
