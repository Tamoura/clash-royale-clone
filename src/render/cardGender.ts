/**
 * The grammatical gender of each Golden Age card name (cardNames.ts
 * ISLAMIC_NAME), for Arabic lines that put a verb or an adjective next to
 * a card's name. Arabic only ever shows in the Golden Age edition, so these
 * are the Golden names.
 *
 * - "m": masculine singular (فارس، فيل الحرب، منجنيق، سرب الصقور: a construct
 *   takes its first word's gender).
 * - "f": feminine singular (نفّاطة، قذيفة نفط، زوبعة، مرآة).
 * - "mp": a plural of people, masculine (رماة، المشاة): after the name a verb
 *   is plural (الرماة يرمون); before it, singular masculine (يرمي الرماة).
 * - "np": a plural of animals or things (خفافيش، صقور الحرب): Arabic treats
 *   it as feminine singular (الخفافيش تطير).
 * - "?": the Studio champion, whose name the child types: unknown, so a
 *   line must not agree with it at all.
 *
 * Best effort, on the family reader's checklist (notes/features/family-replays.md).
 */
import type { CardId } from "../game/cards";

export type ArGender = "m" | "f" | "mp" | "np" | "?";

export const GOLDEN_GENDER: Record<CardId, ArGender> = {
  knight: "m", // فارس
  archers: "mp", // رماة
  firecracker: "f", // نفّاطة
  "magic-archer": "m", // رامٍ بارع
  giant: "m", // فيل الحرب
  musketeer: "m", // حامل البندقية
  "mini-pekka": "m", // مبارز
  skeletons: "mp", // المشاة
  wizard: "m", // خيميائي
  witch: "f", // قارعة الطبول
  "hog-rider": "m", // راكب الجمل
  balloon: "f", // طائرة نارية
  "baby-dragon": "m", // فرخ الرخ
  gargoyles: "np", // صقور الحرب
  bats: "np", // خفافيش
  minions: "m", // سرب الصقور (سرب: a flock, one)
  "skeleton-army": "m", // حشد المشاة (حشد: a crowd, one)
  executioner: "m", // حامل الفأس
  "electro-wizard": "m", // نفّاط البرق
  "ice-wizard": "m", // زارع الحسك
  princess: "f", // صاحبة القوس
  "mega-knight": "m", // فارس الرعد
  "royal-giant": "m", // عملاق المدفع
  valkyrie: "f", // سيّافة
  prince: "m", // رمّاح
  pekka: "m", // مدرّع
  cannon: "m", // منجنيق
  tombstone: "m", // المعسكر
  "elixir-collector": "m", // خان القوافل
  fireball: "f", // قذيفة نفط
  arrows: "m", // وابل السهام (وابل: a volley, one)
  zap: "m", // مسحوق الوميض
  rage: "f", // حماسة
  freeze: "m", // حسك (a collective noun, used as masculine)
  heal: "m", // شفاء
  tornado: "f", // زوبعة
  "skeleton-barrel": "m", // برميل المشاة
  mirror: "f", // مرآة
  champion: "?", // the child's own name for it
  "stone-golem": "m", // حارس الحَجَر
  "pebble-golem": "f", // حصاة
  digger: "m", // حفّار الرمال
  comet: "m", // شِهاب
  "lamp-keeper": "m", // عالم الفلك (round 11 review: «الفلكي» can read as a horoscope reader)
  toymaker: "f", // المهندسة
  "wind-up-beetle": "f", // خنفساء آلية
  "kite-flyer": "m", // الصقّار
};

/**
 * One word in its forms by the gender it agrees with: [m, f, mp, np].
 * "?" (unknown) has no form: the caller must use a line without agreement.
 */
export type Agreeing = readonly [m: string, f: string, mp: string, np: string];

/** The form of `w` that agrees with card `id`'s Golden name, or null when it cannot agree (the champion). */
export function agreeWith(id: CardId, w: Agreeing): string | null {
  const g = GOLDEN_GENDER[id];
  if (g === "m") return w[0];
  if (g === "f") return w[1];
  if (g === "mp") return w[2];
  if (g === "np") return w[3];
  return null;
}
