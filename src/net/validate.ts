import { CARDS, isDeckable, type CardId } from "../game/cards";
import { ARENA_HEIGHT, ARENA_WIDTH, type Side } from "../game/arena";
import { TOWER_TROOP_IDS, type TowerTroopId } from "../game/towers";
import { ABILITY_IDS, type AbilityId } from "../game/abilities";
import type { DeployCommand, InputFrame } from "./lockstep";
import { NICK_COUNT, NO_NICK, isNickId } from "./nicknames";
import {
  PROTOCOL_VERSION,
  type ClientMsg,
  type ErrorReason,
  type Loadout,
  type MatchMode,
  type Visitor,
} from "./protocol";
import type { StartPayload } from "./roomClient";

/**
 * Untrusted-input gate for the relay. Everything a socket sends passes through
 * {@link parseClientMsg}, which either returns a fresh, well-formed message
 * (unknown fields stripped) or an error. Pure: no DOM, no Node APIs, so the
 * relay bundle stays small and the rules are unit-tested.
 *
 * The other direction uses the same rules: the page does not trust the relay
 * either ({@link cleanStartMsg} and the other clean* helpers at the end, used
 * by roomClient.ts), so a relay that misbehaves cannot put text on a kid's
 * screen or build the battle from a deck or mode the relay itself would refuse.
 *
 * Names: a loadout carries a nickname id, never words. The relay refuses a
 * loadout with any field beyond the four it knows (a `name` included), and
 * the page only ever shows the nickname its own edition makes from the id.
 */

/** Longest raw message we even try to parse (the socket caps at 4 KB too). */
export const MAX_MESSAGE_BYTES = 4096;
/** Elixir rates the online game modes use (classic/mirror/crazy 1x, triple, mega). */
export const ONLINE_ELIXIR_RATES: readonly number[] = [1, 3, 7];
/** Highest tick a frame or sync may name: ~9 hours at 30 Hz. */
export const MAX_TICK = 1_000_000;
export const MAX_COMMANDS_PER_FRAME = 3;
export const MAX_EMOTES_PER_FRAME = 2;
export const EMOTE_COUNT = 8;
export const CREST_COUNT = 12;
export const DECK_SIZE = 8;
/** Room codes: LION42 words, base32 fallbacks, with room for dashes. */
export const CODE_PATTERN = /^[A-Z0-9-]{3,12}$/;
const TOKEN_PATTERN = /^[0-9a-f]{32}$/;
/** Knock ids count up per room from 1 (rooms.ts); far more than one room ever sees. */
export const MAX_KNOCK_ID = 1_000_000;
/** The only fields a loadout may have: no room for typed words. */
const LOADOUT_KEYS: ReadonlySet<string> = new Set(["nick", "crest", "tower", "ability"]);

export type ParseError = { error: "bad-message" | "update-required" };

/**
 * Cards a player may bring online: every deckable card, so neither the
 * per-device champion nor a token (a Pebble Golem only a Stone Golem fields).
 */
export function playableCardIds(): ReadonlySet<string> {
  return new Set((Object.keys(CARDS) as CardId[]).filter(isDeckable));
}

type Obj = Record<string, unknown>;

class Bad extends Error {}

function fail(): never {
  throw new Bad();
}

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function int(v: unknown, lo: number, hi: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < lo || v > hi) fail();
  return v;
}

function num(v: unknown, lo: number, hi: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) fail();
  return v;
}

function bool(v: unknown): boolean {
  if (typeof v !== "boolean") fail();
  return v;
}

function side(v: unknown): Side {
  if (v !== "player" && v !== "enemy") fail();
  return v;
}

function code(v: unknown): string {
  if (typeof v !== "string") fail();
  const up = v.toUpperCase();
  if (!CODE_PATTERN.test(up)) fail();
  return up;
}

function deck(v: unknown, cardIds: ReadonlySet<string>): CardId[] {
  if (!Array.isArray(v) || v.length !== DECK_SIZE) fail();
  for (const id of v) {
    if (typeof id !== "string" || id === "champion" || !cardIds.has(id)) fail();
  }
  if (new Set(v).size !== DECK_SIZE) fail();
  return [...v] as CardId[];
}

