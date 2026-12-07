/**
 * Watch again for round 9's own battles (match/kindTapes.ts): which of them
 * are kept, and that a kept one plays back exactly.
 */
import { afterEach, describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, RIVER_Y } from "../game/arena";
import { checkDeploy, deployCard, effectiveCard, sideState } from "../game/battle";
import { createBot } from "../game/bot";
import { setCardOverrides, type CardId } from "../game/cards";
import { seededRng } from "../game/pilot";
import { TRAIL, TYPICAL_DECKS, trailBattle } from "../content/adventure";
import { foesFor } from "../content/bannerFoes";
import { STARTER_LOADOUT, TrailRun, trailChallenge, trailSetup, type TrailVariant } from "./adventureRun";
import { tierProfile } from "./difficulty";
import { trailTapeSetup } from "./kindTapes";
import { battleFromSetup, playTape, runToEnd, sameStart, soloRun, TapeRecorder, type SoloRun, type Tape, type TapeSetup } from "./tape";

/** A stand-in for the child: an affordable card on a legal tile every 2.5-4.5 s. */
function kid(seed: number): (r: SoloRun) => void {
  const rng = seededRng(seed);
  let wait = 60;
  return (r) => {
    const b = r.battle;
    if (b.result || --wait > 0) return;
    wait = 75 + Math.floor(rng() * 60);
    const me = sideState(b, "player");
    const ready = me.hand.cards.filter((id) => {
      const eff = effectiveCard(b, "player", id);
      return eff !== null && eff.cost <= me.elixir.amount;
    });
    if (ready.length === 0) return;
    const id = ready[Math.floor(rng() * ready.length)];
    const spell = effectiveCard(b, "player", id)!.card.kind === "spell";
    for (let tries = 0; tries < 8; tries++) {
      const x = 0.5 + rng() * (ARENA_WIDTH - 1);
      const y = spell ? 0.5 + rng() * (ARENA_HEIGHT - 1) : ARENA_HEIGHT - (1.5 + rng() * (RIVER_Y - 3));
      if (checkDeploy(b, "player", id, x, y) !== "ok") continue;
      if (deployCard(b, "player", id, x, y)) r.rec?.deploy(r.steps, "player", id, x, y);
      return;
    }
  };
}

const deckFor = (chapter: number): readonly CardId[] => TYPICAL_DECKS[Math.min(TYPICAL_DECKS.length - 1, Math.max(0, chapter - 1))];

afterEach(() => setCardOverrides(null));

describe("Adventure Trail battles on Watch again", () => {
  for (const variant of ["normal", "gentle", "hard"] as TrailVariant[]) {
    it(`${variant}: kept exactly when no marching troops or goal changes the battle`, () => {
      let kept = 0;
      for (const b of TRAIL) {
        const setup = trailSetup(b, variant, { deck: deckFor(b.chapter), ...STARTER_LOADOUT });
        const tape = trailTapeSetup(setup);
        const changed = !!b.puzzle || trailChallenge(setup).waves.length > 0;
        expect(tape === null, `${b.id} (${variant})`).toBe(changed);
        if (!tape) continue;
        kept++;
        // The tape's setup rebuilds the very battle the trail starts (its start setup included).
        expect(tape.start ?? null, `${b.id} (${variant}) keeps its start`).toEqual(setup.start);
        expect(sameStart(tape, new TrailRun(setup).battle), `${b.id} (${variant}) starts the same`).toBe(true);
      }
      // Most of the trail can be watched again.
      expect(kept).toBeGreaterThanOrEqual(20);
    });
  }

  it("a puzzle battle and marching troops are never kept", () => {
    for (const id of ["adv-big-push", "adv-help-coming"]) {
      const b = trailBattle(id)!;
      expect(trailTapeSetup(trailSetup(b, "normal", { deck: deckFor(b.chapter), ...STARTER_LOADOUT })), id).toBeNull();
    }
  });

  it("round 11: a weaker King, a fort and fewer Sparks for them are kept, the tape's start rebuilding them", () => {
    for (const id of ["adv-first-steps", "adv-builders", "adv-race"]) {
      const b = trailBattle(id)!;
      const setup = trailSetup(b, "normal", { deck: deckFor(b.chapter), ...STARTER_LOADOUT });
      const tape = trailTapeSetup(setup);
      expect(tape?.start, id).toBeDefined();
      expect(sameStart(tape!, new TrailRun(setup).battle), id).toBe(true);
    }
  });

  for (const id of ["adv-triple", "adv-cannon-towers", "adv-salvo", "adv-gate-2", "adv-first-steps", "adv-builders", "adv-race"]) {
    it(`"${id}" is taped as it is played and plays back to the same end`, () => {
      const b = trailBattle(id)!;
      const setup = trailSetup(b, "normal", { deck: deckFor(b.chapter), ...STARTER_LOADOUT });
      const tapeSetup = trailTapeSetup(setup)!;
      expect(tapeSetup).not.toBeNull();
      const run = new TrailRun(setup);
      const rec = new TapeRecorder({ kind: "adventure", arena: b.arena, setup: tapeSetup, title: [b.name[0], b.name[1]] });
      const r = soloRun({ battle: run.battle, bot: createBot(4242, setup.profile!), rec, before: kid(7) });
      runToEnd(r);
      expect(r.battle.result).not.toBeNull();
      const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
      expect(tape.moves.filter((m) => m[1] === 1).length, "the computer's moves are on the tape").toBeGreaterThan(2);
      const played = playTape(tape);
      expect(played.refused).toBe(0);
      expect(played.matched).toBe(true);
      expect(played.battle.result?.winner ?? null).toBe(tape.end.winner);
    });
  }
});

describe("Four Banners battles on Watch again", () => {
  it("every bot's battle is taped from its two decks and plays back to the same end", () => {
    for (const foe of foesFor(4)) {
      const setup: TapeSetup = {
        decks: [[...deckFor(4)], [...foe.deck]],
        levels: [{}, {}],
        elixirRate: 1,
        towers: ["princess", "princess"],
        abilities: ["rally", "rally"],
      };
      const battle = battleFromSetup(setup);
      expect(sameStart(setup, battle)).toBe(true);
      const rec = new TapeRecorder({ kind: "banners", arena: "training-camp", setup, title: ["Four Banners", "أربع رايات"], foeName: [foe.name[0], foe.name[1]] });
      const r = soloRun({ battle, bot: createBot(99, tierProfile(foe.tier)), rec, before: kid(11) });
      runToEnd(r);
      const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
      expect(tape.kind).toBe("banners");
      expect(tape.foeName).toEqual([foe.name[0], foe.name[1]]);
      const played = playTape(tape);
      expect(played.matched, foe.id).toBe(true);
    }
  });
});
