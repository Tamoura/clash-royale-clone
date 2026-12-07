/**
 * Attack puzzles (S39): short battles that teach breaking in and taking
 * towers. Each one is DATA built only from what a challenge can set up
 * (src/game/challenges.ts): a fixed deck, enemy troop waves, the enemy
 * King's starting health, and since round 11's rules update (S44) how the
 * battle starts (src/game/setup.ts): enemy buildings standing (a fort to
 * break through), a side tower that starts damaged (finish it with a
 * spell), enemy troops that hold their spot (a defence that waits for you,
 * whenever you come), the child's own Sparks at the start. Nothing here
 * changes a battle rule. The goal is checked outside the battle by the
 * goal checker (src/meta/goals.ts), and main.ts runs a puzzle through
 * src/match/puzzleRun.ts, the same code the tests' scripted player runs.
 *
 * Words: [English, Arabic]. English shows in the Classic edition, Arabic in
 * the Golden Age, so the Arabic uses the Golden Age card names
 * (src/render/cardNames.ts) and the English the Classic ones. Each line is
 * eight words or fewer. Lines that name a card keep clear of adjectives that
 * would have to agree with it in Arabic.
 *
 * The ids are stored in 'cr-clone-puzzles' (meta/puzzleProgress.ts): never
 * change one. A puzzle changed by an update keeps its id, so a child who
 * solved it keeps it solved.
 */
import type { CardId } from "../game/cards";
import type { ChallengeWave } from "../game/challenges";
import type { BattleSetup } from "../game/setup";
import type { Goal } from "../meta/goals";

export type Words = readonly [en: string, ar: string];

export interface Puzzle {
  /** Stored in the save: never change one. */
  id: string;
  /** How hard, 1 (a gentle starter) to 3. */
  stars: 1 | 2 | 3;
  name: Words;
  /** One short line about the puzzle (the goal is its own chip). */
  blurb: Words;
  goal: Goal;
  /** The fixed deck: 8 different cards. Puzzles with card rules open with every allowed card in hand. */
  deck: readonly CardId[];
  /** Enemy troops that march out at set times (troops only). */
  waves?: readonly ChallengeWave[];
  /** The enemy King's starting health (a weakened King). */
  enemyKingHp?: number;
  /**
   * How the battle starts (src/game/setup.ts, round 11): enemy buildings
   * standing (a fort), a side tower that starts damaged, enemy troops that
   * hold their spot (guards), the child's own Sparks at the start.
   */
  setup?: BattleSetup;
  /** Show the battle clock. Off on every one-star puzzle; no puzzle counts down. */
  clock: boolean;
  /** Shown after two tries that missed. */
  hint: Words;
  /** Gold the first time it is solved. */
  goldReward: number;
}

const L = 3.5; // the left bridge's x
const R = 14.5; // the right bridge's x

