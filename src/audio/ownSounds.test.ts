/**
 * Every spell and building sounds like itself (round 4, S57): each card's
 * cast, hit and death sound is its own, no card falls back to the Arrows
 * volley, buildings, side towers and the King each fall in their own way,
 * and ranged shots land with a soft, capped sound. Plus the level-up chime
 * (S35). The battle itself is only read here, never changed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Side } from "../game/arena";
import { createBattle, deployCard, type BattleEvent } from "../game/battle";
import { CARDS, getCard, type CardId } from "../game/cards";
import { tick } from "../game/sim";
import { FakeAudioContext, fingerprint, loudestMoment, voiceOf, type Voice } from "./fakeAudio.testkit";

type SoundModule = typeof import("./sound");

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

async function load(settings?: Record<string, unknown>): Promise<SoundModule> {
  vi.stubGlobal("localStorage", memoryStorage(settings ? { "cr-clone-settings": JSON.stringify(settings) } : {}));
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.resetModules();
  return import("./sound");
}

type Engine = InstanceType<SoundModule["SoundEngine"]>;

async function engineFor(edition: "classic" | "arabic" = "classic", settings?: Record<string, unknown>): Promise<{ sound: SoundModule; engine: Engine; ctx: FakeAudioContext }> {
  const sound = await load(settings);
  const engine = new sound.SoundEngine({ edition });
  engine.resume();
  const ctx = FakeAudioContext.last!;
  ctx.currentTime = 1;
  return { sound, engine, ctx };
}

/** The voices a batch of events starts (all heard in one moment, as one battle tick's events are). */
function hear(engine: Engine, ctx: FakeAudioContext, events: BattleEvent[], mySide: Side = "player"): Voice[] {
  ctx.currentTime += 2; // past every throttle and the last batch
  const before = ctx.started.length;
  for (const e of events) engine.onEvent(e, mySide);
  return ctx.started.slice(before).map(voiceOf);
}

const at = { x: 9, y: 20 };
const spell = (cardId: CardId, side: Side = "player"): BattleEvent => ({ type: "spell", side, cardId, ...at });
const deploy = (cardId: CardId, side: Side = "player"): BattleEvent => ({ type: "deploy", side, cardId, ...at });
const death = (kind: "troop" | "building" | "princess-tower" | "king-tower", cardId: CardId | null, side: Side = "enemy"): BattleEvent => ({
  type: "death",
  kind,
  cardId,
  side,
  ...at,
});

/** Voices in `all` that are not in `base` (by fingerprint), e.g. a cast sound without its deploy thump. */
function minus(all: Voice[], base: Voice[]): Voice[] {
  const left = base.map((v) => fingerprint([v], v.start));
  return all.filter((v) => {
    const i = left.indexOf(fingerprint([v], v.start));
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}

const SPELLS = (Object.keys(CARDS) as CardId[]).filter((id) => getCard(id).kind === "spell");

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeAudioContext.last = null;
});

