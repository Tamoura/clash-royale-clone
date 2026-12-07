/**
 * Round 11 (S44) put together: the four tracks' changes meet here. The new
 * cards in the places children play them (a twisted battle, the trail's
 * fort, Four Banners, Family turns, Team up), each one kept for Watch again
 * and played back exactly, and the head start, the twists and Team up kept
 * apart where they must be: a team game never carries a head start, and the
 * computer playing for two friends is never shown as one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, RIVER_Y } from "../game/arena";
import { applySetup } from "../game/setup";
import { checkDeploy, createBattle, deployCard, effectiveCard, seatState, type BattleState, type Seat } from "../game/battle";
import { createBot, tickBot } from "../game/bot";
import { setCardOverrides, type CardId } from "../game/cards";
import { seededRng } from "../game/pilot";
import { raiseShield } from "../game/shield";
import { tick } from "../game/sim";
import { createTeamBattle } from "../game/team";
import { trailBattle } from "../content/adventure";
import { foeProfile, foesFor } from "../content/bannerFoes";
import { stateChecksum } from "../net/checksum";
import { HOST, MODE, MemRelay, pair } from "../net/memRelay.testkit";
import { OnlineSession } from "../net/session";
import { cleanStartMsg } from "../net/validate";
import { hasHeadStart, twistStart, twistView } from "../ui/twistHud";
import { STARTER_LOADOUT, TrailRun, trailSetup } from "./adventureRun";
import { tierProfile } from "./difficulty";
import { trailTapeSetup } from "./kindTapes";
import { battleFromSetup, playTape, runToEnd, SHIELD_MOVE, soloRun, TapeRecorder, type SoloRun, type Tape, type TapeSetup } from "./tape";
import { familyStart, HEAD_STARTS } from "./twists";

const NEW_CARDS: readonly CardId[] = ["lamp-keeper", "toymaker", "kite-flyer"];
/** A child's deck with all three new cards. */
const KID_DECK: CardId[] = ["lamp-keeper", "toymaker", "kite-flyer", "knight", "archers", "giant", "fireball", "arrows"];
/** A computer's deck with all three, and flyers for the Kite Flyer to look up at. */
const FOE_DECK: CardId[] = ["kite-flyer", "lamp-keeper", "toymaker", "minions", "baby-dragon", "musketeer", "zap", "valkyrie"];

/** A stand-in for the child: an affordable card on a legal tile every 2 to 3.5 s, from `seat`'s own hand. */
function kid(seed: number, seat: Seat = 0): (r: SoloRun) => void {
  const rng = seededRng(seed);
  let wait = 45;
  return (r) => {
    const b = r.battle;
    if (b.result || --wait > 0) return;
    wait = 60 + Math.floor(rng() * 45);
    const me = seatState(b, "player", seat)!;
    const ready = me.hand.cards.filter((id) => {
      const eff = effectiveCard(b, "player", id, seat);
      return eff !== null && eff.cost <= me.elixir.amount;
    });
    if (ready.length === 0) return;
    const id = ready[Math.floor(rng() * ready.length)];
    const spell = effectiveCard(b, "player", id, seat)!.card.kind === "spell";
    for (let tries = 0; tries < 8; tries++) {
      const x = 0.5 + rng() * (ARENA_WIDTH - 1);
      const y = spell ? 0.5 + rng() * (ARENA_HEIGHT - 1) : ARENA_HEIGHT - (1.5 + rng() * (RIVER_Y - 3));
      if (checkDeploy(b, "player", id, x, y, seat) !== "ok") continue;
      if (deployCard(b, "player", id, x, y, seat)) r.rec?.deploy(r.steps, "player", id, x, y);
      return;
    }
  };
}

const playedCards = (tape: Tape): Set<string> => new Set(tape.moves.map((m) => m[2]));

afterEach(() => setCardOverrides(null));

