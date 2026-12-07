/**
 * Challenge names and blurbs as the screen shows them. The challenge data
 * (src/game/challenges.ts) is part of the locked sim and still uses the
 * cards' first names; this layer swaps in each edition's display wording
 * (src/render/cardNames.ts), keyed by challenge id. The ids never change:
 * they are stored in 'cr-clone-challenges-done'.
 */
import type { Challenge } from "../game/challenges";
import { ARABIC } from "../render3d/theme";
import { localDigits } from "../ui/i18n";

interface ChallengeWords {
  name?: string;
  nameAr?: string;
  blurb?: string;
  blurbAr?: string;
}

const OVERRIDES: Readonly<Record<string, ChallengeWords>> = {
  "hog-rush": { name: "Boar Rush" },
  // The sim's long Arabic line names the card by its old title: this one never does.
  "mega-drop": {
    name: "Thunder Drop",
    blurbAr: "فارس الرعد يهبط عند ٠:٠٢، ثم يهبط آخر بعده! حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠!",
  },
  "bridge-spam": { name: "Bridge Rush" },
  "skeleton-storm": { nameAr: "عاصفة المشاة" },
  // The guided first battle: spells are حيل in the Golden Age edition.
  tutorial: {
    blurbAr: "تعلّم وضع الجنود والدفاع والحِيَل والفوز.",
  },
  // The new-card trials: the deck is تشكيلة (src/ui/deckWords.test.ts), and
  // a new name gets a vowel mark where it could be read two ways.
  "trial-stone-golem": {
    nameAr: "جرّب حارس الحَجَر!",
    blurbAr: "تشكيلتك فيها حارس الحَجَر. أرسله نحو برج وشاهده يتحطّم إلى حصاتين! حافظ على أبراجك الثلاثة صامدة لمدة ٠:٥٠!",
  },
  "trial-digger": {
    blurbAr: "تشكيلتك فيها حفّار الرمال. احفر به بجانب برج الخصم تمامًا! حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠!",
  },
  "trial-comet": {
    nameAr: "جرّب الشِّهاب!",
    blurbAr: "تشكيلتك فيها الشِّهاب. أسقطه حيث تتجمّع الجنود! حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠!",
  },
};

/**
 * The one-line blurbs the Challenges list shows: at most eight words, and
 * no goal at the end. The goal ("keep all 3 towers standing for 0:40")
 * is the picture badge beside it (three shields and a clock), so the line
 * only says what is coming. [English, Arabic] by challenge id.
 */
const SHORT_BLURB: Readonly<Record<string, readonly [string, string]>> = {
  // Round 11: the astronomer's flash, the engineer's beetles, the falconer's falcon.
  "trial-lamp-keeper": ["Her beam slows a whole line!", "لمعته تُبطئ صفًّا كاملًا!"],
  "trial-toymaker": ["Clockwork beetles march out to help!", "خنافس آلية تخرج لتساعد!"],
  "trial-kite-flyer": ["Flyers come: her kite swoops on them!", "الطائرون قادمون: صقره ينقضّ عليهم!"],
  "trial-stone-golem": ["It breaks into two Pebble Golems!", "يتحطّم إلى حصاتين!"],
  "trial-digger": ["Dig it right next to a tower!", "احفر به بجانب برج الخصم!"],
  "trial-comet": ["Drop it where troops will gather!", "أسقطه حيث تتجمّع الجنود!"],
  "first-defense": ["A Knight, then a Giant.", "فارس ثم فيل حرب."],
  "little-ones": ["Skeletons, Imps and Bats! Use Arrows and Zap.", "مشاة وسرب صقور وخفافيش! استعمل وابل السهام."],
  "tank-stop": ["A Giant with Archers behind him.", "فيل حرب والرماة خلفه."],
  "giant-trouble": ["Three Giants with shooters, in both lanes.", "ثلاثة فيلة حرب والرماة خلفها في المسارين."],
  "air-raid": ["Balloons, dragons and Gargoyles fill the sky.", "طائرات نارية وفراخ الرخ وصقور الحرب في السماء."],
  "the-horde": ["Waves of little ones, and Boar Riders too.", "موجات من الصغار، ومعها راكبو الجمال."],
  "hog-rush": ["Boar Riders charge a new lane each time.", "راكبو الجمال يندفعون في مسار جديد كل مرة."],
  "sky-pirates": ["Three Balloons with a crew of flyers.", "ثلاث طائرات نارية مع طاقم طائر."],
  "mega-drop": ["A Thunder Knight lands, then another one!", "فارس الرعد يهبط، ثم يهبط آخر!"],
  "bridge-spam": ["Prince, Boar Rider and Little Steel Guard rush!", "رمّاح وراكب جمل ومبارز يندفعون على الجسرين."],
  "witch-party": ["Five Witches and all their Skeletons.", "خمس قارعات طبول يستنفرن المشاة."],
  "skeleton-storm": ["Four Bone Swarms, then Bats too.", "أربعة حشود من المشاة، ومعها الخفافيش."],
};

type Named = Pick<Challenge, "id" | "name" | "nameAr" | "blurb" | "blurbAr">;

/** The challenge's name in an edition (`arabic`: the Golden Age edition). */
export function challengeNameIn(ch: Named, arabic: boolean): string {
  const o = OVERRIDES[ch.id];
  return arabic ? localDigits(o?.nameAr ?? ch.nameAr) : (o?.name ?? ch.name);
}

/**
 * The challenge's one-line blurb in an edition: the short line when it has
 * one (every listed challenge does), else the longer wording.
 */
export function challengeBlurbIn(ch: Named, arabic: boolean): string {
  const short = SHORT_BLURB[ch.id];
  if (short) return arabic ? localDigits(short[1]) : short[0];
  const o = OVERRIDES[ch.id];
  // The Arabic wording carries its numbers ("٠:٣٠"): shown under the Numbers choice.
  return arabic ? localDigits(o?.blurbAr ?? ch.blurbAr) : (o?.blurb ?? ch.blurb);
}

/** The challenge's name in the edition being played. */
export const challengeName = (ch: Named): string => challengeNameIn(ch, ARABIC);

/** The challenge's blurb in the edition being played. */
export const challengeBlurb = (ch: Named): string => challengeBlurbIn(ch, ARABIC);
