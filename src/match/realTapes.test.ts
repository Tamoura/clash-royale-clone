/**
 * Two real "Last trophy battle" tapes (fixtures/): each a trophy battle
 * played by taps to its natural end on an earlier build (81b23b6, Classic;
 * 094879b, the Golden Age), exactly as that build saved it, with how it
 * ended there. Played back the way main.ts plays an older tape (startReplay
 * and its frame loop: the tape's taps and King's power at their tick, the
 * battle step, then the computer rebuilt from the tape), each must end the
 * same: the same winner, crowns, end time and battle checksum. A later
 * change that would break old replays fails here.
 */
import { describe, expect, it } from "vitest";
import { createBattle, deployCard } from "../game/battle";
import { BOT_PROFILE_DEFAULTS, createBot, tickBot, type BotProfile } from "../game/bot";
import type { CardId } from "../game/cards";
import { useAbility, type AbilityId } from "../game/abilities";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "../game/sim";
import type { TowerTroopId } from "../game/towers";
import { stateChecksum } from "../net/checksum";
import { computerMoves } from "./soloRules";
import { tapeAge } from "./tape";
import r81 from "./fixtures/replay-81b23b6.json";
import base from "./fixtures/replay-094879b.json";

const SIM_DT = 1 / 30;
const END_TICKS = Math.ceil((BATTLE_DURATION + OVERTIME_DURATION + 1) / SIM_DT);

interface OldTape {
  v: number;
  playerDeck: CardId[];
  enemyDeck: CardId[];
  playerLevels: Record<string, number>;
  enemyLevels: Record<string, number>;
  elixirRate: number;
  botSeed: number;
  botProfile: Partial<BotProfile>;
  towers?: { player: TowerTroopId; enemy: TowerTroopId };
  abilities?: { player?: AbilityId | null; enemy?: AbilityId | null };
  abilityUses?: number[];
  deploys: { t: number; c: CardId; x: number; y: number }[];
}

interface Fixture {
  build: string;
  tape: OldTape;
  end: { winner: string; crowns: number[]; sum: number; time: number };
}

/** main.ts's playback of an older tape, with `saved` as the saved Battle setup's ruleset. */
function playBack(rep: OldTape, saved: string) {
  const battle = createBattle(
    rep.playerDeck,
    rep.enemyDeck,
    { player: rep.playerLevels, enemy: rep.enemyLevels },
    rep.elixirRate,
    rep.towers ?? { player: "princess", enemy: "princess" },
    rep.abilities ?? {},
  );
  const bot = createBot(rep.botSeed, { ...BOT_PROFILE_DEFAULTS, ...rep.botProfile });
  const now = { kind: "ladder" as const, modeId: saved, guest: false, family: null, trailPuzzle: null, legacyReplay: true };
  const uses = rep.abilityUses ?? [];
  let cursor = 0;
  let ab = 0;
  let t = 0;
  for (; t < END_TICKS && !battle.result; t++) {
    while (cursor < rep.deploys.length && rep.deploys[cursor].t === t) {
      const d = rep.deploys[cursor++];
      deployCard(battle, "player", d.c, d.x, d.y);
    }
    while (ab < uses.length && uses[ab] === t) {
      ab++;
      useAbility(battle, "player");
    }
    tick(battle, SIM_DT);
    if (computerMoves(now)) tickBot(battle, bot, SIM_DT);
    battle.events.length = 0;
  }
  return {
    winner: battle.result?.winner ?? "none",
    crowns: [battle.player.crowns, battle.enemy.crowns],
    sum: stateChecksum(battle),
    time: Math.round(battle.time * 1000) / 1000,
  };
}

describe("real Last battle tapes from earlier builds play back the same", () => {
  for (const f of [r81, base] as Fixture[]) {
    it(`the ${f.build} tape: the same end, the same checksum`, () => {
      expect(tapeAge(f.tape)).toBe("current");
      expect(f.tape.deploys.length).toBeGreaterThan(20);
      expect(playBack(f.tape, "classic")).toEqual(f.end);
    }, 30_000);

    it(`the ${f.build} tape plays the same whatever the saved Battle setup (Sandbox never puts its computer to sleep)`, () => {
      expect(playBack(f.tape, "sandbox")).toEqual(f.end);
    }, 30_000);
  }
});
