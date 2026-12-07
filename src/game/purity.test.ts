import { describe, expect, it } from "vitest";

/**
 * The sim must compute bit-identical results on every JS engine, or
 * lockstep peers (an iPhone and an Android) drift apart. IEEE-754 pins
 * + - * / and sqrt exactly, but transcendental functions, hypot and pow
 * may round differently per engine, and clocks/unseeded randomness are
 * never reproducible. A line may opt out with a trailing `// purity-allow`.
 */
const IMPURE = /Math\.(hypot|sin|cos|tan|atan2|exp|log|pow|cbrt|random)\b|Date\.now|performance\.now/;

/** Offending "file:line: text" entries in one source. */
export function impureLines(file: string, source: string): string[] {
  const out: string[] = [];
  source.split("\n").forEach((line, i) => {
    if (IMPURE.test(line) && !/\/\/ purity-allow\s*$/.test(line)) {
      out.push(`${file}:${i + 1}: ${line.trim()}`);
    }
  });
  return out;
}

describe("sim purity", () => {
  it("src/game uses only engine-exact math", () => {
    // Every non-test module in this folder, read as raw source text.
    const sources = import.meta.glob<string>(["./*.ts", "!./*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const files = Object.entries(sources);
    expect(files.length).toBeGreaterThan(5);
    const bad = files.flatMap(([file, src]) => impureLines(file, src));
    expect(bad).toEqual([]);
  });

  it("flags hypot, trig and clocks but honours purity-allow", () => {
    expect(impureLines("x.ts", "const d = Math.hypot(dx, dy);")).toHaveLength(1);
    expect(impureLines("x.ts", "a = Math.cos(t) + Math.sin(t);")).toHaveLength(1);
    expect(impureLines("x.ts", "const t = performance.now();")).toHaveLength(1);
    expect(impureLines("x.ts", "const r = Math.random(); // purity-allow")).toHaveLength(0);
    expect(impureLines("x.ts", "const d = Math.sqrt(dx * dx + dy * dy);")).toHaveLength(0);
  });
});

/**
 * Round 11 review: code outside src/game that both friends' tablets must
 * compute identically (the head start's Sparks and pace, the team
 * computer's level and deck, the battle both tablets build) is held to
 * the same rule. session.ts itself keeps clocks for the connection, so only
 * its battle builders (and the seeded dice they use) are scanned.
 */
describe("lockstep purity outside the sim (round 11)", () => {
  /** The text of `export function name` … up to its closing brace at the line start. */
  function fnSource(src: string, name: string): string {
    const at = src.search(new RegExp(`export function ${name}\\b`));
    expect(at, name).toBeGreaterThanOrEqual(0);
    const end = src.indexOf("\n}\n", at);
    return src.slice(at, end + 2);
  }

  it("the head start, the team computer's profile and both tablets' battle builders use only engine-exact math", () => {
    const sources = import.meta.glob<string>(["../match/twists.ts", "../match/teamPlay.ts", "../net/session.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(sources).sort()).toEqual(["../match/teamPlay.ts", "../match/twists.ts", "../net/session.ts"]);
    const bad = [
      ...impureLines("match/twists.ts", sources["../match/twists.ts"]),
      ...impureLines("match/teamPlay.ts", sources["../match/teamPlay.ts"]),
      ...["buildTeamOnline", "buildOnlineBattle", "mulberry32"].flatMap((f) => impureLines(`net/session.ts ${f}`, fnSource(sources["../net/session.ts"], f))),
    ];
    expect(bad).toEqual([]);
    // The scan sees what it should: an impure line in a builder is caught.
    expect(impureLines("x", fnSource("export function buildOnlineBattle() {\n  const r = Math.random();\n}\n", "buildOnlineBattle"))).toHaveLength(1);
  });
});
