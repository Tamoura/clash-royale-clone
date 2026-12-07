/**
 * The relay process itself, end to end over real sockets: friends-only by
 * default (Quick match refused), the wrong-code limit wired to "join",
 * nickname ids instead of typed names, and the host's "Let them in?".
 * server/relay.ts is bundled the way `npm run build:relay` bundles it, then
 * run as a child process on a free port. Each socket says which address it
 * comes from through a test header (TRUST_PROXY names it), so one test can
 * play several homes without waiting out the pairing limit.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { CODE_WORDS, wordPart } from "../src/net/codewords";
import { PROTOCOL_VERSION, type ServerMsg } from "../src/net/protocol";
import { HOST_DECK, GUEST_DECK, MODE, HOST, GUEST } from "../src/net/memRelay.testkit";

let dir: string;
let relay: ChildProcess;
let port: number;
const sockets: WebSocket[] = [];
/** Everything the relay printed (its logs), to check what it never writes down. */
let logs = "";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => resolve(p));
    });
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "relay-test-"));
  const outfile = join(dir, "relay.mjs");
  await build({
    entryPoints: [fileURLToPath(new URL("./relay.ts", import.meta.url))],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    outfile,
    // ws is bundled too (the bundle lives outside the repo); its optional
    // native helpers are not installed, and ws copes without them.
    external: ["bufferutil", "utf-8-validate"],
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
    logLevel: "silent",
  });
  port = await freePort();
  relay = spawn(process.execPath, [outfile, "--relay-only"], {
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      TRUST_PROXY: "x-test-client",
      ALLOWED_ORIGINS: "*",
      NODE_ENV: "test",
      // The most the relay ever writes down, so the log check below is the strictest.
      LOG_LEVEL: "debug",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    let out = "";
    const timer = setTimeout(() => reject(new Error(`relay did not start: ${out}`)), 15_000);
    const onData = (b: Buffer): void => {
      out += b.toString();
      logs += b.toString();
      if (out.includes('"event":"listening"')) {
        clearTimeout(timer);
        resolve();
      }
    };
    relay.stdout!.on("data", onData);
    relay.stderr!.on("data", onData);
    relay.on("exit", (code) => reject(new Error(`relay exited (${code}): ${out}`)));
  });
}, 30_000);

afterAll(() => {
  for (const s of sockets) s.terminate();
  relay?.kill("SIGKILL");
  if (dir) rmSync(dir, { recursive: true, force: true });
});

type Client = { send: (m: object) => void; next: () => Promise<ServerMsg>; close: () => void };

