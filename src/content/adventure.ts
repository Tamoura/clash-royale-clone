/**
 * The Adventure Trail (S38): thirty solo battles in six parts, across the
 * arena looks, each part ending at a Gatekeeper. Every battle is DATA built
 * only from settings the game already has:
 *
 * - the computer's deck and level (a bot profile between the Warm-up and
 *   Fair tiers, match/adventureRun.ts levelProfile),
 * - the game mode (Triple or Mega Sparks, or a Mirror Match where both
 *   sides play the same deck),
 * - the computer's tower troop and King's ability,
 * - enemy troops that march out at set times (the challenges' waves),
 * - a weaker enemy King (the challenges' enemyKingHp),
 * - how the battle starts (round 11, src/game/setup.ts): a fort of their
 *   buildings already standing, troops that hold their spot, or fewer
 *   Sparks for them ("they start with less"),
 * - or a puzzle: a fixed deck and a goal from the puzzles' goal model
 *   (meta/goals.ts), with no computer player.
 *
 * Nothing here changes a battle rule: every setting is one the battle
 * rules already offer.
 *
 * Words: [English, Arabic]. English shows in the Classic edition, Arabic in
 * the Golden Age, so the two may tell the same battle in each edition's own
 * world; the Arabic uses the Golden Age card names (render/cardNames.ts).
 * Each line is eight words or fewer, and no Arabic line pairs an adjective
 * with a card's name (an adjective would have to follow that name's
 * gender): lines say what the battle does, not what a card is like.
 *
 * Any win opens the next battle. Extra goals earn small banner marks, never
 * stars, and nothing waits on a count of them. Each battle has a harder
 * version once it is won, and a gentler try after two tries that missed.
 *
 * The ids are stored in 'cr-clone-adventure' (meta/adventureProgress.ts):
 * never change one.
 */
import type { AbilityId } from "../game/abilities";
import { CARDS, type CardId } from "../game/cards";
import type { ChallengeWave } from "../game/challenges";
import type { BattleSetup } from "../game/setup";
import type { TowerTroopId } from "../game/towers";
import type { Goal, GoalRules } from "../meta/goals";
import type { IconName } from "../ui/icons";

export type Words = readonly [en: string, ar: string];

/** What makes a battle different: its picture on the trail. */
export type Twist = "king" | "deck" | "puzzle" | "waves" | "mode" | "towers" | "mirror" | "ability" | "gate" | "fort" | "less";

export const TWIST_ICON: Readonly<Record<Twist, IconName>> = {
  king: "crown",
  deck: "cards",
  puzzle: "puzzle",
  waves: "wave",
  mode: "bolt",
  towers: "tower",
  mirror: "shuffle",
  ability: "burst",
  gate: "flag",
  // Round 11: a fort to break (a hammer), and they start with less (a slow turtle by their Sparks).
  fort: "hammer",
  less: "turtle",
};

/**
 * An extra goal: met at the end of a won battle, it earns a banner mark.
 * - towers: all three of your towers still stand;
 * - crowns: three crowns (the King fell);
 * - cards: won with this many cards or fewer (puzzles).
 */
export type ExtraGoal = { kind: "towers" } | { kind: "crowns" } | { kind: "cards"; max: number };

/** A banner mark: an extra goal met, or the harder version won. Stored: never rename. */
export type MarkId = "towers" | "crowns" | "cards" | "hard";

/** The computer player of a battle. */
export interface TrailFoe {
  deck: readonly CardId[];
  /**
   * How well it plays: 0 the Warm-up bot, 1 Friendly, 2 Steady, 3 Fair (the
   * ladder's tiers); a fraction sits between two of them.
   */
  level: number;
  /** Its towers' defender (default the Princess, as every child starts with). */
  towerTroop?: TowerTroopId;
  /** Its King's ability (default Royal Rally, as every child starts with). */
  ability?: AbilityId;
  /**
   * Its theme cards (S44, round 11): a themed computer (the flyers of Sky
   * Show, the builders of Builders' Yard) leads its pushes with one of
   * these when it can (src/game/bot.ts leadWith). Troops and buildings of
   * its own deck only (adventureTrail.test.ts checks).
   */
  leadWith?: readonly CardId[];
}

