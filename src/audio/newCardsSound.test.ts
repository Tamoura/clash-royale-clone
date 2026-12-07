import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BattleEvent } from "../game/battle";
import { attackCue, deathCue } from "./sound";

/**
 * Round 11's three new cards each sound like themselves (S44): a voice on
 * its play in each edition (the Lamp Keeper's foghorn hoot or the
 * astronomer's brass rings, the Toymaker's wind-up ratchet, the kite's
 * whistle or the falcon's cry), the Lamp Keeper's beam humming and the
 * Kite Flyer's swoop, and the little beetle's small fall.
 */
describe("round 11 sound cues", () => {
  const atk = (cardId: string, ranged = true): BattleEvent =>
    ({ type: "attack", kind: "troop", cardId, ranged, x: 9, y: 20, targetX: 9, targetY: 14 }) as BattleEvent;

  it("the Lamp Keeper's beam hums and the Kite Flyer's kite swoops; every other shot keeps its sound", () => {
    expect(attackCue(atk("lamp-keeper"))).toBe("beam");
    expect(attackCue(atk("kite-flyer"))).toBe("swoop");
    for (const id of ["musketeer", "archers", "magic-archer", "toymaker"]) expect(attackCue(atk(id)), id).toBeNull();
    expect(attackCue({ type: "attack", kind: "princess-tower", cardId: null, ranged: true, x: 3, y: 26, targetX: 3, targetY: 20 })).toBeNull();
  });

  it("the wind-up beetle falls with the small squeak", () => {
    expect(deathCue({ type: "death", kind: "troop", cardId: "wind-up-beetle", side: "player", x: 9, y: 20 })).toBe("troop-small");
    expect(deathCue({ type: "death", kind: "troop", cardId: "toymaker", side: "player", x: 9, y: 20 })).toBe("troop");
  });
});

// ---- The engine really synthesizes them (a recording Web Audio stand-in) ----

class Param {
  value = 0;
  setValueAtTime() {
    return this;
  }
  linearRampToValueAtTime() {
    return this;
  }
  exponentialRampToValueAtTime() {
    return this;
  }
  setTargetAtTime() {
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}
class Node {
  connect<T>(n: T): T {
    return n;
  }
  disconnect() {}
}
class Ctx {
  static last: Ctx | null = null;
  currentTime = 0;
  state = "running";
  sampleRate = 4000;
  destination = new Node();
  sources = 0;
  constructor() {
    Ctx.last = this;
  }
  private src() {
    this.sources++;
    return Object.assign(new Node(), { type: "sine", frequency: new Param(), detune: new Param(), buffer: null, start() {}, stop() {} });
  }
  createOscillator() {
    return this.src();
  }
  createBufferSource() {
    return this.src();
  }
  createGain() {
    return Object.assign(new Node(), { gain: new Param() });
  }
  createBiquadFilter() {
    return Object.assign(new Node(), { type: "lowpass", frequency: new Param(), Q: new Param() });
  }
  createDelay() {
    return Object.assign(new Node(), { delayTime: new Param() });
  }
  createStereoPanner() {
    return Object.assign(new Node(), { pan: new Param() });
  }
  createDynamicsCompressor() {
    return Object.assign(new Node(), { threshold: new Param(), knee: new Param(), ratio: new Param(), attack: new Param(), release: new Param() });
  }
  createBuffer(_c: number, length: number, rate: number) {
    const data = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => data };
  }
  resume() {
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
  addEventListener() {}
}

describe("round 11 sounds play", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", undefined);
    vi.stubGlobal("AudioContext", Ctx);
    vi.resetModules();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  for (const edition of ["classic", "arabic"] as const) {
    it(`each new card's voice, the beam and the swoop start voices (${edition})`, async () => {
      const { SoundEngine } = await import("./sound");
      const engine = new SoundEngine({ edition });
      engine.resume();
      const ctx = Ctx.last!;
      const events: BattleEvent[] = [
        { type: "deploy", side: "player", cardId: "lamp-keeper", x: 9, y: 24 },
        { type: "deploy", side: "player", cardId: "toymaker", x: 9, y: 24 },
        { type: "deploy", side: "player", cardId: "kite-flyer", x: 9, y: 24 },
        { type: "attack", kind: "troop", cardId: "lamp-keeper", ranged: true, x: 9, y: 22, targetX: 9, targetY: 16 },
        { type: "attack", kind: "troop", cardId: "kite-flyer", ranged: true, x: 9, y: 22, targetX: 9, targetY: 16 },
      ];
      for (const e of events) {
        const before = ctx.sources;
        ctx.currentTime += 1; // past every throttle
        engine.onEvent(e, "player");
        expect(ctx.sources - before, `${e.type} ${"cardId" in e ? e.cardId : ""}`).toBeGreaterThanOrEqual(2);
      }
    });
  }
});