/** Team up's computer levels (S44): 0 Warm-up to 4 Tough (gameVersions.ts V4.teamFoes). */
export const TEAM_FOE_LEVELS = 5;

function mode(v: unknown): MatchMode {
  if (!isObj(v)) fail();
  const elixirRate = num(v.elixirRate, 1, 7);
  if (!ONLINE_ELIXIR_RATES.includes(elixirRate)) fail();
  const out: MatchMode = { elixirRate, mirror: bool(v.mirror) };
  if (v.crazy !== undefined) out.crazy = bool(v.crazy);
  // The head start the room's maker gave the friend (S44): only the sizes
  // this game knows, else none. Both pages clean the same start the same
  // way, so both build the same battle.
  if (v.guestHeadStart === 1 || v.guestHeadStart === 2) out.guestHeadStart = v.guestHeadStart;
  // Team up (S44): a level this game knows, at the normal rate, as the relay keeps it.
  if (v.teamFoe !== undefined) {
    const foe = int(v.teamFoe, 0, TEAM_FOE_LEVELS - 1);
    if (elixirRate !== 1 || out.mirror || out.crazy) fail();
    // Two friends on one side: a team game never carries a head start (the relay never sends one).
    if (out.guestHeadStart !== undefined) fail();
    out.teamFoe = foe;
  }
  // Any client seed is dropped: the relay picks the match seed.
  return out;
}

/**
 * What one game version may bring to a friend game (src/net/gameVersions.ts),
 * as sets for checking: deck cards, tower troops, King's powers, Sparks rates.
 */
export interface VersionSets {
  cards: ReadonlySet<string>;
  towers: ReadonlySet<string>;
  abilities: ReadonlySet<string>;
  sparksRates: readonly number[];
  /** Head start sizes a room's maker may give (none before version 4). */
  headStarts: readonly number[];
  /** The computer's levels a team game may choose (none before version 4). */
  teamFoes?: readonly number[];
}

/** A version's plain lists as {@link VersionSets}. */
export function versionSets(rules: {
  cards: readonly string[];
  towers: readonly string[];
  abilities: readonly string[];
  sparksRates: readonly number[];
  headStarts?: readonly number[];
  teamFoes?: readonly number[];
}): VersionSets {
  return {
    cards: new Set(rules.cards),
    towers: new Set(rules.towers),
    abilities: new Set(rules.abilities),
    sparksRates: [...rules.sparksRates],
    headStarts: [...(rules.headStarts ?? [])],
    teamFoes: [...(rules.teamFoes ?? [])],
  };
}

/**
 * A handshake's mode, by its version's Sparks rates (the relay's own check
 * of {@link mode}). `headStarts`: the head start sizes this handshake may
 * give the friend (S44); a version without any (version 3) never keeps
 * one, so its rooms play exactly as before. 0 means none. `teamFoes`: the
 * computer's levels a team game (S44) of this version may choose; a
 * version without any (version 3), and a quick match, never keeps one, so
 * those rooms play exactly as before. A team game plays at the normal rate
 * with no mirror or crazy cards and no head start (the two friends are on
 * one side): anything else is a bad message.
 */
function modeIn(
  v: unknown,
  rates: readonly number[],
  headStarts: readonly number[] = [],
  teamFoes: readonly number[] = [],
): MatchMode {
  if (!isObj(v)) fail();
  const elixirRate = num(v.elixirRate, 1, 7);
  if (!rates.includes(elixirRate)) fail();
  const out: MatchMode = { elixirRate, mirror: bool(v.mirror) };
  if (v.crazy !== undefined) out.crazy = bool(v.crazy);
  if (headStarts.length > 0 && v.guestHeadStart !== undefined && v.guestHeadStart !== 0) {
    const h = int(v.guestHeadStart, 1, 2);
    if (!headStarts.includes(h)) fail();
    out.guestHeadStart = h as 1 | 2;
  }
  if (teamFoes.length > 0 && v.teamFoe !== undefined) {
    const foe = int(v.teamFoe, 0, 9);
    if (!teamFoes.includes(foe) || elixirRate !== 1 || out.mirror || out.crazy) fail();
    // Two friends on one side: a team game never carries a head start.
    if (out.guestHeadStart !== undefined) fail();
    out.teamFoe = foe;
  }
  // Any client seed is dropped: the relay picks the match seed.
  return out;
}

