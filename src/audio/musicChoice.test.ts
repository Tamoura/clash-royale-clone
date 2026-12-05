/**
 * Settings > Sound > Music: Full, Rhythm only or Off, and Calm sound (S59).
 * Rhythm only plays just the drum parts of the menu and battle music (no
 * melody, no horns, no drone), lifted to stay about as loud; Off plays no
 * music; sound effects stay on in every choice. Calm sound plays softer,
 * duller effects, never a crowd roar, and gentle drums. The Classic menu
 * tune got a light drum line, so Rhythm only is not silent there.
 *
 * The results tunes (S16, "victory" and "warm") are music too: every rule
 * here applies to them exactly as to the menu theme.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CALM, KEEP_LEVEL, KEEP_OFFBEAT, RHYTHM_LIFT, STEPS_PER_BAR, TRACKS, compileTrack, parseLine, styleParts, tokens, type MusicStyle, type TrackId } from "./music";
import { FakeAudioContext, voiceOf, type FakeFilter, type FakeGain } from "./fakeAudio.testkit";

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
  const prefs = await import("../ui/prefs");
  const sound = await import("./sound");
  const engine = new sound.SoundEngine({ edition });
  engine.resume();
  const ctx = FakeAudioContext.last!;
  return { sound, prefs, engine, ctx };
}

type Accent = { level: number; tune: number; slap: number };
interface Priv {
  deck: unknown;
  sfxBus: FakeGain;
  sfxTone: FakeFilter;
  playStep: (d: unknown, s: number, t: number) => void;
  drum: (k: string, t: number, out: unknown, level: number, sec: number, a?: Accent) => void;
  voice: (id: string, f: number, t: number, dur: number, level: number, out: unknown) => void;
  hat: (t: number, accent: number, out: unknown) => void;
  keeper: (t: number, level: number, out: unknown) => void;
}

/** Play a whole loop of `track` through the engine's own step player, logging what it books. */
async function loop(edition: "classic" | "arabic", track: TrackId, settings: Record<string, unknown>, level: 0 | 1 | 2 = 0, hushed = false) {
  const { engine } = await engineFor(edition, settings);
  engine.setIntensity(level);
  engine.setHushed(hushed);
  engine.playMusic(track);
  const priv = engine as unknown as Priv;
  const strokes: { k: string; level: number; a?: Accent }[] = [];
  const voices: string[] = [];
  const hats: number[] = [];
  const keeps: number[] = [];
  const drum = priv.drum.bind(engine);
  vi.spyOn(priv, "drum").mockImplementation((k, t, out, lv, sec, a) => {
    strokes.push({ k, level: lv, a });
    drum(k, t, out, lv, sec, a);
  });
  vi.spyOn(priv, "voice").mockImplementation((id) => void voices.push(id));
  vi.spyOn(priv, "hat").mockImplementation((_t, accent) => void hats.push(accent));
  vi.spyOn(priv, "keeper").mockImplementation((_t, level) => void keeps.push(level));
  const length = compileTrack(TRACKS[track], edition).length;
  for (let step = 0; step < length; step++) priv.playStep(priv.deck, step, 1 + step * 0.25);
  return { strokes, voices, hats, keeps };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeAudioContext.last = null;
});

