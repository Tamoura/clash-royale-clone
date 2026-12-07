/**
 * The server welcomes two game versions at once (S44): version 3 (the game
 * up to round 10) and version 4 (the rules update). Each version meets only
 * its own; when a room's maker and the friend who typed its code run
 * different versions, nobody waits at the door and each side is told who
 * needs to update. Version 3 is held to exactly version 3's lists, whatever
 * version 4 adds.
 */
import { describe, expect, it } from "vitest";
import { GAME_VERSIONS, V3, V3_CARDS, V4, V4_NEW_CARDS } from "./gameVersions";
import { RoomHub, type Outbound } from "./rooms";
import type { CardId } from "../game/cards";
import { CARDS, isDeckable } from "../game/cards";
import { TOWER_TROOP_IDS } from "../game/towers";
import { ABILITY_IDS } from "../game/abilities";
import type { Loadout, ServerMsg } from "./protocol";
import { ONLINE_ELIXIR_RATES, frameCardsOf, parseRelayMsg, playableCardIds, versionSets, type VersionSets } from "./validate";

const DECK_A = ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"] as CardId[];
const DECK_B = ["wizard", "witch", "skeletons", "gargoyles", "valkyrie", "hog-rider", "cannon", "zap"] as CardId[];
const MODE = { elixirRate: 1, mirror: false };
const HOST: Loadout = { nick: 777, crest: 2, tower: "duchess", ability: "rally" };
const GUEST: Loadout = { nick: 12, crest: 9, tower: "cannoneer", ability: null };

const VERSIONS: ReadonlyMap<number, VersionSets> = new Map([...GAME_VERSIONS].map(([v, r]) => [v, versionSets(r)] as const));
const parse = (m: unknown) => parseRelayMsg(JSON.stringify(m), VERSIONS);

function hub(): RoomHub {
  let n = 0;
  let t = 0;
  return new RoomHub(() => ["LION42", "BEAR17", "WOLF88"][n++ % 3], {
    now: () => 1_000_000,
    rng: () => 0.5,
    token: () => (++t).toString(16).padStart(32, "0"),
    seed: () => 4242,
  });
}

const to = (out: Outbound[], conn: string): ServerMsg[] => out.filter((o) => o.to === conn).map((o) => o.msg);

/** host1 makes a room on version `hv`; guest1 types its code on version `gv`. */
function meet(hv: number, gv: number) {
  const h = hub();
  const created = h.create("host1", DECK_A, MODE, { loadout: HOST, v: hv });
  const code = (created[0].msg as { code: string }).code;
  const joined = h.join("guest1", code, DECK_B, { loadout: GUEST, v: gv });
  return { h, code, joined };
}

describe("the versions the server welcomes", () => {
  it("are 3 and 4, oldest first", () => {
    expect([...GAME_VERSIONS.keys()]).toEqual([3, 4]);
    expect(GAME_VERSIONS.get(3)).toBe(V3);
    expect(GAME_VERSIONS.get(4)).toBe(V4);
  });

  it("version 3's lists are frozen: round 10's 41 deckable cards, three tower troops, three King's powers, rates 1, 3, 7", () => {
    expect(V3_CARDS).toHaveLength(41);
    expect(new Set(V3_CARDS).size).toBe(41);
    expect(Object.isFrozen(V3_CARDS)).toBe(true);
    expect(V3.towers).toEqual(["princess", "cannoneer", "duchess"]);
    expect(V3.abilities).toEqual(["rally", "restore", "salvo"]);
    expect(V3.sparksRates).toEqual([1, 3, 7]);
  });

  it("every version 3 card is still in the game, and can still be put in a deck (cards are never taken away)", () => {
    for (const id of V3_CARDS) {
      expect(CARDS[id as CardId], id).toBeDefined();
      expect(isDeckable(id as CardId), id).toBe(true);
    }
  });

  it("version 4's card list holds every deck card the game has, and only new cards past them (add a new card's id to V4_NEW_CARDS)", () => {
    // The server is published before the game that brings version 4's new
    // cards, so here the list may run ahead of the game's own cards, never
    // behind it. The game's branch checks the two lists are exactly equal
    // (src/game/newCards.test.ts).
    const game = [...playableCardIds()];
    for (const id of game) expect(V4.cards, id).toContain(id);
    for (const id of V4.cards) if (!game.includes(id)) expect(V4_NEW_CARDS, id).toContain(id);
    expect(V4.cards).toEqual([...V3_CARDS, ...V4_NEW_CARDS]);
    expect(new Set(V4.cards).size).toBe(V4.cards.length);
    for (const id of V4_NEW_CARDS) expect(V3_CARDS, id).not.toContain(id);
  });

  it("version 4's tower troops, King's powers and rates are the game's own", () => {
    expect([...V4.towers]).toEqual([...TOWER_TROOP_IDS]);
    expect([...V4.abilities]).toEqual([...ABILITY_IDS]);
    expect([...V4.sparksRates]).toEqual([...ONLINE_ELIXIR_RATES]);
  });
});