/**
 * A loadout from a page: a nickname id (a whole number in 0..NICK_COUNT-1),
 * a crest, a tower troop and an ability its version knows, and nothing
 * else. Any other field (a typed `name` most of all) refuses the whole
 * message, so no words a child typed can be stored or passed on.
 */
function loadout(v: unknown, rules: VersionSets): Loadout {
  if (!isObj(v)) fail();
  for (const key of Object.keys(v)) if (!LOADOUT_KEYS.has(key)) fail();
  const tower = v.tower;
  if (typeof tower !== "string" || !rules.towers.has(tower)) fail();
  const ability = v.ability;
  if (ability !== null && (typeof ability !== "string" || !rules.abilities.has(ability))) fail();
  return {
    nick: int(v.nick, 0, NICK_COUNT - 1),
    crest: int(v.crest, 0, CREST_COUNT - 1),
    tower: tower as TowerTroopId,
    ability: ability as AbilityId | null,
  };
}

function command(v: unknown, cardIds: ReadonlySet<string>): DeployCommand {
  if (!isObj(v)) fail();
  if (typeof v.cardId !== "string" || !cardIds.has(v.cardId)) fail();
  return {
    side: side(v.side),
    cardId: v.cardId as CardId,
    x: num(v.x, 0, ARENA_WIDTH),
    y: num(v.y, 0, ARENA_HEIGHT),
  };
}

function frame(v: unknown, cardIds: ReadonlySet<string>): InputFrame {
  if (!isObj(v)) fail();
  if (!Array.isArray(v.commands) || v.commands.length > MAX_COMMANDS_PER_FRAME) fail();
  const out: InputFrame = {
    tick: int(v.tick, 0, MAX_TICK),
    side: side(v.side),
    commands: v.commands.map((c) => command(c, cardIds)),
  };
  if (v.ability !== undefined && v.ability !== false) {
    if (v.ability !== true) fail();
    out.ability = true;
  }
  if (v.emotes !== undefined) {
    if (!Array.isArray(v.emotes) || v.emotes.length > MAX_EMOTES_PER_FRAME) fail();
    const emotes = v.emotes.map((e) => int(e, 0, EMOTE_COUNT - 1));
    if (emotes.length > 0) out.emotes = emotes;
  }
  return out;
}

/**
 * A loadout from a page older than nicknames: a typed `name` and no `nick`
 * (every such page sent one, even an empty one). It is never read.
 */
function isOldLoadout(v: unknown): boolean {
  return isObj(v) && "name" in v && !("nick" in v);
}

/** Copy `v` across when the client sent one (it is already checked). */
function withV<T extends object>(msg: T, v: number | undefined): T & { v?: number } {
  return v === undefined ? msg : { ...msg, v };
}

/** Messages that open a match: every current client stamps them with `v`. */
const HANDSHAKES = new Set(["create", "join", "quick"]);

/**
 * Parse and validate one raw client message. `cardIds` is the set of card ids
 * a deck may contain (see {@link playableCardIds}). A handshake (create, join,
 * quick) must carry the current `v`: a missing one is a v1 client, older than
 * versioning, and like any other version it gets `update-required` (pairing
 * it with a v3 page would desync). A handshake whose loadout has a typed
 * `name` and no `nick` comes from a page older than nicknames and "Let them
 * in?" (protocol.ts), and gets `update-required` too. In-match messages
 * carry no `v`; the handshake already vouched for the connection.
 * `headStarts`: the head start sizes a room's maker may give (S44), none
 * unless given (the in-memory test relay passes its version's from
 * gameVersions.ts). It is a parameter, not an import of that table, so the
 * page, which bundles this file, does not carry the table.
 */
