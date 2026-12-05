/**
 * Builds the show-me clips (S43) from their specs (clipSpecs.ts): each is
 * played off screen with the headless runner (match/tape.ts), its moves
 * on BOTH sides taped, and kept only when it shows what it is for (its
 * `proof`). A clip against the computer opponent tries seeds from its
 * spec's seed upward until one shows it. The result is clips.json, which
 * the game plays; `npm run clips` (tools/build-clips.ts) writes it.
 */
import { createBot } from "../game/bot";
import { deployCard, type BattleState } from "../game/battle";
import type { CardId } from "../game/cards";
import { SIM_VERSION } from "../game/version";
import { tierProfile } from "../match/difficulty";
import { battleFromSetup, enterTapeWorld, soloRun, stepSolo, TapeRecorder, type SoloRun, type Tape, type TapeSetup } from "../match/tape";
import { CLIP_SPECS, type ClipSpec, type PlannedMove } from "./clipSpecs";

const STEPS_PER_SECOND = 30;

export interface BuiltClip {
  id: string;
  tape: Tape;
}

export interface ClipFile {
  /** The battle rules the clips were built under. */
  sim: number;
  /** A fingerprint of the specs they were built from. */
  specKey: string;
  clips: BuiltClip[];
}

/** A short, stable fingerprint of the specs' battle parts (words are left out: they never change a clip). */
export function specKey(specs: readonly ClipSpec[] = CLIP_SPECS): string {
  const text = JSON.stringify(specs.map((s) => [s.id, s.arena, s.deck, s.moves, s.foe, s.seconds, s.proof]));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function clipSetup(spec: ClipSpec): TapeSetup {
  return {
    decks: [spec.deck.slice(), spec.foe.deck.slice()],
    levels: [{}, {}],
    elixirRate: 1,
    towers: ["princess", "princess"],
    abilities: [null, null],
  };
}

const steps = (moves: readonly PlannedMove[]): [number, CardId, number, number][] =>
  moves.map(([s, card, x, y]) => [Math.round(s * STEPS_PER_SECOND), card, x, y]);

/** A top-side planned move goes down before its step, as a touch does; taped as such. */
function foeBefore(moves: readonly PlannedMove[]): (r: SoloRun) => void {
  const plan = steps(moves);
  return (r) => {
    for (const [at, card, x, y] of plan) {
      if (at !== r.steps) continue;
      if (deployTop(r.battle, card, x, y)) r.rec?.deploy(r.steps, "enemy", card, x, y);
    }
  };
}

function deployTop(b: BattleState, card: CardId, x: number, y: number): boolean {
  return deployCard(b, "enemy", card, x, y);
}

const princessHp = (b: BattleState, side: "player" | "enemy"): number =>
  b.entities.filter((e) => e.side === side && e.kind === "princess-tower").reduce((n, e) => n + e.hp, 0);

/** Did the clip show its point? */
export function proves(spec: ClipSpec, start: BattleState, end: BattleState, plays: number): boolean {
  if (plays < spec.moves.length) return false; // every planned card went down
  if (spec.proof === "tower-hit") return princessHp(start, "enemy") - princessHp(end, "enemy") >= 400;
  if (spec.proof === "defended") return princessHp(start, "player") - princessHp(end, "player") <= 150;
  // swarm-cleared: none of the top side's troops are left on the field.
  return end.entities.every((e) => e.side !== "enemy" || e.kind !== "troop");
}

/** Play one try of `spec` with the computer opponent's `seed`; the tape, and whether it proves its point. */
export function tryClip(spec: ClipSpec, seed: number): { tape: Tape; ok: boolean } {
  const setup = clipSetup(spec);
  const undo = enterTapeWorld(setup);
  try {
    const rec = new TapeRecorder({ kind: "clip", arena: spec.arena, setup });
    const battle = battleFromSetup(setup);
    const start = battleFromSetup(setup);
    const r = soloRun({
      battle,
      bot: spec.foe.tier ? createBot(seed, tierProfile(spec.foe.tier)) : null,
      rec,
      script: steps(spec.moves),
      before: spec.foe.moves ? foeBefore(spec.foe.moves) : null,
    });
    const total = Math.round(spec.seconds * STEPS_PER_SECOND);
    while (r.steps < total && !battle.result) stepSolo(r);
    const tape = rec.finish(battle, r.steps);
    const plays = tape.moves.filter((m) => m[1] === 0).length;
    return { tape, ok: proves(spec, start, battle, plays) };
  } finally {
    undo();
  }
}

/** Build one clip: the first seed (from the spec's) whose battle shows its point. */
export function buildClip(spec: ClipSpec, tries = 200): BuiltClip {
  const first = spec.foe.seed ?? 1;
  const last = spec.foe.tier ? first + tries : first + 1;
  for (let seed = first; seed < last; seed++) {
    const t = tryClip(spec, seed);
    if (t.ok) return { id: spec.id, tape: t.tape };
  }
  throw new Error(`clip ${spec.id}: no battle showed "${spec.proof}"`);
}

export function buildClips(specs: readonly ClipSpec[] = CLIP_SPECS): ClipFile {
  return { sim: SIM_VERSION, specKey: specKey(specs), clips: specs.map((s) => buildClip(s)) };
}
