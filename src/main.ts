// First: page-wide error listeners feed the local problem log before any
// other module runs (src/app/errorTraps.ts; nothing leaves the device).
import "./app/errorTraps";
// Second: players on one tablet (S61). A switch that a closed tab cut off
// half way is finished before any module reads the game, and a tab left
// behind by another tab's switch refuses to write and reloads.
import "./app/playersBoot";
import "./ui/tokens.css";
import "@fontsource/lilita-one/400.css";
// Arabic glyphs: a rounded display face to pair with Lilita One (SIL OFL).
// Arabic subset only, so the classic edition never downloads it.
import "@fontsource/baloo-bhaijaan-2/arabic-700.css";
import "@fontsource/baloo-bhaijaan-2/arabic-800.css";
// Sentences read in a plain font (S24): Atkinson Hyperlegible in Classic, a
// lighter Baloo Bhaijaan 2 in the Golden Age (styles/reading.css).
import "./ui/styles/reading.css";
import "./ui/style.css";
import "./ui/styles/numbers.css";
import { icon } from "./ui/icons";

// Warm the display face now so the first in-battle canvas labels (HP
// numbers, level shields, damage pops) never bake in a fallback font.
void document.fonts?.load("32px 'Lilita One'").catch(() => undefined);

import { browserOfflineDeps, startOfflineSupport } from "./app/offline";
import { showNoWebgl } from "./app/noWebgl";

// Offline play (src/app/offline.ts): the service worker registers in
// production builds only (in dev it would cache Vite's module graph and
// fight hot reload). Once per device, a note says the game is ready offline,
// on a menu screen (never over a battle's cards). It runs before the boot
// shows its first screen, so the note's gate sees every screen.
startOfflineSupport({
  ...browserOfflineDeps(import.meta.env.BASE_URL, () => {
    // Before an edition is picked, the note speaks the tablet's language.
    const note = toast(trFirstVisit("Ready to play offline!", "اللعبة جاهزة للعب بلا إنترنت!"), "success", 4000);
    note.dir = "auto";
  }),
  ...(import.meta.env.PROD ? {} : { container: null }),
});
import { SoundEngine } from "./audio/sound";
import {
  checkDeploy,
  createBattle,
  deployCard,
  effectiveCard,
  seatState,
  spawnUnits,
  type BattleState,
  type CardLevels,
  type Seat,
  type SeatState,
} from "./game/battle";
import { BOT_PROFILE_DEFAULTS, createBot, tickBot, type BotProfile, type BotState } from "./game/bot";
import {
  DEFAULT_DECK,
  crazyCards,
  getCard,
  setCardOverrides,
  type CardId,
} from "./game/cards";
import { ARENA_WIDTH, type Side } from "./game/arena";
import { isDoubleElixir, tick } from "./game/sim";
import { Hud } from "./render3d/hud";
import { Battle3D, setTowerFlair, type CanvasRect } from "./render3d/scene3d";
import type { PxBox } from "./render3d/towerHp";
import { QUALITY_LEVELS } from "./render3d/quality";
import {
  ARENA_THEME_KEY,
  ARABIC,
  applyEditionTokens,
  STORED_EDITION,
  EDITION_CHOSEN,
} from "./render3d/theme";
import { stateChecksum } from "./net/checksum";
import { loadMode as loadVariant, type GameMode as GameVariant } from "./launcher/mode";
import { hasSavedChampion, initChampion, loadChampion } from "./game/customcard";
import {
  battleFromSetup,
  enterTapeWorld,
  sameStart,
  tapeAge,
  tapeRng,
  TapePlayer,
  TapeRecorder,
  type Tape,
  type TapeSetup,
} from "./match/tape";
import { keepTape, savedTape } from "./meta/replays";
import type { Clip } from "./content/clips";
import { computerMoves, countsForNobody, sandboxApplies, type SoloNow } from "./match/soloRules";
import { turnStart, type TurnPlan } from "./match/familyTurns";
// Family turns and Watch load on first use (src/app/pieces.ts); their results
// cards and battle hooks are wired from these light files. What the two
// screens (and the guided battle, which Family turns' Teach a grown-up
// opens, and Party modes and Draft, which Watch names) used to bring into the
// start first still comes in here, in the same order, so the game starts up
// exactly as before (src/app/pieces.test.ts).
import "./ui/playerCrests";
import "./ui/styles/tutorial.css";
import "./game/tutorial";
import "./match/online";
import "./app/grownUps";
import "./match/rewards";
import "./ui/roomCode";
import "./ui/screens/frame";
import "./ui/styles/family.css";
import { familyAgainLabel, familyTakesOver, registerFamilyWire } from "./ui/familyWire";
import "./match/botNames";
import "./render/challengeText";
import "./match/party";
import "./game/draft";
import "./ui/screens/tileFit";
import "./ui/screens/battleSetup";
import "./ui/styles/party.css";
import "./ui/styles/watch.css";
import { clipBannerText, registerWatchAgain, type WatchSpeed } from "./ui/watchAgain";
import { loadProfile, saveProfile } from "./meta/progress";
import { ARENAS, arenaIndexAt, cardsAvailableAt } from "./meta/arenas";
import { loadTowerTroop, type TowerTroopId } from "./game/towers";
import {
  ABILITIES,
  loadAbility,
  useAbility,
  type AbilityId,
} from "./game/abilities";
import { applyWaves, challengeStatus, type Challenge } from "./game/challenges";
import type { Puzzle } from "./content/puzzles";
import { PuzzleRun, setCurrentPuzzle } from "./match/puzzleRun";
import { notePuzzleMiss } from "./meta/puzzleProgress";
import { gentleSteps, loadAdventure } from "./meta/adventureProgress";
import { puzzleClock, registerPuzzleResults } from "./ui/puzzleHud";
import type { TrailBattle } from "./content/adventure";
import { TrailRun, trailSetup, type TrailVariant } from "./match/adventureRun";
import { trailTapeSetup } from "./match/kindTapes";
import { againTarget, setCurrentTrail, trailResult } from "./match/adventurePlay";
import { registerAdventureResults, trailAgainLabel, trailOpponentName, trailOpponentNames, trailPuzzleClock, trailStartCard } from "./ui/adventureWire";
import { restingCardText } from "./ui/goalWords";
import { challengeName } from "./render/challengeText";
import { dailyDeck, dateKey } from "./game/daily";
import { checkSeason, loadAchievements, loadSeason, saveSeason, seasonKey } from "./meta/achievements";
import { SEASON_TOAST_MS, seasonStartText } from "./ui/seasonBanner";
import { toast } from "./ui/components";
import { EMOTES, EMOTE_PICKER, botReaction, emoteArtFor, type BotMoment } from "./ui/emotes";
import { emoteSvg } from "./ui/emoteArt";
import { seasonName } from "./ui/screens/pass";
import { loadQuests } from "./meta/quests";
import { registerRewards } from "./meta/rewardsWire";
import { registerNewCards } from "./ui/newCards";
import { registerHomeSheet, settleNewsAtBoot } from "./ui/whatsNew";
import { registerWardrobe } from "./ui/screens/wardrobe";
import { bannersAgain, bannersAgainLabel, noteBannerBattle, registerFourBanners } from "./ui/fourBannersWire";
import { RUN_NAME } from "./ui/screens/fourBannersTile";
import { loadBanners } from "./meta/fourBanners";
import { refreshFestive, registerFestive } from "./ui/festiveWire";
import { parseStaged, stageFestive } from "./meta/festive";
import type { AppCtx, MetaState } from "./app/ctx";
import { registerLifecycle } from "./app/lifecycle";
import { onGrownUps, onlineAllowed } from "./app/grownUps";
import { installBreakReminder } from "./ui/breakReminder";
import { installReadAloud } from "./ui/readAloudWire";
import {
  emit,
  on,
  presentTimeScale,
  registerSimHold,
  shouldRender,
  simHeld,
  type BattleKind,
} from "./app/hooks";
import { beginCastBattle, castReady } from "./render3d/cast/index";
import {
  avgDeckLevel,
  botLevels,
  installAutoDifficulty,
  ensureAutoState,
  ladderMatchesPlayed,
  ladderProfile,
  loadAutoState,
  loadDifficulty,
  resolveTier,
  themedProfile,
  tierProfile,
  type Tier,
} from "./match/difficulty";
import { GAME_MODES, loadMode, type GameMode } from "./match/modes";
import { ladderStart } from "./match/twists";
import { applySetup } from "./game/setup";
import type { PartyPlay } from "./match/party";
import { ARCHETYPE_NAMES, archetypeName, dailyBotName, draftBotName, replayOpponentName, type ArchetypeId } from "./match/botNames";
import {
  clearOnline,
  forfeitOnline,
  friendGamesOffNote,
  handleJoinLink,
  leaveOnline,
  onlineOpponentLabel,
  onlineSession,
  onlineTeam,
  onlineTeammateLabel,
  restartOnline,
  sendOnlineEmote,
  setOnlineEmotes,
  stepOnline,
} from "./match/online";
import { teamWord } from "./match/teamPlay";
import { CHAMPION_BONUS_GOLD, currentStreak, settleMatch } from "./match/rewards";
import {
  botTrophies,
  checkBanners,
  getPhase,
  reduceMotion,
  setBannerBoard,
  setPhase,
  showBanner,
  showBannerAfterCountdown,
  showVersus,
  startCountdown,
  tickCountdown,
} from "./ui/banner";
import { fmtNum, tr, trFirstVisit } from "./ui/i18n";
import { showPhaseGlow } from "./ui/phaseGlow";
import { endedOnClock } from "./ui/phaseCalls";
import { installLayout } from "./ui/layoutWire";
import { getPrefs, onPrefs, reducedMotion } from "./ui/prefs";
import { convertOldSave, nudgeOlderTabs } from "./meta/giftConvert";
import { profileSync } from "./meta/profileSync";
import { trophyLossAt } from "./meta/economy";
import { openChests, openGiftFlow } from "./ui/screens/chests";
import { openCollection } from "./ui/screens/collection";
// The deck editor loads on first use (openDeckPicker, above); what it used to
// bring into the start first still comes in here, in the same order.
import "./meta/deckCode";
import "./meta/deckLink";
import { handleDeckLink } from "./ui/deckLinkWire";
import { buildHome } from "./ui/screens/home";
import { refreshTopBars } from "./ui/screens/frame";
// The screens a child opens from Home load on first use (src/app/pieces.ts):
// opened through openPiece() / lazyCall() (src/ui/pieceWait.ts).
import {
  adventurePiece,
  bannersPiece,
  challengesPiece,
  deckPickerPiece,
  draftPiece,
  familyPiece,
  lobbyPiece,
  studioPiece,
  tutorialPiece,
  watchPiece,
} from "./app/pieces";
import { lazyCall, openPiece, warmUpPieces } from "./ui/pieceWait";
// Stand-ins, so these are called as before.
const openAdventure = lazyCall(adventurePiece, (m) => m.openAdventure);
const openChallenges = lazyCall(challengesPiece, (m) => m.openChallenges);
const openDeckPicker = lazyCall(deckPickerPiece, (m) => m.openDeckPicker);
const openDraft = lazyCall(draftPiece, (m) => m.openDraft);
import { openWhoIsPlaying, registerPlayers, setGrownUpGate, whoIsPlayingDue } from "./ui/screens/players";
import { askGrownUp } from "./ui/grownUpGate";
import { tutorialDone } from "./game/tutorial";
import {
  MATCH_CLOCK,
  badSpotReason,
  badSpotText,
  challengeClock,
  laneLabelText,
  lanePillBox,
  placeVerdict,
  previewBox,
  type ScreenRect,
} from "./render3d/hudModel";
import { applyGfxAttr, applyMotionAttr } from "./ui/motionAttr";
import { SPARKS_HINT_BATTLES } from "./render3d/sparksHint";
import { pickBotLoadout, type BotLoadout } from "./match/botLoadout";
import {
  browserLiveMatchGuard,
  clearMatchMarker,
  markMatchStart,
  marksLeftMatch,
  takeLeftMatchUnlessLive,
} from "./match/leftMatch";
import { applyMatchResult } from "./match/rewards";
import { defaultKV } from "./meta/kv";
import { reachedArenaIndex } from "./meta/unlocks";
import { registerHomeSlot } from "./app/slots";
import { localizeStaticMarkup } from "./app/brand";
import { battleMenuOpen } from "./ui/battleMenu";
import { installFoeHelp } from "./ui/foeCard";
import { signed } from "./render3d/result";
import { graphicsLine, installCrashShield } from "./app/shieldWire";
import { MatchSettler, playBattleEvents, type EventStep } from "./match/battleEvents";
import { problemLog } from "./app/problemLog";
import { BattleHelper, FREE_HAND, type HelperTouch } from "./match/helper";
import { SLOWER_PACE, clockRate, helperFits, slowerFits } from "./match/assist";
import { helperOn, slowerOn } from "./meta/helperSettings";
import { HelperHud } from "./ui/helperHud";
import { TwistHud, twistStart } from "./ui/twistHud";
import { TWIST_WORDS } from "./ui/twistWords";
import { raiseShield } from "./game/shield";
import { installHelperCorner } from "./ui/helperWire";

// ---- Feature registration: side-effect modules that subscribe to src/app/hooks.
import "./audio/wire";
import "./ui/keepSafeWire";
import "./ui/spellPictureWarm";
// The tablet menus (S28): the last stylesheet, so its rules win over the
// phone rules they adjust. Keep it the last import.
import "./ui/styles/tablet.css";

// Apply edition-aware CSS variables before any DOM is rendered.
applyEditionTokens(STORED_EDITION);
// The tab title, splash and boot labels in the edition's language (Banner Lanes).
localizeStaticMarkup(document);
// Canvas labels (unit names, banners) are painted once, so warm the
// Arabic face up front in the Islamic edition.
if (ARABIC) {
  for (const w of ["700", "800"]) void document.fonts?.load(`${w} 32px 'Baloo Bhaijaan 2'`, "عربي").catch(() => undefined);
}

// Make the saved Studio champion live before any card art or sim uses it.
initChampion();

const stage = document.getElementById("stage")!;

