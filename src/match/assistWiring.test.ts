/**
 * Round 10 integration: the Helper and Slower pace (S55) with the screens
 * that now load on first use (lighter start). Those screens (the guided
 * battle and Teach a grown-up, Family turns, Watch again and the show-me
 * clips, Challenges and the attack puzzles, the Adventure Trail, Four
 * Banners, Draft, Party modes, the friend-game lobby) only ask main.ts to
 * start a battle; none of them can switch the Helper on by itself. main.ts
 * decides once, at each solo battle's start (armAssist inside
 * announceMatchStart), from flags every start path sets before it:
 *
 * - a replay or clip: `replaying = true` (neither, assist.ts);
 * - a Family turn: `guestBattle = true` (neither);
 * - Teach a grown-up: a guest battle of the guided battle (neither);
 * - the guided battle: the tutorial challenge (neither);
 * - a friend game: its own start (online.ts) clears both;
 * - a puzzle or challenge: the challenge kind (Slower pace only).
 *
 * assist.test.ts checks the rules themselves; this file checks that they
 * are what main.ts and the lazily loaded screens actually use.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync, readdirSync } from "node:fs";

const SRC = new URL("../", import.meta.url);
const main = readFileSync(new URL("main.ts", SRC), "utf8") as string;

/** A top-level function's body in main.ts (from its line to the next top-level closing brace). */
function body(name: string): string {
  const start = main.search(new RegExp(`^(?:async )?function ${name}\\(`, "m"));
  expect(start, name).toBeGreaterThan(0);
  const end = main.indexOf("\n}\n", start);
  return main.slice(start, end + 2);
}

/** Where `needle` first appears in `text` (it must). */
function at(text: string, needle: string, what: string): number {
  const i = text.indexOf(needle);
  expect(i, `${what}: ${needle}`).toBeGreaterThanOrEqual(0);
  return i;
}

describe("the Helper is armed in one place, from the flags every start sets", () => {
  it("armAssist runs once per solo battle start, inside announceMatchStart, and nowhere else", () => {
    expect(main.match(/\barmAssist\(\);/g)).toHaveLength(1);
    expect(body("announceMatchStart")).toContain("armAssist();");
  });

  it("armAssist asks assist.ts with this battle's own flags (kind, guest, trail puzzle, online, guided battle, watching)", () => {
    const b = body("armAssist");
    for (const flag of [
      "kind: battleKind",
      "guest: guestBattle",
      "trailPuzzle: soloNow().trailPuzzle",
      "online: onlineSession() !== null",
      'tutorial: activeChallenge?.id === "tutorial"',
      "watching: replaying",
    ]) {
      expect(b, flag).toContain(flag);
    }
    expect(b).toMatch(/helperFits\(b\) && helperOn\(\)/);
    expect(b).toMatch(/slowerFits\(b\) && slowerOn\(\)/);
  });

  it("each start path sets its flags before it announces the start", () => {
    const paths: [string, string[]][] = [
      // A replay and a kept battle or clip (Watch again, loaded on first use): watching.
      ["startReplay", ["replaying = true"]],
      ["startTape", ["replaying = true"]],
      // A Family turn (loaded on first use): a guest battle.
      ["startFamilyTurn", ["guestBattle = true", "replaying = false"]],
      // Challenges, puzzles, the trail, Four Banners, Draft, the daily battle,
      // the guided battle and Teach a grown-up: guest only when asked (Teach).
      ["startSpecialBattle", ["guestBattle = pendingGuest", "replaying = false"]],
      // Trophy battles and party modes.
      ["startLadder", ["guestBattle = false", "replaying = false"]],
    ];
    for (const [fn, sets] of paths) {
      const b = body(fn);
      const announce = at(b, "announceMatchStart();", fn);
      for (const s of sets) expect(at(b, s, fn), `${fn} sets ${s} first`).toBeLessThan(announce);
    }
    // Teach a grown-up starts the guided battle as a guest battle.
    const tut = readFileSync(new URL("ui/tutorialOverlay.ts", SRC), "utf8") as string;
    expect(tut).toContain("if (guide) ctx.startChallenge(ch, { guest: true });");
  });

  it("a friend game's start clears the Helper and Slower pace", () => {
    const i = at(main, 'on("matchStart", (m) => {\n  if (!m.online) return;', "online start");
    const handler = main.slice(i, main.indexOf("\n});", i));
    expect(handler).toContain("battleHelper = null;");
    expect(handler).toContain("slowerPace = false;");
    expect(handler).toContain("helperHud.setBattle(null);");
  });

  it("no screen that loads on first use can reach the Helper itself", () => {
    const pieces = readFileSync(new URL("app/pieces.ts", SRC), "utf8") as string;
    const files = [...pieces.matchAll(/import\("\.\.\/([^"]+)"\)/g)].map((m) => `${m[1]}.ts`);
    expect(files.length).toBeGreaterThanOrEqual(17);
    // Each lazily loaded screen, and every file beside it in its folder that it may pull in.
    for (const f of files) {
      const text = readFileSync(new URL(f, SRC), "utf8") as string;
      expect(text, f).not.toMatch(/from "[./]*(?:match\/)?(?:helper|assist)"|meta\/helperSettings|helperHud|BattleHelper/);
    }
    // Only main.ts makes a Helper or asks where it fits (helper.ts is the Helper itself).
    const users: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(new URL(dir, SRC), { withFileTypes: true }) as { name: string; isDirectory(): boolean }[]) {
        const p = `${dir}${e.name}`;
        if (e.isDirectory()) walk(`${p}/`);
        else if (/\.ts$/.test(e.name) && !/\.test\.ts$|\.testkit\.ts$/.test(e.name)) {
          const t = readFileSync(new URL(p, SRC), "utf8") as string;
          if (/\bBattleHelper\b|from "[./]*match\/assist"|from "\.\/assist"/.test(t)) users.push(p);
        }
      }
    };
    walk("");
    expect(users.sort()).toEqual(["main.ts", "match/helper.ts"]);
  });
});
