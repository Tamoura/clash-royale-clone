/**
 * Team up (S44): two friends (or a child and a grown-up) on one side against
 * the computer, in Play a friend. The battle itself is src/game/team.ts and
 * the lockstep src/net/session.ts; this file holds what the screens share:
 * the computer's levels and names, the words, and the two things this tablet
 * remembers (the level last chosen, and that the first-time guide was seen).
 *
 * Friends-only by room code, version 4 only (the relay keeps the level only
 * for version 4 rooms), only while a grown-up has friend games on, and never
 * with the Helper or Slower pace (a friend game is never helped).
 */
import type { BotProfile } from "../game/bot";
import { tr } from "../ui/i18n";
import { DIFF_BLURB, DIFF_NAMES, TIERS, tierProfile } from "./difficulty";

/** The level this player last chose for a team game (a battle setup choice: it travels in save codes). */
export const TEAM_LEVEL_KEY = "cr-clone-team-level";
/** This player has seen the first-time guide to team play (it travels in save codes). */
export const TEAM_GUIDE_KEY = "cr-clone-team-guide-seen";

/** The computer's levels, 0 Warm-up to 4 Tough: the ladder's own tiers. */
export const TEAM_LEVELS: readonly number[] = TIERS.map((_, i) => i);
/** A team game's first level: Friendly, gentle and forgiving. */
export const DEFAULT_TEAM_LEVEL = 1;

/** The computer's profile at a team game's level (it plays for two on top: src/game/team.ts). */
export function teamFoeProfile(level: number): BotProfile {
  return tierProfile(TIERS[Math.min(TIERS.length - 1, Math.max(0, Math.floor(level)))] ?? "rookie");
}

/** The level's name, as Battle setup says it: "Friendly" / «ودود». */
export function teamLevelName(level: number): string {
  const [en, ar] = DIFF_NAMES[TIERS[level] ?? "rookie"];
  return tr(en, ar);
}

/** The level's one line, as Battle setup says it. */
export function teamLevelBlurb(level: number): string {
  const [en, ar] = DIFF_BLURB[TIERS[level] ?? "rookie"];
  return tr(en, ar);
}

/** The computer's name in a team game: "Friendly Bot" / «روبوت ودود». Every computer's name says Bot. */
export function teamFoeName(level: number): string {
  const [en, ar] = DIFF_NAMES[TIERS[level] ?? "rookie"];
  return tr(`${en} Bot`, `روبوت ${ar}`);
}

/**
 * Every line Team up shows, [English, Arabic]. Eight words or fewer a
 * sentence (src/ui/wordsPerLine.test.ts). "Teammate" is «زميلك»: see the
 * Arabic checklist in notes/features/team-play.md.
 */
