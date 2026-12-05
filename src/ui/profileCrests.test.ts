/**
 * The profile crests (icons.ts crest-0 .. crest-11): no star and no
 * crescent is drawn anywhere (the owner's rule), so none of the twelve
 * emblems is one. Crests are kept by their number, so the two that were a
 * star (the default) and a crescent are redrawn in place: a flower and a fish.
 */
import { describe, expect, it } from "vitest";
import { icon, type CrestIndex } from "./icons";

const CRESTS = Array.from({ length: 12 }, (_, i) => icon(`crest-${i as CrestIndex}`));

/** The corner points of a path drawn with straight lines only, or null when it has curves. */
function polygon(d: string): [number, number][] | null {
  if (/[aAcCqQsStT]/.test(d)) return null;
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  if (/[hHvVlm]/.test(d.replace(/^M/, ""))) return null; // relative or axis moves: not a plain point list
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
}

/** A star outline: 8 or more corners whose distance from the middle goes far, near, far, near. */
function isStar(pts: [number, number][]): boolean {
  if (pts.length < 8 || pts.length % 2 !== 0) return false;
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const r = pts.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const even = r.filter((_, i) => i % 2 === 0);
  const odd = r.filter((_, i) => i % 2 === 1);
  return Math.min(...even) > Math.max(...odd) * 1.3 || Math.min(...odd) > Math.max(...even) * 1.3;
}

describe("profile crests", () => {
  it("draw no star: no outline of alternating far and near corners", () => {
    for (const [i, svg] of CRESTS.entries()) {
      for (const [, d] of svg.matchAll(/<path[^>]* d="([^"]+)"/g)) {
        const pts = polygon(d);
        if (pts) expect(isStar(pts), `crest-${i}: ${d}`).toBe(false);
      }
    }
    // The guard itself works on the old star.
    expect(isStar(polygon("M12 6.5 13.2 9.8 16.8 10 14 12.1 14.9 15.5 12 13.6 9.1 15.5 10 12.1 7.2 10 10.8 9.8z")!)).toBe(true);
  });

  it("draw no crescent: no shape made of two arcs alone", () => {
    // A move to one point, then two arcs of different sizes and back: a lune. (Two equal arcs make
    // the roundel's circle; a heart's arcs join straight sides, a flame's join curves.)
    const lune = (d: string): boolean => {
      const m = /^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*([aA][^zZ]*)[zZ]$/.exec(d.trim());
      if (!m || /[b-zB-Z]/.test(m[3])) return false;
      const p = (m[3].match(/-?\d*\.?\d+/g) ?? []).map(Number);
      return p.length >= 14 && Math.abs(p[0] - p[7]) > 0.01;
    };
    for (const [i, svg] of CRESTS.entries()) {
      for (const [, d] of svg.matchAll(/<path[^>]* d="([^"]+)"/g)) expect(lune(d), `crest-${i}: ${d}`).toBe(false);
    }
    expect(lune("M14.5 6.5a5.5 5.5 0 1 0 0 10 4.5 4.5 0 1 1 0-10z")).toBe(true);
  });

  it("keep twelve crests, each a picture of its own, the default (crest-0) a flower", () => {
    expect(new Set(CRESTS).size).toBe(12);
    expect(CRESTS[0]).toContain("<circle");
    expect((CRESTS[0].match(/<circle/g) ?? []).length).toBe(6);
  });
});