describe("every card's cast sound is its own", () => {
  it("every spell has its own cue by id; only Arrows plays the Arrows volley", async () => {
    const { CAST_CUES, castCue } = await load();
    const table = CAST_CUES as Partial<Record<CardId, string>>;
    // The Mirror is the one spell without a cue: it is reported as the card it copies.
    expect(SPELLS.filter((id) => table[id] === undefined)).toEqual(["mirror"]);
    const cues = Object.values(CAST_CUES);
    expect(new Set(cues).size).toBe(cues.length);
    expect(Object.keys(CAST_CUES).filter((id) => castCue(id as CardId) === "arrows")).toEqual(["arrows"]);
    // A spell added later gets the soft generic swish, never the Arrows volley.
    expect(castCue("mirror")).toBe("spell");
  });

  it("the engine plays a different sound for every spell, in both editions", async () => {
    for (const edition of ["classic", "arabic"] as const) {
      const { engine, ctx } = await engineFor(edition);
      const prints = new Map<CardId, string>();
      for (const id of SPELLS) {
        if (id === "mirror") continue;
        const voices = hear(engine, ctx, [spell(id)]);
        expect(voices.length, `${edition} ${id}`).toBeGreaterThan(0);
        prints.set(id, fingerprint(voices, voices[0].start));
      }
      expect(new Set(prints.values()).size, edition).toBe(prints.size);
      const arrows = prints.get("arrows")!;
      for (const [id, p] of prints) if (id !== "arrows") expect(p, `${edition} ${id}`).not.toBe(arrows);
    }
  });

  it("Heal rises in warm notes, Tornado swirls, the Bone Barrel thunks and the slam thuds", async () => {
    const { engine, ctx } = await engineFor();
    const heal = hear(engine, ctx, [spell("heal")]).filter((v) => !v.noise && v.type === "sine");
    expect(heal.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < heal.length; i++) {
      expect(heal[i].start).toBeGreaterThan(heal[i - 1].start);
      expect(heal[i].freqs[0]).toBeGreaterThan(heal[i - 1].freqs[0]);
    }
    const tornado = hear(engine, ctx, [spell("tornado")]);
    const wind = tornado.find((v) => v.noise)!;
    // The wind's band swings up and down more than once.
    let turns = 0;
    for (let i = 2; i < wind.freqs.length; i++) if (Math.sign(wind.freqs[i] - wind.freqs[i - 1]) !== Math.sign(wind.freqs[i - 1] - wind.freqs[i - 2])) turns++;
    expect(turns).toBeGreaterThanOrEqual(3);
    // The barrel: a low wooden knock with no sawtooth or square buzz.
    const barrel = hear(engine, ctx, [spell("skeleton-barrel")]);
    expect(barrel.filter((v) => !v.noise).every((v) => v.type === "sine" || v.type === "triangle")).toBe(true);
    expect(Math.min(...barrel.filter((v) => !v.noise).map((v) => v.freqs[0]))).toBeLessThan(250);
    // The slam: a heavy thud that sinks below 50 Hz.
    const slam = hear(engine, ctx, [spell("mega-knight")]);
    expect(Math.min(...slam.filter((v) => !v.noise).flatMap((v) => v.freqs))).toBeLessThan(50);
  });

  it("the troops whose landing is a move of their own sound like themselves in a real battle", async () => {
    const { engine, ctx, sound } = await engineFor();
    for (const id of ["mega-knight", "electro-wizard"] as const) {
      const b = createBattle([id, "knight", "archers", "giant", "musketeer", "fireball", "arrows", "zap"]);
      b.player.elixir = { amount: 10 };
      expect(deployCard(b, "player", id, 9, 22)).toBe(true);
      const events = b.events.splice(0);
      expect(events.map((e) => e.type)).toEqual(["deploy", "spell"]);
      const all = hear(engine, ctx, events);
      const thump = hear(engine, ctx, [events[0]]);
      const own = hear(engine, ctx, [{ type: "spell", side: "enemy", cardId: id, x: 1, y: 1 }]);
      // What the landing adds on top of the deploy thump is the card's own cue,
      const added = minus(all, thump);
      const cue = sound.CAST_CUES[id];
      expect(cue).not.toBe("arrows");
      expect(cue).not.toBe("zap");
      expect(fingerprint(added, added[0].start), id).toBe(fingerprint(own, own[0].start));
      // ...never the Arrows volley or the Zap.
      for (const other of ["arrows", "zap"] as const) {
        const v = hear(engine, ctx, [spell(other)]);
        expect(fingerprint(added, added[0].start)).not.toBe(fingerprint(v, v[0].start));
      }
    }
  });

  it("a real Zap still zaps, even right after a Lightning Wizard somewhere else", async () => {
    const { engine, ctx } = await engineFor();
    const zap = hear(engine, ctx, [spell("zap")]);
    const after = hear(engine, ctx, [{ type: "deploy", side: "player", cardId: "electro-wizard", x: 3, y: 22 }, spell("zap")]);
    const thump = hear(engine, ctx, [{ type: "deploy", side: "player", cardId: "electro-wizard", x: 3, y: 22 }]);
    const added = minus(after, thump);
    expect(fingerprint(added, added[0].start)).toBe(fingerprint(zap, zap[0].start));
  });

  it("a mirrored play is reported as the card it copies, so it sounds like that card", () => {
    const b = createBattle(["heal", "mirror", "knight", "archers", "giant", "fireball", "arrows", "zap"]);
    b.player.elixir = { amount: 10 };
    expect(deployCard(b, "player", "heal", 9, 22)).toBe(true);
    expect(deployCard(b, "player", "mirror", 9, 22)).toBe(true);
    expect(b.events.filter((e) => e.type === "spell").map((e) => (e as { cardId: CardId }).cardId)).toEqual(["heal", "heal"]);
  });

  it("every troop with a voice of its own has a different one (the Little Steel Guard is not the Steel Guard)", async () => {
    const { engine, ctx } = await engineFor();
    const prints = new Map<CardId, string>();
    for (const id of Object.keys(CARDS) as CardId[]) {
      ctx.currentTime += 2;
      const before = ctx.started.length;
      (engine as unknown as { bark(id: CardId, vol: number): void }).bark(id, 1);
      const voices = ctx.started.slice(before).map(voiceOf);
      if (voices.length) prints.set(id, fingerprint(voices, voices[0].start));
    }
    expect(prints.has("mini-pekka")).toBe(true);
    expect(new Set(prints.values()).size).toBe(prints.size);
  });
});

