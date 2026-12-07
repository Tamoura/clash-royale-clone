import { ARENA_WIDTH, type Side } from "../game/arena";
import type { BattleEvent } from "../game/battle";
import { getCard, type CardId } from "../game/cards";
import { spellLandDelay } from "../render3d/spellTiming";
import { ARABIC } from "../render3d/theme";
import { getPrefs, onPrefs, setPrefs, type Prefs } from "../ui/prefs";
import {
  CALM,
  FINAL_LAYER,
  HUSH_LEVEL,
  KEEP_LEVEL,
  RHYTHM_LIFT,
  MAX_LOOKAHEAD_SEC,
  MUSIC_FADE_SEC,
  MUSIC_START_SEC,
  ONCE_TAIL_STEPS,
  SCHEDULER_TICK_MS,
  STEPS_PER_BAR,
  TRACKS,
  compileTrack,
  dueSteps,
  finalLayerNote,
  hushedLayers,
  layersAt,
  lookaheadFor,
  resultsTrack,
  stepSeconds,
  styleParts,
  type CompiledTrack,
  type Cursor,
  type Edition,
  type InstrumentId,
  type Intensity,
  type MusicId,
  type Note,
  type TrackId,
} from "./music";
import { PHASE_SOUNDS, type PhaseSoundId } from "./phaseSounds";
import type { EmoteArt } from "../ui/emoteArt";

export type { Intensity, MusicId } from "./music";

/**
 * Music tempo per intensity level (0 = normal time, 1 = double elixir,
 * 2 = overtime), in milliseconds per battle-track step.
 */
export const MUSIC_STEP_MS: readonly number[] = TRACKS.battle.stepSec.map((s) => Math.round(s * 1000));

/**
 * The emotes' notes (S08): root, third, fifth and octave. Classic on C
 * (C5 E5 G5 C6), the Golden Age on D (D5 F#5 A5 D6, as its other jingles).
 */
export const EMOTE_NOTES = {
  classic: [523, 659, 784, 1047],
  arabic: [587, 740, 880, 1175],
} as const;

/** Deploy thump frequency: pricier cards land deeper. */
export function deployPitch(cost: number): number {
  return 500 - cost * 38;
}

// ---- Pure mixing rules (unit-tested) ---------------------------------------

/** Headroom: full sliders land at these bus levels. */
const MASTER_LEVEL = 0.5;
const MUSIC_LEVEL = 0.5;
const SFX_LEVEL = 1.25;

/**
 * Bus gains for a set of prefs; muted silences the master only. Calm sound
 * (S59) plays the effects softer.
 */
export function busGains(p: Pick<Prefs, "master" | "music" | "sfx" | "muted"> & { calmSound?: boolean }): {
  master: number;
  music: number;
  sfx: number;
} {
  return {
    master: p.muted ? 0 : p.master * MASTER_LEVEL,
    music: p.music * MUSIC_LEVEL,
    sfx: p.sfx * SFX_LEVEL * (p.calmSound ? CALM.sfx : 1),
  };
}

/** The effects' low-pass for a set of prefs: open, or Calm sound's duller top (S59). */
export function sfxCutoff(p: { calmSound?: boolean }): number {
  return p.calmSound ? CALM.sfxCutoff : 20000;
}

/** The full-Sparks drip plays at most this often (ms). */
export const FULL_BAR_CUE_MS = 10_000;

/** Music ducks this many decibels under stings and results. */
export const DUCK_DB = -8;
export const DUCK_GAIN = Math.pow(10, DUCK_DB / 20);
export const DUCK_SEC = 0.2;
/**
 * Read-aloud (S53): while the tablet's voice reads a line, the music (the
 * tune or, with Rhythm only, its drums) rests this many decibels down, so
 * the words are clear. Music Off has nothing to lower, and the volumes and
 * Calm sound's own levels stay as they are: only the duck moves.
 */
export const SPEECH_DUCK_DB = -14;
export const SPEECH_DUCK_GAIN = Math.pow(10, SPEECH_DUCK_DB / 20);
/** How quickly the music dips under the voice and comes back (s); slower under Calm sound. */
export const SPEECH_DUCK_SEC = 0.25;
export const SPEECH_DUCK_CALM_SEC = 0.6;
/** Seconds after its start that a fireball's boom sounds at the earliest. */
export const FIREBALL_BOOM_AT = 0.05;
/** Stereo spread: battle sounds pan with their x, never hard left/right. */
export const PAN_LIMIT = 0.6;

/**
 * Stereo position for an arena x. The online guest plays the 'enemy' side
 * with a mirrored camera, so its left is the host's right.
 */
export function panFor(x: number, localSide: Side): number {
  if (!Number.isFinite(x)) return 0;
  const p = (x / ARENA_WIDTH) * 2 - 1;
  const v = localSide === "enemy" ? -p : p;
  return Math.max(-PAN_LIMIT, Math.min(PAN_LIMIT, v)) || 0;
}

/** Round 11's attack sounds: the Lamp Keeper's beam, the Kite Flyer's swoop. */
export type AttackCue = "beam" | "swoop";

/**
 * A new card's own attack sound (null: the usual shot or swing): the Lamp
 * Keeper's beam hums (the astronomer's flash rings like brass), the Kite
 * Flyer's kite swoops (the falconer's falcon cries as it dives).
 */
export function attackCue(ev: BattleEvent): AttackCue | null {
  if (ev.type !== "attack" || ev.kind !== "troop") return null;
  if (ev.cardId === "lamp-keeper") return "beam";
  if (ev.cardId === "kite-flyer") return "swoop";
  return null;
}

/** The card-wave-3 cues a battle event plays (null: none of these). */
export type WaveCue = "dig" | "pop" | "whoosh" | "boom" | "crumble" | "crumble-small" | "grind";

/**
 * Which new-card sound an event makes: the Digger digging in on its play
 * and popping out on 'emerge'; the Comet whooshing in on its cast and
 * booming on 'spell-land'; a Stone Golem grinding onto the field and
 * crumbling when it falls (its pebbles crumble smaller).
 */
export function waveCue(ev: BattleEvent): WaveCue | null {
  switch (ev.type) {
    case "deploy":
      if (ev.cardId === "digger") return "dig";
      if (ev.cardId === "stone-golem") return "grind";
      return null;
    case "emerge":
      return "pop";
    case "spell": {
      const card = getCard(ev.cardId);
      return card.kind === "spell" && (card.landDelay ?? 0) > 0 ? "whoosh" : null;
    }
    case "spell-land":
      return "boom";
    case "death":
      if (ev.cardId === "stone-golem") return "crumble";
      if (ev.cardId === "pebble-golem") return "crumble-small";
      return null;
    default:
      return null;
  }
}

/**
 * Each card's own cast sound, by card id: what a 'spell' event plays. That
 * is every spell, plus the troops whose landing is a move of its own (the
 * Thunder Knight's slam, the Lightning Wizard's crackle as it lands). No
 * card borrows another card's sound: only Arrows plays the Arrows volley.
 * The Comet's cast is its incoming whoosh (waveCue). The Mirror is left
 * out on purpose: the battle reports a mirrored play as the card it
 * copies, so it sounds like that card.
 */
export const CAST_CUES = {
  fireball: "fireball",
  arrows: "arrows",
  zap: "zap",
  rage: "rage",
  freeze: "freeze",
  heal: "heal",
  tornado: "tornado",
  "skeleton-barrel": "barrel",
  comet: "whoosh",
  "mega-knight": "slam",
  "electro-wizard": "spark-landing",
} as const satisfies Partial<Record<CardId, string>>;

export type CastCue = (typeof CAST_CUES)[keyof typeof CAST_CUES] | "spell";

/**
 * The cast sound for a 'spell' event. `landing` is the card whose deploy
 * at the very same spot came just before it (the Lightning Wizard's landing
 * zap is reported as a Zap at its feet, so it is told apart this way). A
 * spell id with no entry (a card added later) gets a soft generic swish,
 * never the Arrows volley.
 */
export function castCue(cardId: CardId, landing: CardId | null = null): CastCue {
  const table = CAST_CUES as Partial<Record<CardId, CastCue>>;
  return (landing !== null ? table[landing] : undefined) ?? table[cardId] ?? "spell";
}

/** What a death sounds like: see deathCue. */
export type FallCue = "troop" | "troop-small" | "bomb" | "crumble" | "crumble-small" | "crunch" | "side-tower" | "king";

/**
 * Which fall a death plays: a building crunches (it never plays a tower's
 * collapse), a side tower falls with a short crown chime, and the King's
 * tower falls in two steps. The Balloon drops its own bomb, Stone Golems
 * crumble, small troops squeak and the rest fall with one soft note.
 */
export function deathCue(ev: Extract<BattleEvent, { type: "death" }>): FallCue {
  switch (ev.kind) {
    case "king-tower":
      return "king";
    case "princess-tower":
      return "side-tower";
    case "building":
      return "crunch";
    default:
      if (ev.cardId === "balloon") return "bomb";
      if (ev.cardId === "stone-golem") return "crumble";
      if (ev.cardId === "pebble-golem") return "crumble-small";
      // The Toymaker's beetle is small too: it falls with the small squeak.
      return ev.cardId === "skeletons" || ev.cardId === "wind-up-beetle" ? "troop-small" : "troop";
  }
}

/**
 * The King's tower falls in two steps (a crack, then the fall): the second
 * starts `secondAt` seconds in, and the sound has rung out by `length`. A
 * celebration timed to the fall can wait for these.
 */
export const KING_FALL = Object.freeze({ secondAt: 0.42, length: 1.75 });

/** Who fired a shot that landed: a troop, or a tower or building. */
export type LandFamily = "troop" | "tower";

/** A ranged shot reaching its target (src/audio/landings.ts finds them). */
export interface Landing {
  x: number;
  y: number;
  family: LandFamily;
}

/** Each family's landings sound at most this often (ms): towers shoot all game, so theirs are sparse. */
export const LAND_GAP_MS: Readonly<Record<LandFamily, number>> = Object.freeze({ troop: 120, tower: 300 });
/**
 * The voice cap: at most this many landing sounds start in any
 * LAND_WINDOW_SEC, however big the fight (so at most 8 a second).
 */
export const LAND_VOICES = 2;
export const LAND_WINDOW_SEC = 0.25;
/** One landing sound's length (s). */
export const LAND_SEC = 0.07;
/** The level-up chime has rung out by this many seconds. */
export const LEVEL_UP_SEC = 0.8;

/** A crown taken by the local side is a triumph; one taken from it is a loss. */
export function crownCue(winner: Side, localSide: Side): "cheer" | "groan" {
  return winner === localSide ? "cheer" : "groan";
}

/**
 * The kind loss jingle (S16), per edition: three soft steps down to the
 * home note, then the home chord ringing for `ring` seconds. Classic: G E D
 * onto a C major chord; Golden Age: A G F onto D with its open fifth and
 * octave (no third, so it never sounds sad).
 */
export const LOSS_JINGLE = {
  classic: { steps: [392, 330, 294], chord: [262, 330, 392] },
  arabic: { steps: [440, 392, 349], chord: [294, 440, 587] },
  ring: 0.9,
} as const;

/** Claps in the crowd's kind applause after a loss or a draw (S16). */
export const APPLAUSE_CLAPS = 12;

/** The crown chimes on the results card, rising (S16): a chord's notes, one per crown. */
export const CROWN_CHIMES = {
  classic: [1047, 1319, 1568],
  arabic: [1175, 1480, 1760],
} as const;

/** The coin ticks while rewards count up play at most this often (ms). */
export const COIN_TICK_MS = 70;

/** The end-of-match jingle from the local player's point of view. */
export function jingleFor(winner: Side | "draw", localSide: Side): "win" | "lose" | "draw" {
  if (winner === "draw") return "draw";
  return winner === localSide ? "win" : "lose";
}

// ---- Synth patches ----------------------------------------------------------

type Wave = OscillatorType;

interface Patch {
  wave: Wave;
  /** Optional second oscillator: its wave, octave offset, detune and mix. */
  wave2?: Wave;
  oct2?: number;
  detune2?: number;
  mix2?: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  /** Lowpass cutoff (Hz), how far above it the note starts, and resonance. */
  cutoff: number;
  cutoffEnv: number;
  q: number;
  vibrato?: { rate: number; cents: number; delay: number };
  gain: number;
}

