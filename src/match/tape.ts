/**
 * Battle tapes (S43, "Watch again"): everything needed to play a solo
 * battle again exactly, kept small enough to store a handful per player.
 *
 * A tape holds the battle's setup (the two decks, card levels, Sparks
 * rate, tower troops, King's abilities, and the few things outside the
 * battle state a battle can depend on: a Crazy scramble's seed, the Studio
 * champion as it was, a challenge's own waves) and BOTH sides' moves, each
 * at the exact sim step it was made. Playing it never runs the computer
 * opponent again: its moves are on the tape too, so a later change to the
 * computer opponent cannot change a saved battle (the review's point: the
 * older replays re-ran the bot from its seed). Only a change to the battle
 * rules (SIM_VERSION) can; such a tape is labelled "older version" and not
 * played (tapeAge). The rules release (S44) is where that first happens.
 *
 * The order inside one sim step is the frame loop's in main.ts: the
 * child's moves (made between frames) come before the step, the computer
 * opponent's after it. A move's `half` is 2 x step (before) or
 * 2 x step + 1 (after). The headless runner below (stepSolo) keeps the
 * same order, so tests prove a recording plays back to the same end.
 *
 * A tape only calls createBattle (and its start setup), deployCard,
 * useAbility, raiseShield, tick and the challenge waves, as a live battle
 * does.
 */
import type { Side } from "../game/arena";
import { createBattle, deployCard, sideState, type BattleState, type CardLevels } from "../game/battle";
import { useAbility, type AbilityId } from "../game/abilities";
import { tickBot, type BotState } from "../game/bot";
import { crazyCards, setCardOverrides, type CardId } from "../game/cards";
import { applyChampion, loadChampion, type ChampionDef } from "../game/customcard";
import { applyWaves, challengeStatus, type Challenge } from "../game/challenges";
import { applySetup, type BattleSetup } from "../game/setup";
import { raiseShield } from "../game/shield";
import { tick } from "../game/sim";
import type { TowerTroopId } from "../game/towers";
import { SIM_VERSION } from "../game/version";
import { stateChecksum } from "../net/checksum";

/** The tape format this build writes. Format 3 is the older single tape (main.ts, player moves only). */
export const TAPE_FORMAT = 4;

/**
 * The computer opponent's version, for tapes that re-run it (format 3, the
 * older "Last battle" tape). Bump it when the bot's play changes (S44):
 * those tapes are then labelled "older version". Format 4 tapes carry the
 * bot's moves and never depend on it.
 */
export const BOT_RULES = 1;

/** One sim step, as main.ts runs them. */
export const SIM_DT = 1 / 30;

/**
 * Battles a tape is made for. "clip" is a bundled show-me clip (src/content/clips.ts).
 * Never taped (they cannot be played back exactly, or must not be kept):
 * friend games (the friend's moves come over the network, and they are not
 * solo battles), the guided first battle (the coach freezes and frees it
 * step by step, and weakens the King after it starts), Family turns and a
 * grown-up's guided battle (S42: they touch nobody's game, replays
 * included), forfeits (ended from the menu), and any battle whose start the
 * setup does not rebuild exactly (sameStart, checked at the start).
 */
export type TapeKind = "ladder" | "challenge" | "daily" | "draft" | "warmup" | "clip" | "banners" | "adventure";

export interface TapeSetup {
  /** [bottom side, top side]: the child is the bottom side ("player"). */
  decks: [CardId[], CardId[]];
  levels: [CardLevels, CardLevels];
  elixirRate: number;
  towers: [TowerTroopId, TowerTroopId];
  abilities: [AbilityId | null, AbilityId | null];
  /** Crazy mode: the scramble's seed (crazyCards with tapeRng(seed)). */
  crazySeed?: number;
  /** The Studio champion as it was, when either deck holds it. */
  champion?: ChampionDef;
  /** A challenge's own data (waves, clock goal), whole: the list may change later. */
  challenge?: Challenge;
  /**
   * How the battle started, when not as usual (src/game/setup.ts: buildings
   * standing, a damaged tower, guards, each side's own Sparks or a head
   * start). Rebuilt by battleFromSetup, so such a battle can be taped.
   */
  start?: BattleSetup;
}

