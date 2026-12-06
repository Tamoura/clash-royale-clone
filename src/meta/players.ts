/**
 * Players on one tablet (S61): each sibling keeps their own trophies, deck,
 * Crown Pass, gifts, wardrobe looks, quests and save code. No names, no
 * accounts and nothing sent anywhere: each player is a crest the child taps
 * (ui/playerCrests.ts) and a game kept on this tablet.
 *
 * How it is stored, so that the least code changes and nothing can mix:
 *
 * - The player who is playing now keeps their game in the usual keys, the
 *   way it always was (every loader, the save code, the gift conversion and
 *   the Undo copy keep working on it untouched).
 * - The other players' games wait, each as one bundle, in one device key
 *   (PLAYER_SAVES_KEY). A bundle is that player's progress keys, their own
 *   device keys (saveKeys.ts "perPlayer") and their fields of the settings
 *   blob (PLAYER_PREFS). It never goes into a save code.
 * - The roster (PLAYERS_KEY) is small: each player's id and crest, who is
 *   playing now, a counter of switches (`gen`) and, while a switch is under
 *   way, which one.
 * - With one player nothing is written at all: the game opens straight to
 *   Home, exactly as before. The roster appears with the first "Add a
 *   player"; today's game becomes the first player then, as it is.
 *
 * Switching from A to B, in this order, each step one write:
 *  1. A's bundle (gathered from the usual keys) goes into the saves key.
 *     Storage full: stop, nothing changed.
 *  2. The roster says "switching A to B" and counts one more switch. From
 *     here other tabs of this build refuse to write and reload (the guard in
 *     app/playersBoot.ts), and the next start can finish or undo it.
 *  3. B's bundle is written into the usual keys (the Undo copy last, which
 *     is also what makes older builds' open tabs reload).
 *  4. The roster says B is playing; 5. B's bundle leaves the saves key.
 *  Then the page reloads, so every loader reads B.
 *
 * A tab closed half way (recoverPlayers, at the very start of the next
 * load, before anything reads the game): both bundles are still in the
 * saves key, so the switch is finished; if B's game cannot be written
 * (storage full), A's is put back. No player is ever lost or mixed with
 * another. A leftover copy of the player who is playing now is dropped (the
 * usual keys are the truth), and so is a bundle no player owns any more (a
 * removal cut off half way). A roster that does not read is rebuilt from
 * the bundles, so no game is dropped because of it.
 *
 * Removing a player keeps their game aside (REMOVED_KEY), with the two
 * removed before them (KEPT_REMOVED in all), so a grown-up can bring any of
 * them back from the Grown-ups corner: a child who got past the gate cannot
 * wipe a sibling's game for good, not even by removing two in a row.
 *
 * Pure apart from the injected store.
 */
import { DEFAULT_PREFS, PREFS_KEY, sanitizePrefs, type Prefs } from "../ui/prefs";
import { PER_PLAYER_DEVICE_KEYS, PROGRESS_KEYS, PROGRESS_PREFIXES, SAVE_KEYS, isProgressKey } from "./saveKeys";

/** Who plays on this tablet (device class; absent with one player). */
export const PLAYERS_KEY = "cr-clone-players";
/** The games of the players not playing now (device class; never in a save code). */
export const PLAYER_SAVES_KEY = "cr-clone-player-saves";
/**
 * The Undo copy (saveCode.ts SAVE_BACKUP_KEY; saveCode pulls in the game's
 * loaders, which must not run before a cut-off switch is finished, so the
 * name is repeated here and a test keeps the two the same).
 */
export const BACKUP_KEY = "cr-clone-save-backup";
/** The last players removed, newest first (device class; never in a save code). */
export const REMOVED_KEY = "cr-clone-player-removed";
/**
 * How many removed players are kept to bring back: three. A tablet has four
 * players at most, so three covers removing every player but the one
 * playing (a child past the gate removing siblings one after another, or a
 * family tidying up). Each kept game is one player's (a few KB, at most
 * about 60 KB with five kept battles), so three stay well inside what any
 * browser allows; a fourth removal lets the oldest go.
 */
export const KEPT_REMOVED = 3;

