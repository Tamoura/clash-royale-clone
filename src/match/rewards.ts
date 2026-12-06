/**
 * Match settlement: ladder trophies, gold and the win's gift (a loss pays
 * a small fixed reward), the first win bonus for challenges and the daily,
 * quests and achievements, and win/loss streaks.
 */
import type { Side } from "../game/arena";
import type { BattleState } from "../game/battle";
import type { Challenge } from "../game/challenges";
import { dateKey } from "../game/daily";
import { recordMatch as recordAchMatch, saveAchievements, saveSeason } from "../meta/achievements";
import { ARENAS, arenaIndexAt } from "../meta/arenas";
import { DAILY_BATTLE_GOLD } from "../meta/economy";
import { loadGifts, matchGift, saveGifts } from "../meta/gifts";
import { applyMatchResult as applyMetaMatchResult } from "../meta/progress";
import { markPuzzleSolved } from "../meta/puzzleProgress";
import { puzzleById } from "../content/puzzles";
import { settleTrail } from "./adventurePlay";
import { loadQuests, recordMatch as recordQuestMatch, saveQuests } from "../meta/quests";
import { cardDisplayName } from "../render/cardNames";
import type { AppCtx } from "../app/ctx";
import type { BattleKind } from "../app/hooks";
import { showBanner } from "../ui/banner";
import { fmtNum } from "../ui/i18n";
import { cardTileCanvas } from "../ui/screens/common";

// ---- Challenge / daily completion ------------------------------------------

const CHALLENGES_DONE_KEY = "cr-clone-challenges-done";
const DAILY_DONE_KEY = "cr-clone-daily-done";

export function challengesDone(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CHALLENGES_DONE_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

function markChallengeDone(id: string): void {
  const done = challengesDone();
  done.add(id);
  localStorage.setItem(CHALLENGES_DONE_KEY, JSON.stringify([...done]));
}

export function isDailyDone(): boolean {
  return localStorage.getItem(DAILY_DONE_KEY) === dateKey(new Date());
}

// ---- Win/loss streaks: open rubber-banding ------------------------------
// 3 straight losses quietly ease the next bot; 3 straight wins summon a
// crowned "Champion Bot" that thinks faster but pays bonus gold.
const STREAK_KEY = "cr-clone-streak";
let streak = { wins: 0, losses: 0 };
try {
  const raw = localStorage.getItem(STREAK_KEY);
  if (raw) streak = { wins: 0, losses: 0, ...JSON.parse(raw) };
} catch {
  // fresh streak
}
function saveStreak(): void {
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
  } catch {
    // storage unavailable
  }
}
export const CHAMPION_BONUS_GOLD = 40;

export const currentStreak = (): { wins: number; losses: number } => streak;

// ---- Rewards ---------------------------------------------------------------

/** A challenge's or a puzzle's first win: its gold, and the line that says so. */
function payFirstWin(ctx: AppCtx, gold: number): void {
  const { meta, hud, tr } = ctx;
  meta.profile = { ...meta.profile, gold: meta.profile.gold + gold };
  ctx.persistProfile();
  hud.setReward(tr(`First win bonus! +${fmtNum(gold)} 🪙`, `مكافأة أول فوز! +${fmtNum(gold)} 🪙`));
}

/** An Adventure Trail battle's first-win gold (S38), and the line that says so. */
function payTrailGold(ctx: AppCtx, gold: number): void {
  const { meta, hud, tr } = ctx;
  meta.profile = { ...meta.profile, gold: meta.profile.gold + gold };
  ctx.persistProfile();
  hud.setReward(tr(`First win! +${fmtNum(gold)} gold`, `أول فوز! +${fmtNum(gold)} ذهب`));
}