describe("the server's gate takes each version by its own lists", () => {
  for (const v of [3, 4]) {
    it(`a version ${v} create, join and quick pass, stamped with their version`, () => {
      expect(parse({ t: "create", v, deck: DECK_A, mode: MODE, loadout: HOST })).toEqual({ t: "create", v, deck: DECK_A, mode: MODE, loadout: HOST });
      expect(parse({ t: "join", v, code: "lion42", deck: DECK_B, loadout: GUEST })).toEqual({ t: "join", v, code: "LION42", deck: DECK_B, loadout: GUEST });
      expect(parse({ t: "quick", v, deck: DECK_A, mode: MODE, loadout: HOST })).toEqual({ t: "quick", v, deck: DECK_A, mode: MODE, loadout: HOST });
    });
  }

  it("any other version (or none) is told to update, as before", () => {
    for (const v of [1, 2, 5, 99]) {
      expect(parse({ t: "create", v, deck: DECK_A, mode: MODE, loadout: HOST })).toEqual({ error: "update-required" });
      expect(parse({ t: "join", v, code: "LION42", deck: DECK_B, loadout: GUEST })).toEqual({ error: "update-required" });
    }
    expect(parse({ t: "create", deck: DECK_A, mode: MODE, loadout: HOST })).toEqual({ error: "update-required" });
    expect(parse({ t: "create", v: "4", deck: DECK_A, mode: MODE, loadout: HOST })).toEqual({ error: "bad-message" });
  });

  it("a card only version 4 knows is refused in a version 3 deck, and taken in a version 4 deck", () => {
    // A stand-in: a version 4 list with one more card than version 3's.
    const v4 = versionSets({ ...V4, cards: [...V4.cards, "astronomer"] });
    const versions = new Map([[3, versionSets(V3)], [4, v4]]);
    const deck = [...DECK_A.slice(0, 7), "astronomer"];
    expect(parseRelayMsg(JSON.stringify({ t: "create", v: 3, deck, mode: MODE, loadout: HOST }), versions)).toEqual({ error: "bad-message" });
    expect(parseRelayMsg(JSON.stringify({ t: "create", v: 4, deck, mode: MODE, loadout: HOST }), versions)).toMatchObject({ t: "create", v: 4, deck });
    // A frame carries no version: any welcomed version's card passes the
    // gate, and the room then keeps each player to their own deck.
    const f = { t: "frame", frame: { tick: 3, side: "player", commands: [{ side: "player", cardId: "astronomer", x: 4, y: 20 }] } };
    expect(parseRelayMsg(JSON.stringify(f), versions)).toMatchObject({ t: "frame" });
    expect(parseRelayMsg(JSON.stringify({ ...f, frame: { ...f.frame, commands: [{ side: "player", cardId: "dragon-king", x: 4, y: 20 }] } }), versions)).toEqual({
      error: "bad-message",
    });
  });

  it("a tower troop or King's power only version 4 knows is refused in a version 3 loadout", () => {
    const v4 = versionSets({ ...V4, towers: [...V4.towers, "falconer"], abilities: [...V4.abilities, "lane-shield"] });
    const versions = new Map([[3, versionSets(V3)], [4, v4]]);
    for (const loadout of [{ ...HOST, tower: "falconer" }, { ...HOST, ability: "lane-shield" }]) {
      expect(parseRelayMsg(JSON.stringify({ t: "create", v: 3, deck: DECK_A, mode: MODE, loadout }), versions)).toEqual({ error: "bad-message" });
      expect(parseRelayMsg(JSON.stringify({ t: "create", v: 4, deck: DECK_A, mode: MODE, loadout }), versions)).toMatchObject({ t: "create", loadout });
    }
  });

  it("keeps every check it had: sizes, typed names, extra loadout fields, the champion, rates", () => {
    const bad: unknown[] = [
      { t: "create", v: 4, deck: [...DECK_A.slice(0, 7), "champion"], mode: MODE, loadout: HOST },
      { t: "create", v: 3, deck: DECK_A.slice(0, 7), mode: MODE, loadout: HOST },
      { t: "create", v: 4, deck: DECK_A, mode: { elixirRate: 2, mirror: false }, loadout: HOST },
      { t: "join", v: 3, code: "LION42", deck: DECK_B, loadout: { ...GUEST, title: "Sara" } },
      { t: "join", v: 4, code: "LI ON", deck: DECK_B, loadout: GUEST },
    ];
    for (const m of bad) expect(parse(m), JSON.stringify(m)).toEqual({ error: "bad-message" });
    expect(parse({ t: "join", v: 4, code: "LION42", deck: DECK_B, loadout: { name: "Sara", crest: 1, tower: "princess", ability: null } })).toEqual({
      error: "update-required",
    });
    expect(parseRelayMsg("x".repeat(5000), VERSIONS)).toEqual({ error: "bad-message" });
  });
});