/**
 * Four players at most: siblings who share one tablet are usually two to
 * four; four big crests fit a 320 px phone two by two with no scrolling;
 * and every bundle is kept in this tablet's storage, so a small number
 * keeps that well inside what any browser allows.
 */
export const MAX_PLAYERS = 4;
/** Crests to choose from (ui/playerCrests.ts draws them): twice the players, so each child still has a choice. */
export const PLAYER_CREST_COUNT = 8;

/**
 * The settings fields each player keeps their own, and why: the name and
 * the profile crest are the child's (a save code already carries both); the
 * friend-game nickname is how a friend tells the siblings apart; and
 * Left-handed fits a child's hand, not a tablet. Everything else in the
 * settings (volumes, graphics, text size, colours, Card tips, the Sparks
 * hint, Seasonal decorations, the Numbers choice) suits the tablet and is
 * one for everyone.
 */
export const PLAYER_PREFS = ["playerName", "crest", "nick", "leftHanded"] as const;
export type PlayerPrefs = Pick<Prefs, (typeof PLAYER_PREFS)[number]>;

/** The storage the players need (localStorage, or a stand-in in tests). */
export interface PlayerStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length?: number;
  key?(index: number): string | null;
}

export interface PlayerEntry {
  /** "p1", "p2", …: never reused, so a removed player's leftovers can never be taken for another. */
  id: string;
  /** 0..PLAYER_CREST_COUNT-1, each player a different one. */
  crest: number;
}

export interface Roster {
  v: 1;
  /** How many switches this tablet has made: a tab that started under another number is out of date. */
  gen: number;
  /** The player playing now (their game is in the usual keys). */
  active: string;
  /** The number the next new player's id takes. */
  next: number;
  players: PlayerEntry[];
  /** A switch under way (steps 2 to 4). */
  switching?: { from: string; to: string };
}

/** One player's game, while another plays. */
export interface PlayerBundle {
  /** When it was put aside (ms). */
  at: number;
  /** Their progress keys (saveKeys.ts "progress"). */
  keys: Record<string, string>;
  /** Their own device keys (saveKeys.ts "perPlayer"). */
  dev: Record<string, string>;
  prefs: PlayerPrefs;
}

const ID = /^p[1-9][0-9]{0,5}$/;
const isCrest = (c: unknown): c is number => typeof c === "number" && Number.isInteger(c) && c >= 0 && c < PLAYER_CREST_COUNT;

function get(store: PlayerStore, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

// ---- The roster ----------------------------------------------------------------------

/** A roster as stored, checked; null when it is not one. */
export function sanitizeRoster(raw: unknown): Roster | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.players)) return null;
  const players: PlayerEntry[] = [];
  const crests = new Set<number>();
  let top = 0;
  for (const p of r.players) {
    if (!p || typeof p !== "object") continue;
    const id = (p as Record<string, unknown>).id;
    const crest = (p as Record<string, unknown>).crest;
    if (typeof id !== "string" || !ID.test(id) || players.some((q) => q.id === id)) continue;
    // A crest taken twice (or none): the next free one, so the children can still tell them apart.
    let c = isCrest(crest) && !crests.has(crest) ? crest : -1;
    if (c < 0) for (let i = 0; i < PLAYER_CREST_COUNT && c < 0; i++) if (!crests.has(i)) c = i;
    if (c < 0) continue;
    crests.add(c);
    players.push({ id, crest: c });
    top = Math.max(top, Number(id.slice(1)));
  }
  if (players.length === 0) return null;
  const active = typeof r.active === "string" && players.some((p) => p.id === r.active) ? r.active : null;
  if (!active) return null;
  const gen = typeof r.gen === "number" && Number.isInteger(r.gen) && r.gen >= 0 ? r.gen : 0;
  const next = typeof r.next === "number" && Number.isInteger(r.next) && r.next > top ? r.next : top + 1;
  const out: Roster = { v: 1, gen, active, next, players };
  const sw = r.switching as Record<string, unknown> | undefined;
  if (sw && typeof sw === "object" && typeof sw.from === "string" && typeof sw.to === "string") {
    if (players.some((p) => p.id === sw.from) && players.some((p) => p.id === sw.to) && sw.from !== sw.to) {
      out.switching = { from: sw.from, to: sw.to };
    }
  }
  return out;
}

