/**
 * OnlineSession: one player's whole online experience, from dialling the
 * relay to the last frame of a rematch. It wraps a RoomClient (the socket)
 * and a Lockstep (the tick scheduler) and drives the shared simulation.
 *
 * It owns no DOM: the lobby, the overlay and main.ts read {@link view} and
 * subscribe to the callbacks, and tests drive it with fake sockets.
 *
 * What it adds over the raw transport:
 * - pending spend: a queued deploy reserves its card and elixir until the
 *   lockstep executes it, so rapid taps can never overspend;
 * - stall tracking: 25 s without the peer's input ends the match;
 * - resume: a socket that dies mid-match is redialled with backoff and the
 *   seat reclaimed with its token; missed frames are replayed and the sim
 *   fast-forwards headless;
 * - drift checks: a checksum every second, a mismatch ends the match as
 *   "no contest" for both players;
 * - "Let them in?": a joiner waits at the door until the host answers
 *   ({@link OnlineSession.answer}); "Not now" sends them away and the room
 *   keeps its code;
 * - rematch (including the peer's offer), pause relaying and RTT;
 * - honest endings: a forfeit closes the room at once but keeps the match
 *   on screen (so the app settles it as an online loss), and an opponent
 *   who quits is told apart from one who dropped or closed the page;
 * - Team up (S44): when the start names a computer level (`teamFoe`), both
 *   friends play on the player side (the room's maker in seat 0, the
 *   friend in seat 1, each with their own hand and Sparks) against the
 *   computer, which runs inside the lockstep from the match seed, so both
 *   tablets see the same plays (src/game/team.ts). A team game waits
 *   calmly while a friend reads the first-time guide, and nothing the
 *   network does ends it: when the teammate is gone for good (left,
 *   dropped past the grace, stalled, or the games stopped matching), this
 *   tablet plays on alone against the computer.
 */
import { useAbility } from "../game/abilities";
import type { Side } from "../game/arena";
import { createBattle, deployCard, effectiveCard, seatState, type BattleState, type Seat } from "../game/battle";
import { tickBot, type BotProfile, type BotState } from "../game/bot";
import { crazyCards, setCardOverrides, type CardId } from "../game/cards";
import { applySetup } from "../game/setup";
import { tick } from "../game/sim";
import { createTeamBattle, teamFoeAlone } from "../game/team";
import { friendStart } from "../match/twists";
import { stateChecksum } from "./checksum";
import { Lockstep, type DeployCommand, type InputFrame } from "./lockstep";
import { sideForRole, type ErrorReason, type Loadout, type MatchMode, type Role, type Visitor } from "./protocol";
import { RoomClient, type NetSocket, type StartPayload } from "./roomClient";

export const SIM_DT = 1 / 30;
/** Ticks between drift checksums (one a second). */
export const SYNC_EVERY = 30;
/** Seconds without the peer's input before the match is called off. */
export const STALL_LIMIT_MS = 25_000;
/**
 * The guest gives up a little later than the host, so when both sides stall
 * at once only one of them can call the other gone (the other gets peer-left
 * while stalled and ends as no contest).
 */
const GUEST_STALL_EXTRA_MS = 3000;
/** Delays before each resume attempt after the socket drops mid-match. */
export const RESUME_BACKOFF_MS: readonly number[] = [500, 1000, 2000, 3000, 4000];
/** The relay keeps a dropped seat for 20 s; stop trying a little before. */
export const RESUME_DEADLINE_MS = 18_000;
/** A match socket that has been silent this long is dead: take the resume path. */
export const DEAD_SOCKET_MS = 6000;
/** A page that has not stepped for this long was frozen or hidden. */
const FROZEN_MS = 2000;
/** Stalled this long (with no word from the relay) counts as the stalled side. */
const STALLED_SIDE_MS = 2000;
/** Most ticks run in one step() while catching up after a resume. */
export const CATCH_UP_TICKS = 600;
/** One emote per this many milliseconds. */
export const EMOTE_GAP_MS = 2000;
/** The relay accepts at most this many deploys in one frame. */
const MAX_COMMANDS_PER_FRAME = 3;
/** Own frames kept for re-sending after a resume. */
const OWN_FRAME_HISTORY = 160;
/** A desync is announced, then the room is left after this long (ms). */
const DESYNC_LEAVE_MS = 3000;
/** Normal frames never bank more than this many ticks of wall time. */
const MAX_BACKLOG_TICKS = 3;
/**
 * A team game's start waits this long for the teammate's first move (they
 * may be reading the first-time guide) before this tablet plays on alone.
 */
export const TEAM_START_WAIT_MS = 120_000;

/** Why a match (or the attempt to start one) ended. */
export type EndReason =
  | "finished" // the battle reached its result
  | "opponent-left" // the peer left, dropped for good or stalled 25 s: you win
  | "desync" // checksums disagreed: no contest
  | "no-contest" // both sides stalled or the page was frozen: nobody wins
  | "connection-lost" // our socket died and could not resume
  | "left" // we left on purpose
  | "forfeit" // we gave up: a loss
  | "server-restart"
  | "expired";

/**
 * How the opponent quit, for the winner's result screen:
 * - "gave-up": they left mid-match while connected and on screen (Forfeit,
 *   the only way out of a running match);
 * - "left": they were paused, dropped or stalled first (closed the page,
 *   lost the link), or they left after the match ended.
 */
