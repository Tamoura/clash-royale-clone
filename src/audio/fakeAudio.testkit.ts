/**
 * A recording Web Audio stand-in for sound tests (vitest runs in node).
 * Every source the engine starts is kept with its wave, its pitch moves,
 * its envelope's peak, when it starts and ends, and (for noise) the filter
 * it runs through, so a test can tell one sound from another and check
 * levels without hearing anything. Only tests import it.
 */

export class FakeParam {
  value: number;
  events: { kind: string; v: number; t: number }[] = [];
  constructor(v = 0) {
    this.value = v;
  }
  private log(kind: string, v: number, t: number): this {
    this.value = v;
    this.events.push({ kind, v, t });
    return this;
  }
  setValueAtTime(v: number, t: number) {
    return this.log("set", v, t);
  }
  linearRampToValueAtTime(v: number, t: number) {
    return this.log("linear", v, t);
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    return this.log("exp", v, t);
  }
  setTargetAtTime(v: number, t: number) {
    return this.log("target", v, t);
  }
  cancelScheduledValues() {
    return this;
  }
}

export class FakeNode {
  out: FakeNode[] = [];
  kind = "node";
  connect<T extends FakeNode>(n: T): T {
    this.out.push(n);
    return n;
  }
  disconnect() {
    this.out = [];
  }
}

export interface FakeGain extends FakeNode {
  gain: FakeParam;
}
export interface FakeFilter extends FakeNode {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;
}

export class FakeSource extends FakeNode {
  type = "sine";
  frequency = new FakeParam(440);
  detune = new FakeParam(0);
  buffer: unknown = null;
  startedAt = -1;
  endsAt = Infinity;
  constructor(private ctx: FakeAudioContext) {
    super();
  }
  start(t = 0, _offset = 0, span?: number) {
    this.startedAt = t;
    if (span !== undefined) this.endsAt = t + span;
    this.ctx.started.push(this);
  }
  stop(t?: number) {
    if (t !== undefined) this.endsAt = t;
  }
  setPeriodicWave() {
    this.type = "custom";
  }
}

export class FakeAudioContext {
  static last: FakeAudioContext | null = null;
  currentTime = 0;
  state: "running" | "suspended" = "running";
  sampleRate = 4000;
  destination = new FakeNode();
  started: FakeSource[] = [];
  /** Every node made (create* calls). */
  created = 0;
  constructor() {
    FakeAudioContext.last = this;
  }
  private made<T>(n: T): T {
    this.created++;
    return n;
  }
  createGain() {
    return this.made(Object.assign(new FakeNode(), { kind: "gain", gain: new FakeParam(1) }));
  }
  createOscillator() {
    return this.made(new FakeSource(this));
  }
  createBufferSource() {
    return this.made(new FakeSource(this));
  }
  createBiquadFilter() {
    return this.made(Object.assign(new FakeNode(), { kind: "filter", type: "lowpass", frequency: new FakeParam(350), Q: new FakeParam(1) }));
  }
  createDelay() {
    return this.made(Object.assign(new FakeNode(), { delayTime: new FakeParam(0) }));
  }
  createStereoPanner() {
    return this.made(Object.assign(new FakeNode(), { kind: "panner", pan: new FakeParam(0) }));
  }
  createDynamicsCompressor() {
    const p = () => new FakeParam(0);
    return this.made(Object.assign(new FakeNode(), { threshold: p(), knee: p(), ratio: p(), attack: p(), release: p() }));
  }
  createBuffer(_ch: number, length: number, rate: number) {
    const data = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => data };
  }
  createPeriodicWave() {
    return {};
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
  addEventListener() {}
}

/** What one started source is: its wave (or the noise's filter), pitches, level, start and end. */
export interface Voice {
  noise: boolean;
  /** Oscillator wave, or the noise's filter type. */
  type: string;
  /** Oscillator pitch moves, or the noise filter's centre moves (Hz). */
  freqs: number[];
  /** The loudest point of its envelope (the gain right after it). */
  peak: number;
  start: number;
  end: number;
}

export function voiceOf(src: FakeSource): Voice {
  const noise = src.buffer !== null;
  const first = src.out[0];
  const filter = noise && first && (first as FakeNode).kind === "filter" ? (first as FakeFilter) : null;
  // The envelope: the first gain on the way out (through the filter, for noise).
  let node: FakeNode | undefined = filter ?? src;
  let gain: FakeGain | null = null;
  for (let i = 0; i < 3 && node; i++) {
    const next: FakeNode | undefined = node.out[0];
    if (next && next.kind === "gain") {
      gain = next as FakeGain;
      break;
    }
    node = next;
  }
  const peak = gain ? Math.max(0, ...gain.gain.events.map((e) => e.v)) : 0;
  const freqs = noise ? (filter ? [filter.frequency.value, ...filter.frequency.events.map((e) => e.v)] : []) : src.frequency.events.map((e) => e.v);
  return { noise, type: noise ? (filter?.type ?? "none") : src.type, freqs: freqs.length ? freqs : [src.frequency.value], peak, start: src.startedAt, end: src.endsAt };
}

/** A sound's fingerprint: each voice's kind, pitch path and level, in order of start. */
export function fingerprint(voices: readonly Voice[], t0 = 0): string {
  return voices
    .map((v) => `${v.noise ? "noise" : "osc"}:${v.type}:${v.freqs.map((f) => Math.round(f)).join(">")}:${v.peak.toFixed(3)}@${(v.start - t0).toFixed(3)}`)
    .join(" | ");
}

/**
 * A rough guard for "how loud at its loudest": the largest sum of envelope
 * peaks of the voices sounding at any one voice's start. It ignores the
 * filters, so it is only for comparing the engine's own sounds with each
 * other; the real measurements are offline renders.
 */
export function loudestMoment(voices: readonly Voice[]): number {
  let best = 0;
  for (const v of voices) {
    let sum = 0;
    for (const o of voices) if (o.start <= v.start && o.end > v.start) sum += o.peak;
    best = Math.max(best, sum);
  }
  return best;
}
