/**
 * Every browser-storage key the game uses ('cr-clone-*'), in one list, with
 * where it belongs:
 *
 * - "progress": the kid's game. It goes into a save code (meta/saveCode.ts)
 *   and moves to another tablet: trophies, gold, cards, levels, shards,
 *   gifts, decks, Crown Pass, Trophy Trail, quests, achievements, season,
 *   champion, tutorial, battle setup choices, the tower looks chosen in
 *   the wardrobe, keepsakes (the Eid crest) and the edition. The old gems and chest keys stay listed
 *   as progress: a save code from before gifts still carries them, and
 *   giftConvert.ts turns them into gold and gifts once, after the code is
 *   loaded.
 * - "device": this tablet only. It never goes into a save and a load never
 *   changes it: settings (volumes, graphics, text size, team colours),
 *   graphics memory, the relay address, the replay tape, the problem log,
 *   one-time notices about this device, session flags and the pre-load
 *   backup itself.
 *
 * Players (meta/players.ts, S61): siblings on one tablet each keep their
 * own game. The player who is playing now keeps theirs in the keys below,
 * as before, so every loader works as it did; the other players' games wait
 * in one device key ('cr-clone-player-saves') and never go into a save
 * code (a code carries only the player who made it). Progress keys are each
 * player's own. A few device keys are too ("perPlayer"): still never in a
 * save code, but each player keeps their own on this tablet (the Undo copy,
 * the one-time notices about the child's own game). So are four fields of
 * the settings blob: the name, the profile crest, the friend-game nickname
 * and Left-handed (players.ts PLAYER_PREFS says why). Volumes, graphics,
 * text size, colours and the other switches suit the tablet and stay one
 * for everyone.
 *
 * Two choices, written down so nobody has to guess:
 * - The edition ('cr-clone-arena-theme') travels with the save: a kid who
 *   moves to a new tablet keeps playing the edition they know. A save made
 *   before any edition was picked leaves this tablet's edition alone.
 * - Settings ('cr-clone-settings') stay on the device, because volumes,
 *   graphics and text size suit a tablet, not a kid. The kid's name and
 *   crest live in that blob too; the save code carries those two fields on
 *   their own (saveCode.ts, "who"), so the profile card still moves.
 *
 * src/meta/saveKeys.test.ts scans every non-test .ts file in src for
 * 'cr-clone-' string literals and template prefixes: a key that is not
 * listed here fails the build, and so does a listed key nothing uses any
 * more (except any still on PENDING_ROUND2_KEYS below).
 */

export type SaveKeyClass = "progress" | "device";

/**
 * What the stored text looks like, checked when a save is loaded:
 * "json" must parse as JSON, "number" is a plain finite number, "text" is any short
 * string (the app's own loaders check the meaning after the reload).
 */
export type SaveValueShape = "json" | "number" | "text";

export interface SaveKeyDef {
  key: string;
  cls: SaveKeyClass;
  shape: SaveValueShape;
  /** The key is a prefix: every key that starts with it is covered. */
  prefix?: boolean;
  /** Only these values load (the edition). */
  values?: readonly string[];
  /** A save without this key leaves this device's value alone (instead of removing it). */
  keepIfAbsent?: boolean;
  /** Lives in sessionStorage, not localStorage. */
  session?: boolean;
  /**
   * Device keys only: never in a save code, but each player on this tablet
   * keeps their own (meta/players.ts moves it with the player).
   */
  perPlayer?: boolean;
  /** Who owns it and why it is in its class. */
  note: string;
}

/**
 * Keys that changes built in parallel add, registered ahead so the scan
 * passes the moment they land; the stale-entry check skips them until then.
 * Once a key is used in src, saveKeys.test.ts fails until it is taken off
 * this list, so the exemption ends when the key lands (the merge that
 * brings it in removes it here). Empty: the four round-2 keys (problem log,
 * graphics memory and note, offline note) landed in the round-2 merge.
 */
export const PENDING_ROUND2_KEYS: ReadonlySet<string> = new Set<string>([]);

const P = "progress" as const;
const D = "device" as const;

