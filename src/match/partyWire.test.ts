/**
 * How main.ts plays a party battle (S40): the party's mode and deck hold
 * for that battle and its Play again; any other start clears it, so the
 * Home Battle button plays the saved setup. main.ts boots the whole game,
 * so its wiring is read from the source, as tapes.test.ts does.
 */
import { describe, expect, it } from "vitest";

const mainSrc = import.meta.glob<string>("../main.ts", { query: "?raw", import: "default", eager: true })["../main.ts"];

function fnSource(name: string): string {
  const start = mainSrc.indexOf(`function ${name}(`);
  expect(start, `main.ts has function ${name}`).toBeGreaterThanOrEqual(0);
  const end = mainSrc.indexOf("\n}\n", start);
  return mainSrc.slice(start, end);
}

/** The ctx entry `name: ... ,` up to the next top-level ctx entry. */
function ctxEntry(name: string): string {
  const ctxStart = mainSrc.indexOf("const ctx: AppCtx = {");
  const start = mainSrc.indexOf(`\n  ${name}:`, ctxStart);
  expect(start, `ctx.${name}`).toBeGreaterThan(ctxStart);
  const next = mainSrc.slice(start + 1).search(/\n {2}[a-zA-Z]+[:(,]/);
  return mainSrc.slice(start, start + 1 + next);
}

describe("a party battle in main.ts", () => {
  it("the ladder battle reads its ruleset from the party first, then the saved choice", () => {
    expect(fnSource("activeMode")).toContain("return party?.mode ?? meta.gameMode;");
    expect(fnSource("isSandbox")).toContain("activeMode().id");
    const ladder = fnSource("startLadder");
    expect(ladder).toContain("const gameMode = activeMode();");
    expect(ladder).not.toContain("meta.gameMode");
    // Mirror deals one deck to both; else the Mixed-up deck; else the saved deck.
    expect(ladder).toContain("const myDeck = shared ?? party?.deck ?? meta.playerDeck;");
    // The battle's tape (Watch again) keeps the deck that was played and the mode's Sparks.
    expect(ladder).toContain("decks: [[...myDeck], [...foeDeck]],");
    expect(ladder).toContain("elixirRate: gameMode.elixirRate,");
  });

  it("only startParty sets a party; every other start clears it; Play again keeps it", () => {
    expect(ctxEntry("startParty")).toContain("party = { mode: play.mode, deck: play.deck ? [...play.deck] : null };");
    for (const name of ["startLadder", "startDaily", "startDraft", "startChallenge", "startReplay", "startWarmUp", "openLobby"]) {
      expect(ctxEntry(name), name).toContain("party = null");
    }
    // restart() replays the battle it was in: it never clears the party.
    expect(fnSource("restart")).not.toContain("party = null");
    expect(fnSource("restart")).toContain("startLadder();");
  });
});