export function parseClientMsg(raw: string, cardIds: ReadonlySet<string>, headStarts: readonly number[] = []): ClientMsg | ParseError {
  const own: VersionSets = {
    cards: cardIds,
    towers: new Set(TOWER_TROOP_IDS),
    abilities: new Set(ABILITY_IDS),
    sparksRates: ONLINE_ELIXIR_RATES,
    headStarts: [...headStarts],
  };
  return parseWith(raw, (v) => (v === PROTOCOL_VERSION ? own : undefined), cardIds);
}

/**
 * The relay's gate when it welcomes more than one game version (the server
 * is published before a new version of the game, so it takes both). A
 * handshake's `v` must be one of `versions`, and its deck, loadout and mode
 * are checked by that version's own lists: a version 3 page is held to
 * exactly version 3's rules, whatever later versions add. Any other `v`
 * (or none) gets `update-required`, as {@link parseClientMsg} answers.
 * In-match messages carry no `v`: a frame's cards are checked against every
 * welcomed version's, and the room then keeps each player to their own
 * deck (rooms.ts relayFrame), which their version's lists already checked.
 */
export function parseRelayMsg(raw: string, versions: ReadonlyMap<number, VersionSets>): ClientMsg | ParseError {
  return parseWith(raw, (v) => versions.get(v), frameCardsOf(versions));
}

/**
 * Every welcomed version's cards, per version table (a relay makes its table
 * once, at its start). Made on first use, so a page that never relays leaves
 * it out of its bundle.
 */
let FRAME_CARDS: WeakMap<ReadonlyMap<number, VersionSets>, ReadonlySet<string>> | null = null;

/**
 * The cards a frame may name: every welcomed version's, built once per
 * version table and kept (round 11 review: it was built again for every
 * message, about 30 a second per player).
 */
export function frameCardsOf(versions: ReadonlyMap<number, VersionSets>): ReadonlySet<string> {
  FRAME_CARDS ??= new WeakMap();
  let cards = FRAME_CARDS.get(versions);
  if (!cards) {
    const all = new Set<string>();
    for (const rules of versions.values()) for (const id of rules.cards) all.add(id);
    cards = all;
    FRAME_CARDS.set(versions, cards);
  }
  return cards;
}

function parseWith(
  raw: string,
  rulesFor: (v: number) => VersionSets | undefined,
  frameCards: ReadonlySet<string>,
): ClientMsg | ParseError {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_BYTES) return { error: "bad-message" };
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return { error: "bad-message" };
  }
  if (!isObj(m) || typeof m.t !== "string") return { error: "bad-message" };
  let rules: VersionSets | undefined;
  if (m.v !== undefined) {
    if (typeof m.v !== "number") return { error: "bad-message" };
    rules = rulesFor(m.v);
    if (!rules) return { error: "update-required" };
  } else if (HANDSHAKES.has(m.t)) {
    return { error: "update-required" };
  }
  if (HANDSHAKES.has(m.t) && isOldLoadout(m.loadout)) return { error: "update-required" };
  const v = m.v as number | undefined;
  try {
    // A handshake always has its version's rules (checked above).
    const own = (): VersionSets => rules ?? fail();
    switch (m.t) {
      case "create": {
        const r = own();
        const msg: ClientMsg = withV(
          { t: "create" as const, deck: deck(m.deck, r.cards), mode: modeIn(m.mode, r.sparksRates, r.headStarts, r.teamFoes) },
          v,
        );
        if (m.loadout !== undefined) msg.loadout = loadout(m.loadout, r);
        return msg;
      }
      case "join": {
        const r = own();
        const msg: ClientMsg = withV({ t: "join" as const, code: code(m.code), deck: deck(m.deck, r.cards) }, v);
        if (m.loadout !== undefined) msg.loadout = loadout(m.loadout, r);
        return msg;
      }
      case "quick": {
        const r = own();
        return withV(
          { t: "quick" as const, deck: deck(m.deck, r.cards), loadout: loadout(m.loadout, r), mode: modeIn(m.mode, r.sparksRates) },
          v,
        );
      }
      case "frame":
        return withV({ t: "frame" as const, frame: frame(m.frame, frameCards) }, v);
      case "sync":
        return withV({ t: "sync" as const, tick: int(m.tick, 0, MAX_TICK), checksum: int(m.checksum, 0, 0xffffffff) }, v);
      case "ping": {
        const msg: ClientMsg = { t: "ping", at: num(m.at, -Number.MAX_VALUE, Number.MAX_VALUE) };
        if (m.rtt !== undefined) msg.rtt = num(m.rtt, 0, 60_000);
        return msg;
      }
      case "resume": {
        if (typeof m.token !== "string" || !TOKEN_PATTERN.test(m.token)) fail();
        return { t: "resume", code: code(m.code), token: m.token, haveTick: int(m.haveTick, -1, MAX_TICK) };
      }
      case "pause":
        return { t: "pause", paused: bool(m.paused) };
      case "let-in":
        return { t: "let-in", id: int(m.id, 1, MAX_KNOCK_ID), yes: bool(m.yes) };
      case "cancel":
      case "rematch":
      case "leave":
        return { t: m.t };
      default:
        return { error: "bad-message" };
    }
  } catch (e) {
    if (e instanceof Bad) return { error: "bad-message" };
    throw e;
  }
}