export const SAVE_KEYS: readonly SaveKeyDef[] = [
  // ---- Profile (meta/progress.ts)
  { key: "cr-clone-trophies", cls: P, shape: "number", note: "trophies (progress.ts)" },
  { key: "cr-clone-gold", cls: P, shape: "number", note: "gold (progress.ts)" },
  { key: "cr-clone-gems", cls: P, shape: "number", note: "old gems: read once and turned into gold (giftConvert.ts)" },
  { key: "cr-clone-levels", cls: P, shape: "json", note: "card levels (progress.ts)" },
  { key: "cr-clone-owned", cls: P, shape: "json", note: "owned cards (progress.ts)" },
  { key: "cr-clone-shards", cls: P, shape: "json", note: "card shards (progress.ts)" },
  { key: "cr-clone-chests", cls: P, shape: "json", note: "old chest slots: read once and turned into gifts (giftConvert.ts)" },
  { key: "cr-clone-deck", cls: P, shape: "json", note: "the active deck (progress.ts)" },
  {
    key: "cr-clone-meta-v1",
    cls: P,
    shape: "text",
    note: "profile migration done (progress.ts); without it the next boot would reset gold and cards",
  },
  { key: "cr-clone-deck-slots", cls: P, shape: "json", note: "saved deck slots (decks.ts)" },
  // ---- Rewards and goals
  { key: "cr-clone-pass", cls: P, shape: "json", note: "Crown Pass (pass.ts)" },
  { key: "cr-clone-tower-flair", cls: P, shape: "json", note: "tower flair won on the pass (pass.ts)" },
  { key: "cr-clone-emotes-unlocked", cls: P, shape: "json", note: "emotes won on the pass (pass.ts)" },
  {
    key: "cr-clone-wardrobe",
    cls: P,
    shape: "json",
    note: "tower looks chosen in the wardrobe (wardrobe.ts); owning a look comes from trophies, challenges and the pass, which travel too",
  },
  {
    key: "cr-clone-keepsakes",
    cls: P,
    shape: "json",
    note: "keepsakes given once and kept forever: the Eid crest, a wardrobe banner (keepsakes.ts, S50)",
  },
  { key: "cr-clone-road", cls: P, shape: "json", note: "Trophy Trail claims (road.ts)" },
  {
    key: "cr-clone-banners",
    cls: P,
    shape: "json",
    note: "Four Banners (fourBanners.ts, S41): the run in progress (its decks, banners planted, tries left), runs finished (they earn looks) and which sizes were announced and opened",
  },
  { key: "cr-clone-quests", cls: P, shape: "json", note: "quests, kept until collected (quests.ts)" },
  { key: "cr-clone-achievements", cls: P, shape: "json", note: "achievements and lifetime counters (achievements.ts)" },
  { key: "cr-clone-season", cls: P, shape: "json", note: "season and its best (achievements.ts)" },
  {
    key: "cr-clone-gifts",
    cls: P,
    shape: "json",
    note: "gifts saved for later with their contents, the card trail, the first win of the day, and the record of the one save conversion (gifts.ts, giftConvert.ts)",
  },
  { key: "cr-clone-chests-earned", cls: P, shape: "number", note: "old chests-earned count: read once, then cleared (giftConvert.ts)" },
  { key: "cr-clone-free-chest-at", cls: P, shape: "number", note: "old free chest time: a ready one becomes a gift once, then cleared (giftConvert.ts)" },
  { key: "cr-clone-legendary-pity", cls: P, shape: "number", note: "old legendary counter: cleared once, gifts have no hidden counter (giftConvert.ts)" },
  { key: "cr-clone-reward-inbox", cls: P, shape: "json", note: "payouts waiting on Home: the Season over card and the pass tiers it pays (inbox.ts, rewardsWire.ts)" },
  { key: "cr-clone-draft-run", cls: P, shape: "json", note: "the draft run in progress (rewardsWire.ts)" },
  { key: "cr-clone-challenges-done", cls: P, shape: "json", note: "challenges already cleared (match/rewards.ts)" },
  {
    key: "cr-clone-puzzles",
    cls: P,
    shape: "json",
    note: "attack puzzles solved, and the misses that bring a puzzle's hint (puzzleProgress.ts, S39)",
  },
  {
    key: "cr-clone-adventure",
    cls: P,
    shape: "json",
    note: "Adventure Trail battles won, harder versions won, banner marks, and the misses that offer a gentler try (adventureProgress.ts, S38)",
  },
  {
    key: "cr-clone-replays",
    cls: P,
    shape: "json",
    note: "the last few solo battles to watch again, both sides' moves, at most 5 and about 48 KB (meta/replays.ts, S43): each player's own, and it moves with their save",
  },
  { key: "cr-clone-daily-done", cls: P, shape: "text", note: "the day the daily was cleared (match/rewards.ts)" },
  { key: "cr-clone-streak", cls: P, shape: "json", note: "win/loss streak (match/rewards.ts)" },
  { key: "cr-clone-friendly-wins", cls: P, shape: "number", note: "friendly match wins (online.ts)" },
  { key: "cr-clone-losses", cls: P, shape: "number", note: "losses on the profile card (profile.ts)" },
  { key: "cr-clone-seen-unlocks", cls: P, shape: "json", note: "features already announced (unlocks.ts)" },
  {
    key: "cr-clone-first-steps",
    cls: P,
    shape: "json",
    note: "trophy battles played and won, for the calm first Home (firstSteps.ts)",
  },
  // ---- Champion, tutorial and battle setup
  { key: "cr-clone-champion", cls: P, shape: "json", note: "the Studio champion (customcard.ts)" },
  { key: "cr-clone-tutorial", cls: P, shape: "text", note: "tutorial step (tutorial.ts)" },
  { key: "cr-clone-tutored", cls: P, shape: "text", note: "tutorial finished (tutorial.ts)" },
  { key: "cr-clone-tutorial-paid", cls: P, shape: "text", note: "tutorial win already paid (tutorial.ts)" },
  { key: "cr-clone-chest-tapped", cls: P, shape: "text", note: "the kid has opened a gift from the shelf: no pointer hand (ui/screens/chests.ts)" },
  { key: "cr-clone-newcards-seen", cls: P, shape: "text", note: "the new-cards sheet was seen (newCards.ts)" },
  { key: "cr-clone-difficulty", cls: P, shape: "text", note: "bot difficulty choice (difficulty.ts)" },
  { key: "cr-clone-team-level", cls: P, shape: "number", note: "Team up: the computer's level last chosen, 0 to 4 (match/teamPlay.ts, S44)" },
  { key: "cr-clone-team-guide-seen", cls: P, shape: "text", note: "Team up's first-time guide was seen (match/teamPlay.ts, S44)" },
  { key: "cr-clone-auto-history", cls: P, shape: "json", note: "auto difficulty history (difficulty.ts)" },
  { key: "cr-clone-mode", cls: P, shape: "text", note: "chosen battle mode (modes.ts)" },
  { key: "cr-clone-ability", cls: P, shape: "text", note: "chosen king ability (abilities.ts)" },
  { key: "cr-clone-tower-troop", cls: P, shape: "text", note: "chosen tower troop (towers.ts)" },
  {
    key: "cr-clone-arena-theme",
    cls: P,
    shape: "text",
    values: ["normal", "arabic"],
    keepIfAbsent: true,
    note: "the edition (theme.ts, launcher/mode.ts): travels with the save",
  },
  // ---- This device only
  {
    key: "cr-clone-settings",
    cls: D,
    shape: "json",
    note: "settings (prefs.ts): volumes, the Music choice (Full, Rhythm only, Off) and Calm sound, graphics, text size, the Sparks hint, Card tips, Left-handed and Seasonal decorations switches, the Golden Age's Numbers choice (digits), the friend-game nickname id; the name and crest travel separately",
  },
  {
    key: "cr-clone-relay",
    cls: D,
    shape: "text",
    note: "relay picked with ?relay= (relayUrl.ts): only the dev server opened on its own computer; every other page removes it; never in a save",
  },
  {
    key: "cr-clone-replay",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "the last trophy battle's replay tape (main.ts); a few KB: each player's own, so Watch your last trophy battle is never a sibling's",
  },
  { key: "cr-clone-left-match", cls: D, shape: "json", note: "a ladder match left mid-battle on this device (leftMatch.ts)" },
  { key: "cr-clone-lobby-tab", cls: D, shape: "text", note: "an old lobby tab, cleared when the lobby opens (lobby.ts)" },
  { key: "cr-clone-coach-rotation", cls: D, shape: "number", note: "which coach tip shows next (coachTips.ts)" },
  {
    key: "cr-clone-battle-help",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "enemy cards already shown as new and the once-ever King tip (match/foeHelp.ts): one-time notices, each player meets them",
  },
  { key: "cr-clone-splash-hold", cls: D, shape: "text", session: true, note: "keep the splash over a reload (editionGate.ts)" },
  { key: "cr-clone-pulse-chest", cls: D, shape: "text", session: true, note: "a gift was just earned this session: Home points at the shelf (ui/screens/chests.ts)" },
  {
    key: "cr-clone-save-backup",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "progress before the last save was loaded (saveCode.ts): each player's own, so an Undo only ever puts back that player's game",
  },
  { key: "cr-clone-persist-asked", cls: D, shape: "text", note: "storage persistence asked for once (keepSafe.ts)" },
  { key: "cr-clone-home-tip-seen", cls: D, shape: "text", note: "iPhone/iPad 'Add to Home Screen' tip shown (keepSafe.ts)" },
  {
    key: "cr-clone-standalone-hint-seen",
    cls: D,
    shape: "text",
    note: "the Home Screen game's 'Played in Safari before?' hint shown (keepSafe.ts)",
  },
  {
    key: "cr-clone-save-loaded",
    cls: D,
    shape: "text",
    session: true,
    note: "a save was just loaded or undone: Home says so after the reload (saveSheet.ts)",
  },
  // ---- Round 2: the crash shield, auto graphics and offline boot
  { key: "cr-clone-problem-log", cls: D, shape: "json", note: "the local problem log (crash shield)" },
  { key: "cr-clone-gfx-memory", cls: D, shape: "json", note: "graphics level this device settled on (auto graphics)" },
  { key: "cr-clone-gfx-note-seen", cls: D, shape: "text", note: "graphics note shown (auto graphics)" },
  { key: "cr-clone-offline-ready-seen", cls: D, shape: "text", note: "'ready to play offline' note shown (offline boot)" },
  // ---- Round 6: What's new and Welcome back (S37), this tablet only
  {
    key: "cr-clone-news-seen",
    cls: D,
    shape: "text",
    perPlayer: true,
    note: "the newest What's new sheet shown on this tablet (ui/whatsNew.ts): a one-time notice, each player who knew the game sees it once",
  },
  {
    key: "cr-clone-last-played",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "the last day Home was open on this tablet and the card names seen then, for Welcome back (meta/comeback.ts): measured on this tablet only, never in a save; each player's own gap",
  },
  // ---- Round 7: Ramadan and Eid (S50), this tablet only
  {
    key: "cr-clone-festive-seen",
    cls: D,
    shape: "text",
    perPlayer: true,
    note: "the Ramadan and Eid greetings already shown on this tablet, the newest few (ui/festiveSheet.ts): one-time notices, each player is greeted once",
  },
  // ---- Round 10: the quiet NEW mark on three Trail tiles, this tablet only
  {
    key: "cr-clone-tiles-seen",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "the Trail tiles whose screen this player has opened (Adventure, Family turns, Watch again), so their one-time NEW mark goes (meta/tilesSeen.ts): a one-time notice like What's new, each player's own, never in a save",
  },
  // ---- Round 8: players on one tablet (S61), this tablet only
  {
    key: "cr-clone-players",
    cls: D,
    shape: "json",
    note: "who plays on this tablet: each player's crest, who is playing now, and a half-done switch (meta/players.ts); absent with one player",
  },
  {
    key: "cr-clone-player-saves",
    cls: D,
    shape: "json",
    note: "the games of the players not playing now (meta/players.ts): never in a save code, which carries only the player who made it",
  },
  {
    key: "cr-clone-player-removed",
    cls: D,
    shape: "json",
    note: "the last three players removed, newest first, so a grown-up can bring any of them back from the Grown-ups corner (meta/players.ts KEPT_REMOVED): this tablet only, never in a save code",
  },
  {
    key: "cr-clone-player-picked",
    cls: D,
    shape: "text",
    session: true,
    note: "Who is playing? was answered in this session: a reload does not ask again (ui/screens/players.ts)",
  },
  // ---- Round 8: the Grown-ups corner (S51), this tablet only
  {
    key: "cr-clone-grown-ups",
    cls: D,
    shape: "json",
    note: "the grown-ups' switches (app/grownUps.ts): friend games on or off, the friend's emotes hidden, the break reminder's minutes; a grown-up sets them for this tablet, never in a save",
  },
  {
    key: "cr-clone-play-clock",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "play time since the last break, for the break reminder (app/playClock.ts): counted on this tablet only, never in a save, never sent anywhere; each player's own, so a child who just picked up the tablet is not told to rest for a sibling's play (the grown-ups' minutes in cr-clone-grown-ups are the tablet's)",
  },
  // ---- Round 10: read-aloud (S53), this tablet only
  {
    key: "cr-clone-read-aloud",
    cls: D,
    shape: "text",
    perPlayer: true,
    note: "read-aloud for this player: tap (speaker buttons) or auto (and the lessons read as they show); absent is off (ui/readAloud.ts). A grown-up sets it in the Grown-ups corner; each player's own, because one sibling may not read yet; never in a save, since the voices belong to this tablet",
  },
  // ---- Round 10: the Helper and Slower pace (S55), this tablet only
  {
    key: "cr-clone-helper",
    cls: D,
    shape: "json",
    perPlayer: true,
    note: "the Helper and Slower pace (meta/helperSettings.ts): a grown-up allows them for this player in the Grown-ups corner, and the child's own two switches in Battle setup; a grown-up's choice for a child on this tablet, so never in a save, and each player's own",
  },
];

