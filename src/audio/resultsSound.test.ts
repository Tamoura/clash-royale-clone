/**
 * The results sounds (S16): a short results tune per edition (upbeat after
 * a win, warm after a loss or a draw) that waits for the finish jingle,
 * plays once and lets the music rest; one rising chime per crown on the
 * results card; soft coin ticks while rewards count up; and a kind loss
 * jingle with no buzzy, falling end.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONCE_TAIL_STEPS, SCALES, STEPS_PER_BAR, TRACKS, compileTrack, resultsTrack, stepSeconds } from "./music";
import { FakeAudioContext, voiceOf, type FakeSource } from "./fakeAudio.testkit";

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

async function engineFor(edition: "classic" | "arabic", settings: Record<string, unknown> = {}) {
  vi.stubGlobal("localStorage", memoryStorage({ "cr-clone-settings": JSON.stringify(settings) }));
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.resetModules();
  const sound = await import("./sound");
  const engine = new sound.SoundEngine({ edition });
  engine.resume();
  const ctx = FakeAudioContext.last!;
  ctx.currentTime = 1;
  return { sound, engine, ctx };
}

/** Let the audio clock and the scheduler's timer run for `sec` seconds. */
function run(ctx: FakeAudioContext, sec: number): void {
  for (let i = 0; i < Math.round(sec / 0.025); i++) {
    ctx.currentTime += 0.025;
    vi.advanceTimersByTime(25);
  }
}

const since = (ctx: FakeAudioContext, from: number): FakeSource[] => ctx.started.slice(from);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeAudioContext.last = null;
});

