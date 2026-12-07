/**
 * Re-recording the replay fixtures under the current battle rules (S44).
 *
 * The fixtures in fixtures/ are real battles kept by the game on earlier
 * builds: the older "Last battle" tapes (format 3: the child's taps plus the
 * computer opponent's seed) and helped battles (format 4: both sides' moves).
 * Those were played under sim 3, so since the rules update they read
 * "Older version" and are never played back with the new rules (tapeAge).
 *
 * To keep testing that a battle plays back exactly, each one is played
 * again here under today's rules, off screen: the same child's taps at the
 * same steps, and the computer opponent re-run from its seed (format 3) or
 * the other side's moves at their steps (format 4). A move today's rules
 * refuse (a card not affordable any more, say) is left out, as the game
 * would. What comes out is an ordinary format 4 tape of this build, made by
 * the same recorder a live battle uses.
 *
 * `npm run tapes` (tools/record-tapes.ts) writes them as
 * fixtures/tape-v4-*.json; src/match/rerecordedTapes.test.ts fails with a
 * pointer to it whenever a rules change moves one.
 */
import { createBattle, deployCard, type CardLevels } from "../game/battle";
import { BOT_PROFILE_DEFAULTS, createBot, type BotProfile } from "../game/bot";
import type { CardId } from "../game/cards";
import { useAbility, type AbilityId } from "../game/abilities";
import type { TowerTroopId } from "../game/towers";
import {
  battleFromSetup,
  enterTapeWorld,
  runToEnd,
  soloRun,
  stepSolo,
  TapePlayer,
  TapeRecorder,
  type Tape,
  type TapeSetup,
} from "./tape";

/** The older single "Last battle" tape (format 3), as main.ts kept it. */
export interface LegacyTape {
  v: 3;
  playerDeck: CardId[];
  enemyDeck: CardId[];
  playerLevels: CardLevels;
  enemyLevels: CardLevels;
  elixirRate: number;
  botSeed: number;
  botProfile: Partial<BotProfile>;
  towers?: { player: TowerTroopId; enemy: TowerTroopId };
  abilities?: { player?: AbilityId | null; enemy?: AbilityId | null };
  abilityUses?: number[];
  deploys: { t: number; c: CardId; x: number; y: number }[];
}

/** The longest a re-recorded battle may run: regular time, overtime and a margin (six minutes). */
const MAX_STEPS = 30 * 60 * 6;

/** A format 3 tape's setup as a format 4 tape holds it. */
export function legacySetup(t: LegacyTape): TapeSetup {
  return {
    decks: [t.playerDeck, t.enemyDeck],
    levels: [t.playerLevels, t.enemyLevels],
    elixirRate: t.elixirRate,
    towers: [t.towers?.player ?? "princess", t.towers?.enemy ?? "princess"],
    abilities: [t.abilities?.player ?? null, t.abilities?.enemy ?? null],
  };
}

/**
 * Play a format 3 tape again under today's rules: its taps and King's power
 * at their steps, the computer opponent re-run from its seed and profile,
 * every accepted move recorded. `arena` is the look it is shown in.
 */
export function rerecordLegacy(t: LegacyTape, arena: string): Tape {
  const setup = legacySetup(t);
  const battle = createBattle(
    t.playerDeck,
    t.enemyDeck,
    { player: t.playerLevels, enemy: t.enemyLevels },
    t.elixirRate,
    { player: setup.towers[0], enemy: setup.towers[1] },
    { player: setup.abilities[0], enemy: setup.abilities[1] },
  );
  const rec = new TapeRecorder({ kind: "ladder", mode: "classic", arena, setup });
  const uses = t.abilityUses ?? [];
  let cursor = 0;
  let ab = 0;
  const run = soloRun({
    battle,
    bot: createBot(t.botSeed, { ...BOT_PROFILE_DEFAULTS, ...t.botProfile }),
    rec,
    before: (r) => {
      const step = r.steps;
      while (cursor < t.deploys.length && t.deploys[cursor].t < step) cursor++;
      while (cursor < t.deploys.length && t.deploys[cursor].t === step) {
        const d = t.deploys[cursor++];
        if (deployCard(r.battle, "player", d.c, d.x, d.y)) rec.deploy(step, "player", d.c, d.x, d.y);
      }
      while (ab < uses.length && uses[ab] < step) ab++;
      while (ab < uses.length && uses[ab] === step) {
        ab++;
        if (useAbility(r.battle, "player")) rec.ability(step, "player");
      }
    },
  });
  runToEnd(run, MAX_STEPS);
  return rec.finish(run.battle, run.steps);
}

/**
 * Play a format 4 tape's moves again under today's rules (both sides', each
 * at its own half step, as Watch again plays them), keeping its kind, look
 * and words, every accepted move recorded. A clip stops at its last step; a
 * battle at its result.
 */
export function rerecordTape(t: Tape): Tape {
  const { moves: _moves, end: _end, v: _v, sim: _sim, ...head } = t;
  const rec = new TapeRecorder(head);
  const undo = enterTapeWorld(t.setup);
  try {
    const run = soloRun({ battle: battleFromSetup(t.setup), challenge: t.setup.challenge ?? null, player: new TapePlayer(t, rec) });
    if (t.kind === "clip") while (run.steps < t.end.steps) stepSolo(run);
    else runToEnd(run, MAX_STEPS);
    return rec.finish(run.battle, run.steps);
  } finally {
    undo();
  }
}