const PATCHES: Record<InstrumentId, Patch> = {
  flute: { wave: "triangle", wave2: "sine", oct2: 1, mix2: 0.25, attack: 0.04, decay: 0.2, sustain: 0.75, release: 0.18, cutoff: 2600, cutoffEnv: 0.3, q: 0.7, vibrato: { rate: 5, cents: 9, delay: 0.18 }, gain: 0.2 },
  ney: { wave: "sine", wave2: "triangle", oct2: 0, detune2: 4, mix2: 0.45, attack: 0.07, decay: 0.25, sustain: 0.8, release: 0.22, cutoff: 2200, cutoffEnv: 0.2, q: 0.7, vibrato: { rate: 5.5, cents: 16, delay: 0.14 }, gain: 0.22 },
  brass: { wave: "sawtooth", wave2: "sawtooth", oct2: 0, detune2: 8, mix2: 0.7, attack: 0.025, decay: 0.16, sustain: 0.65, release: 0.09, cutoff: 950, cutoffEnv: 2.2, q: 1.6, gain: 0.144 },
  mizmar: { wave: "sawtooth", wave2: "square", oct2: 0, detune2: -6, mix2: 0.35, attack: 0.02, decay: 0.14, sustain: 0.7, release: 0.08, cutoff: 1500, cutoffEnv: 1.3, q: 3.5, vibrato: { rate: 6.2, cents: 22, delay: 0.09 }, gain: 0.117 },
  pluck: { wave: "triangle", wave2: "sine", oct2: -1, mix2: 0.6, attack: 0.005, decay: 0.2, sustain: 0.35, release: 0.08, cutoff: 700, cutoffEnv: 2, q: 1, gain: 0.34 },
  oud: { wave: "sawtooth", wave2: "triangle", oct2: -1, mix2: 0.5, attack: 0.003, decay: 0.14, sustain: 0.18, release: 0.1, cutoff: 520, cutoffEnv: 3.2, q: 2.6, gain: 0.38 },
  harp: { wave: "triangle", attack: 0.004, decay: 0.32, sustain: 0.12, release: 0.25, cutoff: 3200, cutoffEnv: 0.5, q: 0.7, gain: 0.1 },
  qanun: { wave: "triangle", wave2: "sawtooth", oct2: 0, detune2: 3, mix2: 0.3, attack: 0.003, decay: 0.16, sustain: 0.08, release: 0.14, cutoff: 2800, cutoffEnv: 1.2, q: 1.2, gain: 0.1 },
  pad: { wave: "sine", wave2: "triangle", oct2: 0, detune2: 7, mix2: 0.5, attack: 0.45, decay: 0.6, sustain: 0.8, release: 0.9, cutoff: 1300, cutoffEnv: 0.1, q: 0.6, gain: 0.05 },
  // War Drums. A war horn: a swelling, round brass call with a soft octave below.
  horn: { wave: "sawtooth", wave2: "triangle", oct2: -1, mix2: 0.45, attack: 0.05, decay: 0.3, sustain: 0.7, release: 0.16, cutoff: 1600, cutoffEnv: 1.1, q: 1.1, vibrato: { rate: 5, cents: 7, delay: 0.25 }, gain: 0.146 },
  // The nafir, a long straight trumpet: brighter and more nasal, with a wider vibrato.
  nafir: { wave: "sawtooth", wave2: "square", oct2: 0, detune2: 5, mix2: 0.35, attack: 0.035, decay: 0.22, sustain: 0.72, release: 0.12, cutoff: 1800, cutoffEnv: 1, q: 2.4, vibrato: { rate: 5.6, cents: 14, delay: 0.2 }, gain: 0.12 },
  // Drones: one note sounds its root and a pure fifth (702 cents) above it.
  drone: { wave: "sawtooth", wave2: "sawtooth", oct2: 0, detune2: 702, mix2: 0.6, attack: 0.4, decay: 0.9, sustain: 0.85, release: 0.5, cutoff: 600, cutoffEnv: 0.25, q: 0.8, gain: 0.065 },
  // The arghul's reedy drone pipe.
  arghul: { wave: "square", wave2: "sawtooth", oct2: 0, detune2: 702, mix2: 0.5, attack: 0.35, decay: 0.9, sustain: 0.85, release: 0.5, cutoff: 750, cutoffEnv: 0.2, q: 1.8, gain: 0.052 },
};

/** Per-layer levels on top of each patch's own gain. */
const LAYER = { lead: 1, bass: 0.9, arp: 0.85, pad: 1, hat: 0.05, drum: 0.55 } as const;

/**
 * Drum levels per track, relative to LAYER.drum: the menu's soft darbuka,
 * the results tunes' light kits (S16), and War Drums' groove (by intensity:
 * it plays harder in overtime), its answering drums and its overtime rolls
 * and ghost strokes.
 */
const KIT = { menu: 0.45, victory: 0.5, warm: 0.4, groove: [1, 1, 1.12], answers: 0.8, rolls: 0.9 } as const;

/**
 * War Drums' strokes are not all alike, as a drummer's are not. Beats sit
 * above the off-steps; a bar's downbeat is struck harder, which on a drum
 * means a louder stick slap (+1.5 dB) and a touch higher pitch, not more
 * low boom over the game's thumps; and every stroke varies a little in
 * level (+/-4%) and pitch (+/-2.4%) in fixed patterns that do not line up
 * with the bar, so two bars of the same groove never sound quite the same.
 * No randomness.
 */
const STEP_ACCENT = [1, 0.9, 1, 0.92, 1.04, 0.9, 1, 0.92] as const;
export interface Accent {
  level: number;
  tune: number;
  slap: number;
}
export function strokeAccent(step: number): Accent {
  const downbeat = step % STEPS_PER_BAR === 0;
  return {
    level: STEP_ACCENT[step % STEPS_PER_BAR] * (1 + 0.04 * (((step * 7) % 3) - 1)),
    tune: (downbeat ? 1.02 : 1) * (1 + 0.012 * (((step * 3) % 5) - 2)),
    slap: downbeat ? 1.19 : 1,
  };
}
const NO_ACCENT: Accent = { level: 1, tune: 1, slap: 1 };

interface Deck {
  id: TrackId;
  track: CompiledTrack;
  gain: GainNode;
  cursor: Cursor;
}

type Rarity = "common" | "rare" | "epic" | "legendary" | (string & {});

let instance: SoundEngine | null = null;

/** The app's sound engine (the first one constructed), created on demand. */
export function soundEngine(): SoundEngine {
  return instance ?? new SoundEngine();
}

/** The engine if one exists yet (wiring never forces one into existence). */
export function existingSoundEngine(): SoundEngine | null {
  return instance;
}

