/**
 * The show-me clips (S43): five short battles of our own, one in each of
 * the first five arenas, each showing one card or a pair at work. Each is
 * a real battle of the game's own: the side below plays a few planned
 * moves (the cards being shown), and the side above is the normal
 * computer opponent or a few planned moves of its own (so a defence clip
 * has something to stop).
 *
 * The clips the game plays (clips.json) store BOTH sides' moves, so a
 * change to the computer opponent cannot change them. They are rebuilt by
 * `npm run clips` (tools/build-clips.ts, src/content/clipMaker.ts) from
 * these specs; clips.test.ts fails when the battle rules or a spec changed
 * and they need rebuilding.
 *
 * Words: the English names are the Classic edition's; the Arabic is only
 * ever shown in the Golden Age, so it uses the Golden names, and every
 * word that agrees with a card's name is listed in `agrees` with the
 * gender it takes (checked against render/cardGender.ts).
 */
import type { CardId } from "../game/cards";
import type { ArGender } from "../render/cardGender";
import type { Tier } from "../match/difficulty";

/** A planned move: [second, card, x, y]. */
export type PlannedMove = readonly [number, CardId, number, number];

export interface ClipSpec {
  id: string;
  /** The arena it is set in (one clip per arena). */
  arena: string;
  /** The cards it shows, in the bottom side's deck. */
  shows: readonly CardId[];
  /** The cards in its picture on the Watch screen, when more than `shows` (what they meet). */
  pictured?: readonly CardId[];
  title: readonly [string, string];
  line: readonly [string, string];
  /** Each Arabic word in title and line that agrees with a card's name: [card, word, the gender it was written for]. */
  agrees: readonly (readonly [CardId, string, ArGender])[];
  /** The bottom side: its deck and its planned moves. */
  deck: readonly CardId[];
  moves: readonly PlannedMove[];
  /** The top side: the computer opponent (searched from `seed`) or planned moves. */
  foe: { deck: readonly CardId[]; tier?: Tier; seed?: number; moves?: readonly PlannedMove[] };
  /** How long it runs, in seconds. */
  seconds: number;
  /** What the clip must show to be kept (clipMaker checks it). */
  proof: "tower-hit" | "defended" | "swarm-cleared";
}

const L = 3.5;
const R = 14.5;

export const CLIP_SPECS: readonly ClipSpec[] = [
  {
    id: "giant-archers",
    arena: "training-camp",
    shows: ["giant", "archers"],
    title: ["Giant and Archers, a team", "فيل الحرب والرماة: فريق واحد"],
    line: [
      "The Giant walks in front. The Archers shoot from behind.",
      "فيل الحرب يمشي في الأمام، والرماة خلفه يرمون.",
    ],
    agrees: [
      ["giant", "يمشي", "m"],
      ["giant", "خلفه", "m"],
      ["archers", "يرمون", "mp"],
    ],
    deck: ["giant", "archers", "knight", "musketeer", "fireball", "arrows", "mini-pekka", "baby-dragon"],
    moves: [
      [0.5, "giant", R, 23],
      [9.5, "archers", R, 22.5],
    ],
    foe: { deck: ["knight", "musketeer", "mini-pekka", "arrows", "fireball", "baby-dragon", "archers", "giant"], tier: "rookie", seed: 101 },
    seconds: 34,
    proof: "tower-hit",
  },
  {
    id: "cannon-pull",
    arena: "goblin-stadium",
    shows: ["cannon"],
    // The small dark cannon alone was hard to make out: the Giant it pulls stands beside it.
    pictured: ["cannon", "giant"],
    title: ["The Cannon pulls the Giant", "المنجنيق يشغل فيل الحرب"],
    line: [
      "Put the Cannon in the middle. The Giant walks to it, not your tower.",
      "ضع المنجنيق في الوسط. يذهب إليه فيل الحرب ويترك برجك.",
    ],
    agrees: [
      ["cannon", "يشغل", "m"],
      ["cannon", "إليه", "m"],
      ["giant", "يذهب", "m"],
      ["giant", "يترك", "m"],
    ],
    deck: ["cannon", "knight", "archers", "giant", "fireball", "arrows", "skeletons", "zap"],
    moves: [
      [9, "cannon", 9, 21.5],
      [12, "knight", 8, 22],
    ],
    foe: { deck: ["giant", "knight", "archers", "musketeer", "arrows", "fireball", "skeletons", "zap"], moves: [[1, "giant", R, 9]] },
    seconds: 30,
    proof: "defended",
  },
  {
    id: "valkyrie-spin",
    arena: "bone-pit",
    shows: ["valkyrie"],
    title: ["The Valkyrie's spin", "دورة السيّافة"],
    line: [
      "Her spin hits every enemy around her.",
      "ضربتها الدائرية تصيب كل الأعداء حولها معًا.",
    ],
    agrees: [
      ["valkyrie", "ضربتها", "f"],
      ["valkyrie", "حولها", "f"],
    ],
    deck: ["valkyrie", "knight", "archers", "giant", "fireball", "arrows", "tombstone", "bats"],
    moves: [[7.5, "valkyrie", L, 22]],
    foe: {
      deck: ["skeletons", "knight", "archers", "bats", "arrows", "fireball", "giant", "musketeer"],
      moves: [
        [1, "knight", L, 10],
        [2, "skeletons", L, 8.5],
      ],
    },
    seconds: 24,
    proof: "swarm-cleared",
  },
  {
    id: "hog-towers",
    arena: "barbarian-bowl",
    shows: ["hog-rider"],
    title: ["The Boar Rider runs for towers", "راكب الجمل يقصد الأبراج"],
    line: [
      "He jumps the river. Then he heads for a tower.",
      "يقفز فوق النهر ويتجه مباشرة إلى البرج.",
    ],
    agrees: [
      ["hog-rider", "يقصد", "m"],
      ["hog-rider", "يقفز", "m"],
      ["hog-rider", "يتجه", "m"],
    ],
    deck: ["hog-rider", "knight", "archers", "giant", "fireball", "arrows", "wizard", "zap"],
    moves: [[1.5, "hog-rider", L, 18.5]],
    foe: { deck: ["knight", "musketeer", "archers", "arrows", "fireball", "giant", "wizard", "skeletons"], tier: "practice", seed: 401 },
    seconds: 16,
    proof: "tower-hit",
  },
  {
    id: "arrows-swarm",
    arena: "pekka-playhouse",
    shows: ["arrows"],
    title: ["Arrows stop a swarm", "وابل السهام يوقف السرب"],
    line: [
      "Many small flyers? One volley of Arrows clears them all.",
      "طيور صغيرة كثيرة؟ وابل واحد من السهام يكفي لها كلها.",
    ],
    agrees: [["arrows", "يوقف", "m"], ["arrows", "يكفي", "m"]],
    deck: ["arrows", "knight", "archers", "giant", "fireball", "musketeer", "prince", "minions"],
    moves: [[6.2, "arrows", R, 19.5]],
    foe: {
      deck: ["minions", "knight", "archers", "giant", "arrows", "fireball", "musketeer", "prince"],
      moves: [[1, "minions", R, 10]],
    },
    seconds: 14,
    proof: "swarm-cleared",
  },
];
