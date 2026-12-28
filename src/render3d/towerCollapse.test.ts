import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FALL_BOUNCE,
  FALL_BUCKLE,
  FALL_GRAVITY,
  FALL_SINK,
  FALL_TIME,
  FALL_TIME_KING,
  fallPose,
  newFallPose,
  seededRandom,
  settleAt,
  wallPose,
  type FallPiece,
} from "./towerCollapse";
import { ARABIC_LOOK, LOOKS } from "./arenaLooks";
import { HEAP, craftRuin } from "./scene/views/towerCraft";
import { towerStyle } from "./scene/views/towerStyles";
import { towerDome } from "./scene/arena/build";

beforeEach(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterEach(() => vi.unstubAllGlobals());

/** Every piece of every fall a battle can show: both kinds, both editions, both viewpoints, several places. */
function falls(): { tag: string; king: boolean; R: number; flights: { part: number; piece: FallPiece }[] }[] {
  const out = [];
  for (const king of [false, true]) {
    for (const golden of [false, true]) {
      for (const camSide of [1, -1]) {
        for (const seed of [3, 111, 250]) {
          const r = craftRuin({
            king, radius: king ? 1.28 : 0.95, team: 0xe53935, enemyTeam: true, camSide, seed, dome: towerDome,
            style: golden ? towerStyle(ARABIC_LOOK, "golden") : towerStyle(LOOKS.meadow, "classic"),
          });
          out.push({ tag: `${king ? "king" : "side tower"} ${golden ? "golden" : "classic"} ${camSide} ${seed}`, king, R: king ? 1.28 : 0.95, flights: r.flights });
          r.stump.geometry.dispose();
          r.heap.geometry.dispose();
        }
      }
    }
  }
  return out;
}

describe("a tower's fall", () => {
  it("is seeded: the same tower always falls the same way, another one differently, and never with the sim's luck", () => {
    const style = towerStyle(LOOKS.meadow, "classic");
    const plan = (seed: number) => craftRuin({ king: false, radius: 0.95, team: 0, enemyTeam: true, camSide: 1, style, seed }).flights;
    expect(plan(7)).toEqual(plan(7));
    expect(plan(7)).not.toEqual(plan(8));
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("every piece ends exactly where the heap keeps it, in about a second and a half (a king a little longer)", () => {
    const p = newFallPose();
    for (const f of falls()) {
      const end = f.king ? FALL_TIME_KING : FALL_TIME;
      for (const { part, piece } of f.flights) {
        const at = `${f.tag} piece ${part}`;
        expect(settleAt(piece), at).toBeLessThanOrEqual(end);
        fallPose(piece, end, p);
        expect(p.resting, at).toBe(true);
        expect([p.x, p.y, p.z], at).toEqual([piece.x1, piece.y1, piece.z1]);
        expect(p.turn, at).toBeCloseTo(piece.turn, 9);
        expect(p.scale, at).toBeCloseTo(1, 9);
      }
      // The four roofs leave as the walls give way, not before.
      const caps = f.flights.filter((x) => x.part >= HEAP.caps && x.part < HEAP.caps + 4);
      expect(caps).toHaveLength(4);
      for (const c of caps) expect(c.piece.launch).toBeGreaterThanOrEqual(FALL_BUCKLE);
    }
  });

  it("the heap is low and stays on the tower's own ground, so troops who cross it never vanish", () => {
    for (const f of falls()) {
      for (const { part, piece } of f.flights) {
        const at = `${f.tag} piece ${part}`;
        // The paving reaches 1.45 radii to each side.
        expect(Math.max(Math.abs(piece.x1), Math.abs(piece.z1)), at).toBeLessThan(f.R * 1.35);
        expect(piece.y1, at).toBeLessThan(f.R * 1.7);
      }
    }
  });

  it("falls under gravity, bounces lower each time and never dips under its rest", () => {
    const p = newFallPose();
    for (const f of falls().filter((_x, i) => i % 5 === 0)) {
      for (const { piece } of f.flights) {
        if (piece.rises) continue;
        const v = Math.sqrt(piece.up ** 2 + 2 * FALL_GRAVITY * (piece.y0 - piece.y1));
        const hit = piece.launch + (piece.up + v) / FALL_GRAVITY;
        fallPose(piece, piece.launch + 0.1, p);
        expect(p.y).toBeCloseTo(piece.y0 + piece.up * 0.1 - 0.5 * FALL_GRAVITY * 0.01, 6);
        // The first bounce's top.
        const v1 = v * FALL_BOUNCE;
        fallPose(piece, hit + v1 / FALL_GRAVITY, p);
        expect(p.y - piece.y1).toBeCloseTo(v1 ** 2 / (2 * FALL_GRAVITY), 5);
        for (let t = 0; t < 2; t += 1 / 60) {
          fallPose(piece, t, p);
          expect(p.y).toBeGreaterThanOrEqual(Math.min(piece.y0, piece.y1) - 1e-9);
        }
      }
    }
  });

  it("depends on time alone: any frame rate, or a hitch, passes through the same poses", () => {
    const { piece } = falls()[0].flights[1];
    const once = { ...fallPose(piece, 0.75, newFallPose()) };
    const p = newFallPose();
    for (let t = 0; t < 0.75; t += 1 / 144) fallPose(piece, t, p);
    expect(fallPose(piece, 0.75, p)).toEqual(once);
  });

  it("the walls shudder, then go straight down, gone in under two thirds of a second", () => {
    const w = { leanX: 0, leanZ: 0, tall: 1, wide: 1 };
    let was = 1;
    for (let t = 0; t <= 1; t += 1 / 60) {
      wallPose(t, 1, w);
      expect(w.tall).toBeLessThanOrEqual(was + 1e-9);
      expect(Math.hypot(w.leanX, w.leanZ)).toBeLessThan(0.2);
      was = w.tall;
    }
    expect(wallPose(FALL_BUCKLE, 1, w).tall).toBeGreaterThan(0.85);
    expect(wallPose(FALL_BUCKLE + FALL_SINK, 1, w).tall).toBe(0);
    expect(FALL_BUCKLE + FALL_SINK).toBeLessThan(0.67);
  });
});
