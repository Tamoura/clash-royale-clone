/**
 * Each drawn emote has its own tiny sound (S08): soft and short, never a
 * buzzer, each one telling itself apart, in the edition's own notes.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMOTE_ARTS, type EmoteArt } from "../ui/emoteArt";
import { FakeAudioContext, fingerprint, loudestMoment, voiceOf, type Voice } from "./fakeAudio.testkit";

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(seed));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

async function engineFor(edition: "classic" | "arabic", settings?: Record<string, unknown>) {
  vi.stubGlobal("localStorage", memoryStorage(settings ? { "cr-clone-settings": JSON.stringify(settings) } : {}));
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.resetModules();
  const sound = await import("./sound");
  const engine = new sound.SoundEngine({ edition });
  engine.resume();
  const ctx = FakeAudioContext.last!;
  ctx.currentTime = 1;
  return { sound, engine, ctx };
}

function pop(engine: { emotePop: (a?: EmoteArt) => void }, ctx: FakeAudioContext, art?: EmoteArt): Voice[] {
  ctx.currentTime += 2;
  const before = ctx.started.length;
  engine.emotePop(art);
  return ctx.started.slice(before).map(voiceOf);
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeAudioContext.last = null;
});

describe("emote sounds", () => {
  it("every emote has its own tiny, soft sound, and no two are the same", async () => {
    for (const edition of ["classic", "arabic"] as const) {
      const { engine, ctx } = await engineFor(edition);
      const prints = new Set<string>();
      for (const art of EMOTE_ARTS) {
        const voices = pop(engine, ctx, art);
        expect(voices.length, art).toBeGreaterThan(0);
        const t0 = Math.min(...voices.map((v) => v.start));
        // Short: everything over within half a second.
        for (const v of voices) expect(v.end - t0, art).toBeLessThan(0.5);
        // Soft: no louder at its loudest than the old pop on its own (0.18).
        expect(loudestMoment(voices), art).toBeLessThanOrEqual(0.18);
        // Never a buzzer: only sine and triangle tones (and soft filtered noise).
        for (const v of voices) if (!v.noise) expect(["sine", "triangle"], art).toContain(v.type);
        prints.add(fingerprint(voices, t0));
      }
      expect(prints.size).toBe(EMOTE_ARTS.length);
    }
  });

  it("each edition plays in its own notes: Classic on C, the Golden Age on D", async () => {
    const { engine: c, ctx: cc } = await engineFor("classic");
    const classic = pop(c, cc, "heart");
    const { engine: g, ctx: gc } = await engineFor("arabic");
    const golden = pop(g, gc, "heart");
    expect(classic.map((v) => Math.round(v.freqs[0]))).toEqual([523, 659]);
    expect(golden.map((v) => Math.round(v.freqs[0]))).toEqual([587, 740]);
  });

  it("with no picture named it plays the old pop, and muted it plays nothing", async () => {
    const { engine, ctx } = await engineFor("classic");
    expect(pop(engine, ctx).map((v) => v.freqs)).toEqual([[700, 1200]]);
    const muted = await engineFor("classic", { muted: true });
    expect(pop(muted.engine, muted.ctx, "cheer")).toEqual([]);
  });
});