/** First-time gold for beating a challenge / the daily (never trophies). */
export function applySpecialReward(ctx: AppCtx, battleKind: BattleKind, activeChallenge: Challenge | null): void {
  const { meta, hud, tr } = ctx;
  if (battleKind === "challenge" && activeChallenge && puzzleById(activeChallenge.id)) {
    // An attack puzzle (S39): its own progress key; the first solve pays its gold.
    if (!markPuzzleSolved(activeChallenge.id)) return;
    payFirstWin(ctx, activeChallenge.goldReward);
  } else if (battleKind === "challenge" && activeChallenge) {
    if (challengesDone().has(activeChallenge.id)) return;
    markChallengeDone(activeChallenge.id);
    payFirstWin(ctx, activeChallenge.goldReward);
  } else if (battleKind === "daily") {
    if (isDailyDone()) return;
    localStorage.setItem(DAILY_DONE_KEY, dateKey(new Date()));
    meta.profile = { ...meta.profile, gold: meta.profile.gold + DAILY_BATTLE_GOLD };
    ctx.persistProfile();
    hud.setReward(
      tr(`Daily complete! +${fmtNum(DAILY_BATTLE_GOLD)} 🪙`, `أنجزت التحدي اليومي! +${fmtNum(DAILY_BATTLE_GOLD)} 🪙`),
    );
  }
}

/**
 * Ladder result: trophies, gold, the win's gift (on the shelf, its contents
 * decided now; the result screen offers to open it) or a loss's fixed
 * reward, and the season best. Returns the trophy delta. `played` false (a
 * forfeit, or a match left by a reload): no Good try bonus (gifts.ts matchGift).
 */
export function applyMatchResult(ctx: AppCtx, winner: "player" | "enemy" | "draw", played = true): number {
  const { meta, hud, tr } = ctx;
  const arenaBefore = arenaIndexAt(meta.profile.trophies);
  const { profile: next, summary } = applyMetaMatchResult(
    { ...meta.profile, deck: meta.playerDeck, levels: meta.cardLevels },
    winner,
  );
  const arenaAfter = arenaIndexAt(next.trophies);
  if (arenaAfter > arenaBefore) {
    window.setTimeout(() => showArenaUp(ctx, ARENAS[arenaAfter]), 900);
  }
  // The gift is decided with this match's trophies counted: a win that
  // opens a new arena can already bring that arena's first card.
  const earned = matchGift(
    loadGifts(),
    winner === "player",
    dateKey(new Date()),
    { trophies: next.trophies, owned: meta.profile.owned, deck: meta.playerDeck },
    played,
  );
  if (earned.gift) saveGifts(earned.state);
  meta.profile = { ...next, gold: next.gold + earned.bonusGold };
  meta.cardLevels = meta.profile.levels;
  meta.playerDeck = meta.profile.deck;
  ctx.persistProfile();
  hud.setRewardGift(earned.gift, earned.bonusGold);
  meta.season = { ...meta.season, best: Math.max(meta.season.best, meta.profile.trophies) };
  saveSeason(meta.season);
  meta.achievements = {
    ...meta.achievements,
    counters: {
      ...meta.achievements.counters,
      bestTrophies: Math.max(meta.achievements.counters.bestTrophies, meta.profile.trophies),
    },
  };
  saveAchievements(meta.achievements);
  // The gift shows as its own row on the result screen.
  const d = summary.trophiesDelta;
  hud.setReward(
    [
      d === 0 ? tr("🏆 unchanged", "🏆 بلا تغيير") : `${d > 0 ? "+" : ""}${d} 🏆`,
      `+${summary.goldDelta} 🪙`,
    ].join(" · "),
  );
  return d;
}

/** Full-screen "NEW ARENA" celebration with the newly findable cards. */
function showArenaUp(ctx: AppCtx, arena: (typeof ARENAS)[number]): void {
  const { tr } = ctx;
  document.getElementById("arena-up")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "arena-up";
  const inner = document.createElement("div");
  inner.className = "arena-up-card";
  const crown = document.createElement("div");
  crown.className = "arena-up-crown";
  crown.textContent = "🏟️";
  inner.appendChild(crown);
  const title = document.createElement("h2");
  title.textContent = tr("NEW ARENA!", "ساحة جديدة!");
  inner.appendChild(title);
  const name = document.createElement("div");
  name.className = "arena-up-name";
  name.textContent = tr(arena.name, arena.ar);
  inner.appendChild(name);
  if (arena.unlocks.length > 0) {
    const label = document.createElement("div");
    label.className = "arena-up-label";
    label.textContent = tr("New cards can come in your gifts:", "بطاقات جديدة قد تأتي في هداياك:");
    inner.appendChild(label);
    const row = document.createElement("div");
    row.className = "arena-up-cards";
    for (const id of arena.unlocks.slice(0, 4)) {
      const cell = document.createElement("div");
      cell.className = "arena-up-cardcell";
      cell.appendChild(cardTileCanvas(id, true));
      const n = document.createElement("span");
      n.textContent = cardDisplayName(id);
      cell.appendChild(n);
      row.appendChild(cell);
    }
    inner.appendChild(row);
  }
  const hint = document.createElement("div");
  hint.className = "arena-up-hint";
  hint.textContent = tr("Tap to continue", "اضغط للمتابعة");
  inner.appendChild(hint);
  wrap.appendChild(inner);
  wrap.addEventListener("pointerdown", () => wrap.remove());
  document.body.appendChild(wrap);
  ctx.sound.sting();
}