// Character portrait studio: ?gallery=<cardId|tower-princess|tower-king>
const gallerySubject = new URLSearchParams(location.search).get("gallery");
if (gallerySubject) {
  for (const id of ["topbar", "hud", "overlay", "banner", "emotes", "deckpicker"]) {
    const node = document.getElementById(id);
    if (node) node.style.display = "none";
  }
  void import("./render3d/gallery").then(({ startGallery }) =>
    startGallery(stage, gallerySubject),
  );
  throw new Error("gallery mode"); // stop the battle bootstrap
}
// A first-time player's guided battle loads on first use (src/app/pieces.ts):
// start it now, while the rest of the game starts. The first frame (and so
// the splash) waits for it (bootHold, at the end of this file), so the first
// battle starts as before.
//
// It also waits for the modelled characters (the pack), up to
// FIRST_CAST_WAIT_MS, so a new player's first battle has the real cast and
// not the simpler backup figures (round 10 review: after the edition pick's
// reload the pack took about 6 s, longer than a battle start's usual 3 s
// wait, so the guided battle began with the backups). The splash stays up
// meanwhile; its "still loading" line comes at 12 s, after this cap.
const FIRST_CAST_WAIT_MS = 10000;
/** The pack in, or failed, or `ms` gone by, whichever comes first. */
function castWithin(ms: number): Promise<unknown> {
  return Promise.race([castReady(), new Promise<void>((resolve) => window.setTimeout(resolve, ms))]);
}
/** What the first frame waits for when the guided battle comes first: its file, and the pack (capped). */
const firstBattleHold = (): Promise<unknown> => Promise.all([tutorialPiece.load().catch(() => undefined), castWithin(FIRST_CAST_WAIT_MS)]);
let bootHold: Promise<unknown> | null = EDITION_CHOSEN && !tutorialDone() ? firstBattleHold() : null;
const topbar = document.getElementById("topbar")!;
const hudRoot = document.getElementById("hud")!;
const overlay = document.getElementById("overlay")!;
const emoteBar = document.getElementById("emotes")!;

// Sandbox-only in-battle reset (wired to sandboxReset() further down,
// after the battle state it restarts is declared).
// ---- Match replays -------------------------------------------------------
// Solo ladder matches record the bot's seed/profile and the player's exact
// deploy ticks; the sim is deterministic, so that's the whole match.
const REPLAY_KEY = "cr-clone-replay";
// v2: the sim became engine-exact (no hypot/sin/cos), so v1 tapes no
// longer reproduce their match and are ignored.
interface ReplayData {
  v: 3;
  playerDeck: CardId[];
  enemyDeck: CardId[];
  playerLevels: CardLevels;
  enemyLevels: CardLevels;
  elixirRate: number;
  botSeed: number;
  botProfile: BotProfile;
  opponent: string;
  /** The bot archetype (optional: older tapes carry only the localized name). */
  opponentId?: ArchetypeId;
  towers: { player: TowerTroopId; enemy: TowerTroopId };
  abilities: { player: AbilityId | null; enemy: AbilityId | null };
  abilityUses: number[];
  deploys: Array<{ t: number; c: CardId; x: number; y: number }>;
}
/** The saved tape, or null when there is none or it predates the current
 *  sim. A stale (pre-v2 or unreadable) tape is deleted on sight. */
function storedReplay(): ReplayData | null {
  try {
    const raw = localStorage.getItem(REPLAY_KEY);
    if (!raw) return null;
    let rep: ReplayData | null = null;
    try {
      rep = JSON.parse(raw) as ReplayData;
    } catch {
      /* corrupt: dropped below */
    }
    if (rep && rep.v === 3) return rep;
    localStorage.removeItem(REPLAY_KEY);
  } catch {
    /* storage blocked */
  }
  return null;
}
// Purge a stale tape at boot, so any plain `getItem(REPLAY_KEY)` presence
// check (e.g. the home screen's Last Battle entry) stays truthful.
storedReplay();
// ---- Bot loadout: tower troop + King's Ability --------------------------
// Fair play: the bot only uses what the player could pick at their arena
// (match/botLoadout.ts), so a new kid meets Princess towers and Royal Rally.
function botLoadout(): BotLoadout {
  const best = Math.max(meta.achievements.counters.bestTrophies, meta.season.best);
  return pickBotLoadout(reachedArenaIndex(meta.profile.trophies, best));
}

/** Fire the local King's Ability (button / "Q"); replays are watch-only. */
function triggerAbility(): void {
  if (replaying || battle.result || getPhase() === "countdown") return;
  // Online, the ability rides the next lockstep frame so both peers fire it on the same tick.
  const online = onlineSession();
  if (online ? !online.queueAbility() : !useAbility(battle, localSide())) {
    // Not charged yet: shake KING and say how long (never the elixir bar),
    // with the King's own gentle tick.
    hud.flashError("ability");
    audio.kingNotReady();
    return;
  }
  if (mode() === "solo") {
    taping?.ability(soloTick, "player");
    battleHelper?.childPlayed(soloTick); // the child is playing: the Helper steps back (S55)
  }
  showBanner(tr(ABILITIES[meta.abilityChoice].name, ABILITIES[meta.abilityChoice].ar));
  emit("input", { kind: "ability" });
}

/** Held while this tab plays a ladder match, so another tab never settles it as left. */
const liveMatch = browserLiveMatchGuard();
let replaying = false;
let replaySpeed = 1;
let soloTick = 0;
let replayDeploys: ReplayData["deploys"] = [];
let playbackCursor = 0;
let replayAbilityUses: number[] = [];
let abilityCursor = 0;

// ---- Watch again (S43, match/tape.ts) -------------------------------------
// Every solo battle that can be played back exactly is taped with both
// sides' moves; the last few are kept per player (meta/replays.ts). The
// older single tape above stays for the trophy battle it already holds.
/** What the battle being started is made from (set by each solo start, read by announceMatchStart). */
let tapeSetup: TapeSetup | null = null;
let tapeHead: Pick<Tape, "kind" | "mode" | "party" | "foe"> | null = null;
/** The battle being played is being taped; null when it cannot be played back exactly. */
let taping: TapeRecorder | null = null;
/** The tape being watched (format 4): its moves, not the bot, play both sides. */
let tapePlay: TapePlayer | null = null;
/** What is being watched: a kept battle's number, or a show-me clip's id. */
let watching: { id: number | null; clip: string | null } | null = null;
/** Puts the champion and the cards back after a tape's own (enterTapeWorld). */
let tapeUndo: (() => void) | null = null;
/** The battle just kept, for its results screen's Watch again. */
let lastKept: { battle: BattleState; id: number } | null = null;
/** A show-me clip reached its end: the battle holds still under its end sheet. */
let clipEnded = false;
/**
 * A battle that counts for nobody (S42: a Family turn, Teach a grown-up's
 * guided battle): settled like Sandbox (no trophies, gold, gifts, quests,
 * Crown Pass, achievements or automatic level), never taped, and leaving
 * it costs nothing. Each start sets it; startChallenge takes it from pendingGuest.
 */
let guestBattle = false;
let pendingGuest = false;
/** The Family turn being played (S42): its plan says how it plays, whatever the saved Battle setup. */
let familyPlan: TurnPlan | null = null;
let closeClipEnd: (() => void) | null = null;

/** The Watch screen (it loads on first use, src/app/pieces.ts). */
function openWatch(c: AppCtx): void {
  openPiece(watchPiece, (w) => w.openWatch(c));
}

/** A show-me clip by its id: clips play only from the Watch screen, so its piece is in whenever one plays. */
function clipById(id: string): Clip | null {
  return watchPiece.now()?.clipById(id) ?? null;
}

// ---- The Helper and Slower pace (S55, match/helper.ts, match/assist.ts) ------
// For a player a grown-up allowed them for (meta/helperSettings.ts), in the
// solo battles each fits (assist.ts). Armed at each solo start (armAssist).
/** This battle's Helper, or null (off, not allowed, or a battle it does not fit). */
let battleHelper: BattleHelper | null = null;
/** This battle runs at Slower pace (the same steps, run at SLOWER_PACE on the clock). */
let slowerPace = false;

/** Stop watching a tape: its world goes back to the player's own. */
function endTape(): void {
  tapePlay = null;
  watching = null;
  clipEnded = false;
  const close = closeClipEnd;
  closeClipEnd = null;
  close?.();
  const undo = tapeUndo;
  tapeUndo = null;
  undo?.();
}

/** The Studio champion as it is now, when either deck holds it (a tape keeps it). */
function championIn(...decks: readonly CardId[][]): TapeSetup["champion"] {
  return decks.some((d) => d.includes("champion")) ? loadChampion() : undefined;
}

const sandboxResetBtn = document.createElement("button");
sandboxResetBtn.className = "sandbox-reset";
sandboxResetBtn.textContent = tr("↺ Reset", "↺ إعادة");
sandboxResetBtn.setAttribute("aria-label", tr("Reset the sandbox battle", "أعد معركة ساحة التجربة من البداية"));
sandboxResetBtn.style.display = "none";
stage.appendChild(sandboxResetBtn);

// ---- Meta progression (gold/owned/cards; gifts in meta/gifts.ts) --------
// One shared object: screens read and update it through ctx.meta.

// The one save conversion of the gifts round (gems to gold, old chests to
// gifts), before anything reads the profile. A save that has it only gets
// old keys an older tab wrote back since. When something was converted, a
// tab of an older build still open is nudged to reload before it can write
// its old profile back.
try {
  if (convertOldSave(localStorage, Date.now()).ran) nudgeOlderTabs(localStorage);
} catch (err) {
  console.error("[gifts] save conversion failed", err);
}
const loadedProfile = loadProfile(localStorage);
// ---- Seasons: monthly soft-reset above the 1000-trophy floor ------------
const seasonRoll = checkSeason(loadSeason(), seasonKey(new Date()), loadedProfile.trophies);
const meta: MetaState = {
  profile: loadedProfile,
  playerDeck: loadedProfile.deck,
  cardLevels: loadedProfile.levels,
  // ---- Daily quests
  quests: loadQuests(dateKey(new Date())),
  achievements: loadAchievements(),
  season: seasonRoll.state,
  difficulty: loadDifficulty(),
  gameMode: loadMode(),
  towerTroop: loadTowerTroop(),
  abilityChoice: loadAbility(),
};
let battleCardsPlayed = 0;
let questsBattleRef: BattleState | null = null;

saveSeason(meta.season);
if (seasonRoll.reset) {
  meta.profile = { ...meta.profile, trophies: seasonRoll.trophies };
  saveProfile(localStorage, meta.profile);
}
if (seasonRoll.rolled) {
  // A celebration, never a loss: the reset keeps the arena they reached.
  // A toast once the UI exists (boot runs before the stage is built); the
  // battle banner would sit behind Home's panels. It stays up long enough
  // for a young reader (SEASON_TOAST_MS), not the usual 2.4 s.
  const line = seasonStartText(seasonName(seasonRoll.state.key), seasonRoll.trophies, tr);
  window.setTimeout(() => toast(line, "success", SEASON_TOAST_MS), 1200);
}

// Every profile save goes through this: when another open tab of the game
// saved in between, this tab's changes go on top of what it stored, so
// neither tab writes over what the other one earned (meta/profileSync.ts).
const profileWriter = profileSync(localStorage);

function persistProfile(): void {
  const mine = { ...meta.profile, deck: meta.playerDeck, levels: meta.cardLevels };
  const written = profileWriter.write(mine);
  meta.profile = written;
  if (written !== mine) {
    meta.cardLevels = written.levels;
    meta.playerDeck = written.deck;
  }
  refreshMetaChips();
  applyTowerFlair();
}

/**
 * Which trophy-road arena the next battle is staged in. `?arena=<id>` in
 * the URL previews any arena (dev/testing); otherwise it's the arena the
 * player's trophies stand in.
 */
function battleArenaId(): string {
  const forced = new URLSearchParams(location.search).get("arena");
  if (forced && ARENAS.some((a) => a.id === forced)) return forced;
  // An Adventure Trail battle (S38) is played in its own arena look.
  if (trailArena) return trailArena;
  return ARENAS[arenaIndexAt(meta.profile.trophies)].id;
}

/** Cosmetic tower tiers unlocked by climbing: 600 gilded, 1200 jeweled. */
function applyTowerFlair(): void {
  setTowerFlair(meta.profile.trophies >= 1200 ? 2 : meta.profile.trophies >= 600 ? 1 : 0);
}
applyTowerFlair();

/** The tier the next bot plays at (the "auto" option follows your results). */
function currentTier(): Tier {
  return resolveTier(meta.difficulty, loadAutoState(meta.profile.trophies));
}

// ---- Bot archetypes: each ladder opponent has a personality -------------
// Their friendly names (always "Bot", never boastful) are in match/botNames.ts.

function pickArchetype(): ArchetypeId {
  const r = Math.random();
  return r < 0.25 ? "balanced" : r < 0.5 ? "beatdown" : r < 0.75 ? "cycle" : "siege";
}

/** Bot drafts from cards unlocked at the player's arena (fair ladder). */
function botDeck(archetype: ArchetypeId = "balanced"): CardId[] {
  const available = cardsAvailableAt(meta.profile.trophies);
  let pool = available.length >= 8 ? [...available] : [...DEFAULT_DECK];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (archetype === "cycle") {
    // Cheap-first: out-tempo the player with a low curve.
    const cheap = pool.filter((id) => getCard(id).cost <= 3);
    pool = [...cheap, ...pool.filter((id) => !cheap.includes(id))];
  } else if (archetype === "beatdown") {
    // Heavies-first: guarantee tanks/win-conditions lead the deck.
    const heavy = pool.filter((id) => {
      const c = getCard(id);
      return c.kind === "troop" && (c.unit.targetsBuildingsOnly || c.unit.maxHp >= 1400);
    });
    pool = [...heavy.slice(0, 3), ...pool.filter((id) => !heavy.slice(0, 3).includes(id))];
  } else if (archetype === "siege") {
    // Turtle kit: buildings + long-range troops lead; win by outlasting.
    const siegey = pool.filter((id) => {
      const c = getCard(id);
      return c.kind === "building" || (c.kind === "troop" && c.unit.attackRange >= 4.5);
    });
    pool = [...siegey.slice(0, 4), ...pool.filter((id) => !siegey.slice(0, 4).includes(id))];
  }
  const deck = pool.slice(0, 8);
  // The twist: hard bots sometimes wield YOUR champion design against you.
  if (meta.difficulty === "hard" && hasSavedChampion() && !deck.includes("champion") && Math.random() < 0.5) {
    deck[deck.length - 1] = "champion";
  }
  return deck;
}

// ---- Win/loss streaks (match/rewards.ts): 3 straight wins summon a
// crowned "Champion Bot" that thinks faster but pays bonus gold.
let championBotMatch = false;

// ---- Game modes ----------------------------------------------------------

/**
 * A party battle (match/party.ts, the Events tab's Party modes): its mode
 * and deck hold for that battle and its Play again; any other start clears
 * it, so the saved Battle setup (meta.gameMode) is what the Home Battle
 * button plays.
 */
let party: PartyPlay | null = null;

/** The ruleset of the ladder battle being set up or played: the party's, else the saved one. */
function activeMode(): GameMode {
  return party?.mode ?? meta.gameMode;
}

function isSandbox(): boolean {
  return activeMode().id === "sandbox";
}

/** The saved Sandbox applies to the battle being played (not to round 9's own battles: match/soloRules.ts). */
function sandboxNow(): boolean {
  return sandboxApplies(battleKind, activeMode().id);
}

/** The solo battle being played, for its two questions (match/soloRules.ts): who moves, and does it count. */
function soloNow(): SoloNow {
  const trail = battleKind === "adventure" ? liveTrail() : null;
  return {
    kind: battleKind,
    modeId: activeMode().id,
    guest: guestBattle,
    family: guestBattle ? familyPlan : null,
    trailPuzzle: trail ? trail.puzzle !== null : null,
    legacyReplay: replaying && !tapePlay,
  };
}

