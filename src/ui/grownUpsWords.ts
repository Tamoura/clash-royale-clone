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

export const FREE: Words = ["Free, with no ads and nothing to buy.", "مجانية، بلا إعلانات ولا شيء فيها للشراء."];

export const OFFLINE: Words = [
  "Works without the internet after the first visit. Friend games need the internet.",
  "تعمل دون إنترنت بعد الزيارة الأولى. مباريات الأصدقاء تحتاج إلى الإنترنت.",
];

export const BACKUP: Words = [
  "To back up a save: Settings, then Backup & move, then Copy my save code (or Save to a file). Keep the code somewhere safe. To bring it back: Settings, then Grown-ups corner, then Load a save.",
  "لحفظ نسخة احتياطية: الإعدادات، ثم النسخ الاحتياطي والنقل، ثم انسخ رمز الحفظ (أو احفظ في ملف). احتفظوا بالرمز في مكان آمن. ولاستعادته: الإعدادات، ثم ركن الكبار، ثم حمّل حفظًا.",
];

/**
 * Friend games and the game server. The relay keeps a player's internet
 * address in memory for a short while (open connections, and how often a
 * home has tried to join) and the room while it is played; it writes no
 * address, name or game down. Friend games build the battle with no card
 * levels (buildOnlineBattle), so every card is the same for both players.
 */
export const SERVER: Words = [
  "Friend games pass moves through our game server. The server sees your internet address. It keeps that address, and the game being played, in memory for a short time, never written down, and stores nothing about your child. Online games ignore card levels, so siblings play fair.",
  "تمرّ حركات مباريات الأصدقاء عبر خادم لعبتنا. يرى الخادم عنوان الإنترنت الخاص بكم، ويحتفظ به وبالمباراة الجارية في الذاكرة لوقت قصير دون أن يدوّنهما، ولا يخزّن أي شيء عن طفلكم. تتجاهل المباريات عبر الإنترنت مستويات البطاقات، فيلعب الإخوة بإنصاف.",
];

export const FRIENDS_ONLY: Words = [
  "Friend games are only with someone who has your game code, and the player who made the game says who comes in. Friends see a made-up nickname, never the name your child typed.",
  "مباريات الأصدقاء فقط مع من لديه رمز مباراتكم، ومن أنشأ المباراة يقرّر من يدخل. يرى الأصدقاء لقبًا من اللعبة، ولا يرون أبدًا الاسم الذي كتبه طفلكم.",
];

export const ON_TABLET: Words = [
  "Progress, settings and play time stay on this tablet and are never sent anywhere. A save code or a problem report leaves only when you copy it.",
  "يبقى التقدّم والإعدادات ووقت اللعب على هذا الجهاز ولا تُرسل إلى أي مكان. لا يغادر رمز الحفظ أو تقرير المشكلات الجهاز إلا إذا نسختموه.",
];

/**
 * The settings that help a child play (all in Settings). Classic always
 * shows 123, so only the Golden Age line names the Numbers choice.
 */
export const ACCESS: Words = [
  "For every child: bigger text, colour-blind team colours, less motion, a left-handed layout, easy-reading fonts, separate music and effects volumes, and card tips on request.",
  "لكل طفل: نص أكبر، وألوان فريقين تناسب عمى الألوان، وحركة أقل، وترتيب لليد اليسرى، وخطوط سهلة القراءة، وصوت للموسيقى وآخر للمؤثرات، وتلميحات البطاقات عند الطلب، واختيار شكل الأرقام.",
];

/** The card's lines in order (the contact line, when there is one, comes last). */
export const CARD_LINES: readonly Words[] = [FREE, OFFLINE, BACKUP, SERVER, FRIENDS_ONLY, ON_TABLET, ACCESS];

/** The contact line's words before the address itself. */
export const CONTACT_LEAD: Words = ["Questions or worries? Write to:", "لأي سؤال أو ملاحظة، راسلونا على:"];
