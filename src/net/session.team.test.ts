/**
 * Team up (S44) online: two friends on one side against the computer,
 * through the real relay hub and its version gate (memRelay.testkit), in
 * the same lockstep friend games use. The computer runs inside the
 * lockstep on both tablets; nothing the network does ends a team game.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardId } from "../game/cards";
import { seatState } from "../game/battle";
import { stateChecksum } from "./checksum";
import { GUEST, GUEST_DECK, HOST, HOST_DECK, MemRelay, pair, runUntil, type Pair } from "./memRelay.testkit";
import { OnlineSession, RESUME_BACKOFF_MS, SIM_DT, STALL_LIMIT_MS, TEAM_START_WAIT_MS, type AloneReason } from "./session";
import { DIFFICULTIES, TIERS } from "../match/difficulty";
import { cleanStartMsg } from "./validate";

const TEAM = { elixirRate: 1, mirror: false, teamFoe: 1 };
const foe = (level: number) => DIFFICULTIES[TIERS[level]];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A team game: the host made a Team up room, the guest typed its code and was let in. */
function teamPair(mode = TEAM): Pair {
  return pair(mode, HOST_DECK, { teamFoe: foe });
}

/** Each friend plays a card from their own hand at these frames (own half, host frame). */
function scriptedPlays(p: Pair): (frameNo: number) => void {
  // Each friend plays every 4 s or so, from their own bar (5 Sparks to start, 1 every 2.8 s).
  const plays: [number, "host" | "guest", number, number][] = [
    [8, "host", 4.5, 26],
    [15, "guest", 13.5, 26],
    [130, "host", 13.5, 25],
    [140, "guest", 4.5, 25],
    [250, "guest", 6, 23],
    [260, "host", 12, 23],
  ];
  return (frameNo) => {
    for (const [at, who, x, y] of plays) {
      if (at !== frameNo) continue;
      const s = who === "host" ? p.host : p.guest;
      const me = seatState(s.battle!, s.side, s.seat)!;
      // The first card in their own hand they can afford there (the tests check each friend played).
      me.hand.cards.find((id) => id !== "mirror" && s.queueDeploy(id, x, y) === "ok");
    }
  };
}

/** Step whichever is behind until both sims are on the same tick. */
function lineUp(p: Pair): void {
  while (p.host.tick !== p.guest.tick) p.frame(p.host.tick < p.guest.tick ? { guest: false } : { host: false });
}

describe("starting a team game", () => {
  it("puts both friends on the player side, each in their own seat, against the computer", () => {
    const p = teamPair();
    for (const s of [p.host, p.guest]) {
      expect(s.team).toBe(true);
      expect(s.teamLevel).toBe(1);
      expect(s.side).toBe("player");
      expect(s.view().t).toBe("playing");
    }
    expect(p.host.seat).toBe(0);
    expect(p.guest.seat).toBe(1);
    expect(p.matches.host[0].team).toEqual({ level: 1, seat: 0, mate: GUEST });
    expect(p.matches.guest[0].team).toEqual({ level: 1, seat: 1, mate: HOST });
    const b = p.host.battle!;
    expect(b.player.hand.cards.every((id) => HOST_DECK.includes(id))).toBe(true);
    expect(b.player.mate!.hand.cards.every((id) => GUEST_DECK.includes(id))).toBe(true);
    // The team plays with the room maker's tower troop and King's power.
    expect(b.player.ability).toBe(HOST.ability);
    expect(b.enemy.sparksRate).toBe(2);
    // The computer is the chosen level's (Friendly), playing for two, on both tablets.
    expect((p.host as unknown as { bot: { thinkInterval: number } }).bot.thinkInterval).toBeCloseTo(DIFFICULTIES.rookie.thinkInterval * 0.6, 9);
    expect((p.guest as unknown as { bot: { thinkInterval: number } }).bot.thinkInterval).toBeCloseTo(DIFFICULTIES.rookie.thinkInterval * 0.6, 9);
    expect(stateChecksum(b)).toBe(stateChecksum(p.guest.battle!));
  });

  it("a game against each other is still one: no seat, no computer", () => {
    const p = pair();
    expect(p.host.team).toBe(false);
    expect(p.guest.side).toBe("enemy");
    expect(p.guest.seat).toBe(0);
    expect(p.matches.guest[0].team).toBeNull();
    expect(p.host.battle!.player.mate).toBeUndefined();
  });

  it("the page takes a team start only as the relay keeps it", () => {
    const start = { role: "guest", hostDeck: HOST_DECK, guestDeck: GUEST_DECK, mode: { ...TEAM, seed: 9 }, hostLoadout: HOST, guestLoadout: GUEST, delay: 4, token: "", code: "LION42" };
    expect(cleanStartMsg(start)?.mode).toEqual({ ...TEAM, seed: 9 });
    expect(cleanStartMsg({ ...start, mode: { ...TEAM, teamFoe: 5 } })).toBeNull();
    expect(cleanStartMsg({ ...start, mode: { ...TEAM, elixirRate: 3 } })).toBeNull();
    expect(cleanStartMsg({ ...start, mode: { ...TEAM, mirror: true } })).toBeNull();
  });
});