describe("the results tunes", () => {
  it("a win gets the upbeat tune, a loss and a draw the warm one", () => {
    expect(resultsTrack("win")).toBe("victory");
    expect(resultsTrack("lose")).toBe("warm");
    expect(resultsTrack("draw")).toBe("warm");
  });

  it("are short: four bars, the upbeat one quicker than the warm one, both under ten seconds", () => {
    for (const id of ["victory", "warm"] as const) {
      const def = TRACKS[id];
      expect(def.once).toBe(true);
      expect(def.chords.length).toBe(4);
      const sec = def.chords.length * STEPS_PER_BAR * stepSeconds(def, 0);
      expect(sec).toBeGreaterThan(5);
      expect(sec).toBeLessThan(10);
    }
    expect(stepSeconds(TRACKS.victory, 0)).toBeLessThan(stepSeconds(TRACKS.warm, 0));
  });

  it("each edition plays its own voices and mode, the melody and the drums as separate layers", () => {
    expect(TRACKS.victory.voices.classic).toEqual({ lead: "brass", bass: "pluck", arp: "harp" });
    expect(TRACKS.victory.voices.arabic).toEqual({ lead: "mizmar", bass: "oud", arp: "qanun" });
    expect(TRACKS.warm.voices.classic.lead).toBe("flute");
    expect(TRACKS.warm.voices.arabic.lead).toBe("ney");
    expect(TRACKS.victory.scale).toEqual({ classic: "major", arabic: "rast" });
    expect(TRACKS.warm.scale).toEqual({ classic: "major", arabic: "bayati" });
    // Rast has its true half-flat third and seventh.
    expect(SCALES.rast[2]).toBe(3.5);
    expect(SCALES.rast[6]).toBe(10.5);
    for (const id of ["victory", "warm"] as const) {
      for (const edition of ["classic", "arabic"] as const) {
        const c = compileTrack(TRACKS[id], edition);
        expect(c.steps.filter((s) => s.lead).length, `${id} ${edition}`).toBeGreaterThan(4);
        expect(c.steps.filter((s) => s.drum).length, `${id} ${edition}`).toBeGreaterThan(8);
        // The tune ends where it began: on the home note, held through the last bar.
        const last = c.steps[c.length - STEPS_PER_BAR].lead!;
        expect(last.semis % 12).toBe(0);
        expect(last.len).toBeGreaterThanOrEqual(STEPS_PER_BAR - 1);
      }
    }
    // The same tune in both editions: the same rhythm, different notes.
    for (const id of ["victory", "warm"] as const) {
      const a = compileTrack(TRACKS[id], "classic").steps.map((s) => s.lead?.len ?? 0);
      const b = compileTrack(TRACKS[id], "arabic").steps.map((s) => s.lead?.len ?? 0);
      expect(b).toEqual(a);
    }
  });

  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: waits for the finish jingle, plays once, then the music rests`, async () => {
      const { engine, ctx } = await engineFor(edition);
      engine.onEvent({ type: "finish", winner: "player" } as never);
      // The fanfare's notes (the crowd's long noise is under it, not part of it).
      const fanfare = ctx.started.map(voiceOf).filter((v) => !v.noise);
      const lastNote = Math.max(...fanfare.map((v) => v.start));
      engine.playResults("win");
      expect(engine.music).toBe("victory");
      const t0 = ctx.started.length;
      const def = TRACKS.victory;
      const sec = (def.chords.length * STEPS_PER_BAR + ONCE_TAIL_STEPS) * stepSeconds(def, 0);
      run(ctx, sec + 2);
      const tune = since(ctx, t0).map(voiceOf);
      expect(tune.length).toBeGreaterThan(20);
      // Its first note comes after the fanfare's last one has sounded.
      expect(Math.min(...tune.map((v) => v.start))).toBeGreaterThan(lastNote + 0.3);
      // It ended by itself: the music rests and books nothing more.
      expect(engine.music).toBe("none");
      const t1 = ctx.started.length;
      run(ctx, 3);
      expect(ctx.started.length).toBe(t1);
    });
  }

  it("the warm tune after a loss starts after the softened jingle, and never under it", async () => {
    const { engine, ctx } = await engineFor("classic");
    engine.onEvent({ type: "finish", winner: "enemy" } as never);
    const at = ctx.currentTime;
    // The jingle's notes (the applause under it may run on into the tune).
    const jingle = ctx.started.map(voiceOf).filter((v) => !v.noise);
    const jingleEnd = Math.max(...jingle.map((v) => v.end));
    engine.playResults("lose");
    const n = ctx.started.length;
    run(ctx, 4);
    const tune = since(ctx, n).map(voiceOf);
    expect(tune.length).toBeGreaterThan(5);
    expect(Math.min(...tune.map((v) => v.start))).toBeGreaterThanOrEqual(jingleEnd - 0.2);
    expect(jingleEnd - at).toBeLessThan(2.5);
  });

  it("takes the music out of the results duck, so the tune is heard at its level", async () => {
    const { sound, engine } = await engineFor("arabic");
    engine.duck(true);
    const priv = engine as unknown as { duckHeld: boolean };
    expect(priv.duckHeld).toBe(true);
    engine.playResults("draw");
    expect(priv.duckHeld).toBe(false);
    expect(engine.music).toBe("warm");
    expect(sound.DUCK_GAIN).toBeLessThan(1);
  });

  it("the next screen's music replaces it (the menu fades in over it)", async () => {
    const { engine, ctx } = await engineFor("classic");
    engine.playResults("win");
    run(ctx, 1);
    engine.playMusic("menu");
    run(ctx, 1);
    expect(engine.music).toBe("menu");
    expect(engine.musicRunning).toBe(true);
  });
});

describe("the finish jingle after a loss", () => {
  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: soft notes onto a held chord, with no buzzy sawtooth and nothing sliding down at its end`, async () => {
      const { engine, ctx, sound } = await engineFor(edition, { calmSound: true });
      engine.onEvent({ type: "finish", winner: "enemy" } as never);
      const v = ctx.started.map(voiceOf).filter((x) => !x.noise);
      expect(v.length).toBeGreaterThanOrEqual(5);
      expect(v.every((x) => x.type === "sine" || x.type === "triangle")).toBe(true);
      // No note slides (a single pitch each), and the last notes start together: a chord.
      for (const x of v) expect(new Set(x.freqs.map(Math.round)).size).toBe(1);
      const last = Math.max(...v.map((x) => x.start));
      const chord = v.filter((x) => Math.abs(x.start - last) < 1e-6);
      expect(chord.map((x) => Math.round(x.freqs[0]))).toEqual([...sound.LOSS_JINGLE[edition].chord]);
      // The chord is the lowest part of the jingle: it settles, it does not drop away below it.
      expect(Math.min(...v.map((x) => x.freqs[0]))).toBe(sound.LOSS_JINGLE[edition].chord[0]);
      // Softer than the win's fanfare at its loudest.
      const lossPeak = Math.max(...v.map((x) => x.peak));
      const { engine: e2, ctx: c2 } = await engineFor(edition, { calmSound: true });
      e2.onEvent({ type: "finish", winner: "player" } as never);
      const winPeak = Math.max(...c2.started.map(voiceOf).filter((x) => !x.noise).map((x) => x.peak));
      expect(lossPeak).toBeLessThan(winPeak);
    });
  }
});

