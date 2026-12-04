/**
 * Player settings: one versioned JSON blob under "cr-clone-settings".
 *
 * Every read goes through getPrefs() and every write through setPrefs(),
 * which sanitises the patch, persists it, and notifies onPrefs()
 * subscribers so screens and the renderer can apply changes live.
 *
 * Who reads what:
 * - master, music, sfx, muted, haptics: audio and haptics.
 * - musicStyle (S59): the music played, "full" (the tune, its drums and
 *   horns), "rhythm" (Rhythm only: just the drum parts of the menu and
 *   battle music, no melody and no horns) or "off" (no music; sound effects
 *   stay on either way). The volume sliders and Mute everything stay as
 *   they were.
 * - calmSound (S59): "Calm sound", for bedtime and younger children:
 *   softer effects, no crowd roar, gentle drums (src/audio/sound.ts).
 * - quality: the renderer's quality ladder ('auto' = adaptive governor;
 *   a ?quality= URL pin still wins for testing).
 * - reduceMotion (via reducedMotion()): renderer, VFX, animation and any
 *   screen with decorative motion.
 * - teamPalette: unit and HUD team colours ('cb' = colour-blind pair).
 * - sparksHint: the "Sparks full! Play a card!" hint in a new player's
 *   first battles (render3d/sparksHint.ts).
 * - cardTips: card info in battle: a hand card's (render3d/hud.ts), shown
 *   when a mouse rests on the card or a finger holds it still, and an
 *   enemy's in a solo battle (ui/foeCard.ts), when it is held still or the
 *   first time the computer plays a card the child has never met.
 * - leftHanded: the battle tray mirrored (S66): KING at the left end, Next
 *   and the chat bubble at the right; the wide layout's panels swap sides.
 *   CSS, through data-hand="left" on :root (styles/hud.css).
 * - seasonal: "Seasonal decorations" (S50, Golden Age only): Ramadan's
 *   lanterns and dusk sky, its greeting, and the Eid keepsake
 *   (ui/festiveWire.ts). On by default; off takes the decorations and the
 *   greeting down at once, and a crest already given stays.
 * - textScale: CSS, through the --text-scale custom property on :root.
 * - playerName, crest: Profile, the result screen and online lobbies. The
 *   typed name is shown only on this tablet: friend games send `nick`.
 * - nick: the friend-game nickname id (src/net/nicknames.ts), picked at
 *   random the first time it is needed ({@link ownNick}); the lobby's
 *   "New nickname" picks another.
 * - digits: the Golden Age's Numbers choice (S65), ١٢٣ ("arabic", the
 *   default) or 123 ("western"). Every number the Golden Age shows reads
 *   it through src/ui/i18n.ts (arabicDigits, localDigits). Classic always
 *   shows 123. Like every setting it stays on this tablet.
 * The Settings sheet, Profile and the lobby (nick) are the only writers.
 *
 * Storage may be missing or throw (private mode, blocked site data), so
 * every access is wrapped and the defaults always work.
 */
import type { MusicStyle } from "../audio/music";
import { NO_NICK, isNickId, randomNickId } from "../net/nicknames";

export type ReduceMotion = "auto" | "on" | "off";
export type QualityPref = "auto" | "low" | "medium" | "high";
export type TeamPalette = "default" | "cb";
export type TextScale = 1 | 1.15 | 1.3;
/** How the Golden Age writes its numbers: ١٢٣ ("arabic") or 123 ("western"). */
export type DigitChoice = "arabic" | "western";
/** The music played: the full tune, its drum parts only, or none (audio/music.ts styleParts). */
export type { MusicStyle };

export interface Prefs {
  v: 1;
  /** Volumes, 0..1. */
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
  /** The music played: "full", "rhythm" (drum parts only) or "off" (S59). */
  musicStyle: MusicStyle;
  /** Calm sound (S59): softer effects, no crowd roar, gentle drums. */
  calmSound: boolean;
  haptics: boolean;
  /** The "Sparks full! Play a card!" hint in the first battles. */
  sparksHint: boolean;
  /** Card info in battle: a hand card's (a mouse resting on it, a finger holding it) and an enemy's (ui/foeCard.ts). */
  cardTips: boolean;
  /** The battle tray mirrored for a left hand (KING at the left end). */
  leftHanded: boolean;
  /** Ramadan and Eid decorations in the Golden Age (S50). */
  seasonal: boolean;
  reduceMotion: ReduceMotion;
  quality: QualityPref;
  teamPalette: TeamPalette;
  textScale: TextScale;
  /** Display name ('' = use the default label). */
  playerName: string;
  /** Profile crest index, 0..CREST_COUNT-1 (icons crest-0..crest-11). */
  crest: number;
  /** Friend-game nickname id (src/net/nicknames.ts), or NO_NICK before one is picked. */
  nick: number;
  /** The Golden Age's numbers: ١٢٣ or 123 (Classic always shows 123). */
  digits: DigitChoice;
}

export const PREFS_KEY = "cr-clone-settings";
export const CREST_COUNT = 12;
export const PLAYER_NAME_MAX = 12;

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({
  v: 1,
  master: 1,
  music: 0.5,
  sfx: 0.8,
  muted: false,
  musicStyle: "full",
  calmSound: false,
  haptics: true,
  sparksHint: true,
  cardTips: true,
  leftHanded: false,
  seasonal: true,
  reduceMotion: "auto",
  quality: "auto",
  teamPalette: "default",
  textScale: 1,
  playerName: "",
  crest: 0,
  nick: NO_NICK,
  digits: "arabic",
});