/** Narrowing helper for callers of {@link parseClientMsg}. */
export function isParseError(r: ClientMsg | ParseError): r is ParseError {
  return "error" in r;
}

// ---- Relay to page ------------------------------------------------------------
//
// What the page accepts from the relay mirrors what the relay accepts from a
// page (above) and what rooms.ts sends. Anything the battle is built from
// (role, decks, mode, delay) must be exactly right, or the whole message is
// broken; anything only shown (a name, a crest) is cleaned to something safe.

/** The relay's input delay range: rooms.ts inputDelay clamps to it. */
export const MIN_INPUT_DELAY = 3;
export const MAX_INPUT_DELAY = 10;
/** The delay when the relay names none (an old relay): rooms.ts DEFAULT_DELAY. */
export const DEFAULT_INPUT_DELAY = 4;
/** Match seeds are integers in [0, 2^31) (server/relay.ts: randomInt(2 ** 31)). */
export const MAX_SEED = 2 ** 31 - 1;
/** A dropped peer's resume grace in seconds (rooms.ts GRACE_SEC), and the most we believe. */
export const DEFAULT_GRACE_SEC = 20;
export const MAX_GRACE_SEC = 60;
/** The relay's own cap on a reported round trip (ping `rtt`, above). */
export const MAX_RTT_MS = 60_000;

const ERROR_REASONS: ReadonlySet<string> = new Set<ErrorReason>([
  "bad-message",
  "update-required",
  "no-such-room",
  "room-full",
  "expired",
  "rate-limited",
  "server-restart",
  "resume-failed",
  "quick-disabled",
  "not-now",
  "room-closed",
  "friend-update",
]);

/** Run a validator; null instead of the internal failure. */
function attempt<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch (e) {
    if (e instanceof Bad) return null;
    throw e;
  }
}

/** A nickname id from the relay, or NO_NICK (shown as "Friend") when it is not one. */
export function cleanNick(v: unknown): number {
  return isNickId(v) ? v : NO_NICK;
}

/** A crest index from the relay, or 0 (the first crest) when it is not one. */
function cleanCrest(v: unknown): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < CREST_COUNT ? v : 0;
}

/**
 * A loadout as the relay passed it on, safe to show: a nickname id (else
 * NO_NICK), a crest index in 0..CREST_COUNT-1 (else 0), a known tower troop
 * (else the first, the default) and a known ability (else none). Any other
 * field, text included, is dropped: the page never shows words the relay
 * sends. Anything that is not an object (null, or an old relay leaving it
 * out) is no loadout at all.
 */
