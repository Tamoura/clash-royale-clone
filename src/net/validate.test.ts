import { describe, expect, it } from "vitest";
import { DEFAULT_DECK } from "../game/cards";
import { NICK_COUNT } from "./nicknames";
import { PROTOCOL_VERSION } from "./protocol";
import { parseClientMsg, playableCardIds } from "./validate";

const IDS = playableCardIds();
const DECK = [...DEFAULT_DECK];
const MODE = { elixirRate: 1, mirror: false };
const LOADOUT = { nick: 1234, crest: 3, tower: "cannoneer", ability: "salvo" };
/** What every page from before nicknames sent: a typed name and no nickname id. */
const OLD_LOADOUT = { name: "Sara", crest: 3, tower: "cannoneer", ability: "salvo" };
const parse = (m: unknown): ReturnType<typeof parseClientMsg> =>
  parseClientMsg(typeof m === "string" ? m : JSON.stringify(m), IDS);
const frameMsg = (frame: object): ReturnType<typeof parseClientMsg> =>
  parse({ t: "frame", frame: { tick: 5, side: "player", commands: [], ...frame } });
const cmd = (x = 9, y = 20, cardId = "knight") => ({ side: "player", cardId, x, y });

describe("parseClientMsg fuzz cases", () => {
  const BAD: [string, unknown][] = [
    ["null", "null"],
    ["an array", "[]"],
    ["a join with no code or deck", JSON.stringify({ t: "join", v: PROTOCOL_VERSION })],
    ["not JSON", "{t:create"],
    ["a number", "42"],
    ["an unknown type", { t: "explode" }],
    ["a non-string type", { t: 7 }],
    ["a 7-card deck", { t: "create", v: PROTOCOL_VERSION, deck: DECK.slice(0, 7), mode: MODE }],
    ["a 9-card deck", { t: "create", v: PROTOCOL_VERSION, deck: [...DECK, "zap"], mode: MODE }],
    ["a duplicate card", { t: "create", v: PROTOCOL_VERSION, deck: [...DECK.slice(0, 7), DECK[0]], mode: MODE }],
    ["a champion deck", { t: "create", v: PROTOCOL_VERSION, deck: [...DECK.slice(0, 7), "champion"], mode: MODE }],
    ["an unknown card", { t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: [...DECK.slice(0, 7), "dragon-king"] }],
    ["a mode with an unused elixir rate", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: { elixirRate: 1000, mirror: false } }],
    ["a mode with a string mirror", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: { elixirRate: 1, mirror: "yes" } }],
    ["a mode with a numeric crazy", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: { elixirRate: 3, mirror: false, crazy: 1 } }],
    ["a code with spaces", { t: "join", v: PROTOCOL_VERSION, code: "LI ON", deck: DECK }],
    ["a too-long code", { t: "join", v: PROTOCOL_VERSION, code: "ABCDEFGHIJKLM", deck: DECK }],
    ["a bad tower", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, tower: "wizard" } }],
    ["a bad ability", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, ability: "nuke" } }],
    ["a crest of 12", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, crest: 12 } }],
    ["a non-string name", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, name: 5 } }],
    ["a typed name next to a nickname", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, name: "Sara" } }],
    ["a loadout with any extra field", { t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: DECK, loadout: { ...LOADOUT, title: "Sara" } }],
    ["a loadout with no nickname", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { crest: 3, tower: "cannoneer", ability: null } }],
    ["a nickname id past the list", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, nick: NICK_COUNT } }],
    ["a negative nickname id", { t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, nick: -1 } }],
    ["a fractional nickname id", { t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: DECK, loadout: { ...LOADOUT, nick: 1.5 } }],
    ["a nickname as text", { t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: DECK, loadout: { ...LOADOUT, nick: "Brave Lion 12" } }],
    ["a let-in with knock id 0", { t: "let-in", id: 0, yes: true }],
    ["a let-in with a fractional id", { t: "let-in", id: 1.5, yes: true }],
    ["a let-in with a string answer", { t: "let-in", id: 1, yes: "yes" }],
    ["a let-in with no answer", { t: "let-in", id: 1 }],
    ["a quick with no loadout", { t: "quick", v: PROTOCOL_VERSION, deck: DECK, mode: MODE }],
    ["a frame without a frame", { t: "frame" }],
    ["a fractional tick", { t: "frame", frame: { tick: 1.5, side: "player", commands: [] } }],
    ["a tick past 1e6", { t: "frame", frame: { tick: 1_000_001, side: "player", commands: [] } }],
    ["a negative tick", { t: "frame", frame: { tick: -1, side: "player", commands: [] } }],
    ["a bad side", { t: "frame", frame: { tick: 1, side: "both", commands: [] } }],
    ["4 commands", { t: "frame", frame: { tick: 1, side: "player", commands: [cmd(), cmd(), cmd(), cmd()] } }],
    ["x off the arena", { t: "frame", frame: { tick: 1, side: "player", commands: [cmd(18.01)] } }],
    ["y below the arena", { t: "frame", frame: { tick: 1, side: "player", commands: [cmd(9, -0.5)] } }],
    ["a command with an unknown card", { t: "frame", frame: { tick: 1, side: "player", commands: [cmd(9, 20, "champion")] } }],
    ["3 emotes", { t: "frame", frame: { tick: 1, side: "player", commands: [], emotes: [1, 2, 3] } }],
    ["emote 8", { t: "frame", frame: { tick: 1, side: "player", commands: [], emotes: [8] } }],
    ["a string ability flag", { t: "frame", frame: { tick: 1, side: "player", commands: [], ability: "yes" } }],
    ["a float checksum", { t: "sync", tick: 30, checksum: 1.5 }],
    ["a resume with a short token", { t: "resume", code: "LION42", token: "abc", haveTick: 0 }],
    ["a pause with no flag", { t: "pause" }],
    ["a ping with no time", { t: "ping" }],
    ["a string version", { t: "create", v: "2", deck: DECK, mode: MODE }],
    ["a 200KB string", JSON.stringify({ t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, pad: "x".repeat(200_000) })],
  ];
  for (const [name, raw] of BAD) {
    it(`rejects ${name}`, () => {
      expect(parse(raw)).toEqual({ error: "bad-message" });
    });
  }

  it("rejects NaN and Infinity coordinates (as JSON cannot carry them, they arrive as null or strings)", () => {
    expect(frameMsg({ commands: [{ ...cmd(), y: NaN }] })).toEqual({ error: "bad-message" });
    expect(parse('{"t":"frame","frame":{"tick":1,"side":"player","commands":[{"side":"player","cardId":"knight","x":9,"y":"NaN"}]}}')).toEqual({
      error: "bad-message",
    });
    expect(frameMsg({ commands: [{ ...cmd(), x: Infinity }] })).toEqual({ error: "bad-message" });
  });
});