describe("round 11's new cards on Watch again", () => {
  it("a Rookie Big Finish battle with all three new cards and both lane shields plays back exactly", () => {
    const setup: TapeSetup = {
      decks: [[...KID_DECK], [...FOE_DECK]],
      levels: [{}, {}],
      elixirRate: 1,
      towers: ["princess", "princess"],
      abilities: ["rally", "rally"],
      start: { rules: { laneShields: true, finalMinuteRate: 3 } },
    };
    const rec = new TapeRecorder({ kind: "ladder", arena: "arena1", setup });
    const r = soloRun({
      battle: battleFromSetup(setup),
      bot: createBot(321, { thinkInterval: 1, pushAt: 7 }),
      bottomBot: createBot(654, { thinkInterval: 1.2, pushAt: 7, side: "player" }),
      rec,
      before: (run) => {
        if (run.steps === 600 && !run.battle.result) {
          // The child raises their shield as the computer's first push comes (a tap like a card).
          if (raiseShield(run.battle, "player", "left")) rec.shield(run.steps, "player", "left");
        }
      },
    });
    runToEnd(r);
    const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
    const cards = playedCards(tape);
    for (const id of NEW_CARDS) expect(cards.has(id), `${id} was played`).toBe(true);
    expect(tape.moves.some((m) => m[2] === SHIELD_MOVE)).toBe(true);
    const back = playTape(tape);
    expect(back.refused).toBe(0);
    expect(back.matched).toBe(true);
    expect(back.battle.result?.winner ?? null).toBe(tape.end.winner);
  }, 60_000);

  it("Break the Fort with the new cards in the child's deck is kept and plays back exactly", () => {
    const b = trailBattle("adv-builders")!;
    const setup = trailSetup(b, "normal", { deck: KID_DECK, ...STARTER_LOADOUT });
    const tapeSetup = trailTapeSetup(setup)!;
    expect(tapeSetup.start, "the fort is on the tape").toBeDefined();
    const run = new TrailRun(setup);
    const rec = new TapeRecorder({ kind: "adventure", arena: b.arena, setup: tapeSetup, title: [b.name[0], b.name[1]] });
    const r = soloRun({ battle: run.battle, bot: createBot(4242, setup.profile!), rec, before: kid(17) });
    runToEnd(r);
    const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
    expect([...playedCards(tape)].some((id) => NEW_CARDS.includes(id as CardId))).toBe(true);
    const back = playTape(tape);
    expect(back.refused).toBe(0);
    expect(back.matched).toBe(true);
  }, 60_000);

  it("Four Banners: each theme bot (leading with its theme cards) against the new cards plays back exactly", () => {
    for (const foe of foesFor(4)) {
      const setup: TapeSetup = {
        decks: [[...KID_DECK], [...foe.deck]],
        levels: [{}, {}],
        elixirRate: 1,
        towers: ["princess", "princess"],
        abilities: ["rally", "rally"],
      };
      const rec = new TapeRecorder({ kind: "banners", arena: "training-camp", setup, title: ["Four Banners", "أربع رايات"], foeName: [foe.name[0], foe.name[1]] });
      const r = soloRun({ battle: battleFromSetup(setup), bot: createBot(99, foeProfile(foe)), rec, before: kid(23) });
      runToEnd(r);
      const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
      expect(playTape(tape).matched, foe.id).toBe(true);
    }
  }, 120_000);

  it("a Family turn with a head start and the new cards plays back exactly", () => {
    const setup: TapeSetup = {
      decks: [[...KID_DECK], [...FOE_DECK]],
      levels: [{}, {}],
      elixirRate: 1,
      towers: ["princess", "princess"],
      abilities: ["rally", "rally"],
      start: familyStart(1),
    };
    const battle = battleFromSetup(setup);
    expect(battle.player.elixir.amount).toBe(HEAD_STARTS[1].sparks);
    expect(hasHeadStart(battle, "player")).toBe(true);
    const rec = new TapeRecorder({ kind: "ladder", arena: "arena1", setup });
    const r = soloRun({ battle, bot: createBot(5, tierProfile("rookie")), rec, before: kid(29) });
    runToEnd(r);
    const tape = JSON.parse(JSON.stringify(rec.finish(r.battle, r.steps))) as Tape;
    expect(playTape(tape).matched).toBe(true);
  }, 60_000);
});

