/**
 * AppCtx: what main.ts hands every screen and match module. Screens call
 * ctx.* (start a match, open another screen) instead of importing each
 * other, so each screen module stays independently owned.
 */
import type { SoundEngine } from "../audio/sound";
import type { BattleState, CardLevels } from "../game/battle";
import type { AbilityId } from "../game/abilities";
import type { CardId } from "../game/cards";
import type { Challenge } from "../game/challenges";
import type { Puzzle } from "../content/puzzles";
import type { TrailBattle } from "../content/adventure";
import type { TrailVariant } from "../match/adventureRun";
import type { TapeAge } from "../match/tape";
import type { BannerFoe } from "../content/bannerFoes";
import type { TowerTroopId } from "../game/towers";
import type { GameMode as GameVariant } from "../launcher/mode";
import type { AchievementState, SeasonState } from "../meta/achievements";
import type { PlayerProfile } from "../meta/progress";
import type { QuestState } from "../meta/quests";
import type { Hud } from "../render3d/hud";
import type { Battle3D } from "../render3d/scene3d";
import type { GameMode } from "../match/modes";
import type { PartyPlay } from "../match/party";
import type { TurnPlan } from "../match/familyTurns";

/** The player's saved progress and loadout; screens mutate it in place. */
export interface MetaState {
  profile: PlayerProfile;
  playerDeck: CardId[];
  cardLevels: CardLevels;
  quests: QuestState;
  achievements: AchievementState;
  season: SeasonState;
  /** Bot difficulty key (see match/difficulty.ts). */
  difficulty: string;
  gameMode: GameMode;
  towerTroop: TowerTroopId;
  abilityChoice: AbilityId;
}

export interface DeckPickerOpts {
  mode: "battle" | "deck";
  /**
   * A shared deck the child agreed to use (a deck link's sheet, S21): loaded
   * into the active deck slot as Enter code does, with locked cards kept as
   * ghosts in their spots.
   */
  load?: CardId[];
  /** Where Back and Save go (Home when not given): the Adventure Trail's Change deck comes back to the trail. */
  back?: () => void;
}

/** The online lobby is Play a friend only: no Quick match, no strangers. */
export interface LobbyOpts {
  /** Prefill the join code (and join it). */
  code?: string;
}

/** One battle of a Four Banners run (S41): the banner's deck against its bot. */
export interface BannerBattle {
  /** The run it belongs to, and which banner it plants (meta/fourBanners.ts). */
  runId: number;
  index: number;
  deck: CardId[];
  foe: BannerFoe;
}

export interface AppCtx {
  // ---- Match start paths
  startLadder(): void;
  /**
   * A party battle (match/party.ts): a bot battle in one mode, or with the
   * Mixed-up deck, for this battle and its Play again only; the saved
   * Battle setup stays as it is.
   */
  startParty(play: PartyPlay): void;
  startDaily(): void;
  startDraft(mine: CardId[], bot: CardId[]): void;
  /**
   * A challenge. `guest`: a battle that counts for nobody (Teach a
   * grown-up's guided battle, S42): settled like Sandbox, never taped.
   */
  startChallenge(ch: Challenge, opts?: { guest?: boolean }): void;
  /** An attack puzzle (S39): a goal to reach, free to try again. */
  startPuzzle(p: Puzzle): void;
  /** An Adventure Trail battle (S38) in one of its versions: free to try again. */
  startAdventure(b: TrailBattle, variant: TrailVariant): void;
  startReplay(): void;
  /**
   * A warm-up match (the Welcome back sheet, S37): the saved deck against
   * the gentlest bot (Warm-up), level cards, no trophies and no gift.
   */
  startWarmUp(): void;
  /** A Four Banners battle (S41): the banner's deck against its bot, no card levels, no trophies. */
  startBanners(b: BannerBattle): void;
  /**
   * Watch again (S43): watch kept battle `id` (meta/replays.ts) at normal
   * or double speed; a battle that is gone or from other rules opens the
   * Watch screen instead.
   */
  watchTape(id: number, speed?: 1 | 2): void;
  /** Watch show-me clip `id` (src/content/clips.ts). */
  watchClip(id: string): void;
  /**
   * A Family turn (S42): the round's battle against the normal bot at the
   * member's level; it counts for nobody (settled like Sandbox).
   */
  startFamilyTurn(plan: TurnPlan, foeName: string): void;

  // ---- Screens
  openHome(): void;
  openDeckPicker(opts?: DeckPickerOpts): void;
  openCollection(): void;
  openChests(): void;
  openChallenges(): void;
  /** The Adventure Trail (S38). */
  openAdventure(): void;
  openDraft(): void;
  openStudio(): void;
  openLobby(opts?: LobbyOpts): void;
  /** The Four Banners screen (S41). */
  openBanners(): void;
  /** The Watch screen: your kept battles and the show-me clips (S43). */
  openWatch(): void;
  /** Family turns (S42): the round's next step, or a new round. */
  openFamily(): void;

  // ---- Services
  scene: Battle3D;
  sound: SoundEngine;
  hud: Hud;
  tr: (en: string, ar: string) => string;

  // ---- Shared shell state
  meta: MetaState;
  /** Save meta.profile (with the current deck + levels) and refresh flair. */
  persistProfile(): void;
  /** The chosen edition; null until the player picks one. */
  variant: GameVariant | null;
  /** The full-screen picker element every menu screen renders into. */
  pickerRoot: HTMLElement;
  stage: HTMLElement;
  /** Show the picker (already built) as screen `id`; emits the screen hook. */
  showPicker(id: string): void;
  /** Hide the picker and restore the in-battle HUD. */
  closeDeckPicker(): void;
  /** The trophy-road arena the next battle is staged in. */
  battleArenaId(): string;
  /** A random bot deck from the cards unlocked at the player's arena. */
  botDeck(): CardId[];
  /** The older single tape of the last trophy battle exists (the Watch screen lists it). */
  hasReplay(): boolean;
  /**
   * That older tape's age (match/tape.ts tapeAge), or null when there is
   * none: an "older" one is labelled Older version and never played (it
   * would re-run today's computer and show a different battle).
   */
  legacyReplayAge(): TapeAge | null;

  // ---- Match wiring for start paths that live outside main.ts
  setBattle(battle: BattleState): void;
  selectCard(id: CardId | null): void;
  hideSandboxReset(): void;
}