/** A puzzle battle: a fixed deck and a goal, and no computer player. */
export interface TrailPuzzle {
  goal: Goal;
  /** 8 different cards; a card rule's cards are all in the opening hand. */
  deck: readonly CardId[];
  /** Shown on the start card of a gentler try (after two tries that missed). */
  hint: Words;
}

/** What the harder version changes (shown once the battle is won). */
export interface HardVersion {
  /** The computer's level instead. */
  level?: number;
  /** The enemy King's health instead (null: a full King). */
  enemyKingHp?: number | null;
  /** A puzzle's extra rule (keep your towers, fewer cards). */
  rules?: GoalRules;
  /** How the battle starts instead (null: the ordinary start, as a battle without a setup has). */
  setup?: BattleSetup | null;
}

export interface TrailBattle {
  /** Stored in the save: never change one. */
  id: string;
  /** 0 to 5: which part of the trail. */
  chapter: number;
  /** The arena look it is played in (meta/arenas.ts ids). */
  arena: string;
  twist: Twist;
  name: Words;
  /** One short line: the twist, said plainly. */
  blurb: Words;
  /** The computer player (every battle but a puzzle). */
  foe?: TrailFoe;
  puzzle?: TrailPuzzle;
  /** Sparks fill this many times as fast (Triple 3, Mega 7). */
  elixirRate?: number;
  /** A Mirror Match: you play the computer's deck too. */
  mirror?: boolean;
  /** Enemy troops that march out at set times (troops only). */
  waves?: readonly ChallengeWave[];
  /** The enemy King starts with this much health. */
  enemyKingHp?: number;
  /**
   * How the battle starts (src/game/setup.ts): their fort standing (a
   * "fort" battle), troops holding their spot (a puzzle's defence), or
   * their Sparks lower ("they start with less"). Read with the twist on the
   * start card, so it is never hidden.
   */
  setup?: BattleSetup;
  extras: readonly ExtraGoal[];
  hard: HardVersion;
  /** Gold the first time it is won. */
  gold: number;
  /** A Gatekeeper's battle: the part's last. */
  gate?: GatekeeperId;
}

export type GatekeeperId = "gk1" | "gk2" | "gk3" | "gk4" | "gk5" | "gk6";

/** A look for your towers (meta/wardrobe.ts), given the first time the Gatekeeper is beaten. */
export interface GateLook {
  slot: "trim" | "banner" | "outfit";
  id: string;
}

/**
 * A Gatekeeper: one person (or creature) per edition. Classic's keep the
 * Classic place their gate stands in (round 10: their titles follow round
 * 9's new places); the Golden Age's are invented people with ordinary
 * work titles (no real or historical person, no ruler's or religious
 * title). Each pair is [Classic, Golden Age], shown with tr().
 */
export interface Gatekeeper {
  id: GatekeeperId;
  chapter: number;
  name: Words;
  /** Their work, as a title. */
  title: Words;
  /** "Gatekeeper" for them: the Arabic word follows the Golden Age Gatekeeper (حارس or حارسة). */
  role: Words;
  /** What they say before the battle. */
  line: Words;
  /** The look they give the first time they are beaten. */
  look: GateLook;
}

