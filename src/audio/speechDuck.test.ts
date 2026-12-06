/**
 * Read-aloud lowers the music while the tablet's voice reads (S53): the
 * duck sits SPEECH_DUCK_DB down, a results hold or a sting never brings
 * the music up over the voice, the music comes back when the voice stops,
 * Calm sound fades more gently, and nothing starts or changes the music
 * itself (Music Off stays silent).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext, type FakeParam } from "./fakeAudio.testkit";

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

async function engineFor(settings: Record<string, unknown> = {}) {
  vi.stubGlobal("localStorage", memoryStorage({ "cr-clone-settings": JSON.stringify({ v: 1, ...settings }) }));
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.resetModules();
  const sound = await import("./sound");
  const engine = new sound.SoundEngine({ edition: "classic" });
  engine.resume();
  const duck = (engine as unknown as { duckGain: { gain: FakeParam } }).duckGain.gain;
  const bus = (engine as unknown as { musicBus: { gain: FakeParam } }).musicBus.gain;
  return { sound, engine, duck, bus };
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeAudioContext.last = null;
});

describe("the music under the voice", () => {
  it("rests 14 dB down while the voice reads, and comes back after", async () => {
    const { sound, engine, duck } = await engineFor();
    expect(20 * Math.log10(sound.SPEECH_DUCK_GAIN)).toBeCloseTo(-14, 5);
    engine.speechDuck(true);
    expect(engine.speechDucked).toBe(true);
    expect(duck.value).toBeCloseTo(sound.SPEECH_DUCK_GAIN, 5);
    engine.speechDuck(false);
    expect(duck.value).toBe(1);
  });

  it("a results hold or a sting never brings the music up over the voice", async () => {
    const { sound, engine, duck } = await engineFor();
    engine.speechDuck(true);
    engine.duck(true);
    expect(duck.value).toBeCloseTo(Math.min(sound.DUCK_GAIN, sound.SPEECH_DUCK_GAIN), 5);
    engine.duck(false);
    expect(duck.value).toBeCloseTo(sound.SPEECH_DUCK_GAIN, 5);
    // A sting (a new card) dips and comes back to the voice's level, not to full.
    (engine as unknown as { duckFor(s: number): void }).duckFor(0.5);
    expect(duck.events.at(-1)!.v).toBeCloseTo(sound.SPEECH_DUCK_GAIN, 5);
    // The voice stops while a results hold is on: the hold stays.
    engine.duck(true);
    engine.speechDuck(false);
    expect(duck.value).toBeCloseTo(sound.DUCK_GAIN, 5);
  });

  it("Calm sound fades it more gently", async () => {
    const { sound, engine, duck } = await engineFor({ calmSound: true });
    // The fake param keeps no time constant: listen for the third argument the engine passes.
    const consts: number[] = [];
    const real = duck.setTargetAtTime.bind(duck);
    (duck as unknown as { setTargetAtTime: (v: number, t: number, c: number) => FakeParam }).setTargetAtTime = (v, t, c) => {
      consts.push(c);
      return real(v, t);
    };
    engine.speechDuck(true, true);
    expect(consts.at(-1)).toBeCloseTo(sound.SPEECH_DUCK_CALM_SEC / 3, 5);
    engine.speechDuck(false, false);
    expect(consts.at(-1)).toBeCloseTo(sound.SPEECH_DUCK_SEC / 3, 5);
  });

  it("never starts, stops or turns up the music itself", async () => {
    const { engine, bus } = await engineFor({ musicStyle: "off", music: 0.3 });
    const level = bus.value;
    engine.speechDuck(true);
    engine.speechDuck(false);
    expect(engine.music).toBe("none");
    expect(bus.value).toBe(level);
  });
});
