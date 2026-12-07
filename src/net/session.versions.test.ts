/**
 * A friend game between two game versions (S44), seen from this page (the
 * newest, version 4): it never starts, and the child is told kindly who
 * needs to update. The friend's page is a raw socket speaking version 3,
 * as a page from before the rules update does, through the real room hub
 * and the real relay's version checks (memRelay.testkit.ts).
 */
import { describe, expect, it } from "vitest";
import { GUEST, GUEST_DECK, HOST, HOST_DECK, MODE, MemRelay } from "./memRelay.testkit";
import { OnlineSession } from "./session";
import { PROTOCOL_VERSION, type ServerMsg } from "./protocol";

/** A version 3 page: a bare socket that sends what such a page sends. */
function oldPage(relay: MemRelay) {
  const sock = relay.connect();
  const heard: ServerMsg[] = [];
  sock.onmessage = (ev) => heard.push(JSON.parse(ev.data) as ServerMsg);
  return { send: (m: object) => sock.send(JSON.stringify(m)), heard };
}

describe("friend games between version 3 and version 4", () => {
  it("this page is version 4", () => {
    expect(PROTOCOL_VERSION).toBe(4);
  });

  it("we made the room and a friend on version 3 types the code: they are told to update, and our room waits on with its code", () => {
    const relay = new MemRelay();
    const host = new OnlineSession({ url: "mem", loadout: HOST, connect: relay.connect, now: () => relay.clock });
    host.create(HOST_DECK, MODE);
    relay.pump();
    const waiting = host.view();
    if (waiting.t !== "waiting") throw new Error(waiting.t);
    const friend = oldPage(relay);
    friend.send({ t: "join", v: 3, code: waiting.code, deck: GUEST_DECK, loadout: GUEST });
    relay.pump();
    expect(friend.heard).toEqual([{ t: "error", reason: "update-required" }]);
    expect(host.view()).toEqual({ t: "waiting", code: waiting.code, after: "older" });
    // Updated, the friend types the same code: Let them in? as ever.
    const guest = new OnlineSession({ url: "mem", loadout: GUEST, connect: relay.connect, now: () => relay.clock });
    guest.join(waiting.code, GUEST_DECK);
    relay.pump();
    expect(host.view()).toMatchObject({ t: "asked", code: waiting.code });
    host.answer(true);
    relay.pump();
    expect(host.view().t).toBe("playing");
    expect(guest.view().t).toBe("playing");
  });

  it("a friend on version 3 made the room and we type the code: we hear our friend needs to update, they are told to update", () => {
    const relay = new MemRelay();
    const friend = oldPage(relay);
    friend.send({ t: "create", v: 3, deck: HOST_DECK, mode: MODE, loadout: HOST });
    relay.pump();
    const created = friend.heard[0];
    if (created?.t !== "created") throw new Error(JSON.stringify(friend.heard));
    const guest = new OnlineSession({ url: "mem", loadout: GUEST, connect: relay.connect, now: () => relay.clock });
    guest.join(created.code, GUEST_DECK);
    relay.pump();
    expect(guest.view()).toEqual({ t: "failed", reason: "friend-update" });
    expect(friend.heard[1]).toEqual({ t: "error", reason: "update-required" });
    expect(relay.hub.stats().rooms).toBe(0);
  });

  it("two version 3 pages still meet each other through the same relay", () => {
    const relay = new MemRelay();
    const a = oldPage(relay);
    const b = oldPage(relay);
    a.send({ t: "create", v: 3, deck: HOST_DECK, mode: MODE, loadout: HOST });
    relay.pump();
    const created = a.heard[0];
    if (created?.t !== "created") throw new Error(JSON.stringify(a.heard));
    b.send({ t: "join", v: 3, code: created.code, deck: GUEST_DECK, loadout: GUEST });
    relay.pump();
    const knock = a.heard[1];
    expect(knock).toMatchObject({ t: "knock", id: 1 });
    expect(b.heard).toEqual([{ t: "knock-wait" }]);
    a.send({ t: "let-in", id: 1, yes: true });
    relay.pump();
    expect(a.heard[2]).toMatchObject({ t: "start", role: "host", hostDeck: HOST_DECK, guestDeck: GUEST_DECK });
    expect(b.heard[1]).toMatchObject({ t: "start", role: "guest" });
  });
});
