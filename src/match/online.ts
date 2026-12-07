/**
 * Online 1v1: the glue between an OnlineSession (src/net/session.ts) and
 * the app. It owns the one live session, starts each match (and rematch)
 * on screen, routes abilities and emotes through the lockstep, relays page
 * visibility as pause, and closes the socket on every exit.
 *
 * main.ts asks it four things: onlineSession() (is a networked match on?),
 * stepOnline(dt) from the loop, leaveOnline() on every exit and
 * restartOnline() for the result screen's button.
 *
 * Friend games can be switched off on a tablet (the Grown-ups corner, S51,
 * app/grownUps.ts onlineAllowed): then no session is made, an invite link
 * shows a gentle note instead of joining, the friend's emotes can be hidden
 * in every friend game (friendEmotesMuted), and nothing here opens a
 * connection to the game server.
 *
 * Team up (S44): the same session plays a team game when the room's maker
 * chose one (two friends against the computer, ./teamPlay.ts). The
 * computer's level comes with the start; both friends sit on the player
 * side, each with their own hand and Sparks; the HUD shows the teammate's
 * crest and nickname beside ours, and the computer as the opponent. Leaving
 * a team game is never a loss, and a teammate who goes leaves the other
 * playing on alone, with a kind banner. A team win counts for both.
 *
 * A forfeit leaves the room at once but keeps the session (and its seat)
 * until one of those exits, so main.ts settles it as an online loss. The
 * result screen gets a live line from the overlay: the other player's
 * rematch offer, or that they gave up or left (or that we gave up), with
 * New friend game; then the result's own Rematch button steps aside.
 */
import type { Side } from "../game/arena";
import type { CardId } from "../game/cards";
import { DEFAULT_DECK } from "../game/cards";
import type { Loadout, MatchMode } from "../net/protocol";
import {
  forgetRelayOverride,
  inviteRelay,
  relayOverrideAllowed,
  resolveRelayUrl,
  type RelayTarget,
} from "../net/relayUrl";
import type { MatchInfo, OnlineSession } from "../net/session";
import type { AppCtx } from "../app/ctx";
import { friendEmotesMuted, onGrownUps, onlineAllowed } from "../app/grownUps";
import { emit, on, setPendingSpend } from "../app/hooks";
import { registerResultExtra } from "../app/slots";
import { readRoomCode } from "../net/codeWordsAr";
import type { OpponentLabel } from "../render3d/hud";
import type { EmoteArt } from "../ui/emoteArt";
import { showBanner, showBannerAfterCountdown, showVersus, startCountdown } from "../ui/banner";
import { toast } from "../ui/components";
import { getPrefs, ownNick } from "../ui/prefs";
import { tr } from "../ui/i18n";
import { nickname, nicknameShort } from "../ui/nickname";
import type { OnlineOverlay, opponentLeftBanner } from "../ui/onlineOverlay";
// The session and its overlay load with Play a friend's lobby (./onlineKit.ts),
// the only place a session is made; their stylesheet stays where it always
// came into the start, so the one stylesheet is unchanged. Team up's (S44)
// comes in with it, for the same reason.
import "../ui/styles/online.css";
import "../ui/styles/team.css";
import { GAME_MODES, type GameMode } from "./modes";
import { teamFoeName, teamFoeProfile, teamWord, withAgainst, youAnd } from "./teamPlay";
import type { AloneReason } from "../net/session";
import { icon, type CrestIndex } from "../ui/icons";

/** Key of the friendly-win counter (online wins, never trophies). */
export const FRIENDLY_WINS_KEY = "cr-clone-friendly-wins";

/**
 * The friend-game machinery (the session and its overlay): it loads with Play
 * a friend's lobby (src/app/pieces.ts), and ./onlineKit.ts hands it over here.
 * No lobby yet, no session.
 */
export interface OnlineKit {
  OnlineSession: typeof OnlineSession;
  OnlineOverlay: typeof OnlineOverlay;
  opponentLeftBanner: typeof opponentLeftBanner;
}
let kit: OnlineKit | null = null;