describe("Team up (S44): two friends against the computer, version 4 only", () => {
  const TEAM = { elixirRate: 1, mirror: false, teamFoe: 1 };

  it("version 3 has no team games (frozen); version 4 has the computer's five levels", () => {
    expect(V3.teamFoes).toEqual([]);
    expect(Object.isFrozen(V3.teamFoes)).toBe(true);
    expect(V4.teamFoes).toEqual([0, 1, 2, 3, 4]);
  });

  it("a version 4 room keeps its level; a version 3 room drops it and plays as before", () => {
    expect(parse({ t: "create", v: 4, deck: DECK_A, mode: TEAM, loadout: HOST })).toEqual({ t: "create", v: 4, deck: DECK_A, mode: TEAM, loadout: HOST });
    for (const foe of [0, 4]) {
      expect(parse({ t: "create", v: 4, deck: DECK_A, mode: { ...TEAM, teamFoe: foe }, loadout: HOST })).toMatchObject({ mode: { teamFoe: foe } });
    }
    expect(parse({ t: "create", v: 3, deck: DECK_A, mode: TEAM, loadout: HOST })).toEqual({ t: "create", v: 3, deck: DECK_A, mode: MODE, loadout: HOST });
  });

  it("a quick match is never a team game", () => {
    expect(parse({ t: "quick", v: 4, deck: DECK_A, mode: TEAM, loadout: HOST })).toEqual({ t: "quick", v: 4, deck: DECK_A, mode: MODE, loadout: HOST });
  });

  it("a team game is at the normal Sparks rate, with no mirror or crazy cards, and a level the version knows", () => {
    for (const mode of [
      { ...TEAM, elixirRate: 3 },
      { ...TEAM, mirror: true },
      { ...TEAM, crazy: true },
      { ...TEAM, teamFoe: 5 },
      { ...TEAM, teamFoe: -1 },
      { ...TEAM, teamFoe: 1.5 },
      { ...TEAM, teamFoe: "1" },
      { ...TEAM, teamFoe: null },
    ]) {
      expect(parse({ t: "create", v: 4, deck: DECK_A, mode, loadout: HOST }), JSON.stringify(mode)).toEqual({ error: "bad-message" });
    }
    // crazy: false is plain Normal Sparks.
    expect(parse({ t: "create", v: 4, deck: DECK_A, mode: { ...TEAM, crazy: false }, loadout: HOST })).toMatchObject({ mode: { teamFoe: 1 } });
  });

  it("a team game never carries a head start: the two friends are on one side", () => {
    for (const guestHeadStart of [1, 2]) {
      expect(parse({ t: "create", v: 4, deck: DECK_A, mode: { ...TEAM, guestHeadStart }, loadout: HOST })).toEqual({ error: "bad-message" });
    }
    // "None" is no head start at all, so the team game stands.
    const m = parse({ t: "create", v: 4, deck: DECK_A, mode: { ...TEAM, guestHeadStart: 0 }, loadout: HOST }) as unknown as { mode: Record<string, unknown> };
    expect(m.mode).toEqual(TEAM);
    // A version 3 room drops both and plays exactly as before.
    expect(parse({ t: "create", v: 3, deck: DECK_A, mode: { ...TEAM, guestHeadStart: 2 }, loadout: HOST })).toMatchObject({ mode: MODE });
  });

  it("a team room meets only version 4: the start names the level for both, and a rematch keeps it", () => {
    const h = hub();
    const code = (h.create("host1", DECK_A, TEAM, { loadout: HOST, v: 4 })[0].msg as { code: string }).code;
    expect(to(h.join("old", code, DECK_B, { loadout: GUEST, v: 3 }), "old")).toEqual([{ t: "error", reason: "update-required" }]);
    h.join("guest1", code, DECK_B, { loadout: GUEST, v: 4 });
    const start = h.letIn("host1", 1, true);
    expect(to(start, "host1")[0]).toMatchObject({ t: "start", role: "host", mode: { teamFoe: 1, seed: 4242 } });
    expect(to(start, "guest1")[0]).toMatchObject({ t: "start", role: "guest", mode: { teamFoe: 1, seed: 4242 } });
    h.requestRematch("host1");
    const again = h.requestRematch("guest1");
    expect(to(again, "guest1")[0]).toMatchObject({ t: "start", mode: { teamFoe: 1 } });
  });
});