export const TEAM_WORDS = {
  // Play a friend: the two ways to play.
  playLabel: ["How do you want to play?", "كيف تريدان اللعب؟"],
  versus: ["Each other", "ضد بعضكما"],
  versusBlurb: ["Battle your friend.", "العب ضد صديقك."],
  team: ["Team up", "فريق واحد"],
  teamBlurb: ["You two against the computer.", "أنتما معًا ضد الكمبيوتر."],
  levelLabel: ["The computer's level", "مستوى الكمبيوتر"],
  levelLine: ["Choose it together.", "اختاراه معًا."],
  how: ["How we play together", "كيف نلعب معًا"],
  create: ["Create a team game", "أنشئ مباراة فريق"],
  waitMate: ["Waiting for teammate", "بانتظار زميلك"],
  mateFound: ["Teammate found", "وجدنا زميلك"],
  // The first-time guide: three short steps.
  guideTitle: ["Team up!", "فريق واحد!"],
  step1Title: ["Side by side", "جنبًا إلى جنب"],
  step1Line: ["You and your teammate guard the same towers.", "أنت وزميلك تحميان الأبراج نفسها."],
  step2Title: ["Your own cards", "بطاقاتك أنت"],
  step2Line: ["You each have your own cards and Sparks.", "لكل منكما بطاقاته وشراراته."],
  step3Title: ["The computer plays for two", "الكمبيوتر يلعب عن اثنين"],
  step3Line: ["It gets double Sparks, because you are two.", "يحصل على شرارات مضاعفة لأنكما اثنان."],
  next: ["Next", "التالي"],
  go: ["Let's go!", "هيا بنا!"],
  gotIt: ["Got it", "حسنًا"],
  // In the battle and after it.
  teammate: ["Teammate", "زميلك"],
  aloneLeft: ["Your teammate had to go. Keep going!", "اضطر زميلك إلى المغادرة. واصل اللعب!"],
  aloneLost: ["The connection dropped. Keep going on your own!", "انقطع الاتصال. واصل اللعب وحدك!"],
  aloneApart: ["Your two games got out of step. Keep going!", "لم تعد لعبتاكما متطابقتين. واصل اللعب!"],
  // Under each of the three: the computer plays for one from now on (it played for two).
  aloneSlower: ["The computer slows down too.", "والكمبيوتر يبطئ أيضًا."],
  wonTogether: ["You won together!", "فزتما معًا!"],
  lostTogether: ["Good try, team!", "محاولة جميلة يا فريق!"],
  drawTogether: ["A draw for the team.", "تعادل للفريق."],
  countsForBoth: ["The win counts for both of you.", "يُحتسب الفوز لكليكما."],
  playedAlone: ["You finished on your own.", "أنهيت المباراة وحدك."],
  newTeamGame: ["New team game", "مباراة فريق جديدة"],
  playAgain: ["Play again", "العب مجددًا"],
  wantsAgain: ["Your teammate wants to play again!", "زميلك يريد اللعب مجددًا!"],
  mateLeft: ["Your teammate left the game", "غادر زميلك المباراة"],
  mateLeftBefore: ["Your teammate left before the game started.", "غادر زميلك قبل بدء المباراة."],
  waiting: ["Waiting for your teammate…", "بانتظار زميلك…"],
  gettingReady: ["Your teammate is getting ready…", "زميلك يستعد…"],
  reconnecting: ["Your teammate is reconnecting…", "زميلك يعيد الاتصال…"],
  paused: ["Your teammate paused", "أوقف زميلك اللعبة مؤقتًا"],
  againToo: ["They need to tap Play again too.", "يجب أن يضغط زميلك «العب مجددًا» أيضًا."],
} as const satisfies Record<string, readonly [string, string]>;

/** One of Team up's lines in this edition. */
export function teamWord(k: keyof typeof TEAM_WORDS): string {
  return tr(...(TEAM_WORDS[k] as readonly [string, string]));
}

/**
 * The calm card when one friend plays on alone (why: they left, the
 * connection dropped, or the two games got out of step), and that the
 * computer now plays for one: "Your teammate had to go. Keep going! The
 * computer slows down too."
 */
export function teamAloneLine(why: "left" | "lost" | "desync" | "stalled"): string {
  const k = why === "lost" ? "aloneLost" : why === "desync" ? "aloneApart" : "aloneLeft";
  return `${teamWord(k)} ${teamWord("aloneSlower")}`;
}

/** "You and Brave Lion 12" / «أنت وأسد شجاع ١٢»: the team on the versus splash. */
export function youAnd(name: string): string {
  return tr(`You and ${name}`, `أنت و${name}`);
}

/** "With Brave Lion 12 against the Friendly Bot." / «مع … ضد روبوت ودود.» (the found card, the results). */
export function withAgainst(mate: string, level: number): string {
  const foe = teamFoeName(level);
  return tr(`With ${mate} against the ${foe}.`, `مع ${mate} ضد ${foe}.`);
}

// ---- What this tablet remembers ------------------------------------------------

/** The slice of Storage these need (tests pass their own). */
export interface TeamStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function pageStore(): TeamStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The level last chosen for a team game (Friendly the first time). */
export function savedTeamLevel(store: TeamStore | null = pageStore()): number {
  let raw: string | null = null;
  try {
    raw = store?.getItem(TEAM_LEVEL_KEY) ?? null;
  } catch {
    // storage blocked: the first level
  }
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && TEAM_LEVELS.includes(n) ? n : DEFAULT_TEAM_LEVEL;
}

export function saveTeamLevel(level: number, store: TeamStore | null = pageStore()): void {
  if (!TEAM_LEVELS.includes(level)) return;
  try {
    store?.setItem(TEAM_LEVEL_KEY, String(level));
  } catch {
    // storage blocked: it is chosen again next time
  }
}

/** Whether this player has seen the first-time guide (unreadable storage: seen, never nag). */
export function teamGuideSeen(store: TeamStore | null = pageStore()): boolean {
  try {
    return !store || store.getItem(TEAM_GUIDE_KEY) === "1";
  } catch {
    return true;
  }
}

export function markTeamGuideSeen(store: TeamStore | null = pageStore()): void {
  try {
    store?.setItem(TEAM_GUIDE_KEY, "1");
  } catch {
    // storage blocked: nothing to remember
  }
}