describe("Team up with the new cards", () => {
  /** A whole team battle: both friends playing their own hands (new cards in both), the computer for two. */
  function teamRun(seed: number): { battle: BattleState; sums: number[] } {
    const { battle, bot } = createTeamBattle({
      hostDeck: [...KID_DECK],
      guestDeck: ["toymaker", "kite-flyer", "lamp-keeper", "musketeer", "valkyrie", "minions", "zap", "skeletons"],
      foe: tierProfile("rookie"),
      seed,
    });
    const run: SoloRun = { battle, steps: 0 } as unknown as SoloRun;
    const host = kid(seed + 1, 0);
    const friend = kid(seed + 2, 1);
    const sums: number[] = [];
    for (let i = 0; i < 30 * 200 && !battle.result; i++) {
      host(run);
      friend(run);
      tick(battle, 1 / 30);
      tickBot(battle, bot, 1 / 30);
      run.steps++;
      if (i % 30 === 0) sums.push(stateChecksum(battle));
    }
    return { battle, sums };
  }

  it("plays the same on both tablets (step for step), and each friend's new cards come from their own hand", () => {
    const a = teamRun(77);
    const b = teamRun(77);
    expect(a.sums).toEqual(b.sums);
    expect(a.battle.result).not.toBeNull();
    // Each friend spent their own Sparks.
    expect(a.battle.player.stats.elixirSpent).toBeGreaterThan(0);
    expect(a.battle.player.mate!.stats.elixirSpent).toBeGreaterThan(0);
  }, 60_000);

  it("a beetle wound up by the friend's Toymaker fights for the team", () => {
    const { battle } = createTeamBattle({ hostDeck: [...KID_DECK], guestDeck: [...FOE_DECK], foe: tierProfile("practice"), seed: 3 });
    battle.player.mate!.elixir = { amount: 10 };
    expect(deployCard(battle, "player", "toymaker", ARENA_WIDTH / 2, ARENA_HEIGHT - 6, 1)).toBe(true);
    expect(battle.player.mate!.elixir.amount).toBe(6);
    for (let i = 0; i < 30 * 6; i++) tick(battle, 1 / 30);
    const mine = battle.entities.filter((e) => e.side === "player" && e.kind === "troop");
    expect(mine.length, "a beetle came out on the team's side").toBeGreaterThan(0);
  });
});

describe("the head start, the twists and Team up together", () => {
  it("a team game shows no head start: the computer's double Sparks is it playing for two (the guide says so)", () => {
    const { battle } = createTeamBattle({ hostDeck: [...KID_DECK], guestDeck: [...FOE_DECK], foe: tierProfile("rookie"), seed: 9 });
    expect(battle.enemy.sparksRate).toBeGreaterThan(1);
    for (const side of ["player", "enemy"] as const) {
      expect(hasHeadStart(battle, side)).toBe(false);
      expect(twistView(battle, side).headStart).toEqual({ mine: false, theirs: false });
      expect(twistStart(battle, side)).toBeNull();
    }
  });

  it("a friend game's head start still shows on both screens", () => {
    const b = createBattle([...KID_DECK], [...FOE_DECK]);
    applySetup(b, { enemy: { ...HEAD_STARTS[2] } });
    expect(twistView(b, "player").headStart).toEqual({ mine: false, theirs: true });
    expect(twistView(b, "enemy").headStart).toEqual({ mine: true, theirs: false });
    expect(twistStart(b, "enemy")?.icon).toBe("rabbit");
  });
});

describe("a team game never carries a head start, through the real relay rules", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("a team room that asks for one is refused: no room, no game", () => {
    const relay = new MemRelay();
    const host = new OnlineSession({ url: "mem", loadout: HOST, connect: relay.connect, now: () => relay.clock });
    const matches: unknown[] = [];
    host.onMatch = (m) => matches.push(m);
    host.create([...KID_DECK], { ...MODE, teamFoe: 1, guestHeadStart: 2 });
    relay.pump();
    expect(relay.rejected.some((r) => r.startsWith("bad-message"))).toBe(true);
    expect(host.view().t).not.toBe("waiting");
    expect(matches).toEqual([]);
    // The same room without the head start is made as usual.
    expect(() => pair({ ...MODE, teamFoe: 1 }, undefined, { teamFoe: () => tierProfile("rookie") })).not.toThrow();
  });

  it("a team room alone starts, with no head start on either side", () => {
    const p = pair({ ...MODE, teamFoe: 1 }, undefined, { teamFoe: () => tierProfile("rookie") });
    expect(p.relay.rejected).toEqual([]);
    for (const m of [p.matches.host[0], p.matches.guest[0]]) {
      expect(m.team).not.toBeNull();
      expect(m.mode.guestHeadStart).toBeUndefined();
      expect(m.battle.player.sparksRate).toBeUndefined();
      expect(m.battle.player.mate?.sparksRate).toBeUndefined();
    }
  });

  it("the page refuses a start that carries both (both pages alike)", () => {
    const start = {
      role: "host",
      hostDeck: [...KID_DECK],
      guestDeck: [...FOE_DECK],
      mode: { elixirRate: 1, mirror: false, seed: 9, teamFoe: 1 },
      hostLoadout: null,
      guestLoadout: null,
    };
    expect(cleanStartMsg(start)?.mode.teamFoe).toBe(1);
    expect(cleanStartMsg({ ...start, mode: { ...start.mode, guestHeadStart: 2 } })).toBeNull();
  });
});