export const PUZZLES: readonly Puzzle[] = [
  {
    id: "atk-first-crown",
    stars: 1,
    name: ["First Crown", "التاج الأول"],
    blurb: ["Big troop in front, shooters behind.", "جندي كبير في المقدمة، والرماة خلفه."],
    goal: { aim: { kind: "tower", lane: "left" } },
    deck: ["giant", "archers", "musketeer", "knight", "fireball", "arrows", "mini-pekka", "valkyrie"],
    waves: [{ at: 14, cardId: "archers", x: L, y: 8 }],
    clock: false,
    hint: ["Giant at the left bridge. Archers right behind him.", "فيل الحرب عند الجسر الأيسر. والرماة خلفه مباشرة."],
    goldReward: 30,
  },
  {
    id: "atk-four-cards",
    // Two: a near-random child wins it about one try in three (puzzles.test.ts).
    stars: 2,
    name: ["Four Cards", "أربع بطاقات"],
    blurb: ["Each card once. You choose the order!", "كل بطاقة مرة واحدة. أنت تختار الترتيب!"],
    goal: { aim: { kind: "tower", lane: "right" }, rules: { onlyCards: ["giant", "musketeer", "archers", "knight"], maxPlays: 4 } },
    deck: ["giant", "musketeer", "archers", "knight", "fireball", "arrows", "mini-pekka", "valkyrie"],
    waves: [{ at: 12, cardId: "knight", x: R, y: 9 }],
    clock: false,
    hint: ["Giant first, at the right bridge. Then the rest behind.", "فيل الحرب أولًا عند الجسر الأيمن. ثم البقية خلفه."],
    goldReward: 40,
  },
  {
    id: "atk-tired-king",
    stars: 1,
    name: ["The Tired King", "الملك المتعب"],
    blurb: ["The King has little health left.", "صحة الملك قليلة."],
    goal: { aim: { kind: "crowns", count: 3 } },
    deck: ["giant", "archers", "fireball", "arrows", "knight", "musketeer", "zap", "valkyrie"],
    waves: [
      { at: 14, cardId: "archers", x: L, y: 8 },
      { at: 14, cardId: "archers", x: R, y: 8 },
    ],
    enemyKingHp: 600,
    clock: false,
    hint: ["Take a side tower. Then keep going to the King!", "أسقط برجًا جانبيًا. ثم تابع نحو الملك!"],
    goldReward: 30,
  },
  {
    // Round 11: finish a tower that starts nearly down. Two spells do it at
    // once (the hint); troops do it too, a little later (one star forgives
    // a child who just plays cards). Round 11 review: its name and line said
    // "use spells", which the puzzle never needed, so they name the goal.
    id: "atk-last-spell",
    stars: 1,
    name: ["The Final Blow", "الضربة الأخيرة"],
    blurb: ["Their tower is almost down. Finish it!", "برجهم على وشك السقوط. أسقِطه!"],
    goal: { aim: { kind: "tower", lane: "right" } },
    deck: ["fireball", "arrows", "zap", "knight", "giant", "archers", "musketeer", "valkyrie"],
    setup: {
      enemy: {
        towerHp: { right: 300 },
        guards: [
          { cardId: "mini-pekka", x: R, y: 12 },
          { cardId: "musketeer", x: R - 1.5, y: 9 },
        ],
      },
    },
    clock: false,
    hint: ["Fireball on the tower. Then Arrows too.", "قذيفة النفط على البرج. ثم وابل السهام أيضًا."],
    goldReward: 30,
  },
  {
    id: "atk-three-cards",
    stars: 2,
    name: ["Just Three Cards", "ثلاث بطاقات فقط"],
    blurb: ["Full Sparks! Win with exactly these three cards.", "شراراتك ممتلئة! اربح بهذه البطاقات الثلاث فقط."],
    goal: { aim: { kind: "tower", lane: "left" }, rules: { onlyCards: ["giant", "musketeer", "fireball"], maxPlays: 3 } },
    deck: ["giant", "musketeer", "fireball", "knight", "archers", "arrows", "mini-pekka", "valkyrie"],
    // Round 11: their Archers wait by the tower and a Musketeer behind them
    // (guards), and your Sparks start full, so the Giant and the Musketeer
    // can go together. Round 11 review: with the Archers alone, any order
    // and no Fireball won; the Musketeer far enough back that a child who
    // watches the Giant before the Fireball still wins most tries.
    setup: {
      player: { sparks: 10 },
      enemy: {
        guards: [
          { cardId: "archers", x: L, y: 8.5 },
          { cardId: "musketeer", x: L, y: 5 },
        ],
      },
    },
    clock: false,
    hint: ["Giant, then Musketeer behind. Fireball the shooters by the tower.", "فيل الحرب، ثم حامل البندقية خلفه. قذيفة النفط على الرماة قرب البرج."],
    goldReward: 40,
  },
  {
    id: "atk-break-through",
    stars: 2,
    name: ["Break Through", "اخترق الصفوف"],
    blurb: ["A Bone Camp guards the left. Get past it!", "المعسكر يحرس اليسار. تجاوزه!"],
    goal: { aim: { kind: "tower", lane: "left" }, rules: { maxPlays: 5 } },
    deck: ["giant", "valkyrie", "arrows", "musketeer", "knight", "archers", "zap", "baby-dragon"],
    // Round 11: a real defence. The Bone Camp stands before their left
    // tower until it is broken, and keeps sending Skeletons.
    setup: {
      enemy: {
        buildings: [{ cardId: "tombstone", x: L + 1, y: 9.5, wears: false }],
      },
    },
    clock: false,
    hint: ["Valkyrie first: her spin clears them. Then the Giant.", "السيّافة أولًا: دورانها يزيح المشاة. ثم فيل الحرب."],
    goldReward: 40,
  },
  {
    id: "atk-both-towers",
    // One: a child who just plays cards wins it nearly every time.
    stars: 1,
    name: ["Both Towers", "البرجان"],
    blurb: ["Two lanes, two towers. Go for both!", "مساران وبرجان. اهجم على الاثنين!"],
    goal: { aim: { kind: "crowns", count: 2 } },
    deck: ["giant", "hog-rider", "musketeer", "archers", "knight", "fireball", "valkyrie", "arrows"],
    waves: [
      { at: 10, cardId: "knight", x: L, y: 9 },
      { at: 10, cardId: "knight", x: R, y: 9 },
    ],
    clock: false,
    hint: ["Giant on the left, Boar Rider on the right.", "فيل الحرب يسارًا، وراكب الجمل يمينًا."],
    goldReward: 30,
  },
  {
    id: "atk-six-cards",
    stars: 3,
    name: ["Six Cards, Three Crowns", "ست بطاقات وثلاثة تيجان"],
    blurb: ["Reach the King with just six cards.", "صِل إلى الملك بست بطاقات فقط."],
    goal: { aim: { kind: "crowns", count: 3 }, rules: { maxPlays: 6 } },
    deck: ["giant", "musketeer", "fireball", "archers", "hog-rider", "zap", "balloon", "valkyrie"],
    waves: [{ at: 14, cardId: "minions", x: L, y: 8 }],
    enemyKingHp: 1400,
    clock: false,
    hint: ["Giant and Musketeer on the left. Zap the Imps.", "فيل الحرب وحامل البندقية يسارًا. مسحوق الوميض على سرب الصقور."],
    goldReward: 50,
  },
  {
    id: "atk-defend-strike",
    stars: 3,
    name: ["Defend, Then Strike", "دافع ثم اهجم"],
    blurb: ["Stop their push, then take the right.", "أوقف هجومهم، ثم أسقط البرج الأيمن."],
    // Six cards: enough to stop them and take the right tower, too few to
    // push the left all the way to the King (a King counts as every tower).
    goal: { aim: { kind: "tower", lane: "right" }, rules: { keepTowers: true, maxPlays: 6 } },
    deck: ["mini-pekka", "musketeer", "knight", "giant", "archers", "fireball", "hog-rider", "valkyrie"],
    waves: [
      { at: 1, cardId: "giant", x: L, y: 14 },
      { at: 2, cardId: "musketeer", x: L, y: 14 },
      { at: 12, cardId: "knight", x: R, y: 9 },
    ],
    clock: false,
    hint: ["Little Steel Guard stops their Giant. Then attack right.", "المبارز يوقف فيل الحرب. ثم اهجم يمينًا."],
    goldReward: 50,
  },
  {
    // Round 11: break the fort. A Cannon that never wears down pulls your
    // big troops, and a Knight holds the bridge. Seven cards are enough.
    id: "atk-the-fort",
    stars: 3,
    name: ["The Fort", "الحصن"],
    // Round 11 review: with one Cannon, any child who played cards down the
    // right lane won; two Cannons, one each side of the lane, make the fort
    // matter (a Giant in front, a Fireball on a Cannon and the Knight).
    blurb: ["Two Cannons and a Knight guard the right.", "منجنيقان وفارس يحرسون اليمين."],
    goal: { aim: { kind: "tower", lane: "right" }, rules: { maxPlays: 7 } },
    deck: ["giant", "musketeer", "fireball", "valkyrie", "archers", "knight", "arrows", "hog-rider"],
    setup: {
      enemy: {
        buildings: [
          { cardId: "cannon", x: R - 1.5, y: 10.5, wears: false },
          { cardId: "cannon", x: R + 1.5, y: 10.5, wears: false },
        ],
        guards: [{ cardId: "knight", x: R, y: 12 }],
      },
    },
    clock: false,
    hint: ["Giant in front. Fireball a Cannon and the Knight.", "فيل الحرب في المقدمة. قذيفة النفط على منجنيق والفارس."],
    goldReward: 50,
  },
];

export function puzzleById(id: string): Puzzle | null {
  return PUZZLES.find((p) => p.id === id) ?? null;
}

/** The puzzles easiest first; ties keep their list order. */
export function puzzlesByStars(list: readonly Puzzle[] = PUZZLES): Puzzle[] {
  return list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.stars - b.p.stars || a.i - b.i)
    .map((x) => x.p);
}