/** The roster, or null (one player: none was ever made, or it does not read). */
export function readRoster(store: PlayerStore): Roster | null {
  const raw = get(store, PLAYERS_KEY);
  if (!raw) return null;
  try {
    return sanitizeRoster(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** May throw (storage full). */
function writeRoster(store: PlayerStore, r: Roster): void {
  const out: Roster = { v: 1, gen: r.gen, active: r.active, next: r.next, players: r.players.map((p) => ({ id: p.id, crest: p.crest })) };
  if (r.switching) out.switching = { ...r.switching };
  store.setItem(PLAYERS_KEY, JSON.stringify(out));
}

/** How many players this tablet has (1 without a roster). */
export function playerCount(store: PlayerStore | null): number {
  if (!store) return 1;
  return readRoster(store)?.players.length ?? 1;
}

/** The switch counter a tab compares with the one it started under (0 without a roster). */
export function rosterGen(store: PlayerStore): number {
  return readRoster(store)?.gen ?? 0;
}

// ---- Bundles -------------------------------------------------------------------------

function sanitizeStrings(raw: unknown, keep: (k: string) => boolean): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string" && keep(k)) out[k] = v;
  return out;
}

const perPlayerDevice = new Set(PER_PLAYER_DEVICE_KEYS);

function playerPrefs(raw: unknown): PlayerPrefs {
  const p = sanitizePrefs(raw && typeof raw === "object" ? raw : {});
  return { playerName: p.playerName, crest: p.crest, nick: p.nick, leftHanded: p.leftHanded };
}

/** A bundle as stored, checked (only registered keys of the right kind stay). */
export function sanitizeBundle(raw: unknown): PlayerBundle | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    at: typeof r.at === "number" && Number.isFinite(r.at) ? r.at : 0,
    keys: sanitizeStrings(r.keys, isProgressKey),
    dev: sanitizeStrings(r.dev, (k) => perPlayerDevice.has(k)),
    prefs: playerPrefs(r.prefs),
  };
}

/** Every bundle kept (by player id). An unreadable saves key reads as empty, and is never written over (see `writable`). */
export function readBundles(store: PlayerStore): Record<string, PlayerBundle> {
  const out: Record<string, PlayerBundle> = {};
  const raw = get(store, PLAYER_SAVES_KEY);
  if (!raw) return out;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) return out;
  for (const [id, b] of Object.entries(json as Record<string, unknown>)) {
    if (!ID.test(id)) continue;
    const s = sanitizeBundle(b);
    if (s) out[id] = s;
  }
  return out;
}

/**
 * True when the saves key may be rewritten: it is absent or reads. A saves
 * key that does not read is left exactly as it is (nothing writes over it),
 * so a grown-up can still get help with it; the players stay listed.
 */
function writable(store: PlayerStore): boolean {
  const raw = get(store, PLAYER_SAVES_KEY);
  if (raw === null) return true;
  try {
    const json: unknown = JSON.parse(raw);
    return !!json && typeof json === "object" && !Array.isArray(json);
  } catch {
    return false;
  }
}

/** May throw (storage full). An empty set removes the key. */
function writeBundles(store: PlayerStore, bundles: Record<string, PlayerBundle>): void {
  if (Object.keys(bundles).length === 0) {
    store.removeItem(PLAYER_SAVES_KEY);
    return;
  }
  store.setItem(PLAYER_SAVES_KEY, JSON.stringify(bundles));
}

/** Every progress key stored now: the listed keys, plus any under a progress prefix. */
export function storedProgress(store: PlayerStore): string[] {
  const out = new Set<string>();
  for (const k of PROGRESS_KEYS) if (get(store, k) !== null) out.add(k);
  if (PROGRESS_PREFIXES.length > 0 && typeof store.length === "number" && store.key) {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && isProgressKey(k)) out.add(k);
    }
  }
  return [...out];
}