/**
 * One move: [half step, side (0 bottom, 1 top), card id, x, y]. In place
 * of a card id: "!" is the King's ability (x and y 0), "#" the side's lane
 * shield (S44: x 0 the left lane, 1 the right; y 0).
 */
export type TapeMove = [number, 0 | 1, string, number, number];

/** A tape move's mark for raising the lane shield (src/game/shield.ts). */
export const SHIELD_MOVE = "#";

export interface TapeEnd {
  winner: Side | "draw" | null;
  /** [bottom side, top side]. */
  crowns: [number, number];
  /** stateChecksum at the end: playback compares it (a mismatch is logged, never shown). */
  sum: number;
  /** Sim steps played (a clip stops here; a battle stops at its result). */
  steps: number;
}

export interface Tape {
  v: 4;
  /** SIM_VERSION when recorded. */
  sim: number;
  kind: TapeKind;
  /** The Battle setup or party mode a ladder battle played ("classic" = normal). */
  mode?: string;
  /** A party battle (match/party.ts): its party id ("triple", "mixed"…). */
  party?: string;
  /** The computer opponent's archetype (ladder battles), for its name in today's words. */
  foe?: string;
  /**
   * Round 9's own battles (a Four Banners run's, an Adventure Trail
   * battle's): what it was and who the opponent was, [English, Arabic],
   * as the battle showed them.
   */
  title?: [string, string];
  foeName?: [string, string];
  /** The arena look it was played in. */
  arena: string;
  setup: TapeSetup;
  moves: TapeMove[];
  end: TapeEnd;
}

/** What tapeAge says: "current" plays exactly; "older" was recorded under other rules. */
export type TapeAge = "current" | "older";

/**
 * A tape's age against this build. Format 4: the battle rules only (both
 * sides' moves are on it). Format 3 (the older tape): the rules and the
 * computer opponent it re-runs. The seam for S44: when SIM_VERSION or
 * BOT_RULES move, old tapes read "older" here, and the Watch screen labels
 * them instead of playing them wrong.
 */
export function tapeAge(t: { v?: unknown; sim?: unknown; bot?: unknown }): TapeAge {
  if (t.v === 4) return t.sim === SIM_VERSION ? "current" : "older";
  if (t.v === 3) {
    // Format 3 tapes carry no versions: they were made under sim 3 and the first bot.
    const sim = typeof t.sim === "number" ? t.sim : 3;
    const bot = typeof t.bot === "number" ? t.bot : 1;
    return sim === SIM_VERSION && bot === BOT_RULES ? "current" : "older";
  }
  return "older";
}

/** A small seeded generator (mulberry32) for a Crazy scramble a tape can repeat. */
export function tapeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The battle a setup starts as (the same call every solo start makes, then its start setup). */
export function battleFromSetup(s: TapeSetup): BattleState {
  const battle = createBattle(
    s.decks[0],
    s.decks[1],
    { player: s.levels[0], enemy: s.levels[1] },
    s.elixirRate,
    { player: s.towers[0], enemy: s.towers[1] },
    { player: s.abilities[0], enemy: s.abilities[1] },
  );
  applySetup(battle, s.start);
  return battle;
}

/** The battle state as text, events left out (they are drained each frame). */
function startText(b: BattleState): string {
  return JSON.stringify({ ...b, events: [] });
}

/**
 * Does `setup` rebuild exactly the battle that just started? A battle made
 * some other way (a weakened King, troops placed before the start) is not
 * taped: it could not be played back the same.
 */
export function sameStart(setup: TapeSetup, started: BattleState): boolean {
  try {
    return startText(battleFromSetup(setup)) === startText(started);
  } catch {
    return false;
  }
}

/**
 * Put the world a tape was played in back for its playback: the Studio
 * champion it had, and its Crazy scramble. Returns the undo (the saved
 * champion again, plain cards). Card overrides are set by every battle
 * start anyway; the undo clears them for the menus.
 */
export function enterTapeWorld(s: TapeSetup): () => void {
  if (s.champion) applyChampion(s.champion);
  setCardOverrides(s.crazySeed !== undefined ? crazyCards(tapeRng(s.crazySeed)) : null);
  return () => {
    setCardOverrides(null);
    if (s.champion) applyChampion(loadChampion());
  };
}

const SIDES: readonly [Side, Side] = ["player", "enemy"];
const sideIndex = (side: Side): 0 | 1 => (side === "player" ? 0 : 1);