export const GATEKEEPERS: readonly Gatekeeper[] = [
  {
    id: "gk1",
    chapter: 0,
    // Classic: Hazel keeps the Pebble Lighthouse (part 1's gate). Golden Age: Sami, a date-palm farmer.
    name: ["Hazel", "سامي"],
    title: ["the Lighthouse Keeper", "مزارع النخيل"],
    role: ["Gatekeeper", "حارس البوابة"],
    line: ["The sea is calm. My troops are not!", "حرّاس النخيل لا يتعبون أبدًا!"],
    look: { slot: "outfit", id: "olive" },
  },
  {
    id: "gk2",
    chapter: 1,
    // Classic: Flint grows the Lavender Fields (part 2's gate). Golden Age: Reem, a caravan leader.
    name: ["Flint", "ريم"],
    title: ["the Lavender Farmer", "قائدة القافلة"],
    role: ["Gatekeeper", "حارسة البوابة"],
    line: ["Fast riders, strong walls. Ready?", "القافلة سريعة ولا تتوقف. هل أنت مستعد؟"],
    look: { slot: "trim", id: "bronze" },
  },
  {
    id: "gk3",
    chapter: 2,
    // Classic: Cobb builds the Treehouse Woods (part 3's gate). Golden Age: Jad, a coppersmith.
    name: ["Cobb", "جاد"],
    title: ["the Treehouse Builder", "النحّاس"],
    role: ["Gatekeeper", "حارس البوابة"],
    line: ["Hammer and nails! Let us begin.", "المطرقة جاهزة والنار مشتعلة. لنبدأ!"],
    look: { slot: "trim", id: "silver" },
  },
  {
    id: "gk4",
    chapter: 3,
    // Classic: Wren mends the boats of Penguin Bay (part 4's gate). Golden Age: Yasmin, a master dyer.
    name: ["Wren", "ياسمين"],
    title: ["the Boat Mender", "الصبّاغة"],
    role: ["Gatekeeper", "حارسة البوابة"],
    line: ["I build, I sail, I fix. Watch!", "ألواني كثيرة، وخططي أكثر!"],
    look: { slot: "outfit", id: "violet" },
  },
  {
    id: "gk5",
    chapter: 4,
    // Classic: Juniper, a ranger of the snowy Sledge Hill (part 5's gate). Golden Age: Rami, keeper
    // of falcons (round 11: «الصقّار» is the Kite Flyer card's own name, which beats his falcon flocks).
    name: ["Juniper", "رامي"],
    title: ["the Ranger", "راعي الصقور"],
    role: ["Gatekeeper", "حارس البوابة"],
    line: ["My birds see everything from above!", "صقوري ترى كل شيء من فوق!"],
    look: { slot: "trim", id: "jade" },
  },
  {
    id: "gk6",
    chapter: 5,
    // Classic: Lumen, an owl with a lantern at the Kite Festival (the last gate). Golden Age: Dalia, a lantern maker.
    name: ["Lumen", "داليا"],
    title: ["the Lantern Owl", "صانعة الفوانيس"],
    role: ["Gatekeeper", "حارسة البوابة"],
    line: ["My lanterns light the way. Come!", "فوانيسي تضيء الدرب. تعال!"],
    look: { slot: "banner", id: "kite" },
  },
];

export function gatekeeperById(id: GatekeeperId): Gatekeeper {
  const g = GATEKEEPERS.find((k) => k.id === id);
  if (!g) throw new Error(`no gatekeeper ${id}`);
  return g;
}

const L = 3.5; // the left bridge's x
const R = 14.5; // the right bridge's x

const TOWERS: ExtraGoal = { kind: "towers" };
const CROWNS: ExtraGoal = { kind: "crowns" };

/** The six parts' arena looks: the first two battles in one, the rest in the next (the last part stays in one). */
const LOOKS: readonly (readonly [string, string])[] = [
  ["training-camp", "goblin-stadium"],
  ["bone-pit", "barbarian-bowl"],
  ["pekka-playhouse", "spell-valley"],
  ["builders-workshop", "royal-arena"],
  ["frozen-peak", "jungle-arena"],
  ["legendary-peak", "legendary-peak"],
];

/** A battle's gold the first time: a little more in each part; a Gatekeeper pays more. */
export function battleGold(chapter: number, gate: boolean): number {
  return gate ? 80 + 10 * chapter : 30 + 5 * chapter;
}

/** Gold the first time a battle's harder version is won. */
export const HARD_GOLD = 25;

type Draft = Omit<TrailBattle, "chapter" | "arena" | "gold">;

function part(chapter: number, battles: readonly Draft[]): TrailBattle[] {
  return battles.map((b, i) => ({
    ...b,
    chapter,
    arena: LOOKS[chapter][i < 2 ? 0 : 1],
    gold: battleGold(chapter, b.gate !== undefined),
  }));
}

