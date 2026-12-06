/**
 * The screens that load on first use (src/app/pieces.ts): each one loads,
 * and a real build of the game puts each in its own file, out of the start
 * download, with every file the build makes in the offline store's list
 * (the service worker's precache), so the game still works fully offline
 * after the first visit. The styles stay in the one stylesheet the first
 * screen loads.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
// @ts-expect-error -- as above.
import { tmpdir } from "node:os";
// @ts-expect-error -- as above.
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { allPieces } from "./lazy";
import * as pieces from "./pieces";

/** Each piece: its module and a function it must offer. */
const TABLE: Record<string, { file: string; fn: string }> = {
  "card info": { file: "src/ui/screens/cardInfo.ts", fn: "openCardInfo" },
  "deck editor": { file: "src/ui/screens/deckPicker.ts", fn: "openDeckPicker" },
  "gift reveal": { file: "src/ui/screens/chestReveal.ts", fn: "playChestReveal" },
  settings: { file: "src/ui/screens/settings.ts", fn: "openSettings" },
  adventure: { file: "src/ui/screens/adventure.ts", fn: "openAdventure" },
  banners: { file: "src/ui/screens/fourBanners.ts", fn: "openFourBanners" },
  challenges: { file: "src/ui/screens/challenges.ts", fn: "openChallenges" },
  watch: { file: "src/ui/screens/watch.ts", fn: "openWatch" },
  family: { file: "src/ui/screens/family.ts", fn: "openFamily" },
  "trophy trail": { file: "src/ui/screens/road.ts", fn: "openRoad" },
  "party modes": { file: "src/ui/screens/partyModes.ts", fn: "openPartyModes" },
  draft: { file: "src/ui/screens/draft.ts", fn: "openDraft" },
  saves: { file: "src/ui/screens/saveSheet.ts", fn: "openCodeSheet" },
  "keep safe": { file: "src/ui/screens/keepSafeSheet.ts", fn: "openHomeScreenTip" },
  studio: { file: "src/ui/screens/studio.ts", fn: "openStudio" },
  lobby: { file: "src/ui/screens/lobby.ts", fn: "openFriendLobby" },
  tutorial: { file: "src/ui/tutorialOverlay.ts", fn: "startTutorial" },
};

/**
 * Modules that go with a piece: the start must not hold them either (the
 * Grown-ups corner and the Problem report come with Settings; the friend
 * games' session and overlay with the lobby).
 */
const WITH_PIECES = [
  "src/ui/screens/grownUps.ts",
  "src/ui/screens/problemReport.ts",
  "src/ui/grownUpsWords.ts",
  "src/net/session.ts",
  "src/ui/onlineOverlay.ts",
  "src/content/clipData.ts",
];

/** Where to import a light part from instead, for the message when a piece slips back into the start. */
const LIGHT: Record<string, string> = {
  "src/ui/screens/grownUps.ts": "registerGrownUpRows from src/ui/grownUpRows.ts",
  "src/ui/screens/fourBanners.ts": "the tile and words from src/ui/screens/fourBannersTile.ts",
  "src/ui/screens/family.ts": "the hooks and results card from src/ui/familyWire.ts",
  "src/ui/screens/watch.ts": "the Watch again card from src/ui/watchAgain.ts",
  "src/ui/screens/deckPicker.ts": "the slot switcher from src/ui/screens/deckSlots.ts",
  "src/ui/screens/cardInfo.ts": "cardProgress and unlockArena from src/ui/screens/cardProgress.ts",
  "src/ui/screens/chestReveal.ts": "buzz, rewardSound and rarityLabel from src/ui/screens/rewardFeel.ts",
  "src/ui/screens/saveSheet.ts": "the save words and picture from src/ui/screens/saveWords.ts",
  "src/ui/screens/partyModes.ts": "partyIsNew from src/ui/screens/partyTile.ts",
  "src/ui/screens/road.ts": "roadButton and roadReached from src/ui/screens/roadTile.ts",
  "src/ui/tutorialOverlay.ts": "HAND_SVG from src/ui/handArt.ts and tutorialDone from src/game/tutorial.ts",
  "src/ui/screens/settings.ts": "DIGIT_OPTIONS from src/ui/digitOptions.ts",
};