const EXACT = new Map<string, SaveKeyDef>();
const PREFIXES: SaveKeyDef[] = [];
for (const d of SAVE_KEYS) {
  if (d.prefix) PREFIXES.push(d);
  else EXACT.set(d.key, d);
}
// Longest prefix first, so the most specific entry wins.
PREFIXES.sort((a, b) => b.key.length - a.key.length);

/** The entry that covers this key (exact first, then the longest prefix), or undefined. */
export function saveKeyDef(key: string): SaveKeyDef | undefined {
  return EXACT.get(key) ?? PREFIXES.find((d) => key.startsWith(d.key));
}

/** True when this key goes into a save code. */
export function isProgressKey(key: string): boolean {
  return saveKeyDef(key)?.cls === "progress";
}

/** The exact (non-prefix) progress keys, in registry order. */
export const PROGRESS_KEYS: readonly string[] = SAVE_KEYS.filter((d) => d.cls === "progress" && !d.prefix).map(
  (d) => d.key,
);

/** Device keys each player keeps their own of (exact keys, registry order). */
export const PER_PLAYER_DEVICE_KEYS: readonly string[] = SAVE_KEYS.filter(
  (d) => d.cls === "device" && d.perPlayer && !d.prefix && !d.session,
).map((d) => d.key);

/** Progress prefixes (none today); keys under them are found by listing the store. */
export const PROGRESS_PREFIXES: readonly string[] = SAVE_KEYS.filter((d) => d.cls === "progress" && d.prefix).map(
  (d) => d.key,
);

/** True when a stored value has the shape its key expects. Unknown keys never pass. */
export function valueFits(key: string, value: string): boolean {
  const d = saveKeyDef(key);
  if (!d) return false;
  if (d.values && !d.values.includes(value)) return false;
  if (d.shape === "number") return /^-?\d{1,16}(\.\d{1,8})?$/.test(value);
  if (d.shape === "json") {
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  }
  return true;
}