describe("every fall sounds like what fell", () => {
  it("buildings crunch, side towers fall with a crown chime, the King falls in two steps", async () => {
    const { deathCue } = await load();
    expect(deathCue({ type: "death", kind: "building", cardId: "cannon", side: "enemy", x: 1, y: 1 })).toBe("crunch");
    expect(deathCue({ type: "death", kind: "building", cardId: "tombstone", side: "enemy", x: 1, y: 1 })).toBe("crunch");
    expect(deathCue({ type: "death", kind: "building", cardId: "elixir-collector", side: "enemy", x: 1, y: 1 })).toBe("crunch");
    expect(deathCue({ type: "death", kind: "princess-tower", cardId: null, side: "enemy", x: 1, y: 1 })).toBe("side-tower");
    expect(deathCue({ type: "death", kind: "king-tower", cardId: null, side: "enemy", x: 1, y: 1 })).toBe("king");
    expect(deathCue({ type: "death", kind: "troop", cardId: "balloon", side: "enemy", x: 1, y: 1 })).toBe("bomb");
    expect(deathCue({ type: "death", kind: "troop", cardId: "stone-golem", side: "enemy", x: 1, y: 1 })).toBe("crumble");
    expect(deathCue({ type: "death", kind: "troop", cardId: "skeletons", side: "enemy", x: 1, y: 1 })).toBe("troop-small");
    expect(deathCue({ type: "death", kind: "troop", cardId: "knight", side: "enemy", x: 1, y: 1 })).toBe("troop");
  });

  it("no two kinds of fall sound alike, and none is the old shared collapse", async () => {
    const { engine, ctx } = await engineFor();
    const falls = {
      building: hear(engine, ctx, [death("building", "cannon")]),
      side: hear(engine, ctx, [death("princess-tower", null)]),
      king: hear(engine, ctx, [death("king-tower", null)]),
      bomb: hear(engine, ctx, [death("troop", "balloon")]),
    };
    const prints = Object.values(falls).map((v) => fingerprint(v, v[0].start));
    expect(new Set(prints).size).toBe(prints.length);
    // The old collapse rumbled on a sawtooth; no fall buzzes now.
    for (const [name, v] of Object.entries(falls)) expect(v.some((x) => !x.noise && x.type === "sawtooth"), name).toBe(false);
    // The Balloon's bomb is its own, not the Fireball's.
    const fireball = hear(engine, ctx, [spell("fireball")]);
    expect(prints[3]).not.toBe(fingerprint(fireball, fireball[0].start));
    // A building's crunch is short; a tower's fall rings longer.
    const len = (v: Voice[]) => Math.max(...v.map((x) => x.end)) - Math.min(...v.map((x) => x.start));
    expect(len(falls.building)).toBeLessThan(0.45);
    expect(len(falls.side)).toBeGreaterThan(len(falls.building));
  });

  it("the side tower's crown chime rises when we take the crown and falls softly when we lose one", async () => {
    for (const edition of ["classic", "arabic"] as const) {
      const { engine, ctx } = await engineFor(edition);
      const bells = (side: Side) =>
        hear(engine, ctx, [death("princess-tower", null, side)], "player").filter((v) => !v.noise && v.type === "triangle");
      const taken = bells("enemy");
      const lost = bells("player");
      expect(taken).toHaveLength(2);
      expect(lost).toHaveLength(2);
      expect(taken[1].freqs[0]).toBeGreaterThan(taken[0].freqs[0]);
      expect(lost[1].freqs[0]).toBeLessThan(lost[0].freqs[0]);
      expect(lost[0].peak).toBeLessThan(taken[0].peak);
    }
  });

  it("the King's fall comes in two steps, timed by KING_FALL, and rings out by its length", async () => {
    const { engine, ctx, sound } = await engineFor();
    const v = hear(engine, ctx, [death("king-tower", null)]);
    const t0 = Math.min(...v.map((x) => x.start));
    const starts = [...new Set(v.map((x) => +(x.start - t0).toFixed(3)))].sort((a, b) => a - b);
    expect(starts[0]).toBe(0);
    expect(v.filter((x) => Math.abs(x.start - t0 - sound.KING_FALL.secondAt) < 1e-6).length).toBeGreaterThanOrEqual(2);
    // Nothing of the first step is still loud when the second lands.
    const second = t0 + sound.KING_FALL.secondAt;
    expect(v.filter((x) => x.start < second && x.end > second + 0.01)).toEqual([]);
    expect(Math.max(...v.map((x) => x.end)) - t0).toBeLessThanOrEqual(sound.KING_FALL.length);
    // A celebration can call it again on its own.
    const before = ctx.started.length;
    engine.kingFall();
    expect(ctx.started.length - before).toBe(v.length);
  });
});