describe("two tablets, one battle", () => {
  it("both friends' plays and the computer's land on the same tick on both tablets: every drift check agrees", () => {
    const p = teamPair();
    const play = scriptedPlays(p);
    for (let i = 0; i < 30 * 40; i++) {
      play(i);
      p.frame();
    }
    lineUp(p);
    const hb = p.host.battle!;
    const gb = p.guest.battle!;
    expect(stateChecksum(hb)).toBe(stateChecksum(gb));
    expect(p.host.agreedSyncs).toBeGreaterThan(30);
    expect(p.guest.agreedSyncs).toBe(p.host.agreedSyncs);
    // Each friend spent their own Sparks; the computer played too.
    expect(hb.player.stats.elixirSpent).toBeGreaterThan(0);
    expect(hb.player.mate!.stats.elixirSpent).toBeGreaterThan(0);
    expect(hb.enemy.stats.elixirSpent).toBeGreaterThan(0);
    expect(gb.player.mate!.stats.elixirSpent).toBe(hb.player.mate!.stats.elixirSpent);
    expect(p.relay.rejected).toEqual([]);
  });

  it("a whole team game ends the same way on both tablets, and a team win counts for both", () => {
    const p = teamPair({ elixirRate: 1, mirror: false, teamFoe: 0 });
    const play = scriptedPlays(p);
    for (let i = 0; i < 30 * 260 && (p.host.view().t !== "ended" || p.guest.view().t !== "ended"); i++) {
      play(i);
      // Keep both friends playing from their own hands.
      if (i > 200 && i % 90 === 0) {
        for (const s of [p.host, p.guest]) {
          const me = seatState(s.battle!, "player", s.seat)!;
          for (const id of me.hand.cards) if (s.queueDeploy(id, s.seat === 0 ? 4.5 : 13.5, 24) === "ok") break;
        }
      }
      p.frame();
    }
    const hr = p.host.battle!.result;
    expect(hr).not.toBeNull();
    expect(p.guest.battle!.result).toEqual(hr);
    expect(p.host.view()).toEqual({ t: "ended", reason: "finished" });
    expect(p.guest.view()).toEqual({ t: "ended", reason: "finished" });
    // Both are on the player side: whatever the result, it is the same for both friends.
    expect(p.host.side).toBe(p.guest.side);
    expect(stateChecksum(p.host.battle!)).toBe(stateChecksum(p.guest.battle!));
  }, 60_000);

  it("a friend can only spend their own Sparks: the other's full bar does not help", () => {
    const p = teamPair();
    runUntil(p, 10);
    const b = p.guest.battle!;
    b.player.mate!.elixir = { amount: 0 };
    p.host.battle!.player.mate!.elixir = { amount: 0 };
    const card = b.player.mate!.hand.cards[0];
    expect(p.guest.queueDeploy(card, 9, 26)).toBe("no-elixir");
    expect(p.guest.queueDeploy(b.player.hand.cards[0] as CardId, 9, 26)).toBe("not-in-hand");
  });

  it("the shared King's power fires once when both press it on the same tick", () => {
    const p = teamPair();
    runUntil(p, 10);
    for (const s of [p.host, p.guest]) s.battle!.player.abilityCharge = 1;
    expect(p.host.queueAbility()).toBe(true);
    expect(p.guest.queueAbility()).toBe(true);
    for (let i = 0; i < 20; i++) p.frame();
    lineUp(p);
    expect(p.host.battle!.player.abilityCharge).toBeLessThan(1);
    expect(stateChecksum(p.host.battle!)).toBe(stateChecksum(p.guest.battle!));
  });

  it("each tablet knows its own emotes from the teammate's", () => {
    const p = teamPair();
    const seen: [string, number, boolean][] = [];
    p.host.onEmote = (side, e, mine) => seen.push([side, e, mine]);
    runUntil(p, 10);
    p.guest.queueEmote(3);
    for (let i = 0; i < 20; i++) p.frame();
    expect(seen).toEqual([["player", 3, false]]);
  });

  it("a rematch is the same team against the same level, with a new seed", () => {
    const p = teamPair({ elixirRate: 1, mirror: false, teamFoe: 3 });
    // End the battle soon, the same way on both tablets at the same tick: a crown up, the clock nearly out.
    runUntil(p, 10);
    lineUp(p);
    for (const s of [p.host, p.guest]) {
      s.battle!.time = 179.5;
      s.battle!.player.crowns = 1;
    }
    for (let i = 0; i < 200 && (p.host.view().t !== "ended" || p.guest.view().t !== "ended"); i++) p.frame();
    expect(p.host.battle!.result?.winner).toBe("player");
    expect(p.guest.battle!.result?.winner).toBe("player");
    expect(p.host.view()).toEqual({ t: "ended", reason: "finished" });
    expect(p.host.canRematch()).toBe(true);
    p.host.rematch();
    p.relay.pump();
    expect(p.guest.peerWantsRematch).toBe(true);
    p.guest.rematch();
    p.relay.pump();
    expect(p.matches.host).toHaveLength(2);
    expect(p.matches.guest[1].team).toEqual({ level: 3, seat: 1, mate: HOST });
    expect(p.host.view().t).toBe("playing");
  });
});