const REDUCE_MOTION: readonly ReduceMotion[] = ["auto", "on", "off"];
const QUALITY: readonly QualityPref[] = ["auto", "low", "medium", "high"];
const PALETTES: readonly TeamPalette[] = ["default", "cb"];
const TEXT_SCALES: readonly TextScale[] = [1, 1.15, 1.3];
const DIGITS: readonly DigitChoice[] = ["arabic", "western"];
const MUSIC_STYLES: readonly MusicStyle[] = ["full", "rhythm", "off"];

/**
 * Letters and digits in any script, spaces, '_' and '-'; trimmed and capped
 * at 12 characters (counted in code points, so Arabic names count fairly).
 */
export function sanitizePlayerName(s: unknown): string {
  if (typeof s !== "string") return "";
  const kept = s.replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trim();
  return Array.from(kept).slice(0, PLAYER_NAME_MAX).join("").trim();
}

const unit = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;

/** Coerce anything (a stored blob, a patch) into a valid Prefs. */
export function sanitizePrefs(raw: unknown, base: Prefs = DEFAULT_PREFS): Prefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const crest = r.crest;
  return {
    v: 1,
    master: unit(r.master, base.master),
    music: unit(r.music, base.music),
    sfx: unit(r.sfx, base.sfx),
    muted: bool(r.muted, base.muted),
    musicStyle: oneOf(MUSIC_STYLES, r.musicStyle, base.musicStyle),
    calmSound: bool(r.calmSound, base.calmSound),
    haptics: bool(r.haptics, base.haptics),
    sparksHint: bool(r.sparksHint, base.sparksHint),
    cardTips: bool(r.cardTips, base.cardTips),
    leftHanded: bool(r.leftHanded, base.leftHanded),
    seasonal: bool(r.seasonal, base.seasonal),
    reduceMotion: oneOf(REDUCE_MOTION, r.reduceMotion, base.reduceMotion),
    quality: oneOf(QUALITY, r.quality, base.quality),
    teamPalette: oneOf(PALETTES, r.teamPalette, base.teamPalette),
    textScale: oneOf(TEXT_SCALES, r.textScale, base.textScale),
    playerName: "playerName" in r ? sanitizePlayerName(r.playerName) : base.playerName,
    crest:
      typeof crest === "number" && Number.isInteger(crest) && crest >= 0 && crest < CREST_COUNT
        ? crest
        : base.crest,
    nick: isNickId(r.nick) ? r.nick : base.nick,
    digits: oneOf(DIGITS, r.digits, base.digits),
  };
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function load(): Prefs {
  try {
    const raw = storage()?.getItem(PREFS_KEY);
    return raw ? sanitizePrefs(JSON.parse(raw)) : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

let current: Prefs | null = null;
const listeners = new Set<(p: Readonly<Prefs>) => void>();

function applyTextScale(p: Prefs): void {
  try {
    const root = globalThis.document?.documentElement;
    root?.style.setProperty("--text-scale", String(p.textScale));
    // For layout that changes with bigger text (3 cards a row on a narrow phone).
    if (root) root.dataset.textScale = p.textScale === 1 ? "normal" : p.textScale < 1.25 ? "large" : "larger";
    // The battle tray's mirror for a left hand (styles/hud.css).
    if (root) root.dataset.hand = p.leftHanded ? "left" : "right";
  } catch {
    // No DOM (tests, workers): nothing to style.
  }
}

/** The current settings (loaded once, then kept in memory). */
export function getPrefs(): Readonly<Prefs> {
  if (!current) {
    current = load();
    applyTextScale(current);
  }
  return current;
}

/** Merge a patch: sanitise, persist, apply --text-scale, notify subscribers. */
export function setPrefs(patch: Partial<Omit<Prefs, "v">>): Readonly<Prefs> {
  const next = sanitizePrefs(patch, getPrefs() as Prefs);
  current = next;
  try {
    storage()?.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: keep the in-memory value for this session.
  }
  applyTextScale(next);
  for (const fn of [...listeners]) {
    try {
      fn(next);
    } catch (err) {
      console.error("prefs listener failed", err);
    }
  }
  return next;
}

/**
 * This tablet's friend-game nickname id: the saved one, or a new random one
 * (saved now) the first time. Friends see it as "Brave Lion 12" or its
 * Arabic twin; the typed name stays here.
 */
export function ownNick(): number {
  const now = getPrefs().nick;
  if (isNickId(now)) return now;
  return setPrefs({ nick: randomNickId() }).nick;
}

/** Pick a different random nickname for this tablet and save it. */
export function newNick(rng: () => number = Math.random): number {
  return setPrefs({ nick: randomNickId(rng, getPrefs().nick) }).nick;
}

/** Subscribe to changes; returns the unsubscribe function. */
export function onPrefs(fn: (p: Readonly<Prefs>) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** True when motion should be reduced: forced on, or 'auto' and the OS asks for it. */
export function reducedMotion(): boolean {
  const pref = getPrefs().reduceMotion;
  if (pref !== "auto") return pref === "on";
  try {
    return !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