describe("no new sound is louder than the old spells and falls (a guard; the real measurements are offline renders)", () => {
  it("each new cast and fall peaks no higher than the Fireball", async () => {
    const { engine, ctx } = await engineFor();
    const ceiling = loudestMoment(hear(engine, ctx, [spell("fireball")]));
    // The landing moves on their own, without the (unchanged) deploy thump.
    const landingMove = (id: CardId, ev: BattleEvent[]): Voice[] => minus(hear(engine, ctx, ev), hear(engine, ctx, [deploy(id)]));
    const news: Record<string, Voice[]> = {
      heal: hear(engine, ctx, [spell("heal")]),
      tornado: hear(engine, ctx, [spell("tornado")]),
      barrel: hear(engine, ctx, [spell("skeleton-barrel")]),
      slam: landingMove("mega-knight", [deploy("mega-knight"), spell("mega-knight")]),
      spark: landingMove("electro-wizard", [deploy("electro-wizard"), spell("zap")]),
      bomb: hear(engine, ctx, [death("troop", "balloon")]),
      crunch: hear(engine, ctx, [death("building", "cannon")]),
      side: hear(engine, ctx, [death("princess-tower", null)]),
      king: hear(engine, ctx, [death("king-tower", null)]),
    };
    for (const [name, voices] of Object.entries(news)) {
      expect(voices.length, name).toBeGreaterThan(0);
      expect(loudestMoment(voices), name).toBeLessThanOrEqual(ceiling);
    }
  });
});

describe("volume settings still apply to every new sound", () => {
  it("muted, or with sound effects or the master at zero, nothing new plays", async () => {
    for (const settings of [{ muted: true }, { sfx: 0 }, { master: 0 }]) {
      const { engine, ctx } = await engineFor("classic", settings);
      const v = hear(engine, ctx, [
        spell("heal"),
        spell("tornado"),
        spell("skeleton-barrel"),
        deploy("mega-knight"),
        spell("mega-knight"),
        death("building", "cannon"),
        death("princess-tower", null),
        death("king-tower", null),
        death("troop", "balloon"),
      ]);
      engine.onLanding({ x: 9, y: 20, family: "troop" });
      engine.levelUp();
      expect(v, JSON.stringify(settings)).toEqual([]);
      expect(ctx.started.length, JSON.stringify(settings)).toBe(0);
    }
  });
});

