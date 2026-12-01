/**
 * "Let them in?" end to end on the real hub (in memory): the guest waits at
 * the door, the host answers, and "Not now" keeps the room and its code.
 * Also checks that only a nickname id, never a typed name, travels.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCardOverrides } from "../game/cards";
import { GUEST, GUEST_DECK, HOST, MODE, HOST_DECK, MemRelay, pair } from "./memRelay.testkit";
import { OnlineSession } from "./session";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setCardOverrides(null);
});

describe("OnlineSession: Let them in?", () => {
  it("asks the host with the guest's nickname and crest; the guest waits; nothing starts", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    const asked = p.host.view();
    expect(asked).toMatchObject({ t: "asked", id: 1, guest: { nick: GUEST.nick, crest: GUEST.crest } });
    expect(p.guest.view()).toEqual({ t: "knocking" });
    expect(p.matches.host).toHaveLength(0);
    expect(p.matches.guest).toHaveLength(0);
    // However long they wait, nothing starts by itself.
    for (let i = 0; i < 90; i++) p.frame();
    expect(p.host.view().t).toBe("asked");
    expect(p.guest.view().t).toBe("knocking");
  });

  it("yes starts the match on both", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    expect(p.host.answer(true)).toBe(true);
    expect(p.host.view()).toMatchObject({ t: "waiting", after: "letting-in" });
    p.relay.pump();
    expect(p.host.view().t).toBe("playing");
    expect(p.guest.view().t).toBe("playing");
    expect(p.matches.host[0].opponent?.nick).toBe(GUEST.nick);
    expect(p.matches.guest[0].opponent?.nick).toBe(HOST.nick);
  });

  it("'Not now' sends the guest a kind refusal; the host keeps the same code for a friend", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    const code = (p.host.view() as { code: string }).code;
    expect(p.host.answer(false)).toBe(true);
    p.relay.pump();
    expect(p.guest.view()).toEqual({ t: "failed", reason: "not-now" });
    expect(p.host.view()).toEqual({ t: "waiting", code, after: "not-now" });
    expect(p.host.answer(true)).toBe(false); // nobody is asking now

    const friend = new OnlineSession({ url: "mem", loadout: { ...GUEST, nick: 99 }, connect: p.relay.connect, now: () => p.relay.clock });
    friend.join(code, GUEST_DECK);
    p.relay.pump();
    expect(p.host.view()).toMatchObject({ t: "asked", id: 2, guest: { nick: 99 } });
    p.host.answer(true);
    p.relay.pump();
    expect(friend.view().t).toBe("playing");
    expect(p.host.view().t).toBe("playing");
  });

  it("a guest who leaves while waiting: the question goes away and the host waits again", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    const code = (p.host.view() as { code: string }).code;
    p.guest.leave();
    p.relay.pump();
    expect(p.host.view()).toEqual({ t: "waiting", code, after: "left" });
    expect(p.host.answer(true)).toBe(false);
  });

  it("a guest whose link drops while waiting counts as leaving", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    const guestSocket = [...p.relay.sockets.values()][1];
    guestSocket.kill();
    p.relay.pump();
    expect(p.host.view()).toMatchObject({ t: "waiting", after: "left" });
  });

  it("a host who leaves while someone waits closes the room; the guest hears it kindly", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    p.host.leave();
    p.relay.pump();
    expect(p.guest.view()).toEqual({ t: "failed", reason: "room-closed" });
  });

  it("only the host is asked: a guest's answer does nothing", () => {
    const p = pair(MODE, HOST_DECK, { letIn: false });
    expect(p.guest.answer(true)).toBe(false);
    p.relay.pump();
    expect(p.host.view().t).toBe("asked");
  });

  it("sends only a nickname id, never a typed name, and the relay accepts every message", () => {
    const relay = new MemRelay();
    const seen: string[] = [];
    const connect = () => {
      const s = relay.connect();
      const send = s.send.bind(s);
      s.send = (data: string) => {
        seen.push(data);
        send(data);
      };
      return s;
    };
    const host = new OnlineSession({ url: "mem", loadout: HOST, connect, now: () => relay.clock });
    const guest = new OnlineSession({ url: "mem", loadout: GUEST, connect, now: () => relay.clock });
    host.create(HOST_DECK, MODE);
    relay.pump();
    guest.join((host.view() as { code: string }).code, GUEST_DECK);
    relay.pump();
    host.answer(true);
    relay.pump();
    expect(relay.rejected).toEqual([]);
    const handshakes = seen.map((d) => JSON.parse(d) as { t: string; loadout?: object }).filter((m) => m.loadout);
    expect(handshakes.map((m) => m.t)).toEqual(["create", "join"]);
    for (const m of handshakes) expect(Object.keys(m.loadout!).sort()).toEqual(["ability", "crest", "nick", "tower"]);
    for (const d of seen) expect(d).not.toMatch(/"name"/);
  });
});