describe("the Music choice: what each plays", () => {
  it("Full plays the tune and its drums, Rhythm only the drums alone, Off nothing", () => {
    expect(styleParts("full")).toEqual({ tune: true, drums: true });
    expect(styleParts("rhythm")).toEqual({ tune: false, drums: true });
    expect(styleParts("off")).toEqual({ tune: false, drums: false });
  });

  it("the Classic menu tune has a light drum line of its own, filling its loop (so Rhythm only is never silent there)", () => {
    const def = TRACKS.menu;
    const line = def.drums.classic;
    expect(parseLine(line).steps).toBe(def.chords.length * STEPS_PER_BAR);
    const c = compileTrack(def, "classic");
    const letters = new Set(c.steps.map((s) => s.drum?.toUpperCase()).filter(Boolean));
    expect(letters).toEqual(new Set(["K", "P"]));
    // A stroke on every bar's downbeat, and light: full strokes on under a
    // third of the steps, the rest soft ghost taps of the shaker.
    for (let bar = 0; bar < def.chords.length; bar++) expect(c.steps[bar * STEPS_PER_BAR].drum).toBe("K");
    const full = c.steps.filter((s) => s.drum && s.drum === s.drum.toUpperCase()).length;
    expect(full).toBeLessThan(c.length / 3);
    expect(c.steps.filter((s) => s.drum === "p").length).toBeGreaterThan(full);
    // The Golden Age menu keeps its darbuka.
    const g = compileTrack(def, "arabic");
    expect(new Set(g.steps.map((s) => s.drum?.toUpperCase()).filter(Boolean))).toEqual(new Set(["D", "T"]));
  });

  for (const edition of ["classic", "arabic"] as const) {
    for (const track of ["menu", "battle", "victory", "warm"] as const) {
      it(`${edition} ${track}: Rhythm only books every drum stroke of Full and no tune, lifted to keep the loudness`, async () => {
        for (const level of track === "battle" ? ([0, 1, 2] as const) : ([0] as const)) {
          const full = await loop(edition, track, {}, level);
          const rhythm = await loop(edition, track, { musicStyle: "rhythm" }, level);
          expect(full.voices.length, `${level}`).toBeGreaterThan(0);
          expect(rhythm.voices, `${level}`).toEqual([]);
          expect(rhythm.strokes.map((s) => s.k)).toEqual(full.strokes.map((s) => s.k));
          expect(rhythm.strokes.length).toBeGreaterThan(0);
          rhythm.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(full.strokes[i].level * RHYTHM_LIFT[track], 9));
          // The hats or riq jingles of Full, lifted; the menu's Rhythm only adds its soft time-keeper
          // on every beat (Full has none there), at KEEP_LEVEL of the lifted drums.
          const keeps = compileTrack(TRACKS[track], edition).steps.filter((st) => st.keep).length;
          expect(keeps).toBe(tokens(TRACKS[track].keep ?? "").filter((t) => t !== ".").length);
          if (track === "menu") expect(keeps).toBe(TRACKS.menu.chords.length * 6);
          if (track === "battle") expect(keeps).toBe(0);
          expect(rhythm.hats.length).toBe(full.hats.length);
          rhythm.hats.forEach((h, i) => expect(h).toBeCloseTo(full.hats[i] * RHYTHM_LIFT[track], 9));
          expect(full.keeps).toEqual([]);
          expect(rhythm.keeps.length).toBe(keeps);
          for (const k of rhythm.keeps) {
            expect([KEEP_LEVEL * RHYTHM_LIFT[track], KEEP_LEVEL * KEEP_OFFBEAT * RHYTHM_LIFT[track]].some((v) => Math.abs(v - k) < 1e-9)).toBe(true);
          }
        }
      });
    }
  }

  it("Rhythm only keeps a steady pulse in the menu: never a gap longer than one beat (the drum alone left 1.16 s gaps)", () => {
    for (const edition of ["classic", "arabic"] as const) {
      const c = compileTrack(TRACKS.menu, edition);
      const sounding = c.steps.map((st, i) => (st.drum || st.keep ? i : -1)).filter((i) => i >= 0);
      let longest = 0;
      sounding.forEach((at, k) => {
        const next = k + 1 < sounding.length ? sounding[k + 1] : sounding[0] + c.length;
        longest = Math.max(longest, next - at);
      });
      expect(longest, edition).toBeLessThanOrEqual(2); // two eighth-note steps: one beat
      // Full never plays the time-keeper: its tune keeps the time.
      expect(TRACKS.battle.keep).toBeUndefined();
    }
  });

  it("the results tunes keep a steady pulse under Rhythm only until their last bar", () => {
    for (const edition of ["classic", "arabic"] as const) {
      for (const track of ["victory", "warm"] as const) {
        const c = compileTrack(TRACKS[track], edition);
        // Up to the last bar (the held ending), a drum stroke, a hat or the time-keeper at least every beat.
        const body = c.length - STEPS_PER_BAR;
        const sounding = c.steps.slice(0, body + 1).map((st, i) => (st.drum || st.keep || st.hat ? i : -1)).filter((i) => i >= 0);
        expect(sounding[0], `${edition} ${track}`).toBe(0);
        for (let k = 1; k < sounding.length; k++) expect(sounding[k] - sounding[k - 1], `${edition} ${track}`).toBeLessThanOrEqual(2);
        // The last bar opens on a drum stroke, so Rhythm only lands with the tune.
        expect(c.steps[body].drum, `${edition} ${track}`).toBeTruthy();
      }
    }
  });

  it("Off books nothing, but the music keeps its time (switching back picks up where it is)", async () => {
    for (const edition of ["classic", "arabic"] as const) {
      const off = await loop(edition, "battle", { musicStyle: "off" }, 1);
      expect(off).toEqual({ strokes: [], voices: [], hats: [], keeps: [] });
      for (const track of ["victory", "warm"] as const) {
        expect(await loop(edition, track, { musicStyle: "off" }), track).toEqual({ strokes: [], voices: [], hats: [], keeps: [] });
      }
    }
    const { engine, prefs } = await engineFor("classic", { musicStyle: "off" });
    engine.playMusic("menu");
    for (let i = 0; i < 400; i++) {
      FakeAudioContext.last!.currentTime += 0.005;
      vi.advanceTimersByTime(5);
    }
    expect(engine.notesScheduled + engine.drumHits).toBe(0);
    expect(engine.musicRunning).toBe(true);
    prefs.setPrefs({ musicStyle: "full" as MusicStyle });
    for (let i = 0; i < 400; i++) {
      FakeAudioContext.last!.currentTime += 0.005;
      vi.advanceTimersByTime(5);
    }
    expect(engine.notesScheduled).toBeGreaterThan(0);
  });

  it("a held clock's drone bed waits in silence under Rhythm only", async () => {
    const rhythm = await loop("arabic", "battle", { musicStyle: "rhythm" }, 0, true);
    expect(rhythm).toEqual({ strokes: [], voices: [], hats: [], keeps: [] });
    const full = await loop("arabic", "battle", {}, 0, true);
    expect(full.voices.length).toBeGreaterThan(0);
  });

  it("sound effects stay on in every Music choice", async () => {
    for (const musicStyle of ["full", "rhythm", "off"] as const) {
      const { engine, ctx } = await engineFor("classic", { musicStyle });
      ctx.currentTime = 2;
      const before = ctx.started.length;
      engine.onEvent({ type: "deploy", side: "player", cardId: "knight", x: 9, y: 20 } as never);
      engine.emotePop("wave");
      expect(ctx.started.length - before, musicStyle).toBeGreaterThan(2);
    }
  });
});