describe("parseClientMsg versioning", () => {
  it("asks an explicit v1 or v2 client (or a newer one) to update", () => {
    expect(parse({ t: "create", v: 1, deck: DECK, mode: MODE })).toEqual({ error: "update-required" });
    // v2 pages run the pre-v3 sim: pairing one with a v3 page would desync.
    expect(parse({ t: "create", v: 2, deck: DECK, mode: MODE })).toEqual({ error: "update-required" });
    expect(parse({ t: "join", v: 2, code: "LION42", deck: DECK })).toEqual({ error: "update-required" });
    expect(parse({ t: "frame", v: PROTOCOL_VERSION + 1, frame: { tick: 1, side: "player", commands: [] } })).toEqual({
      error: "update-required",
    });
  });

  it("asks a handshake with no v (a v1 client, older than versioning) to update", () => {
    expect(parse({ t: "create", deck: DECK, mode: MODE })).toEqual({ error: "update-required" });
    expect(parse({ t: "create", deck: DECK, mode: MODE, loadout: LOADOUT })).toEqual({ error: "update-required" });
    expect(parse({ t: "join", code: "lion", deck: DECK })).toEqual({ error: "update-required" });
    expect(parse({ t: "quick", deck: DECK, mode: MODE, loadout: LOADOUT })).toEqual({ error: "update-required" });
  });

  it("takes in-match messages without v (the handshake already checked it)", () => {
    expect(parse({ t: "frame", frame: { tick: 1, side: "player", commands: [] } })).toMatchObject({ t: "frame" });
    expect(parse({ t: "sync", tick: 30, checksum: 7 })).toEqual({ t: "sync", tick: 30, checksum: 7 });
    expect(parse({ t: "rematch" })).toEqual({ t: "rematch" });
  });

  it("asks a page from before nicknames (a loadout with a typed name, no nickname id) to update", () => {
    expect(parse({ t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: OLD_LOADOUT })).toEqual({ error: "update-required" });
    expect(parse({ t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: DECK, loadout: OLD_LOADOUT })).toEqual({
      error: "update-required",
    });
    expect(parse({ t: "join", v: PROTOCOL_VERSION, code: "LION42", deck: DECK, loadout: { ...OLD_LOADOUT, name: "" } })).toEqual({
      error: "update-required",
    });
    expect(parse({ t: "quick", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: OLD_LOADOUT })).toEqual({ error: "update-required" });
  });

  it("keeps v when it is current", () => {
    expect(parse({ t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE })).toMatchObject({ v: PROTOCOL_VERSION });
  });
});