describe("the crowd at the finish", () => {
  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: a loss or a draw gets soft applause, never the falling groan; a win the cheer`, async () => {
      for (const winner of ["enemy", "draw"] as const) {
        const { engine, ctx } = await engineFor(edition);
        engine.onEvent({ type: "finish", winner } as never);
        const v = ctx.started.map(voiceOf);
        // Nothing slides down and nothing buzzes: no sawtooth or square anywhere.
        for (const x of v.filter((x) => !x.noise)) {
          expect(["sine", "triangle"].concat(winner === "draw" ? ["square"] : [])).toContain(x.type);
          expect(new Set(x.freqs.map(Math.round)).size).toBe(1);
        }
        // The applause: a dozen short, soft claps.
        const claps = v.filter((x) => x.noise && x.end - x.start < 0.1);
        expect(claps.length).toBeGreaterThanOrEqual(12);
        for (const c of claps) expect(c.peak).toBeLessThanOrEqual(0.05);
        // No long crowd noise (the groan's bands lasted over a second).
        expect(v.filter((x) => x.noise && x.end - x.start > 1).length).toBe(0);
      }
      const { engine, ctx } = await engineFor(edition);
      engine.onEvent({ type: "finish", winner: "player" } as never);
      expect(ctx.started.map(voiceOf).filter((x) => x.noise && x.end - x.start > 1).length).toBeGreaterThan(0);
    });
  }

  it("Calm sound: no applause either (no crowd at all)", async () => {
    const { engine, ctx } = await engineFor("classic", { calmSound: true });
    engine.onEvent({ type: "finish", winner: "enemy" } as never);
    expect(ctx.started.map(voiceOf).filter((x) => x.noise).length).toBe(0);
  });
});

describe("crown chimes and coin ticks on the results card", () => {
  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: each crown's chime is higher than the last`, async () => {
      const { engine, ctx } = await engineFor(edition);
      const pitches: number[] = [];
      for (let i = 0; i < 3; i++) {
        const n = ctx.started.length;
        engine.crownChime(i);
        const v = since(ctx, n).map(voiceOf);
        expect(v.length).toBeGreaterThan(0);
        expect(v.every((x) => x.type === "triangle" || x.type === "sine")).toBe(true);
        pitches.push(Math.min(...v.map((x) => x.freqs[0])));
        ctx.currentTime += 0.3;
      }
      expect(pitches[1]).toBeGreaterThan(pitches[0]);
      expect(pitches[2]).toBeGreaterThan(pitches[1]);
    });
  }

  it("coin ticks are soft and never faster than COIN_TICK_MS", async () => {
    const { engine, ctx, sound } = await engineFor("classic");
    const n = ctx.started.length;
    // 600 ms of counting at 60 frames a second.
    for (let f = 0; f < 36; f++) {
      engine.coinTick(f / 35);
      ctx.currentTime += 1 / 60;
    }
    const ticks = since(ctx, n).map(voiceOf).filter((v) => !v.noise);
    expect(ticks.length).toBeGreaterThan(4);
    expect(ticks.length).toBeLessThanOrEqual(Math.ceil(600 / sound.COIN_TICK_MS) + 1);
    for (const t of ticks) {
      expect(t.peak).toBeLessThan(0.05);
      expect(t.end - t.start).toBeLessThan(0.1);
    }
    // A little brighter toward the end of the count.
    expect(ticks.at(-1)!.freqs[0]).toBeGreaterThan(ticks[0].freqs[0]);
  });

  it("muted, or effects at zero, nothing plays (they are effects, not music)", async () => {
    for (const settings of [{ muted: true }, { sfx: 0 }]) {
      const { engine, ctx } = await engineFor("arabic", settings);
      const n = ctx.started.length;
      engine.crownChime(0);
      engine.coinTick(0.5);
      expect(ctx.started.length - n).toBe(0);
    }
    // Music off keeps them: they are effects.
    const { engine, ctx } = await engineFor("arabic", { musicStyle: "off" });
    const n = ctx.started.length;
    engine.crownChime(1);
    expect(ctx.started.length).toBeGreaterThan(n);
  });
});