describe("Calm sound", () => {
  it("plays the effects softer and duller, and the setting follows live", async () => {
    const { engine, prefs, sound } = await engineFor("classic");
    const priv = engine as unknown as Priv;
    const loud = priv.sfxBus.gain.value;
    expect(priv.sfxTone.type).toBe("lowpass");
    expect(priv.sfxTone.frequency.value).toBe(20000);
    prefs.setPrefs({ calmSound: true });
    expect(priv.sfxBus.gain.value).toBeCloseTo(loud * CALM.sfx);
    expect(priv.sfxTone.frequency.value).toBe(CALM.sfxCutoff);
    expect(sound.busGains({ master: 1, music: 1, sfx: 1, muted: false, calmSound: true }).sfx).toBeCloseTo(sound.busGains({ master: 1, music: 1, sfx: 1, muted: false }).sfx * CALM.sfx);
    // The effects go through it: the sfx bus feeds the low-pass, which feeds the master.
    expect(priv.sfxBus.out).toContain(priv.sfxTone);
    prefs.setPrefs({ calmSound: false });
    expect(priv.sfxTone.frequency.value).toBe(20000);
  });

  it("never roars: a crown and a win play their notes, without the crowd", async () => {
    const crowdNoise = async (calmSound: boolean) => {
      const { engine, ctx } = await engineFor("classic", { calmSound });
      ctx.currentTime = 2;
      const before = ctx.started.length;
      engine.onEvent({ type: "crown", winner: "player", x: 9, y: 20 } as never);
      engine.onEvent({ type: "finish", winner: "player" } as never);
      const voices = ctx.started.slice(before).map(voiceOf);
      return { all: voices.length, crowd: voices.filter((v) => v.noise && v.type === "bandpass" && v.end - v.start > 1).length };
    };
    const normal = await crowdNoise(false);
    const calm = await crowdNoise(true);
    expect(normal.crowd).toBeGreaterThan(0);
    expect(calm.crowd).toBe(0);
    expect(calm.all).toBeGreaterThan(0); // the fanfare and the jingle still play
  });

  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: gentle drums: softer, the downbeat no harder, and overtime no busier or harder`, async () => {
      const full = await loop(edition, "battle", {}, 2);
      const calm = await loop(edition, "battle", { calmSound: true }, 2);
      // No rolls or ghost strokes: exactly the groove and the answering drums of double elixir.
      const dbl = await loop(edition, "battle", {}, 1);
      expect(calm.strokes.map((s) => s.k)).toEqual(dbl.strokes.map((s) => s.k));
      expect(full.strokes.length).toBeGreaterThan(calm.strokes.length);
      // Softer than double elixir's strokes, by CALM.drums, and never a harder slap.
      calm.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(dbl.strokes[i].level * CALM.drums, 9));
      for (const s of calm.strokes) expect(s.a!.slap).toBe(1);
      // The tune is the same.
      expect(calm.voices).toEqual(full.voices);
    });
  }

  it("gentle in the menu too, and with Rhythm only", async () => {
    const full = await loop("classic", "menu", {});
    const calm = await loop("classic", "menu", { calmSound: true });
    const both = await loop("classic", "menu", { calmSound: true, musicStyle: "rhythm" });
    calm.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(full.strokes[i].level * CALM.drums, 9));
    both.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(full.strokes[i].level * CALM.drums * RHYTHM_LIFT.menu, 9));
    expect(both.voices).toEqual([]);
  });

  for (const edition of ["classic", "arabic"] as const) {
    it(`${edition}: the results tunes are gentle too, alone and with Rhythm only, and keep their tune`, async () => {
      for (const track of ["victory", "warm"] as const) {
        const full = await loop(edition, track, {});
        const calm = await loop(edition, track, { calmSound: true });
        const both = await loop(edition, track, { calmSound: true, musicStyle: "rhythm" });
        expect(calm.strokes.map((s) => s.k)).toEqual(full.strokes.map((s) => s.k));
        calm.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(full.strokes[i].level * CALM.drums, 9));
        calm.hats.forEach((h, i) => expect(h).toBeCloseTo(full.hats[i] * CALM.drums, 9));
        both.strokes.forEach((s, i) => expect(s.level).toBeCloseTo(full.strokes[i].level * CALM.drums * RHYTHM_LIFT[track], 9));
        expect(calm.voices).toEqual(full.voices);
        expect(both.voices).toEqual([]);
        // No accents and no harder downbeat: like the menu, never like War Drums.
        for (const s of full.strokes) expect(s.a ?? { slap: 1 }).toMatchObject({ slap: 1 });
      }
    });
  }
});