describe("ranged hits land with a soft, capped sound", () => {
  it("each family lands at most every LAND_GAP_MS, and no more than LAND_VOICES start in a quarter second", async () => {
    const { engine, ctx, sound } = await engineFor();
    const played = (family: "troop" | "tower"): boolean => {
      const n = ctx.started.length;
      engine.onLanding({ x: 9, y: 20, family }, "player");
      return ctx.started.length > n;
    };
    expect(played("troop")).toBe(true);
    expect(played("troop")).toBe(false); // the same moment: the gap
    expect(played("tower")).toBe(true); // the other family
    ctx.currentTime += sound.LAND_GAP_MS.troop / 1000 + 0.001;
    expect(played("troop")).toBe(false); // two already in this quarter second: the cap
    ctx.currentTime += sound.LAND_WINDOW_SEC;
    expect(played("troop")).toBe(true);
    // A huge fight: shots landing every 10 ms for 3 s, both families.
    ctx.currentTime += 1;
    const starts: number[] = [];
    for (let i = 0; i < 300; i++) {
      ctx.currentTime += 0.01;
      if (played(i % 2 ? "troop" : "tower")) starts.push(ctx.currentTime);
    }
    expect(starts.length).toBeGreaterThan(6);
    expect(starts.length).toBeLessThanOrEqual(Math.ceil(3 / sound.LAND_WINDOW_SEC) * sound.LAND_VOICES);
    for (let i = sound.LAND_VOICES; i < starts.length; i++) {
      expect(starts[i] - starts[i - sound.LAND_VOICES]).toBeGreaterThanOrEqual(sound.LAND_WINDOW_SEC - 1e-9);
    }
  });

  it("is short, soft and panned where it lands", async () => {
    const { engine, ctx, sound } = await engineFor();
    engine.onLanding({ x: 2, y: 20, family: "troop" }, "player");
    const v = ctx.started.map(voiceOf);
    expect(v).toHaveLength(1);
    expect(v[0].end - v[0].start).toBeLessThanOrEqual(sound.LAND_SEC + 0.06);
    // A sine or triangle "tok", never a buzz, panned toward where it landed.
    expect(["sine", "triangle"]).toContain(v[0].type);
    const gain = ctx.started[0].out[0] as unknown as { out: { pan?: { value: number } }[] };
    expect(gain.out[0].pan?.value).toBeLessThan(0);
  });
});

describe("finding the shots that land (landings.ts)", () => {
  type Proj = { id: number; targetId: number; x: number; y: number; speed: number; pierce: boolean; sourceKind: string };
  type Ent = { id: number; x: number; y: number; radius: number };
  /** One battle, changed in place frame by frame, as the game's is. */
  const battle = { time: 0, projectiles: [] as Proj[], entities: [] as Ent[] };
  const state = (time: number, projectiles: Proj[], entities: Ent[]) => Object.assign(battle, { time, projectiles, entities }) as never;
  const shot = (over: Partial<Proj> = {}): Proj => ({ id: 1, targetId: 9, x: 9, y: 10, speed: 9, pierce: false, sourceKind: "troop", ...over });
  const target: Ent = { id: 9, x: 9, y: 14, radius: 0.5 };

  it("a shot that reaches its target lands there; one whose target fell first stays silent", async () => {
    const { LandingWatch } = await import("./landings");
    const w = new LandingWatch();
    const s = state(1, [shot()], [target]);
    expect(w.update(s)).toEqual([]);
    // 0.4 s later the shot (4 tiles away at 9 tiles a second) has gone: it landed.
    expect(w.update(state(1.4, [], []))).toEqual([{ x: 9, y: 14, family: "troop" }]);
    // A shot whose target fell to something else while it was far away fizzles.
    const w2 = new LandingWatch();
    w2.update(state(2, [shot()], [target]));
    expect(w2.update(state(2.05, [], []))).toEqual([]);
  });

  it("towers' and buildings' shots are the tower family; line shots never land", async () => {
    const { LandingWatch } = await import("./landings");
    const w = new LandingWatch();
    w.update(state(1, [shot({ sourceKind: "princess-tower" }), shot({ id: 2, sourceKind: "building" }), shot({ id: 3, pierce: true })], [target]));
    const out = w.update(state(2, [], []));
    expect(out.map((l) => l.family)).toEqual(["tower", "tower"]);
  });

  it("a new battle starts fresh", async () => {
    const { LandingWatch } = await import("./landings");
    const w = new LandingWatch();
    w.update(state(1, [shot()], [target]));
    // The next match: a new battle object whose clock starts again.
    expect(w.update({ time: 5, projectiles: [], entities: [] } as never)).toEqual([]);
    w.update(state(3, [shot()], [target]));
    expect(w.update(state(0, [], []))).toEqual([]);
  });

  it("in a real battle, every tower shot that reaches its giant is heard landing", async () => {
    const { LandingWatch } = await import("./landings");
    const b = createBattle();
    b.enemy.elixir = { amount: 10 };
    expect(deployCard(b, "enemy", "giant", 3.5, 15)).toBe(true);
    const w = new LandingWatch();
    let shots = 0;
    let landed = 0;
    let inFlight = 0;
    for (let i = 0; i < 30 * 25; i++) {
      tick(b, 1 / 30);
      for (const e of b.events.splice(0)) if (e.type === "attack" && e.ranged && e.kind !== "troop") shots++;
      landed += w.update(b).length;
      inFlight = b.projectiles.filter((p) => p.sourceKind !== "troop").length;
      if (b.result) break;
    }
    expect(shots).toBeGreaterThan(5);
    // Every shot fired is heard landing, but those still in the air (or
    // fizzled on a giant that fell just before they arrived).
    expect(landed).toBeGreaterThanOrEqual(shots - inFlight - 2);
    expect(landed).toBeLessThanOrEqual(shots);
  });
});

