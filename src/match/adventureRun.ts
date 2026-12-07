/**
 * Running an Adventure Trail battle (S38), the same way in the game
 * (main.ts) and in the tests' player: the battle is set up only with what
 * the game already sets up for its special battles (the decks, the Sparks
 * rate, each side's tower troop and King's ability, and its start through
 * the challenges' own setup step: a weaker enemy King, and since round 11
 * a fort standing, troops holding their spot or fewer Sparks for them,
 * src/game/setup.ts), the enemy waves come at their times, and a puzzle
 * battle runs through the attack puzzles' own run (match/puzzleRun.ts)
 * with its goal checker.
 *
 * Nothing here changes a battle rule: the sim's own step, deploy, wave and
 * bot code run unchanged. Extra goals (banner marks) are read from the
 * battle at its end, never by changing it.
 */
import type { AbilityId } from "../game/abilities";
import { createBattle, type BattleState } from "../game/battle";
import type { BotProfile } from "../game/bot";
import type { CardId } from "../game/cards";
import { applyWaves, type Challenge } from "../game/challenges";
import { isEmptySetup, type BattleSetup } from "../game/setup";
import type { TowerTroopId } from "../game/towers";
import { prepareTutorialBattle } from "../game/tutorial";
import type { Puzzle } from "../content/puzzles";
import type { ExtraGoal, MarkId, TrailBattle } from "../content/adventure";
import { aimReached, crownsOf, towersStanding, type GoalRules } from "../meta/goals";
import { TIERS, tierProfile } from "./difficulty";
import { PuzzleRun } from "./puzzleRun";

/**
 * Which version of a battle: the battle as it is, the harder version (once
 * it is won), or a gentler try (after two tries that missed: the computer
 * plays a step softer and sends no extra troops; a puzzle shows its hint
 * and relaxes, PUZZLE_GENTLE). Two more misses make it gentler again (a
 * second step, down to the Warm-up computer at the lowest).
 */
export type TrailVariant = "normal" | "hard" | "gentle";

/** How much softer a gentler try's computer plays, per step (one tier is 1). */
export const GENTLE_STEP = 0.6;
/** The most steps a gentler try takes (after two misses, then two more). */
export const GENTLE_STEPS_MAX = 2;

/**
 * A puzzle's gentler try is gentler too, not only hinted: any card of its
 * deck may be played, two more cards in all, your towers need not all
 * stand, and a King tower that starts weak starts weaker still (at most
 * this many hit points). Its own marching troops still come: they are the
 * puzzle.
 */
