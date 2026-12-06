/**
 * What the game tells parents (S51), in English and Arabic: the lines of
 * the "For grown-ups" card. The privacy page (public/privacy.html) says the
 * same things in the same words, and src/ui/grownUps.test.ts checks that
 * every line here is on that page.
 *
 * Every line must stay exactly true. Before changing one, read what it is
 * about: the relay (server/relay.ts, server/joinGuard.ts) for friend games,
 * src/net/session.ts (buildOnlineBattle) for card levels, the save sheet for
 * backups, the service worker for offline play. Words for parents: plain,
 * no technical terms, and never how any protection works.
 */

/** English, then Arabic. */
export type Words = readonly [en: string, ar: string];

export const FREE: Words = ["The game is free: no ads and nothing to buy.", "اللعبة مجانية: بلا إعلانات ولا شيء للشراء."];

export const OFFLINE: Words = [
  "The game works offline after the first visit. Friend games need the internet.",
  "تعمل اللعبة دون إنترنت بعد الزيارة الأولى. مباريات الأصدقاء تحتاج إلى الإنترنت.",
];

export const BACKUP: Words = [
  "Back up: Settings, Backup & move, Copy my save code. Load it back: Settings, Grown-ups corner, Load a save.",
  "النسخ الاحتياطي: الإعدادات، النسخ الاحتياطي والنقل، انسخ رمز الحفظ. والاستعادة: الإعدادات، ركن الكبار، حمّل حفظًا.",
];

/**
 * Friend games and the game server. The relay keeps a player's internet
 * address in memory for a short while (open connections, and how often a
 * home has tried to join) and the room while it is played; at its normal
 * log level it writes no address, name or game down (its debug lines, off
 * unless LOG_LEVEL=debug is set, carry addresses: the deploy guide says to
 * turn that on only with the owner's own devices connected). Friend games build the battle with no card
 * levels (buildOnlineBattle), so every card is the same for both players.
 */
export const SERVER: Words = [
  "Friend games pass moves through our game server, which sees your internet address. It keeps that and the game in memory for a short time; in normal running it writes neither down, and it stores nothing about your child. Online games ignore card levels, so siblings play fair.",
  "تمرّ حركات مباريات الأصدقاء عبر خادم لعبتنا، الذي يرى عنوان الإنترنت الخاص بكم. يحتفظ به وبالمباراة في الذاكرة لوقت قصير، ولا يدوّنهما في التشغيل المعتاد، ولا يخزّن أي شيء عن طفلكم. تتجاهل المباريات عبر الإنترنت مستويات البطاقات، فيتنافس الإخوة والأخوات بعدل.",
];

export const FRIENDS_ONLY: Words = [
  "Friends join only with your game code, and the player who made the game says who comes in. They see a made-up nickname, never your child's name. Share sends only the game's invite link.",
  "ينضم الأصدقاء فقط برمز مباراتكم، ومن أنشأ المباراة يقرّر من يدخل. ويرون لقبًا من اللعبة، لا اسم طفلكم أبدًا. ولا يرسل زر «مشاركة» إلا رابط الدعوة إلى المباراة.",
];

/**
 * What stays on the tablet. Read-aloud (S53, ui/readAloud.ts) speaks only
 * with a voice whose localService is true (pickVoice), and is off until a
 * grown-up turns it on in the corner.
 */
export const ON_TABLET: Words = [
  "Progress, settings and play time stay on this tablet. A save code or problem report leaves only when you copy it. A save code holds the game and the name typed in it. Read-aloud, once a grown-up turns it on, uses only the tablet's own voice.",
  "يبقى التقدّم والإعدادات ووقت اللعب على هذا الجهاز. لا يغادره رمز الحفظ أو تقرير المشكلات إلا إذا نسختموه. يحمل رمز الحفظ اللعبة والاسم المكتوب فيها. وحين تشغّلون القراءة بصوت عالٍ، لا تستخدم إلا صوت الجهاز نفسه.",
];

/**
 * The settings that help a child play (all in Settings), then round 10's
 * two per-player rows here in the corner: read-aloud (S53) and the Helper
 * with Slower pace (S55), both off until a grown-up turns them on, and how
 * to hear the guided battle read aloud (it comes before the corner can be
 * opened, round 10 review). Classic always shows 123, so only the Golden
 * Age line names the Numbers choice.
 */
export const ACCESS: Words = [
  "Helps every child: bigger text, colour-blind team colours, less motion, left-handed play, easy-reading fonts, music and effects volumes, a calm sound setting, music as rhythm only or off, card tips on request. Here in the corner, for each player: read-aloud, and a Helper and slower pace in games against the computer. To hear the first lessons read aloud, turn read-aloud on, then use Settings, Replay the tutorial.",
  "لكل طفل: نص أكبر، وألوان للفريقين تناسب عمى الألوان، وحركة أقل، ولعب باليد اليسرى، وخطوط سهلة القراءة، وصوت للموسيقى وآخر للمؤثرات، وصوت هادئ، وموسيقى بالإيقاع فقط أو بلا موسيقى، وتلميحات البطاقات عند الطلب، واختيار شكل الأرقام. وهنا في ركن الكبار، لكل لاعب: القراءة بصوت عالٍ، والمساعد والسرعة الأبطأ في المعارك ضد الكمبيوتر. ولسماع الدروس الأولى مقروءة، شغّلوا القراءة بصوت عالٍ، ثم اختاروا من الإعدادات «أعد الدرس التعليمي».",
];

/** The card's lines in order (the contact line, when there is one, comes last). */
export const CARD_LINES: readonly Words[] = [FREE, OFFLINE, BACKUP, SERVER, FRIENDS_ONLY, ON_TABLET, ACCESS];

/** The contact line's words before the address itself. */
export const CONTACT_LEAD: Words = ["Questions or worries? Write to:", "لأي سؤال أو ملاحظة، راسلونا على:"];