/** ./onlineKit.ts, once loaded: sessions can be made from now on. */
export function useOnlineKit(k: OnlineKit): void {
  kit = k;
}

let session: OnlineSession | null = null;
let overlay: OnlineOverlay | null = null;
let emoteGlyphs: readonly (EmoteArt | "")[] = [];
const listeners = new Set<(s: OnlineSession) => void>();

// ---- Relay -----------------------------------------------------------------

let relay: RelayTarget | null = null;

/** This page's localStorage, or undefined where there is none or it is blocked. */
function pageStore(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Where the relay lives (resolved once per page load), url null = not set up. */
export function relayTarget(): RelayTarget {
  if (!relay) {
    relay = resolveRelayUrl(location, import.meta.env, pageStore());
    // Dev aid: ?relay=none previews a site with no relay configured.
    if (import.meta.env.DEV && new URLSearchParams(location.search).get("relay") === "none") {
      relay = { url: null, lan: false };
    }
  }
  return relay;
}

/**
 * The relay to name in invite links (inviteRelay in net/relayUrl.ts): one
 * picked by hand with ?relay=, and only on the development server opened on
 * its own computer. A published build's links never carry one, nor do those
 * of the kids' devices in `npm run play`.
 */
export function inviteRelayParam(): string | null {
  if (!import.meta.env.DEV) return null;
  return inviteRelay(relayTarget(), location, import.meta.env);
}

/** Whether this page may take its relay from a ?relay= link (relayOverrideAllowed). */
function relayOverrideHere(): boolean {
  return import.meta.env.DEV && typeof location !== "undefined" && relayOverrideAllowed(location, import.meta.env);
}

// A published build (or the dev server reached from another device, as in
// `npm run play`) never uses a hand-picked relay, and resolveRelayUrl
// removes a remembered one on the first online use. Remove it at boot as
// well: a device that never opens online play is cleaned all the same, and
// an older copy of the game that the service worker may still start once
// (on a slow network) finds nothing to pick up. One removeItem.
if (!relayOverrideHere()) forgetRelayOverride(pageStore());

// ---- Loadout and decks -------------------------------------------------------

/**
 * Who I am online: the nickname id and Profile crest, saved tower troop and
 * ability. Never the typed Profile name: that stays on this tablet.
 */
export function myLoadout(ctx: AppCtx): Loadout {
  const p = getPrefs();
  return {
    nick: ownNick(),
    crest: p.crest,
    tower: ctx.meta.towerTroop,
    ability: ctx.meta.abilityChoice,
  };
}

/**
 * The deck sent online. The Studio champion is each player's own design,
 * so the relay refuses it; it is swapped for the first stock card the deck
 * lacks. Returns the swap so the lobby can explain it.
 */
export function onlineDeck(deck: readonly CardId[]): { deck: CardId[]; swappedFor: CardId | null } {
  if (!deck.includes("champion")) return { deck: [...deck], swappedFor: null };
  const sub = DEFAULT_DECK.find((id) => !deck.includes(id)) ?? "knight";
  return { deck: deck.map((id) => (id === "champion" ? sub : id)), swappedFor: sub };
}

/** The modes offered online (the relay accepts elixir rates 1, 3 and 7). */
export const ONLINE_MODE_IDS = ["classic", "triple", "mega", "crazy"] as const;
export type OnlineModeId = (typeof ONLINE_MODE_IDS)[number];

export function onlineMode(id: OnlineModeId): { game: GameMode; match: MatchMode } {
  const game = GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[0];
  return { game, match: { elixirRate: game.elixirRate, mirror: false, crazy: id === "crazy" } };
}

/** Sandbox is a solo practice space; friend matches fall back to Classic. */
export function netGameMode(gameMode: GameMode): GameMode {
  return gameMode.id === "sandbox" ? GAME_MODES[0] : gameMode;
}

// ---- Session lifecycle ---------------------------------------------------------

/**
 * A fresh session for the lobby (any previous one is left first), or null
 * when this site has no relay or a grown-up switched friend games off. No
 * socket opens until the lobby dials.
 */
export function newOnlineSession(ctx: AppCtx): OnlineSession | null {
  leaveOnline();
  if (!onlineAllowed()) return null;
  const url = relayTarget().url;
  if (!url) return null;
  // The machinery comes with the lobby (./onlineKit.ts), which is what calls this.
  if (!kit) return null;
  const { OnlineSession } = kit;
  const s = new OnlineSession({ url, loadout: myLoadout(ctx), teamFoe: teamFoeProfile });
  s.onChange = (x) => {
    for (const fn of [...listeners]) fn(x);
  };
  s.onMatch = (m) => beginOnlineMatch(ctx, m);
  s.onEmote = (side, e, mine) => showOnlineEmote(ctx, side, e, mine);
  s.onTeamAlone = (why) => {
    teamAloneBanner(why);
    // Our banner dims the teammate who has gone.
    ctx.hud.setCallbacks({});
  };
  session = s;
  ensureOverlay(ctx, kit).attach(s);
  return s;
}

/** Subscribe to every change of the live session. */
export function onOnlineChange(fn: (s: OnlineSession) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The session while a networked match is on screen (or just finished), else null. */
export function onlineSession(): OnlineSession | null {
  return session?.inMatch ? session : null;
}

/** Leave the room (if any) and forget the session. Every exit calls this. */
export function leaveOnline(): void {
  const s = session;
  if (!s) return;
  session = null;
  s.onMatch = null;
  s.onEmote = null;
  s.onTeamAlone = null;
  s.leave();
  s.onChange = null;
  overlay?.detach();
}

/** Kept for the solo start paths: starting solo leaves any room. */
export const clearOnline = leaveOnline;

/** The name for an opponent who sent none: "Opponent" from quick match, else "Friend". */
export function opponentFallbackName(quick: boolean): string {
  return quick ? tr("Opponent", "خصم") : tr("Friend", "صديق");
}

/**
 * A friend-game player's name on this tablet: their nickname in this
 * edition's words, or the fallback when none came ("Friend", "Opponent").
 */
export function opponentDisplayName(loadout: { nick: number } | null | undefined, quick = false): string {
  return (loadout ? nickname(loadout.nick) : null) ?? opponentFallbackName(quick);
}

/**
 * Who we are playing: the opponent's nickname, or "Friend" ("Opponent" for
 * a quick match). In a team game, the computer ("Friendly Bot").
 */
export function onlineOpponentName(): string | null {
  const s = onlineSession();
  if (!s) return null;
  const level = s.teamLevel;
  if (level !== null) return teamFoeName(level);
  return opponentDisplayName(s.opponent, s.quickMatch);
}

/** The HUD banner for the online opponent (name and crest), or null off-line. A team game's is the computer's name alone. */
export function onlineOpponentLabel(): OpponentLabel | null {
  const s = onlineSession();
  if (!s) return null;
  if (s.team) return { name: onlineOpponentName() ?? undefined };
  const short = s.opponent ? nicknameShort(s.opponent.nick) : null;
  return { name: onlineOpponentName() ?? undefined, crest: s.opponent?.crest, ...(short ? { short } : {}) };
}

/** A team game is on screen (Team up, S44). */
export function onlineTeam(): boolean {
  return onlineSession()?.team ?? false;
}

/** Team up: the teammate on our HUD banner (crest and nickname), or null in every other battle. */
export function onlineTeammateLabel(): OpponentLabel | null {
  const s = onlineSession();
  if (!s?.team) return null;
  const mate = s.opponent;
  const short = mate ? nicknameShort(mate.nick) : null;
  return { name: opponentDisplayName(mate), crest: mate?.crest, ...(short ? { short } : {}), ...(s.playingAlone ? { away: true } : {}) };
}

/** The kind banner when a team game goes on without the teammate (once the battle is on screen, after its countdown). */
function teamAloneBanner(why: AloneReason): void {
  if (typeof document !== "undefined" && document.getElementById("deckpicker")?.classList.contains("show")) return;
  const s = session;
  showBannerAfterCountdown(teamWord(why === "lost" ? "aloneLost" : why === "desync" ? "aloneApart" : "aloneLeft"), () => session === s && !!s?.inMatch);
}

/**
 * Show a match (or rematch) the session just built: same staging as a
 * solo start, but the viewpoint follows our side and both loadouts come
 * from the relay. The lobby may hold this briefly to show "opponent found".
 */
export function beginOnlineMatch(ctx: AppCtx, m: MatchInfo): void {
  if (!session) return;
  const { hud, scene, sound: audio, meta } = ctx;
  const label = onlineOpponentName() ?? opponentFallbackName(session.quickMatch);
  // Team up: we and our teammate on the splash, against the computer.
  const team = m.team;
  ctx.hideSandboxReset();
  ctx.closeDeckPicker();
  ctx.setBattle(m.battle);
  ctx.selectCard(null);
  hud.setReward(null);
  hud.setOpponentName(label);
  scene.setArenaLook(ctx.battleArenaId());
  scene.setViewpoint(m.side);
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  showVersus(
    escapeHtml(label),
    {
      // A team plays with the room maker's tower troop and King's power.
      trophies: meta.profile.trophies,
      towerTroop: (team && team.seat === 1 ? m.opponent?.tower : m.me?.tower) ?? meta.towerTroop,
      ability: (team ? m.battle.player.ability : m.me?.ability) ?? meta.abilityChoice,
    },
    undefined,
    // The splash writes names as text, never as markup.
    team ? youAnd(opponentDisplayName(team.mate)) : undefined,
  );
  startCountdown(true, true);
  if (m.round > 1) window.setTimeout(() => showBanner(team ? teamWord("playAgain") : tr("Rematch!", "مباراة إعادة!")), 1700);
  // A teammate who went while this tablet was still on the guide: say so once the battle shows.
  const alone = session.playingAlone;
  if (team && alone) teamAloneBanner(alone);
  emit("matchStart", { kind: "ladder", battle: m.battle, mySide: m.side, online: true, replay: false });
}

/**
 * Advance the lockstep by wall-clock dt. Returns the interpolation alpha:
 * the leftover fraction of a tick, or 1 while waiting on the peer.
 */
export function stepOnline(dt: number): number {
  return session?.inMatch ? session.step(dt) : 1;
}

/**
 * The result screen's Play again / Rematch. Never falls back to a bot:
 * a rematch when the friend is still here, otherwise the lobby.
 */
export function restartOnline(ctx: AppCtx): void {
  const s = session;
  if (s?.canRematch()) {
    s.rematch();
    return;
  }
  ctx.hud.dismiss();
  leaveOnline();
  ctx.openLobby();
}

/** Give up the running match (battle menu Forfeit): a loss, and the room closes. */
export function forfeitOnline(): void {
  session?.forfeit();
}

/** Queue the King's ability online. False when it can't fire yet. */
export function queueOnlineAbility(): boolean {
  return onlineSession()?.queueAbility() ?? false;
}

// ---- Emotes ------------------------------------------------------------------

/** The emote pictures (index = wire id, "" = retired). main.ts owns the list. */
export function setOnlineEmotes(glyphs: readonly (EmoteArt | "")[]): void {
  emoteGlyphs = glyphs;
}

/**
 * Send emote `index` through the lockstep (it shows when it lands, on both
 * screens). Returns false when not online, so the caller shows it locally.
 * Online, extra taps inside the 2 s throttle are dropped quietly.
 */
export function sendOnlineEmote(index: number): boolean {
  const s = onlineSession();
  if (!s) return false;
  if (index >= 0) s.queueEmote(index);
  return true;
}

/**
 * The glyph for an emote id from the relay: only a whole number that
 * indexes the fixed table counts (never a property name such as "length").
 */
export function emoteGlyphFor<T extends string>(glyphs: readonly T[], e: unknown): Exclude<T, ""> | null {
  if (typeof e !== "number" || !Number.isInteger(e) || e < 0 || e >= glyphs.length) return null;
  const glyph = glyphs[e];
  return typeof glyph === "string" && glyph ? (glyph as Exclude<T, "">) : null;
}

/**
 * Whether an emote from `side` shows: the friend's stay hidden while a
 * grown-up has muted them (every friend game, a teammate's too); our own
 * always show. `mine`: whose it is, when the side cannot tell (a team game).
 */
export function emoteShows(side: Side, mySide: Side, muted: boolean = friendEmotesMuted()): boolean {
  return side === mySide || !muted;
}

function showOnlineEmote(ctx: AppCtx, side: Side, e: number, mine?: boolean): void {
  const glyph = emoteGlyphFor(emoteGlyphs, e);
  if (!glyph) return;
  // A team game says whose it is (both friends are on one side): the teammate's follows the same switch.
  if (session && !(mine === undefined || !session.team ? emoteShows(side, session.side) : mine || !friendEmotesMuted())) return;
  ctx.scene.showEmote(side, glyph);
  ctx.sound.emotePop(glyph);
}

// ---- Invite links --------------------------------------------------------------

/**
 * A room code as typed or linked, made canonical (normalizeCode: dashes,
 * spaces and case don't matter; the Golden Age's Arabic word and number,
 * "أسد ٤٩٨", read as LION498: readRoomCode), or null if it can't be one.
 * This happens before anything is sent: the game server only ever sees the
 * Latin code. Markup or script characters (a ?join=<script> link) mean it
 * never was a code, so they are refused rather than stripped into one
 * ("SCRIPT").
 */
export function cleanCode(raw: string | null | undefined): string | null {
  if (/[<>"'`&\\/=;(){}]/.test(raw ?? "")) return null;
  const c = readRoomCode(raw ?? "");
  return /^[A-Z0-9]{3,12}$/.test(c) ? c : null;
}

/** The link a friend opens to join `code` (in a development build, with a hand-picked relay too). */
export function inviteLink(code: string): string {
  const url = new URL(`${location.origin}${import.meta.env.BASE_URL}`);
  url.searchParams.set("join", code);
  const r = inviteRelayParam();
  if (r) url.searchParams.set("relay", r);
  return url.toString();
}

/** How long after the first drawn frame an invite link's "friend games are off" note comes up. */
const JOIN_NOTE_AFTER_FRAME_MS = 600;

/** The gentle note when friend games are off on this tablet (an invite link, a way in that is still on screen). */
export function friendGamesOffNote(): void {
  toast(tr("Friend games are off on this tablet.", "مباريات الأصدقاء متوقفة على هذا الجهاز."), "neutral", 5000);
}

/**
 * Bootstrap: a ?join=CODE link opens the lobby with the code and joins.
 * The parameter is removed from the address bar so a reload doesn't rejoin.
 * Waits for the edition pick on a first visit (that screen reloads the page).
 * With friend games off on this tablet it joins nothing: a gentle note says
 * so, and nothing is sent.
 */
export function handleJoinLink(ctx: AppCtx): void {
  const params = new URLSearchParams(location.search);
  if (!params.has("join") || !ctx.variant) return;
  const code = cleanCode(params.get("join"));
  params.delete("join");
  const qs = params.toString();
  try {
    history.replaceState(history.state, "", `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`);
  } catch {
    // replaceState can throw in sandboxed frames; joining still works
  }
  if (!code) return;
  if (!onlineAllowed()) {
    // Home is built under the boot splash, which lifts on the first drawn
    // frame: the note waits for it, so it is not over before it is seen.
    const off = on("frame", () => {
      off();
      window.setTimeout(friendGamesOffNote, JOIN_NOTE_AFTER_FRAME_MS);
    });
    return;
  }
  ctx.openLobby({ code });
}

// ---- Shared wiring (once per page) ----------------------------------------------

function ensureOverlay(ctx: AppCtx, { OnlineOverlay, opponentLeftBanner }: OnlineKit): OnlineOverlay {
  overlay ??= new OnlineOverlay({
    onHome: () => {
      leaveOnline();
      ctx.openHome();
    },
    onLobby: () => {
      ctx.hud.dismiss(); // the result screen may be up (New friend game)
      leaveOnline();
      ctx.openLobby();
    },
    onLeave: () => {
      leaveOnline();
      ctx.openHome();
    },
    onOpponentLeft: (exit, quick) => showBanner(opponentLeftBanner(exit, quick)),
    onRematch: () => restartOnline(ctx),
  });
  return overlay;
}

/**
 * The result screen's online line, for the match the session played: the
 * other player's rematch offer, or that they gave up or left (the overlay
 * keeps it current while the result is up). Solo results get nothing.
 */
registerResultExtra((end) => {
  const s = session;
  if (!end.online || !overlay || !s?.inMatch || s.battle !== end.battle) return null;
  return overlay.resultLine();
});

/**
 * Team up's own card on the result screen (S44): both crests, "You won
 * together!" (or a kind word), who with and against which computer, and
 * that a team win counts for both friends (each tablet counts it, below).
 * When the teammate went before the end: "You finished on your own."
 */
registerResultExtra(
  (end) => {
    const s = session;
    const level = s?.teamLevel ?? null;
    if (!end.online || !s?.inMatch || s.battle !== end.battle || level === null) return null;
    return teamResultCard(end.winner === "draw" ? "draw" : end.winner === end.mySide ? "win" : "loss", s.opponent, level, s.playingAlone !== null);
  },
  { battle: true },
);

/** The team's result card (pure DOM; tested in teamOnline.test.ts). */
export function teamResultCard(
  outcome: "win" | "loss" | "draw",
  mate: Loadout | null,
  level: number,
  alone: boolean,
): HTMLElement {
  const card = document.createElement("div");
  card.className = "res-team";
  card.dataset.outcome = outcome;
  const crests = document.createElement("span");
  crests.className = "res-team__crests";
  crests.setAttribute("aria-hidden", "true");
  const mine = getPrefs().crest % 12;
  crests.innerHTML = icon(`crest-${mine as CrestIndex}`) + icon(`crest-${((mate?.crest ?? 0) % 12) as CrestIndex}`);
  const words = document.createElement("span");
  words.className = "res-team__words";
  const head = document.createElement("b");
  head.textContent = teamWord(outcome === "win" ? "wonTogether" : outcome === "loss" ? "lostTogether" : "drawTogether");
  const who = document.createElement("span");
  who.textContent = withAgainst(opponentDisplayName(mate), level);
  words.append(head, who);
  const more = alone ? teamWord("playedAlone") : outcome === "win" ? teamWord("countsForBoth") : null;
  if (more) {
    const m = document.createElement("span");
    m.textContent = more;
    words.appendChild(m);
  }
  card.append(crests, words);
  return card;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Queued (not yet executed) deploys keep their elixir reserved, so the HUD
// and the deploy check never offer elixir that is already promised.
try {
  setPendingSpend(() => onlineSession()?.reserved() ?? 0);
} catch {
  // Dev hot reload re-runs this module and the provider is already set.
  // Reload the page after editing online code.
}

// Friend games switched off (the Grown-ups corner): a lobby's session closes
// at once. A match on screen plays to its end (the corner cannot be opened
// from a battle anyway).
onGrownUps((g) => {
  if (!g.online && session && !session.inMatch) leaveOnline();
});

// A hidden page can't step its sim: tell the friend we paused.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => session?.setPaused(document.hidden));
  window.addEventListener("pagehide", (e) => {
    // The tab is closing (not just cached): leave now so the friend isn't
    // left watching a 20 s reconnect countdown that can't succeed. Say
    // "paused" first, as a hidden page does: a leave from a page that was
    // still on screen reads as Forfeit ("gave up") on the friend's side.
    if (e.persisted) return;
    session?.setPaused(true);
    leaveOnline();
  });
}

// Friendlies never move trophies, but wins are counted for the profile.
on("matchEnd", (p) => {
  if (!p.online || p.winner !== p.mySide) return;
  try {
    const n = Number(localStorage.getItem(FRIENDLY_WINS_KEY)) || 0;
    localStorage.setItem(FRIENDLY_WINS_KEY, String(n + 1));
  } catch {
    // storage unavailable
  }
});