// ---- Special solo battles (draft / challenge / daily) --------------------
// "ladder" is the normal bot match that moves trophies/chests; the special
// kinds replay themselves on "Play again" and never touch the ladder.

let battleKind: BattleKind = "ladder";
let activeChallenge: Challenge | null = null;
let waveCursor = { next: 0 };
/**
 * The attack puzzle being played (S39), or null. It belongs to one battle:
 * any other battle that starts leaves it behind (livePuzzle reads null).
 */
let activePuzzle: PuzzleRun | null = null;
const livePuzzle = (): PuzzleRun | null => (activePuzzle && activePuzzle.battle === battle ? activePuzzle : null);
let draftDecks: { mine: CardId[]; bot: CardId[] } | null = null;
/**
 * The Adventure Trail battle being played (S38), or null. It belongs to one
 * battle (liveTrail reads null once another starts); `trailArena` is its
 * arena look while it is on screen, cleared by any other start and Home.
 */
let activeTrail: TrailRun | null = null;
const liveTrail = (): TrailRun | null => (activeTrail && activeTrail.battle === battle ? activeTrail : null);
let trailArena: string | null = null;

// ---- Game variant (Classic edition vs Golden Age edition) ---------------
// The variant is the arena theme under the hood; switching reloads the page.
// (Named "variant" to avoid colliding with the in-match GameMode rulesets.)
// Null until the player picks an edition in the lobby.
const variant: GameVariant | null = loadVariant(localStorage);

let battle: BattleState = createBattle(meta.playerDeck, botDeck(), {
  player: meta.cardLevels,
  enemy: botLevels(avgDeckLevel(meta.playerDeck, meta.cardLevels), currentTier()),
});
let bot: BotState = createBot(Date.now() & 0xffff, tierProfile(currentTier()));
let selectedCard: CardId | null = null;

// ---- Online 1v1 (LAN lockstep) lives in match/online.ts -----------------

/** "online" while a networked match runs, else "solo". */
const mode = (): "solo" | "online" => (onlineSession() ? "online" : "solo");

/** Which side the local player controls (host=player, guest=enemy, solo=player). */
function localSide(): Side {
  return onlineSession()?.side ?? "player";
}

/** Whose hand and Sparks the local player plays: 1 for the friend in a team game (S44), else 0. */
function localSeat(): Seat {
  return onlineSession()?.seat ?? 0;
}

/** The local player's hand and Sparks in the current battle (a team game's friend: their own seat's). */
function mySideState(): SeatState {
  return seatState(battle, localSide(), localSeat()) ?? battle.player;
}

let scene: Battle3D;
try {
  scene = new Battle3D(stage);
  scene.recoverFromContextLoss(() => battleArenaId()); // a lost GPU context rebuilds, never blanks
  // `?sky=0..1` pins the living sky for previews/screenshots.
  const sky = new URLSearchParams(location.search).get("sky");
  if (sky !== null && !Number.isNaN(Number(sky))) {
    scene.forceDayPhase(Math.max(0, Math.min(1, Number(sky))));
  }
} catch {
  // No 3D in this browser: a friendly card for the kid with a hint for a
  // grown-up, in the edition's language (src/app/noWebgl.ts). It takes the
  // boot splash down; the throw stops the boot here.
  showNoWebgl(document);
  throw new Error("WebGL unavailable");
}
// The lowest graphics level keeps the card frames plain (styles/rarity.css):
// <html data-gfx="low">, set now from the level this device starts at and
// again whenever the governor moves (checked after each battle render).
let gfxLevel = scene.quality.index;
applyGfxAttr(document.documentElement, gfxLevel, QUALITY_LEVELS.length);
function syncGfxAttr(): void {
  const i = scene.quality.index;
  if (i === gfxLevel) return;
  gfxLevel = i;
  applyGfxAttr(document.documentElement, i, QUALITY_LEVELS.length);
}
// Battles fill the screen (tall or wide, see ui/layout.ts); menus keep the column.
const layout = installLayout(scene, topbar);
const audio = new SoundEngine();

/**
 * The canvas's page rect. Inside frame()'s preview-and-label step it is read
 * once and shared, so the conversions after the pip's style writes never
 * force another layout; anywhere else each call reads it fresh.
 */
let frameCanvasRect: CanvasRect | null = null;
let sharingCanvasRect = false;
function canvasRect(): CanvasRect {
  if (!sharingCanvasRect) return scene.canvasRect();
  return (frameCanvasRect ??= scene.canvasRect());
}

/** The field's tiles 0..18 x 0..32 on screen (page px; either viewpoint). */
function fieldRect(rect: CanvasRect = canvasRect()): ScreenRect {
  const a = scene.arenaToClient(0, 0, 0, rect);
  const b = scene.arenaToClient(18, 32, 0, rect);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

/**
 * Where the pointer last was over the page: kept on every move (even with no
 * card held), so a card picked with a key, a tower falling or elixir arriving
 * re-judges the spot under a resting finger or mouse every frame. Cleared
 * when a finger or pen lifts, the window loses focus, and after a refused drop.
 */
let lastPointer: { x: number; y: number; type: string } | null = null;

/** The held card's preview on screen (ghost, hover disc, aim ring), or null: the lane label steps off it. */
let previewOnScreen: ScreenRect | null = null;

/** An empty rect for a hidden pip (no allocation per frame). */
const NO_RECT: ScreenRect = { x: 0, y: 0, w: 0, h: 0 };

/** A preview error was reported (once per session: see safely()). */
let previewFailed = false;

/** The board's viewpoint differs from the side you play (dev aids only): warned once per battle. */
let viewWarned = false;

// Reduced motion for CSS too: <html data-reduce-motion> follows the in-game
// setting (and the OS while it is on "auto"), so stylesheet animations obey it.
applyMotionAttr(document.documentElement, reducedMotion());
onPrefs(() => applyMotionAttr(document.documentElement, reducedMotion()));
try {
  window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", () =>
    applyMotionAttr(document.documentElement, reducedMotion()),
  );
} catch {
  // an old browser without media-query listeners: the setting still applies on change
}

// Dev aid: ?viewpoint=enemy previews the online guest's flipped camera.
if (import.meta.env.DEV) {
  const v = new URLSearchParams(location.search).get("viewpoint");
  if (v === "enemy" || v === "player") scene.setViewpoint(v);
}

function selectCard(id: CardId | null): void {
  if (replaying) id = null; // replays are watch-only
  // An attack puzzle's card rule (S39): a resting card is not picked up.
  const puzzle = id === null || battle.result ? null : livePuzzle();
  if (id !== null && puzzle && !puzzle.allows(id)) {
    restingCardHint(id);
    id = null;
  }
  selectedCard = id;
  if (id !== null) {
    emit("input", { kind: "select", cardId: id });
    twistHud.disarm(); // a card picked up puts the lane shield's targets away (S44)
  }
  hud.setSelected(id);
  // Troops and buildings show where they may go (the Mirror as what it copies);
  // the placement map picks the lane map or the Digger's dig map from the card.
  const plays = id === null ? null : (effectiveCard(battle, localSide(), id, localSeat())?.card ?? getCard(id));
  scene.setZoneVisible(plays !== null && plays.kind !== "spell", plays);
  // Nothing selected, nothing previewed: a ghost never outlives its card. A
  // card picked with a key previews at a resting mouse at once.
  if (id === null) clearPreview();
  else safely(refreshPreview);
}

// ---- Battle-start cast gate (render3d/cast) ------------------------------
// The modelled cast loads at boot. A battle fields it only if the pack is in
// when the battle begins: beginCastBattle() (called just before each
// scene.reset()) latches that answer for the WHOLE battle, so modelled and
// procedural troops never mix and nothing swaps mid-fight. A start that
// comes before the pack has settled waits up to CAST_WAIT_MS for it, with
// the solo sim held, then goes ahead with whatever is in (the procedural
// roster if the pack is still loading or failed).
const CAST_WAIT_MS = 3000;
/**
 * The next start's wait: a first-time player's guided battle (the first
 * start of the session) waits as long as the boot splash does for the pack
 * (FIRST_CAST_WAIT_MS, see bootHold); every later start CAST_WAIT_MS.
 */
let castWaitMs = EDITION_CHOSEN && !tutorialDone() ? FIRST_CAST_WAIT_MS : CAST_WAIT_MS;
let castSettled = false;
void castReady().then(() => {
  castSettled = true;
});
/** The start waiting on the pack (the latest request wins), or null. */
let castWaiting: (() => void) | null = null;
registerSimHold(() => castWaiting !== null);

/** Run a battle start now if the pack has settled, else after it settles or CAST_WAIT_MS. */
function afterCastGate(start: () => void): void {
  const waitMs = castWaitMs;
  castWaitMs = CAST_WAIT_MS;
  if (castSettled) {
    start();
    return;
  }
  const first = castWaiting === null;
  castWaiting = start;
  if (!first) return;
  void castWithin(waitMs).then(() => {
    const go = castWaiting;
    castWaiting = null;
    go?.();
  });
}