/**
 * Records one battle as it is played. main.ts (and the headless runner)
 * tell it each move: the child's from the touch, the computer's by
 * watching the bot's step (botStep).
 */
export class TapeRecorder {
  readonly moves: TapeMove[] = [];

  constructor(readonly head: Omit<Tape, "v" | "sim" | "moves" | "end">) {}

  /** A card the child (or a scripted side) played before step `step`. */
  deploy(step: number, side: Side, card: CardId, x: number, y: number, after = false): void {
    this.moves.push([step * 2 + (after ? 1 : 0), sideIndex(side), card, x, y]);
  }

  /** A King's ability fired before step `step`. */
  ability(step: number, side: Side, after = false): void {
    this.moves.push([step * 2 + (after ? 1 : 0), sideIndex(side), "!", 0, 0]);
  }

  /** A lane shield raised before step `step` (S44). */
  shield(step: number, side: Side, lane: "left" | "right", after = false): void {
    this.moves.push([step * 2 + (after ? 1 : 0), sideIndex(side), SHIELD_MOVE, lane === "left" ? 0 : 1, 0]);
  }

  /**
   * Run the computer opponent's step (`run`, which calls tickBot) and note
   * the play it made, if any. The bot makes at most one play per step
   * (botThink): a card (its hand changed: the card played is the one that
   * went to the back of the queue, the first deploy or spell event it
   * pushed holds the exact spot it asked for), its King's ability (an
   * ability event), or its lane shield (a shield event).
   */
  botStep(battle: BattleState, side: Side, step: number, run: () => void): void {
    const before = sideState(battle, side).hand;
    const from = battle.events.length;
    run();
    const after = sideState(battle, side).hand;
    const fresh = battle.events.slice(from);
    if (after !== before) {
      const played = after.queue[after.queue.length - 1];
      const at = fresh.find((e) => (e.type === "deploy" || e.type === "spell") && e.side === side) as
        | { x: number; y: number }
        | undefined;
      if (played && at) this.deploy(step, side, played, at.x, at.y, true);
      return;
    }
    if (fresh.some((e) => e.type === "ability" && e.side === side)) this.ability(step, side, true);
    const raised = fresh.find((e) => e.type === "shield" && e.side === side) as { lane: "left" | "right" } | undefined;
    if (raised) this.shield(step, side, raised.lane, true);
  }

  /** The finished tape (both sides' moves and how it ended). */
  finish(battle: BattleState, steps: number): Tape {
    return {
      v: 4,
      sim: SIM_VERSION,
      ...this.head,
      moves: this.moves.slice(),
      end: {
        winner: battle.result?.winner ?? null,
        crowns: [battle.player.crowns, battle.enemy.crowns],
        sum: stateChecksum(battle),
        steps,
      },
    };
  }
}

/** Plays a tape's moves back into a battle at their steps. */
export class TapePlayer {
  private next = 0;
  /** A move the battle refused (the tape does not fit these rules): logged once, the playback goes on. */
  refused = 0;

  /**
   * `rec`: also write every move the battle accepts onto a new tape (the
   * fixtures are re-recorded this way under new rules: match/rerecord.ts).
   */
  constructor(
    readonly tape: Tape,
    private readonly rec: TapeRecorder | null = null,
  ) {}

  /** Apply every move of step `step` (before the sim step, or `after` it). */
  play(battle: BattleState, step: number, after: boolean): void {
    const half = step * 2 + (after ? 1 : 0);
    const moves = this.tape.moves;
    // A move from a half step already passed (never in a good tape) is skipped, not replayed late.
    while (this.next < moves.length && moves[this.next][0] < half) {
      this.next++;
      this.refused++;
    }
    while (this.next < moves.length && moves[this.next][0] === half) {
      const [, s, card, x, y] = moves[this.next++];
      const side = SIDES[s];
      const lane = x === 0 ? "left" : "right";
      const ok =
        card === "!"
          ? useAbility(battle, side)
          : card === SHIELD_MOVE
            ? raiseShield(battle, side, lane)
            : deployCard(battle, side, card as CardId, x, y);
      if (!ok) this.refused++;
      else if (card === "!") this.rec?.ability(step, side, after);
      else if (card === SHIELD_MOVE) this.rec?.shield(step, side, lane, after);
      else this.rec?.deploy(step, side, card as CardId, x, y, after);
    }
  }

