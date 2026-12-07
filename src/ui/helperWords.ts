/**
 * The words of the Helper and Slower pace (S55), [English, Arabic], in one
 * place so the tests can read every line (eight words or fewer for what a
 * child reads, ui/wordCount.ts) and the family's Arabic reader can check
 * them together (notes/features/helper.md has the alternatives).
 *
 * The names stay neutral: "Helper" and "Slower pace", never "easy" or
 * "baby" (المساعد، سرعة أبطأ; never سهل or صغير).
 */
export type Words = readonly [string, string];

export const HELPER_WORDS = {
  // ---- The Grown-ups corner
  /** The group's title. */
  title: ["Helper and slower pace", "المساعد والسرعة الأبطأ"],
  /** The switch: per player. */
  allow: ["Allowed for this player", "مسموح لهذا اللاعب"],
  /** The line under the switch. */
  allowHow: [
    "For a child who wants a hand, in games against the computer. The child can turn each off in Battle setup.",
    "لمن يحتاج إلى عون، في المعارك ضد الكمبيوتر. ويستطيع الطفل إيقاف كلٍّ منهما في «إعداد المعركة».",
  ],
  // With more than one player on the tablet the row also says whose switch
  // it is, in the words Read aloud's row uses beside it (ui/playerNow.ts,
  // round 10 integration; it was "Player:" / «اللاعب:»).

  // ---- Battle setup (the child's own switches, shown only once allowed)
  /** The group's title in Battle setup. */
  setupTitle: ["Help in battle", "مساعدة في المعركة"],
  helper: ["Helper", "المساعد"],
  helperHow: ["Helps you defend when you stop.", "يساعدك في الدفاع حين تتوقف."],
  slower: ["Slower pace", "سرعة أبطأ"],
  slowerHow: ["The whole battle goes slower.", "المعركة كلها أبطأ."],

  // ---- In battle
  /** The crest on the child's side. */
  crest: ["Helper", "المساعد"],
  /** What a screen reader says for the crest. */
  crestSaid: ["Your Helper is on your side", "المساعد معك في فريقك"],
  /** The helper hand over its next card (a screen reader's words). */
  nextSaid: ["Helper plays this next", "سيلعب المساعد هذه البطاقة"],
  /** The small pace sign by the clock. */
  pace: ["Slower", "أبطأ"],
  paceSaid: ["Slower pace is on", "السرعة الأبطأ تعمل"],
} as const satisfies Record<string, Words>;

/** Every line a child reads (eight words or fewer each). */
export const CHILD_LINES: readonly Words[] = [
  HELPER_WORDS.setupTitle,
  HELPER_WORDS.helper,
  HELPER_WORDS.helperHow,
  HELPER_WORDS.slower,
  HELPER_WORDS.slowerHow,
  HELPER_WORDS.crest,
  HELPER_WORDS.pace,
];