export type OpponentExit = "gave-up" | "left";

/** Lobby-stage failures: relay errors plus "unreachable" (socket never worked). */
export type FailReason = ErrorReason | "unreachable";

/**
 * What just happened at the door of a waiting room (host): we let someone
 * in (the start is on its way), we said "Not now", they left before an
 * answer, or a friend with an older game typed the code and was told to
 * update (the code still works once they have). Absent while nobody has
 * come.
 */
export type DoorNote = "letting-in" | "not-now" | "left" | "older";

type LobbyView =
  | { t: "connecting" }
  | { t: "waiting"; code: string; after?: DoorNote }
  /** Host: someone typed the code; "Let them in?" (answer with {@link OnlineSession.answer}). */
  | { t: "asked"; code: string; id: number; guest: Visitor | null }
  /** Guest: at the door, waiting for the host's answer. */
  | { t: "knocking" }
  | { t: "queued"; position: number };

export type SessionView =
  | { t: "idle" }
  | LobbyView
  | { t: "failed"; reason: FailReason }
  | { t: "playing" }
  | { t: "stalled"; ms: number }
  /** Team up: the teammate has not made their first move yet (reading the guide, getting ready). */
  | { t: "teamWait"; ms: number }
  | { t: "peerDropped"; graceLeft: number }
  | { t: "peerPaused" }
  | { t: "reconnecting"; attempt: number }
  | { t: "rematchWait" }
  | { t: "ended"; reason: EndReason };

/** Everything the UI needs when a match (or a rematch) begins. */
export interface MatchInfo {
  battle: BattleState;
  side: Side;
  role: Role;
  mode: MatchMode;
  me: Loadout | null;
  opponent: Loadout | null;
  /** 1 for the first match with this opponent, 2 for the first rematch… */
  round: number;
  /**
   * Team up (S44): the computer's level (0 Warm-up to 4 Tough), our seat
   * (0 the room's maker, 1 the friend) and the teammate's loadout (also
   * `opponent`, which in a team game is the teammate). Null in a game
   * against each other.
   */
  team: { level: number; seat: Seat; mate: Loadout | null } | null;
}

/** Why a team game plays on without the teammate (they left, dropped, stalled, or the games stopped matching). */
export type AloneReason = "left" | "stalled" | "desync" | "lost";

export type DeployVerdict = "ok" | "pending" | "no-elixir" | "not-in-hand" | "busy" | "not-playing";

export interface SessionOpts {
  url: string;
  loadout: Loadout;
  /** Opens a socket to the relay (default: the browser WebSocket). */
  connect?: (url: string) => NetSocket;
  /** Millisecond clock (default performance.now). */
  now?: () => number;
  /**
   * Team up: the computer's profile for a level (0 Warm-up to 4 Tough;
   * match/online.ts passes the ladder's own tiers). Both tablets run the
   * same game version, so they pick the same one.
   */
  teamFoe?: (level: number) => BotProfile;
}

interface Reservation {
  cardId: CardId;
  cost: number;
  /** Execution tick, once the frame carrying it has been produced. */
  tick: number | null;
}

/** Small seeded PRNG (mulberry32): identical sequences on every engine. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The computer's profile for a level when the app names none (tests): the ladder's Fair pace. */
const FALLBACK_TEAM_FOE: BotProfile = { thinkInterval: 4, pushAt: 10, mistakeRate: 0.25, spellIQ: 1.5, reactionDelay: 1 };

/**
 * Build the team battle both friends simulate (Team up, S44): both on the
 * player side, the room's maker in seat 0 and the friend in seat 1, the
 * team's tower troop and King's power from the maker's loadout, and the
 * computer on the enemy side at the chosen level, seeded from the relay's
 * seed. No card levels, no Crazy scramble.
 */
export function buildTeamOnline(
  start: StartPayload,
  foe: (level: number) => BotProfile = () => FALLBACK_TEAM_FOE,
): { battle: BattleState; bot: BotState; level: BotProfile } {
  setCardOverrides(null);
  const host = start.hostLoadout;
  const level = foe(start.mode.teamFoe ?? 0);
  const built = createTeamBattle({
    hostDeck: start.hostDeck,
    guestDeck: start.guestDeck,
    tower: host?.tower,
    ability: host?.ability ?? null,
    foe: level,
    seed: start.mode.seed ?? 1,
  });
  return { ...built, level };
}

/**
 * Build the canonical battle both peers simulate: host = player, guest =
 * enemy, no card levels, each side's tower troop and ability from its
 * loadout, Crazy's scramble rolled from the relay's seed, and the head
 * start the host gave the guest, if any (S44).
 */
export function buildOnlineBattle(start: StartPayload): BattleState {
  const mode = start.mode;
  setCardOverrides(mode.crazy ? crazyCards(mulberry32(mode.seed ?? 1)) : null);
  const enemyDeck = mode.mirror ? start.hostDeck : start.guestDeck;
  const host = start.hostLoadout;
  const guest = start.guestLoadout;
  const battle = createBattle(
    start.hostDeck,
    enemyDeck,
    {},
    mode.elixirRate,
    { player: host?.tower, enemy: guest?.tower },
    { player: host?.ability ?? null, enemy: guest?.ability ?? null },
  );
  // A head start the host gave the guest (S44, match/twists.ts): shown on both screens.
  applySetup(battle, friendStart(mode.guestHeadStart ?? 0));
  return battle;
}