export const TRAIL: readonly TrailBattle[] = [
  // ---- Part 1: the basics. Put troops down, sweep little ones with a spell,
  // push with a big troop, hold when more come.
  ...part(0, [
    {
      id: "adv-first-steps",
      twist: "king",
      name: ["First Steps", "الخطوات الأولى"],
      blurb: ["Their King tower starts weak.", "برج ملكهم يبدأ ضعيفًا."],
      foe: { deck: ["knight", "archers", "giant", "musketeer", "arrows", "fireball", "mini-pekka", "skeletons"], level: 0.95 },
      enemyKingHp: 2000,
      extras: [TOWERS, CROWNS],
      hard: { level: 1.7, enemyKingHp: null },
    },
    {
      id: "adv-little-ones",
      twist: "deck",
      name: ["Little Ones", "الصغار"],
      blurb: ["Lots of little troops. Spells sweep them!", "جنود صغار كثيرون. الحيل تكنسهم!"],
      foe: {
        deck: ["skeletons", "bats", "minions", "skeleton-army", "archers", "knight", "arrows", "zap"],
        level: 0.35,
        leadWith: ["skeleton-army", "minions", "bats"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.1 },
    },
    {
      id: "adv-big-push",
      twist: "puzzle",
      name: ["The Big Push", "الهجوم الكبير"],
      blurb: ["Big troop in front, helpers behind!", "جندي كبير في المقدمة، والمساعدون خلفه!"],
      puzzle: {
        goal: { aim: { kind: "tower", lane: "any" } },
        deck: ["giant", "archers", "musketeer", "knight", "fireball", "arrows", "mini-pekka", "valkyrie"],
        hint: ["Giant at the left bridge. Musketeer right behind.", "فيل الحرب عند الجسر الأيسر. وحامل البندقية خلفه."],
      },
      waves: [{ at: 14, cardId: "knight", x: L, y: 9 }],
      extras: [TOWERS, { kind: "cards", max: 5 }],
      hard: { rules: { maxPlays: 6, keepTowers: true } },
    },
    {
      id: "adv-help-coming",
      twist: "waves",
      name: ["Help Is Coming", "المدد قادم"],
      blurb: ["More of their troops join on the way.", "جنود آخرون ينضمون إليهم بعد قليل."],
      foe: { deck: ["knight", "archers", "giant", "musketeer", "arrows", "fireball", "valkyrie", "skeletons"], level: 0.3 },
      waves: [
        { at: 40, cardId: "knight", x: L, y: 11 },
        { at: 80, cardId: "archers", x: R, y: 12 },
        { at: 120, cardId: "giant", x: L, y: 10 },
      ],
      extras: [TOWERS, CROWNS],
      hard: { level: 1.1 },
    },
    {
      id: "adv-gate-1",
      twist: "gate",
      gate: "gk1",
      name: ["Hazel's Gate", "بوابة سامي"],
      blurb: ["Beat the Gatekeeper to go on!", "اهزم حارس البوابة لتكمل رحلتك!"],
      foe: { deck: ["knight", "archers", "giant", "musketeer", "arrows", "fireball", "mini-pekka", "baby-dragon"], level: 0.65 },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.25 },
    },
  ]),
  // ---- Part 2: the rules can change. Faster Sparks, other towers, a puzzle
  // that guards first, both sides with one deck.
  ...part(1, [
    {
      id: "adv-triple",
      twist: "mode",
      name: ["Triple Sparks", "شرارات ثلاثية"],
      blurb: ["Sparks fill three times as fast!", "الشرارات تمتلئ أسرع بثلاث مرات!"],
      foe: { deck: ["giant", "musketeer", "knight", "archers", "valkyrie", "fireball", "zap", "skeletons"], level: 1.2 },
      elixirRate: 3,
      extras: [TOWERS, CROWNS],
      hard: { level: 1.6 },
    },
    {
      id: "adv-cannon-towers",
      twist: "towers",
      name: ["Cannon Towers", "أبراج المدفعي"],
      blurb: ["Their towers throw heavy shells.", "أبراجهم ترمي قذائف ثقيلة."],
      foe: {
        deck: ["knight", "archers", "giant", "musketeer", "valkyrie", "fireball", "zap", "cannon"],
        level: 0.9,
        towerTroop: "cannoneer",
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.7 },
    },
    {
      id: "adv-guard-strike",
      twist: "puzzle",
      name: ["Guard, Then Strike", "احرس ثم اهجم"],
      blurb: ["Stop them, then knock down a tower.", "أوقفهم، ثم أسقط برجًا."],
      puzzle: {
        // Six cards: a full left push to their King does not fit (a King counts as every tower).
        goal: { aim: { kind: "tower", lane: "right" }, rules: { keepTowers: true, maxPlays: 6 } },
        deck: ["mini-pekka", "knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie"],
        hint: ["Stop them on the left. Then push right.", "أوقفهم يسارًا. ثم اهجم يمينًا."],
      },
      waves: [
        { at: 2, cardId: "knight", x: L, y: 12 },
        { at: 4, cardId: "archers", x: L, y: 12.5 },
        { at: 20, cardId: "knight", x: R, y: 9 },
      ],
      extras: [{ kind: "cards", max: 5 }],
      hard: { rules: { maxPlays: 5 } },
    },
    {
      id: "adv-mirror",
      twist: "mirror",
      name: ["Mirror Match", "مباراة المرآة"],
      blurb: ["You both get the very same cards.", "لكما البطاقات نفسها تمامًا."],
      foe: { deck: ["hog-rider", "valkyrie", "wizard", "archers", "knight", "zap", "fireball", "cannon"], level: 0.3 },
      mirror: true,
      extras: [TOWERS, CROWNS],
      hard: { level: 1.05 },
    },
    {
      id: "adv-gate-2",
      twist: "gate",
      gate: "gk2",
      name: ["Flint's Gate", "بوابة ريم"],
      blurb: ["Beat the Gatekeeper to go on!", "اهزم حارسة البوابة لتكمل رحلتك!"],
      foe: {
        deck: ["hog-rider", "valkyrie", "knight", "archers", "cannon", "zap", "fireball", "skeletons"],
        level: 1.15,
        leadWith: ["hog-rider"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.75 },
    },
  ]),
  // ---- Part 3: read the other side. Flyers, other towers, a race against
  // a side that starts with no Sparks, troops that call more troops.
  ...part(2, [
    {
      id: "adv-sky-show",
      twist: "deck",
      name: ["Sky Show", "عرض السماء"],
      blurb: ["Everything flies! Bring troops that shoot up.", "كل شيء يطير! أحضر جنودًا يرمون للأعلى."],
      foe: {
        deck: ["bats", "minions", "baby-dragon", "gargoyles", "balloon", "musketeer", "arrows", "zap"],
        level: 0.8,
        leadWith: ["balloon", "baby-dragon", "minions", "gargoyles", "bats"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.7 },
    },
    {
      id: "adv-dagger-towers",
      twist: "towers",
      name: ["Dagger Towers", "أبراج الخناجر"],
      blurb: ["Their towers throw fast daggers.", "أبراجهم ترمي خناجر سريعة."],
      foe: {
        deck: ["knight", "musketeer", "giant", "valkyrie", "wizard", "fireball", "arrows", "skeletons"],
        level: 1.4,
        towerTroop: "duchess",
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 2.2 },
    },
    {
      id: "adv-race",
      twist: "less",
      name: ["Race to the King", "سباق إلى الملك"],
      blurb: ["They start with no Sparks. Race them!", "يبدؤون بلا شرارات. سابِقهم!"],
      foe: { deck: ["hog-rider", "knight", "archers", "musketeer", "valkyrie", "zap", "fireball", "skeletons"], level: 1.7 },
      // Round 11: they start with less (an empty Sparks bar), so their
      // computer plays a little quicker. The harder battle starts as usual.
      setup: { enemy: { sparks: 0 } },
      extras: [TOWERS, CROWNS],
      hard: { level: 2.4, setup: null },
    },
    {
      id: "adv-drums",
      twist: "deck",
      name: ["Witch Night", "ليلة الطبول"],
      blurb: ["Witches keep calling little helpers!", "قارعات الطبول يستدعين المشاة دائمًا!"],
      foe: {
        deck: ["witch", "tombstone", "skeletons", "skeleton-army", "knight", "archers", "fireball", "arrows"],
        level: 0.8,
        leadWith: ["witch", "tombstone"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.45 },
    },
    {
      id: "adv-gate-3",
      twist: "gate",
      gate: "gk3",
      name: ["Cobb's Gate", "بوابة جاد"],
      blurb: ["Beat the Gatekeeper to go on!", "اهزم حارس البوابة لتكمل رحلتك!"],
      foe: { deck: ["mini-pekka", "valkyrie", "knight", "musketeer", "giant", "cannon", "fireball", "zap"], level: 1.35 },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.95 },
    },
  ]),
  // ---- Part 4: plans. A fort to break, a card rule, riders, the King's volley.
  ...part(3, [
    {
      id: "adv-builders",
      twist: "fort",
      name: ["Break the Fort", "اقتحم الحصن"],
      blurb: ["Their fort stands from the start. Break in!", "حصنهم قائم منذ البداية. اقتحمه!"],
      foe: {
        deck: ["cannon", "tombstone", "elixir-collector", "archers", "musketeer", "wizard", "arrows", "knight"],
        level: 1.7,
        leadWith: ["cannon", "tombstone"],
      },
      // Round 11: the builders' fort stands when the battle starts, a Cannon
      // before each side tower that never wears down: break one to get in.
      setup: {
        enemy: {
          buildings: [
            { cardId: "cannon", x: L + 1, y: 10, wears: false },
            { cardId: "cannon", x: R - 1, y: 10, wears: false },
          ],
        },
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 2.3 },
    },
    {
      id: "adv-four-cards",
      twist: "puzzle",
      name: ["Four Cards, One Tower", "أربع بطاقات وبرج"],
      blurb: ["Each card once. You pick the order!", "كل بطاقة مرة واحدة. أنت تختار الترتيب!"],
      puzzle: {
        goal: { aim: { kind: "tower", lane: "left" }, rules: { onlyCards: ["giant", "musketeer", "valkyrie", "fireball"], maxPlays: 4 } },
        deck: ["giant", "musketeer", "valkyrie", "fireball", "knight", "archers", "arrows", "mini-pekka"],
        hint: ["Valkyrie and Fireball first. Giant goes last.", "السيّافة وقذيفة النفط أولًا. وفيل الحرب أخيرًا."],
      },
      waves: [
        { at: 10, cardId: "skeletons", x: L, y: 9 },
        { at: 16, cardId: "archers", x: L, y: 8 },
      ],
      extras: [TOWERS],
      hard: { rules: { keepTowers: true } },
    },
    {
      id: "adv-rider-rush",
      twist: "waves",
      name: ["Rider Rush", "اندفاع راكبي الجمال"],
      blurb: ["Riders charge in now and then!", "راكبو الجمال يهجمون بين حين وآخر!"],
      foe: { deck: ["knight", "archers", "musketeer", "valkyrie", "giant", "fireball", "zap", "skeletons"], level: 1.1 },
      waves: [
        { at: 50, cardId: "hog-rider", x: L, y: 11 },
        { at: 110, cardId: "hog-rider", x: R, y: 11 },
      ],
      extras: [TOWERS, CROWNS],
      hard: { level: 1.7 },
    },
    {
      id: "adv-salvo",
      twist: "ability",
      name: ["The King's Volley", "وابل الملك"],
      blurb: ["Their King's volley hits your troops.", "وابل ملكهم يصيب جنودك."],
      foe: {
        deck: ["giant", "musketeer", "knight", "archers", "valkyrie", "baby-dragon", "fireball", "zap"],
        level: 1.25,
        ability: "salvo",
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 2.05 },
    },
    {
      id: "adv-gate-4",
      twist: "gate",
      gate: "gk4",
      name: ["Wren's Gate", "بوابة ياسمين"],
      blurb: ["Beat the Gatekeeper to go on!", "اهزم حارسة البوابة لتكمل رحلتك!"],
      foe: { deck: ["firecracker", "balloon", "cannon", "musketeer", "knight", "valkyrie", "arrows", "zap"], level: 0.95 },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.55 },
    },
  ]),
  // ---- Part 5: the big ones. Slowing troops, one deck for both, heavy
  // troops, a swarm that keeps coming.
  ...part(4, [
    {
      id: "adv-frost",
      twist: "deck",
      name: ["Frosty Ridge", "أرض الحسك"],
      blurb: ["They slow your troops down.", "يبطئون حركة جنودك."],
      foe: {
        deck: ["ice-wizard", "freeze", "giant", "musketeer", "valkyrie", "mini-pekka", "baby-dragon", "fireball"],
        level: 1.3,
        leadWith: ["ice-wizard"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 1.9 },
    },
    {
      id: "adv-twin-armies",
      twist: "mirror",
      name: ["Twin Armies", "جيشان توأمان"],
      blurb: ["You both get the very same cards.", "لكما البطاقات نفسها تمامًا."],
      foe: { deck: ["giant", "witch", "musketeer", "mini-pekka", "skeletons", "arrows", "fireball", "valkyrie"], level: 1.55 },
      mirror: true,
      extras: [TOWERS, CROWNS],
      hard: { level: 2.3 },
    },
    {
      id: "adv-heavy",
      twist: "deck",
      name: ["Big and Slow", "الكبار البطيئون"],
      blurb: ["Huge troops walk in slowly. Swarm them!", "جنود ضخام يمشون ببطء. حاصرهم بالكثرة!"],
      foe: {
        deck: ["pekka", "mega-knight", "giant", "royal-giant", "musketeer", "archers", "zap", "fireball"],
        level: 2.3,
        // Its two slow walkers lead; heavier leads made it a wall for the starter deck.
        leadWith: ["giant", "royal-giant"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 3.3 },
    },
    {
      id: "adv-swarm",
      twist: "waves",
      name: ["Bone Storm", "عاصفة المشاة"],
      blurb: ["Swarms march in again and again!", "الحشود تزحف مرة بعد مرة!"],
      foe: { deck: ["knight", "archers", "musketeer", "giant", "valkyrie", "fireball", "arrows", "bats"], level: 1.85 },
      waves: [
        { at: 35, cardId: "skeleton-army", x: L, y: 11 },
        { at: 75, cardId: "skeleton-army", x: R, y: 11 },
        { at: 115, cardId: "skeleton-army", x: L, y: 11 },
      ],
      extras: [TOWERS, CROWNS],
      hard: { level: 2.45 },
    },
    {
      id: "adv-gate-5",
      twist: "gate",
      gate: "gk5",
      name: ["Juniper's Gate", "بوابة رامي"],
      blurb: ["Beat the Gatekeeper to go on!", "اهزم حارس البوابة لتكمل رحلتك!"],
      foe: {
        deck: ["minions", "gargoyles", "bats", "baby-dragon", "musketeer", "valkyrie", "zap", "fireball"],
        level: 2.65,
        // The falconer leads with his falcons (Golden Age: سرب الصقور).
        leadWith: ["minions"],
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 3.15 },
    },
  ]),
  // ---- Part 6: everything together.
  ...part(5, [
    {
      id: "adv-spark-storm",
      twist: "mode",
      name: ["Spark Storm", "عاصفة الشرارات"],
      blurb: ["Triple Sparks, and their best troops!", "شرارات ثلاثية، وأقوى جنودهم!"],
      foe: { deck: ["giant", "wizard", "musketeer", "knight", "valkyrie", "baby-dragon", "fireball", "zap"], level: 2.2 },
      elixirRate: 3,
      extras: [TOWERS, CROWNS],
      hard: { level: 2.9 },
    },
    {
      id: "adv-to-the-king",
      twist: "puzzle",
      name: ["To the King", "نحو الملك"],
      blurb: ["Their King is tired. Reach him!", "ملكهم متعب. صِل إليه!"],
      puzzle: {
        goal: { aim: { kind: "crowns", count: 3 }, rules: { maxPlays: 8 } },
        deck: ["giant", "musketeer", "archers", "fireball", "knight", "valkyrie", "mini-pekka", "arrows"],
        hint: ["Take a side tower first. Then go on!", "أسقط برجًا جانبيًا أولًا. ثم تابع!"],
      },
      waves: [{ at: 14, cardId: "minions", x: L, y: 9 }],
      enemyKingHp: 1400,
      extras: [TOWERS, { kind: "cards", max: 6 }],
      hard: { rules: { maxPlays: 7 } },
    },
    {
      id: "adv-mending",
      twist: "ability",
      name: ["The Mending King", "الملك المرمّم"],
      blurb: ["Their King mends their towers.", "ملكهم يرمّم أبراجهم."],
      foe: {
        deck: ["giant", "musketeer", "knight", "archers", "valkyrie", "wizard", "fireball", "arrows"],
        level: 2.2,
        ability: "restore",
        towerTroop: "cannoneer",
      },
      extras: [TOWERS, CROWNS],
      hard: { level: 3.2 },
    },
    {
      id: "adv-last-march",
      twist: "waves",
      name: ["The Last March", "المسيرة الأخيرة"],
      blurb: ["Every lane gets busy. Stay calm!", "كل المسارات مزدحمة. حافظ على هدوئك!"],
      foe: { deck: ["prince", "musketeer", "knight", "archers", "valkyrie", "baby-dragon", "fireball", "zap"], level: 1.2 },
      waves: [
        { at: 60, cardId: "giant", x: L, y: 10 },
        { at: 120, cardId: "archers", x: R, y: 12 },
      ],
      extras: [TOWERS, CROWNS],
      hard: { level: 1.9 },
    },
    {
      id: "adv-gate-6",
      twist: "gate",
      gate: "gk6",
      name: ["Lumen's Gate", "بوابة داليا"],
      blurb: ["The last Gatekeeper. You can do it!", "آخر حارسة للبوابة. تستطيع ذلك!"],
      foe: { deck: ["wizard", "firecracker", "electro-wizard", "baby-dragon", "giant", "musketeer", "fireball", "zap"], level: 2.9 },
      extras: [TOWERS, CROWNS],
      hard: { level: 3.4 },
    },
  ]),
];

export function trailBattle(id: string): TrailBattle | undefined {
  return TRAIL.find((b) => b.id === id);
}

/** The battles of one part, in trail order. */
export function trailPart(chapter: number): TrailBattle[] {
  return TRAIL.filter((b) => b.chapter === chapter);
}

export const TRAIL_PARTS = 6;

/**
 * A typical child's deck in each part (the balance tests' player): the
 * starter deck, then cards a child has usually found by the arena where
 * that part's Gatekeeper stands. A battle is played with the child's own
 * deck; card levels never count on the trail (both sides play level 1).
 */
export const TYPICAL_DECKS: readonly (readonly CardId[])[] = [
  ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"],
  ["knight", "archers", "giant", "fireball", "musketeer", "valkyrie", "baby-dragon", "zap"],
  ["knight", "archers", "hog-rider", "fireball", "musketeer", "valkyrie", "wizard", "zap"],
  ["prince", "archers", "giant", "fireball", "wizard", "valkyrie", "minions", "zap"],
  ["balloon", "knight", "musketeer", "fireball", "valkyrie", "baby-dragon", "skeleton-army", "zap"],
  ["giant", "witch", "musketeer", "mini-pekka", "valkyrie", "electro-wizard", "fireball", "zap"],
];

/**
 * How well a typical child plays in each part (the balance tests' player,
 * the bot on the child's side): a little better with every part, from the
 * Friendly tier to a little past Steady.
 */
export const TYPICAL_SKILL: readonly number[] = [1, 1.25, 1.5, 1.75, 2, 2.25];

/** Flying cards a computer brings that make its battle a flyer battle. */
export const FLYER_BATTLE_MIN = 3;
/** Cards that hit flyers a deck should hold for a flyer battle (troops and buildings: a spell hits once). */
export const AIR_HITTERS_NEEDED = 2;

/** Does this battle's computer bring flyers (three or more flying cards)? */
export function flyerBattle(b: TrailBattle): boolean {
  if (!b.foe) return false;
  return b.foe.deck.filter((id) => {
    const c = CARDS[id];
    return c !== undefined && c.kind !== "spell" && c.unit.flying;
  }).length >= FLYER_BATTLE_MIN;
}

/** How many cards in a deck hit flyers (troops and buildings that can; spells left out). */
export function airHitters(deck: readonly CardId[]): number {
  return deck.filter((id) => {
    const c = CARDS[id];
    return c !== undefined && c.kind !== "spell" && c.unit.targetsAir;
  }).length;
}

/**
 * The trail says "Bring cards that hit flyers" (with your deck and a
 * Change deck button) before and after a flyer battle when the deck holds
 * too few of them: a ground-only deck makes a flyer battle a wall, even on
 * its gentlest try.
 */
export function needsAirHitters(b: TrailBattle, deck: readonly CardId[]): boolean {
  return flyerBattle(b) && airHitters(deck) < AIR_HITTERS_NEEDED;
}
