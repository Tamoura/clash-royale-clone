/**
 * The Adventure Trail's words on its screens (S38), [English, Arabic]:
 * English shows in the Classic edition, Arabic in the Golden Age. Each line
 * is eight words or fewer. Lines that speak to the child use the usual
 * masculine for a child of either kind, as the rest of the game does.
 * Nothing here pairs an adjective with a card's name.
 *
 * Battle names, lines and the Gatekeepers are in content/adventure.ts.
 */
import type { Gatekeeper, MarkId, Twist } from "../content/adventure";
import type { TrailVariant } from "../match/adventureRun";
import { fmtNum } from "./i18n";

export type Pair = readonly [en: string, ar: string];

/** The screen's and the tile's title. */
export const ADVENTURE_TITLE: Pair = ["Adventure", "المغامرة"];

/** One line under the title. */
export const ADVENTURE_INTRO: Pair = ["Win a battle to open the next one.", "اربح معركة لتفتح المعركة التي بعدها."];

/** A part's title: the Gatekeeper's gate it leads to. */
export function partTitle(n: number): Pair {
  return [`Part ${fmtNum(n)}`, `الجزء ${fmtNum(n)}`];
}

/** The Gatekeeper's full name: "Hazel, the Lighthouse Keeper" / «سامي، مزارع النخيل». */
export function gatekeeperFull(g: Gatekeeper): Pair {
  return [`${g.name[0]}, ${g.title[0]}`, `${g.name[1]}، ${g.title[1]}`];
}

/** What a mark is for, as the extra goal it rewards. */
export const MARK_WORDS: Readonly<Record<MarkId, Pair>> = {
  towers: ["Keep all 3 towers", "احمِ أبراجك الثلاثة"],
  crowns: ["Win with 3 crowns", "اربح بثلاثة تيجان"],
  cards: ["Win with few cards", "اربح ببطاقات قليلة"],
  hard: ["Win the harder battle", "اربح المعركة الأصعب"],
};

/** A cards mark with its number: "Win with 5 cards or fewer". */
export function cardsMarkWords(max: number): Pair {
  return [`Win with ${fmtNum(max)} cards or fewer`, `اربح بعدد بطاقات لا يزيد على ${fmtNum(max)}`];
}

/** What each twist is, for screen readers beside its picture. */
export const TWIST_WORDS: Readonly<Record<Twist, Pair>> = {
  king: ["A weaker King", "ملك أضعف"],
  deck: ["A special deck", "تشكيلة خاصة"],
  puzzle: ["A puzzle", "لغز"],
  waves: ["More troops march in", "جنود إضافيون يزحفون"],
  mode: ["Faster Sparks", "شرارات أسرع"],
  towers: ["Other towers", "أبراج مختلفة"],
  mirror: ["The same cards", "البطاقات نفسها"],
  ability: ["Their King's power", "قوة ملكهم"],
  gate: ["A Gatekeeper", "حارس البوابة"],
  // Round 11: their fort is standing when the battle starts; they start with fewer Sparks.
  fort: ["A fort to break", "حصن للاقتحام"],
  less: ["They start with fewer Sparks", "يبدؤون بشرارات أقل"],
};

export const PLAY: Pair = ["Play", "العب"];
export const PLAY_AGAIN: Pair = ["Play again", "العب مجددًا"];
export const HARDER: Pair = ["Harder", "أصعب"];
export const GENTLER: Pair = ["Gentler try", "محاولة ألطف"];
export const LOCKED: Pair = ["Win the battle before it", "اربح المعركة التي قبلها"];
export const WON_WORD: Pair = ["Won", "فزت"];

/**
 * The Play button with its first-win gold: "Play · +30 gold", the same
 * layout in Arabic, with a no-break space so the number never parts from
 * its word on a narrow phone.
 */
export function playWithGold(gold: number): Pair {
  return [`Play · +${fmtNum(gold)}\u00a0gold`, `العب · +${fmtNum(gold)}\u00a0ذهب`];
}

/** The tile's line: the battle to play next, or that the trail is done. */
export function tileLine(next: string | null, nextAr: string | null): Pair {
  return next && nextAr ? [`Next: ${next}`, `التالية: ${nextAr}`] : ["Every gate is open!", "كل البوابات مفتوحة!"];
}

/** The start card's line for a version of a battle (null: the battle as it is). */
export function variantLine(v: TrailVariant): Pair | null {
  if (v === "hard") return ["The harder battle!", "المعركة الأصعب!"];
  if (v === "gentle") return ["A gentler try.", "محاولة ألطف."];
  return null;
}

/** A flyer battle and a deck with too few cards that hit flyers (content/adventure.ts needsAirHitters). */
export const FLYER_WORDS = {
  tip: ["They fly! Bring cards that hit flyers.", "جنودهم يطيرون! أضِف بطاقات تصيب الطائرين."] as Pair,
  change: ["Change deck", "غيّر التشكيلة"] as Pair,
} as const;

/** The computer's name in a battle that is not a Gatekeeper's: it is a bot, and says so. */
export const TRAIL_BOT: Pair = ["Adventure Bot", "روبوت المغامرة"];

/** The results card. */
export const RESULT_WORDS = {
  marks: ["Banner marks", "علامات الراية"] as Pair,
  nextOpen: (name: Pair): Pair => [`Next battle open: ${name[0]}`, `فُتحت المعركة التالية: ${name[1]}`],
  beat: (g: Gatekeeper): Pair => [`You beat ${g.name[0]}!`, `هزمت ${g.name[1]}!`],
  newLook: ["A new look for your towers!", "مظهر جديد لأبراجك!"] as Pair,
  findLook: ["Find it in Me, Tower wardrobe.", "تجده في «أنا»، خزانة الأبراج."] as Pair,
  finished: ["You finished the whole Adventure!", "أنهيت المغامرة كلها!"] as Pair,
  gentleAsk: ["Want a gentler try?", "هل تريد محاولة ألطف؟"] as Pair,
  gentleWhy: ["It still opens the next battle.", "وتفتح المعركة التالية أيضًا."] as Pair,
  harderOpen: ["A harder battle is open here now.", "صارت هنا معركة أصعب أيضًا."] as Pair,
} as const;

/** A look's kind, for the look a Gatekeeper gives (the wardrobe's own words). */
export const LOOK_SLOT_WORDS: Readonly<Record<"trim" | "banner" | "outfit", Pair>> = {
  trim: ["Trim", "الزينة"],
  banner: ["Banner", "الراية"],
  outfit: ["Crew outfit", "ملابس الحماة"],
};

/** Play again in other words after a trail battle. */
export const NEXT_BATTLE: Pair = ["Next battle", "المعركة التالية"];
export const TRY_AGAIN: Pair = ["Try again", "حاول مجددًا"];

/** What's new (round 9): one line about the trail. */
export const NEWS_ADVENTURE: { title: Pair; line: Pair } = {
  title: ["Adventure", "المغامرة"],
  line: ["Thirty battles and six Gatekeepers in Trail.", "ثلاثون معركة وستة حراس في «الرحلة»."],
};