const defaultConnect = (url: string): NetSocket => new WebSocket(url) as unknown as NetSocket;

export class OnlineSession {
  /** Any change worth redrawing (state, queue position, RTT…). */
  onChange: ((s: OnlineSession) => void) | null = null;
  /** A match or rematch is built; the UI should show it. */
  onMatch: ((m: MatchInfo) => void) | null = null;
  /**
   * An emote lands on this tick (render only): the side it shows on, and
   * whether it is ours (in a team game both friends are on one side).
   */
  onEmote: ((side: Side, emote: number, mine: boolean) => void) | null = null;
  /** Team up: the teammate is gone for good; this tablet plays on alone. */
  onTeamAlone: ((why: AloneReason) => void) | null = null;

  private readonly url: string;
  private readonly loadout: Loadout;
  private readonly connect: (url: string) => NetSocket;
  private readonly now: () => number;
  private readonly teamFoe: ((level: number) => BotProfile) | undefined;

  private client: RoomClient | null = null;
  private phase: "idle" | "lobby" | "match" | "rematchWait" | "ended" | "failed" = "idle";
  private lobby: LobbyView = { t: "connecting" };
  private failReason: FailReason = "unreachable";
  private endReason: EndReason = "finished";
  private leaving = false;

  // ---- Match state
  private ls: Lockstep | null = null;
  private start: StartPayload | null = null;
  private code: string | null = null;
  private token = "";
  private round = 0;
  private acc = 0;
  private stallMs = 0;
  private catchingUp = false;
  private lastPeerTick = -1;
  private ownFrames: InputFrame[] = [];
  private reservations: Reservation[] = [];
  private abilityTick: number | null | undefined = undefined; // undefined: none pending
  /** Deploys queued since the last outgoing frame (the relay caps a frame at 3). */
  private queuedSinceFrame = 0;
  private lastStepAt: number | null = null;
  private localPaused = false;
  private dropAt: number | null = null;
  private lastEmoteAt = -Infinity;
  private readonly mySums = new Map<number, number>();
  private readonly peerSums = new Map<number, number>();
  /** Drift checks this match that both peers agreed on. */
  agreedSyncs = 0;

  // ---- Peer and connection health
  private peerDroppedAt: number | null = null;
  private peerGraceSec = 0;
  private peerPaused = false;
  /** The peer is gone for good (left, or never coming back). */
  private peerGone = false;
  /** How the peer quit (null while they are here, or when we left first). */
  private peerExit: OpponentExit | null = null;
  /** The peer asked for a rematch after the last match. */
  private peerRematch = false;
  /** This session came from the quick-match queue (a stranger, not a friend). */
  private quickPairing = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private desyncTimer: ReturnType<typeof setTimeout> | null = null;

  // ---- Team up (S44)
  /** The computer, in a team game (null otherwise). */
  private bot: BotState | null = null;
  /** The level the two chose, as one player's computer plays it (for playing on alone). */
  private botLevel: BotProfile | null = null;
  /** The lockstep's side for our frames: our role's (in a team game, not the battle side). */
  private wireSide: Side = "player";
  /** The teammate made a move of their own (past the opening frames). */
  private mateStarted = false;
  /** Why we play on alone, once the teammate is gone for good. */
  private aloneWhy: AloneReason | null = null;
  /** The step from which we played on alone (the computer at one player's pace), or null. */
  aloneAt: number | null = null;

  battle: BattleState | null = null;
  side: Side = "player";
  /** Whose hand and Sparks we play: 1 for the friend in a team game, else 0. */
  seat: Seat = 0;

  constructor(opts: SessionOpts) {
    this.url = opts.url;
    this.loadout = opts.loadout;
    this.connect = opts.connect ?? defaultConnect;
    this.now = opts.now ?? (() => performance.now());
    this.teamFoe = opts.teamFoe;
  }

  // ---- Lobby -------------------------------------------------------------

  /** Host a friend room; the code arrives as view {t:'waiting'}. */
  create(deck: CardId[], mode: MatchMode): void {
    this.quickPairing = false;
    this.dial().create(deck, mode, this.loadout);
  }

  /** Join a friend's room by code. */
  join(code: string, deck: CardId[]): void {
    this.quickPairing = false;
    this.code = code.trim().toUpperCase();
    this.dial().join(this.code, deck, this.loadout);
  }

  /**
   * Enter the quick-match queue. Developer-only: online play is
   * friends-only, so no screen calls this (src/ui/friendsOnly.test.ts) and
   * the relay refuses it ("quick-disabled") unless QUICK_MATCH=on.
   */
  quick(deck: CardId[], mode: MatchMode): void {
    this.quickPairing = true;
    this.dial().quick(deck, this.loadout, mode);
  }

  /**
   * Host: answer "Let them in?" for the knock on screen. Yes lets them in
   * (the relay then starts the match for both); no ("Not now") sends them
   * away kindly, and the room keeps waiting with the same code. False when
   * nobody is asking.
   */
  answer(yes: boolean): boolean {
    const asked = this.lobby;
    if (this.phase !== "lobby" || asked.t !== "asked" || !this.client) return false;
    this.client.letIn(asked.id, yes);
    this.lobby = { t: "waiting", code: asked.code, after: yes ? "letting-in" : "not-now" };
    this.changed();
    return true;
  }

