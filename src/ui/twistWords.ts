/**
 * The words of round 11's party twists and the head start (S44), both
 * editions: [English, Arabic]. Each line is eight words or fewer (the
 * word-count lint), and the Arabic is best effort for the family's native
 * reader (notes/features/twists-and-head-start.md lists each with why and
 * other ways to say it).
 *
 * "Lane" is «مسار», as the game's challenge lines say it; the shield is
 * «درع». The head start is «انطلاقة أقوى» (a stronger start): kind, and it
 * names what it gives, never who is weaker.
 */
export type Words = readonly [en: string, ar: string];

export const TWIST_WORDS = {
  // ---- The lane shield (Rookie battles) -------------------------------------
  /** The shield button's word (like KING on the King's button). */
  shield: ["Shield", "درع"],
  /** The button for a screen reader, ready. */
  shieldSaid: ["Lane shield: tap it, then tap a lane", "درع المسار: اضغطه، ثم اضغط مسارًا"],
  /** The button for a screen reader, while the shield stands. */
  shieldUpSaid: ["Your lane shield is up", "درع مسارك مرفوع"],
  /** On each lane's target while choosing. */
  shieldHere: ["Shield here", "الدرع هنا"],
  /** The left and right lane targets for a screen reader. */
  shieldLeftSaid: ["Shield the left lane", "احمِ المسار الأيسر"],
  shieldRightSaid: ["Shield the right lane", "احمِ المسار الأيمن"],
  /** The start card of a Rookie battle. */
  startHead: ["Lane shield", "درع المسار"],
  /** What it does (round 11 review: the card said how, never what). */
  startSub: ["It stops their troops in one lane.", "يوقف جنودهم في مسار واحد قليلًا."],
  /** "{pic}" is the shield's own picture and word, as on its button. */
  startHint: ["One each. Tap {pic}, then a lane.", "لك درع وللروبوت درع. اضغط {pic} ثم مسارًا."],
  /** Banners when a shield goes up. */
  mineUp: ["Shield up!", "الدرع مرفوع!"],
  theirsUp: ["The bot raised its lane shield!", "رفع الروبوت درع مساره!"],
  /** The mark by the opponent's name while its shield is unused, for a screen reader. */
  foeHasShield: ["The bot still has its lane shield", "ما زال لدى الروبوت درع مساره"],

  // ---- The Big Finish (a Party mode) ----------------------------------------
  finaleHead: ["Big Finish", "الختام الكبير"],
  finaleSub: ["Triple Sparks in the last minute!", "شرارات ثلاثية في الدقيقة الأخيرة!"],
  /** The Big Finish's start card when the battle has lane shields too. */
  finaleShieldHint: ["Lane shields too: tap {pic}, then a lane.", "ودرع مسار لكل جانب: اضغط {pic} ثم مسارًا."],

  // ---- The head start --------------------------------------------------------
  headStart: ["Head start", "انطلاقة أقوى"],
  /** Its two sizes, after "Head start for your friend". */
  sizeNone: ["None", "بلا"],
  sizeSmall: ["Small", "صغيرة"],
  sizeBig: ["Big", "كبيرة"],
  /** The start card, for the side that has it. */
  mineSub: ["More Sparks for you, filling faster.", "شرارات أكثر لك، وتمتلئ أسرع."],
  /** The start card, for the other side (a friend game). */
  theirsSub: ["Your friend has more Sparks, filling faster.", "لصديقك شرارات أكثر، وتمتلئ أسرع."],
  /** The mark by the Sparks bar and by the friend's name, for a screen reader. */
  mineSaid: ["You have a head start", "لديك انطلاقة أقوى"],
  theirsSaid: ["Your friend has a head start", "لدى صديقك انطلاقة أقوى"],
  /** Play a friend: the host's choice. */
  lobbyLabel: ["Head start for your friend", "انطلاقة أقوى لصديقك"],
  /**
   * Under the choice. Round 11 review: only the room's maker can give one,
   * so a child who makes the game can only give one to the grown-up; the
   * note says how to get one yourself.
   */
  lobbyNote: ["Both of you will see it. Want one yourself? Your friend makes the game.", "سيراها كلاكما. تريدها لنفسك؟ ليُنشئ صديقك المباراة."],
  /** Family turns: the switch on each member's row. */
  familyToggle: ["Head start", "انطلاقة أقوى"],
  familyToggleSaid: ["Head start for this turn", "انطلاقة أقوى في هذا الدور"],
  /** Family turns: the hand-off card, when this member has one. */
  familyHandOff: ["Head start: more Sparks this turn.", "انطلاقة أقوى: شرارات أكثر في هذا الدور."],
} as const satisfies Record<string, Words>;