// A match phase begins (ui/banner.ts checkBanners): the phase call sits in
// the board's upper part, the board's edge glows for a second, and the set
// plays its edition's flourish (scene3d phaseFlourish).
setBannerBoard(() => fieldRect());
on("phase", ({ kind }) => {
  const still = reducedMotion();
  showPhaseGlow(document, fieldRect(), still);
  scene.phaseFlourish(kind, still);
});
// The towers' health numbers (render3d/towerHp.ts) show in a battle only,
// never over the menus or the home diorama, and keep clear of the
// scoreboard's chips (the phase chip under the clock included).
on("screen", ({ sceneMode }) => scene.setHpNumbers(sceneMode === "battle"));
scene.setHpObstacles(() => {
  const c = scene.canvasRect();
  const out: PxBox[] = [];
  for (const el of Array.from(topbar.querySelectorAll<HTMLElement>(":scope > *, .phase-chip"))) {
    if (el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    out.push({ x0: r.left - c.left, x1: r.right - c.left, y0: r.top - c.top, y1: r.bottom - c.top });
  }
  return out;
});

// Online matches (match/online.ts) cannot wait on the pack (lockstep with the
// peer): they latch what is loaded when they begin. matchStart comes right
// after their scene.reset(), before the next sync builds any unit.
on("matchStart", (m) => {
  if (m.online) beginCastBattle();
});

/** Restart whatever we were just playing (ladder, draft, challenge, daily). */
function restart(): void {
  // Online: Rematch the same friend, or back to the lobby; never a bot match.
  if (onlineSession()) {
    restartOnline(ctx);
    return;
  }
  if (battleKind === "adventure" && replaying) {
    // Watched a kept trail battle (S43): the trail, to pick what to play.
    ctx.openAdventure();
    return;
  }
  if (battleKind === "adventure" && activeTrail) {
    // The trail (S38): the next battle after a win, else the same battle again.
    const r = trailResult(activeTrail.battle);
    const t = r ? againTarget(r) : { battle: activeTrail.trail, variant: activeTrail.setup.variant };
    startAdventure(t.battle, t.variant);
    return;
  }
  if (battleKind === "challenge" && activePuzzle && activeChallenge === activePuzzle.challenge) {
    startPuzzle(activePuzzle.puzzle); // a fresh try, with no cost
    return;
  }
  if (battleKind === "challenge" && activeChallenge) {
    startChallenge(activeChallenge);
    return;
  }
  if (battleKind === "daily") {
    startDaily();
    return;
  }
  if (battleKind === "draft" && draftDecks) {
    startSpecialBattle("draft", draftDecks.mine, draftDecks.bot, draftBotName());
    return;
  }
  if (battleKind === "warmup") {
    startWarmUp();
    return;
  }
  if (battleKind === "banners") {
    // A Four Banners run (S41): the next battle, the same bot again, or the run's screen.
    bannersAgain(ctx);
    return;
  }
  startLadder();
}

/** A normal trophy/chest bot match with the saved deck + selected mode. */
function startLadder(): void {
  endTape();
  guestBattle = false;
  familyPlan = null;
  leaveOnline();
  trailArena = null;
  battleKind = "ladder";
  activeChallenge = null;
  const gameMode = activeMode();
  // Crazy mode rerolls a scrambled card set each match; other modes use
  // stock. The scramble's seed goes on the battle's tape (Watch again).
  const crazySeed = gameMode.id === "crazy" ? Math.floor(Math.random() * 0x7fffffff) : undefined;
  setCardOverrides(crazySeed !== undefined ? crazyCards(tapeRng(crazySeed)) : null);
  const archetype = pickArchetype();
  // Mirror mode: player and bot share one random deck for a pure-skill match.
  const shared = gameMode.mirror ? botDeck() : null;
  // A party's Mixed-up deck, else the saved deck.
  const myDeck = shared ?? party?.deck ?? meta.playerDeck;
  const foeDeck = shared ?? botDeck(archetype);
  const tier = currentTier();
  const streak = currentStreak();
  championBotMatch = !isSandbox() && streak.wins >= 3;
  // Auto difficulty replaces the 3-loss mercy: it steps down on its own.
  const mercy = !isSandbox() && streak.losses >= 3 && meta.difficulty !== "auto";
  // The bot's cards sit at your deck's level (shifted by tier), so a
  // freshly unlocked card never meets a bot that outgrew it.
  const foeLevels = botLevels(avgDeckLevel(myDeck, meta.cardLevels), tier, championBotMatch ? 1 : 0);
  const foeLoadout = botLoadout();
  const towers = { player: meta.towerTroop, enemy: foeLoadout.towerTroop };
  const abilities = { player: meta.abilityChoice, enemy: foeLoadout.ability };
  // Round 11's twists (S44, match/twists.ts): the Big Finish's last minute,
  // and a lane shield for each side in a Rookie battle.
  const start = ladderStart(gameMode, tier);
  tapeSetup = {
    decks: [[...myDeck], [...foeDeck]],
    levels: [{ ...meta.cardLevels }, { ...foeLevels }],
    elixirRate: gameMode.elixirRate,
    towers: [towers.player, towers.enemy],
    abilities: [abilities.player, abilities.enemy],
    crazySeed,
    champion: championIn(myDeck, foeDeck),
    ...(start ? { start } : {}),
  };
  tapeHead = { kind: "ladder", mode: gameMode.id, party: party ? (party.deck ? "mixed" : party.mode.id) : undefined, foe: archetype };
  battle = createBattle(
    myDeck,
    foeDeck,
    { player: meta.cardLevels, enemy: foeLevels },
    gameMode.elixirRate,
    towers,
    abilities,
  );
  applySetup(battle, start);
  // Personality tweaks (match/difficulty.ts archetypeTweak): beatdown banks
  // bigger pushes, cycle plays faster, siege turtles behind buildings and
  // only commits when fully loaded. Practice to normal are calibrated as a
  // whole (ladder.test, keepsOwnPace), so they keep their own pace.
  const tuned: BotProfile = ladderProfile(tier, archetype);
  const banded: BotProfile = championBotMatch
    ? { ...tuned, thinkInterval: tuned.thinkInterval * 0.85, pushAt: Math.max(4, tuned.pushAt - 1) }
    : mercy
      ? { ...tuned, thinkInterval: tuned.thinkInterval * 1.35, pushAt: Math.min(10, tuned.pushAt + 1) }
      : tuned;
  const botSeed = Date.now() & 0xffff;
  bot = createBot(botSeed, banded);
  replaying = false;
  soloTick = 0;
  selectCard(null);
  hud.setReward(null);
  const baseName = archetypeName(archetype);
  hud.setOpponentName(
    isSandbox()
      ? tr("Training dummy", "دمية تدريب")
      : championBotMatch
        ? `👑 ${tr("Champion", "بطل")} ${baseName}`
        : baseName,
  );
  if (championBotMatch) {
    window.setTimeout(
      () =>
        showBanner(
          tr(
            `A Champion Bot approaches — beat it for +${CHAMPION_BONUS_GOLD} 🪙!`,
            `بوت بطل يقترب — اهزمه مقابل +${fmtNum(CHAMPION_BONUS_GOLD)} 🪙!`,
          ),
        ),
      2600,
    );
  }
  scene.setArenaLook(battleArenaId());
  scene.setViewpoint("player");
  beginCastBattle(); // the whole battle fields the cast or the procedural roster (afterCastGate)
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  sandboxResetBtn.style.display = isSandbox() ? "" : "none";
  if (!isSandbox()) {
    showVersus(championBotMatch ? `👑 ${baseName}` : baseName, {
      trophies: meta.profile.trophies,
      towerTroop: meta.towerTroop,
      ability: meta.abilityChoice,
    });
  }
  startCountdown(!isSandbox());
  announceMatchStart();
  showTwistStart(); // the Big Finish and a Rookie battle's lane shields, in words
}

/** Rewatch the saved recording: same decks, same bot seed, same deploys. */
function startReplay(): void {
  const rep = storedReplay();
  if (!rep) return;
  // Made under other battle rules or another computer (S43, S44): it would
  // play a different battle. The Watch screen labels it Older version instead.
  if (tapeAge(rep) !== "current") {
    openWatch(ctx);
    return;
  }
  endTape();
  guestBattle = false;
  familyPlan = null;
  trailArena = null;
  battleKind = "ladder";
  activeChallenge = null;
  clearOnline();
  setCardOverrides(null);
  battle = createBattle(
    rep.playerDeck,
    rep.enemyDeck,
    { player: rep.playerLevels, enemy: rep.enemyLevels },
    rep.elixirRate,
    rep.towers ?? { player: "princess", enemy: "princess" },
    rep.abilities ?? {},
  );
  replayAbilityUses = rep.abilityUses ?? [];
  abilityCursor = 0;
  // Tapes from before the optional bot knobs carry only the first two.
  bot = createBot(rep.botSeed, { ...BOT_PROFILE_DEFAULTS, ...rep.botProfile });
  replaying = true;
  soloTick = 0;
  playbackCursor = 0;
  replayDeploys = rep.deploys;
  replaySpeed = 1;
  sandboxResetBtn.style.display = "none";
  selectCard(null);
  hud.setReward(null);
  // The bot's name in today's edition and today's friendly words (tapes from
  // before opponentId keep theirs, with the old boastful names renamed).
  hud.setOpponentName(replayOpponentName(rep.opponentId, rep.opponent));
  hud.setReplayControl((speed) => {
    replaySpeed = speed;
  }, battle);
  scene.setArenaLook(battleArenaId());
  scene.setViewpoint("player");
  beginCastBattle(); // the whole battle fields the cast or the procedural roster (afterCastGate)
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  startCountdown();
  // Short enough to sit on the board between the landscape side panels; the
  // speeds are written as the pill writes them (Arabic-Indic in Golden Age).
  window.setTimeout(() => showBanner(tr("REPLAY: tap 2x or 4x", `إعادة: اضغط ${fmtNum(2)}x أو ${fmtNum(4)}x`)), 2600);
  announceMatchStart();
}

/** Start a replay at double speed: the speed pill's own 2x, so the pill shows it too. */
function replayAtSpeed(speed: WatchSpeed): void {
  if (speed !== 2) return;
  document.querySelector<HTMLButtonElement>('.replay-pill .replay-speed[data-speed="2"]')?.click();
}

/** The party a tape was played in, for its Play again (null: the saved Battle setup). */
function tapeParty(tape: Tape): PartyPlay | null {
  if (!tape.party) return null;
  if (tape.party === "mixed") return { mode: GAME_MODES[0], deck: [...tape.setup.decks[0]] };
  const mode = GAME_MODES.find((m) => m.id === tape.party);
  return mode ? { mode, deck: null } : null;
}

/** A Four Banners battle's name on the Watch screen (S43): its run's name, both languages. */
function bannersTapeTitle(): [string, string] {
  const size = loadBanners().run?.size ?? 4;
  return [RUN_NAME[size][0], RUN_NAME[size][1]];
}

/** The opponent's name as a tape's battle showed it, in today's words. */
function tapeFoeName(tape: Tape): string {
  if (tape.foeName) return tr(...tape.foeName);
  const ch = tape.setup.challenge;
  if (tape.kind === "challenge" && ch) return challengeName(ch);
  if (tape.kind === "daily") return dailyBotName();
  if (tape.kind === "draft") return draftBotName();
  if (tape.kind === "warmup") return tr("Warm-up Bot", "روبوت الإحماء");
  if (tape.mode === "sandbox") return tr("Training dummy", "دمية تدريب");
  if (tape.foe && tape.foe in ARCHETYPE_NAMES) return archetypeName(tape.foe as ArchetypeId);
  return tr("Bot", "الروبوت");
}

/**
 * Watch a tape (S43): a kept battle or a show-me clip. Both sides' moves
 * come from the tape (the bot does not play), in the arena it was played
 * in, at normal or double speed. What it was (its kind, challenge, draft
 * decks, party) is set as the battle's own, so Play again on its results
 * screen plays that kind again, as it would have after the battle itself.
 */
function startTape(tape: Tape, from: { id: number | null; clip: string | null }, speed: WatchSpeed = 1): void {
  endTape();
  guestBattle = false;
  familyPlan = null;
  const s = tape.setup;
  clearOnline();
  battleKind = tape.kind === "clip" ? "ladder" : tape.kind;
  activeChallenge = tape.kind === "challenge" ? (s.challenge ?? null) : null;
  waveCursor = { next: 0 };
  if (tape.kind === "draft") draftDecks = { mine: [...s.decks[0]], bot: [...s.decks[1]] };
  party = tapeParty(tape);
  tapeUndo = enterTapeWorld(s);
  battle = battleFromSetup(s);
  tapePlay = new TapePlayer(tape);
  watching = from;
  replaying = true;
  taping = null;
  tapeSetup = null;
  tapeHead = null;
  soloTick = 0;
  replayDeploys = [];
  playbackCursor = 0;
  replayAbilityUses = [];
  abilityCursor = 0;
  replaySpeed = 1;
  championBotMatch = false;
  sandboxResetBtn.style.display = "none";
  closeDeckPicker();
  selectCard(null);
  hud.setReward(null);
  hud.setOpponentName(tapeFoeName(tape));
  hud.setReplayControl((v) => {
    replaySpeed = v;
  }, battle);
  scene.setArenaLook(ARENAS.some((a) => a.id === tape.arena) ? tape.arena : battleArenaId());
  scene.setViewpoint("player");
  beginCastBattle(); // the whole battle fields the cast or the procedural roster (afterCastGate)
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  startCountdown();
  const clip = from.clip ? clipById(from.clip) : null;
  // A clip's banner: its title and the one thing to watch for (KE-7),
  // right after FIGHT! (round 10: shown at a fixed 2.6 s, a late countdown
  // cut it after a moment).
  const words = clip ? clipBannerText(clip) : tr("REPLAY: tap 2x or 4x", `إعادة: اضغط ${fmtNum(2)}x أو ${fmtNum(4)}x`);
  showBannerAfterCountdown(words, () => tapePlay?.tape === tape);
  announceMatchStart();
  if (activeChallenge) hud.setClockGoal(battle, challengeClock(activeChallenge.surviveFor));
  replayAtSpeed(speed);
}

/** A show-me clip reached its last step: it holds still, and its end sheet asks what next. */
function endClip(): void {
  if (clipEnded || !watching?.clip) return;
  clipEnded = true;
  const id = watching.clip;
  const clip = clipById(id);
  if (tapePlay && !tapePlay.matches(battle)) {
    problemLog.record("error", new Error(`clip ${id} ended away from its tape`), "replay");
  }
  if (!clip) return;
  closeClipEnd =
    watchPiece.now()?.clipEndSheet(clip, {
      again: () => ctx.watchClip(id),
      more: () => {
        endTape();
        openWatch(ctx);
      },
    }) ?? null;
}
registerSimHold(() => clipEnded);

/**
 * Solo battle with explicit decks; never moves trophies/chests. `tier`: the
 * bot's level (the warm-up's gentlest one), else the player's own.
 */
function startSpecialBattle(
  kind: BattleKind,
  mine: CardId[],
  theirs: CardId[],
  opponentName: string,
  tier?: Tier,
  /** A battle already set up (an attack puzzle's, S39); else a fresh one from the decks. */
  made?: BattleState,
  /**
   * Watch again (S43) for round 9's own battles: what the battle was and who
   * the opponent was (both languages), and for a battle already set up the
   * tape setup that rebuilds it. A made battle without one is never taped
   * (an attack puzzle: its goal ends it outside the battle rules).
   */
  tapeInfo?: { setup?: TapeSetup; title: [string, string]; foe: [string, string] },
): void {
  endTape();
  guestBattle = pendingGuest;
  familyPlan = null;
  pendingGuest = false;
  if (kind !== "adventure") trailArena = null;
  battleKind = kind;
  clearOnline();
  setCardOverrides(null);
  // Level playing field: no card levels in special modes.
  const foeLoadout = botLoadout();
  tapeSetup = made
    ? (tapeInfo?.setup ?? null)
    : {
        decks: [[...mine], [...theirs]],
        levels: [{}, {}],
        elixirRate: 1,
        towers: [meta.towerTroop, foeLoadout.towerTroop],
        abilities: [meta.abilityChoice, foeLoadout.ability],
        champion: championIn(mine, theirs),
      };
  tapeHead = {
    kind: kind === "challenge" || kind === "daily" || kind === "draft" || kind === "warmup" || kind === "banners" || kind === "adventure" ? kind : "ladder",
    ...(tapeInfo ? { title: tapeInfo.title, foeName: tapeInfo.foe } : {}),
  };
  battle =
    made ??
    createBattle(
      mine,
      theirs,
      {},
      1,
      { player: meta.towerTroop, enemy: foeLoadout.towerTroop },
      { player: meta.abilityChoice, enemy: foeLoadout.ability },
    );
  replaying = false;
  // Steps count from this battle's start: its tape's moves (S43) and the
  // Helper's timing (S55) are step numbers of this battle, not the last one's.
  soloTick = 0;
  bot = createBot(Date.now() & 0xffff, tierProfile(tier ?? currentTier()));
  selectCard(null);
  hud.setReward(null);
  hud.setOpponentName(opponentName);
  scene.setArenaLook(battleArenaId());
  scene.setViewpoint("player");
  beginCastBattle(); // the whole battle fields the cast or the procedural roster (afterCastGate)
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  sandboxResetBtn.style.display = "none";
  closeDeckPicker();
  startCountdown();
  announceMatchStart();
}

/**
 * An attack puzzle (S39): its own battle (match/puzzleRun.ts: the fixed
 * deck, plain tower defenders, no King's ability, the weakened King), the
 * goal chip in the clock's place, and its card rule in the hand. Every try
 * is free; Play again is a fresh try.
 */
function startPuzzle(p: Puzzle): void {
  const run = new PuzzleRun(p);
  activePuzzle = run;
  setCurrentPuzzle(run);
  activeChallenge = run.challenge;
  waveCursor = { next: 0 };
  startSpecialBattle("challenge", [...p.deck], [...p.deck], challengeName(run.challenge), undefined, run.battle);
  hud.setClockGoal(battle, puzzleClock(run));
  const rules = p.goal.rules;
  hud.setCardGate(battle, rules?.onlyCards || rules?.maxPlays !== undefined ? (id) => run.allows(id) : null);
}

/**
 * An Adventure Trail battle (S38): the battle's own setup (match/adventureRun.ts:
 * your deck and loadout against its computer, or a puzzle's fixed deck), in
 * its arena look, with its card at the start. A puzzle battle runs through
 * the attack puzzles' own run, card rule and goal chip included. Every try
 * is free.
 */
function startAdventure(b: TrailBattle, variant: TrailVariant): void {
  // A gentler try is one step softer after two misses, two after two more (S38).
  const steps = variant === "gentle" ? Math.max(1, gentleSteps(b.id, loadAdventure())) : 1;
  const setup = trailSetup(b, variant, { deck: meta.playerDeck, towerTroop: meta.towerTroop, ability: meta.abilityChoice }, steps);
  const run = new TrailRun(setup);
  activeTrail = run;
  setCurrentTrail(run);
  activePuzzle = run.puzzle;
  setCurrentPuzzle(null);
  activeChallenge = null;
  trailArena = b.arena;
  // Watch again (S43): kept only when its tape rebuilds it exactly (match/kindTapes.ts).
  const tapeInfo = {
    title: [b.name[0], b.name[1]] as [string, string],
    foe: [...trailOpponentNames(b)] as [string, string],
    setup: trailTapeSetup(setup, championIn(setup.myDeck, setup.foeDeck)) ?? undefined,
  };
  startSpecialBattle("adventure", setup.myDeck, setup.foeDeck, trailOpponentName(b), undefined, run.battle, tapeInfo);
  // The battle's computer plays at its own level (no computer in a puzzle).
  if (setup.profile) bot = createBot(Date.now() & 0xffff, setup.profile);
  const goal = trailPuzzleClock(run);
  if (goal && run.puzzle) {
    hud.setClockGoal(battle, goal);
    const rules = run.puzzle.puzzle.goal.rules;
    hud.setCardGate(battle, rules?.onlyCards || rules?.maxPlays !== undefined ? (id) => run.allows(id) : null);
  } else {
    const card = trailStartCard(run);
    hud.showStartCard(card.art, card);
  }
}

/** A card the puzzle does not use was picked: say so at the card, softly. */
function restingCardHint(id: CardId): void {
  const slot = Array.from(document.querySelectorAll<HTMLElement>("#hud button.card")).find((b) => b.dataset.card === id);
  const r = slot?.getBoundingClientRect();
  if (!r) return;
  hud.dropHint(restingCardText(), r.left + r.width / 2, r.top);
  audio.cantPlaceHere();
}

function startChallenge(ch: Challenge): void {
  activePuzzle = null;
  setCurrentPuzzle(null);
  activeChallenge = ch;
  waveCursor = { next: 0 };
  startSpecialBattle("challenge", ch.deck, ch.deck, challengeName(ch));
  // The goal is the clock: "SURVIVE 0:45" and a goal card (the tutorial's
  // endless surviveFor keeps the normal clock).
  hud.setClockGoal(battle, challengeClock(ch.surviveFor));
}

/**
 * The Welcome back sheet's warm-up match (S37): the saved deck against the
 * gentlest bot ("Warm-up"), level cards as in every special battle, no
 * trophies, no gift, nothing recorded for "Last battle".
 */
function startWarmUp(): void {
  activeChallenge = null;
  startSpecialBattle("warmup", meta.playerDeck.slice(), botDeck(pickArchetype()), tr("Warm-up Bot", "روبوت الإحماء"), "practice");
}

function startDaily(): void {
  activeChallenge = null;
  const deckOfDay = dailyDeck(dateKey(new Date()));
  startSpecialBattle("daily", deckOfDay, deckOfDay, dailyBotName());
}

/**
 * A Family turn (S42): the round's own battle (the same deck, opponent
 * deck and seed for everyone, no card levels) against the normal bot at
 * this member's gentle level. A normal battle, never Sandbox whatever the
 * saved Battle setup says (the bot must play: match/familyTurns.ts), and a
 * guest battle: it changes no one's game.
 */
function startFamilyTurn(plan: TurnPlan, foeName: string): void {
  endTape();
  leaveOnline();
  const start = turnStart(plan);
  battleKind = start.kind;
  activeChallenge = null;
  party = { mode: start.mode, deck: start.deck };
  setCardOverrides(null);
  guestBattle = true;
  familyPlan = plan;
  championBotMatch = false;
  battle = battleFromSetup(plan.setup);
  bot = start.bot;
  replaying = false;
  soloTick = 0;
  selectCard(null);
  hud.setReward(null);
  hud.setOpponentName(foeName);
  scene.setArenaLook(battleArenaId());
  scene.setViewpoint("player");
  beginCastBattle(); // the whole battle fields the cast or the procedural roster (afterCastGate)
  scene.reset();
  audio.setIntensity(0);
  audio.restartMusic();
  sandboxResetBtn.style.display = "none";
  closeDeckPicker();
  startCountdown();
  announceMatchStart();
  showTwistStart(); // a head start chosen for this member (S44), in words
}

/** Instant sandbox restart — no countdown between experiments. */
function sandboxReset(): void {
  afterCastGate(() => {
    restart();
    setPhase("playing");
    showBanner(tr("Reset!", "إعادة!"), true);
  });
}
sandboxResetBtn.addEventListener("click", () => {
  sandboxReset();
  sandboxResetBtn.blur();
});

/** Tell the hooks a solo match (ladder, special or replay) just started. */
function announceMatchStart(): void {
  if (!replaying) hud.setReplayControl(null, battle);
  // Watch again (S43): tape this battle when its setup rebuilds it exactly.
  // Never the guided battle (the coach holds and weakens it), a friend
  // game, or a battle being watched.
  taping = null;
  if (!replaying && !guestBattle && tapeSetup && tapeHead && !onlineSession() && activeChallenge?.id !== "tutorial") {
    const setup: TapeSetup = battleKind === "challenge" && activeChallenge ? { ...tapeSetup, challenge: activeChallenge } : tapeSetup;
    if (sameStart(setup, battle)) taping = new TapeRecorder({ ...tapeHead, arena: battleArenaId(), setup });
  }
  tapeSetup = null;
  tapeHead = null;
  armAssist();
  if (battleKind !== "challenge") hud.setClockGoal(battle, MATCH_CLOCK);
  // A trophy match leaves a marker until it ends: a reload mid-battle is a loss.
  if (
    marksLeftMatch({
      kind: battleKind,
      online: onlineSession() !== null,
      replay: replaying,
      sandbox: countsForNobody(soloNow()),
      tutorial: activeChallenge?.id === "tutorial",
    })
  ) {
    markMatchStart(defaultKV(), Date.now(), meta.profile.trophies);
    liveMatch.hold(); // other tabs see it running (a reload or a closed tab lets go)
  }
  emit("matchStart", { kind: battleKind, battle, mySide: localSide(), online: false, replay: replaying });
}

// ---- Screens (src/ui/screens/*) -----------------------------------------

const pickerRoot = document.getElementById("deckpicker")!;

/** Show the (already built) picker as screen `id`. */
function showPicker(id: string): void {
  pickerRoot.classList.add("show");
  // Leaving a battle (Menu > Leave mid-reveal): no card stays held, and no
  // placement map, reveal, pip or "Drop troops here now!" label is left over
  // the menus (they sync with dt 0, so nothing would ever age out).
  selectCard(null);
  scene.leaveZone();
  hud.lanePill(null, "", false, -1, 0);
  topbar.style.display = "none";
  sandboxResetBtn.style.display = "none";
  // The home shell is a cut-out onto the live arena; every other screen is opaque.
  const diorama = pickerRoot.querySelector(":scope > .home-shell") !== null;
  layout.setBattle(false); // back to the menu column before the scene re-fits for it
  emit("screen", { id, sceneMode: diorama ? "diorama" : "none" });
}

function openHome(): void {
  endTape();
  leaveOnline();
  trailArena = null;
  buildHome(ctx);
  showPicker("home");
}

/** Restore the in-battle HUD bar when leaving the deck picker. */
function closeDeckPicker(): void {
  pickerRoot.classList.remove("show");
  topbar.style.display = "";
  layout.setBattle(true);
  emit("screen", { id: "battle", sceneMode: "battle" });
}

const hud = new Hud(topbar, hudRoot, overlay, {
  onSelectCard: selectCard,
  onDeployAt: (x, y) => tryDeployAt(x, y),
  // A Family turn's Play again comes back to the round (S42).
  onRestart: () => {
    if (guestBattle && familyTakesOver(ctx)) return;
    afterCastGate(restart);
  },
  onMuted: (muted) => audio.setMuted(muted),
  onElixirLeak: () => audio.elixirLeak(),
  onAbility: triggerAbility,
  // The moment on the field before the results card (S16): a cheer, a kind
  // shrug or a wave. Not after Leave: the child asked to go.
  onFieldMoment: (outcome) => !forfeited && scene.fieldMoment(outcome),
  // After an Adventure Trail battle (S38), OK and Leave go back to the trail;
  // after a Four Banners battle (S41), to the run's screen; a Family turn's
  // come back to the round (S42).
  onHome: () => {
    if (guestBattle && familyTakesOver(ctx)) return;
    if (battleKind === "adventure" && !onlineSession()) ctx.openAdventure();
    else if (battleKind === "banners" && !onlineSession()) ctx.openBanners();
    else openHome();
  },
  // A Family turn's Play again moves the round on, and says so (S42).
  // A team game's is a calm Play again (S44), never a rematch against anyone.
  againLabel: () =>
    onlineSession()
      ? onlineTeam()
        ? teamWord("playAgain")
        : null
      : guestBattle
        ? familyAgainLabel(battle)
        : battleKind === "adventure"
          ? trailAgainLabel(battle)
          : battleKind === "banners"
            ? bannersAgainLabel()
            : null,
  // The result screen's gift: Home underneath, the gift opening over it.
  onOpenGift: (id) => {
    openHome();
    void openGiftFlow(ctx, id).then(() => {
      if (screenNow === "home") openHome();
    });
  },
  isOnline: () => onlineSession() !== null,
  // Team up (S44): the teammate beside us on our banner, and whose hand and Sparks this tablet plays.
  teammateLabel: () => onlineTeammateLabel(),
  seat: () => localSeat(),
  // Online opponents are labelled by the online module (hud.setCallbacks).
  opponentLabel: () =>
    onlineSession()
      ? onlineOpponentLabel()
      : {
          badge: fmtNum(Math.max(0, ARENAS.findIndex((a) => a.id === battleArenaId())) + 1),
          trophies: ladderMatch() ? botTrophies(meta.profile.trophies) : undefined,
        },
  onForfeit: forfeitMatch,
  // "Sparks full! Play a card!" in a player's first battles: never in a
  // replay (nothing to play), the sandbox (the bar is always full) or the
  // tutorial (the coach is talking).
  sparksHintAllowed: () =>
    earlyBattles && !replaying && !(sandboxNow() && !onlineSession()) && activeChallenge?.id !== "tutorial",
  playerTrophies: () => (ladderMatch() ? meta.profile.trophies : null),
  wallet: () => ({ gold: meta.profile.gold, trophies: meta.profile.trophies }),
  // A puzzle (S39) or a trail battle (S38) is left freely: no "counts as a
  // loss" question, nothing counted.
  // Leaving a team game (S44) is never a loss: the teammate plays on.
  leaveCost: () =>
    replaying || guestBattle || (sandboxNow() && !onlineSession()) || livePuzzle() || liveTrail() || onlineTeam()
      ? null
      : ladderMatch()
        ? trophyLossAt(meta.profile.trophies)
        : 0,
});
audio.setMuted(getPrefs().muted);
// The phase chip under the clock keeps off the towers' health bars
// (render3d/chipFit.ts): it sheds its smaller lines where they would meet.
hud.setBarBoxes(() => scene.hpBarBoxes());

// Battle help (S30, ui/foeCard.ts): a new enemy's picture card, an enemy
// held still, the King tip. Solo battles only; it pauses, never changes them.
installFoeHelp({
  canvas: scene.renderer.domElement,
  toScreen: (x, y, h) => scene.arenaToClient(x, y, h),
  owned: () => meta.profile.owned,
  // A card picked or dragged, or a hand card's info up: the hand is busy.
  cardPicked: () =>
    selectedCard !== null || document.querySelector("#hud .card-bubble:not([hidden]), #hud button.card.dragging") !== null,
  tutorial: () => activeChallenge?.id === "tutorial",
});

// ---- The Helper and Slower pace (S55) on screen and in the frame loop -------
// The crest on the child's side and the helper hand over its next card
// (ui/helperHud.ts); the switches in the Grown-ups corner (ui/helperWire.ts)
// and Battle setup (ui/helperSetup.ts).
const helperHud = new HelperHud(hudRoot);

// ---- Round 11's twists and the head start (S44) on screen -------------------
// The lane shield's button, its lane targets and the computer's shield mark;
// the head start's marks (ui/twistHud.ts). The raise itself is the child's
// tap, like a card: the sim (game/shield.ts), the battle's tape, a banner.
const twistHud = new TwistHud({
  tray: hudRoot,
  topbar,
  toPage: (x, y) => (screenNow === "battle" ? scene.arenaToClient(x, y, 0) : null),
  onArm: () => {
    selectCard(null);
    // The start card said to tap Shield: it has done its job, and the lane targets would cover it.
    hud.dismissStartCard();
  },
  onRaise: (lane) => {
    if (replaying || battle.result || getPhase() !== "playing" || onlineSession()) return false;
    if (!raiseShield(battle, "player", lane)) return false;
    taping?.shield(soloTick, "player", lane);
    emit("input", { kind: "ability" });
    return true;
  },
  onShieldUp: (whose) => {
    const w = whose === "mine" ? TWIST_WORDS.mineUp : TWIST_WORDS.theirsUp;
    showBanner(tr(w[0], w[1]));
  },
});

/** The twists' start card (S44): the battle's rules in words, with its read-aloud speaker. */
function showTwistStart(): void {
  const card = twistStart(battle, localSide());
  if (card) hud.showStartCard(icon(card.icon), card);
}

/**
 * A friend game's start card once its countdown is over (it waits for the
 * friend, so it runs longer than the card stays up), and only while that
 * same battle is on.
 */
function showTwistStartAfterCountdown(b: BattleState): void {
  const go = (): void => {
    if (battle !== b || b.result) return;
    if (getPhase() === "countdown") {
      window.setTimeout(go, 200);
      return;
    }
    showTwistStart();
  };
  go();
}

/**
 * At each solo battle's start (announceMatchStart): is the Helper on for
 * this battle, and does it run at Slower pace? Only for a player a
 * grown-up allowed them for, with the child's own switch on, in a battle
 * each fits (match/assist.ts: never a friend game, a Family turn, Teach a
 * grown-up, the guided battle or a replay; the Helper never in a puzzle).
 */
function armAssist(): void {
  const b = {
    kind: battleKind,
    guest: guestBattle,
    trailPuzzle: soloNow().trailPuzzle,
    online: onlineSession() !== null,
    tutorial: activeChallenge?.id === "tutorial",
    watching: replaying,
  };
  const helping = helperFits(b) && helperOn();
  slowerPace = slowerFits(b) && slowerOn();
  battleHelper = helping ? new BattleHelper(localSide()) : null;
  helperHud.setBattle({ helper: helping, slower: slowerPace });
  twistHud.setBattle({ side: localSide(), watching: replaying });
}
// A friend game is never helped and never slower (its start is online.ts's, not announceMatchStart).
on("matchStart", (m) => {
  if (!m.online) return;
  battleHelper = null;
  slowerPace = false;
  helperHud.setBattle(null);
  // A friend game's head start (S44) shows on both screens: the marks, and
  // the start card in words.
  twistHud.setBattle({ side: m.mySide, watching: false });
  showTwistStartAfterCountdown(m.battle);
});

/**
 * What the child is doing with the hand now, for the Helper: the card
 * picked up, dragged, or held (or rested on) for its info, and whether a
 * finger is down on a card. Read once per frame, before its steps.
 */
function helperTouch(): HelperTouch {
  const dragged = document.querySelector<HTMLElement>("#hud button.card.dragging");
  const info = document.querySelector<HTMLElement>("#hud .card-bubble:not([hidden])");
  const card = selectedCard ?? (dragged?.dataset.card as CardId | undefined) ?? (info?.dataset.card as CardId | undefined) ?? null;
  return { card, pressing: dragged !== null || info?.dataset.via === "hold" };
}

/**
 * Before a sim step: the Helper's move, if it makes one now. It goes
 * through the same path as the child's tap in tryDeployAt (deployCard,
 * the trail's card count, the battle's tape at this step), so Watch again
 * plays it back like the child's own. It is not the child's input (no
 * buzz, no play-time touch), but it flies from the hand and flashes where
 * it lands, so the child sees what their Helper did.
 */
function helperStep(touch: HelperTouch): void {
  const h = battleHelper;
  if (!h || battle.result) return;
  const m = h.beforeStep(battle, soloTick, touch);
  if (!m || !deployCard(battle, h.side, m.card, m.x, m.y)) return;
  const trailRun = liveTrail();
  if (trailRun && !trailRun.puzzle) trailRun.notePlay(m.card); // a trail battle's few-cards mark counts every card played
  taping?.deploy(soloTick, h.side, m.card, m.x, m.y);
  const at = scene.arenaToClient(m.x, m.y, 0);
  flyCardToField(m.card, at.x, at.y);
  scene.deployFlash(m.x, m.y);
}

/**
 * The player is still in their first SPARKS_HINT_BATTLES battles (read once
 * per match start: the count lives in the auto-difficulty record).
 */
let earlyBattles = false;
on("matchStart", () => {
  earlyBattles = ladderMatchesPlayed(meta.profile.trophies) < SPARKS_HINT_BATTLES;
});

/** A real trophy match: solo ladder, not sandbox practice or a replay. */
function ladderMatch(): boolean {
  return battleKind === "ladder" && !onlineSession() && !replaying && !isSandbox() && !guestBattle;
}

/** The match being played was given up from the battle menu (cleared at every start). */
let forfeited = false;
on("matchStart", () => {
  forfeited = false;
});

/**
 * Forfeit from the battle menu: the match ends now as a loss. Solo matches
 * settle through the normal finish path (a ladder forfeit costs trophies);
 * online, by default, leaves the room and shows the loss with no trophies.
 */
function forfeitMatch(): void {
  if (battle.result) return;
  if (onlineSession()) {
    forfeitOnline();
    return;
  }
  const winner: Side = localSide() === "player" ? "enemy" : "player";
  const result = { winner, playerCrowns: battle.player.crowns, enemyCrowns: battle.enemy.crowns };
  taping = null;
  forfeited = true; // the loss pays no Good try bonus (meta/gifts.ts matchGift)
  setPhase("playing");
  battle.result = result;
  battle.events.push({ type: "finish", winner });
}

// Audio can only be unlocked by a user gesture. resume() never starts music:
// the soundtrack follows the screens and the countdown (src/audio/wire.ts).
window.addEventListener("pointerdown", () => audio.resume(), { passive: true });

const ctx: AppCtx = {
  // Every battle start passes the cast gate (afterCastGate, above). Only a
  // party start sets a party; every other start clears it (Play again keeps it).
  startLadder: () =>
    afterCastGate(() => {
      party = null;
      startLadder();
    }),
  startParty: (play) =>
    afterCastGate(() => {
      party = { mode: play.mode, deck: play.deck ? [...play.deck] : null };
      startLadder();
    }),
  startDaily: () =>
    afterCastGate(() => {
      party = null;
      startDaily();
    }),
  startDraft: (mine, bot) =>
    afterCastGate(() => {
      party = null;
      draftDecks = { mine, bot };
      startSpecialBattle("draft", mine, bot, draftBotName());
    }),
  startChallenge: (ch, opts) =>
    afterCastGate(() => {
      party = null;
      pendingGuest = opts?.guest === true;
      startChallenge(ch);
    }),
  startPuzzle: (p) =>
    afterCastGate(() => {
      party = null;
      startPuzzle(p);
    }),
  startAdventure: (b, v) =>
    afterCastGate(() => {
      party = null;
      startAdventure(b, v);
    }),
  startFamilyTurn: (plan, foeName) => afterCastGate(() => startFamilyTurn(plan, foeName)),
  // Leaving a watched battle for another screen ends the watching (its
  // champion and cards go back to the player's own) before that screen opens.
  openFamily: () => {
    endTape();
    openPiece(familyPiece, (f) => f.openFamily(ctx));
  },
  startReplay: () =>
    afterCastGate(() => {
      party = null;
      startReplay();
    }),
  startWarmUp: () =>
    afterCastGate(() => {
      party = null;
      startWarmUp();
    }),
  startBanners: (b) =>
    afterCastGate(() => {
      party = null;
      activeChallenge = null;
      noteBannerBattle(b);
      startSpecialBattle("banners", b.deck, [...b.foe.deck], tr(...b.foe.name), b.foe.tier, undefined, {
        title: bannersTapeTitle(),
        foe: [b.foe.name[0], b.foe.name[1]],
      });
      // Its computer leads with its theme cards (S44), at the run's level for
      // it (content/bannerFoes.ts foeProfile, the same call).
      bot = createBot(Date.now() & 0xffff, themedProfile(b.foe.tier, b.foe.leadWith));
    }),
  watchTape: (id, speed = 1) =>
    afterCastGate(() => {
      const kept = savedTape(id);
      // Gone, or from other battle rules: the Watch screen shows why.
      if (!kept || tapeAge(kept.tape) !== "current") {
        openWatch(ctx);
        return;
      }
      startTape(kept.tape, { id, clip: null }, speed);
    }),
  watchClip: (id) =>
    openPiece(watchPiece, (w) =>
      afterCastGate(() => {
        const clip = w.clipById(id);
        if (clip) startTape(clip.tape, { id: null, clip: id });
      }),
    ),
  openWatch: () => {
    endTape();
    openWatch(ctx);
  },
  openHome,
  openDeckPicker: (opts) => openDeckPicker(ctx, opts),
  openCollection: () => openCollection(ctx),
  openChests: () => openChests(ctx),
  openChallenges: () => openChallenges(ctx),
  openAdventure: () => {
    endTape();
    leaveOnline();
    trailArena = null;
    openAdventure(ctx, (b, v) => ctx.startAdventure(b, v));
  },
  openDraft: () => openDraft(ctx),
  openStudio: () => openPiece(studioPiece, (m) => m.openStudio(ctx)),
  openBanners: () => {
    endTape();
    leaveOnline();
    openPiece(bannersPiece, (m) => m.openFourBanners(ctx));
  },
  openLobby: (opts) => {
    // Friend games switched off on this tablet (the Grown-ups corner, S51): a gentle note, no lobby, nothing sent.
    if (!onlineAllowed()) {
      friendGamesOffNote();
      return;
    }
    party = null; // a friend game plays the lobby's mode
    openPiece(lobbyPiece, (m) => m.openFriendLobby(ctx, meta.playerDeck.slice(), opts));
  },
  scene,
  sound: audio,
  hud,
  tr,
  meta,
  persistProfile,
  variant,
  pickerRoot,
  stage,
  showPicker,
  closeDeckPicker,
  battleArenaId,
  botDeck: () => botDeck(),
  hasReplay: () => !!storedReplay(),
  legacyReplayAge: () => {
    const rep = storedReplay();
    return rep ? tapeAge(rep) : null;
  },
  setBattle: (b) => {
    battle = b;
  },
  selectCard,
  hideSandboxReset: () => {
    sandboxResetBtn.style.display = "none";
  },
};
// Reward loop (gifts, Trophy Trail, Crown Pass): hooks and Home slots.
registerRewards(ctx);
// Watch again (S43): the results screen's card, for a battle just kept or
// one being watched (the older tape's replay too).
registerWatchAgain((b) => {
  if (lastKept && lastKept.battle === b) {
    const id = lastKept.id;
    return (speed) => ctx.watchTape(id, speed);
  }
  if (b !== battle || !replaying) return null;
  const id = watching?.id ?? null;
  if (id !== null) return (speed) => ctx.watchTape(id, speed);
  if (!tapePlay && !watching) {
    return (speed) =>
      afterCastGate(() => {
        party = null;
        startReplay();
        replayAtSpeed(speed);
      });
  }
  return null;
});
// A friend game takes over from a tape being watched (and is nobody's guest battle).
on("matchStart", (m) => {
  if (!m.online) return;
  endTape();
  guestBattle = false;
  familyPlan = null;
});
// Family turns (S42): each turn's result goes to the round.
registerFamilyWire();
// What's new and Welcome back (S37): before the New cards sheet, which waits for them.
registerHomeSheet(ctx);
registerNewCards(ctx);
// Your tower looks (S36): handed to the towers before every battle and on Home.
registerWardrobe(ctx);
// Four Banners (S41): its battles' results, its results card and its Unlocked toast.
registerFourBanners(ctx);
// Ramadan and Eid (S50, Golden Age): the tablet's own calendar, the lanterns,
// the dusk sky and the Eid keepsake. A hook build can stage a day with
// ?festive=ramadan|eid|none (the shipped game always follows the calendar).
if (import.meta.env.DEV) stageFestive(parseStaged(new URLSearchParams(location.search).get("festive")));
registerFestive(ctx);

registerLifecycle(scene); // idle rendering behind opaque screens, hidden-tab sim hold
// Players on one tablet (S61): "Who is playing?" again after a long time away.
registerPlayers(ctx);
// Removing a player is for grown-ups: the gate asks two sums in a row
// (S51, sumOnly: no hold a child could follow from its label), never the
// child's own tap. The player's game is kept until the next removal.
setGrownUpGate((done) => void askGrownUp({ sumOnly: true }).then(done));

// The battle menu (Resume, Sound, Forfeit) is the HUD's own top-bar button.

// Trophy + currency live on the home screen now; the chip is kept (not
// mounted) so refreshMetaChips() stays a cheap no-op in battle.
// Declared before the boot below: settling a left match persists the profile.
const trophyChip = document.createElement("div");
trophyChip.className = "crowns player meta-chip";

function refreshMetaChips(): void {
  trophyChip.innerHTML =
    `🏆 <span>${meta.profile.trophies}</span>` +
    ` · 🪙 <span>${meta.profile.gold}</span>`;
}
refreshMetaChips();

// ---- Leaving early (match/leftMatch.ts) ------------------------------------
// A ladder match left by a reload or a closed tab settles as a loss on the
// next boot, through the same rules as any ladder loss (applyMatchResult).
// A marker whose match is still being played in another tab of the same
// profile is left alone (match/leftMatch.ts liveMatchGuard).
let leftNotice: { delta: number } | null = null;
on("matchStart", () => {
  leftNotice = null; // shown on Home until the next match, solo or online
});
let screenNow = "";
on("screen", (s) => {
  screenNow = s.id;
});

// The Golden Age's Numbers choice (Settings, S65) shows at once on the
// menus: the top bars, and the menu screen under the Settings sheet is
// drawn again (Home keeps its tab and its scroll). Screens that hold work
// in progress (the deck editor, Studio, a draft, the lobby) show the new
// digits the next time they open; a battle picks them up when it starts.
let digitsShown = getPrefs().digits;
onPrefs((p) => {
  if (p.digits === digitsShown) return;
  digitsShown = p.digits;
  refreshTopBars(ctx);
  const again: Partial<Record<string, () => void>> = {
    home: openHome,
    collection: ctx.openCollection,
    challenges: ctx.openChallenges,
    chests: ctx.openChests,
    adventure: ctx.openAdventure,
    banners: ctx.openBanners,
  };
  const draw = again[screenNow];
  if (draw) drawAgainInPlace(draw);
});

/** Draw the menu screen under a sheet again, keeping its scroll. */
function drawAgainInPlace(draw: () => void): void {
  const scroller = (): HTMLElement | null => pickerRoot.querySelector<HTMLElement>(".v2-panel, .v2-screen-body");
  const top = scroller()?.scrollTop ?? 0;
  draw();
  const fresh = scroller();
  if (fresh) fresh.scrollTop = top;
}

// Friend games switched on or off in the Grown-ups corner (S51): Home,
// under the corner, is drawn again at once, so "Play a friend" comes or
// goes before the corner closes (Battle setup is drawn when it opens).
let onlineShown = onlineAllowed();
onGrownUps(() => {
  const now = onlineAllowed();
  if (now === onlineShown) return;
  onlineShown = now;
  if (screenNow === "home") drawAgainInPlace(openHome);
});

async function settleLeftMatch(): Promise<void> {
  const left = await takeLeftMatchUnlessLive(defaultKV(), Date.now(), liveMatch.live);
  if (!left) return;
  const delta = applyMatchResult(ctx, "enemy", false); // left, not played to its end: no Good try bonus
  hud.setReward(null); // the summary belongs to no result screen
  leftNotice = { delta };
  if (screenNow === "home") openHome(); // show the notice and the new trophy count
}

registerHomeSlot("battle-top", (host) => {
  if (!leftNotice) return;
  const note = document.createElement("div");
  note.className = "left-match-note";
  note.setAttribute("role", "status");
  note.innerHTML = icon("flag");
  const text = document.createElement("span");
  text.dir = "auto";
  text.textContent = tr(
    "You left your last battle, so it counted as a loss",
    "غادرت معركتك الأخيرة، لذلك حُسبت خسارة",
  );
  note.appendChild(text);
  if (leftNotice.delta !== 0) {
    const d = document.createElement("b");
    d.className = "left-match-delta";
    d.innerHTML = icon("trophy");
    d.appendChild(document.createTextNode(signed(leftNotice.delta)));
    note.appendChild(d);
  }
  host.appendChild(note);
});

function legacyPlayed(): boolean {
  try {
    return localStorage.getItem("cr-clone-tutored") === "1" || localStorage.getItem("cr-clone-difficulty") !== null;
  } catch {
    return false;
  }
}
// Pin the auto-difficulty record before the tutorial or a first match can
// grant trophies; saves from before this version (a legacy tutored flag or
// any trophies) keep their level.
ensureAutoState(meta.profile.trophies, legacyPlayed());
installAutoDifficulty(() => meta.profile.trophies);
// The break reminder (S51): play time counted on this tablet, a card on the results screen when it is due.
installBreakReminder();
// Read-aloud (S53): off until a grown-up turns it on in the Grown-ups corner; only the tablet's own voices.
installReadAloud();
// The Helper and Slower pace's row in the Grown-ups corner (S55), right after
// Read aloud's: the corner's two rows for the player playing now sit together.
installHelperCorner();
// A missed attack puzzle's hint on the results screen, after two tries (S39).
registerPuzzleResults();
// The Adventure Trail's results card (S38): its marks, the next battle, a Gatekeeper's look, a gentler try.
// A flyer battle missed with a ground deck: its card offers Change deck, back to the trail after.
registerAdventureResults((b, v) => ctx.startAdventure(b, v), {
  deck: () => meta.playerDeck,
  changeDeck: () => {
    hud.dismiss();
    endTape();
    ctx.openDeckPicker({ mode: "deck", back: () => ctx.openAdventure() });
  },
});
// What's new is for children who knew the game before this update: a
// player whose guided battle is still ahead counts it as seen (S37).
settleNewsAtBoot(localStorage, tutorialDone());
/** The first screen: the guided battle for a first-time player, else Home (and a friend's invite). */
function firstScreen(settle: boolean): void {
  // A friend's deck link (?deck=, S21): the deck waits for Home and asks
  // first. Read here, after Who is playing?, so the link stays in the
  // address bar across a switch's reload and lands with the player who
  // picked their badge.
  handleDeckLink(ctx);
  // A first-time player (edition picked) learns in the guided battle first.
  if (EDITION_CHOSEN && !tutorialDone()) {
    // The guided battle comes first, even for a ?join= link. It may still be
    // loading: the first frame and the boot splash wait for it (bootHold).
    // If it cannot load and the child taps Back on the kind message, Home.
    bootHold ??= firstBattleHold();
    openPiece(
      tutorialPiece,
      (t) => t.startTutorial(ctx),
      () => {
        if (!screenNow) openHome();
      },
    );
  } else {
    openHome();
    // Asks the other tabs first (a few ms with Web Locks), then Home redraws.
    if (settle) void settleLeftMatch();
    handleJoinLink(ctx); // ?join=CODE invite links open the lobby and join
  }
}
// Players on one tablet (S61): with two or more, "Who is playing?" comes
// first, once a session, before the guided battle, Home or an invite. A
// battle left mid-way is counted for the player who left it, before any
// switch. With one player the game opens straight to Home, as before.
if (EDITION_CHOSEN && whoIsPlayingDue()) {
  const settled = tutorialDone() ? settleLeftMatch() : Promise.resolve();
  openWhoIsPlaying(ctx, { launch: true, firstScreen: true, before: () => settled, onStay: () => firstScreen(false) });
} else {
  firstScreen(true);
}
// The screens that load on first use (src/app/pieces.ts) come in quietly
// from now on, in idle time and never under a battle.
warmUpPieces();

// ---- Emotes ------------------------------------------------------------

// One chat bubble: tap to open the tray, pick an emote, it closes.
// Only friendly emotes (ui/emotes.ts); the wire table keeps old ids stable.
setOnlineEmotes(EMOTES);
const emoteToggle = document.createElement("button");
emoteToggle.className = "emote-toggle";
emoteToggle.setAttribute("aria-label", tr("Emotes", "التعابير"));
emoteToggle.setAttribute("aria-expanded", "false");
emoteToggle.innerHTML = '<span class="bubble-dots"><i></i><i></i><i></i></span>';
const emoteTray = document.createElement("div");
emoteTray.className = "emote-tray";
const setEmotesOpen = (open: boolean): void => {
  emoteBar.classList.toggle("open", open);
  emoteToggle.setAttribute("aria-expanded", String(open));
};
emoteToggle.addEventListener("click", (ev) => {
  ev.stopPropagation();
  setEmotesOpen(!emoteBar.classList.contains("open"));
});
for (const pick of EMOTE_PICKER) {
  const art = emoteArtFor(pick.id);
  if (!art) continue;
  const btn = document.createElement("button");
  // Our own drawn picture (ui/emoteArt.ts), the same on every tablet.
  btn.innerHTML = emoteSvg(art, ARABIC);
  btn.dataset.emote = art;
  btn.setAttribute("aria-label", tr(...pick.label));
  btn.addEventListener("click", () => {
    // Online emotes travel in the lockstep and pop on both screens together.
    if (!sendOnlineEmote(pick.id)) {
      scene.showEmote(localSide(), art);
      audio.emotePop(art);
    }
    setEmotesOpen(false);
    emit("input", { kind: "emote" });
  });
  emoteTray.appendChild(btn);
}
emoteBar.append(emoteTray, emoteToggle);
window.addEventListener("pointerdown", (ev) => {
  if (!emoteBar.contains(ev.target as Node)) setEmotesOpen(false);
});

let botEmoteCooldown = 0;

/**
 * The bot's chat bubble, only ever kind (ui/emotes.ts botReaction: no
 * laughing or gloating); `force` skips the cooldown (the post-match goodwill).
 */
function botEmote(moment: BotMoment, force = false): void {
  const art = emoteArtFor(botReaction(moment) ?? -1);
  if (!art || (botEmoteCooldown > 0 && !force)) return;
  botEmoteCooldown = 6;
  scene.showEmote("enemy", art);
  audio.emotePop(art);
}

function clearPreview(): void {
  previewOnScreen = null;
  scene.setHover(null, 0, false);
  scene.setGhost(null, null);
  scene.zoneCallBack(false);
  hud.placePip(null, 0, 0, "mouse", NO_RECT);
}

/**
 * The preview under the pointer, re-read from the sim: the hover disc and
 * ring, the ghost, the placement map's call-back and the verdict pip. The
 * disc judges the SPOT only (too little elixir is the hourglass, never red).
 */
function refreshPreview(): void {
  if (!selectedCard || !lastPointer || replaying || battle.result) {
    clearPreview();
    return;
  }
  // Preview what will actually happen: the Mirror aims and ghosts as the
  // card it would copy (blast radius, troop ghost), not as itself.
  const card =
    effectiveCard(battle, localSide(), selectedCard, localSeat())?.card ?? getCard(selectedCard);
  const rect = canvasRect();
  const pos = scene.pick(lastPointer.x, lastPointer.y, rect);
  const check = pos === null ? null : checkDeploy(battle, localSide(), selectedCard, pos.x, pos.y, localSeat());
  const placing = card.kind !== "spell";
  const badSpot = check === "bad-spot";
  const radius =
    card.kind === "spell"
      ? card.radius
      : card.kind === "building"
        ? Math.max(0.7, card.unit.radius)
        : 0.55;
  scene.setHover(pos, radius, card.kind === "spell", pos !== null && !badSpot, card.id);
  // Only troops have a see-through ghost; a building previews as its disc.
  scene.setGhost(card.kind === "troop" ? card.id : null, pos, badSpot);
  scene.zoneCallBack(placing && badSpot);
  // Spells go anywhere: their pip only ever says "wait".
  const verdict = placeVerdict(check);
  const pip = verdict && (placing || verdict === "wait") ? verdict : null;
  const field = pos || pip ? fieldRect(rect) : NO_RECT;
  previewOnScreen = pos ? previewBox(lastPointer.x, lastPointer.y, radius, card.kind === "troop", field) : null;
  hud.placePip(pip, lastPointer.x, lastPointer.y, lastPointer.type, pip ? field : NO_RECT);
}

/**
 * The preview and the lane label run every frame (and on presses and card
 * picks). The crash shield schedules the next frame whatever throws, but a
 * broken preview must still never stop the rest of the frame or a card from
 * being placed: a throw clears the preview, goes in the problem log, and is
 * printed once.
 */
function safely(work: () => void): void {
  try {
    work();
  } catch (err) {
    if (!previewFailed) {
      previewFailed = true;
      console.error("[placement] preview failed; the battle goes on without it", err);
    }
    problemLog.record("preview", err);
    try {
      clearPreview();
    } catch {
      // nothing more to undo
    }
  }
}

/** The "Drop troops here now!" label over a pocket that just opened (never in replays or the tutorial). */
function updateLanePill(): void {
  const c =
    !replaying && activeChallenge?.id !== "tutorial" && !battle.result && !scene.koZooming ? scene.laneCallout() : null;
  if (!c) {
    hud.lanePill(null, "", false, -1, 0);
    return;
  }
  const rect = canvasRect();
  const at = (x: number, y: number): { x: number; y: number } => scene.arenaToClient(x, y, 0, rect);
  const half = ARENA_WIDTH / 2;
  const x0 = c.lane === "left" ? 0 : half;
  const box = lanePillBox(at(c.ax, c.ay), at(x0, c.ay), at(x0 + half, c.ay), fieldRect(rect));
  // The pocket band the label may step along to keep off the held card's preview.
  const far = at(c.ax, c.far).y;
  const near = at(c.ax, c.near).y;
  const room = { top: Math.min(far, near), bottom: Math.max(far, near) };
  hud.lanePill(box, laneLabelText(), reduceMotion(), c.id, c.age, room, previewOnScreen);
}


/** The played card flies from its hand slot to the drop point and shrinks. */
function flyCardToField(cardId: CardId, clientX: number, clientY: number): void {
  if (reduceMotion()) return;
  const btn = document.querySelector<HTMLElement>(`#hud button.card[data-card="${cardId}"]`);
  const art = btn?.querySelector("canvas");
  if (!btn || !art) return;
  const r = btn.getBoundingClientRect();
  const fly = document.createElement("div");
  fly.className = "card-fly";
  fly.style.left = `${r.left}px`;
  fly.style.top = `${r.top}px`;
  fly.style.width = `${r.width}px`;
  fly.style.height = `${r.height}px`;
  fly.style.backgroundImage = `url(${(art as HTMLCanvasElement).toDataURL()})`;
  document.body.appendChild(fly);
  const dx = clientX - (r.left + r.width / 2);
  const dy = clientY - (r.top + r.height / 2);
  fly
    .animate(
      [
        { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 30}px) scale(0.7) rotate(-8deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.25) rotate(0deg)`, opacity: 0 },
      ],
      { duration: 320, easing: "cubic-bezier(.4,.1,.6,1)" },
    )
    .finished.finally(() => fly.remove());
}

/**
 * A fallen tower's crown arcs up to the scoreboard of whoever earned it; the
 * scoreboard's count changes and pops as it lands (S16), not before.
 */
function flyCrown(ax: number, ay: number, towerSide: Side): void {
  if (reduceMotion()) return;
  const earner = towerSide === localSide() ? "enemy" : "player";
  const target = topbar.querySelector<HTMLElement>(`.crowns.${earner} .crown-count`);
  if (!target) return;
  const from = scene.arenaToClient(ax, ay, 3);
  const t = target.getBoundingClientRect();
  const crown = document.createElement("div");
  crown.className = "crown-fly";
  crown.innerHTML = icon("crown");
  crown.style.left = `${from.x - 24}px`;
  crown.style.top = `${from.y - 24}px`;
  document.body.appendChild(crown);
  const dx = t.left + t.width / 2 - from.x;
  const dy = t.top + t.height / 2 - from.y;
  const land = hud.crownFlying(earner);
  crown
    .animate(
      [
        { transform: "translate(0,0) scale(0.4)", opacity: 0 },
        { transform: "translate(0,-40px) scale(1.6)", opacity: 1, offset: 0.25 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(1.2)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.9 },
      ],
      { duration: 900, easing: "cubic-bezier(.3,.1,.4,1)" },
    )
    .finished.finally(() => {
      crown.remove();
      land();
    });
}

function tryDeployAt(clientX: number, clientY: number): void {
  if (battle.result || !selectedCard) return;
  const pos = scene.pick(clientX, clientY);
  if (!pos) return;
  const side = localSide();
  const verdict = checkDeploy(battle, side, selectedCard, pos.x, pos.y, localSeat());
  if (verdict === "ok") {
    const online = onlineSession();
    if (online) {
      // Lockstep: schedule the deploy; both peers apply it at the same tick.
      // Its card and elixir stay reserved until then (no double spends).
      const queued = online.queueDeploy(selectedCard, pos.x, pos.y);
      if (queued !== "ok") {
        if (queued === "no-elixir") {
          emit("input", { kind: "invalid", cardId: selectedCard });
          hud.flashError("elixir");
          audio.notEnoughSparks();
        }
        return;
      }
      emit("input", { kind: "deploy", cardId: selectedCard });
      scene.dismissLaneCallout();
      flyCardToField(selectedCard, clientX, clientY);
      scene.deployFlash(pos.x, pos.y);
      selectCard(null);
      clearPreview();
      return;
    }
    const puzzle = livePuzzle();
    if (puzzle && !puzzle.allows(selectedCard)) {
      restingCardHint(selectedCard);
      selectCard(null);
      return;
    }
    if (deployCard(battle, side, selectedCard, pos.x, pos.y)) {
      puzzle?.notePlay(selectedCard); // the goal checker counts it (S39)
      const trailRun = liveTrail();
      if (trailRun && !trailRun.puzzle) trailRun.notePlay(selectedCard); // a trail battle's few-cards mark (S38)
      scene.dismissLaneCallout();
      if (mode() === "solo") {
        taping?.deploy(soloTick, "player", selectedCard, pos.x, pos.y);
        battleHelper?.childPlayed(soloTick); // the child is playing: the Helper steps back (S55)
      }
      emit("input", { kind: "deploy", cardId: selectedCard });
      flyCardToField(selectedCard, clientX, clientY);
      scene.deployFlash(pos.x, pos.y);
      selectCard(null);
      clearPreview();
      return;
    }
  }
  // Tell the player why the play was refused, each reason with its own
  // soft sound (never a buzzer): the Sparks bar pulses with a two-note
  // "not yet", a bad spot flashes red with a soft thud.
  if (verdict === "no-elixir" || verdict === "bad-spot") {
    emit("input", { kind: "invalid", cardId: selectedCard });
  }
  if (verdict === "no-elixir") {
    hud.flashError("elixir");
    audio.notEnoughSparks();
  } else if (verdict === "bad-spot") {
    // The answer is on the field, not in the hand: say why at the finger,
    // flash the region the words mean, and drop the ghost there and then.
    audio.cantPlaceHere();
    const why = badSpotReason(battle, side, selectedCard, pos.x, pos.y, localSeat());
    if (why) {
      scene.badSpotPulse(pos.x, pos.y);
      hud.dropHint(badSpotText(why), clientX, clientY);
      scene.zoneRefuse(why, pos.x, pos.y);
    }
    clearPreview();
    lastPointer = null;
  }
}

// Tap-to-place: release on the field deploys the selected card. The press
// already shows the map, the ghost and the pip under the finger.
scene.renderer.domElement.addEventListener("pointerdown", (ev) => {
  lastPointer = { x: ev.clientX, y: ev.clientY, type: ev.pointerType || "mouse" };
  safely(refreshPreview);
});
scene.renderer.domElement.addEventListener("pointerup", (ev) => {
  tryDeployAt(ev.clientX, ev.clientY);
});
// A click listener (a no-op) makes the board a tap target to the browser's
// touch adjustment, which otherwise pulls a fingertip tap on the board next
// to the chat bubble or King onto that button (on phones the board spans
// the screen's width, so they float over its near corners).
scene.renderer.domElement.addEventListener("click", () => {});

// Track the pointer everywhere (window-level so a drag started on a hand
// card previews immediately); the frame loop re-judges it once per frame.
window.addEventListener("pointermove", (ev) => {
  lastPointer = { x: ev.clientX, y: ev.clientY, type: ev.pointerType || "mouse" };
});
// A lifted finger or pen leaves nothing under it (runs after the field's own pointerup).
for (const type of ["pointerup", "pointercancel"] as const) {
  window.addEventListener(type, (ev) => {
    if (ev.pointerType !== "mouse") lastPointer = null;
  });
}
window.addEventListener("blur", () => {
  lastPointer = null;
});
// A mouse that leaves the page leaves nothing behind either: no ghost, disc,
// pip or thickened outline parked at the field's edge until it comes back.
document.addEventListener("pointerout", (ev) => {
  if (ev.relatedTarget === null) lastPointer = null;
});

// Right-click anywhere on the field cancels the selected card.
scene.renderer.domElement.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  selectCard(null);
  clearPreview();
});

window.addEventListener("keydown", (ev) => {
  // Typing in a form field (Studio name, room code…) is not a hotkey —
  // without this guard, a name containing "t" reloaded the whole page.
  const el = ev.target as HTMLElement | null;
  if (
    el &&
    (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)
  ) {
    return;
  }
  // A dialog or sheet already took this key (Esc closes it): leave it be.
  if (ev.defaultPrevented) return;
  // Dev only: "T" switches the edition (Arabic ⇄ normal) and reloads. Never
  // in a real build: it threw away the match a kid was playing.
  if (import.meta.env.DEV && (ev.key === "t" || ev.key === "T")) {
    if (!EDITION_CHOSEN) return;
    const cur = localStorage.getItem(ARENA_THEME_KEY) === "normal" ? "normal" : "arabic";
    localStorage.setItem(ARENA_THEME_KEY, cur === "arabic" ? "normal" : "arabic");
    location.reload();
    return;
  }
  // Battle keys only work with the battle on screen (not behind a menu).
  if (pickerRoot.classList.contains("show")) return;
  if (ev.key === "Escape") {
    // Esc drops the card in hand first; with nothing in hand it opens the menu.
    if (selectedCard) selectCard(null);
    else if (!battle.result) hud.toggleMenu();
    return;
  }
  if (battleMenuOpen()) return;
  const n = Number(ev.key);
  if (n >= 1 && n <= 4) selectCard(mySideState().hand.cards[n - 1]);
  if (ev.key === "q" || ev.key === "Q") triggerAbility();
});

const SIM_DT = 1 / 30;
let last = performance.now();
let acc = 0;

const impactFlashEl = document.getElementById("impact-flash");

function flashImpact(): void {
  if (!impactFlashEl) return;
  impactFlashEl.classList.remove("show");
  void impactFlashEl.offsetWidth;
  impactFlashEl.classList.add("show");
}

/** Settle a finished match (rewards, quests, streaks), then tell the hooks. */
function finishMatch(winner: Side | "draw"): void {
  clearMatchMarker(defaultKV()); // it ended on screen: nothing left to settle
  liveMatch.release();
  const online = onlineSession() !== null;
  const mySide = localSide();
  const settled = settleMatch(ctx, {
    winner,
    kind: battleKind,
    online,
    sandbox: countsForNobody(soloNow()),
    replaying,
    championBotMatch,
    activeChallenge,
    battle,
    mySide,
    cardsPlayed: battleCardsPlayed,
    forfeit: forfeited,
  });
  if (settled.recorded) battleCardsPlayed = 0;
  // Manners: a thumbs-up when you win, a friendly wave otherwise; never gloating.
  if (settled.ladder) {
    // An emote that fails must not keep the matchEnd hook (the result screen, rewards) from running.
    guardStep("the end emote", () =>
      botEmote({ type: "end", kidWon: winner === "player" ? true : winner === "enemy" ? false : null }, true),
    );
  }
  const mine = mySide === "player" ? battle.player : battle.enemy;
  const theirs = mySide === "player" ? battle.enemy : battle.player;
  emit("matchEnd", {
    // Friendlies have no BattleKind of their own; they count as ladder-style 1v1s.
    kind: online ? "ladder" : battleKind,
    winner,
    mySide,
    myCrowns: mine.crowns,
    theirCrowns: theirs.crowns,
    trophyDelta: settled.trophyDelta,
    online,
    battle,
    replay: replaying,
    sandbox: !online && countsForNobody(soloNow()),
  });
}

/**
 * What each battle event does on this device, step by step. The frame runs
 * every step on its own (match/battleEvents.ts), so one that throws never
 * stops the others, the next event, or the settle (finishMatch, once).
 */
const battleEventSteps: readonly EventStep[] = [
  (ev) => {
    // The clock ran out: "match over" sounds before the result jingle
    // (going into overtime has its own call, ui/banner.ts checkBanners).
    if (ev.type === "finish" && endedOnClock(battle)) audio.timeUp();
    audio.onEvent(ev);
  },
  (ev) => scene.onEvent(ev),
  (ev) => emit("battleEvent", { ev, mySide: localSide() }),
  (ev) => {
    // Our own plays only (a team game's teammate plays their own, S44).
    if ((ev.type === "deploy" || ev.type === "spell") && ev.side === localSide() && (ev.seat ?? 0) === localSeat()) {
      battleCardsPlayed++;
    }
  },
  (ev) => {
    // Team up (S44): where our teammate's card landed flashes, so a child sees who played it.
    if ((ev.type === "deploy" || ev.type === "spell") && ev.side === localSide() && (ev.seat ?? 0) !== localSeat()) {
      scene.deployFlash(ev.x, ev.y);
    }
  },
  (ev) => {
    // Watch again (S43): keep the battle just taped; a watched one that
    // ended away from its tape goes in the problem log (never on screen).
    if (ev.type !== "finish" || onlineSession()) return;
    const tape = taping;
    taping = null;
    if (tape) {
      const id = keepTape(tape.finish(battle, soloTick));
      if (id !== null) lastKept = { battle, id };
    }
    if (tapePlay && !tapePlay.matches(battle)) {
      problemLog.record("error", new Error(`a replay ended away from its tape (${tapePlay.refused} moves refused)`), "replay");
    }
  },
  (ev) => {
    if (ev.type === "death" && (ev.kind === "princess-tower" || ev.kind === "king-tower")) {
      flashImpact();
      flyCrown(ev.x, ev.y, ev.side);
    }
  },
  (ev) => {
    // The bot says wow when you take its tower, and never laughs when it takes yours.
    // The tower that ends the match gets only the end emote (finishMatch).
    if (ev.type === "crown" && mode() === "solo") {
      botEmote({ type: "crown", byKid: ev.winner === "player", matchOver: battle.result !== null });
    }
  },
];

/** Every battle settles exactly once (its "finish", or the frame's safety net). */
const settler = new MatchSettler(finishMatch);

// ---- Crash shield (src/app/shieldWire.ts): never a frozen battle ----------
// Every frame runs through the shield, which schedules the next one whatever
// throws; a glitch storm holds the battle behind a friendly "Oops!" overlay.
const crash = installCrashShield({
  kv: defaultKV(),
  onMenu: () => pickerRoot.classList.contains("show"),
  online: onlineSession,
  battleOver: () => battle.result !== null,
  leaveOnline,
  releaseLiveMatch: () => liveMatch.release(),
  dismissHud: () => hud.dismiss(),
  openHome,
  abandonBattle: () => settler.noContest(battle),
  context: () => ({
    screen: screenNow === "battle" ? `battle/${getPhase()}` : screenNow || "boot",
    // The level drawn now and how Auto chose it ("auto L4 low (remembered)").
    quality: graphicsLine(getPrefs().quality, scene.quality),
    edition: STORED_EDITION === "arabic" ? "golden-age" : STORED_EDITION === "normal" ? "classic" : "unset",
    online: onlineSession() !== null,
  }),
});

function frame(now: number): void {
  crash.shield.runFrame(() => frameBody(now), () => requestAnimationFrame(frame));
}

/** Run one part of the frame that must not stop the rest of it (the shield's guard). */
function guardStep(where: string, work: () => void): void {
  crash.shield.guard(where, work);
}

/** One frame of the game (frame() schedules the next one, whatever happens here). */
function frameBody(now: number): void {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;

  // Hit-stop drains on wall-clock time. Solo matches freeze presentation +
  // sim accrual for juice; online lockstep never stalls the sim clock.
  scene.hitStop.update(dt);
  const frozen = scene.hitStop.active && mode() === "solo";
  const presentDt = scene.hitStop.active ? Math.min(dt, 0.008) : dt;

  // The world holds its breath while the deck picker is open.
  if (pickerRoot.classList.contains("show")) {
    scene.sync(battle, 0); // towers etc. exist for the home diorama
    if (shouldRender(now)) scene.render(dt);
    emit("frame", { dt, presentDt, alpha: 1, phase: getPhase(), battle });
    return;
  }

  const online = onlineSession();
  // ?oops=1 (a grown-up's test): the next battle throws here a few times.
  crash.oops.tick(getPhase() === "playing" && !battle.result && (online !== null || !simHeld()), dt);
  let alpha = 1;
  if (!online && simHeld()) {
    // A feature (pause menu, tutorial…) holds the solo sim, countdown included.
  } else if (getPhase() === "countdown") {
    tickCountdown(dt, audio);
  } else if (!frozen) {
    if (online) {
      alpha = stepOnline(dt);
    } else {
      // Slower pace (S55): the same steps, run at SLOWER_PACE on the clock; a replay at its pill's speed.
      acc += dt * clockRate({ watching: replaying, watchSpeed: replaySpeed, slower: slowerPace, ended: battle.result !== null });
      const touch = battleHelper ? helperTouch() : FREE_HAND;
      while (acc >= SIM_DT) {
        // A show-me clip at its last step holds still (endClip).
        if (clipEnded) {
          acc = 0;
          break;
        }
        // Watching a tape (S43): its moves before the step.
        if (tapePlay) tapePlay.play(battle, soloTick, false);
        // Replay: re-issue the recorded player deploys at their exact ticks.
        else if (replaying) {
          while (
            playbackCursor < replayDeploys.length &&
            replayDeploys[playbackCursor].t === soloTick
          ) {
            const d = replayDeploys[playbackCursor++];
            deployCard(battle, "player", d.c, d.x, d.y);
          }
          while (abilityCursor < replayAbilityUses.length && replayAbilityUses[abilityCursor] === soloTick) {
            abilityCursor++;
            useAbility(battle, "player");
          }
        }
        // The Helper (S55): its move lands where the child's taps do, before the step.
        else if (battleHelper) helperStep(touch);
        tick(battle, SIM_DT);
        const trail = battleKind === "adventure" ? liveTrail() : null;
        // A tape's other moves (the computer's) after the step: the bot does not play.
        if (tapePlay) tapePlay.play(battle, soloTick, true);
        // Sandbox: the bot sleeps (towers still defend) — pure practice.
        // Challenges: the scripted waves ARE the opponent. A trail battle
        // (S38) always has its computer, except a puzzle.
        else if (computerMoves(soloNow())) {
          // Taped as it plays (S43): its move goes on the battle's tape.
          if (taping) taping.botStep(battle, "enemy", soloTick, () => tickBot(battle, bot, SIM_DT));
          else tickBot(battle, bot, SIM_DT);
        }
        soloTick++;
        if (trail && !trail.puzzle) trail.afterStep(); // its enemy waves
        const puzzle = battleKind === "challenge" || trail ? livePuzzle() : null;
        if (puzzle) {
          // An attack puzzle: its waves, then its goal (src/meta/goals.ts); a
          // verdict ends the battle. A try that missed counts toward the hint
          // (a trail puzzle's misses are the trail's own, counted at its end).
          if (puzzle.status.state === "playing" && puzzle.afterStep().state === "lost" && !trail) notePuzzleMiss(puzzle.puzzle.id);
        } else if (battleKind === "challenge" && activeChallenge && !battle.result) {
          applyWaves(battle, activeChallenge, waveCursor);
          const status = challengeStatus(battle, activeChallenge);
          if (status !== "playing") {
            battle.result = {
              winner: status === "won" ? "player" : "enemy",
              playerCrowns: battle.player.crowns,
              enemyCrowns: battle.enemy.crowns,
            };
            battle.events.push({ type: "finish", winner: battle.result.winner });
          }
        }
        if (tapePlay && watching?.clip && soloTick >= tapePlay.tape.end.steps) endClip();
        acc -= SIM_DT;
      }
    }
  }
  if (!online) alpha = Math.min(1, Math.max(0, acc / SIM_DT));
  botEmoteCooldown = Math.max(0, botEmoteCooldown - dt);
  // New battle object → fresh quest counters.
  if (questsBattleRef !== battle) {
    questsBattleRef = battle;
    battleCardsPlayed = 0;
    viewWarned = false;
  }
  // Each step of each event runs on its own, and the match always settles
  // (match/battleEvents.ts): one glitch in an effect never costs a result.
  playBattleEvents(battle, battleEventSteps, settler, guardStep);
  checkBanners(battle, audio);
  // Music tension follows the match: double elixir, then overtime.
  if (!battle.result) {
    audio.setIntensity(battle.overtime ? 2 : isDoubleElixir(battle) ? 1 : 0);
  }
  // Slower pace (S55): everything on the board moves at the same slower speed as the battle.
  const paced = slowerPace && !online && !battle.result && getPhase() === "playing" ? SLOWER_PACE : 1;
  const scaledDt = presentDt * presentTimeScale() * paced;
  scene.sync(battle, scaledDt, alpha);
  // The spot under a resting pointer is re-judged every frame (a tower falls,
  // elixir arrives), and the "lane opened" label follows the board. Both
  // share one read of the canvas rect (the pip's style writes come between).
  sharingCanvasRect = true;
  frameCanvasRect = null;
  if (selectedCard) safely(refreshPreview);
  safely(updateLanePill);
  sharingCanvasRect = false;
  frameCanvasRect = null;
  if (import.meta.env.DEV && !viewWarned && scene.viewpoint !== localSide()) {
    viewWarned = true;
    console.warn(`[placement] the board is drawn for '${scene.viewpoint}' but you play '${localSide()}' (dev viewpoint aid or staged view)`);
  }
  if (shouldRender(now)) scene.render(scaledDt);
  syncGfxAttr();
  hud.update(battle, localSide());
  // The Helper's next card, with its hand over it, about a second ahead (S55).
  const helperNext = battleHelper && !online && !battle.result && getPhase() === "playing" ? battleHelper.preview : null;
  helperHud.frame(helperNext, helperNext ? battleHelper!.previewProgress(soloTick) : 0);
  twistHud.frame(battle, screenNow === "battle" && getPhase() === "playing");
  emit("frame", { dt, presentDt, alpha, phase: getPhase(), battle });
}

/** The first frame, then the boot splash goes. */
function firstFrame(): void {
  requestAnimationFrame(frame);
  requestAnimationFrame(() => document.body.classList.add("booted")); // boot splash off after the first frame
}
// A first-time player's guided battle may still be loading (bootHold): the
// first frame waits for it, so the battle is set up before it is drawn, as
// before (if it cannot load, the frame comes all the same and its kind
// message shows over it).
if (bootHold) void bootHold.then(firstFrame);
else firstFrame();

// Dev-only hook for the lockstep determinism test (stripped from prod builds).
if (import.meta.env.DEV) {
  (window as unknown as { __cr: unknown }).__cr = {
    sum: () => stateChecksum(battle),
    tick: () => onlineSession()?.tick ?? 0,
    net: () => {
      const s = onlineSession();
      return s && { view: s.view(), side: s.side, rtt: s.rtt, agreed: s.agreedSyncs, reserved: s.reserved(), seat: s.seat, team: s.team, alone: s.playingAlone };
    },
    mode: () => mode(),
    entities: () => battle.entities.length,
    battle: () => battle,
    scene: () => scene,
    spawn: (side: "player" | "enemy", id: CardId, x: number, y: number) =>
      spawnUnits(battle, side, id, x, y).length,
    arenas: () => ARENAS.map((a) => a.id),
    phase: () => getPhase(),
    layout: () => ({ mode: document.documentElement.dataset.layout ?? null, framing: scene.framing }),
    /** The field's tiles 0..18 x 0..32 on screen (page px; either viewpoint). */
    fieldRect: () => fieldRect(),
    /** The sim's verdict for the local player dropping `cardId` at (x, y). */
    check: (cardId: CardId, x: number, y: number) => checkDeploy(battle, localSide(), cardId, x, y, localSeat()),
    /** Watch again (S43): taping now, the tape being watched (and whether it still matches), the last kept number. */
    tape: () => ({
      taping: taping !== null,
      watching: watching && { ...watching, matched: tapePlay ? tapePlay.matches(battle) : null, refused: tapePlay?.refused ?? 0, ended: clipEnded },
      kept: lastKept?.id ?? null,
      sum: stateChecksum(battle),
    }),
    /** The Helper and Slower pace (S55): on in this battle, its card shown now, its plays, the step. */
    helper: () => ({
      on: battleHelper !== null,
      slower: slowerPace,
      next: battleHelper?.preview ?? null,
      plays: battleHelper?.plays ?? 0,
      step: soloTick,
    }),
    /** Stage Ramadan or Eid ("ramadan", "eid", "none", "auto"; S50) and apply it now. */
    festive: (day: string) => {
      stageFestive(parseStaged(day));
      return refreshFestive(scene);
    },
  };
}