function readPrefsBlob(store: PlayerStore): unknown {
  const raw = get(store, PREFS_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** The game of the player playing now, from the usual keys. */
export function gatherBundle(store: PlayerStore, now: number): PlayerBundle {
  const keys: Record<string, string> = {};
  for (const k of storedProgress(store)) {
    const v = get(store, k);
    if (v !== null) keys[k] = v;
  }
  const dev: Record<string, string> = {};
  for (const k of PER_PLAYER_DEVICE_KEYS) {
    const v = get(store, k);
    if (v !== null) dev[k] = v;
  }
  return { at: now, keys, dev, prefs: playerPrefs(readPrefsBlob(store)) };
}

/** Keys a game without them leaves as they are on this tablet (the edition). */
const KEEP_IF_ABSENT = new Set(SAVE_KEYS.filter((d) => d.keepIfAbsent).map((d) => d.key));

/**
 * A new player's game: nothing yet, except what the tablet keeps for
 * everyone who has none (the edition: a new player plays the edition the
 * tablet is in). The first-steps computer opponent, a new trail and the
 * guided battle all follow from an empty game.
 */
export function freshBundle(store: PlayerStore, now: number): PlayerBundle {
  const keys: Record<string, string> = {};
  for (const k of KEEP_IF_ABSENT) {
    const v = get(store, k);
    if (v !== null) keys[k] = v;
  }
  return {
    at: now,
    keys,
    dev: {},
    prefs: { playerName: DEFAULT_PREFS.playerName, crest: DEFAULT_PREFS.crest, nick: DEFAULT_PREFS.nick, leftHanded: DEFAULT_PREFS.leftHanded },
  };
}

/**
 * Put `b` into the usual keys: progress keys it lacks are removed (the
 * edition stays), its own device keys likewise, and its settings fields go
 * into the settings blob, leaving every other setting as it is. The Undo
 * copy is written last: an open tab of an older build reloads when it
 * changes, and by then everything else is in. May throw (storage full).
 */
export function writeBundleLive(store: PlayerStore, b: PlayerBundle): void {
  for (const k of storedProgress(store)) {
    if (!(k in b.keys) && !KEEP_IF_ABSENT.has(k)) store.removeItem(k);
  }
  for (const [k, v] of Object.entries(b.keys)) store.setItem(k, v);
  const blob = readPrefsBlob(store);
  const was = sanitizePrefs(blob);
  const same = PLAYER_PREFS.every((f) => was[f] === b.prefs[f]);
  if (!same) store.setItem(PREFS_KEY, JSON.stringify(sanitizePrefs({ ...was, ...b.prefs })));
  const devOrder = [...PER_PLAYER_DEVICE_KEYS.filter((k) => k !== BACKUP_KEY), BACKUP_KEY];
  for (const k of devOrder) {
    const v = b.dev[k];
    if (v === undefined) {
      if (get(store, k) !== null) store.removeItem(k);
    } else store.setItem(k, v);
  }
}

/**
 * Make every open tab of the game look again: older builds reload when the
 * Undo copy changes, so it is touched and left exactly as it was (the same
 * text with a space added and taken off again; with no copy, a mark that is
 * removed at once). Never throws.
 */
export function nudgeOtherTabs(store: PlayerStore): void {
  try {
    const was = store.getItem(BACKUP_KEY);
    if (was === null) {
      store.setItem(BACKUP_KEY, "{}");
      store.removeItem(BACKUP_KEY);
    } else {
      store.setItem(BACKUP_KEY, `${was} `);
      store.setItem(BACKUP_KEY, was);
    }
  } catch {
    // storage full or blocked: this build's own tabs still reload on the roster
  }
}

// ---- Adding, switching, removing ----------------------------------------------------

export type PlayerFail = "full" | "storage" | "stale" | "missing" | "crest" | "playing" | "busy";
export type PlayerResult = { ok: true; id: string } | { ok: false; reason: PlayerFail };

/** The first crest nobody has. */
function freeCrest(taken: Iterable<number>, avoid = -1): number {
  const t = new Set(taken);
  for (let i = 0; i < PLAYER_CREST_COUNT; i++) if (!t.has(i) && i !== avoid) return i;
  return -1;
}

/** Crests nobody on this tablet has yet. */
export function freeCrests(store: PlayerStore): number[] {
  const r = readRoster(store);
  const taken = new Set(r ? r.players.map((p) => p.crest) : [0]);
  return Array.from({ length: PLAYER_CREST_COUNT }, (_, i) => i).filter((i) => !taken.has(i));
}

/**
 * Add a new player with this crest (they start fresh; the caller then
 * switches to them). The first time, today's game becomes the first player,
 * with the first crest the new one did not take. `gen`: the switch count
 * this tab started under (a tab that is out of date adds nobody).
 */
export function addPlayer(store: PlayerStore, crest: number, gen: number, now: number): PlayerResult {
  if (!isCrest(crest)) return { ok: false, reason: "crest" };
  let roster = readRoster(store);
  if (roster?.switching) return { ok: false, reason: "busy" };
  if ((roster?.gen ?? 0) !== gen) return { ok: false, reason: "stale" };
  if (!writable(store)) return { ok: false, reason: "storage" };
  try {
    if (!roster) {
      // Today's game becomes the first player: written before any bundle, so a bundle is never without a roster.
      if (get(store, PLAYERS_KEY) !== null) return { ok: false, reason: "busy" }; // there but unreadable: the next start rebuilds it
      roster = { v: 1, gen: 0, active: "p1", next: 2, players: [{ id: "p1", crest: freeCrest([crest]) }] };
      writeRoster(store, roster);
    }
    if (roster.players.length >= MAX_PLAYERS) return { ok: false, reason: "full" };
    if (roster.players.some((p) => p.crest === crest)) return { ok: false, reason: "crest" };
    const id = `p${roster.next}`;
    // The bundle first, then the roster: a cut-off add leaves only a bundle nobody owns, dropped at the next start.
    const bundles = readBundles(store);
    bundles[id] = freshBundle(store, now);
    writeBundles(store, bundles);
    writeRoster(store, { ...roster, next: roster.next + 1, players: [...roster.players, { id, crest }] });
    return { ok: true, id };
  } catch {
    return { ok: false, reason: "storage" };
  }
}

export interface SwitchOpts {
  /** The switch count this tab started under. */
  gen: number;
  now: number;
  /** Called with the new count as soon as the switch is under way, before the usual keys change (the tab's own guard follows it). */
  onGen?: (gen: number) => void;
}

/**
 * Switch to player `to` (steps in the file comment). The caller reloads the
 * page after an ok. Nothing is lost on any failure: either nothing changed,
 * or the next start finishes or undoes the switch.
 */
export function switchPlayer(store: PlayerStore, to: string, opts: SwitchOpts): PlayerResult {
  const roster = readRoster(store);
  if (!roster) return { ok: false, reason: "missing" };
  if (roster.switching) return { ok: false, reason: "busy" };
  if (roster.gen !== opts.gen) return { ok: false, reason: "stale" };
  if (!roster.players.some((p) => p.id === to)) return { ok: false, reason: "missing" };
  if (roster.active === to) return { ok: true, id: to };
  if (!writable(store)) return { ok: false, reason: "storage" };
  const from = roster.active;
  const bundles = readBundles(store);
  const incoming = bundles[to] ?? freshBundle(store, opts.now);
  const outgoing = gatherBundle(store, opts.now);
  // 1. A's game is put aside.
  try {
    writeBundles(store, { ...bundles, [from]: outgoing });
  } catch {
    return { ok: false, reason: "storage" };
  }
  // 2. The switch is under way: other tabs stop writing from here.
  const gen = roster.gen + 1;
  const during: Roster = { ...roster, gen, switching: { from, to } };
  try {
    writeRoster(store, during);
  } catch {
    return { ok: false, reason: "storage" }; // A's copy is dropped at the next start: A is still playing
  }
  opts.onGen?.(gen);
  // 3. B's game into the usual keys.
  try {
    writeBundleLive(store, incoming);
  } catch {
    rollBack(store, during, outgoing);
    return { ok: false, reason: "storage" };
  }
  // 4. B is playing. 5. B's copy is dropped. A cut-off here is finished at the next start.
  try {
    writeRoster(store, { ...during, active: to, switching: undefined });
    const rest = { ...readBundles(store) };
    delete rest[to];
    writeBundles(store, rest);
  } catch {
    // the next start finishes it: both games are still kept
  }
  nudgeOtherTabs(store);
  return { ok: true, id: to };
}

/** A's game back into the usual keys after B's did not fit; the switch is called off. Leaves it for the next start when even that fails. */
function rollBack(store: PlayerStore, during: Roster, outgoing: PlayerBundle): boolean {
  const from = during.switching?.from ?? during.active;
  try {
    writeBundleLive(store, outgoing);
    writeRoster(store, { ...during, active: from, switching: undefined });
  } catch {
    return false; // the roster still says "switching": the next start tries again
  }
  try {
    const rest = { ...readBundles(store) };
    delete rest[from];
    writeBundles(store, rest);
  } catch {
    // a leftover copy of the player playing now is dropped at the next start
  }
  nudgeOtherTabs(store);
  return true;
}

/**
 * Remove a player (never the one playing now). Their game is gone from
 * this tablet; the caller offers their save code first and asks a
 * grown-up. The roster first, then the bundle: a cut-off removal leaves a
 * bundle nobody owns, dropped at the next start.
 */
export function removePlayer(store: PlayerStore, id: string, gen: number, now = Date.now()): PlayerResult {
  const roster = readRoster(store);
  if (!roster || !roster.players.some((p) => p.id === id)) return { ok: false, reason: "missing" };
  if (roster.switching) return { ok: false, reason: "busy" };
  if (roster.gen !== gen) return { ok: false, reason: "stale" };
  if (roster.active === id) return { ok: false, reason: "playing" };
  // Their game is kept aside first, newest first beside the ones removed
  // before (KEPT_REMOVED at most): no room for it even alone, nothing is removed.
  const bundle = readBundles(store)[id];
  const crest = roster.players.find((p) => p.id === id)!.crest;
  if (bundle) {
    const kept = [{ id, crest, at: now, bundle }, ...readRemoved(store).filter((r) => r.id !== id)].slice(0, KEPT_REMOVED);
    if (!writeRemoved(store, kept, true)) return { ok: false, reason: "storage" };
  }
  try {
    writeRoster(store, { ...roster, players: roster.players.filter((p) => p.id !== id) });
  } catch {
    return { ok: false, reason: "storage" };
  }
  if (writable(store)) {
    try {
      const rest = { ...readBundles(store) };
      delete rest[id];
      writeBundles(store, rest);
    } catch {
      // dropped at the next start
    }
  }
  return { ok: true, id };
}

/** One removed player kept aside. */
interface RemovedEntry {
  /** Their id when they were removed (a removal cut off before the roster changed still lists it). */
  id: string;
  crest: number;
  /** When they were removed (ms). */
  at: number;
  bundle: PlayerBundle;
}

/**
 * What REMOVED_KEY holds: the newest removed player at the top, as builds
 * before round 10 wrote and read it (so an older tab still finds the
 * newest), and the ones removed before in `older`, newest first.
 */
interface Removed extends RemovedEntry {
  v: 1;
  older?: RemovedEntry[];
}

function sanitizeRemoved(raw: unknown): RemovedEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<RemovedEntry>;
  if (typeof r.id !== "string" || !isCrest(r.crest)) return null;
  const bundle = sanitizeBundle(r.bundle);
  return bundle ? { id: r.id, crest: r.crest, at: Number(r.at) || 0, bundle } : null;
}

/** Every removed player kept, newest first, whether or not the roster still lists them. */
function readRemoved(store: PlayerStore): RemovedEntry[] {
  const raw = get(store, REMOVED_KEY);
  if (!raw) return [];
  try {
    const r = JSON.parse(raw) as Partial<Removed> | null;
    if (!r || r.v !== 1) return [];
    const out: RemovedEntry[] = [];
    for (const one of [r, ...(Array.isArray(r.older) ? r.older : [])]) {
      const e = sanitizeRemoved(one);
      if (e && !out.some((o) => o.id === e.id)) out.push(e);
    }
    return out.slice(0, KEPT_REMOVED);
  } catch {
    return [];
  }
}

/**
 * Keep `list` (newest first). With `shrink`, a full tablet lets the oldest
 * go until the rest fits (the newest alone at least). False when nothing
 * could be written.
 */
function writeRemoved(store: PlayerStore, list: RemovedEntry[], shrink: boolean): boolean {
  if (!list.length) {
    try {
      store.removeItem(REMOVED_KEY);
      return true;
    } catch {
      return false;
    }
  }
  for (let n = list.length; n >= (shrink ? 1 : list.length); n--) {
    const [top, ...older] = list.slice(0, n);
    const value: Removed = { v: 1, ...top, ...(older.length ? { older } : {}) };
    try {
      store.setItem(REMOVED_KEY, JSON.stringify(value));
      return true;
    } catch {
      // too big for what is left: one fewer
    }
  }
  return false;
}

/** A removed player a grown-up can bring back. */
export interface RemovedPlayer {
  /** Their id when they were removed (pass it to restoreRemoved). */
  id: string;
  crest: number;
  at: number;
  bundle: PlayerBundle;
}

/**
 * The removed players kept aside, newest first (KEPT_REMOVED at most). A
 * player the roster still lists (a removal cut off half way) is not offered.
 */
export function removedPlayers(store: PlayerStore): RemovedPlayer[] {
  const listed = new Set(readRoster(store)?.players.map((p) => p.id) ?? []);
  return readRemoved(store).filter((r) => !listed.has(r.id));
}

/** The last player removed and kept aside, or null (removedPlayers' newest). */
export function removedPlayer(store: PlayerStore): { crest: number; at: number; bundle: PlayerBundle } | null {
  const r = removedPlayers(store)[0];
  return r ? { crest: r.crest, at: r.at, bundle: r.bundle } : null;
}

/**
 * Bring a removed player back (Grown-ups corner): the one removed as `which`
 * (their old id), or the last one removed. They come back as a new id, with
 * their own crest if nobody took it meanwhile (else the first free one), and
 * their kept copy is dropped (the others stay kept). The bundle first, then
 * the roster, then the copy: a bring-back cut off before the roster changed
 * leaves the copy to try again (the next start drops a bundle nobody owns).
 */
export function restoreRemoved(store: PlayerStore, gen: number, which?: string): PlayerResult {
  const all = removedPlayers(store);
  const kept = which === undefined ? all[0] : all.find((r) => r.id === which);
  if (!kept) return { ok: false, reason: "missing" };
  const roster = readRoster(store);
  if (!roster) return { ok: false, reason: "missing" };
  if (roster.switching) return { ok: false, reason: "busy" };
  if (roster.gen !== gen) return { ok: false, reason: "stale" };
  if (roster.players.length >= MAX_PLAYERS) return { ok: false, reason: "full" };
  if (!writable(store)) return { ok: false, reason: "storage" };
  const taken = roster.players.map((p) => p.crest);
  const crest = taken.includes(kept.crest) ? freeCrest(taken) : kept.crest;
  const id = `p${roster.next}`;
  try {
    writeBundles(store, { ...readBundles(store), [id]: kept.bundle });
    writeRoster(store, { ...roster, next: roster.next + 1, players: [...roster.players, { id, crest }] });
  } catch {
    return { ok: false, reason: "storage" };
  }
  // The others stay kept (a shorter list fits where the longer one did). If
  // even that cannot be written, all copies go rather than offer this player twice.
  if (!writeRemoved(store, readRemoved(store).filter((r) => r.id !== kept.id), false)) {
    try {
      store.removeItem(REMOVED_KEY);
    } catch {
      // nothing more can be done here
    }
  }
  return { ok: true, id };
}

/** Give a player another crest (one nobody else has). */
export function setPlayerCrest(store: PlayerStore, id: string, crest: number): PlayerResult {
  if (!isCrest(crest)) return { ok: false, reason: "crest" };
  const roster = readRoster(store);
  if (!roster || !roster.players.some((p) => p.id === id)) return { ok: false, reason: "missing" };
  if (roster.players.some((p) => p.crest === crest && p.id !== id)) return { ok: false, reason: "crest" };
  try {
    writeRoster(store, { ...roster, players: roster.players.map((p) => (p.id === id ? { ...p, crest } : p)) });
  } catch {
    return { ok: false, reason: "storage" };
  }
  return { ok: true, id };
}

/** A player's game for the picker: the one playing now from the usual keys, the others from their bundle. */
export function bundleOf(store: PlayerStore, id: string, now: number): PlayerBundle | null {
  const roster = readRoster(store);
  if (!roster || roster.active === id) return gatherBundle(store, now);
  return readBundles(store)[id] ?? null;
}

/** What the picker shows under a crest: trophies, and the name if the child typed one. */
export function bundleSummary(b: PlayerBundle | null): { trophies: number; name: string } {
  const t = Number(b?.keys["cr-clone-trophies"]);
  return { trophies: Number.isFinite(t) && t > 0 ? Math.floor(t) : 0, name: b?.prefs.playerName ?? "" };
}

// ---- At the start of every load --------------------------------------------------------

export type Recovery = "none" | "tidied" | "finished" | "undone" | "rebuilt" | "stuck";

/**
 * Run first, before anything reads the game: finish or undo a switch that
 * was cut off, drop a leftover copy of the player playing now and bundles
 * nobody owns, and rebuild a roster that does not read. Never throws.
 */
export function recoverPlayers(store: PlayerStore): Recovery {
  try {
    return recover(store);
  } catch {
    return "stuck";
  }
}

function recover(store: PlayerStore): Recovery {
  const raw = get(store, PLAYERS_KEY);
  const roster = raw === null ? null : readRoster(store);
  if (raw !== null && !roster) return rebuild(store);
  if (!roster) {
    // No roster but bundles: something took the roster away. Keep every game.
    return Object.keys(readBundles(store)).length > 0 ? rebuild(store) : "none";
  }
  if (roster.switching) {
    const { from, to } = roster.switching;
    const bundles = readBundles(store);
    const back = bundles[from];
    const ahead = bundles[to];
    if (!back) {
      // A's game was never put aside (it cannot be, by the order above): A is still in the usual keys.
      writeRoster(store, { ...roster, switching: undefined });
      return "undone";
    }
    if (ahead) {
      try {
        writeBundleLive(store, ahead);
        writeRoster(store, { ...roster, active: to, switching: undefined });
      } catch {
        return rollBack(store, roster, back) ? "undone" : "stuck";
      }
      tidy(store);
      nudgeOtherTabs(store);
      return "finished";
    }
    return rollBack(store, roster, back) ? "undone" : "stuck";
  }
  return tidy(store) ? "tidied" : "none";
}

/** Drop a copy of the player playing now and bundles nobody owns. True when something changed. */
function tidy(store: PlayerStore): boolean {
  const roster = readRoster(store);
  if (!roster || roster.switching || !writable(store)) return false;
  const bundles = readBundles(store);
  const listed = new Set(roster.players.map((p) => p.id));
  const keep: Record<string, PlayerBundle> = {};
  let changed = false;
  for (const [id, b] of Object.entries(bundles)) {
    if (id === roster.active || !listed.has(id)) changed = true;
    else keep[id] = b;
  }
  if (!changed) return false;
  try {
    writeBundles(store, keep);
  } catch {
    return false;
  }
  return true;
}

/** A roster from the bundles: each bundle a player, and the game in the usual keys one more, playing now. */
function rebuild(store: PlayerStore): Recovery {
  const ids = Object.keys(readBundles(store)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const top = ids.reduce((m, id) => Math.max(m, Number(id.slice(1))), 0);
  const active = `p${top + 1}`;
  // The player playing now first, so they always get a crest.
  const players: PlayerEntry[] = [];
  for (const id of [active, ...ids]) players.push({ id, crest: freeCrest(players.map((p) => p.crest)) });
  const usable = players.filter((p) => p.crest >= 0);
  try {
    writeRoster(store, { v: 1, gen: 0, active, next: top + 2, players: usable });
  } catch {
    return "stuck";
  }
  return "rebuilt";
}