  /** Leave on purpose, from any state. Safe to call twice. */
  leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.clearTimers();
    if (this.phase !== "ended" && this.phase !== "failed") {
      this.phase = "ended";
      this.endReason = "left";
    }
    // `leave` also takes us out of the quick-match queue.
    const c = this.client;
    this.client = null;
    c?.leave();
    this.changed();
  }

  /**
   * Give up the running match: the peer wins, we take the loss. The room is
   * left at once (the peer is told, every timer stops, nothing more is
   * sent), but the match stays on screen: {@link inMatch} and {@link side}
   * hold until {@link leave}, so the app settles the finish as an online
   * loss for the right seat. Outside a running match this is just leave().
   */
  forfeit(): void {
    if (this.leaving) return;
    // A team game has no one to give up to: leaving it is just leaving
    // (the teammate plays on), and it is never a loss.
    if (this.phase !== "match" || !this.battle || this.team) {
      this.leave();
      return;
    }
    if (!this.battle.result) this.declareWinner(this.side === "player" ? "enemy" : "player");
    this.clearTimers();
    this.phase = "ended";
    this.endReason = "forfeit";
    this.reservations = [];
    this.peerRematch = false;
    this.leaveQuietly();
    this.changed();
  }

  /** Ask for a rematch after a finished match. False if that can't happen. */
  rematch(): boolean {
    if (!this.canRematch()) return false;
    this.phase = "rematchWait";
    this.client!.rematch();
    this.changed();
    return true;
  }

  /** The other player asked for a rematch after the match (and is still here). */
  get peerWantsRematch(): boolean {
    return this.peerRematch && this.canRematch();
  }

  /** How the opponent quit, or null while they are here (see {@link OpponentExit}). */
  get opponentExit(): OpponentExit | null {
    return this.peerExit;
  }

  /** Paired by the quick-match queue (a stranger), not by a friend's code. */
  get quickMatch(): boolean {
    return this.quickPairing;
  }

  /** A rematch is still possible: the match finished and both are here. */
  canRematch(): boolean {
    return (
      this.phase === "ended" && this.endReason === "finished" && !this.peerGone && !this.leaving && this.client !== null
    );
  }

  /** Tell the peer this page was hidden or shown again. */
  setPaused(paused: boolean): void {
    this.localPaused = paused;
    if (this.phase === "match") {
      this.client?.pause(paused);
      if (!paused) this.client?.markHeard();
    }
  }

  // ---- Reading ---------------------------------------------------------

  /** What the UI should show right now. */
  view(): SessionView {
    switch (this.phase) {
      case "idle":
        return { t: "idle" };
      case "lobby":
        return this.lobby;
      case "failed":
        return { t: "failed", reason: this.failReason };
      case "rematchWait":
        return { t: "rematchWait" };
      case "ended":
        return { t: "ended", reason: this.endReason };
      case "match":
        if (this.reconnectAttempt > 0) return { t: "reconnecting", attempt: this.reconnectAttempt };
        if (this.peerDroppedAt !== null) {
          const left = this.peerGraceSec - (this.now() - this.peerDroppedAt) / 1000;
          return { t: "peerDropped", graceLeft: Math.max(0, Math.ceil(left)) };
        }
        if (this.peerPaused) return { t: "peerPaused" };
        if (this.stallMs > 0) return this.team && !this.mateStarted ? { t: "teamWait", ms: this.stallMs } : { t: "stalled", ms: this.stallMs };
        return { t: "playing" };
    }
  }

  /** In a match, or past one that has not been left yet. */
  get inMatch(): boolean {
    return this.battle !== null && !this.leaving;
  }

  /** The next tick to simulate. */
  get tick(): number {
    return this.ls?.tick ?? 0;
  }

  /** Median round trip to the relay (ms), or null before the first pong. */
  get rtt(): number | null {
    return this.client?.rtt ?? null;
  }

  /** The other player's loadout: the opponent, or in a team game the teammate. */
  get opponent(): Loadout | null {
    if (!this.start) return null;
    return this.start.role === "host" ? this.start.guestLoadout : this.start.hostLoadout;
  }

  /** A team game (Team up, S44): both friends against the computer. */
  get team(): boolean {
    return this.start?.mode.teamFoe !== undefined;
  }

  /** The computer's level in a team game (0 Warm-up to 4 Tough), else null. */
  get teamLevel(): number | null {
    return this.start?.mode.teamFoe ?? null;
  }

  /** Why a team game plays on without the teammate, or null while they are here. */
  get playingAlone(): AloneReason | null {
    return this.aloneWhy;
  }

  get matchMode(): MatchMode | null {
    return this.start?.mode ?? null;
  }

  /** Elixir promised to queued deploys that have not executed yet. */
  reserved(): number {
    let sum = 0;
    for (const r of this.reservations) sum += r.cost;
    return sum;
  }

  /** The card is queued and waiting for its tick. */
  isPending(cardId: CardId): boolean {
    return this.reservations.some((r) => r.cardId === cardId);
  }

  // ---- Input -----------------------------------------------------------

  /**
   * Schedule a local deploy. The card and its elixir stay reserved until the
   * lockstep executes it, so a second tap on the same card, or a card the
   * remaining (unreserved) elixir can't cover, is refused here.
   */
  queueDeploy(cardId: CardId, x: number, y: number): DeployVerdict {
    const battle = this.battle;
    if (!this.ls || !battle || this.phase !== "match" || battle.result) return "not-playing";
    // Our own hand and Sparks: in a team game, our seat's.
    const me = seatState(battle, this.side, this.seat);
    if (!me || !me.hand.cards.includes(cardId)) return "not-in-hand";
    if (this.isPending(cardId)) return "pending";
    if (this.queuedSinceFrame >= MAX_COMMANDS_PER_FRAME) return "busy";
    const eff = effectiveCard(battle, this.side, cardId, this.seat);
    if (!eff) return "not-in-hand";
    if (me.elixir.amount - this.reserved() < eff.cost) return "no-elixir";
    // On the wire a deploy names our role's side; a team game maps it to our seat (runTick).
    const cmd: DeployCommand = { side: this.wireSide, cardId, x, y };
    this.ls.queue(cmd);
    this.queuedSinceFrame++;
    this.reservations.push({ cardId, cost: eff.cost, tick: null });
    return "ok";
  }

  /** Fire the King's ability on the next frame. False if it isn't ready. */
  queueAbility(): boolean {
    const battle = this.battle;
    if (!this.ls || !battle || this.phase !== "match" || battle.result) return false;
    const me = this.side === "player" ? battle.player : battle.enemy;
    if (!me.ability || me.abilityCharge < 1 || this.abilityTick !== undefined) return false;
    this.ls.queueAbility();
    this.abilityTick = null;
    return true;
  }

  /** Send an emote (0..7), at most one every {@link EMOTE_GAP_MS}. */
  queueEmote(emote: number): boolean {
    if (!this.ls || this.phase !== "match") return false;
    const now = this.now();
    if (now - this.lastEmoteAt < EMOTE_GAP_MS) return false;
    this.lastEmoteAt = now;
    this.ls.queueEmote(emote);
    return true;
  }

  // ---- The tick driver -------------------------------------------------

  /**
   * Advance the lockstep by wall-clock dt (seconds). Returns the render
   * interpolation alpha: the leftover tick fraction, or 1 while stalled.
   */
  step(dt: number): number {
    const ls = this.ls;
    const battle = this.battle;
    if (!ls || !battle || this.phase !== "match") return 1;
    // A decided battle never ticks again (and sends nothing more); one
    // decided outside the lockstep is settled as finished here.
    if (battle.result) {
      this.finish();
      return 1;
    }
    const wall = this.now();
    if (this.lastStepAt !== null && wall - this.lastStepAt > FROZEN_MS) this.client?.markHeard();
    this.lastStepAt = wall;
    if (this.deadSocket()) return 1;
    this.acc += dt;
    let ran = 0;
    const budget = this.catchingUp ? CATCH_UP_TICKS : Number.POSITIVE_INFINITY;
    while ((this.catchingUp || this.acc >= SIM_DT) && ran < budget && ls.ready()) {
      this.runTick(ls, battle);
      if (!this.catchingUp) this.acc -= SIM_DT;
      ran++;
      if (battle.result) {
        this.finish();
        return 1;
      }
    }
    const ready = ls.ready();
    if (!ready) this.catchingUp = false;
    // A stall is time without progress. Using up every frame in hand is
    // normal on a slow device (one render frame runs several ticks), so
    // any tick run this frame clears it.
    if (ready || ran > 0 || this.reconnectAttempt > 0) {
      this.stallMs = 0;
    } else {
      this.stallMs += dt * 1000;
      if (this.team) {
        // A teammate still getting ready (the first-time guide) is waited for calmly.
        if (this.stallMs >= (this.mateStarted ? STALL_LIMIT_MS : TEAM_START_WAIT_MS)) {
          this.goAlone("stalled");
          return 1;
        }
      } else if (this.stallMs >= STALL_LIMIT_MS + (this.side === "enemy" ? GUEST_STALL_EXTRA_MS : 0)) {
        this.opponentLeft("left");
        return 1;
      }
    }
    // Never bank a backlog that bursts once the peer catches up.
    this.acc = Math.min(this.acc, SIM_DT * MAX_BACKLOG_TICKS);
    return ready ? Math.min(1, Math.max(0, this.acc / SIM_DT)) : 1;
  }

  /** No word from the relay for DEAD_SOCKET_MS: drop the socket and resume. */
  private deadSocket(): boolean {
    const c = this.client;
    if (!c || this.reconnectAttempt > 0 || c.silence() < DEAD_SOCKET_MS) return false;
    c.drop();
    return true;
  }

  private runTick(ls: Lockstep, battle: BattleState): void {
    const t = ls.tick;
    const { commands, outgoing } = ls.step();
    // Everything queued so far rides on `outgoing`: a new frame starts empty.
    this.queuedSinceFrame = 0;
    const team = this.bot !== null;
    for (const c of commands) {
      try {
        // A team game: the room's maker's frames are seat 0, the friend's seat 1, both on the player side.
        if (team) deployCard(battle, "player", c.cardId, c.x, c.y, c.side === "player" ? 0 : 1);
        else deployCard(battle, c.side, c.cardId, c.x, c.y);
      } catch (err) {
        // Same input on both peers, so a throw here throws there too.
        console.error("[online] deploy failed", err);
      }
    }
    // The team's King's power is shared: the first press that tick fires it.
    for (const s of ls.abilitiesAt(t)) useAbility(battle, team ? "player" : s);
    for (const e of ls.emotesAt(t)) this.onEmote?.(team ? "player" : e.side, e.emote, e.side === this.wireSide);
    // Reservations executed this tick are spent now.
    this.reservations = this.reservations.filter((r) => r.tick === null || r.tick > t);
    if (this.abilityTick !== undefined && this.abilityTick !== null && this.abilityTick <= t) this.abilityTick = undefined;
    tick(battle, SIM_DT);
    // The computer plays after the step, as in a solo battle, from the same seed on both tablets.
    if (this.bot) tickBot(battle, this.bot, SIM_DT);

    // Whatever was queued since the last step rides on this outgoing frame.
    for (const r of this.reservations) if (r.tick === null) r.tick = outgoing.tick;
    if (this.abilityTick === null) this.abilityTick = outgoing.tick;
    this.sendOwn(outgoing);

    const done = t + 1;
    if (done % SYNC_EVERY === 0 && !ls.alone) {
      const sum = stateChecksum(battle);
      this.mySums.set(done, sum);
      this.client?.sendSync(done, sum);
      this.compareSums(done);
    }
  }

  // ---- Connection ------------------------------------------------------

  private dial(): RoomClient {
    this.phase = "lobby";
    this.lobby = { t: "connecting" };
    this.leaving = false;
    const c = this.openClient();
    this.changed();
    return c;
  }

  private openClient(): RoomClient {
    const c = new RoomClient(this.connect(this.url), { now: this.now });
    this.client = c;
    const mine = (fn: () => void): void => {
      if (this.client === c) fn();
    };
    c.onCreated = (code, token) =>
      mine(() => {
        this.code = code;
        this.token = token;
        this.lobby = { t: "waiting", code };
        this.changed();
      });
    c.onKnock = (id, guest) =>
      mine(() => {
        if (this.phase !== "lobby" || (this.lobby.t !== "waiting" && this.lobby.t !== "asked")) return;
        this.lobby = { t: "asked", code: this.lobby.code, id, guest };
        this.changed();
      });
    c.onKnockGone = () =>
      mine(() => {
        if (this.phase !== "lobby" || (this.lobby.t !== "waiting" && this.lobby.t !== "asked")) return;
        this.lobby = { t: "waiting", code: this.lobby.code, after: "left" };
        this.changed();
      });
    c.onKnockOlder = () =>
      mine(() => {
        if (this.phase !== "lobby" || this.lobby.t !== "waiting") return;
        this.lobby = { t: "waiting", code: this.lobby.code, after: "older" };
        this.changed();
      });
    c.onKnockWait = () =>
      mine(() => {
        if (this.phase !== "lobby") return;
        this.lobby = { t: "knocking" };
        this.changed();
      });
    c.onQueued = (position) =>
      mine(() => {
        this.lobby = { t: "queued", position };
        this.changed();
      });
    c.onStart = (p) => mine(() => this.begin(p));
    c.onFrame = (f) => mine(() => this.receive(f));
    c.onSync = (tickNo, sum) =>
      mine(() => {
        this.peerSums.set(tickNo, sum);
        this.compareSums(tickNo);
      });
    c.onPeerDropped = (graceSec) =>
      mine(() => {
        this.peerDroppedAt = this.now();
        this.peerGraceSec = graceSec;
        this.changed();
      });
    c.onPeerBack = () =>
      mine(() => {
        this.peerDroppedAt = null;
        this.changed();
      });
    c.onPeerPaused = (paused) =>
      mine(() => {
        this.peerPaused = paused;
        this.changed();
      });
    c.onPeerLeft = () => mine(() => this.peerLeft());
    c.onRematchWait = () => mine(() => this.changed());
    c.onPeerRematch = () =>
      mine(() => {
        if (this.phase !== "ended" && this.phase !== "rematchWait") return;
        this.peerRematch = true;
        this.changed();
      });
    c.onResumed = (frames, start) => mine(() => this.resumed(frames, start));
    c.onPong = () => mine(() => this.changed());
    c.onError = (reason) => mine(() => this.error(reason as ErrorReason));
    c.onClose = () => mine(() => this.closed());
    return c;
  }

  private begin(p: StartPayload): void {
    if (this.phase !== "lobby" && this.phase !== "rematchWait") return;
    this.start = p;
    this.token = p.token || this.token;
    this.code = p.code ?? this.code;
    this.wireSide = sideForRole(p.role);
    this.round++;
    const team = p.mode.teamFoe !== undefined;
    // Team up: both friends on the player side, the friend in seat 1, the computer on the other.
    this.side = team ? "player" : this.wireSide;
    this.seat = team && p.role === "guest" ? 1 : 0;
    let battle: BattleState;
    if (team) {
      const built = buildTeamOnline(p, this.teamFoe);
      battle = built.battle;
      this.bot = built.bot;
      this.botLevel = built.level;
    } else {
      battle = buildOnlineBattle(p);
      this.bot = null;
      this.botLevel = null;
    }
    this.mateStarted = false;
    this.aloneWhy = null;
    this.aloneAt = null;
    const ls = new Lockstep(this.wireSide, p.delay);
    this.battle = battle;
    this.ls = ls;
    this.acc = 0;
    this.stallMs = 0;
    this.catchingUp = false;
    this.lastPeerTick = -1;
    this.ownFrames = [];
    this.reservations = [];
    this.queuedSinceFrame = 0;
    this.lastStepAt = null;
    this.dropAt = null;
    this.abilityTick = undefined;
    this.mySums.clear();
    this.peerSums.clear();
    this.agreedSyncs = 0;
    this.peerDroppedAt = null;
    this.peerPaused = false;
    this.peerExit = null;
    this.peerRematch = false;
    this.phase = "match";
    this.client?.pingFast();
    // Opening frames unblock the first ticks before any deploy can land.
    for (const f of ls.bootstrap()) this.sendOwn(f);
    this.onMatch?.({
      battle,
      side: this.side,
      role: p.role,
      mode: p.mode,
      me: p.role === "host" ? p.hostLoadout : p.guestLoadout,
      opponent: this.opponent,
      round: this.round,
      team: team ? { level: p.mode.teamFoe ?? 0, seat: this.seat, mate: this.opponent } : null,
    });
    this.changed();
  }

  private receive(f: InputFrame): void {
    if (!this.ls || f.side === this.wireSide) return;
    if (f.tick > this.lastPeerTick) this.lastPeerTick = f.tick;
    // Past their opening frames: the teammate is playing (not reading the guide any more).
    if (f.tick >= (this.start?.delay ?? 0)) this.mateStarted = true;
    this.ls.receive(f);
  }

  private sendOwn(f: InputFrame): void {
    this.ownFrames.push(f);
    if (this.ownFrames.length > OWN_FRAME_HISTORY) this.ownFrames.shift();
    this.client?.sendFrame(f);
  }

  private closed(): void {
    this.client = null;
    if (this.leaving) return;
    switch (this.phase) {
      case "lobby":
        this.fail("unreachable");
        return;
      case "match":
        // Alone in a team game, the room is ours to close: nothing to resume.
        if (this.ls?.alone) return;
        if (this.dropAt === null) this.dropAt = this.now();
        if (this.code && this.token) this.scheduleResume();
        else if (this.team) this.goAlone("lost");
        else this.end("connection-lost");
        return;
      case "rematchWait":
        this.end("connection-lost");
        return;
      case "ended":
        this.peerGone = true; // no socket, no rematch
        this.changed();
        return;
      default:
        return;
    }
  }

  private scheduleResume(): void {
    const delay = RESUME_BACKOFF_MS[this.reconnectAttempt] ?? Number.POSITIVE_INFINITY;
    const sinceDrop = this.dropAt === null ? 0 : this.now() - this.dropAt;
    if (this.reconnectAttempt >= RESUME_BACKOFF_MS.length || sinceDrop + delay > RESUME_DEADLINE_MS) {
      this.reconnectAttempt = 0;
      this.dropAt = null;
      if (this.team) this.goAlone("lost");
      else this.end("connection-lost");
      return;
    }
    this.reconnectAttempt++;
    this.changed();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.leaving || this.phase !== "match" || !this.code) return;
      const c = this.openClient();
      c.pingFast();
      c.resume(this.code, this.token, this.lastPeerTick);
    }, delay);
  }

  private resumed(frames: InputFrame[], start: StartPayload): void {
    if (this.phase !== "match" || !this.ls || start.role !== this.start?.role) return;
    this.reconnectAttempt = 0;
    this.dropAt = null;
    const haveTick = this.lastPeerTick;
    let ownLogged = -1;
    for (const f of frames) {
      if (f.side === this.wireSide) ownLogged = Math.max(ownLogged, f.tick);
      else this.receive(f);
    }
    // Re-send our frames the relay never logged. With none of ours in the
    // replay, the relay has ours at least up to haveTick - delay (the peer
    // could not have produced its frames otherwise); it drops duplicates.
    const from = ownLogged >= 0 ? ownLogged : haveTick - (this.start?.delay ?? 4);
    for (const f of this.ownFrames) if (f.tick > from) this.client?.sendFrame(f);
    this.catchingUp = true;
    this.stallMs = 0;
    this.changed();
  }

  private peerLeft(): void {
    this.peerGone = true;
    this.peerRematch = false;
    if (this.phase === "match") {
      // A team game plays on: the computer is still there.
      if (this.team) {
        this.goAlone("left");
        return;
      }
      // Connected and on screen when they left: they pressed Forfeit. A page
      // that closes says "paused" first (the visibility change, and the
      // pagehide handler in match/online.ts), and a lost link drops first.
      const exit: OpponentExit = this.peerDroppedAt !== null || this.peerPaused ? "left" : "gave-up";
      if (this.stalledSide()) this.noContest();
      else this.opponentLeft(exit);
    } else if (this.phase === "rematchWait") {
      this.peerExit = "left";
      this.end("opponent-left");
      this.leaveQuietly();
    } else {
      if (this.phase === "ended" && this.endReason === "finished") this.peerExit = "left";
      this.changed();
    }
  }

  private error(reason: ErrorReason): void {
    if (this.phase === "lobby" || this.phase === "idle") {
      this.fail(reason);
    } else if (
      this.phase === "match" &&
      this.team &&
      !this.battle?.result &&
      (this.reconnectAttempt > 0 || reason === "server-restart" || reason === "expired")
    ) {
      // A team game's room is gone (resume failed, the server restarted, the
      // room's time ran out): play on alone against the computer.
      this.goAlone("lost");
    } else if (this.phase === "match" && this.reconnectAttempt > 0) {
      // resume-failed (or anything else while reclaiming the seat)
      this.end("connection-lost");
      this.leaveQuietly();
    } else if (reason === "server-restart" || reason === "expired") {
      if (this.phase === "match" || this.phase === "rematchWait") this.end(reason);
      else this.peerGone = true;
    }
  }

  // ---- Endings -----------------------------------------------------------

  private finish(): void {
    this.phase = "ended";
    this.endReason = "finished";
    this.reservations = [];
    this.changed();
  }

  /** The peer is gone mid-match: we win, and the room is closed. */
  private opponentLeft(exit: OpponentExit): void {
    if (this.battle && !this.battle.result) this.declareWinner(this.side);
    this.peerExit = exit;
    this.end("opponent-left");
    this.peerGone = true;
    this.leaveQuietly();
  }

  /**
   * Were we the paused or stalled side when the peer left? A page that was
   * hidden or frozen, or that sat stalled with no word from the relay about
   * the peer, cannot tell who left first: if both sides awarded themselves
   * the win, both would be champions.
   */
  private stalledSide(): boolean {
    if (this.localPaused) return true;
    if (this.lastStepAt !== null && this.now() - this.lastStepAt > FROZEN_MS) return true;
    return this.stallMs >= STALLED_SIDE_MS && this.peerDroppedAt === null && !this.peerPaused;
  }

  /** Nobody wins: the peer left while we were the stalled side. */
  private noContest(): void {
    this.end("no-contest");
    this.peerGone = true;
    this.leaveQuietly();
  }

  /**
   * Team up: the teammate is gone for good. This tablet plays on alone
   * against the computer (their missing moves count as none), leaves the
   * room (so the teammate, if still there, plays on alone too), and the
   * app shows a calm card that says so. Never a win or a loss by itself.
   * The computer goes back to one player's pace from the next step: it
   * played for two only while there were two (teamFoeAlone). Only this
   * tablet plays on, so the two tablets need not agree on the step.
   */
  private goAlone(why: AloneReason): void {
    const ls = this.ls;
    if (!ls || ls.alone || this.phase !== "match") return;
    ls.goSolo();
    if (this.battle && this.bot && this.botLevel) teamFoeAlone(this.battle, this.bot, this.botLevel);
    this.aloneAt = ls.tick;
    this.aloneWhy = why;
    this.peerGone = true;
    this.peerExit = "left";
    this.peerRematch = false;
    this.peerDroppedAt = null;
    this.peerPaused = false;
    this.stallMs = 0;
    // Our own queued moves still play (they ride on our next frames, kept here).
    this.clearTimers();
    this.mySums.clear();
    this.peerSums.clear();
    this.leaveQuietly();
    this.onTeamAlone?.(why);
    this.changed();
  }

  private declareWinner(winner: Side): void {
    const battle = this.battle!;
    battle.result = { winner, playerCrowns: battle.player.crowns, enemyCrowns: battle.enemy.crowns };
    battle.events.push({ type: "finish", winner });
  }

  private compareSums(tickNo: number): void {
    const mine = this.mySums.get(tickNo);
    const theirs = this.peerSums.get(tickNo);
    if (mine === undefined || theirs === undefined) return;
    this.mySums.delete(tickNo);
    this.peerSums.delete(tickNo);
    // Drop stale entries so the maps stay small however long a match runs.
    for (const map of [this.mySums, this.peerSums]) {
      for (const k of map.keys()) if (k < tickNo - SYNC_EVERY * 20) map.delete(k);
    }
    if (mine === theirs) this.agreedSyncs++;
    if (mine === theirs || this.phase !== "match") return;
    // A team game's two tablets stopped matching: each plays on alone.
    if (this.team) {
      this.goAlone("desync");
      return;
    }
    this.end("desync");
    // Stay a moment so the peer sees our checksum and calls it too.
    this.desyncTimer = setTimeout(() => this.leaveQuietly(), DESYNC_LEAVE_MS);
  }

  private end(reason: EndReason): void {
    if (this.phase === "ended" && this.endReason !== "finished") return;
    this.clearReconnect();
    this.phase = "ended";
    this.endReason = reason;
    this.reservations = [];
    this.changed();
  }

  private fail(reason: FailReason): void {
    this.phase = "failed";
    this.failReason = reason;
    this.leaveQuietly();
    this.changed();
  }

  /** Close the socket without touching the reported state. */
  private leaveQuietly(): void {
    const c = this.client;
    this.client = null;
    this.clearReconnect();
    c?.leave();
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
  }

  private clearTimers(): void {
    this.clearReconnect();
    if (this.desyncTimer !== null) clearTimeout(this.desyncTimer);
    this.desyncTimer = null;
  }

  private changed(): void {
    this.onChange?.(this);
  }
}