describe("rooms by version", () => {
  it("version 3 meets version 3 exactly as before: a knock, Let them in?, then the start", () => {
    const { h, code, joined } = meet(3, 3);
    expect(to(joined, "host1")).toEqual([{ t: "knock", id: 1, guest: { nick: 12, crest: 9 } }]);
    expect(to(joined, "guest1")).toEqual([{ t: "knock-wait" }]);
    const start = h.letIn("host1", 1, true);
    expect(to(start, "host1")[0]).toMatchObject({ t: "start", role: "host", hostDeck: DECK_A, guestDeck: DECK_B, code });
    expect(to(start, "guest1")[0]).toMatchObject({ t: "start", role: "guest" });
  });

  it("version 4 meets version 4 the same way", () => {
    const { h, joined } = meet(4, 4);
    expect(to(joined, "host1")[0]).toMatchObject({ t: "knock", id: 1 });
    expect(to(joined, "guest1")).toEqual([{ t: "knock-wait" }]);
    expect(to(h.letIn("host1", 1, true), "guest1")[0]).toMatchObject({ t: "start", role: "guest" });
  });

  it("a version 4 room and a version 3 friend: the friend is told to update, the room keeps waiting with its code", () => {
    const { h, code, joined } = meet(4, 3);
    expect(to(joined, "guest1")).toEqual([{ t: "error", reason: "update-required" }]);
    expect(to(joined, "host1")).toEqual([{ t: "knock-older" }]);
    expect(h.stats()).toMatchObject({ rooms: 1, knocks: 0 });
    // The friend updates and types the same code again: now they knock.
    const again = h.join("guest2", code, DECK_B, { loadout: GUEST, v: 4 });
    expect(to(again, "host1")[0]).toMatchObject({ t: "knock" });
    expect(to(h.letIn("host1", 1, true), "guest2")[0]).toMatchObject({ t: "start", role: "guest" });
  });

  it("a version 3 room and a version 4 friend: the friend hears their friend needs to update, the room's maker is told to update", () => {
    const { h, code, joined } = meet(3, 4);
    expect(to(joined, "guest1")).toEqual([{ t: "error", reason: "friend-update" }]);
    expect(to(joined, "host1")).toEqual([{ t: "error", reason: "update-required" }]);
    // The older page gives up its room on update-required; the server closes it too.
    expect(h.stats()).toMatchObject({ rooms: 0, knocks: 0 });
    expect(to(h.join("guest2", code, DECK_B, { loadout: GUEST, v: 3 }), "guest2")).toEqual([{ t: "error", reason: "no-such-room" }]);
    // The maker's own goodbye afterwards changes nothing.
    expect(h.leave("host1")).toEqual([]);
  });

  it("a version miss never reaches the door: no knock, and a full room still says full", () => {
    const { h, code } = meet(4, 4);
    expect(to(h.join("guest2", code, DECK_B, { loadout: GUEST, v: 3 }), "guest2")).toEqual([{ t: "error", reason: "room-full" }]);
  });

  it("quick match only pairs the same version", () => {
    const h = hub();
    expect(to(h.quick("a", DECK_A, MODE, { loadout: HOST, v: 3 }), "a")).toEqual([{ t: "queued", position: 1 }]);
    expect(to(h.quick("b", DECK_B, MODE, { loadout: GUEST, v: 4 }), "b")).toEqual([{ t: "queued", position: 1 }]);
    expect(to(h.quick("c", DECK_B, MODE, { loadout: GUEST, v: 4 }), "c")[0]).toMatchObject({ t: "start", role: "guest" });
    expect(to(h.quick("d", DECK_B, MODE, { loadout: GUEST, v: 3 }), "d")[0]).toMatchObject({ t: "start", role: "guest" });
  });
});

