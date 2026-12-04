/**
 * Emoji render differently on every device (or not at all), so UI chrome
 * uses the drawn icons in icons.ts instead. This ratchet counts emoji per
 * file and fails when a file gains any: lower noEmoji.baseline.json as
 * screens move to icons, never raise it. Files missing from the baseline
 * are allowed none. The battle emotes were the one exemption while they
 * were the tablet's own emoji; since round 8 (S08) they are drawn
 * (ui/emoteArt.ts), so nothing is exempt any more.
 */
import { describe, expect, it } from "vitest";
import baseline from "./noEmoji.baseline.json";

const EMOJI = /\p{Extended_Pictographic}/gu;

const sources = import.meta.glob<string>(
  ["../main.ts", "../render3d/hud.ts", "./**/*.ts", "!./**/*.test.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** "./x.ts" / "../main.ts" (relative to src/ui) -> "src/ui/x.ts" / "src/main.ts". */
function repoPath(key: string): string {
  return key.startsWith("./") ? `src/ui/${key.slice(2)}` : `src/${key.slice(3)}`;
}

export function emojiCount(source: string): number {
  let n = 0;
  for (const line of source.split("\n")) {
    n += line.match(EMOJI)?.length ?? 0;
  }
  return n;
}

function counts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, src] of Object.entries(sources)) {
    const n = emojiCount(src);
    if (n > 0) out[repoPath(key)] = n;
  }
  return out;
}

describe("no new emoji in UI code", () => {
  it("scans the UI sources", () => {
    expect(Object.keys(sources)).toContain("../main.ts");
    expect(Object.keys(sources)).toContain("../render3d/hud.ts");
  });

  it("no file exceeds its baseline count", () => {
    const limits = baseline as Record<string, number>;
    const over = Object.entries(counts())
      .filter(([file, n]) => n > (limits[file] ?? 0))
      .map(([file, n]) => `${file}: ${n} emoji (baseline ${limits[file] ?? 0})`);
    expect(over).toEqual([]);
  });

  it("counts emoji everywhere, the emote list too (the emotes are drawn now)", () => {
    expect(emojiCount('const s = "Win 🏆 now ⚔️";')).toBe(2);
    expect(emojiCount('const EMOTES = ["😂", "😭"];')).toBe(2);
    expect(emojiCount("plain text, 100% (ok)")).toBe(0);
  });
});
