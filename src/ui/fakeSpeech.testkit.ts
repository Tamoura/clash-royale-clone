/**
 * A stand-in for the browser's speech synthesis (read-aloud tests, S53).
 * Vitest runs in node with no voices: this keeps every utterance the game
 * asks for, with its voice, so a test can check what would be said, by
 * which voice, and that nothing is said with a voice that is not on the
 * tablet. Only tests import it.
 */
import { vi } from "vitest";
import type { VoiceLike } from "./readAloud";

export class FakeUtterance {
  text: string;
  lang = "";
  voice: VoiceLike | null = null;
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  constructor(text = "") {
    this.text = text;
  }
}

export class FakeSynth {
  voices: VoiceLike[];
  /** Every utterance spoken, in order (an empty one too). */
  spoken: FakeUtterance[] = [];
  /** The one speaking now. */
  speaking: FakeUtterance | null = null;
  cancels = 0;
  private listeners = new Set<() => void>();

  constructor(voices: VoiceLike[] = []) {
    this.voices = voices;
  }
  speak(u: FakeUtterance): void {
    this.spoken.push(u);
    this.speaking = u;
  }
  cancel(): void {
    this.cancels++;
    const u = this.speaking;
    this.speaking = null;
    u?.onerror?.({ error: "interrupted" });
  }
  getVoices(): VoiceLike[] {
    return this.voices;
  }
  addEventListener(_type: string, fn: () => void): void {
    this.listeners.add(fn);
  }
  removeEventListener(_type: string, fn: () => void): void {
    this.listeners.delete(fn);
  }
  /** The tablet's voices changed (they often arrive late). */
  setVoices(voices: VoiceLike[]): void {
    this.voices = voices;
    for (const fn of [...this.listeners]) fn();
  }
  /** The utterance speaking now reaches its end. */
  finish(): void {
    const u = this.speaking;
    this.speaking = null;
    u?.onend?.({});
  }
  /** The words said, non-empty ones only. */
  get said(): string[] {
    return this.spoken.map((u) => u.text).filter(Boolean);
  }
}

/** A voice that runs on the tablet. */
export const localEn: VoiceLike = { name: "Tablet English", lang: "en-GB", localService: true, default: true };
export const localAr: VoiceLike = { name: "Tablet Arabic", lang: "ar-SA", localService: true };
/** Voices that would send the words away (localService false). */
export const netEn: VoiceLike = { name: "Online English", lang: "en-US", localService: false, default: true };
export const netAr: VoiceLike = { name: "Online Arabic", lang: "ar", localService: false };

/** Install a fake synth with these voices (undo with vi.unstubAllGlobals()). */
export function installFakeSpeech(voices: VoiceLike[] = []): FakeSynth {
  const s = new FakeSynth(voices);
  vi.stubGlobal("speechSynthesis", s);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  return s;
}

/** A plain storage in memory. */
export class MemStore {
  m = new Map<string, string>();
  get length(): number {
    return this.m.size;
  }
  key(i: number): string | null {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, String(v));
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  clear(): void {
    this.m.clear();
  }
}
