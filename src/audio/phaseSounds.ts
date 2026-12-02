/**
 * The match's phase sounds as data (S58), so their shape is tested in node;
 * src/audio/sound.ts plays them.
 *
 * - The last minute: a light, bright run up.
 * - Overtime ("into overtime"): a drum roll that swells into a low horn
 *   call, and in the Golden Age the crowd claps.
 * - Time up ("match over" on the clock): one soft, low stroke under a calm
 *   open fifth, so a child hears the difference from going into overtime.
 *
 * Each edition plays them in its own instruments (Classic: bells, snare,
 * war horn; Golden Age: qanun with riq jingles, naqqara, nafir, tabl). Never
 * a siren: no note slides, and no line rocks between two pitches.
 */
import type { Edition, InstrumentId } from "./music";

export type PhaseSoundId = "double" | "overtime" | "timeUp";

/** One note of a call: when (s after the call starts), its pitch (Hz), length (s), voice and level. */
export interface CallNote {
  at: number;
  freq: number;
  dur: number;
  /** A music patch (sound.ts PATCHES), or "bell" (a soft triangle chime). */
  voice: InstrumentId | "bell";
  level: number;
}

export interface PhaseSound {
  notes: readonly CallNote[];
  /** A drum roll that swells from 0 to `len` seconds (snare in Classic, naqqara in the Golden Age). */
  roll?: { len: number; strokes: number; level: number };
  /** One big drum stroke at `at` (the war drum in Classic, the tabl's dum in the Golden Age). */
  boom?: { at: number; level: number };
  /** Riq jingles (Golden Age) at these times. */
  jingles?: readonly number[];
  /** Hand claps (the Golden Age crowd) at these times. */
  claps?: readonly number[];
  /** How long the music dips under it (s). */
  duck: number;
}

const D3 = 146.83;
const A2 = 110;
const D4 = 293.66;
const A3 = 220;
const G4 = 392;

/** Bright notes: Classic in G major bells, the Golden Age in D Hijaz on the qanun. */
const DOUBLE: Record<Edition, PhaseSound> = {
  classic: {
    notes: [
      { at: 0, freq: 784, dur: 0.16, voice: "bell", level: 0.11 },
      { at: 0.08, freq: 988, dur: 0.16, voice: "bell", level: 0.11 },
      { at: 0.16, freq: 1175, dur: 0.18, voice: "bell", level: 0.12 },
      { at: 0.24, freq: 1568, dur: 0.5, voice: "bell", level: 0.12 },
    ],
    duck: 0.8,
  },
  arabic: {
    notes: [
      { at: 0, freq: 587.33, dur: 0.22, voice: "qanun", level: 1.5 },
      { at: 0.08, freq: 739.99, dur: 0.22, voice: "qanun", level: 1.5 },
      { at: 0.16, freq: 880, dur: 0.24, voice: "qanun", level: 1.6 },
      { at: 0.24, freq: 1174.66, dur: 0.55, voice: "qanun", level: 1.6 },
    ],
    jingles: [0, 0.16, 0.24],
    duck: 0.8,
  },
};

/** A roll into a low call: the horn's root, then the fifth below it and the root again, held. */
const OVERTIME: Record<Edition, PhaseSound> = {
  classic: {
    roll: { len: 0.7, strokes: 8, level: 0.75 },
    boom: { at: 0.72, level: 1 },
    notes: [
      { at: 0.72, freq: D3, dur: 0.32, voice: "horn", level: 1.1 },
      { at: 1.06, freq: A2, dur: 0.24, voice: "horn", level: 1.0 },
      { at: 1.32, freq: D3, dur: 0.75, voice: "horn", level: 1.15 },
    ],
    duck: 2.1,
  },
  arabic: {
    roll: { len: 0.7, strokes: 8, level: 0.7 },
    boom: { at: 0.72, level: 1 },
    notes: [
      { at: 0.72, freq: D3, dur: 0.32, voice: "nafir", level: 1.15 },
      { at: 1.06, freq: A2, dur: 0.24, voice: "nafir", level: 1.05 },
      { at: 1.32, freq: D3, dur: 0.75, voice: "nafir", level: 1.2 },
    ],
    claps: [1.36, 1.62, 1.88, 2.02, 2.14],
    duck: 2.3,
  },
};

/** One soft low stroke under an open fifth that settles: the match is over. */
const TIME_UP: Record<Edition, PhaseSound> = {
  classic: {
    boom: { at: 0, level: 0.7 },
    notes: [
      { at: 0.02, freq: G4, dur: 1.1, voice: "bell", level: 0.09 },
      { at: 0.02, freq: D4 * 2, dur: 1.1, voice: "bell", level: 0.07 },
    ],
    duck: 1.2,
  },
  arabic: {
    boom: { at: 0, level: 0.7 },
    notes: [
      { at: 0.02, freq: D4, dur: 1.0, voice: "qanun", level: 1.3 },
      { at: 0.02, freq: A3 * 2, dur: 1.0, voice: "qanun", level: 1.1 },
    ],
    duck: 1.2,
  },
};

export const PHASE_SOUNDS: Readonly<Record<PhaseSoundId, Readonly<Record<Edition, PhaseSound>>>> = {
  double: DOUBLE,
  overtime: OVERTIME,
  timeUp: TIME_UP,
};

/** How long a phase sound lasts (s): its last note's end, its roll, its claps. */
export function phaseSoundLength(s: PhaseSound): number {
  let end = s.roll?.len ?? 0;
  for (const n of s.notes) end = Math.max(end, n.at + n.dur);
  for (const t of s.claps ?? []) end = Math.max(end, t + 0.05);
  return end;
}

/**
 * True when a line of pitches rocks back and forth like a siren: its
 * direction flips (up then down then up...) more than twice.
 */
export function rocksLikeASiren(freqs: readonly number[]): boolean {
  let flips = 0;
  let dir = 0;
  for (let i = 1; i < freqs.length; i++) {
    const d = Math.sign(freqs[i] - freqs[i - 1]);
    if (d === 0) continue;
    if (dir !== 0 && d !== dir) flips++;
    dir = d;
  }
  return flips > 2;
}