/**
 * A head start (S44): the room's maker may give the friend who joins one,
 * in a version 4 game only. The server passes it on to both in the start
 * (both screens show it, and both build the same battle from it); a version
 * 3 game never carries one, so version 3 plays exactly as before.
 */
describe("a head start in a friend game", () => {
  const createMsg = (v: number, guestHeadStart?: unknown) => ({
    t: "create",
    v,
    deck: DECK_A,
    mode: { ...MODE, ...(guestHeadStart === undefined ? {} : { guestHeadStart }) },
    loadout: HOST,
  });

  it("version 3 has no head start sizes; version 4 has two (frozen)", () => {
    expect(V3.headStarts).toEqual([]);
    expect(Object.isFrozen(V3.headStarts)).toBe(true);
    expect(V4.headStarts).toEqual([1, 2]);
    expect(Object.isFrozen(V4.headStarts)).toBe(true);
  });

  it("a version 4 room keeps the head start its maker chose; none is none", () => {
    for (const h of [1, 2]) expect(parse(createMsg(4, h))).toMatchObject({ t: "create", mode: { guestHeadStart: h } });
    for (const h of [undefined, 0]) {
      const m = parse(createMsg(4, h)) as unknown as { mode: Record<string, unknown> };
      expect("guestHeadStart" in m.mode).toBe(false);
    }
  });

  it("a version 4 room with a size it does not know is refused as a bad message", () => {
    for (const h of [3, -1, 1.5, "2", true, null]) expect(parse(createMsg(4, h))).toEqual({ error: "bad-message" });
  });

  it("a version 3 room never keeps one, whatever it sends: it plays exactly as before", () => {
    for (const h of [1, 2, 3, "x"]) {
      const m = parse(createMsg(3, h)) as unknown as { mode: Record<string, unknown> };
      expect(m.mode).toEqual(MODE);
    }
  });

  it("quick match never carries one (nobody chose it for a stranger)", () => {
    const m = parse({ t: "quick", v: 4, deck: DECK_A, loadout: HOST, mode: { ...MODE, guestHeadStart: 2 } }) as unknown as { mode: Record<string, unknown> };
    expect(m.mode).toEqual(MODE);
  });

  it("both sides' start carries it, and a rematch keeps it", () => {
    const h = hub();
    const parsed = parse(createMsg(4, 2)) as unknown as { mode: typeof MODE & { guestHeadStart: 2 } };
    const created = h.create("host1", DECK_A, parsed.mode, { loadout: HOST, v: 4 });
    const code = (created[0].msg as { code: string }).code;
    h.join("guest1", code, DECK_B, { loadout: GUEST, v: 4 });
    const started = h.letIn("host1", 1, true);
    expect(to(started, "host1")[0]).toMatchObject({ t: "start", mode: { guestHeadStart: 2 } });
    expect(to(started, "guest1")[0]).toMatchObject({ t: "start", mode: { guestHeadStart: 2 } });
    h.rematch("host1");
    const again = h.rematch("guest1");
    expect(to(again, "guest1").find((m) => m.t === "start")).toMatchObject({ mode: { guestHeadStart: 2 } });
  });
});

describe("the cards a frame may name, built once (round 11 review)", () => {
  it("is every welcomed version's cards, and the same set for every message", () => {
    const a = frameCardsOf(VERSIONS);
    expect(frameCardsOf(VERSIONS)).toBe(a);
    for (const id of [...V3_CARDS, ...V4_NEW_CARDS]) expect(a.has(id), id).toBe(true);
    // Another table has its own.
    const v3only = new Map<number, VersionSets>([...VERSIONS].filter(([v]) => v === 3));
    expect(frameCardsOf(v3only)).not.toBe(a);
    for (const id of V4_NEW_CARDS) expect(frameCardsOf(v3only).has(id), id).toBe(false);
  });
});