describe("waiting for a teammate who is reading the guide", () => {
  it("waits calmly well past the usual stall limit, then plays once they start", () => {
    const p = teamPair();
    // The guest's tablet shows the first-time guide: it does not step.
    for (let i = 0; i < (STALL_LIMIT_MS + 10_000) / 1000 / SIM_DT; i++) p.frame({ guest: false });
    const v = p.host.view();
    expect(v.t).toBe("teamWait");
    expect(p.host.playingAlone).toBeNull();
    // Let's go: the guest starts, and both play in step.
    for (let i = 0; i < 200; i++) p.frame();
    lineUp(p);
    expect(p.host.view().t).toBe("playing");
    expect(stateChecksum(p.host.battle!)).toBe(stateChecksum(p.guest.battle!));
  });

  it("gives up waiting after two minutes and plays on alone", () => {
    const p = teamPair();
    const why: AloneReason[] = [];
    p.host.onTeamAlone = (w) => why.push(w);
    p.guest.onTeamAlone = (w) => why.push(w);
    for (let i = 0; i < (TEAM_START_WAIT_MS + 2000) / 1000 / SIM_DT; i++) p.frame({ guest: false });
    expect(p.host.playingAlone).toBe("stalled");
    // The host left the room, so the friend on the guide hears it too.
    expect(p.guest.playingAlone).toBe("left");
    expect(why).toEqual(["stalled", "left"]);
  });
});