export function cleanLoadout(v: unknown): Loadout | null {
  if (!isObj(v)) return null;
  const tower = v.tower;
  const ability = v.ability;
  return {
    nick: cleanNick(v.nick),
    crest: cleanCrest(v.crest),
    tower: typeof tower === "string" && (TOWER_TROOP_IDS as string[]).includes(tower) ? (tower as TowerTroopId) : TOWER_TROOP_IDS[0],
    ability: typeof ability === "string" && (ABILITY_IDS as string[]).includes(ability) ? (ability as AbilityId) : null,
  };
}

/**
 * A knock from the relay: its id (1..MAX_KNOCK_ID; null means the message
 * is broken and is dropped) and who waits, nickname and crest only, or null
 * when the relay names nobody.
 */
export function cleanKnock(id: unknown, guest: unknown): { id: number; guest: Visitor | null } | null {
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > MAX_KNOCK_ID) return null;
  return { id, guest: isObj(guest) ? { nick: cleanNick(guest.nick), crest: cleanCrest(guest.crest) } : null };
}

/** A room code from the relay, upper-cased, or null when it is not one. */
export function cleanRoomCode(v: unknown): string | null {
  return attempt(() => code(v));
}

/** A resume token from the relay, or "" when it is not one (the seat then cannot resume). */
export function cleanToken(v: unknown): string {
  return typeof v === "string" && TOKEN_PATTERN.test(v) ? v : "";
}

/** The relay's mode: a mode the relay accepts, plus the seed it dealt. */
function startMode(v: unknown): MatchMode {
  const out = mode(v);
  const seed = (v as Obj).seed;
  if (seed !== undefined) out.seed = int(seed, 0, MAX_SEED);
  return out;
}

/**
 * A `start` message (also the one replayed inside `resumed`), checked and
 * cleaned, or null when it is broken: a role other than host or guest, a
 * deck that is not DECK_SIZE different playable cards, a mode the relay
 * would refuse, or a delay outside the relay's range. Loadouts are cleaned
 * with {@link cleanLoadout}; a bad token or room code only turns resuming
 * off. Old relays that leave out delay, token or code get the defaults.
 */
export function cleanStartMsg(v: unknown, cardIds: ReadonlySet<string> = playableCardIds()): StartPayload | null {
  if (!isObj(v)) return null;
  return attempt(() => {
    if (v.role !== "host" && v.role !== "guest") fail();
    return {
      role: v.role,
      hostDeck: deck(v.hostDeck, cardIds),
      guestDeck: deck(v.guestDeck, cardIds),
      mode: startMode(v.mode),
      hostLoadout: cleanLoadout(v.hostLoadout),
      guestLoadout: cleanLoadout(v.guestLoadout),
      delay: v.delay === undefined ? DEFAULT_INPUT_DELAY : int(v.delay, MIN_INPUT_DELAY, MAX_INPUT_DELAY),
      token: cleanToken(v.token),
      code: v.code === undefined || v.code === null ? null : cleanRoomCode(v.code),
    };
  });
}

/** A frame the relay forwarded, by the rules the relay checked it with, or null. */
export function cleanFrame(v: unknown, cardIds: ReadonlySet<string> = playableCardIds()): InputFrame | null {
  return attempt(() => frame(v, cardIds));
}

/** A sync digest from the relay, or null. */
export function cleanSync(tick: unknown, checksum: unknown): { tick: number; checksum: number } | null {
  return attempt(() => ({ tick: int(tick, 0, MAX_TICK), checksum: int(checksum, 0, 0xffffffff) }));
}

/** A peer's resume grace (whole seconds, 0..MAX_GRACE_SEC); the relay's default when it is not a number. */
export function cleanGraceSec(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return DEFAULT_GRACE_SEC;
  return Math.min(MAX_GRACE_SEC, Math.max(0, Math.round(v)));
}

/** A relay refusal the page knows; anything else reads as "bad-message". */
export function cleanErrorReason(v: unknown): ErrorReason {
  return typeof v === "string" && ERROR_REASONS.has(v) ? (v as ErrorReason) : "bad-message";
}
