import type { CardId } from "../game/cards";
import type { Side } from "../game/arena";
import type { TowerTroopId } from "../game/towers";
import type { AbilityId } from "../game/abilities";
import type { InputFrame } from "./lockstep";

/**
 * Wire protocol version. Handshakes (create, join, quick) must carry the
 * current `v`: a missing or different `v` gets `update-required` (see
 * validate.ts parseClientMsg); in-match messages carry none. Ship relay
 * changes before client changes. v3 is a hard break: sim v3
 * (src/game/version.ts) changed what a match computes, so a v2 page would
 * desync against a v3 one. Any SIM_VERSION change must bump this too.
 * v4 is sim v4 (round 11's rules update, S44).
 *
 * The relay welcomes more than one version at once (src/net/gameVersions.ts,
 * validate.ts parseRelayMsg): each room remembers its maker's version, and
 * only a page of the same version may join it. When versions differ, the
 * older page hears `update-required` and the newer one `friend-update` (or,
 * when it made the room, `knock-older`), so each child is told kindly who
 * needs to update (rooms.ts join).
 */
export const PROTOCOL_VERSION = 4;

/*
 * Nicknames and "Let them in?" changed how two players meet, not what a
 * match computes, so PROTOCOL_VERSION stayed 3 for them (it moves with
 * SIM_VERSION, and src/game/golden.test.ts pins both). Pages from before that change are
 * still turned away: every one of them sends a loadout with a typed `name`,
 * and the relay answers such a handshake `update-required` (validate.ts),
 * the same update path a wrong `v` takes. Paired with a current page, an
 * old one would show the wrong name and skip the host's question.
 */

/** Host drives the canonical `player` side; guest drives `enemy`. */
export type Role = "host" | "guest";

/** Game-mode settings the host chooses; both peers build the same match. */
export interface MatchMode {
  /** Flat elixir rate (1 normal, 3 triple, 7 mega). */
  elixirRate: number;
  /** Both players battle with the host's (random) deck. */
  mirror: boolean;
  /** Crazy mode: cards are scrambled from `seed`, identically on both peers. */
  crazy?: boolean;
  /**
   * A head start the room's maker gives the friend who joins (S44, version
   * 4 games): 1 a head start, 2 a big one; absent for none. It is shown on
   * both screens. The relay keeps it only for a version that knows it
   * (src/net/gameVersions.ts headStarts) and never in a quick match.
   */
  guestHeadStart?: 1 | 2;
  /**
   * Team up (S44, version 4 games): the two friends play on one side
   * against the computer, at this level (0 Warm-up to 4 Tough), chosen by
   * the room's maker. Absent in a game against each other. The relay keeps
   * it only for a version that knows it (src/net/gameVersions.ts
   * teamFoes), only at the normal Sparks rate with no mirror or crazy
   * cards and no head start (both friends are on one side), and never in
   * a quick match.
   */
  teamFoe?: number;
  /** Match seed. The relay always fills it (any client value is replaced). */
  seed?: number;
}

/**
 * Who a player is and how their side is set up for the match. There is no
 * name: the typed Profile name never leaves the tablet. Each tablet shows
 * `nick` in its own words (src/net/nicknames.ts).
 */
export interface Loadout {
  /** Nickname id, 0..NICK_COUNT-1 (src/net/nicknames.ts). */
  nick: number;
  /** Crest index, 0..11. */
  crest: number;
  tower: TowerTroopId;
  ability: AbilityId | null;
}

/** Why the relay refused or ended something. */
export type ErrorReason =
  | "bad-message"
  | "update-required"
  | "no-such-room"
  | "room-full"
  | "expired"
  | "rate-limited"
  | "server-restart"
  | "resume-failed"
  | "quick-disabled"
  /** The player who made the room said "Not now" (only the guest hears it). */
  | "not-now"
  /** The room closed while the guest waited to be let in. */
  | "room-closed"
  /** Our friend's game is older: they need to update before we can play (v4 pages and newer). */
  | "friend-update";

/**
 * Refusals the relay sends only to a page newer than version 3 (which
 * knows them; a version 3 page never hears one):
 *
 * - `friend-update`: to someone who typed a code whose room was made on an
 *   older game. The friend needs to update before the two can play; the
 *   friend, on the older game, hears `update-required`.
 */
export type NewerErrorReason = "friend-update";

/** What the host is shown about someone waiting at the door: nickname and crest only. */
export interface Visitor {
  nick: number;
  crest: number;
}

/** Messages a client sends to the relay. */
export type ClientMsg =
  | { t: "create"; v?: number; deck: CardId[]; mode: MatchMode; loadout?: Loadout }
  | { t: "join"; v?: number; code: string; deck: CardId[]; loadout?: Loadout }
  | { t: "quick"; v?: number; deck: CardId[]; loadout: Loadout; mode: MatchMode }
  /** The host's answer to the knock with this `id`: let them in, or not now. */
  | { t: "let-in"; id: number; yes: boolean }
  | { t: "cancel" }
  | { t: "frame"; v?: number; frame: InputFrame }
  | { t: "sync"; v?: number; tick: number; checksum: number }
  | { t: "ping"; at: number; rtt?: number }
  | { t: "rematch" }
  | { t: "leave" }
  | { t: "resume"; code: string; token: string; haveTick: number }
  | { t: "pause"; paused: boolean };

/** The match-start payload; also replayed inside `resumed`. */
export interface StartMsg {
  t: "start";
  role: Role;
  hostDeck: CardId[];
  guestDeck: CardId[];
  mode: MatchMode;
  /** Each side's loadout, or null when that client did not send one (v1). */
  hostLoadout: Loadout | null;
  guestLoadout: Loadout | null;
  /** Input delay in ticks, identical for both peers. */
  delay: number;
  /** Secret resume token for this seat; only ever sent to its owner. */
  token: string;
  /**
   * The room code, needed to resume. Quick-match players never saw a
   * `created`, so it comes with the start. Optional: older relays omit it.
   */
  code?: string;
}

/** Messages the relay sends to a client. */
export type ServerMsg =
  | { t: "created"; code: string; token: string }
  /** To the host: someone typed the code and waits to be let in (`id` names this knock). */
  | { t: "knock"; id: number; guest: Visitor | null }
  /** To the host: they left before an answer; the room is free again. */
  | { t: "knock-gone" }
  /** To the guest: the room exists and its host is being asked. */
  | { t: "knock-wait" }
  /**
   * To the host: a friend typed the code with an older game, and was told
   * to update. The room keeps waiting, so they can update and type the
   * code again. Only ever sent to a page newer than version 3.
   */
  | { t: "knock-older" }
  | StartMsg
  | { t: "queued"; position: number }
  | { t: "frame"; frame: InputFrame }
  | { t: "sync"; tick: number; checksum: number }
  | { t: "pong"; at: number }
  | { t: "peer-dropped"; graceSec: number }
  | { t: "peer-back" }
  | { t: "peer-left" }
  | { t: "peer-paused"; paused: boolean }
  | { t: "resumed"; frames: InputFrame[]; start: StartMsg }
  | { t: "rematch-wait" }
  | { t: "peer-rematch" }
  | { t: "error"; reason: ErrorReason | NewerErrorReason };

/** Both peers build the same canonical battle: host = player, guest = enemy. */
export function sideForRole(role: Role): Side {
  return role === "host" ? "player" : "enemy";
}