export const PUZZLE_GENTLE = { extraPlays: 2, kingHp: 1000 } as const;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The bot profile for a level on the ladder's scale: 0 the Warm-up bot, 1
 * Friendly, 2 Steady, 3 Fair, 4 Tough. A fraction sits between two tiers,
 * every knob part of the way (the ladder's own tiers, nothing new). From
 * Fair up it may finish a low tower with a spell, as the Fair tier does.
 */
export function levelProfile(level: number): BotProfile {
  const top = TIERS.length - 1;
  const l = Math.max(0, Math.min(top, Number.isFinite(level) ? level : 0));
  const i = Math.min(top - 1, Math.floor(l));
  const t = l - i;
  const a = tierProfile(TIERS[i]);
  const b = tierProfile(TIERS[i + 1]);
  const round = (n: number): number => Math.round(n * 1000) / 1000;
  return {
    thinkInterval: round(lerp(a.thinkInterval, b.thinkInterval, t)),
    pushAt: Math.round(lerp(a.pushAt, b.pushAt, t)),
    mistakeRate: round(lerp(a.mistakeRate ?? 0, b.mistakeRate ?? 0, t)),
    spellIQ: round(lerp(a.spellIQ ?? 1, b.spellIQ ?? 1, t)),
    reactionDelay: round(lerp(a.reactionDelay ?? 0, b.reactionDelay ?? 0, t)),
    allowFinisher: t < 0.5 ? (a.allowFinisher ?? true) : (b.allowFinisher ?? true),
  };
}

/** The child's own side: their deck, tower troop and King's ability. */
export interface TrailPlayer {
  deck: readonly CardId[];
  towerTroop: TowerTroopId;
  ability: AbilityId | null;
}

/** What every child starts with: the Princess towers and Royal Rally. */
export const STARTER_LOADOUT: Readonly<Pick<TrailPlayer, "towerTroop" | "ability">> = Object.freeze({
  towerTroop: "princess",
  ability: "rally",
});

/** A battle's setup for one version: the decks, the computer and the field. */
export interface TrailSetup {
  battle: TrailBattle;
  variant: TrailVariant;
  /** The computer's level (null: a puzzle, no computer). */
  level: number | null;
  /** The computer's bot profile (null: a puzzle). */
  profile: BotProfile | null;
  myDeck: CardId[];
  foeDeck: CardId[];
  elixirRate: number;
  towers: { player: TowerTroopId; enemy: TowerTroopId };
  abilities: { player: AbilityId | null; enemy: AbilityId | null };
  enemyKingHp: number | null;
  /**
   * How the battle starts for this version (src/game/setup.ts): the
   * battle's setup (or its harder version's), with the weaker King in it.
   * null: the ordinary start. A tape keeps it, so Watch again rebuilds it.
   */
  start: BattleSetup | null;
  /** A puzzle's goal rules for this version. */
  rules: GoalRules | undefined;
}

/**
 * A battle's start for a version: its own setup (the harder version's
 * instead, when it names one), with the enemy King's health folded in.
 * null when it starts as an ordinary battle.
 */
export function trailStart(b: TrailBattle, variant: TrailVariant, kingHp: number | null): BattleSetup | null {
  const own = variant === "hard" && b.hard.setup !== undefined ? b.hard.setup : (b.setup ?? null);
  const base = own && !isEmptySetup(own) ? own : null;
  if (kingHp === null) return base;
  const enemy = base?.enemy ?? {};
  return { ...(base ?? {}), enemy: { ...enemy, towerHp: { ...(enemy.towerHp ?? {}), king: kingHp } } };
}

/**
 * The computer's level for a version (null for a puzzle). A gentler try
 * takes `steps` steps off (1, or 2 after two more misses), never below
 * the Warm-up computer.
 */
export function foeLevel(b: TrailBattle, variant: TrailVariant, steps = 1): number | null {
  if (!b.foe) return null;
  if (variant === "hard") return b.hard.level ?? b.foe.level;
  if (variant === "gentle") return Math.max(0, b.foe.level - GENTLE_STEP * Math.max(1, Math.min(GENTLE_STEPS_MAX, steps)));
  return b.foe.level;
}

/** A puzzle's rules on its gentler try: any of its cards, two more of them, and no tower that must stand. */
export function gentlerRules(rules: GoalRules | undefined): GoalRules | undefined {
  if (!rules) return rules;
  const out: GoalRules = { ...rules };
  if (out.maxPlays !== undefined) out.maxPlays += PUZZLE_GENTLE.extraPlays;
  delete out.onlyCards;
  delete out.keepTowers;
  return out;
}

export function trailSetup(b: TrailBattle, variant: TrailVariant, me: TrailPlayer, gentleSteps = 1): TrailSetup {
  const level = foeLevel(b, variant, gentleSteps);
  let kingHp = variant === "hard" && b.hard.enemyKingHp !== undefined ? b.hard.enemyKingHp : (b.enemyKingHp ?? null);
  if (b.puzzle) {
    const p = b.puzzle;
    const base = p.goal.rules;
    let rules = variant === "hard" && b.hard.rules ? { ...(base ?? {}), ...b.hard.rules } : base;
    if (variant === "gentle") {
      rules = gentlerRules(rules);
      if (kingHp !== null) kingHp = Math.min(kingHp, PUZZLE_GENTLE.kingHp);
    }
    return {
      battle: b,
      variant,
      level: null,
      profile: null,
      myDeck: [...p.deck],
      foeDeck: [...p.deck],
      elixirRate: 1,
      // A puzzle plays the same for every child: plain towers, no King's ability.
      towers: { player: "princess", enemy: "princess" },
      abilities: { player: null, enemy: null },
      enemyKingHp: kingHp,
      start: trailStart(b, variant, kingHp),
      rules,
    };
  }
  const foe = b.foe!;
  return {
    battle: b,
    variant,
    level,
    // A themed computer leads its pushes with its theme cards (S44).
    profile: foe.leadWith?.length ? { ...levelProfile(level ?? 0), leadWith: [...foe.leadWith] } : levelProfile(level ?? 0),
    myDeck: b.mirror ? [...foe.deck] : [...me.deck],
    foeDeck: [...foe.deck],
    elixirRate: b.elixirRate ?? 1,
    towers: { player: me.towerTroop, enemy: foe.towerTroop ?? "princess" },
    abilities: { player: me.ability, enemy: foe.ability ?? "rally" },
    enemyKingHp: kingHp,
    start: trailStart(b, variant, kingHp),
    rules: undefined,
  };
}

/** The challenge a trail battle's waves and start run as (the challenges' own format: its setup holds the weaker King). */
export function trailChallenge(s: TrailSetup): Challenge {
  const b = s.battle;
  // A gentler try of a battle with a computer player has no extra troops marching out.
  const waves = s.variant === "gentle" && b.foe ? [] : [...(b.waves ?? [])];
  return {
    id: b.id,
    name: b.name[0],
    nameAr: b.name[1],
    blurb: b.blurb[0],
    blurbAr: b.blurb[1],
    deck: [...s.myDeck],
    surviveFor: 1e9,
    waves,
    goldReward: 0,
    ...(s.start ? { setup: s.start } : {}),
  };
}

/** The puzzle a puzzle battle runs as (match/puzzleRun.ts), for this version. */
export function trailPuzzle(s: TrailSetup): Puzzle {
  const b = s.battle;
  const p = b.puzzle!;
  return {
    id: b.id,
    stars: 1,
    name: b.name,
    blurb: b.blurb,
    goal: { aim: p.goal.aim, rules: s.rules },
    deck: [...p.deck],
    waves: b.waves ? [...b.waves] : undefined,
    // The weaker King is in the start, with the puzzle's fort and guards.
    ...(s.start ? { setup: s.start } : {}),
    clock: false,
    hint: p.hint,
    goldReward: 0,
  };
}

/** A fresh battle for a bot battle's setup (a puzzle's comes from its PuzzleRun). */
export function createTrailBattle(s: TrailSetup): BattleState {
  // Card levels never count on the trail: both sides play level 1.
  const b = createBattle([...s.myDeck], [...s.foeDeck], {}, s.elixirRate, s.towers, s.abilities);
  // The challenges' own setup step: the battle's start (its weaker King, its fort, their Sparks).
  prepareTutorialBattle(b, trailChallenge(s));
  return b;
}

/** One go at a trail battle: its battle, its waves, and its puzzle goal if it is a puzzle. */
export class TrailRun {
  readonly setup: TrailSetup;
  readonly battle: BattleState;
  /** The attack-puzzle run (puzzle battles only). */
  readonly puzzle: PuzzleRun | null;
  private readonly challenge: Challenge;
  private readonly cursor = { next: 0 };
  private plays = 0;

  constructor(setup: TrailSetup) {
    this.setup = setup;
    this.challenge = trailChallenge(setup);
    if (setup.battle.puzzle) {
      this.puzzle = new PuzzleRun(trailPuzzle(setup));
      this.battle = this.puzzle.battle;
    } else {
      this.puzzle = null;
      this.battle = createTrailBattle(setup);
    }
  }

  get trail(): TrailBattle {
    return this.setup.battle;
  }

  /** May this card be played now (a puzzle's card rule; any card otherwise)? */
  allows(cardId: CardId): boolean {
    return this.puzzle ? this.puzzle.allows(cardId) : true;
  }

  /** A card of the child's went down (main.ts deploys, then tells the run). */
  notePlay(cardId: CardId): void {
    if (this.puzzle) this.puzzle.notePlay(cardId);
    else this.plays++;
  }

  /** Cards the child has played this battle. */
  get played(): number {
    return this.puzzle ? this.puzzle.tracker.plays.length : this.plays;
  }

  /** After each battle step: a puzzle's waves and goal, or a bot battle's waves. */
  afterStep(): void {
    if (this.puzzle) {
      if (this.puzzle.status.state === "playing") this.puzzle.afterStep();
      return;
    }
    if (!this.battle.result) applyWaves(this.battle, this.challenge, this.cursor);
  }

  /** The battle is over. */
  get over(): boolean {
    return this.battle.result !== null;
  }

  /** The child won it (a puzzle: its goal was reached). */
  get won(): boolean {
    if (this.puzzle) return this.puzzle.status.state === "won";
    return this.battle.result?.winner === "player";
  }

  /** The banner marks this battle earned: its extra goals met in a win, and "hard" for the harder version. */
  marks(): MarkId[] {
    if (!this.won) return [];
    const out: MarkId[] = this.trail.extras.filter((g) => extraMet(g, this.battle, this.played)).map((g) => g.kind);
    if (this.setup.variant === "hard") out.push("hard");
    return out;
  }
}

/** Is an extra goal met by a won battle (read from the battle at its end)? */
export function extraMet(g: ExtraGoal, battle: BattleState, plays: number): boolean {
  switch (g.kind) {
    case "towers":
      return towersStanding(battle, "player") === 3;
    case "crowns":
      return aimReached(battle, { kind: "crowns", count: 3 }, "player") || crownsOf(battle, "player") >= 3;
    case "cards":
      return plays <= g.max;
  }
}