// ---- Settlement ------------------------------------------------------------

export interface SettleInput {
  winner: Side | "draw";
  kind: BattleKind;
  online: boolean;
  sandbox: boolean;
  replaying: boolean;
  championBotMatch: boolean;
  activeChallenge: Challenge | null;
  battle: BattleState;
  mySide: Side;
  /** Cards the local player put down this match (quest progress). */
  cardsPlayed: number;
  /** Given up from the battle menu: a loss with no Good try bonus. */
  forfeit?: boolean;
}

export interface Settlement {
  /** The match was folded into quests/achievements (reset the play counter). */
  recorded: boolean;
  /** A real ladder match: trophies moved. */
  ladder: boolean;
  trophyDelta: number;
}

/** Everything a finished match pays out; runs once per "finish" event. */
export function settleMatch(ctx: AppCtx, m: SettleInput): Settlement {
  const { meta } = ctx;
  const solo = !m.online;
  const mine = m.mySide === "player" ? m.battle.player : m.battle.enemy;
  let recorded = false;
  // The sandbox flag reflects the saved solo mode; it never applies online.
  const practice = solo && m.sandbox;
  if (!practice && !m.replaying) {
    // Fold the match into today's quests and achievements: any real battle
    // counts, online friendlies included (they never move trophies below).
    const today = dateKey(new Date());
    if (meta.quests.date !== today) meta.quests = loadQuests(today);
    meta.quests = recordQuestMatch(meta.quests, {
      won: m.winner === m.mySide,
      cardsPlayed: m.cardsPlayed,
      damage: mine.stats.damageDealt,
    });
    saveQuests(meta.quests);
    meta.achievements = recordAchMatch(meta.achievements, {
      won: m.winner === m.mySide,
      crowns: mine.crowns,
      cardsPlayed: m.cardsPlayed,
      damage: mine.stats.damageDealt,
      durationSec: m.battle.time,
      deckHadChampion: solo && meta.playerDeck.includes("champion"),
      trophiesAfter: meta.profile.trophies,
    });
    saveAchievements(meta.achievements);
    recorded = true;
  }
  // Only ladder matches move trophies/levels/gifts — online friendlies,
  // sandbox, and the special modes can't farm the ladder.
  const ladder = solo && m.kind === "ladder" && !m.sandbox && !m.replaying;
  let trophyDelta = 0;
  if (ladder) {
    trophyDelta = applyMatchResult(ctx, m.winner, !m.forfeit);
    if (m.winner === "player") {
      streak = { wins: streak.wins + 1, losses: 0 };
      if (m.championBotMatch) {
        meta.profile = { ...meta.profile, gold: meta.profile.gold + CHAMPION_BONUS_GOLD };
        ctx.persistProfile();
        showBanner(ctx.tr(`Champion beaten! +${CHAMPION_BONUS_GOLD} 🪙`, `هزمت البطل! +${fmtNum(CHAMPION_BONUS_GOLD)} 🪙`));
        streak = { wins: 0, losses: 0 }; // the gauntlet resets after the boss
      }
    } else if (m.winner === "enemy") {
      streak = { wins: 0, losses: streak.losses + 1 };
    }
    saveStreak();
  } else if (solo && m.kind === "adventure" && !m.replaying && !m.sandbox) {
    // The Adventure Trail (S38): a win opens the next battle and pays its
    // first-win gold; a miss is counted (two offer a gentler try).
    settleTrail(m.battle, (gold) => payTrailGold(ctx, gold));
  } else if (solo && m.winner === "player" && !m.replaying && !m.sandbox) {
    // A battle that counts for nobody (Sandbox, a Family turn, Teach a grown-up) pays no bonus.
    applySpecialReward(ctx, m.kind, m.activeChallenge);
  }
  return { recorded, ladder, trophyDelta };
}