  /** Every move has been played. */
  get done(): boolean {
    return this.next >= this.tape.moves.length;
  }

  /** The battle ended where the tape says (checked once it has a result, or at a clip's last step). */
  matches(battle: BattleState): boolean {
    return this.refused === 0 && stateChecksum(battle) === this.tape.end.sum;
  }
}

// ---- Headless runner -----------------------------------------------------------

/**
 * One solo battle off screen, stepped exactly as main.ts's frame loop
 * steps it (the order is the point): before-moves, the sim step, the
 * computer opponent (or the tape's after-moves), then a challenge's waves
 * and verdict. Used by the tests and the clip tool.
 */
export interface SoloRun {
  battle: BattleState;
  /** The sim steps taken. */
  steps: number;
  /** The top side's computer opponent; null = it sleeps (Sandbox), or the challenge's waves are the opponent. */
  bot: BotState | null;
  /** A second computer player on the bottom side (clips, tests); null = the child. */
  bottomBot?: BotState | null;
  challenge: Challenge | null;
  waves: { next: number };
  rec: TapeRecorder | null;
  player: TapePlayer | null;
  /** Scripted bottom-side moves by step (clips): [step, card, x, y]. */
  script?: readonly (readonly [number, CardId, number, number])[];
  /** The child's moves before each step (tests): it records its own (rec.deploy, rec.ability). */
  before?: ((r: SoloRun) => void) | null;
}

export function soloRun(o: Partial<SoloRun> & { battle: BattleState }): SoloRun {
  return {
    steps: 0,
    bot: null,
    bottomBot: null,
    challenge: null,
    waves: { next: 0 },
    rec: null,
    player: null,
    script: [],
    before: null,
    ...o,
  };
}

/** One sim step of `r`, in main.ts's order. */
export function stepSolo(r: SoloRun): void {
  const b = r.battle;
  const t = r.steps;
  if (r.player) r.player.play(b, t, false);
  else {
    for (const [at, card, x, y] of r.script ?? []) {
      if (at !== t) continue;
      if (deployCard(b, "player", card, x, y)) r.rec?.deploy(t, "player", card, x, y);
    }
    r.before?.(r);
  }
  tick(b, SIM_DT);
  if (r.player) r.player.play(b, t, true);
  else {
    const bottom = r.bottomBot;
    if (bottom) {
      if (r.rec) r.rec.botStep(b, "player", t, () => tickBot(b, bottom, SIM_DT));
      else tickBot(b, bottom, SIM_DT);
    }
    const top = r.bot;
    if (top) {
      if (r.rec) r.rec.botStep(b, "enemy", t, () => tickBot(b, top, SIM_DT));
      else tickBot(b, top, SIM_DT);
    }
  }
  r.steps++;
  if (r.challenge && !b.result) {
    applyWaves(b, r.challenge, r.waves);
    const status = challengeStatus(b, r.challenge);
    if (status !== "playing") {
      b.result = { winner: status === "won" ? "player" : "enemy", playerCrowns: b.player.crowns, enemyCrowns: b.enemy.crowns };
      b.events.push({ type: "finish", winner: b.result.winner });
    }
  }
  // The frame drains the events after its steps; off screen nobody reads them.
  if (b.events.length > 4096) b.events.length = 0;
}

/** Step until the battle has a result (or `maxSteps`). */
export function runToEnd(r: SoloRun, maxSteps = 30 * 60 * 6): SoloRun {
  while (!r.battle.result && r.steps < maxSteps) stepSolo(r);
  return r;
}

/**
 * Play a tape off screen from its setup: to its result, or to its last
 * step for a clip. Returns the battle and whether it ended as recorded.
 */
export function playTape(tape: Tape): { battle: BattleState; matched: boolean; refused: number } {
  const undo = enterTapeWorld(tape.setup);
  try {
    const player = new TapePlayer(tape);
    const r = soloRun({
      battle: battleFromSetup(tape.setup),
      challenge: tape.setup.challenge ?? null,
      player,
    });
    if (tape.kind === "clip") while (r.steps < tape.end.steps) stepSolo(r);
    else runToEnd(r);
    return { battle: r.battle, matched: player.matches(r.battle), refused: player.refused };
  } finally {
    undo();
  }
}