/**
 * Fully synthesized game audio (Web Audio API) — no audio files.
 *
 * Routing: voices → sfx bus (panned per event) / music bus (→ duck) →
 * master → limiter → speakers. Bus levels follow the player's prefs.
 * Music runs on a look-ahead scheduler against the audio clock, so tempo
 * stays rock-steady no matter how busy the main thread gets.
 *
 * Call resume() from a user gesture to unlock audio; music follows
 * playMusic(), which src/audio/wire.ts drives from the screen and match hooks.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  /** The effects' tone: open, or duller under Calm sound (S59). */
  private sfxTone: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  /** Where one-shots go: the sfx bus, or the current event's panner. */
  private out: AudioNode | null = null;
  private noiseWhite: AudioBuffer | null = null;
  private noiseBrown: AudioBuffer | null = null;
  /** The drum skins' waveform (a fundamental and three overtones), made once. */
  private drumWave: PeriodicWave | null = null;
  private lastPlayed = new Map<string, number>();
  private wanted: MusicId = "none";
  private deck: Deck | null = null;
  private compiled = new Map<TrackId, CompiledTrack>();
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Audio-clock time of the previous scheduler pump (-1: none yet). */
  private lastPump = -1;
  private hiddenSuspend = false;
  private duckHeld = false;
  /** Read-aloud is speaking: the music rests at SPEECH_DUCK_GAIN (speechDuck). */
  private speechOn = false;
  private localSide: Side = "player";
  readonly edition: Edition;
  intensity: Intensity = 0;
  /** Notes booked by the music scheduler (a test/debug counter). */
  notesScheduled = 0;
  /** Drum strokes booked by the music scheduler (a test/debug counter). */
  drumHits = 0;
  private hushOn = false;
  /** The final ten seconds' ostinato is playing (setFinalSeconds). */
  private finalOn = false;
  /** Seconds the next result jingle waits (the time-up stroke sounds first). */
  private jingleDelay = 0;
  /** Audio-clock time the last result jingle has rung out by (the results tune waits for it). */
  private jingleEnd = 0;
  /** Audio-clock time the next track that starts from silence begins at, at the earliest. */
  private startAt = 0;
  /** The last deploy event heard (castCue tells a landing move from a real spell by it). */
  private lastDeploy: { cardId: CardId; side: Side; x: number; y: number; at: number } | null = null;
  /** When the landing sounds of the last LAND_WINDOW_SEC started (audio-clock seconds): the voice cap. */
  private landing: number[] = [];

  constructor(opts: { edition?: Edition } = {}) {
    this.edition = opts.edition ?? (ARABIC ? "arabic" : "classic");
    if (!instance) instance = this;
    onPrefs((p) => this.applyVolumes(p));
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => this.onVisibility());
    }
  }

  // ---- Lifecycle -------------------------------------------------------------

  private ensure(): AudioContext | null {
    if (typeof AudioContext === "undefined") return null;
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      this.ctx = ctx;
      // A gentle limiter so a big fight never clips.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 10;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      limiter.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(limiter);
      this.sfxBus = ctx.createGain();
      this.sfxTone = ctx.createBiquadFilter();
      this.sfxTone.type = "lowpass";
      this.sfxTone.Q.value = 0.7;
      this.sfxTone.frequency.value = sfxCutoff(getPrefs());
      this.sfxBus.connect(this.sfxTone).connect(this.master);
      this.duckGain = ctx.createGain();
      // Audio that starts while read-aloud speaks starts under its duck.
      if (this.speechOn) this.duckGain.gain.value = SPEECH_DUCK_GAIN;
      this.duckGain.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.connect(this.duckGain);
      // A soft hall echo on the music only.
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.29;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = 2200;
      const wet = ctx.createGain();
      wet.gain.value = 0.2;
      this.musicBus.connect(delay);
      delay.connect(tone).connect(feedback).connect(delay);
      tone.connect(wet).connect(this.duckGain);
      this.noiseWhite = this.makeNoise(ctx, false);
      this.noiseBrown = this.makeNoise(ctx, true);
      if (typeof ctx.createPeriodicWave === "function") {
        // Sine partials 1..4: a fundamental the phone can't play much of,
        // and the overtones (2x to 4x, 130-500 Hz) it can.
        this.drumWave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.8, 0.55, 0.3]));
      }
      this.out = this.sfxBus;
      this.applyVolumes(getPrefs(), true);
      ctx.addEventListener("statechange", () => this.syncMusic());
    }
    return this.ctx;
  }

  /** Two seconds of white or brown noise, made once and reused by every hit. */
  private makeNoise(ctx: AudioContext, brown: boolean): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.5;
      } else {
        data[i] = w;
      }
    }
    return buffer;
  }

  /**
   * Unlock audio from a user gesture. Only resumes the AudioContext: music
   * is whatever playMusic() last asked for, and starts once audio runs.
   */
  resume(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === "suspended" && !this.hiddenSuspend) {
      void ctx.resume().then(() => this.syncMusic(), () => undefined);
    } else {
      this.syncMusic();
    }
  }

  /** The current music request ('none' while silent). */
  get music(): MusicId {
    return this.wanted;
  }

  /** True while audio is unlocked and the music scheduler is booking notes. */
  get musicRunning(): boolean {
    return this.timer !== null && this.deck !== null;
  }

  private onVisibility(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.hidden) {
      this.stopTimer();
      if (ctx.state === "running") {
        this.hiddenSuspend = true;
        void ctx.suspend().catch(() => undefined);
      }
    } else if (this.hiddenSuspend) {
      this.hiddenSuspend = false;
      void ctx.resume().then(() => this.syncMusic(), () => undefined);
    }
  }

  // ---- Volumes ---------------------------------------------------------------

  get muted(): boolean {
    return getPrefs().muted;
  }

  /** Mute or unmute (persisted in prefs, so it survives a reload). */
  setMuted(muted: boolean): void {
    if (muted !== getPrefs().muted) setPrefs({ muted });
  }

  private applyVolumes(p: Readonly<Prefs>, instant = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const g = busGains(p);
    const set = (param: AudioParam, v: number): void => {
      if (instant) param.setValueAtTime(v, ctx.currentTime);
      else param.setTargetAtTime(v, ctx.currentTime, 0.04);
    };
    set(this.master.gain, g.master);
    set(this.musicBus.gain, g.music);
    set(this.sfxBus.gain, g.sfx);
    if (this.sfxTone) set(this.sfxTone.frequency, sfxCutoff(p));
  }

  /** Hold the music 8 dB down (results, reveals) until duck(false). */
  duck(on: boolean): void {
    this.duckHeld = on;
    this.rampDuck(on ? Math.min(DUCK_GAIN, this.restLevel()) : this.restLevel(), 0);
  }

  /** True while read-aloud holds the music down (speechDuck). */
  get speechDucked(): boolean {
    return this.speechOn;
  }

  /**
   * Read-aloud (S53) started or stopped speaking: the music rests
   * SPEECH_DUCK_DB down while it speaks, then comes back to where it was
   * (still under a results hold, if one is on). Under Calm sound it dips
   * and returns more slowly. It never starts or changes the music itself.
   */
  speechDuck(on: boolean, calm: boolean = getPrefs().calmSound): void {
    if (this.speechOn === on) return;
    this.speechOn = on;
    const rest = this.restLevel();
    this.rampDuck(this.duckHeld ? Math.min(DUCK_GAIN, rest) : rest, 0, calm ? SPEECH_DUCK_CALM_SEC : SPEECH_DUCK_SEC);
  }

  /** Where the music rests between stings: lower while read-aloud speaks. */
  private restLevel(): number {
    return this.speechOn ? SPEECH_DUCK_GAIN : 1;
  }

  /** Dip the music under a sting for `sec`, unless a hold is on. */
  private duckFor(sec: number): void {
    if (this.duckHeld || !this.ctx) return;
    const rest = this.restLevel();
    this.rampDuck(Math.min(DUCK_GAIN, rest), 0);
    this.rampDuck(rest, sec);
  }

  private rampDuck(target: number, after: number, fade: number = DUCK_SEC): void {
    const ctx = this.ctx;
    if (!ctx || !this.duckGain) return;
    const g = this.duckGain.gain;
    const t = ctx.currentTime + after;
    if (after === 0) g.cancelScheduledValues(t);
    g.setTargetAtTime(target, t, fade / 3);
  }

  // ---- Music -------------------------------------------------------------------

  /** Switch the soundtrack with a 0.4 s crossfade; 'none' fades to silence. */
  playMusic(id: MusicId): void {
    this.wanted = id;
    this.syncMusic();
  }

  /** Fade the music out (the next playMusic starts its track from the top). */
  stopMusic(): void {
    this.playMusic("none");
  }

  /** A new match is about to begin: silence until the countdown ends. */
  restartMusic(): void {
    this.playMusic("none");
  }

  /**
   * Raise or lower musical tension (0 normal, 1 double elixir, 2 overtime).
   * The battle track picks it up on its next step: answering drums, hats
   * or riq jingles and the second horn at 1, rolls and a faster tempo at 2.
   */
  setIntensity(level: Intensity): void {
    this.intensity = level;
  }

  /** True while the final ten seconds' ostinato plays over the battle track. */
  get finalSeconds(): boolean {
    return this.finalOn;
  }

  /**
   * The last ten seconds of the clock (music.ts FINAL_LAYER): a gentle
   * plucked ostinato joins the battle track from its next step, and leaves
   * when the clock is no longer in its last seconds.
   */
  setFinalSeconds(on: boolean): void {
    this.finalOn = on;
  }

  /** True while the battle track plays only its quiet bed (see setHushed). */
  get hushed(): boolean {
    return this.hushOn;
  }

  /**
   * Drop the battle track to its quietest layer while the game waits on
   * the player (a tutorial step holding the clock), and bring the rest back
   * from the next step when play resumes. It keeps its place in the tune;
   * the menu theme never hushes.
   */
  setHushed(on: boolean): void {
    this.hushOn = on;
  }

  private track(id: TrackId): CompiledTrack {
    let t = this.compiled.get(id);
    if (!t) {
      t = compileTrack(TRACKS[id], this.edition);
      this.compiled.set(id, t);
    }
    return t;
  }

  /** Reconcile the playing deck with the request, then (re)arm the timer. */
  private syncMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    let replacing = false;
    if (this.deck && this.deck.id !== this.wanted) {
      replacing = true;
      const old = this.deck;
      this.deck = null;
      const t = ctx.currentTime;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0, t + MUSIC_FADE_SEC);
      setTimeout(() => old.gain.disconnect(), (MUSIC_FADE_SEC + MAX_LOOKAHEAD_SEC + 1.5) * 1000);
    }
    const running = ctx.state === "running" && !(typeof document !== "undefined" && document.hidden);
    if (!this.deck && this.wanted !== "none" && running) {
      const t = ctx.currentTime;
      const gain = ctx.createGain();
      // Crossfade from a track it replaces, and fade the menu theme in. Only
      // the battle track starting from silence (after the countdown) skips
      // the fade, so its first beat lands at full strength: every note has
      // its own envelope, so nothing clicks.
      // A results tune starts from silence the same way (S16), after the jingle.
      const def = TRACKS[this.wanted];
      const quick = !replacing && (this.wanted === "battle" || def.once === true);
      const at = Math.max(t, quick ? this.startAt : t);
      this.startAt = 0;
      const level = def.gain?.[this.edition] ?? 1;
      gain.gain.setValueAtTime(0, t);
      if (at > t) gain.gain.setValueAtTime(0, at); // silent until the jingle has rung out
      gain.gain.linearRampToValueAtTime(level, at + (quick ? MUSIC_START_SEC : MUSIC_FADE_SEC));
      gain.connect(this.musicBus);
      this.deck = { id: this.wanted, track: this.track(this.wanted), gain, cursor: { step: 0, time: at + 0.05 } };
    }
    if (this.deck && running) this.startTimer();
    else this.stopTimer();
  }

  private startTimer(): void {
    if (this.timer !== null) return;
    this.lastPump = -1;
    this.timer = setInterval(() => this.pump(), SCHEDULER_TICK_MS);
    this.pump();
  }

  private stopTimer(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  /** Book every step that starts within the look-ahead window. */
  private pump(): void {
    const ctx = this.ctx;
    const deck = this.deck;
    if (!ctx || !deck) return;
    const def = deck.track.def;
    const now = ctx.currentTime;
    const horizon = lookaheadFor(this.lastPump < 0 ? 0 : now - this.lastPump);
    this.lastPump = now;
    const due = dueSteps(deck.cursor, now, horizon, () => stepSeconds(def, this.intensity));
    const len = deck.track.length;
    for (const { step, time } of due) {
      // A results tune plays once: past its end it rings out a bar, then the music rests.
      if (def.once && step >= len) continue;
      this.playStep(deck, step % len, time);
    }
    if (def.once && deck.cursor.step >= len + ONCE_TAIL_STEPS && this.deck === deck) {
      this.wanted = "none";
      this.syncMusic();
    }
  }

  private playStep(deck: Deck, step: number, t: number): void {
    const prefs = getPrefs();
    const parts = styleParts(prefs.musicStyle);
    if (prefs.muted || !parts.drums) return; // muted or Music off: keep time, spend no nodes
    const ev = deck.track.steps[step];
    const def = deck.track.def;
    const sec = stepSeconds(def, this.intensity);
    const voices = def.voices[this.edition];
    const layers = layersAt(def, this.intensity);
    const hz = (n: Note): number => def.rootHz * Math.pow(2, n.semis / 12);
    const out = deck.gain;
    const bassLen = (n: Note): number => n.len * sec * (def.bassGate ?? 0.9);
    // Rhythm only lifts the drums to keep the music about as loud (RHYTHM_LIFT);
    // Calm sound plays them softer, the downbeat no harder, overtime no busier.
    const calm = prefs.calmSound;
    const drumLevel = (parts.tune ? 1 : RHYTHM_LIFT[def.id]) * (calm ? CALM.drums : 1);
    if (this.hushOn && def.id === "battle") {
      if (!parts.tune) return; // the hushed bed is the drone: Rhythm only waits in silence
      const q = hushedLayers(def);
      if (ev.bass && q.bass) this.voice(voices.bass, hz(ev.bass), t, bassLen(ev.bass), LAYER.bass * HUSH_LEVEL, out);
      if (ev.pad && q.pad) for (const n of ev.pad) this.voice("pad", hz(n), t, n.len * sec, LAYER.pad * HUSH_LEVEL, out);
      return;
    }
    if (parts.tune) {
      if (ev.lead) this.voice(voices.lead, hz(ev.lead), t, ev.lead.len * sec, LAYER.lead, out);
      if (ev.bass) this.voice(voices.bass, hz(ev.bass), t, bassLen(ev.bass), LAYER.bass, out);
      if (ev.arp && layers.arp) this.voice(voices.arp, hz(ev.arp), t, ev.arp.len * sec * 0.8, LAYER.arp, out);
      if (ev.pad) for (const n of ev.pad) this.voice("pad", hz(n), t, n.len * sec, LAYER.pad, out);
      if (this.finalOn) {
        const n = finalLayerNote(def, this.edition, step);
        if (n) this.voice(FINAL_LAYER.voice[this.edition], hz(n), t, n.len * sec, FINAL_LAYER.level, out);
      }
    }
    if (ev.hat && layers.hats) {
      if (ev.hat !== "+") this.hat(t, drumLevel, out);
      if (ev.hat !== "x") this.hat(t + sec / 2, 0.7 * drumLevel, out);
    }
    // Rhythm only: the soft time-keeper on the beats (the menu; never with the tune).
    if (ev.keep && !parts.tune) this.keeper(t, ev.keep * KEEP_LEVEL * drumLevel, out);
    const kit = (tok: string | undefined, on: boolean, level: number, a = NO_ACCENT): void => {
      if (tok && on) for (const k of tok) this.drum(k, t, out, level * a.level, sec, a);
    };
    if (def.id !== "battle") {
      // The menu's and the results tunes' light kits: no accents, no rolls.
      kit(ev.drum, layers.drums, KIT[def.id] * drumLevel);
    } else {
      const accent = strokeAccent(step);
      const a = calm ? { ...accent, slap: 1 } : accent;
      const groove = KIT.groove[calm ? Math.min(this.intensity, 1) : this.intensity];
      kit(ev.drum, layers.drums, groove * drumLevel, a);
      kit(ev.answer, layers.answers, KIT.answers * drumLevel, a);
      kit(ev.roll, layers.rolls && !calm, KIT.rolls * drumLevel, a);
    }
  }

  /** One synthesized note from a patch. */
  private voice(id: InstrumentId, freq: number, t: number, dur: number, level: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const p = PATCHES[id];
    const peak = p.gain * level;
    const end = t + Math.max(dur, p.attack + 0.02);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(peak, t + p.attack);
    amp.gain.setTargetAtTime(peak * p.sustain, t + p.attack, p.decay / 3);
    amp.gain.setTargetAtTime(0.0001, end, p.release / 3);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = p.q;
    filter.frequency.value = p.cutoff * (1 + p.cutoffEnv);
    filter.frequency.setValueAtTime(p.cutoff * (1 + p.cutoffEnv), t);
    filter.frequency.setTargetAtTime(p.cutoff, t + p.attack, p.decay / 2);
    filter.connect(amp).connect(out);
    const stopAt = end + p.release + 0.05;
    const oscs: OscillatorNode[] = [];
    const a = ctx.createOscillator();
    a.type = p.wave;
    a.frequency.value = freq;
    a.connect(filter);
    oscs.push(a);
    if (p.wave2) {
      const b = ctx.createOscillator();
      b.type = p.wave2;
      b.frequency.value = freq * Math.pow(2, p.oct2 ?? 0);
      b.detune.value = p.detune2 ?? 0;
      const mix = ctx.createGain();
      mix.gain.value = p.mix2 ?? 0.5;
      b.connect(mix).connect(filter);
      oscs.push(b);
    }
    if (p.vibrato && dur > p.vibrato.delay + 0.05) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = p.vibrato.rate;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.setValueAtTime(0, t + p.vibrato.delay);
      depth.gain.linearRampToValueAtTime(freq * (Math.pow(2, p.vibrato.cents / 1200) - 1), t + p.vibrato.delay + 0.2);
      lfo.connect(depth);
      for (const o of oscs) depth.connect(o.frequency);
      lfo.start(t);
      lfo.stop(stopAt);
    }
    for (const o of oscs) {
      o.start(t);
      o.stop(stopAt);
    }
    this.notesScheduled++;
  }

  private hat(t: number, accent: number, out: AudioNode): void {
    const arabic = this.edition === "arabic";
    // Classic: a closed hat. Islamic: the jingles of a riq.
    this.noiseAt(t, arabic ? 0.07 : 0.035, {
      vol: LAYER.hat * accent * (arabic ? 1.2 : 1),
      type: arabic ? "bandpass" : "highpass",
      freq: arabic ? 8500 : 7000,
      q: arabic ? 2.5 : 0.7,
      out,
    });
  }

  /**
   * Rhythm only's time-keeper: the Classic menu's shaker, the Golden Age's
   * riq jingles, each with a soft 12 ms rise, so a steady pulse fills the
   * gaps between the drum's strokes without sharp peaks.
   */
  private keeper(t: number, level: number, out: AudioNode): void {
    const arabic = this.edition === "arabic";
    this.noiseAt(t, arabic ? 0.08 : 0.07, {
      vol: LAYER.hat * level,
      type: "bandpass",
      freq: arabic ? 8500 : 5200,
      q: arabic ? 2.5 : 1.1,
      attack: 0.012,
      out,
    });
  }

  /**
   * One drum stroke (see the drum letters in music.ts). `sec` is the step's
   * length, which a roll fills; `a.tune` scales the skins' pitch and
   * `a.slap` the stick's slap (see strokeAccent). Each stroke is 2-5 nodes
   * from shared buffers and the cached skin wave: nothing is allocated per
   * hit.
   */
  private drum(kind: string, t: number, out: AudioNode, level: number, sec: number, a = NO_ACCENT): void {
    const ghost = kind === kind.toLowerCase();
    const v = LAYER.drum * level * (ghost ? 0.45 : 1);
    const { tune, slap } = a;
    const skin = (f0: number, f1: number, dur: number, vol: number, hold?: number): void =>
      this.membrane(t, f0 * tune, f1 * tune, dur, vol, out, hold);
    switch (kind.toUpperCase()) {
      // ---- The menu's darbuka
      case "D": // dum: deep centre stroke of a darbuka
        this.toneAt(t, 95, 0.28, { type: "sine", slideTo: 62, vol: v, out });
        this.noiseAt(t, 0.05, { vol: v * 0.25, type: "lowpass", freq: 500, out, brown: true });
        break;
      case "T": // tak: crisp rim slap
        this.noiseAt(t, 0.06, { vol: v * 0.55, type: "bandpass", freq: 2600, q: 2.2, out });
        this.toneAt(t, 720, 0.035, { type: "triangle", vol: v * 0.2, out });
        break;
      // ---- The Classic menu's hand drum (S59)
      case "K": // a low, round hand stroke on a frame drum: soft, no stick
        skin(150, 104, 0.32, v * 0.85, 0.3);
        this.noiseAt(t, 0.04, { vol: v * 0.2, type: "lowpass", freq: 450, out, brown: true });
        break;
      case "P": // a light shaker tap
        this.noiseAt(t, 0.07, { vol: v * 0.32, type: "bandpass", freq: 5200, q: 1.1, attack: 0.012, out });
        break;
      // ---- Classic war drums
      case "B": // big war drum: a deep skin and the slap of the stick
        // Its loud first part is short (and the dum's below), so a deploy
        // thump or a hit that lands on it still comes through.
        skin(122, 66, 0.75, v * 0.8, 0.18);
        this.noiseAt(t, 0.06, { vol: v * 0.55 * slap, type: "bandpass", freq: 650, q: 0.55, out });
        break;
      case "L": // low war tom
        skin(170, 118, 0.4, v * 0.8);
        this.noiseAt(t, 0.03, { vol: v * 0.18, type: "bandpass", freq: 1800, q: 1, out });
        break;
      case "H": // high war tom
        skin(245, 175, 0.32, v * 0.75);
        this.noiseAt(t, 0.025, { vol: v * 0.16, type: "bandpass", freq: 2400, q: 1, out });
        break;
      case "S": // snare: a tight skin and the rattle of its wires
        skin(235, 175, 0.12, v * 0.55);
        this.noiseAt(t, 0.15, { vol: v * slap, type: "bandpass", freq: 2000, q: 0.7, out });
        break;
      case "R": // snare roll: four strokes growing across the step
        this.rollNoise(t, sec, 4, v * 0.75, 2000, 0.7, out);
        break;
      case "C": // stick click on the rim
        this.toneAt(t, 1750, 0.035, { type: "triangle", slideTo: 1500, vol: v * 0.48, out });
        break;
      // ---- Golden Age war drums
      case "U": // tabl dum: the big drum's deep head, struck with the beater
        skin(116, 74, 0.55, v * 0.92, 0.18);
        this.noiseAt(t, 0.05, { vol: v * 0.55 * slap, type: "bandpass", freq: 700, q: 0.6, out });
        break;
      case "A": // tabl tak: the thin stick on the other head
        this.noiseAt(t, 0.055, { vol: v * 1.5 * slap, type: "bandpass", freq: 2900, q: 1.6, out });
        skin(440, 380, 0.07, v * 0.7);
        break;
      case "N": // naqqara, the low kettle
        skin(240, 205, 0.16, v * 0.75);
        break;
      case "Q": // naqqara, the high kettle
        skin(360, 315, 0.12, v * 0.7);
        break;
      case "Z": // naqqara roll: high and low in turn across the step
        this.rollSkin(t, sec, 4, v * 0.6, 360 * tune, 240 * tune, out);
        break;
      case "F": // daf: a low frame-drum stroke and its ringing jingles
        skin(135, 92, 0.32, v * 0.7);
        this.noiseAt(t, 0.22, { vol: v * 0.22, type: "bandpass", freq: 7200, q: 1.4, out });
        break;
      default:
        return;
    }
    this.drumHits++;
  }

  /**
   * A struck skin: the cached drum wave chirping down from the stick's
   * attack to `f0`, then sinking to `f1` as it rings for `dur` seconds,
   * loud for the first `hold` of it, then a softer tail. Two nodes.
   */
  private membrane(t0: number, f0: number, f1: number, dur: number, vol: number, out: AudioNode, hold = 0.25): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    if (this.drumWave) osc.setPeriodicWave(this.drumWave);
    else osc.type = "triangle";
    osc.frequency.value = f0 * 1.5;
    osc.frequency.setValueAtTime(f0 * 1.5, t0);
    osc.frequency.exponentialRampToValueAtTime(f0, t0 + 0.015);
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.002);
    gain.gain.exponentialRampToValueAtTime(vol * 0.3, t0 + dur * hold);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /**
   * Gain bumps for `n` strokes across `sec` seconds, each louder than the
   * last (the last at `vol`), on one gain: a roll costs its nodes once, not
   * per stroke. Returns the stroke times.
   */
  private strokes(g: AudioParam, t0: number, sec: number, n: number, vol: number): number[] {
    const gap = sec / n;
    const times: number[] = [];
    let floor = 0.0001;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * gap;
      const v = vol * (0.55 + (0.45 * i) / Math.max(1, n - 1));
      g.setValueAtTime(floor, t);
      g.linearRampToValueAtTime(v, t + 0.002);
      const last = i === n - 1;
      floor = last ? 0.0005 : v * 0.08;
      g.exponentialRampToValueAtTime(floor, t + (last ? Math.max(gap, 0.12) : gap * 0.9));
      times.push(t);
    }
    return times;
  }

  /** A roll on one noise source (a snare): three nodes for the whole step. */
  private rollNoise(t0: number, sec: number, n: number, vol: number, freq: number, q: number, out: AudioNode): void {
    const ctx = this.ctx;
    const buffer = this.noiseWhite;
    if (!ctx || !buffer) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    this.strokes(gain.gain, t0, sec, n, vol);
    src.connect(filter).connect(gain).connect(out);
    const span = Math.min(sec + 0.2, buffer.duration);
    src.start(t0, Math.random() * (buffer.duration - span), span);
  }

  /** A roll on one skin that alternates two pitches (a naqqara pair): two nodes. */
  private rollSkin(t0: number, sec: number, n: number, vol: number, hi: number, lo: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    if (this.drumWave) osc.setPeriodicWave(this.drumWave);
    else osc.type = "triangle";
    const gain = ctx.createGain();
    gain.gain.value = 0;
    this.strokes(gain.gain, t0, sec, n, vol).forEach((t, i) => {
      const f = i % 2 ? lo : hi;
      osc.frequency.setValueAtTime(f * 1.3, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.012);
    });
    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + sec + 0.2);
  }

  // ---- One-shot primitives ----------------------------------------------------

  /** Drop repeats of the same sound within `ms` so swarms don't deafen. */
  private throttled(key: string, ms: number): boolean {
    const ctx = this.ctx;
    if (!ctx) return true;
    const now = ctx.currentTime * 1000;
    const last = this.lastPlayed.get(key) ?? -Infinity;
    if (now - last < ms) return true;
    this.lastPlayed.set(key, now);
    return false;
  }

  private sfxOff(): boolean {
    const p = getPrefs();
    return p.muted || p.sfx <= 0 || p.master <= 0;
  }

  private tone(
    freq: number,
    duration: number,
    opts: { type?: OscillatorType; vol?: number; slideTo?: number; delay?: number; out?: AudioNode; attack?: number } = {},
  ): void {
    const ctx = this.ensure();
    if (!ctx || this.sfxOff()) return;
    this.toneAt(ctx.currentTime + (opts.delay ?? 0), freq, duration, opts);
  }

  private toneAt(
    t0: number,
    freq: number,
    duration: number,
    opts: { type?: OscillatorType; vol?: number; slideTo?: number; out?: AudioNode; attack?: number } = {},
  ): void {
    const ctx = this.ctx;
    const out = opts.out ?? this.out;
    if (!ctx || !out) return;
    const { type = "square", vol = 0.18, slideTo, attack = 0.004 } = opts;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.type = type;
    osc.frequency.value = freq;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
    }
    // A few ms of attack: no clicks on hard-edged waves.
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(duration, attack + 0.01));
    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  private noise(
    duration: number,
    opts: { vol?: number; filterFreq?: number; delay?: number; type?: BiquadFilterType; q?: number; sweepTo?: number; brown?: boolean; attack?: number } = {},
  ): void {
    const ctx = this.ensure();
    if (!ctx || this.sfxOff()) return;
    this.noiseAt(ctx.currentTime + (opts.delay ?? 0), duration, { ...opts, freq: opts.filterFreq });
  }

  /** Filtered noise from the cached buffers, at a random offset. */
  private noiseAt(
    t0: number,
    duration: number,
    opts: { vol?: number; freq?: number; type?: BiquadFilterType; q?: number; sweepTo?: number; brown?: boolean; attack?: number; out?: AudioNode } = {},
  ): void {
    const ctx = this.ctx;
    const out = opts.out ?? this.out;
    const buffer = opts.brown ? this.noiseBrown : this.noiseWhite;
    if (!ctx || !out || !buffer) return;
    const { vol = 0.2, freq = 1200, type = "lowpass", q = 0.7, attack = 0.003 } = opts;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    // Set the cutoff from time 0, not at t0: a highpass whose cutoff jumps
    // from the 350 Hz default on the very sample the noise starts spikes
    // ~20 dB over its level.
    filter.frequency.value = freq;
    if (opts.sweepTo !== undefined) {
      filter.frequency.setValueAtTime(freq, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.sweepTo), t0 + duration);
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(duration, attack + 0.01));
    src.connect(filter).connect(gain).connect(out);
    const span = Math.min(duration + 0.05, buffer.duration);
    src.start(t0, Math.random() * (buffer.duration - span), span);
  }

  /** Route the one-shots of `fn` through a panner at `pan`. */
  private panned(pan: number, fn: () => void): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || pan === 0 || typeof ctx.createStereoPanner !== "function") {
      fn();
      return;
    }
    const node = ctx.createStereoPanner();
    node.pan.value = pan;
    node.connect(this.sfxBus);
    this.out = node;
    try {
      fn();
    } finally {
      this.out = this.sfxBus;
    }
    setTimeout(() => node.disconnect(), 3000);
  }

  // ---- Battle sounds ------------------------------------------------------------

  /** Synth "voice" bark per character, layered over the deploy thump. */
  private bark(cardId: CardId, vol: number): void {
    switch (cardId) {
      case "hog-rider": // a long falling war cry
        this.tone(640, 0.5, { type: "sawtooth", slideTo: 210, vol: 0.2 * vol });
        this.tone(320, 0.5, { type: "square", slideTo: 110, vol: 0.1 * vol, delay: 0.04 });
        break;
      case "witch": // three-note cackle
        for (let i = 0; i < 3; i++) {
          this.tone(820 - i * 150, 0.09, { type: "square", vol: 0.12 * vol, delay: i * 0.09 });
        }
        break;
      case "knight":
      case "giant": // low determined grunt (deeper for the giant)
        this.tone(cardId === "giant" ? 105 : 150, 0.22, {
          type: "sine",
          slideTo: cardId === "giant" ? 60 : 95,
          vol: 0.22 * vol,
        });
        break;
      case "valkyrie": // rising battle cry
        this.tone(360, 0.3, { type: "sawtooth", slideTo: 700, vol: 0.16 * vol });
        break;
      case "prince": // pony whinny: fast trill
        for (let i = 0; i < 4; i++) {
          this.tone(1000 + (i % 2) * 350, 0.07, { type: "sine", vol: 0.1 * vol, delay: i * 0.06 });
        }
        break;
      case "pekka": // metal clank + servo hum
        this.noise(0.07, { vol: 0.2 * vol, filterFreq: 3500 });
        this.tone(220, 0.3, { type: "sawtooth", slideTo: 330, vol: 0.1 * vol, delay: 0.05 });
        break;
      case "mini-pekka": // its little cousin: a lighter clink and a quick, higher whirr
        this.noise(0.045, { vol: 0.15 * vol, type: "bandpass", filterFreq: 5200, q: 2 });
        this.tone(390, 0.16, { type: "triangle", slideTo: 620, vol: 0.09 * vol, delay: 0.04 });
        break;
      case "wizard": // confident "ha!" with a fire hiss
        this.tone(300, 0.14, { type: "square", slideTo: 200, vol: 0.14 * vol });
        this.noise(0.18, { vol: 0.1 * vol, filterFreq: 2400, delay: 0.05 });
        break;
      // Round 11.
      case "lamp-keeper":
        if (this.edition === "arabic") {
          // The astronomer: two soft brass rings as the astrolabe turns.
          this.tone(988, 0.4, { type: "sine", vol: 0.07 * vol, attack: 0.005 });
          this.tone(1319, 0.35, { type: "sine", vol: 0.05 * vol, delay: 0.09, attack: 0.005 });
        } else {
          // The Lamp Keeper: a low foghorn hoot from the lighthouse, and the lamp's click.
          this.tone(196, 0.45, { type: "triangle", slideTo: 185, vol: 0.14 * vol, attack: 0.05 });
          this.noise(0.03, { vol: 0.08 * vol, type: "bandpass", filterFreq: 3000, q: 3, delay: 0.02 });
        }
        break;
      case "toymaker": // the wind-up key's ratchet: four quick clicks, then a little "boing"
        for (let i = 0; i < 4; i++) {
          this.noise(0.025, { vol: 0.1 * vol, type: "bandpass", filterFreq: 2600 + i * 200, q: 4, delay: i * 0.06 });
        }
        this.tone(420, 0.22, { type: "sine", slideTo: 700, vol: 0.08 * vol, delay: 0.26 });
        break;
      case "kite-flyer":
        if (this.edition === "arabic") {
          // The falconer's falcon: a high, short cry, twice.
          this.tone(2100, 0.12, { type: "sine", slideTo: 1500, vol: 0.07 * vol });
          this.tone(2200, 0.14, { type: "sine", slideTo: 1450, vol: 0.06 * vol, delay: 0.16 });
        } else {
          // The kite catching the wind: a rising whistle and a flutter.
          this.tone(900, 0.32, { type: "sine", slideTo: 1600, vol: 0.07 * vol });
          this.noise(0.25, { vol: 0.05 * vol, type: "bandpass", filterFreq: 1200, sweepTo: 2400, q: 1.2 });
        }
        break;
      default:
        break;
    }
  }

  private deploy(cost: number, vol: number): void {
    const pitch = deployPitch(cost);
    this.tone(pitch, 0.12 + cost * 0.012, {
      type: "sine",
      slideTo: pitch * 0.42,
      vol: (0.22 + cost * 0.012) * vol,
    });
    this.tone(pitch * 1.5, 0.08, { type: "triangle", vol: 0.12 * vol, delay: 0.03 });
    this.noise(0.09, { vol: 0.1 * vol, filterFreq: 700, brown: true });
  }

  private melee(): void {
    if (this.throttled("melee", 90)) return;
    this.noise(0.06, { vol: 0.22, filterFreq: 2500 });
    this.tone(140, 0.07, { type: "sine", slideTo: 70, vol: 0.2 });
  }

  private ranged(): void {
    if (this.throttled("ranged", 90)) return;
    this.tone(950, 0.09, { type: "square", slideTo: 300, vol: 0.07 });
    this.noise(0.05, { vol: 0.08, filterFreq: 4000 });
  }

  /** The Lamp Keeper's beam (the astronomer's flash): a short bright hum, softer than a shot. */
  private beam(): void {
    if (this.throttled("beam", 120)) return;
    this.tone(this.edition === "arabic" ? 1175 : 880, 0.18, { type: "sine", slideTo: this.edition === "arabic" ? 1568 : 990, vol: 0.06, attack: 0.01 });
    this.noise(0.12, { vol: 0.03, type: "highpass", filterFreq: 5000 });
  }

  /** The Kite Flyer's kite swooping (the falconer's falcon diving): a quick falling whoosh. */
  private swoop(): void {
    if (this.throttled("swoop", 120)) return;
    this.noise(0.18, { vol: 0.09, type: "bandpass", filterFreq: 2600, sweepTo: 700, q: 1.3 });
    if (this.edition === "arabic") this.tone(2000, 0.1, { type: "sine", slideTo: 1500, vol: 0.04, delay: 0.04 });
    else this.tone(700, 0.12, { type: "triangle", slideTo: 420, vol: 0.03, delay: 0.03 }); // the sail's flutter
  }

  private towerShot(): void {
    if (this.throttled("tower", 120)) return;
    this.tone(520, 0.1, { type: "triangle", slideTo: 200, vol: 0.1 });
  }

  /**
   * A fireball: a hiss as it falls, then the boom. `land` is when the
   * picture lands after the cast (the spell's short fall): the boom waits
   * for it, so it sounds with the burst. (The Balloon's death plays its own
   * bomb(), at once.)
   */
  private fireball(land = 0): void {
    const boom = Math.max(FIREBALL_BOOM_AT, land);
    this.noise(0.25, { vol: 0.3, filterFreq: 900 });
    this.tone(180, 0.5, { type: "sine", slideTo: 35, vol: 0.4, delay: boom });
    this.noise(0.45, { vol: 0.3, filterFreq: 350, delay: boom + 0.01, brown: true });
  }

  private zap(): void {
    this.noise(0.08, { vol: 0.25, filterFreq: 6000 });
    this.tone(2400, 0.12, { type: "sawtooth", slideTo: 300, vol: 0.18 });
    this.tone(1200, 0.16, { type: "square", slideTo: 150, vol: 0.1, delay: 0.02 });
  }

  private rage(): void {
    // Rising aggressive swell.
    this.tone(180, 0.5, { type: "sawtooth", slideTo: 520, vol: 0.16 });
    this.tone(90, 0.5, { type: "square", slideTo: 260, vol: 0.12, delay: 0.04 });
  }

  private freeze(): void {
    // Glassy descending shimmer.
    for (let i = 0; i < 4; i++) {
      this.tone(1800 - i * 320, 0.3, { type: "sine", slideTo: 900 - i * 150, vol: 0.1, delay: i * 0.06 });
    }
    this.noise(0.35, { vol: 0.08, filterFreq: 7000 });
  }

  private arrows(): void {
    for (let i = 0; i < 3; i++) {
      this.noise(0.1, { vol: 0.12, filterFreq: 5000, delay: i * 0.07 });
      this.tone(1400 - i * 200, 0.08, { type: "square", slideTo: 500, vol: 0.05, delay: i * 0.07 });
    }
  }

  /** Heal: warm notes rising up a major chord, with a soft shimmer on top. */
  private heal(): void {
    const notes = this.edition === "arabic" ? [294, 370, 440, 587] : [392, 494, 587, 784];
    notes.forEach((f, i) => {
      const at = i * 0.085;
      this.tone(f, 0.42, { type: "sine", vol: 0.085, delay: at, attack: 0.025 });
      this.tone(f * 2, 0.26, { type: "triangle", vol: 0.022, delay: at + 0.01, attack: 0.02 });
    });
    this.noise(0.6, { vol: 0.03, type: "highpass", filterFreq: 6500, delay: 0.15, attack: 0.2 });
  }

  /**
   * Tornado: one band of wind swinging up and down as it turns, swelling in
   * and out, with a thin whistle riding the swirl. Five nodes.
   */
  private tornado(): void {
    const ctx = this.ensure();
    const out = this.out;
    const buffer = this.noiseWhite;
    if (!ctx || !out || !buffer || this.sfxOff()) return;
    const t0 = ctx.currentTime;
    const len = 1.15;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 2.6;
    band.frequency.value = 420;
    band.frequency.setValueAtTime(420, t0);
    const swings = [1250, 520, 1500, 600, 1300, 480];
    swings.forEach((f, i) => band.frequency.exponentialRampToValueAtTime(f, t0 + (i + 1) * (len / (swings.length + 0.5))));
    const wind = ctx.createGain();
    wind.gain.value = 0;
    wind.gain.setValueAtTime(0.0001, t0);
    wind.gain.linearRampToValueAtTime(0.26, t0 + 0.3);
    wind.gain.setValueAtTime(0.26, t0 + 0.7);
    wind.gain.exponentialRampToValueAtTime(0.001, t0 + len);
    src.connect(band).connect(wind).connect(out);
    src.start(t0, Math.random() * (buffer.duration - len - 0.05), len + 0.05);
    const whistle = ctx.createOscillator();
    whistle.type = "sine";
    whistle.frequency.value = 520;
    whistle.frequency.setValueAtTime(520, t0);
    [880, 610, 960, 660, 820].forEach((f, i) => whistle.frequency.exponentialRampToValueAtTime(f, t0 + (i + 1) * 0.2));
    const thin = ctx.createGain();
    thin.gain.value = 0;
    thin.gain.setValueAtTime(0.0001, t0);
    thin.gain.linearRampToValueAtTime(0.03, t0 + 0.35);
    thin.gain.exponentialRampToValueAtTime(0.001, t0 + len);
    whistle.connect(thin).connect(out);
    whistle.start(t0);
    whistle.stop(t0 + len + 0.03);
  }

  /** The Bone Barrel lands: a hollow wooden thunk and its staves clattering apart. */
  private barrel(): void {
    this.tone(190, 0.16, { type: "triangle", slideTo: 118, vol: 0.24 });
    this.noise(0.09, { vol: 0.18, type: "bandpass", filterFreq: 650, q: 3.5 });
    this.tone(330, 0.07, { type: "sine", slideTo: 260, vol: 0.08, delay: 0.01 });
    for (let i = 0; i < 3; i++) {
      this.noise(0.035, { vol: 0.08, type: "bandpass", filterFreq: 1900 + i * 450, q: 3, delay: 0.1 + i * 0.055 });
    }
  }

  /**
   * The Thunder Knight's slam: a heavy thud into the ground, armour and
   * all, a beat after its landing thump (so the two never stack).
   */
  private slam(): void {
    const d = 0.06;
    this.tone(92, 0.5, { type: "sine", slideTo: 36, vol: 0.22, delay: d });
    this.noise(0.45, { vol: 0.16, filterFreq: 240, brown: true, delay: d });
    this.noise(0.12, { vol: 0.1, type: "bandpass", filterFreq: 1300, q: 1.2, delay: d });
    this.tone(176, 0.16, { type: "triangle", slideTo: 96, vol: 0.1, delay: d });
  }

  /**
   * The Lightning Wizard lands: three little crackles and a falling spark
   * over its deploy thump, no buzz (its landing used to play the Zap).
   */
  private sparkLanding(): void {
    for (let i = 0; i < 3; i++) {
      this.noise(0.03, { vol: 0.09, type: "highpass", filterFreq: 4200 + i * 900, delay: i * 0.045 });
    }
    this.tone(1500, 0.14, { type: "sine", slideTo: 700, vol: 0.08 });
  }

  /** A spell with no sound of its own yet: a soft magic swish (never the Arrows volley). */
  private spellSwish(): void {
    this.noise(0.3, { vol: 0.1, type: "bandpass", filterFreq: 900, sweepTo: 2600, q: 1.4, attack: 0.08 });
    this.tone(660, 0.25, { type: "triangle", slideTo: 990, vol: 0.06, delay: 0.05 });
  }

  /** A 'spell' event's own sound (castCue). */
  private cast(cue: CastCue): void {
    switch (cue) {
      case "fireball":
        // The boom waits for the falling picture to land (spellTiming.ts).
        return this.fireball(spellLandDelay("fireball"));
      case "zap":
        return this.zap();
      case "rage":
        return this.rage();
      case "freeze":
        return this.freeze();
      case "arrows":
        return this.arrows();
      case "heal":
        return this.heal();
      case "tornado":
        return this.tornado();
      case "barrel":
        return this.barrel();
      case "slam":
        return this.slam();
      case "spark-landing":
        return this.sparkLanding();
      case "whoosh":
        return this.whoosh();
      default:
        return this.spellSwish();
    }
  }

  private death(small: boolean): void {
    if (this.throttled("death", 120)) return;
    this.tone(small ? 600 : 300, 0.15, { type: "triangle", slideTo: small ? 200 : 80, vol: 0.14 });
  }

  /** The Digger dives in: a spade crunch and a rumble running off underground. */
  private dig(vol: number): void {
    this.noise(0.12, { vol: 0.24 * vol, filterFreq: 1600, type: "bandpass", q: 1.2 });
    this.noise(0.9, { vol: 0.2 * vol, filterFreq: 220, brown: true, delay: 0.06, attack: 0.08 });
    this.tone(90, 0.7, { type: "sine", slideTo: 55, vol: 0.12 * vol, delay: 0.06 });
  }

  /** Popping out of the ground: a bright cartoon pop over a burst of soil. */
  private pop(): void {
    if (this.throttled("pop", 80)) return;
    this.tone(260, 0.12, { type: "sine", slideTo: 880, vol: 0.24 });
    this.tone(660, 0.08, { type: "triangle", slideTo: 1320, vol: 0.1, delay: 0.05 });
    this.noise(0.22, { vol: 0.2, filterFreq: 900, brown: true });
  }

  /** The Comet comes in: a rising roar that swells into its landing (1.8 s). */
  private whoosh(): void {
    this.noise(1.75, { vol: 0.16, type: "bandpass", filterFreq: 300, sweepTo: 2600, q: 1.1, attack: 1.4 });
    this.noise(1.75, { vol: 0.1, filterFreq: 500, brown: true, attack: 1.5 });
    this.tone(220, 1.7, { type: "sawtooth", slideTo: 110, vol: 0.04, delay: 0.1 });
  }

  /** The Comet lands: a deep boom, a rumble and crackling rock. */
  private boom(): void {
    this.tone(120, 0.9, { type: "sine", slideTo: 28, vol: 0.5 });
    this.noise(1.1, { vol: 0.42, filterFreq: 300, brown: true });
    this.noise(0.4, { vol: 0.22, filterFreq: 2200, sweepTo: 400, delay: 0.03 });
    for (let i = 0; i < 4; i++) this.noise(0.05, { vol: 0.12, filterFreq: 3800, delay: 0.12 + i * 0.07 });
  }

  /** Stone breaking up: a gravelly rumble and clacking chunks (smaller for a pebble). */
  private crumble(big: boolean): void {
    if (this.throttled(big ? "crumble" : "crumble-small", 90)) return;
    const k = big ? 1 : 0.55;
    this.noise(big ? 0.8 : 0.35, { vol: 0.3 * k, filterFreq: 420, brown: true });
    const clacks = big ? 5 : 3;
    for (let i = 0; i < clacks; i++) {
      this.noise(0.04, { vol: 0.16 * k, filterFreq: 2600 - i * 250, type: "bandpass", q: 2, delay: 0.04 + i * 0.06 });
    }
    this.tone(big ? 70 : 140, 0.4, { type: "sine", slideTo: big ? 35 : 70, vol: 0.2 * k });
  }

  /** A Stone Golem lands: grinding stone under the deploy thump. */
  private grind(vol: number): void {
    this.noise(0.5, { vol: 0.2 * vol, filterFreq: 600, type: "bandpass", q: 0.9, sweepTo: 250 });
    this.tone(70, 0.4, { type: "sawtooth", slideTo: 45, vol: 0.08 * vol, delay: 0.05 });
  }

  /** A building falls: a short crunch of breaking timber and stone, no tower rumble. */
  private crunch(): void {
    if (this.throttled("crunch", 120)) return;
    this.noise(0.22, { vol: 0.2, type: "bandpass", filterFreq: 900, q: 1.1, sweepTo: 360 });
    for (let i = 0; i < 4; i++) {
      this.noise(0.03, { vol: 0.11, type: "bandpass", filterFreq: 2400 - i * 300, q: 2.5, delay: 0.03 + i * 0.05 });
    }
    this.tone(130, 0.24, { type: "sine", slideTo: 62, vol: 0.18 });
  }

  /**
   * A side tower falls: a shorter collapse than the King's, then a short
   * crown chime, bright and rising when the local side took the crown, soft
   * and falling when it lost one. The chime sits in the crown call's own
   * chord, so the two ring together.
   */
  private sideTowerFall(lost: boolean): void {
    // The low parts swell in over 20 ms, under the crown call's first note.
    this.noise(0.6, { vol: 0.25, filterFreq: 300, brown: true, attack: 0.02 });
    this.noise(0.35, { vol: 0.12, filterFreq: 1800, sweepTo: 350, delay: 0.04 });
    this.tone(110, 0.45, { type: "sine", slideTo: 46, vol: 0.17, attack: 0.02 });
    const arabic = this.edition === "arabic";
    const bell = lost ? (arabic ? [880, 740] : [1047, 880]) : arabic ? [1175, 1760] : [1568, 2093];
    bell.forEach((f, i) => this.tone(f, 0.5, { type: "triangle", vol: lost ? 0.04 : 0.05, delay: 0.32 + i * 0.12 }));
  }

  /**
   * The King's tower falls in two steps (KING_FALL): the keep cracks, then
   * comes down in a deeper, longer fall with stones settling after it.
   * Public, so a celebration can play it again in time with itself.
   */
  kingFall(): void {
    this.tone(130, 0.3, { type: "sine", slideTo: 70, vol: 0.16, attack: 0.02 });
    this.noise(0.25, { vol: 0.15, type: "bandpass", filterFreq: 1500, q: 0.9, sweepTo: 600 });
    this.noise(0.3, { vol: 0.14, filterFreq: 300, brown: true, attack: 0.02 });
    const d = KING_FALL.secondAt;
    this.tone(85, 1.1, { type: "sine", slideTo: 30, vol: 0.19, delay: d, attack: 0.02 });
    this.noise(1.2, { vol: 0.19, filterFreq: 240, brown: true, delay: d, attack: 0.02 });
    for (let i = 0; i < 5; i++) {
      this.noise(0.04, { vol: 0.09, type: "bandpass", filterFreq: 2600 - i * 250, q: 2, delay: d + 0.15 + i * 0.09 });
    }
  }

  /** The Balloon's bomb: a pop, then a muffled cartoon whump (its own, not the Fireball's). */
  private bomb(): void {
    this.noise(0.05, { vol: 0.16, type: "bandpass", filterFreq: 1800, q: 0.8 });
    this.tone(150, 0.38, { type: "sine", slideTo: 46, vol: 0.3, delay: 0.03 });
    this.noise(0.32, { vol: 0.2, filterFreq: 420, brown: true, delay: 0.03 });
  }

  /** A death's own fall (deathCue). */
  private fall(cue: FallCue, lost: boolean): void {
    switch (cue) {
      case "king":
        return this.kingFall();
      case "side-tower":
        return this.sideTowerFall(lost);
      case "crunch":
        return this.crunch();
      case "bomb":
        return this.bomb();
      case "crumble":
      case "crumble-small":
        return this.crumble(cue === "crumble");
      default:
        return this.death(cue === "troop-small");
    }
  }

  /** Your King wakes: an alarm horn. Theirs wakes: a short defiant roar. */
  private kingWake(mine: boolean): void {
    if (mine) {
      this.tone(98, 0.7, { type: "sawtooth", slideTo: 147, vol: 0.28 });
      this.tone(49, 0.7, { type: "square", slideTo: 73, vol: 0.18, delay: 0.05 });
      this.noise(0.3, { vol: 0.12, filterFreq: 500, delay: 0.1 });
    } else {
      this.tone(147, 0.45, { type: "sawtooth", slideTo: 196, vol: 0.2 });
      this.noise(0.25, { vol: 0.1, filterFreq: 900, delay: 0.05 });
    }
  }

  /** A crowd: several bands of noise, swelling and flickering like voices. */
  private crowd(cheer: boolean): void {
    const ctx = this.ensure();
    // Calm sound (S59): never a crowd roar, cheer or groan.
    if (!ctx || this.sfxOff() || getPrefs().calmSound) return;
    const t = ctx.currentTime;
    const bands = cheer ? [900, 1500, 2400] : [380, 600];
    bands.forEach((f, i) => {
      const len = cheer ? 1.5 : 1.3;
      this.noiseAt(t + 0.05 + i * 0.06, len, {
        vol: (cheer ? 0.11 : 0.13) / (1 + i * 0.3),
        type: "bandpass",
        freq: f,
        q: 1.4,
        sweepTo: cheer ? f * 1.15 : f * 0.6,
        attack: cheer ? 0.25 : 0.35,
      });
    });
    if (!cheer) {
      // A chorus of falling "ohhh"s.
      for (const [f, d] of [[196, 0], [233, 0.05], [175, 0.1]] as const) {
        this.tone(f, 1.1, { type: "sawtooth", slideTo: f * 0.72, vol: 0.035, delay: d + 0.08 });
      }
    }
  }

  /** Our crown: rising fanfare + cheer. Their crown: low horn + groan. */
  private crown(cue: "cheer" | "groan"): void {
    if (cue === "cheer") {
      const notes = this.edition === "arabic" ? [294, 370, 440, 587] : [523, 659, 784, 1047];
      notes.forEach((f, i) => this.tone(f, 0.18, { type: "square", vol: 0.12, delay: i * 0.09 }));
      this.tone(notes[3], 0.5, { type: "triangle", vol: 0.12, delay: 0.36 });
    } else {
      this.tone(110, 0.9, { type: "sawtooth", slideTo: 92, vol: 0.2 });
      this.tone(55, 0.9, { type: "square", slideTo: 46, vol: 0.12, delay: 0.03 });
    }
    this.crowd(cue === "cheer");
  }

  private ability(): void {
    this.noise(0.4, { vol: 0.14, type: "bandpass", filterFreq: 600, sweepTo: 3000, q: 1.5 });
    this.tone(392, 0.14, { type: "square", vol: 0.12, delay: 0.12 });
    this.tone(587, 0.3, { type: "triangle", vol: 0.15, delay: 0.24 });
  }

  /** Countdown beeps before the battle; `go` is the final higher one. */
  countdownBeep(go: boolean): void {
    this.tone(go ? 880 : 440, go ? 0.35 : 0.15, { type: "square", vol: 0.18 });
    if (go) this.tone(1320, 0.3, { type: "triangle", vol: 0.08, delay: 0.02 });
  }

  /** A soft woodblock tick for each of the last 10 seconds (brighter for the last 3). */
  clockTick(secondsLeft: number): void {
    const urgent = secondsLeft <= 3;
    this.tone(urgent ? 1760 : 1320, 0.05, { type: "triangle", vol: urgent ? 0.2 : 0.13 });
    this.noise(0.03, { vol: urgent ? 0.06 : 0.035, type: "bandpass", filterFreq: 2500, q: 3 });
  }

  /**
   * Banner sting (last minute / overtime) with no argument; with a rarity,
   * the reveal sting for a card or reward of that rarity.
   */
  sting(rarity?: Rarity): void {
    if (rarity === undefined) {
      this.tone(392, 0.14, { type: "square", vol: 0.14 });
      this.tone(523, 0.14, { type: "square", vol: 0.14, delay: 0.12 });
      this.tone(659, 0.26, { type: "square", vol: 0.16, delay: 0.24 });
      return;
    }
    const tier = rarityTier(rarity);
    const notes = this.edition === "arabic" ? [587, 698, 880, 1175, 1397] : [659, 784, 988, 1319, 1568];
    const count = 2 + tier;
    for (let i = 0; i < count; i++) {
      this.tone(notes[i], 0.22 + (i === count - 1 ? 0.35 : 0), { type: i % 2 ? "triangle" : "square", vol: 0.11, delay: i * 0.08 });
    }
    if (tier >= 1) this.noise(0.6 + tier * 0.3, { vol: 0.05 + tier * 0.02, type: "highpass", filterFreq: 6000, delay: 0.1, attack: 0.15 });
    this.duckFor(0.6 + count * 0.12);
  }

  /**
   * A match phase begins (phaseSounds.ts): the last minute's light, bright
   * run, or overtime's drum roll into a low horn call (with the crowd's
   * claps in the Golden Age). Each in the edition's own instruments.
   */
  phaseCall(kind: "double" | "overtime"): void {
    this.playPhaseSound(kind);
  }

  /**
   * The clock ran out and the match is over (not into overtime): one soft
   * low stroke under a calm fifth. The result jingle that follows waits for it.
   */
  timeUp(): void {
    this.playPhaseSound("timeUp");
    this.jingleDelay = 0.55;
  }

  private playPhaseSound(id: PhaseSoundId): void {
    const ctx = this.ensure();
    const out = this.sfxBus;
    if (!ctx || !out || this.sfxOff()) return;
    const s = PHASE_SOUNDS[id][this.edition];
    const arabic = this.edition === "arabic";
    const t0 = ctx.currentTime + 0.03;
    if (s.roll) {
      const v = LAYER.drum * s.roll.level;
      if (arabic) this.rollSkin(t0, s.roll.len, s.roll.strokes, v, 360, 240, out);
      else this.rollNoise(t0, s.roll.len, s.roll.strokes, v, 2000, 0.7, out);
    }
    if (s.boom) this.drum(arabic ? "U" : "B", t0 + s.boom.at, out, s.boom.level, 0.25);
    for (const n of s.notes) {
      if (n.voice === "bell") this.toneAt(t0 + n.at, n.freq, n.dur, { type: "triangle", vol: n.level, out, attack: 0.005 });
      else this.voice(n.voice, n.freq, t0 + n.at, n.dur, n.level, out);
    }
    for (const t of s.jingles ?? []) this.hat(t0 + t, 1.6, out);
    for (const t of s.claps ?? []) this.clap(t0 + t, out);
    this.duckFor(s.duck);
  }

  /** One hand clap: two quick bursts of filtered noise. */
  private clap(t: number, out: AudioNode): void {
    this.noiseAt(t, 0.03, { vol: 0.13, type: "bandpass", freq: 1400, q: 0.9, out });
    this.noiseAt(t + 0.012, 0.05, { vol: 0.09, type: "bandpass", freq: 1900, q: 1.1, out });
  }

  // ---- "Not yet": three soft cues, one per reason a play waits -------------
  // Each says why while the kid watches the board, and none is a buzzer:
  // only sine and triangle waves, short and low, and every cue has a part
  // inside a phone speaker's range (about 250 Hz up), so it is heard there.

  /** Not enough Sparks yet: a low, soft two-note "not yet" (the Sparks bar pulses with it). */
  notEnoughSparks(): void {
    if (this.throttled("not-yet", 220)) return;
    this.tone(392, 0.1, { type: "triangle", vol: 0.1 });
    this.tone(330, 0.14, { type: "triangle", vol: 0.09, delay: 0.11 });
  }

  /** Can't place here: a soft thud (the spot flashes red with it). */
  cantPlaceHere(): void {
    if (this.throttled("not-here", 220)) return;
    this.tone(260, 0.11, { type: "sine", slideTo: 170, vol: 0.13 });
    this.tone(300, 0.07, { type: "triangle", slideTo: 260, vol: 0.05 });
    this.noise(0.06, { vol: 0.05, type: "bandpass", filterFreq: 500, q: 1.4 });
  }

  /** The King is not ready yet: a gentle wooden tick (the KING ring shakes with it). */
  kingNotReady(): void {
    if (this.throttled("king-wait", 220)) return;
    this.tone(587, 0.05, { type: "triangle", vol: 0.1 });
    this.noise(0.025, { vol: 0.03, type: "bandpass", filterFreq: 1400, q: 4 });
  }

  /** A refused play that does not say why: the soft "not yet" (never the old buzzer). */
  error(): void {
    this.notEnoughSparks();
  }

  /**
   * Soft drip when the Sparks bar fills up and starts spilling: at most once
   * every FULL_BAR_CUE_MS, so a bar that keeps topping up never nags.
   */
  elixirLeak(): void {
    if (this.throttled("leak", FULL_BAR_CUE_MS)) return;
    this.tone(880, 0.08, { type: "sine", slideTo: 440, vol: 0.08 });
    this.tone(660, 0.1, { type: "sine", slideTo: 330, vol: 0.06, delay: 0.06 });
  }

  /**
   * An emote's own tiny sound (S08), soft and short (under half a second),
   * sine and triangle with a breath of noise, in the edition's notes (the
   * Golden Age's on D, Classic's on C). With no picture named: the old
   * bubbly pop. The send gap (net/session.ts EMOTE_GAP_MS) already keeps
   * them apart online.
   */
  emotePop(art?: EmoteArt): void {
    const arabic = this.edition === "arabic";
    const [n1, n3, n5, n8] = arabic ? EMOTE_NOTES.arabic : EMOTE_NOTES.classic;
    const soft = (f: number, sec: number, vol: number, delay = 0, type: OscillatorType = "triangle", slideTo?: number): void =>
      this.tone(f, sec, { type, vol, delay, slideTo, attack: 0.012 });
    switch (art) {
      case "wave": // "hi, hi": two little rising blips
        soft(n3, 0.08, 0.11, 0, "sine", n5);
        soft(n5, 0.12, 0.1, 0.11, "sine", n8);
        break;
      case "thumbs": // a warm tok, then a bright note
        soft(n1, 0.06, 0.09);
        soft(n5, 0.16, 0.085, 0.07);
        break;
      case "wow": // three twinkles going up, and a shimmer
        [n5, n8, n8 * 1.25].forEach((f, i) => soft(f * 1.5, 0.08, 0.055, i * 0.06));
        this.noise(0.25, { vol: 0.022, type: "highpass", filterFreq: 6500, delay: 0.04, attack: 0.05 });
        break;
      case "heart": // a soft, warm "aww" of two notes
        soft(n1, 0.2, 0.09, 0, "sine");
        soft(n3, 0.26, 0.09, 0.16, "sine");
        break;
      case "cheer": // a flag's flutter and a little "ta-da" (with riq jingles in the Golden Age)
        this.noise(0.16, { vol: 0.03, type: "bandpass", filterFreq: 1200, sweepTo: 2200, q: 1.2 });
        soft(n5, 0.06, 0.075, 0.05);
        soft(n8, 0.22, 0.075, 0.14);
        if (arabic) this.noise(0.12, { vol: 0.02, type: "bandpass", filterFreq: 8500, q: 2.5, delay: 0.14 });
        break;
      case "crown": // a small bell
        soft(n8, 0.32, 0.08);
        soft(n8 * 2, 0.22, 0.03, 0.005, "sine");
        break;
      case "clap": // two soft claps
        for (const d of [0, 0.13]) {
          this.noise(0.03, { vol: 0.08, type: "bandpass", filterFreq: 1400, q: 0.9, delay: d });
          this.noise(0.05, { vol: 0.055, type: "bandpass", filterFreq: 1900, q: 1.1, delay: d + 0.012 });
        }
        break;
      case "kite": // a breeze lifting it up
        this.noise(0.3, { vol: 0.04, type: "bandpass", filterFreq: 500, sweepTo: 2400, q: 1.2, attack: 0.08 });
        soft(n3, 0.22, 0.06, 0.06, "sine", n5);
        break;
      case "rosette": // one round "ding"
        soft(n8, 0.36, 0.08);
        soft(n5 * 2, 0.24, 0.03, 0.02, "sine");
        break;
      case "sun": // a warm note rising, then a bright one
        soft(n1, 0.28, 0.08, 0, "sine", n5);
        soft(n8, 0.24, 0.05, 0.14);
        break;
      case "handshake": // pat, pat
        soft(n1 * 0.75, 0.05, 0.1);
        soft(n1, 0.06, 0.1, 0.1);
        break;
      default:
        this.tone(700, 0.1, { type: "sine", slideTo: 1200, vol: 0.18 });
    }
  }

  // ---- UI and reward one-shots (called by screens with optional chaining) ----

  /** A soft click for any button. */
  uiTap(): void {
    if (this.throttled("ui", 45)) return;
    this.tone(1250, 0.045, { type: "sine", slideTo: 950, vol: 0.15 });
    this.noise(0.015, { vol: 0.05, type: "highpass", filterFreq: 5000 });
  }

  /** Back / close: the click, falling. */
  uiBack(): void {
    if (this.throttled("ui", 45)) return;
    this.tone(900, 0.05, { type: "sine", slideTo: 650, vol: 0.13 });
    this.tone(620, 0.06, { type: "sine", slideTo: 480, vol: 0.1, delay: 0.045 });
  }

  /** A wooden chest rattling on its hinges. */
  chestShake(): void {
    if (this.throttled("chest-shake", 120)) return;
    for (let i = 0; i < 3; i++) {
      this.noise(0.05, { vol: 0.16 - i * 0.03, type: "bandpass", filterFreq: 520 + i * 90, q: 3, delay: i * 0.065 });
      this.tone(170 + i * 12, 0.05, { type: "triangle", vol: 0.08, delay: i * 0.065 });
    }
  }

  /** The lid bursts open: a whoosh, a thump and a bright shimmer. */
  chestOpen(): void {
    this.noise(0.45, { vol: 0.18, type: "bandpass", filterFreq: 400, sweepTo: 4200, q: 1.2 });
    this.tone(110, 0.25, { type: "sine", slideTo: 55, vol: 0.3, delay: 0.02 });
    const chord = this.edition === "arabic" ? [587, 740, 880, 1175] : [784, 988, 1175, 1568];
    chord.forEach((f, i) => this.tone(f, 0.7, { type: "triangle", vol: 0.07, delay: 0.18 + i * 0.03 }));
    this.noise(0.9, { vol: 0.05, type: "highpass", filterFreq: 7500, delay: 0.2, attack: 0.1 });
    this.duckFor(1.4);
  }

  /** A card turning over; its rarity rings out after the flick. */
  cardFlip(rarity?: Rarity): void {
    this.noise(0.06, { vol: 0.12, type: "highpass", filterFreq: 3000, sweepTo: 6000 });
    const tier = rarityTier(rarity ?? "common");
    const base = this.edition === "arabic" ? 587 : 659;
    for (let i = 0; i <= tier; i++) {
      this.tone(base * Math.pow(2, (i * 4) / 12), 0.25 + tier * 0.08, { type: "triangle", vol: 0.1, delay: 0.06 + i * 0.07 });
    }
    if (tier >= 2) this.noise(0.6, { vol: 0.05, type: "highpass", filterFreq: 8000, delay: 0.12, attack: 0.1 });
  }

  /** "New card!": a sparkling run up two octaves. */
  newCard(): void {
    const run = this.edition === "arabic" ? [294, 370, 440, 587, 740, 880, 1175] : [523, 659, 784, 1047, 1319, 1568, 2093];
    run.forEach((f, i) => this.tone(f, i === run.length - 1 ? 0.5 : 0.12, { type: i % 2 ? "triangle" : "square", vol: 0.08, delay: i * 0.06 }));
    this.noise(0.8, { vol: 0.05, type: "highpass", filterFreq: 8000, delay: 0.3, attack: 0.1 });
    this.duckFor(1.2);
  }

  /** A reward claimed: two quick coin chimes. */
  claim(): void {
    if (this.throttled("claim", 80)) return;
    this.tone(1319, 0.09, { type: "square", vol: 0.07 });
    this.tone(1976, 0.3, { type: "triangle", vol: 0.1, delay: 0.07 });
    this.noise(0.04, { vol: 0.04, type: "highpass", filterFreq: 6000, delay: 0.07 });
  }

  /**
   * A card levels up: three notes rising, ringing like small bells, and a
   * little sparkle after the last. Upgrades only: rewards keep claim()'s
   * coin chime. Ends by LEVEL_UP_SEC.
   */
  levelUp(): void {
    if (this.throttled("level-up", 250)) return;
    const notes = this.edition === "arabic" ? [587, 740, 880] : [784, 988, 1175];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      this.tone(f, last ? 0.5 : 0.18, { type: "triangle", vol: 0.09, delay: i * 0.11 });
      this.tone(f * 2, last ? 0.36 : 0.12, { type: "sine", vol: 0.035, delay: i * 0.11 + 0.005 });
    });
    this.noise(0.4, { vol: 0.035, type: "highpass", filterFreq: 7000, delay: 0.24, attack: 0.08 });
    this.duckFor(0.9);
  }

  /**
   * A ranged shot lands (landings.ts finds them): a soft wooden "tok", one
   * small falling note (lower for towers and buildings) that a child hears
   * over the drums without it getting loud. Each family plays at most every
   * LAND_GAP_MS, and no more than LAND_VOICES start in any
   * LAND_WINDOW_SEC, so a big fight never turns into a clatter.
   */
  onLanding(l: Landing, mySide: Side = this.localSide): void {
    const ctx = this.ctx;
    if (!ctx || this.sfxOff()) return;
    const now = ctx.currentTime;
    for (let i = this.landing.length - 1; i >= 0; i--) if (now - this.landing[i] >= LAND_WINDOW_SEC) this.landing.splice(i, 1);
    if (this.landing.length >= LAND_VOICES) return;
    if (this.throttled(`land-${l.family}`, LAND_GAP_MS[l.family])) return;
    this.landing.push(now);
    const tower = l.family === "tower";
    const f = tower ? 720 : 1150;
    this.panned(panFor(l.x, mySide), () => this.tone(f, LAND_SEC, { type: "triangle", slideTo: f * 0.55, vol: tower ? 0.06 : 0.08 }));
  }

  /**
   * The end-of-match jingle at the finish. A loss is kind (S16): soft
   * triangle and sine notes stepping down to the home note, which rings as a
   * gentle sine chord, and the crowd applauds instead of groaning. No buzzy
   * sawtooth and no falling slide at its end.
   */
  private jingle(kind: "win" | "lose" | "draw"): void {
    this.playMusic("none");
    const arabic = this.edition === "arabic";
    // After the clock ran out, the time-up stroke sounds first (timeUp).
    const wait = this.jingleDelay;
    this.jingleDelay = 0;
    if (kind === "lose") {
      this.softLoss(wait);
    } else {
      const seq = kind === "win" ? (arabic ? [294, 311, 370, 440, 587, 440, 587] : [523, 659, 784, 1047, 784, 1047]) : [440, 440];
      seq.forEach((f, i) =>
        this.tone(f, i === seq.length - 1 ? 0.5 : 0.22, {
          type: i % 2 ? "triangle" : "square",
          vol: 0.15,
          delay: wait + i * 0.16,
        }),
      );
      this.noteJingleEnd(wait + (seq.length - 1) * 0.16 + 0.5);
    }
    // A win: the crowd cheers. A loss or a draw: a warm round of applause for
    // both sides, never the crowd's falling groan at the child's loss (S16).
    if (kind === "win") this.crowd(true);
    else this.applause(wait + 0.3);
  }

  /** The crowd's kind applause (S16): a dozen soft claps that thin out. Never under Calm sound. */
  private applause(delay: number): void {
    const ctx = this.ctx;
    const out = this.sfxBus;
    if (!ctx || !out || this.sfxOff() || getPrefs().calmSound) return;
    const t0 = ctx.currentTime + delay;
    for (let i = 0; i < APPLAUSE_CLAPS; i++) {
      const t = t0 + i * 0.11 + (((i * 7) % 5) - 2) * 0.012;
      const fade = 1 - i / (APPLAUSE_CLAPS + 2);
      this.noiseAt(t, 0.03, { vol: 0.05 * fade, type: "bandpass", freq: 1300 + ((i * 3) % 4) * 120, q: 0.9, out });
      this.noiseAt(t + 0.012, 0.045, { vol: 0.035 * fade, type: "bandpass", freq: 1900, q: 1.1, out });
    }
  }

  /**
   * The loss jingle (LOSS_JINGLE): three soft steps down, then the home note
   * as a warm chord (root, third, fifth) that swells in and fades: it sounds
   * like "that's OK", never a buzzer.
   */
  private softLoss(wait: number): void {
    const j = LOSS_JINGLE[this.edition];
    j.steps.forEach((f, i) => this.tone(f, 0.26, { type: i % 2 ? "sine" : "triangle", vol: 0.12, delay: wait + i * 0.18, attack: 0.012 }));
    const at = wait + j.steps.length * 0.18;
    j.chord.forEach((f, i) => this.tone(f, LOSS_JINGLE.ring, { type: "sine", vol: i === 0 ? 0.11 : 0.05, delay: at, attack: 0.06 }));
    this.noteJingleEnd(at + LOSS_JINGLE.ring);
  }

  private noteJingleEnd(after: number): void {
    const ctx = this.ctx;
    if (ctx) this.jingleEnd = Math.max(this.jingleEnd, ctx.currentTime + after);
  }

  /**
   * The results tune (S16), as the results card comes up: upbeat after a
   * win, warm after a loss or a draw. Music like the menu's: it follows the
   * Music choice (Full, Rhythm only, Off) and Calm sound, and the music
   * volume. It waits for the finish jingle to ring out, plays once, and the
   * music rests until the next screen's track.
   */
  playResults(outcome: "win" | "lose" | "draw"): void {
    const ctx = this.ctx;
    this.duck(false);
    if (ctx) this.startAt = Math.max(ctx.currentTime, this.jingleEnd - 0.1);
    this.playMusic(resultsTrack(outcome));
  }

  /**
   * One crown filling on the results card (S16): a small bell, each one a
   * step higher than the last (`index` 0, 1, 2), in the edition's notes.
   */
  crownChime(index: number): void {
    const notes = CROWN_CHIMES[this.edition];
    const f = notes[Math.max(0, Math.min(notes.length - 1, Math.floor(index)))];
    this.tone(f, 0.5, { type: "triangle", vol: 0.075, attack: 0.006 });
    this.tone(f * 2, 0.3, { type: "sine", vol: 0.025, delay: 0.004, attack: 0.006 });
  }

  /**
   * A soft coin tick while gold and trophies count up on the results card
   * (S16): a tiny high blip, a little brighter as `progress` (0..1) nears
   * the end. At most one every COIN_TICK_MS.
   */
  coinTick(progress: number): void {
    if (this.throttled("coin-tick", COIN_TICK_MS)) return;
    const k = Math.max(0, Math.min(1, progress));
    const f = (this.edition === "arabic" ? 2349 : 2093) * (1 + 0.12 * k);
    this.tone(f, 0.045, { type: "triangle", vol: 0.035 });
    this.noise(0.02, { vol: 0.012, type: "highpass", filterFreq: 7000 });
  }

  // ---- Battle events --------------------------------------------------------

  /** Which side the local player controls (the online guest is 'enemy'). */
  setLocalSide(side: Side): void {
    this.localSide = side;
  }

  get side(): Side {
    return this.localSide;
  }

  /** Map a battle event to its sound, from the local side's point of view. */
  onEvent(ev: BattleEvent, mySide: Side = this.localSide): void {
    if (!this.ctx) return;
    const pan = "x" in ev ? panFor(ev.x, mySide) : 0;
    this.panned(pan, () => this.dispatch(ev, mySide));
  }

  /**
   * The card deployed at the spot a 'spell' event names, in this same batch
   * of events (a troop's landing move is reported right after its deploy).
   */
  private landingOf(ev: Extract<BattleEvent, { type: "spell" }>): CardId | null {
    const d = this.lastDeploy;
    const ctx = this.ctx;
    if (!d || !ctx || d.side !== ev.side || d.x !== ev.x || d.y !== ev.y) return null;
    return ctx.currentTime - d.at <= 0.05 ? d.cardId : null;
  }

  private dispatch(ev: BattleEvent, mySide: Side): void {
    if (ev.type === "deploy") this.lastDeploy = { cardId: ev.cardId, side: ev.side, x: ev.x, y: ev.y, at: this.ctx?.currentTime ?? 0 };
    const wave = waveCue(ev);
    if (wave === "pop") return this.pop();
    if (wave === "whoosh") return this.whoosh();
    if (wave === "boom") return this.boom();
    switch (ev.type) {
      case "ability":
      // A lane shield rising (S44) rings out like the King's power: a moment
      // both sides should notice.
      case "shield":
        this.ability();
        break;
      case "deploy": {
        // The opponent's plays sit a little further back in the mix.
        const vol = ev.side === mySide ? 1 : 0.7;
        if (wave === "dig") {
          this.dig(vol); // it goes straight underground: no landing thump
          break;
        }
        this.deploy(getCard(ev.cardId).cost, vol);
        this.bark(ev.cardId, vol);
        if (wave === "grind") this.grind(vol);
        break;
      }
      case "spell":
        this.cast(castCue(ev.cardId, this.landingOf(ev)));
        break;
      case "attack": {
        const own = attackCue(ev);
        if (own === "beam") this.beam();
        else if (own === "swoop") this.swoop();
        else if (ev.kind !== "troop") this.towerShot();
        else if (ev.ranged) this.ranged();
        else this.melee();
        break;
      }
      case "death":
        this.fall(deathCue(ev), ev.side === mySide);
        break;
      case "crown":
        this.crown(crownCue(ev.winner, mySide));
        break;
      case "king-wake":
        this.kingWake(ev.side === mySide);
        break;
      case "finish":
        this.jingle(jingleFor(ev.winner, mySide));
        break;
    }
  }
}

/** 0 common, 1 rare, 2 epic, 3 legendary (or better). */
export function rarityTier(rarity: string): 0 | 1 | 2 | 3 {
  switch (rarity) {
    case "rare":
      return 1;
    case "epic":
      return 2;
    case "legendary":
    case "champion":
      return 3;
    default:
      return 0;
  }
}