describe("parseClientMsg accepts and normalises good messages", () => {
  it("a current-version create with a loadout, dropping unknown fields and client seeds", () => {
    const out = parse({
      t: "create",
      v: PROTOCOL_VERSION,
      deck: DECK,
      mode: { elixirRate: 7, mirror: false, crazy: true, seed: 99, junk: 1 },
      loadout: LOADOUT,
      extra: "ignored",
    });
    expect(out).toEqual({
      t: "create",
      v: PROTOCOL_VERSION,
      deck: DECK,
      mode: { elixirRate: 7, mirror: false, crazy: true },
      loadout: { nick: 1234, crest: 3, tower: "cannoneer", ability: "salvo" },
    });
  });

  it("a join with the first and the last nickname id", () => {
    for (const nick of [0, NICK_COUNT - 1]) {
      expect(parse({ t: "join", v: PROTOCOL_VERSION, code: "lion42", deck: DECK, loadout: { ...LOADOUT, nick } })).toEqual({
        t: "join",
        v: PROTOCOL_VERSION,
        code: "LION42",
        deck: DECK,
        loadout: { ...LOADOUT, nick },
      });
    }
  });

  it("the host's answer to a knock", () => {
    expect(parse({ t: "let-in", id: 3, yes: true, junk: "x" })).toEqual({ t: "let-in", id: 3, yes: true });
    expect(parse({ t: "let-in", id: 1, yes: false })).toEqual({ t: "let-in", id: 1, yes: false });
  });

  it("a quick match and a null ability", () => {
    expect(parse({ t: "quick", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, ability: null } })).toEqual({
      t: "quick",
      v: PROTOCOL_VERSION,
      deck: DECK,
      mode: MODE,
      loadout: { ...LOADOUT, ability: null },
    });
  });

  it("frames with commands at the arena edges, an ability flag and emotes", () => {
    const frame = { tick: 1_000_000, side: "enemy", commands: [cmd(0, 0), cmd(18, 32)], ability: true, emotes: [0, 7] };
    expect(frameMsg(frame)).toEqual({ t: "frame", frame });
    // false and empty extras are dropped rather than rejected.
    expect(frameMsg({ ability: false, emotes: [] })).toEqual({
      t: "frame",
      frame: { tick: 5, side: "player", commands: [] },
    });
  });

  it("the small control messages", () => {
    expect(parse({ t: "sync", tick: 30, checksum: 0xffffffff })).toEqual({ t: "sync", tick: 30, checksum: 0xffffffff });
    expect(parse({ t: "ping", at: 123.5, rtt: 42 })).toEqual({ t: "ping", at: 123.5, rtt: 42 });
    expect(parse({ t: "pause", paused: true })).toEqual({ t: "pause", paused: true });
    expect(parse({ t: "cancel", junk: 1 })).toEqual({ t: "cancel" });
    expect(parse({ t: "rematch" })).toEqual({ t: "rematch" });
    expect(parse({ t: "leave" })).toEqual({ t: "leave" });
    const token = "0123456789abcdef0123456789abcdef";
    expect(parse({ t: "resume", code: "lion42", token, haveTick: -1 })).toEqual({
      t: "resume",
      code: "LION42",
      token,
      haveTick: -1,
    });
  });
});

// The relay once kept a cleaned typed name (letters, digits, space, _ and
// -, at most 12). It now takes no name at all: only a nickname id.
describe("no typed name reaches the relay's rooms", () => {
  it("never puts a name, or any text, in a parsed loadout", () => {
    for (const t of ["create", "join", "quick"] as const) {
      const out = parse({ t, v: PROTOCOL_VERSION, code: "LION42", deck: DECK, mode: MODE, loadout: LOADOUT });
      expect(out).toHaveProperty("loadout");
      const loadout = (out as unknown as { loadout: Record<string, unknown> }).loadout;
      expect(Object.keys(loadout).sort()).toEqual(["ability", "crest", "nick", "tower"]);
      expect(typeof loadout.nick).toBe("number");
    }
  });

  it("refuses every way of slipping text into a loadout", () => {
    for (const extra of [{ name: "Omar" }, { name: "" }, { nickname: "Omar" }, { nick: "Omar" }, { label: "سارة" }]) {
      expect(parse({ t: "create", v: PROTOCOL_VERSION, deck: DECK, mode: MODE, loadout: { ...LOADOUT, ...extra } })).toEqual({
        error: "bad-message",
      });
    }
  });
});