/** A client from `address`, with a queue of what the relay sent it. */
async function client(address: string): Promise<Client> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { "x-test-client": address } });
  sockets.push(ws);
  const inbox: ServerMsg[] = [];
  const waiting: ((m: ServerMsg) => void)[] = [];
  ws.on("message", (data) => {
    const msg = JSON.parse(String(data)) as ServerMsg;
    if (msg.t === "pong") return;
    const w = waiting.shift();
    if (w) w(msg);
    else inbox.push(msg);
  });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  return {
    send: (m) => ws.send(JSON.stringify(m)),
    close: () => ws.close(),
    next: () =>
      new Promise<ServerMsg>((resolve, reject) => {
        const m = inbox.shift();
        if (m) return resolve(m);
        const timer = setTimeout(() => reject(new Error("no reply from the relay")), 5_000);
        waiting.push((msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
      }),
  };
}

const create = { t: "create", v: PROTOCOL_VERSION, deck: HOST_DECK, mode: MODE, loadout: HOST };
const joinMsg = (code: string) => ({ t: "join", v: PROTOCOL_VERSION, code, deck: GUEST_DECK, loadout: GUEST });

/** Host a room from `address`; returns its code. */
async function hostRoom(address: string): Promise<Client & { code: string }> {
  const host = await client(address);
  host.send(create);
  const created = await host.next();
  if (created.t !== "created") throw new Error(`expected created, got ${JSON.stringify(created)}`);
  return { ...host, code: created.code };
}

/** One join attempt from `address` (a fresh socket, as the game does). */
async function tryJoin(address: string, code: string): Promise<ServerMsg> {
  return (await joinFrom(address, code)).first;
}

/** Join from `address`: the socket and the relay's first reply. */
async function joinFrom(address: string, code: string): Promise<{ guest: Client; first: ServerMsg }> {
  const guest = await client(address);
  guest.send(joinMsg(code));
  return { guest, first: await guest.next() };
}

/** The host's next message must be a knock; answer it. */
async function answer(host: Client, yes: boolean): Promise<Extract<ServerMsg, { t: "knock" }>> {
  const knock = await host.next();
  if (knock.t !== "knock") throw new Error(`expected a knock, got ${JSON.stringify(knock)}`);
  host.send({ t: "let-in", id: knock.id, yes });
  return knock;
}

describe("relay: friends only", () => {
  it("refuses Quick match unless QUICK_MATCH=on", async () => {
    const c = await client("192.0.2.1");
    c.send({ t: "quick", v: PROTOCOL_VERSION, deck: HOST_DECK, loadout: HOST, mode: MODE });
    expect(await c.next()).toEqual({ t: "error", reason: "quick-disabled" });
  });

  it("hands out word + 3 digit codes", async () => {
    const { code } = await hostRoom("192.0.2.2");
    // Words run to five letters since CAMEL, HORSE, TIGER, WHALE and PANDA joined the list.
    expect(code).toMatch(/^[A-Z]{3,5}\d{3}$/);
    expect(CODE_WORDS as readonly string[]).toContain(wordPart(code));
  });
});

describe("relay: wrong room codes", () => {
  it("a few typos, then the right code, still starts the match (once the host lets them in)", async () => {
    const room = await hostRoom("192.0.2.10");
    for (let i = 0; i < 9; i++) {
      // A different address in the same home network each time (one IPv6 /64),
      // so the per-IP pairing limit (5 per 10 s) stays out of the way.
      expect(await tryJoin(`2001:db8:a:1::${i + 1}`, "ZZZ999")).toEqual({ t: "error", reason: "no-such-room" });
    }
    const { guest, first } = await joinFrom("2001:db8:a:1::99", room.code);
    expect(first).toEqual({ t: "knock-wait" });
    await answer(room, true);
    expect((await guest.next()).t).toBe("start");
    expect((await room.next()).t).toBe("start");
  });

  it("after 10 wrong codes, the 11th try is 'rate-limited', even with the right code", async () => {
    const room = await hostRoom("192.0.2.20");
    for (let i = 0; i < 10; i++) {
      expect(await tryJoin(`2001:db8:b:1::${i + 1}`, `LION${String(i).padStart(3, "0")}X`)).toEqual({
        t: "error",
        reason: "no-such-room",
      });
    }
    expect(await tryJoin("2001:db8:b:1::f1", "WOLF123X")).toEqual({ t: "error", reason: "rate-limited" });
    expect(await tryJoin("2001:db8:b:1:ffff::1", room.code)).toEqual({ t: "error", reason: "rate-limited" });
    // Another home is not affected, and its friend's room still works.
    expect(await tryJoin("2001:db8:c:1::1", room.code)).toEqual({ t: "knock-wait" });
  });

  it("rotating /64s inside one IPv6 /56 still stops at 30 wrong codes", async () => {
    const room = await hostRoom("192.0.2.30");
    // Nine wrong codes from each of several /64s of 2001:db8:d:100::/56
    // (never enough to block one /64), thirty in all.
    for (let n = 0; n < 30; n++) {
      const net = (0x100 + Math.floor(n / 9)).toString(16);
      expect(await tryJoin(`2001:db8:d:${net}::${(n % 9) + 1}`, "ZZZ999")).toEqual({ t: "error", reason: "no-such-room" });
    }
    // A fresh /64 of the same /56 is refused, the right code included...
    expect(await tryJoin("2001:db8:d:1ff::1", room.code)).toEqual({ t: "error", reason: "rate-limited" });
    // ...while the next /56 over joins its friend's room.
    expect(await tryJoin("2001:db8:d:200::1", room.code)).toEqual({ t: "knock-wait" });
  });
});

describe("relay: nicknames, never typed names", () => {
  it("refuses a loadout with a typed name, and asks a page from before nicknames to update", async () => {
    const c = await client("192.0.2.40");
    c.send({ ...create, loadout: { ...HOST, name: "QUOKKASECRET" } });
    expect(await c.next()).toEqual({ t: "error", reason: "bad-message" });
    const { nick: _nick, ...old } = HOST;
    c.send({ ...create, loadout: { ...old, name: "WOMBATSECRET" } });
    expect(await c.next()).toEqual({ t: "error", reason: "update-required" });
    c.send({ ...create, loadout: { ...HOST, nick: 1e9 } });
    expect(await c.next()).toEqual({ t: "error", reason: "bad-message" });
  });
});

describe("relay: Let them in?", () => {
  it("asks the host with the guest's nickname id and crest only; yes starts the match for both", async () => {
    const room = await hostRoom("192.0.2.50");
    const { guest, first } = await joinFrom("192.0.2.51", room.code);
    expect(first).toEqual({ t: "knock-wait" });
    const knock = await answer(room, true);
    expect(knock).toEqual({ t: "knock", id: 1, guest: { nick: GUEST.nick, crest: GUEST.crest } });
    const [h, g] = [await room.next(), await guest.next()];
    expect(h).toMatchObject({ t: "start", role: "host", guestLoadout: GUEST });
    expect(g).toMatchObject({ t: "start", role: "guest", hostLoadout: HOST });
  });

  it("'Not now' sends the guest away kindly, and the same code still works for a friend", async () => {
    const room = await hostRoom("192.0.2.60");
    const stranger = await joinFrom("192.0.2.61", room.code);
    await answer(room, false);
    expect(await stranger.guest.next()).toEqual({ t: "error", reason: "not-now" });
    const friend = await joinFrom("192.0.2.62", room.code);
    expect(friend.first).toEqual({ t: "knock-wait" });
    expect((await answer(room, true)).id).toBe(2);
    expect((await friend.guest.next()).t).toBe("start");
  });

  it("a guest who leaves while waiting: the host hears knock-gone and keeps the room", async () => {
    const room = await hostRoom("192.0.2.70");
    const { guest } = await joinFrom("192.0.2.71", room.code);
    expect((await room.next()).t).toBe("knock");
    guest.close();
    expect(await room.next()).toEqual({ t: "knock-gone" });
    expect(await tryJoin("192.0.2.72", room.code)).toEqual({ t: "knock-wait" });
  });

  it("a host who leaves while someone waits: the guest hears room-closed", async () => {
    const room = await hostRoom("192.0.2.80");
    const { guest } = await joinFrom("192.0.2.81", room.code);
    expect((await room.next()).t).toBe("knock");
    room.send({ t: "leave" });
    expect(await guest.next()).toEqual({ t: "error", reason: "room-closed" });
  });

  it("'Not now' counts like a wrong code: ten from one home pause its joins", async () => {
    const room = await hostRoom("192.0.2.90");
    for (let i = 0; i < 10; i++) {
      const { guest, first } = await joinFrom(`2001:db8:f:1::${i + 1}`, room.code);
      expect(first).toEqual({ t: "knock-wait" });
      await answer(room, false);
      expect(await guest.next()).toEqual({ t: "error", reason: "not-now" });
    }
    expect(await tryJoin("2001:db8:f:1::ff", room.code)).toEqual({ t: "error", reason: "rate-limited" });
    // Another home can still knock.
    expect(await tryJoin("2001:db8:f:2::1", room.code)).toEqual({ t: "knock-wait" });
  });
});

describe("relay: two game versions at once (3 and 4)", () => {
  const createV = (v: number) => ({ ...create, v });
  const joinV = (v: number, code: string) => ({ ...joinMsg(code), v });

  async function roomOn(v: number, address: string): Promise<Client & { code: string }> {
    const host = await client(address);
    host.send(createV(v));
    const created = await host.next();
    if (created.t !== "created") throw new Error(`expected created, got ${JSON.stringify(created)}`);
    return { ...host, code: created.code };
  }

  async function joinOn(v: number, address: string, code: string): Promise<{ guest: Client; first: ServerMsg }> {
    const guest = await client(address);
    guest.send(joinV(v, code));
    return { guest, first: await guest.next() };
  }

  it("says which versions it welcomes", async () => {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`);
    expect(await res.json()).toMatchObject({ ok: true, versions: [3, 4] });
  });

  for (const v of [3, 4]) {
    it(`version ${v} meets version ${v}: Let them in?, then the start for both`, async () => {
      const room = await roomOn(v, `198.51.100.${v}0`);
      const { guest, first } = await joinOn(v, `198.51.100.${v}1`, room.code);
      expect(first).toEqual({ t: "knock-wait" });
      await answer(room, true);
      expect(await room.next()).toMatchObject({ t: "start", role: "host" });
      expect(await guest.next()).toMatchObject({ t: "start", role: "guest" });
    });
  }

  it("a version 4 room and a version 3 friend: the friend is told to update, the room keeps its code", async () => {
    const room = await roomOn(4, "198.51.100.50");
    expect((await joinOn(3, "198.51.100.51", room.code)).first).toEqual({ t: "error", reason: "update-required" });
    expect(await room.next()).toEqual({ t: "knock-older" });
    // Updated, the friend types the same code again.
    const { guest, first } = await joinOn(4, "198.51.100.52", room.code);
    expect(first).toEqual({ t: "knock-wait" });
    await answer(room, true);
    expect(await guest.next()).toMatchObject({ t: "start", role: "guest" });
  });

  it("a version 3 room and a version 4 friend: the friend hears their friend needs to update, the maker is told to update", async () => {
    const room = await roomOn(3, "198.51.100.60");
    expect((await joinOn(4, "198.51.100.61", room.code)).first).toEqual({ t: "error", reason: "friend-update" });
    expect(await room.next()).toEqual({ t: "error", reason: "update-required" });
    expect((await joinOn(3, "198.51.100.62", room.code)).first).toEqual({ t: "error", reason: "no-such-room" });
  });

  it("a friend on the other version is never counted as a wrong code: nine typos, then version misses, and the right code still knocks", async () => {
    // Round 11 review: only a code with no room behind it counts towards the
    // ten wrong codes; a friend on the other version typed a real code.
    for (let i = 0; i < 9; i++) {
      expect(await tryJoin(`2001:db8:e:1::${i + 1}`, "ZZZ999")).toEqual({ t: "error", reason: "no-such-room" });
    }
    // An older friend at a newer room, three times (the room keeps its code)...
    const newer = await roomOn(4, "198.51.100.80");
    for (let i = 0; i < 3; i++) {
      expect((await joinOn(3, `2001:db8:e:1::a${i}`, newer.code)).first).toEqual({ t: "error", reason: "update-required" });
      expect(await newer.next()).toEqual({ t: "knock-older" });
    }
    // ...and a newer friend at two older rooms (each closes and asks its maker to update).
    for (let i = 0; i < 2; i++) {
      const older = await roomOn(3, `198.51.100.8${i + 1}`);
      expect((await joinOn(4, `2001:db8:e:1::b${i}`, older.code)).first).toEqual({ t: "error", reason: "friend-update" });
      expect(await older.next()).toEqual({ t: "error", reason: "update-required" });
    }
    // The same home, the right version: it reaches the door, never "rate-limited".
    const { first } = await joinOn(4, "2001:db8:e:1::c0", newer.code);
    expect(first).toEqual({ t: "knock-wait" });
    expect((await newer.next()).t).toBe("knock");
  });

  it("a version 4 room passes its maker's head start for the friend to both; a version 3 room never carries one", async () => {
    for (const [v, want] of [[4, 1], [3, undefined]] as const) {
      const host = await client(`198.51.100.8${v}`);
      host.send({ ...createV(v), mode: { ...create.mode, guestHeadStart: 1 } });
      const created = await host.next();
      if (created.t !== "created") throw new Error(`expected created, got ${JSON.stringify(created)}`);
      const { guest } = await joinOn(v, `198.51.100.9${v}`, created.code);
      await answer(host, true);
      const a = await host.next();
      const b = await guest.next();
      for (const start of [a, b]) {
        expect(start.t).toBe("start");
        expect((start as { mode: { guestHeadStart?: number } }).mode.guestHeadStart).toBe(want);
      }
    }
  });

  it("any other version is told to update", async () => {
    const c = await client("198.51.100.70");
    c.send(createV(5));
    expect(await c.next()).toEqual({ t: "error", reason: "update-required" });
    c.send(createV(2));
    expect(await c.next()).toEqual({ t: "error", reason: "update-required" });
  });
});

describe("relay: Team up, two friends against the computer (version 4 only)", () => {
  const TEAM = { elixirRate: 1, mirror: false, teamFoe: 2 };

  async function teamRoom(v: number, mode: object, address: string): Promise<Client & { code: string }> {
    const host = await client(address);
    host.send({ t: "create", v, deck: HOST_DECK, mode, loadout: HOST });
    const created = await host.next();
    if (created.t !== "created") throw new Error(`expected created, got ${JSON.stringify(created)}`);
    return { ...host, code: created.code };
  }

  it("a version 4 team room: both friends' start names the computer's level, and the friend's moves reach the maker", async () => {
    const room = await teamRoom(4, TEAM, "198.51.100.80");
    const guest = await client("198.51.100.81");
    guest.send({ t: "join", v: 4, code: room.code, deck: GUEST_DECK, loadout: GUEST });
    expect(await guest.next()).toEqual({ t: "knock-wait" });
    await answer(room, true);
    const hostStart = await room.next();
    const guestStart = await guest.next();
    expect(hostStart).toMatchObject({ t: "start", role: "host", mode: { elixirRate: 1, mirror: false, teamFoe: 2 } });
    expect(guestStart).toMatchObject({ t: "start", role: "guest", mode: { teamFoe: 2 } });
    // The friend's frame reaches the maker as the friend's (the relay names the sender's seat).
    guest.send({ t: "frame", frame: { tick: 0, side: "player", commands: [{ side: "player", cardId: GUEST_DECK[0], x: 4, y: 26 }] } });
    expect(await room.next()).toEqual({
      t: "frame",
      frame: { tick: 0, side: "enemy", commands: [{ side: "enemy", cardId: GUEST_DECK[0], x: 4, y: 26 }] },
    });
  });

  it("a version 3 game never becomes a team game: its room plays as before", async () => {
    const room = await teamRoom(3, TEAM, "198.51.100.82");
    const guest = await client("198.51.100.83");
    guest.send({ t: "join", v: 3, code: room.code, deck: GUEST_DECK, loadout: GUEST });
    expect(await guest.next()).toEqual({ t: "knock-wait" });
    await answer(room, true);
    const start = await room.next();
    expect(start).toMatchObject({ t: "start", mode: { elixirRate: 1, mirror: false } });
    expect((start as Extract<ServerMsg, { t: "start" }>).mode).not.toHaveProperty("teamFoe");
  });

  it("a team game only at the normal Sparks rate, with a level the version knows", async () => {
    for (const [i, mode] of [
      { elixirRate: 3, mirror: false, teamFoe: 1 },
      { elixirRate: 1, mirror: true, teamFoe: 1 },
      { elixirRate: 1, mirror: false, crazy: true, teamFoe: 1 },
      { elixirRate: 1, mirror: false, teamFoe: 7 },
      { elixirRate: 1, mirror: false, teamFoe: "1" },
    ].entries()) {
      const c = await client(`198.51.100.9${i}`);
      c.send({ t: "create", v: 4, deck: HOST_DECK, mode, loadout: HOST });
      expect(await c.next(), JSON.stringify(mode)).toEqual({ t: "error", reason: "bad-message" });
      c.close();
    }
  });
});

// Last, after every test above has talked to the relay.
describe("relay: logs", () => {
  it("never write down a name, a nickname or a loadout, even at debug level", () => {
    expect(logs).toContain('"event":"create"');
    expect(logs).toContain('"event":"let-in"');
    expect(logs).not.toContain("QUOKKASECRET");
    expect(logs).not.toContain("WOMBATSECRET");
    expect(logs).not.toMatch(/"(loadout|nick|name|guest|hostLoadout|guestLoadout)"/);
  });
});