describe("the level-up chime (S35)", () => {
  it("is three notes rising, over by LEVEL_UP_SEC, and not the coin chime", async () => {
    for (const edition of ["classic", "arabic"] as const) {
      const { engine, ctx, sound } = await engineFor(edition);
      engine.levelUp();
      const v = ctx.started.map(voiceOf);
      const notes = v.filter((x) => !x.noise && x.type === "triangle");
      expect(notes).toHaveLength(3);
      expect(notes[1].freqs[0]).toBeGreaterThan(notes[0].freqs[0]);
      expect(notes[2].freqs[0]).toBeGreaterThan(notes[1].freqs[0]);
      expect(notes[1].start).toBeGreaterThan(notes[0].start);
      const t0 = Math.min(...v.map((x) => x.start));
      expect(Math.max(...v.map((x) => x.end)) - t0).toBeLessThanOrEqual(sound.LEVEL_UP_SEC);
      ctx.currentTime += 2;
      const n = ctx.started.length;
      engine.claim();
      const coin = ctx.started.slice(n).map(voiceOf);
      expect(fingerprint(coin, coin[0].start)).not.toBe(fingerprint(v, t0));
    }
  });
});

describe("the audio wiring hears shots land", () => {
  it("the frame after a shot reaches its target plays one landing, from the local side's point of view", async () => {
    vi.stubGlobal("navigator", { vibrate: () => true });
    vi.stubGlobal("localStorage", undefined);
    vi.resetModules();
    const hooks = await import("../app/hooks");
    const sound = await import("./sound");
    await import("./wire");
    const engine = new sound.SoundEngine({ edition: "classic" });
    const heard: unknown[] = [];
    engine.onLanding = (l, side) => void heard.push([{ ...l }, side]);
    const b = {
      entities: [{ id: 9, side: "player", kind: "troop", hp: 100, x: 9, y: 20, radius: 0.5 }],
      projectiles: [{ id: 1, targetId: 9, x: 9, y: 17, speed: 9, pierce: false, sourceKind: "troop" }],
      time: 10,
      overtime: false,
      result: null,
    };
    hooks.emit("matchStart", { kind: "ladder", battle: b as never, mySide: "enemy", online: true, replay: false });
    const frame = () => hooks.emit("frame", { dt: 1 / 60, presentDt: 1 / 60, alpha: 1, phase: "playing", battle: b as never });
    frame();
    expect(heard).toEqual([]);
    b.projectiles = [];
    b.time = 10.4;
    frame();
    expect(heard).toEqual([[{ x: 9, y: 20, family: "troop" }, "enemy"]]);
    frame();
    expect(heard).toHaveLength(1);
  });
});
