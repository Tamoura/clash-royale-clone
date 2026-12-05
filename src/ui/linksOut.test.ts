/**
 * Links out of the game appear only inside the grown-up gate (S51). The
 * one page out today is the privacy page, in the Grown-ups corner
 * (screens/grownUps.ts). Anything else that opens another page, a new tab,
 * a mail or a phone app, or the system share menu fails here; the save
 * file's download link is a file on the tablet, never a page, and the
 * lobby's Share sends only a game's invite link (the parents' card says so).
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

/** Places allowed to hold a link out, with why. */
const ALLOWED: Record<string, string> = {
  "src/ui/screens/grownUps.ts": "the privacy page, opened from the Grown-ups corner, behind the gate",
  "src/ui/screens/saveSheet.ts": "Save to a file: a download of the save code (a blob on the tablet), never a page",
  "src/ui/screens/lobby.ts":
    "Share on Play a friend: the tablet's own share menu with this game's invite link and code only (the card and the privacy page say so); a friend still needs the host's Let them in",
};

/** What opens somewhere else: a new window or tab, a link element, mail or phone links, the system share menu, or leaving for another address. */
const LINK_OUT =
  /window\.open\(|_blank|createElement\(\s*["']a["']\s*\)|<a\s|\bmailto:|\btel:|location\.assign\(|location\.href\s*=[^=]|navigator\.share\b|navigator\.canShare\b/;

function sources(): string[] {
  return (readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[])
    .map((f) => `src/${f.replace(/\\/g, "/")}`)
    .filter((f) => f.endsWith(".ts") && !/\.test\.ts$|testkit\.ts$/.test(f));
}

describe("links out of the game", () => {
  it("are only in the places that say why (the privacy page sits behind the grown-up gate)", () => {
    const found = sources().filter((f) => LINK_OUT.test(readFileSync(`${ROOT}${f}`, "utf8") as string));
    expect(found.sort()).toEqual(Object.keys(ALLOWED).sort());
    const html = readFileSync(`${ROOT}index.html`, "utf8") as string;
    expect(html).not.toMatch(/<a\s|_blank|window\.open\(/);
  });

  it("the privacy page opens only from the corner, which only the gate opens", () => {
    const corner = readFileSync(`${ROOT}src/ui/screens/grownUps.ts`, "utf8") as string;
    expect(corner.match(/window\.open\(/g)).toHaveLength(1);
    // The corner's own entry asks for a grown-up before it opens.
    expect(corner).toMatch(/if \(!\(await askGrownUp\(\)\)\) return false;\s*openGrownUps\(deps\);/);
    // Settings reaches the corner only through that entry.
    const settings = readFileSync(`${ROOT}src/ui/screens/settings.ts`, "utf8") as string;
    expect(settings).not.toMatch(/openGrownUps\(|openPrivacyPage\(/);
    const callers = sources().filter((f) => f !== "src/ui/screens/grownUps.ts" && /\bopenGrownUps\(|openPrivacyPage\(/.test(readFileSync(`${ROOT}${f}`, "utf8") as string));
    expect(callers).toEqual([]);
  });

  it("the lobby's Share sends only the invite link and its code, and the parents are told", () => {
    const lobby = readFileSync(`${ROOT}src/ui/screens/lobby.ts`, "utf8") as string;
    expect(lobby.match(/navigator\.share\(/g)).toHaveLength(1);
    expect(lobby).toMatch(/await navigator\.share\(\{ title: document\.title, text, url \}\);/);
    expect(lobby).toMatch(/const url = inviteLink\(code\);/);
    const card = readFileSync(`${ROOT}src/ui/grownUpsWords.ts`, "utf8") as string;
    expect(card).toContain("Share sends only the game's invite link.");
  });

  it("the privacy page asks two sums first, and opens inside the tap that passes them", () => {
    const corner = readFileSync(`${ROOT}src/ui/screens/grownUps.ts`, "utf8") as string;
    expect(corner).toMatch(/askGrownUp\(\{ sumOnly: true, onPass: \(\) => openPrivacyPage\(deps\.open\) \}\)/);
  });

  it("the save file link is a download of the code, not a page", () => {
    const save = readFileSync(`${ROOT}src/ui/screens/saveSheet.ts`, "utf8") as string;
    expect(save).toMatch(/URL\.createObjectURL\(new Blob\(/);
    expect(save).toMatch(/a\.download = name;/);
  });
});