describe("the screens that load on first use", () => {
  it("are all listed, each once, and each one loads with what it opens", async () => {
    const names = allPieces().map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(Object.keys(TABLE).sort());
    // Every piece the list exports is one of them.
    const exported = Object.values(pieces).map((p) => p.name);
    expect([...exported].sort()).toEqual([...names].sort());
    for (const p of allPieces()) {
      const m = (await p.load()) as Record<string, unknown>;
      expect(typeof m[TABLE[p.name].fn], `${p.name}: ${TABLE[p.name].fn}`).toBe("function");
      expect(p.now()).toBe(m);
    }
  }, 120_000);
});

describe("a real build of the game", () => {
  it("puts each piece in its own file out of the start, and the offline store lists every file", async () => {
    // The checkout: two folders up from this file.
    const root = decodeURIComponent(new URL("../..", import.meta.url).pathname).replace(/\/$/, "");
    const out = mkdtempSync(join(tmpdir(), "pieces-build-"));
    try {
      const { build } = await import("vite");
      type Chunk = { type: "chunk"; fileName: string; isEntry: boolean; modules: Record<string, unknown>; imports: string[]; viteMetadata?: { importedCss: Set<string> } };
      type Asset = { type: "asset"; fileName: string };
      const result = (await build({
        root,
        configFile: join(root, "vite.config.ts"),
        logLevel: "silent",
        build: { outDir: out, emptyOutDir: true },
      })) as { output: (Chunk | Asset)[] } | { output: (Chunk | Asset)[] }[];
      const output = (Array.isArray(result) ? result[0] : result).output;
      const chunks = output.filter((o): o is Chunk => o.type === "chunk");
      const rel = (id: string): string => relative(root, id).split("\\").join("/");
      const entry = chunks.find((c) => c.isEntry && Object.keys(c.modules).some((id) => rel(id) === "src/main.ts"));
      expect(entry, "the start's own script").toBeTruthy();
      const startMods = new Set(Object.keys(entry!.modules).map(rel));
      // What the start loads with it: its own script and the scripts it imports.
      const startFiles = new Set([entry!.fileName, ...entry!.imports]);

      // Each piece (and what goes with it) is out of the start, in a file of its own.
      const inStart = [...Object.values(TABLE).map((t) => t.file), ...WITH_PIECES].filter((f) => startMods.has(f));
      expect(
        inStart.map((f) => `${f} is in the start download again: import ${LIGHT[f] ?? "it through src/app/pieces.ts"} instead of the module itself`),
      ).toEqual([]);
      for (const [name, { file }] of Object.entries(TABLE)) {
        const home = chunks.find((c) => Object.keys(c.modules).some((id) => rel(id) === file));
        expect(home, `${name}: built into a file`).toBeTruthy();
        expect(startFiles.has(home!.fileName), `${name}: not a file the start loads`).toBe(false);
      }

      // The styles stay in the one stylesheet the first screen loads: no piece brings its own.
      const assets = readdirSync(join(out, "assets")) as string[];
      expect(assets.filter((f) => f.endsWith(".css"))).toHaveLength(1);
      for (const c of chunks) {
        if (c === entry) continue;
        expect([...(c.viteMetadata?.importedCss ?? [])], `${c.fileName} brings a stylesheet of its own`).toEqual([]);
      }

      // The offline store (the worker's precache) lists every file the build made, pieces included.
      const sw = readFileSync(join(out, "sw.js"), "utf8");
      const listed = JSON.parse(/const PRECACHE = (\[[^\]]*\]);/.exec(sw)![1]) as string[];
      const files = assets.filter((f) => !f.endsWith(".map")).map((f) => `assets/${f}`);
      expect([...listed].sort()).toEqual([...files].sort());
      for (const c of chunks) expect(listed, c.fileName).toContain(c.fileName);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 240_000);
});