describe("leaving and reconnecting", () => {
  it("a teammate who drops and comes back plays on in step", async () => {
    const p = teamPair();
    const play = scriptedPlays(p);
    for (let i = 0; i < 50; i++) {
      play(i);
      p.frame();
    }
    const guestSock = [...p.relay.sockets.values()].find((s) => s.id === "c2")!;
    guestSock.kill();
    p.relay.pump();
    expect(p.host.view().t).toBe("peerDropped");
    expect(p.guest.view().t).toBe("reconnecting");
    for (let i = 50; i < 60; i++) p.frame();
    await vi.advanceTimersByTimeAsync(RESUME_BACKOFF_MS[0]);
    p.relay.pump();
    for (let i = 60; i < 260; i++) {
      play(i);
      p.frame();
    }
    lineUp(p);
    expect(stateChecksum(p.host.battle!)).toBe(stateChecksum(p.guest.battle!));
    expect(p.host.playingAlone).toBeNull();
    expect(p.guest.playingAlone).toBeNull();
    expect(p.guest.seat).toBe(1);
  });

  it("while both play, the computer keeps playing for two", () => {
    const p = teamPair();
    runUntil(p, 60);
    for (const s of [p.host, p.guest]) {
      expect(s.aloneAt).toBeNull();
      expect(s.battle!.enemy.sparksRate).toBe(2);
    }
  });

  it("a teammate who leaves: the other plays on alone against the computer to the end", () => {
    const p = teamPair({ elixirRate: 1, mirror: false, teamFoe: 0 });
    const why: AloneReason[] = [];
    p.host.onTeamAlone = (w) => why.push(w);
    runUntil(p, 60);
    p.guest.leave();
    p.relay.pump();
    expect(why).toEqual(["left"]);
    expect(p.host.playingAlone).toBe("left");
    expect(p.host.view().t).toBe("playing");
    const at = p.host.tick;
    // The computer played for two only while there were two: one player's pace from here.
    expect(p.host.aloneAt).toBe(at);
    expect(p.host.battle!.enemy.sparksRate).toBeUndefined();
    expect((p.host as unknown as { bot: { thinkInterval: number } }).bot.thinkInterval).toBe(DIFFICULTIES.practice.thinkInterval);
    // No second tablet any more: the host steps on its own, and the computer keeps playing.
    const spentBefore = p.host.battle!.enemy.stats.elixirSpent;
    for (let i = 0; i < 30 * 30; i++) p.frame({ guest: false });
    expect(p.host.tick).toBeGreaterThan(at + 800);
    expect(p.host.battle!.enemy.stats.elixirSpent).toBeGreaterThan(spentBefore);
    // Our own cards still play.
    const me = p.host.battle!.player;
    me.elixir = { amount: 10 };
    expect(p.host.queueDeploy(me.hand.cards[0], 4.5, 26)).toBe("ok");
    for (let i = 0; i < 20; i++) p.frame({ guest: false });
    expect(me.stats.elixirSpent).toBeGreaterThan(0);
    // It plays to a finish, which is a real result (not a win handed over).
    for (let i = 0; i < 30 * 400 && p.host.view().t !== "ended"; i++) p.frame({ guest: false });
    expect(p.host.view()).toEqual({ t: "ended", reason: "finished" });
    expect(p.host.canRematch()).toBe(false);
  }, 60_000);

  it("a teammate whose link is gone for good: past the grace, the other plays on alone", () => {
    const p = teamPair();
    runUntil(p, 40);
    p.relay.refuse = true;
    [...p.relay.sockets.values()].find((s) => s.id === "c2")!.kill();
    p.relay.pump();
    expect(p.host.view().t).toBe("peerDropped");
    // The relay's grace runs out.
    p.relay.clock += 21_000;
    p.relay.sweep();
    p.relay.pump();
    expect(p.host.playingAlone).toBe("left");
    expect(p.host.view().t).toBe("playing");
    expect(p.host.battle!.enemy.sparksRate).toBeUndefined();
  });

  it("our own link gone for good: we play on alone too", async () => {
    const p = teamPair();
    runUntil(p, 40);
    p.relay.refuse = true;
    [...p.relay.sockets.values()].find((s) => s.id === "c2")!.kill();
    for (const d of RESUME_BACKOFF_MS) await vi.advanceTimersByTimeAsync(d);
    expect(p.guest.playingAlone).toBe("lost");
    expect(p.guest.view().t).toBe("playing");
    expect(p.guest.battle!.enemy.sparksRate).toBeUndefined();
    expect((p.guest as unknown as { bot: { thinkInterval: number } }).bot.thinkInterval).toBe(DIFFICULTIES.rookie.thinkInterval);
    const at = p.guest.tick;
    for (let i = 0; i < 100; i++) p.frame({ host: false });
    expect(p.guest.tick).toBeGreaterThan(at + 90);
  });

  it("leaving a team game is never a loss: no winner is named", () => {
    const p = teamPair();
    runUntil(p, 30);
    p.guest.forfeit();
    expect(p.guest.battle!.result).toBeNull();
    expect(p.guest.view()).toEqual({ t: "ended", reason: "left" });
    p.relay.pump();
    expect(p.host.battle!.result).toBeNull();
    expect(p.host.playingAlone).toBe("left");
  });

  it("two tablets that stop matching each play on alone, instead of a no contest", () => {
    const p = teamPair();
    runUntil(p, 20);
    // Something only the guest's battle has (as a bug would).
    p.guest.battle!.player.mate!.elixir = { amount: 0.1 };
    for (let i = 0; i < 80; i++) p.frame();
    expect(p.host.playingAlone).toBe("desync");
    expect(["desync", "left"]).toContain(p.guest.playingAlone);
    // Each tablet's computer now plays for one.
    expect(p.host.battle!.enemy.sparksRate).toBeUndefined();
    expect(p.guest.battle!.enemy.sparksRate).toBeUndefined();
    expect(p.host.view().t).toBe("playing");
    expect(p.guest.view().t).toBe("playing");
  });
});

describe("version 3 and quick match never make a team game", () => {
  it("a team room only takes a version 4 friend", () => {
    const relay = new MemRelay();
    const host = new OnlineSession({ url: "mem", loadout: HOST, connect: relay.connect, now: () => relay.clock });
    host.create(HOST_DECK, TEAM);
    relay.pump();
    const v = host.view();
    expect(v.t).toBe("waiting");
    // A version 3 page knocks with its own handshake.
    const old = relay.connect();
    relay.pump();
    old.onmessage = vi.fn();
    old.send(JSON.stringify({ t: "join", v: 3, code: (v as { code: string }).code, deck: GUEST_DECK, loadout: GUEST }));
    relay.pump();
    expect(old.onmessage).toHaveBeenCalledWith({ data: JSON.stringify({ t: "error", reason: "update-required" }) });
    expect(host.view()).toMatchObject({ t: "waiting", after: "older" });
  });
});
