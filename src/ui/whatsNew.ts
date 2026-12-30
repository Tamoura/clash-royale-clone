/**
 * Two calm sheets over Home (S37), never over a battle, the tutorial or the
 * edition gate, and never two at once:
 *
 * - "What's new": one screen, led by pictures, shown once on this tablet
 *   for each update that changes something a child knows (NEWS below; add
 *   an update there and it shows once). A brand-new player never sees it:
 *   nothing they know has changed (settleNewsAtBoot).
 * - "Welcome back!": after a long gap on this tablet (meta/comeback.ts), it
 *   shows the cards and names that are new since then and offers a warm-up
 *   match against the computer. No gift, and it never says how long the
 *   child was away.
 *
 * One sheet per visit to Home, each short enough for one phone screen:
 * when both are due, Welcome back comes first and What's new waits for a
 * later visit (after the warm-up, say), never straight after it.
 *
 * The Ramadan and Eid greetings (S50, ui/festiveSheet.ts) are a third kind
 * of the same sheet: after Welcome back, before What's new (an update can
 * wait; a greeting belongs to its days).
 *
 * It mounts through Home's "battle-top" slot (registered before the New
 * cards sheet, which waits for it, as do the unlock moments and the
 * graphics note; a toast made while it is up waits too, components.ts
 * holdToasts, so the boot's messages never cover its foot). Closing it any way (Got it, the close button, Escape, a
 * tap outside, the warm-up) marks it seen; leaving Home under it (a friend's
 * invite link) takes it down unseen, so it comes back on the next Home.
 */
import type { AppCtx } from "../app/ctx";
import { onlineAllowed } from "../app/grownUps";
import { on } from "../app/hooks";
import { castLoaded } from "../render3d/cast/index";
import { registerHomeSlot } from "../app/slots";
import { DECK, type CardId } from "../game/cards";
import { dateKey } from "../game/daily";
import { tutorialDone } from "../game/tutorial";
import {
  comebackNews,
  lastPlayedNow,
  readLastPlayed,
  welcomeBackDue,
  writeLastPlayed,
  type ComebackNews,
  type ComebackStore,
} from "../meta/comeback";
import { isOwnedDeck, ownedSet } from "../meta/progress";
import { cardNameIn } from "../render/cardNames";
import { ARABIC } from "../render3d/theme";
import { makeCardCanvas } from "./cardFrame";
import { button, holdToasts, trapOrder } from "./components";
import { festiveBody, festiveTitle, FESTIVE_WORDS, markGreetingSeen, type FestiveGreeting } from "./festiveSheet";
import { festiveGreetingNow, wearEidCrest } from "./festiveWire";
import { giftArt } from "./giftLook";
import { playerCrestArt } from "./playerCrests";
import { icon, type IconName } from "./icons";
import { getPrefs, reducedMotion } from "./prefs";
import { speakerButton } from "./readAloud";
import { giftGuideShowing } from "./screens/chests";
import { LOAD_ICON } from "./screens/saveWords";
import { DIGIT_OPTIONS } from "./digitOptions";
import { codeAnimalSvg } from "./codeAnimals";
import { emoteSvg } from "./emoteArt";
import { ISLAMIC_LOOKS } from "../render3d/arenaLooks";
import { arenaPicture } from "./arenaArt";
import { TABS } from "./tabNames";
import { gatekeeperPortrait } from "./adventureArt";
import { NEWS_ADVENTURE } from "./adventureWords";
import { bannersTileArt } from "./bannersArt";
import "./styles/whatsnew.css";

/** The newest update this tablet has shown (device class: a one-time notice about this tablet). */
export const NEWS_SEEN_KEY = "cr-clone-news-seen";

/** A picture made of the game's own drawn icons, gift art and card art (no image files). */
export type NewsPic =
  | "tabs" | "grow" | "gift" | "sparks" | "camp" | "party" | "wardrobe"
  // Round 7 (the Golden Age): its courts' own colours, the Numbers choice,
  // the team colour up top on every troop, the animals in game codes.
  | "courts" | "digits" | "heads" | "animals"
  // Round 8 (both editions): Play a friend on Home with its square code,
  // players on one tablet, and Load a save in the Grown-ups corner.
  | "friend" | "players" | "corner"
  // Round 9 (the Golden Age): a landmark on an island in every arena's canal.
  | "landmark"
  // Round 9 (Classic): every arena a new place of its own; (both editions)
  // each arena's picture on the Trophy Trail.
  | "places" | "trailpics"
  // Round 9 (both editions): every spell card's new 3D picture.
  | "spells"
  // Round 9 (both editions): attack puzzles in Challenges, the Adventure
  // Trail's Gatekeepers.
  | "puzzles" | "adventure"
  // Round 9 (both editions): Four Banners on the Trail.
  | "banners"
  // Round 9 (both editions): the celebration on the field after a match.
  | "cheer"
  // Round 9 (both editions): Watch again on the Trail tab, Family turns.
  | "watch" | "family"
  // Round 10 (the Golden Age): two cards and an arena with names of our own.
  | "names"
  // Round 10 (both editions): the battle's healing hearts and dizzy swirls;
  // (Classic) the Gatekeepers' new jobs; (the Golden Age) the bow
  // lady's new look.
  | "effects" | "keepers" | "bowlook"
  | "newcards"
  // Round 11 (both editions): the lane shield of Friendly battles, the Big
  // Finish in Party modes, a head start a grown-up can give, and the theme
  // bots that lead with their own cards.
  | "shieldlane" | "finale" | "headstart" | "themebots"
  // Round 11 (both editions): Team up, two friends against the computer.
  | "team"
  // Round 11 (both editions): puzzles and a trail battle that start with a
  // fort standing (a tower with the builder's hammer).
  | "fort"
  // Round 12 (both editions): battles drawn anew (one of the new castles, hit).
  | "battlelook"
  // Round 13 (both editions): the lit street of the night arenas.
  | "nightstreet"
  // Round 14 (both editions): a troop that greets its player.
  | "hello";

export interface NewsItem {
  pic: NewsPic;
  /** [English, Arabic]: a few words. */
  title: readonly [string, string];
  /**
   * [English, Arabic]: eight words or fewer a sentence. Left out for a small
   * tile (a picture and its few words, two to a row under the others), so an
   * update with many changes still fits one phone screen.
   */
  line?: readonly [string, string];
  /** Shown in this edition only: a change the other edition never had. */
  edition?: "classic" | "golden";
  /**
   * Shown only while friend games are on (the Grown-ups corner's switch):
   * news of a Play a friend button that is not there would only puzzle.
   */
  online?: true;
}

export interface NewsUpdate {
  /** Stored once shown: never reuse one. */
  id: string;
  items: readonly NewsItem[];
}

/**
 * Every update that changed something a child knows, oldest first. Only
 * the newest with something for this edition shows; a child who missed
 * several sees that one. An update with nothing for an edition (round 7
 * changed only the Golden Age) shows nothing there.
 */
export const NEWS: readonly NewsUpdate[] = Object.freeze([
  {
    // Round 6: four tabs of our own, gifts that open right away, one coin and
    // no Shop; then, smaller: the Sparks colour, the Classic camp's new name
    // and look, Party modes and the Tower wardrobe.
    id: "2026-12-tabs-and-gifts",
    items: [
      {
        // The picture is the new tab bar itself, with the four names.
        pic: "tabs",
        title: ["New tabs", "أقسام جديدة"],
        line: ["The Crown Pass is in Trail.", "تذكرة التاج في الرحلة."],
      },
      {
        pic: "gift",
        title: ["Gifts open right away", "الهدايا تُفتح فورًا"],
        line: ["Every win brings a gift. No waiting.", "كل فوز يجلب هدية. بلا انتظار."],
      },
      {
        pic: "grow",
        title: ["Just gold, no Shop", "ذهب فقط، بلا متجر"],
        line: ["You lost nothing. Tap a card to grow it with gold.", "لم تخسر شيئًا. اضغط على بطاقة لترقيتها بالذهب."],
      },
      { pic: "sparks", title: ["New Sparks colour", "لون جديد للشرارات"] },
      // Classic only: the Golden Age camp kept its name and its look (المعسكر).
      { pic: "camp", title: ["New name: Bone Camp", "المعسكر"], edition: "classic" },
      { pic: "party", title: ["Party modes in Trail", "أنماط المرح في الرحلة"] },
      { pic: "wardrobe", title: ["Tower wardrobe in Me", "خزانة الأبراج في قسم أنا"] },
    ],
  },
  {
    // Round 7, the Golden Age only: each court in its own colour, and the
    // Numbers choice (١٢٣ or 123, in Settings); then, smaller: the team
    // colour up top on every troop, and the animals in game codes. Classic
    // changed nothing a child knows (its team circles' dark rim is a little
    // thicker), so Classic shows no sheet for it. Ramadan and Eid are never
    // announced ahead: they come on their own days.
    id: "2026-12-golden-colours-and-numbers",
    items: [
      {
        pic: "courts",
        title: ["Arenas in new colours", "ساحات بألوان جديدة"],
        line: ["Each arena has its own colour.", "لكل ساحة لونها الخاص."],
        edition: "golden",
      },
      {
        // The picture shows both choices, each in its own digits.
        pic: "digits",
        title: ["Numbers your way", "الأرقام كما تحب"],
        line: ["Choose them in Settings.", "اخترها من الإعدادات."],
        edition: "golden",
      },
      { pic: "heads", title: ["Your colour on their heads", "لون فريقك على الرؤوس"], edition: "golden" },
      { pic: "animals", title: ["Animals in game codes", "حيوانات في رموز المباريات"], edition: "golden" },
    ],
  },
  {
    // Round 8, both editions: what moved or appeared where a child looks.
    // Play a friend is a big button on Home now, with a square code a
    // friend's camera can read; siblings each keep their own game (Who is
    // playing? shows once a second player is added, from Me); then, smaller:
    // Load a save moved into the Grown-ups corner in Settings. The drawn emotes, the
    // Music choice and the rest are found where they always were.
    id: "2026-12-friends-and-players",
    items: [
      {
        // The picture is Home's two big buttons, Battle and Play a friend, and the square code.
        pic: "friend",
        title: ["Play a friend from Home", "العب مع صديق من الرئيسية"],
        line: ["Your friend can scan the code.", "صديقك يصوّر الرمز وينضمّ."],
        online: true,
      },
      {
        pic: "players",
        title: ["Players on one tablet", "لاعبون على جهاز واحد"],
        // «أنا» is the tab's name and also the word "I": quoted, and held to قسم by a no-break space, so it never stands alone on a line.
        // The same in English: "Me." held to "in", so the tab's name never ends up alone.
        line: ["Each keeps their own game. Add one in\u00a0Me.", "لكل لاعب لعبته. أضف لاعبًا من قسم «أنا»."],
      },
      // A small tile, so the sheet stays one screen on a 320 px phone at the biggest text.
      { pic: "corner", title: ["Load a save: in the Grown-ups corner", "تحميل الحفظ: في ركن الكبار"] },
    ],
  },
  {
    // Round 9, both editions: one sheet for everything a child will notice
    // this round. The three new things to play or watch for get a row with a
    // line; the rest are small tiles, two to a row, so the sheet stays one
    // phone screen (and its Got it stays in view where text is biggest).
    id: "2026-12-round-9",
    items: [
      {
        // S38. The picture: the first Gatekeeper's portrait (each edition its own) with a flag.
        pic: "adventure",
        title: NEWS_ADVENTURE.title,
        line: NEWS_ADVENTURE.line,
      },
      {
        // S41. The picture: four little banners planted on a hill (ui/bannersArt.ts).
        pic: "banners",
        title: ["Four Banners in Trail", "أربع رايات في الرحلة"],
        line: ["Four decks, no card twice. Plant banners!", "أربع تشكيلات بلا بطاقة مكررة. اغرس الرايات!"],
      },
      {
        // S16. The picture: a gold crown with the cheer emote's banner held high.
        pic: "cheer",
        title: ["Your King celebrates with you", "ملكك يحتفل معك"],
        line: ["Tap anywhere to see your rewards.", "اضغط في أي مكان لترى مكافآتك."],
      },
      // S06, the Golden Age: every arena has its own landmark on an island in
      // the canal, between the bridges (a fountain, a well, dyers' vats...).
      // معلَم carries its fatha so it never reads as مُعلِّم (a teacher).
      { pic: "landmark", title: ["Each arena has its own landmark", "لكل ساحة معلَمها"], edition: "golden" },
      // S06, Classic: the arenas are new places of our own (the Kite Workshop
      // up to the Kite Festival). The Arabic is never shown (Classic only) but
      // kept, as every line has both.
      { pic: "places", title: ["Every arena is a new place", "كل ساحة مكان جديد"], edition: "classic" },
      // S07: every spell card's new 3D picture (Classic: the Fireball and the
      // war horn; Golden Age: the war drums and the flask).
      { pic: "spells", title: ["New spell pictures", "صور جديدة للحيل"] },
      // S39: attack puzzles, a tower with the puzzle piece on it.
      { pic: "puzzles", title: ["Attack puzzles in Challenges", "ألغاز الهجوم في التحديات"] },
      // S06 (both editions): each arena's picture on the Trophy Trail.
      { pic: "trailpics", title: ["Arena pictures on the Trophy Trail", "صور الساحات في سلّم الكؤوس"] },
      // S43 Watch again, S42 Family turns.
      { pic: "watch", title: ["Watch your battles again", "شاهد معاركك مجددًا"] },
      { pic: "family", title: ["Family turns in Trail", "أدوار العائلة في الرحلة"] },
    ],
  },
  {
    // Round 10, one sheet for the whole round (what a child will see). The
    // Golden Age's two cards and its orchard arena have names of our own
    // (never a real corps, title or place at war); in both editions the
    // Sparks picture is a little flame of mint light (it was a four-point
    // spark: the game draws no star), a heal floats up as hearts and a
    // stunned troop shows yellow swirls (they were a plus and stars);
    // Classic's Gatekeepers live in the round 9 places, each portrait drawn
    // there; the Golden Age's bow lady has a new look (a lavender head
    // cover and a violet robe). Small tiles, so the sheet fits one phone
    // screen.
    //
    // Not here, on purpose: read-aloud and the Helper (both off until a
    // grown-up turns them on: a child would read about something they
    // cannot use, and ask for it), the lighter start and the rough spots
    // smoothed (nothing new to find), the quiet NEW marks (they say
    // themselves).
    id: "2026-12-round-10",
    items: [
      {
        pic: "names",
        title: ["New names", "أسماء جديدة"],
        line: ["Musket Bearer, Thunder Horseman, Pomegranate Orchards.", "حامل البندقية، فارس الرعد، بساتين الرمّان."],
        edition: "golden",
      },
      { pic: "sparks", title: ["A new Sparks picture", "صورة جديدة للشرارات"] },
      // A heart for a heal, swirls for a stunned troop. الدُّوار carries its
      // damma so it never reads as دوّار (spinning around).
      { pic: "effects", title: ["Healing hearts, dizzy swirls", "قلوب الشفاء ودوّامات الدُّوار"] },
      // Classic: Hazel keeps the lighthouse, Flint farms lavender, Cobb builds
      // treehouses, Wren mends boats. The Arabic is never shown (Classic only).
      // Each Gatekeeper's title now fits their place (Hazel, the Lighthouse Keeper): "new jobs" says what changed (round 10 review: "in the new places" did not).
      { pic: "keepers", title: ["Gatekeepers have new jobs", "لحرّاس البوابات أعمال جديدة"], edition: "classic" },
      // The Golden Age: the bow lady's new head cover and robe.
      { pic: "bowlook", title: ["A new look for the Bow Lady", "صاحبة القوس بحلّة جديدة"], edition: "golden" },
    ],
  },
  {
    // Round 11, the one battle-rules update (S44). Each round 11 track adds
    // what a child will notice here; this one says what the update means
    // for friend games: a friend on the older game cannot play this one
    // until they update too (the lobby says so kindly when it happens).
    // Only while friend games are on, like Play a friend's own news.
    id: "2026-12-round-11",
    items: [
      {
        // The picture is Play a friend's (Home's two buttons and the square code).
        pic: "friend",
        title: ["Playing a friend?", "تلعب مع صديق؟"],
        line: ["You both need the newest version.", "يحتاج كلاكما إلى أحدث إصدار."],
        online: true,
      },
      {
        // The three new cards' own pictures (S44, the new-cards track): the
        // Lamp Keeper, the Toymaker and the Kite Flyer in Classic; the
        // astronomer, the engineer and the falconer in the Golden Age.
        pic: "newcards",
        title: ["Three new cards", "ثلاث بطاقات جديدة"],
        line: ["Lamp Keeper, Toymaker and Kite Flyer.", "عالم الفلك والمهندسة والصقّار."],
      },
      {
        // Team up (S44): two friends' crests and a handshake, as Play a friend shows it.
        pic: "team",
        title: ["Team up with a friend", "العبا معًا كفريق"],
        line: ["Beat the computer together, in Play a friend.", "اهزما الكمبيوتر معًا، في «العب مع صديق»."],
        online: true,
      },
      // The twists-and-head-start track (S44): four small tiles, so the
      // sheet still fits one phone screen.
      { pic: "shieldlane", title: ["A lane shield against gentle bots", "درع المسار أمام الروبوت اللطيف"] },
      { pic: "finale", title: ["Big Finish in Party modes", "الختام الكبير في أنماط المرح"] },
      // A head start is given in Play a friend: only while friend games are on.
      { pic: "headstart", title: ["Give a friend a head start", "امنح صديقك انطلاقة أقوى"], online: true },
      { pic: "themebots", title: ["Sky Bot sends its flyers first", "روبوت السماء يرسل طائراته أولًا"] },
      // The content track (S44): new attack puzzles, and forts to break in
      // puzzles and on the Adventure Trail. A small tile.
      { pic: "fort", title: ["New puzzles: break a fort!", "ألغاز جديدة: اقتحم الحصن!"] },
    ],
  },
  {
    // Round 12: battles look new all over (castles, spells, hits, arena
    // floors) and nothing about the rules moved. One line says both, so no
    // child thinks their cards changed.
    id: "2026-12-round-12",
    items: [
      {
        // The picture: this edition's own new castle in your colour, a blow landing on it.
        // (No-break spaces keep the last sentence on one line.)
        pic: "battlelook",
        title: ["Battles have a new look", "المعارك بحلّة جديدة"],
        line: ["Castles, spells and arenas look new. Same\u00a0rules.", "القلاع والحيل والساحات بشكل جديد. والقواعد\u00a0كما\u00a0هي."],
      },
    ],
  },
  {
    // Round 13: the lamps and windows of the evenings glow, the night arenas
    // stand in a lit street, castle roofs shine, and the places behind the
    // far King look like themselves. Nothing to learn, so one line again.
    id: "2026-12-round-13",
    items: [
      {
        pic: "nightstreet",
        title: ["Lights on!", "أُضيئت الأنوار!"],
        line: ["Lit streets, shiny castles and prettier arenas.", "شوارع مضيئة وقلاع لامعة وساحات أجمل."],
      },
    ],
  },
  {
    // Round 14: your own troops turn round and greet you, and spells leave
    // them with funny faces. Nothing to learn, so one line again.
    id: "2026-12-round-14",
    items: [
      {
        pic: "hello",
        title: ["Your troops say hello!", "جنودك يلقون عليك التحية!"],
        line: ["They wave, smile and pull funny faces.", "يلوّحون ويبتسمون ولهم وجوه مضحكة."],
      },
    ],
  },
] as NewsUpdate[]);

/** Round 11's new cards, as the What's new picture shows them (S44). */
export const ROUND_11_CARDS: readonly CardId[] = Object.freeze(["lamp-keeper", "toymaker", "kite-flyer"] as CardId[]);

/** An update's items for one edition, in order (Play a friend's only while friend games are on). */
export function newsItemsFor(update: NewsUpdate, arabic: boolean = ARABIC, online: boolean = onlineAllowed()): NewsItem[] {
  const ed = arabic ? "golden" : "classic";
  return update.items.filter((i) => (!i.edition || i.edition === ed) && (!i.online || online));
}

/** The words the sheets use: [English, Arabic]. Eight words or fewer a sentence. */
export const SHEET_WORDS = Object.freeze({
  newsTitle: ["What's new", "ما الجديد"],
  welcomeTitle: ["Welcome back!", "أهلًا بعودتك!"],
  welcomeLead: ["Good to see you again.", "سعدنا برؤيتك من جديد."],
  newCards: ["New cards", "بطاقات جديدة"],
  newNames: ["New names", "أسماء جديدة"],
  wasName: ["Was", "كان اسمها"],
  warmUp: ["Warm-up match", "مباراة إحماء"],
  warmUpLine: ["A gentle match against the computer. No trophies.", "مباراة لطيفة ضد الكمبيوتر. بلا كؤوس."],
  gotIt: ["Got it", "حسنًا"],
  close: ["Close", "إغلاق"],
} as const satisfies Record<string, readonly [string, string]>);

/** The slice of Storage the sheets need (injectable for tests). */
export type SheetStore = ComebackStore;

function defaultStore(): SheetStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function read(store: SheetStore | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The newest update with something to show in this edition, or null when there is none. */
export function latestNews(news: readonly NewsUpdate[] = NEWS, arabic: boolean = ARABIC): NewsUpdate | null {
  for (let i = news.length - 1; i >= 0; i--) if (newsItemsFor(news[i], arabic).length > 0) return news[i];
  return null;
}

/**
 * The update to show on this tablet, or null (seen already, or unreadable
 * storage: never nag). A later update seen in the other edition counts as
 * seen here too, so switching editions never brings an older one back.
 */
export function newsDue(store: SheetStore | null, news: readonly NewsUpdate[] = NEWS, arabic: boolean = ARABIC): NewsUpdate | null {
  const latest = latestNews(news, arabic);
  if (!latest || !store) return null;
  try {
    const seenAt = news.findIndex((u) => u.id === store.getItem(NEWS_SEEN_KEY));
    return seenAt >= news.indexOf(latest) ? null : latest;
  } catch {
    return null;
  }
}

export function markNewsSeen(store: SheetStore | null, id: string): void {
  try {
    store?.setItem(NEWS_SEEN_KEY, id);
  } catch {
    // storage full or blocked: it may show again, which is harmless
  }
}

/**
 * At boot, before a first-time player can finish the guided battle: a
 * player who has never played here knows nothing that changed, so the
 * current update counts as seen for them. `played`: the guided battle was
 * done before this boot (an existing player, or a save loaded here).
 */
export function settleNewsAtBoot(store: SheetStore | null, played: boolean, news: readonly NewsUpdate[] = NEWS): void {
  // The newest of all, whatever the edition: nothing changed for them in either.
  const newest = news.length > 0 ? news[news.length - 1] : null;
  if (!newest || played || read(store, NEWS_SEEN_KEY) !== null) return;
  markNewsSeen(store, newest.id);
}

/** Every collectible card's name in this edition, in catalogue order. */
export function cardNamesNow(arabic: boolean = ARABIC): [string, string][] {
  return DECK.map((id) => [id, cardNameIn(id, arabic)]);
}

/** What one Home visit shows: Welcome back (it comes first), a Ramadan or Eid greeting, What's new, or nothing. */
export type SheetPlan =
  | { kind: "welcome"; comeback: ComebackNews }
  | { kind: "festive"; greet: FestiveGreeting }
  | { kind: "news"; news: NewsUpdate }
  | null;

/**
 * Decide this Home visit's sheet from the tablet's own records. `greet`: a
 * Ramadan or Eid greeting due now (festiveSheet.ts greetingDue), if any.
 */
export function planSheet(
  store: SheetStore | null,
  today: string,
  arabic: boolean = ARABIC,
  greet: FestiveGreeting | null = null,
): SheetPlan {
  const rec = readLastPlayed(store);
  if (welcomeBackDue(rec, today)) {
    return { kind: "welcome", comeback: comebackNews(rec, cardNamesNow(arabic), arabic ? "arabic" : "normal") };
  }
  if (greet) return { kind: "festive", greet };
  const news = newsDue(store, NEWS, arabic);
  return news ? { kind: "news", news } : null;
}

/** Remember today on this tablet (cheap when nothing changed). */
export function noteVisit(store: SheetStore | null, today: string, arabic: boolean = ARABIC): void {
  const now = lastPlayedNow(today, cardNamesNow(arabic), arabic ? "arabic" : "normal");
  const rec = readLastPlayed(store);
  if (rec && rec.day === now.day && rec.ed === now.ed && JSON.stringify(rec.names) === JSON.stringify(now.names)) return;
  writeLastPlayed(store, now);
}

/** Is one of the sheets on screen now? (The New cards sheet and the unlock moments wait for it.) */
export function homeSheetOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector(".wn-backdrop") !== null;
}

// ---- The pictures ---------------------------------------------------------------

/** The courts the "courts" picture shows: the first three on the Golden Age's trail. */
const COURT_PICS = ["courtyard", "oasis", "dunes"] as const;

/**
 * A head in a turban: the outer roll sand, the middle roll your team's
 * colour (blue; the colour-blind pair's blue too, via --wn-team). Plain
 * cloth with no mark, as the troops wear it.
 */
const TEAM_HEAD_SVG =
  '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<circle stroke="#1a1030" stroke-width="1.6" fill="#d9a06b" cx="12" cy="15" r="6"/>' +
  '<path stroke="#1a1030" stroke-width="1.6" stroke-linejoin="round" fill="#efe2c4" d="M4.6 11.6C4.6 6.4 8 3.8 12 3.8s7.4 2.6 7.4 7.8z"/>' +
  '<path stroke="#1a1030" stroke-width="1.6" stroke-linejoin="round" fill="var(--wn-team, #3b82f6)" d="M4.2 11.8c2.4-2 5-2.8 7.8-2.8s5.4.8 7.8 2.8l-.9 2c-2.2-1.6-4.5-2.2-6.9-2.2s-4.7.6-6.9 2.2z"/>' +
  '<circle fill="#1a1030" cx="9.8" cy="16" r=".9"/><circle fill="#1a1030" cx="14.2" cy="16" r=".9"/>' +
  "</svg>";

/**
 * A canal between two bridges' gold arches, and on its island the Training
 * Ground's landmark: a round fountain between two clipped hedges (drawn,
 * no image file).
 */
const LANDMARK_SVG =
  '<svg class="ui-icon" viewBox="0 0 48 40" aria-hidden="true" focusable="false">' +
  // The court on both banks, the canal across, its tiled edges.
  '<rect x="0" y="0" width="48" height="40" fill="#9e8a5d"/>' +
  '<rect x="0" y="11" width="48" height="18" fill="#2a8ee0"/>' +
  '<rect x="0" y="10" width="48" height="2" fill="#1aa3a0"/><rect x="0" y="28" width="48" height="2" fill="#1aa3a0"/>' +
  // The two bridges crossing it: pale decks with brass rails.
  '<rect stroke="#1a1030" stroke-width="1.2" fill="#d8c29a" x="2" y="7" width="7" height="26"/>' +
  '<rect stroke="#1a1030" stroke-width="1.2" fill="#d8c29a" x="39" y="7" width="7" height="26"/>' +
  '<path stroke="#a8843e" stroke-width="1.4" d="M3.4 8v24M7.6 8v24M40.4 8v24M44.6 8v24"/>' +
  // The island between them: a fountain between two clipped hedges.
  '<rect stroke="#1a1030" stroke-width="1.4" fill="#cbb38a" x="12" y="15" width="24" height="10" rx="5"/>' +
  '<rect stroke="#1a1030" stroke-width="1" fill="#3f7f3a" x="14.5" y="17" width="5" height="6" rx="1"/>' +
  '<rect stroke="#1a1030" stroke-width="1" fill="#3f7f3a" x="28.5" y="17" width="5" height="6" rx="1"/>' +
  '<circle stroke="#1a1030" stroke-width="1.2" fill="#1a8a84" cx="24" cy="20" r="4.4"/>' +
  '<circle fill="#7fd8e0" cx="24" cy="20" r="2.6"/><circle fill="#e8dcc0" cx="24" cy="20" r="1"/>' +
  "</svg>";

/** A picture drawn wide, across the row under its title (the tab bar, with its names; Home's two big buttons). */
export const WIDE_PICS: ReadonlySet<NewsPic> = new Set<NewsPic>(["tabs", "friend"]);

/**
 * A square code as a picture: the three corner squares and a sprinkle of
 * dots, drawn (not a real code, so it reads as nothing if a camera tries).
 */
const SQUARE_CODE_SVG = ((): string => {
  const n = 17;
  const finder = (x: number, y: number): string =>
    `<rect x="${x}" y="${y}" width="5" height="5" fill="none" stroke="#1a1030" stroke-width="1"/><rect x="${x + 1.5}" y="${y + 1.5}" width="2" height="2" fill="#1a1030"/>`;
  let dots = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const inFinder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      if (inFinder || (x * 7 + y * 11 + x * y) % 3 !== 0) continue;
      dots += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    `<svg class="wn-code" viewBox="-1 -1 ${n + 2} ${n + 2}" aria-hidden="true" focusable="false">` +
    `<rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" rx="1" fill="#ffffff"/>` +
    finder(0.5, 0.5) +
    finder(n - 5.5, 0.5) +
    finder(0.5, n - 5.5) +
    `<path fill="#1a1030" d="${dots}"/>` +
    `</svg>`
  );
})();

/**
 * A stunned troop's yellow swirl (round 10; it was three stars): one line
 * curling in, drawn with curves (no arc-only ring, no star).
 */
export const DIZZY_SWIRL_SVG =
  `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">` +
  `<path fill="none" stroke="#1a1030" stroke-width="4.2" stroke-linecap="round" d="M12.6 12.4C12.6 11 10.6 11.2 10.6 12.8C10.6 15 14.4 15.2 15 12.4C15.6 9 12.4 7.2 9.6 8.4C6.4 9.8 6.2 14.8 8.8 17C11.6 19.4 17.6 18.6 19 14"/>` +
  `<path fill="none" stroke="#ffd23f" stroke-width="2.2" stroke-linecap="round" d="M12.6 12.4C12.6 11 10.6 11.2 10.6 12.8C10.6 15 14.4 15.2 15 12.4C15.6 9 12.4 7.2 9.6 8.4C6.4 9.8 6.2 14.8 8.8 17C11.6 19.4 17.6 18.6 19 14"/>` +
  `</svg>`;

/**
 * One of round 12's castles as a battle shows it, in your team's colour (the
 * Golden Age: ribbed domes over striped stone; Classic: tiled cones), with a
 * blow landing on its corner in a round-lobed puff.
 */
const castleSvg = (golden: boolean): string => {
  const ink = 'stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round"';
  const team = "var(--wn-team, #3b82f6)";
  const stone = golden ? "#f0dfb8" : "#efe3cc";
  const roof = (x: number): string =>
    golden
      ? `<path ${ink} fill="${team}" d="M${x - 5} 15C${x - 6.4} 9.6 ${x - 2} 8.4 ${x} 5C${x + 2} 8.4 ${x + 6.4} 9.6 ${x + 5} 15z"/><path stroke="#1a1030" stroke-opacity=".35" fill="none" d="M${x - 2} 14.4C${x - 2.6} 11 ${x - 1} 9 ${x} 7M${x + 2} 14.4C${x + 2.6} 11 ${x + 1} 9 ${x} 7"/>`
      : `<path ${ink} fill="${team}" d="M${x - 6} 15L${x} 4L${x + 6} 15z"/><path stroke="#1a1030" stroke-opacity=".35" fill="none" d="M${x - 3.8} 11.4h7.6"/>`;
  const turret = (x: number): string =>
    `<path ${ink} fill="${stone}" d="M${x - 4} 15h8v18h-8z"/>` + (golden ? `<path fill="#d8a860" d="M${x - 3.3} 19h6.6v2.4h-6.6zM${x - 3.3} 25h6.6v2.4h-6.6z"/>` : "") + `<path fill="#ffce5a" d="M${x - 1} 16.6h2v2.6h-2z"/>` + roof(x);
  const lobes = [[36, 24, 4.4], [40.6, 21.4, 3.4], [41.6, 26.4, 3.2], [37, 28.8, 3], [33.4, 20.6, 2.8]] as const;
  const puff = (grow: number, fill: string): string => lobes.map(([x, y, r]) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r + grow}"/>`).join("");
  return (
    '<svg class="ui-icon" viewBox="0 0 48 40" aria-hidden="true" focusable="false">' +
    `<rect width="48" height="40" fill="${golden ? "#d3b27a" : "#79bf46"}"/><path fill="${golden ? "#bd985f" : "#5ba338"}" d="M0 29C14 24 30 38 48 31V40H0z"/>` +
    `<path ${ink} fill="${stone}" d="M13 20h20v14H13z"/><path fill="${team}" d="M13.6 30.6h18.8v2.6H13.6z"/><path ${ink} fill="#8a5a30" d="M20 34v-6a3 3 0 0 1 6 0v6z"/>` +
    turret(12) + turret(34) +
    puff(1.3, "#1a1030") + puff(0, "#ffc53a") + '<circle fill="#fff4d8" cx="37.6" cy="24.4" r="3.6"/>' +
    "</svg>"
  );
};

/**
 * Round 13's street at night: two houses with their windows lit, a lamp and a
 * full moon (the Golden Age: a flat roof and a dome; Classic: tiled gables).
 * Windows are plain, without bars that could make a cross.
 */
const streetSvg = (golden: boolean): string => {
  const ink = 'stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round"';
  const glow = "#ffd873";
  const win = (x: number, y: number): string =>
    golden
      ? `<path fill="${glow}" d="M${x} ${y + 5}v-3a2 2 0 0 1 4 0v3z"/>`
      : `<rect fill="${glow}" x="${x}" y="${y}" width="4" height="5" rx=".8"/>`;
  const houses = golden
    ? `<path ${ink} fill="#2fb3a6" d="M5 17C5 12.6 8 11.4 11 8.4C14 11.4 17 12.6 17 17z"/><path ${ink} fill="#d9a878" d="M3 17h16v18H3z"/><path ${ink} fill="#c98f86" d="M28 14h17v21H28z"/><path fill="#f3d9b0" d="M27.4 12.8h18.2v2.4H27.4z"/>`
    : `<path ${ink} fill="#c98468" d="M3 19h16v16H3z"/><path ${ink} fill="#7a5cc0" d="M1.4 19L11 8.6L20.6 19z"/><path ${ink} fill="#5f86c9" d="M28 17h17v18H28z"/><path ${ink} fill="#2f9aa0" d="M26.4 17L36.5 6.6L46.6 17z"/>`;
  return (
    '<svg class="ui-icon" viewBox="0 0 48 40" aria-hidden="true" focusable="false">' +
    '<rect width="48" height="40" fill="#24377f"/><circle fill="#5a72c4" cx="23.5" cy="8" r="6"/><circle fill="#fdf3d6" cx="23.5" cy="8" r="4"/>' +
    '<path fill="#5a4a94" d="M0 34h48v6H0z"/>' + houses +
    win(6, 21) + win(12, 21) + win(31, 19) + win(38, 19) + win(31, 27) +
    `<path ${ink} fill="#8a5a30" d="M9 35v-4a2 2 0 0 1 4 0v4zM38 35v-5a2.4 2.4 0 0 1 4.8 0v5z"/>` +
    '<path stroke="#1a1030" stroke-width="1.6" stroke-linecap="round" d="M23.5 37V24"/><circle fill="#ffc53a" fill-opacity=".35" cx="23.5" cy="22" r="6"/><circle fill="#fff4d8" stroke="#1a1030" stroke-width="1.2" cx="23.5" cy="22" r="2.8"/>' +
    "</svg>"
  );
};

/**
 * Round 14's greeting: a smiling troop of this edition in your team's colour
 * (Classic: a round helmet; the Golden Age: a rolled turban) with one arm up,
 * two short strokes beside the waving hand.
 */
const helloSvg = (golden: boolean): string => {
  const ink = 'stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"';
  const team = "var(--wn-team, #3b82f6)";
  const skin = golden ? "#c98a5a" : "#f0c39a";
  const hat = golden
    ? `<path ${ink} fill="${team}" d="M14.4 13C14.4 6.6 18.6 4.4 23 4.4S31.6 6.6 31.6 13z"/><path ${ink} fill="#f3e6c8" d="M12.6 14.6C12.6 11.4 16 11 23 11S33.4 11.4 33.4 14.6C33.4 16.8 29 16.4 23 16.4S12.6 16.8 12.6 14.6z"/>`
    : `<path ${ink} fill="#c9cfdc" d="M12.8 15.4C12.8 8 17.4 4.6 23 4.6S33.2 8 33.2 15.4z"/><path ${ink} fill="#ffce5a" d="M12.2 14.2h21.6v2.6H12.2z"/>`;
  return (
    '<svg class="ui-icon" viewBox="0 0 48 40" aria-hidden="true" focusable="false">' +
    `<rect width="48" height="40" fill="${golden ? "#d3b27a" : "#79bf46"}"/><path fill="${golden ? "#bd985f" : "#5ba338"}" d="M0 34h48v6H0z"/>` +
    `<path fill="none" stroke="#1a1030" stroke-width="6" stroke-linecap="round" d="M31 30L38.6 18"/><path fill="none" stroke="${team}" stroke-width="3.6" stroke-linecap="round" d="M31 30L38.6 18"/>` +
    `<path ${ink} fill="${team}" d="M13.4 38C13.4 30 17 27 23 27S32.6 30 32.6 38z"/><circle ${ink} fill="${skin}" cx="39.6" cy="15.6" r="3.4"/>` +
    `<circle ${ink} fill="${skin}" cx="23" cy="18.6" r="9.4"/>` + hat +
    '<circle fill="#1a1030" cx="19.4" cy="20" r="1.7"/><circle fill="#1a1030" cx="26.6" cy="20" r="1.7"/><path fill="#7a2a2a" stroke="#1a1030" stroke-width="1" stroke-linejoin="round" d="M19.6 23h6.8C26.2 26.2 19.8 26.2 19.6 23z"/>' +
    '<path fill="none" stroke="#fff4d8" stroke-width="1.8" stroke-linecap="round" d="M44.4 12.4L46 10.4M35.6 10.6L34.8 8.2"/>' +
    "</svg>"
  );
};

/** How long a picture of the modelled characters waits for them before it shows the simpler figures (ms). */
export const CAST_PICTURE_WAIT_MS = 2500;

/**
 * Card pictures that show a modelled character's look (the bow lady's new
 * look, the renamed cards). Round 10 review: the sheet was drawn before the
 * modelled characters (the pack) were in, so it showed the simpler backup
 * figures, the bow lady in her old colours, and kept them. Now, while the
 * pack is still coming, the picture waits for it (up to
 * CAST_PICTURE_WAIT_MS, then the simpler figure shows), and is drawn again
 * the moment it lands (castArrived) while the sheet is still up. A sheet
 * closed meanwhile is left alone.
 */
function castPictures(box: HTMLElement, draw: () => HTMLElement[]): void {
  const show = (): void => box.replaceChildren(...draw());
  if (castLoaded()) {
    show();
    return;
  }
  let shown = false;
  const timer = setTimeout(() => {
    if (shown || !box.isConnected) return;
    shown = true;
    show();
  }, CAST_PICTURE_WAIT_MS);
  const off = on("castArrived", () => {
    off();
    clearTimeout(timer);
    // Only while the sheet is up (it is on the page from right after it is built).
    if (!box.isConnected) return;
    shown = true;
    show();
  });
}

function newsPic(pic: NewsPic, portrait: (id: CardId, size: number) => HTMLElement, tr: (en: string, ar: string) => string): HTMLElement {
  const box = document.createElement("span");
  box.className = `wn-pic wn-pic--${pic}`;
  box.setAttribute("aria-hidden", "true");
  if (pic === "tabs") {
    // The new tab bar as the foot of the screen shows it: each tab's own
    // picture and name, Battle lit (the same list the real bar is built from).
    for (const [id, ic, en, ar] of TABS) {
      const tab = document.createElement("i");
      tab.className = "wn-tab" + (id === "battle" ? " is-on" : "");
      tab.innerHTML = icon(ic);
      const name = document.createElement("span");
      name.textContent = tr(en, ar);
      tab.appendChild(name);
      box.appendChild(tab);
    }
  } else if (pic === "sparks") {
    // The Sparks bar in its new mint, as a battle shows it: the spark and a filling bar.
    box.innerHTML = `<i class="wn-sparkdrop">${icon("elixir")}</i><i class="wn-sparkbar"><i class="wn-sparkbar__fill"></i></i>`;
  } else if (pic === "grow") {
    box.innerHTML = `<i class="wn-card">${icon("cards")}</i><i class="wn-up">${icon("upgrade")}</i><i class="wn-coin">${icon("coin")}</i>`;
  } else if (pic === "gift") {
    box.appendChild(giftArt("small", "wn-gift"));
  } else if (pic === "camp") {
    // The card's own new picture: the camp tent.
    box.appendChild(portrait("tombstone", 80));
  } else if (pic === "names") {
    // The two renamed cards, side by side, as their cards show them.
    castPictures(box, () => (["musketeer", "mega-knight"] as CardId[]).map((id) => portrait(id, 30)));
  } else if (pic === "effects") {
    // A heal's heart beside a stunned troop's swirl, as a battle shows them.
    box.innerHTML = `<i class="wn-big">${icon("heart")}</i><i class="wn-big">${DIZZY_SWIRL_SVG}</i>`;
  } else if (pic === "keepers") {
    // The first Gatekeeper (Hazel) at her lighthouse, as the Trail draws her now.
    box.innerHTML = `<i class="wn-big wn-portrait">${gatekeeperPortrait("gk1", ARABIC)}</i>`;
  } else if (pic === "newcards") {
    // Round 11's three new cards, side by side, as their cards show them.
    castPictures(box, () => ROUND_11_CARDS.map((id) => portrait(id, 30)));
  } else if (pic === "bowlook") {
    // The bow lady's own card picture, in her new look.
    castPictures(box, () => [portrait("princess", 30)]);
  } else if (pic === "courts") {
    // The first three Golden Age courts in their new colours, each with your team's circle.
    for (const id of COURT_PICS) {
      const court = document.createElement("i");
      court.className = "wn-court";
      court.dataset.court = id;
      court.style.background = ISLAMIC_LOOKS[id].islamic?.plaster ?? "";
      const disc = document.createElement("i");
      disc.className = "wn-court__disc";
      court.appendChild(disc);
      box.appendChild(court);
    }
  } else if (pic === "digits") {
    // The Numbers row's two choices, each written in the digits it picks.
    box.innerHTML = `<i class="wn-abacus">${icon("abacus")}</i>`;
    const chips = document.createElement("i");
    chips.className = "wn-digits";
    for (const o of DIGIT_OPTIONS) {
      const chip = document.createElement("i");
      chip.textContent = o.label;
      chips.appendChild(chip);
    }
    box.appendChild(chips);
  } else if (pic === "heads") {
    // A head in a turban whose middle roll is your team's colour (plain cloth, no marks).
    box.innerHTML = `<i class="wn-big">${TEAM_HEAD_SVG}</i>`;
  } else if (pic === "animals") {
    // One of the game codes' own animal pictures.
    box.innerHTML = codeAnimalSvg("LION", "wn-big");
  } else if (pic === "friend") {
    // Home's Battle tab as it is now: Battle, and under it the big Play a
    // friend button (the same words and pictures), beside the square code
    // the lobby shows for a friend's camera.
    const row = document.createElement("i");
    row.className = "wn-homerow";
    const battle = document.createElement("i");
    battle.className = "wn-homebtn wn-homebtn--battle";
    battle.innerHTML = icon("sword");
    const bl = document.createElement("span");
    bl.textContent = tr("Battle", "قتال");
    battle.appendChild(bl);
    const friend = document.createElement("i");
    friend.className = "wn-homebtn wn-homebtn--friend";
    friend.innerHTML = icon("users");
    const fl = document.createElement("span");
    fl.textContent = tr("Play a friend", "العب مع صديق");
    friend.appendChild(fl);
    row.append(battle, friend);
    const code = document.createElement("i");
    code.className = "wn-codebox";
    code.innerHTML = SQUARE_CODE_SVG;
    box.append(row, code);
  } else if (pic === "players") {
    // Two of the players' own badges, side by side (the kite and the lion).
    box.innerHTML = playerCrestArt(0, "wn-crest") + playerCrestArt(3, "wn-crest");
  } else if (pic === "landmark") {
    // The canal between two bridges, the Training Ground's fountain on its island.
    box.innerHTML = `<i class="wn-landmark">${LANDMARK_SVG}</i>`;
  } else if (pic === "places") {
    // Classic's first new place as the Trophy Trail draws it: the Kite Workshop.
    box.innerHTML = arenaPicture("training-camp", false, "wn-arena");
  } else if (pic === "trailpics") {
    // One arena's picture, as the Trail's gate banner shows it: the Golden Age's
    // fountain court, Classic's kite festival.
    box.innerHTML = arenaPicture(ARABIC ? "training-camp" : "legendary-peak", ARABIC, "wn-arena");
  } else if (pic === "spells") {
    // Two of the new spell pictures, as their cards show them.
    for (const id of (ARABIC ? ["rage", "heal"] : ["fireball", "rage"]) as CardId[]) box.appendChild(portrait(id, 30));
  } else if (pic === "puzzles") {
    // A tower with the Challenges' puzzle piece on it.
    box.innerHTML = `<i class="wn-big">${icon("tower")}</i><i class="wn-lockbadge">${icon("puzzle")}</i>`;
  } else if (pic === "fort") {
    // A tower with the builder's hammer on it (the trail's fort picture).
    box.innerHTML = `<i class="wn-big">${icon("tower")}</i><i class="wn-lockbadge">${icon("hammer")}</i>`;
  } else if (pic === "adventure") {
    // The first Gatekeeper (this edition's own), with the trail's flag.
    box.innerHTML = `<i class="wn-big wn-portrait">${gatekeeperPortrait("gk1", ARABIC)}</i><i class="wn-lockbadge">${icon("flag")}</i>`;
  } else if (pic === "banners") {
    // Four little banners planted on a hill, as on the Trail's tile.
    box.innerHTML = `<i class="wn-big">${bannersTileArt(4)}</i>`;
  } else if (pic === "cheer") {
    // A gold crown, with the cheer emote's banner held high on its badge.
    box.innerHTML = `<i class="wn-big">${icon("crown-filled")}</i><i class="wn-lockbadge">${emoteSvg("cheer", ARABIC)}</i>`;
  } else if (pic === "watch") {
    // The Trail tile's TV, with a play mark.
    box.innerHTML = `<i class="wn-big">${icon("tv")}</i><i class="wn-lockbadge">${icon("play")}</i>`;
  } else if (pic === "family") {
    // Two of the players' own badges (the flower and the boat) and the family's crown.
    box.innerHTML = playerCrestArt(1, "wn-crest") + playerCrestArt(6, "wn-crest") + `<i class="wn-lockbadge">${icon("crown-filled")}</i>`;
  } else if (pic === "shieldlane") {
    // The lane shield's own button picture: a round shield.
    box.innerHTML = `<i class="wn-big">${icon("shield")}</i>`;
  } else if (pic === "finale") {
    // The Big Finish's party picture (an hourglass) with the Sparks drop.
    box.innerHTML = `<i class="wn-big">${icon("hourglass")}</i><i class="wn-lockbadge">${icon("elixir")}</i>`;
  } else if (pic === "headstart") {
    // The head start's white running rabbit on its own, as the lobby's
    // choice, the battle's pill and Family turns show it (round 11 review:
    // a Sparks badge covered all but its ears).
    box.innerHTML = `<i class="wn-big">${icon("rabbit")}</i>`;
  } else if (pic === "themebots") {
    // A wing, for the Sky Bot's flyers.
    box.innerHTML = `<i class="wn-big">${icon("wing")}</i>`;
  } else if (pic === "team") {
    // Two friends' crests side by side, with Team up's handshake.
    box.innerHTML = `<i class="wn-big">${icon("crest-3")}</i><i class="wn-big">${icon("crest-8")}</i><i class="wn-lockbadge">${icon("handshake")}</i>`;
  } else if (pic === "battlelook") {
    box.innerHTML = `<i class="wn-landmark">${castleSvg(ARABIC)}</i>`;
  } else if (pic === "nightstreet") {
    box.innerHTML = `<i class="wn-landmark">${streetSvg(ARABIC)}</i>`;
  } else if (pic === "hello") {
    box.innerHTML = `<i class="wn-landmark">${helloSvg(ARABIC)}</i>`;
  } else if (pic === "corner") {
    // The Load a save picture with the Grown-ups corner's lock on it.
    box.innerHTML = `<i class="wn-big">${LOAD_ICON}</i><i class="wn-lockbadge">${icon("lock")}</i>`;
  } else {
    // One of the game's icons, big: Party modes' flags, a tower.
    const ic: IconName = pic === "party" ? "bunting" : "tower";
    box.innerHTML = `<i class="wn-big">${icon(ic)}</i>`;
  }
  // A picture with a badge: the badge sits small in its corner, so the
  // picture behind it shows (round 11 review: on a small tile it hid most of it).
  if (box.innerHTML.includes("wn-lockbadge")) box.classList.add("wn-pic--badged");
  return box;
}

// ---- The sheet ------------------------------------------------------------------------

/** What the sheet needs from the app. */
export interface SheetDeps {
  tr: (en: string, ar: string) => string;
  /** The warm-up match against the computer (the sheet has closed itself). */
  startWarmUp: () => void;
  /** Card art (defaults to the card frame canvas; tests pass a stub). */
  portrait?: (id: CardId, size: number) => HTMLElement;
  /** The Eid greeting's button: put the Eid crest on the child's towers (the sheet has closed itself). */
  wearCrest?: () => void;
}

export interface HomeSheet {
  root: HTMLElement;
  /** Take it down without marking anything seen (Home was left under it). */
  dispose(): void;
}

/**
 * Build the sheet for `plan` (not yet on the page). `onClosed` runs once,
 * whichever way the child closes it: that is when it counts as seen.
 */
export function buildHomeSheet(deps: SheetDeps, plan: NonNullable<SheetPlan>, onClosed: (warmUp: boolean) => void): HomeSheet {
  const { tr } = deps;
  const w = (k: keyof typeof SHEET_WORDS): string => {
    const [en, ar] = SHEET_WORDS[k];
    return tr(en, ar);
  };
  const portrait = deps.portrait ?? ((id: CardId, size: number) => makeCardCanvas(id, { style: "tile", size, pips: true }));
  const root = document.createElement("div");
  root.className = "wn-backdrop";
  root.dir = ARABIC ? "rtl" : "ltr";
  // The pictures' team colour follows the child's palette (Settings, Team colours).
  root.style.setProperty("--wn-team", getPrefs().teamPalette === "cb" ? "var(--team-player-cb)" : "var(--team-player)");
  root.classList.toggle("wn-calm", reducedMotion());
  const sheet = document.createElement("section");
  const welcome = plan.kind === "welcome";
  const festive = plan.kind === "festive" ? plan.greet : null;
  sheet.className = "wn-sheet" + (welcome ? " is-welcome" : "") + (festive ? ` is-festive is-${festive.kind}` : "");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wn-title");
  root.appendChild(sheet);

  let closed = false;
  const keys = new AbortController();
  const takeDown = (): boolean => {
    if (closed) return false;
    closed = true;
    keys.abort();
    root.remove();
    return true;
  };
  const close = (warmUp = false): void => {
    if (takeDown()) onClosed(warmUp);
  };
  document.addEventListener(
    "keydown",
    (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        close();
      } else if (ev.key === "Tab") {
        const items = Array.from(sheet.querySelectorAll<HTMLElement>("button:not([disabled])"));
        const next = trapOrder(items.length, items.indexOf(document.activeElement as HTMLElement), ev.shiftKey);
        ev.preventDefault();
        if (next >= 0) items[next].focus();
      }
    },
    { capture: true, signal: keys.signal },
  );
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close();
  });

  // Head: a picture, the title, a close button.
  const head = document.createElement("header");
  head.className = "wn-head";
  const mark = document.createElement("span");
  mark.className = "wn-mark";
  mark.innerHTML = icon(festive?.kind === "ramadan" ? "lantern" : welcome || festive ? "heart" : "sparkle");
  const title = document.createElement("h2");
  title.id = "wn-title";
  title.className = "wn-title";
  title.textContent = festive ? festiveTitle(festive, tr) : welcome ? w("welcomeTitle") : w("newsTitle");
  const x = document.createElement("button");
  x.type = "button";
  x.className = "wn-x";
  x.setAttribute("aria-label", w("close"));
  x.innerHTML = icon("close");
  x.addEventListener("click", () => close());
  // Read-aloud (S53): one speaker by the title reads the whole sheet, each line in turn.
  const said: Element[] = [title];
  const say = speakerButton({ id: `sheet.${plan.kind}`, read: () => said, className: "wn-say" });
  head.append(...(say ? [mark, title, say, x] : [mark, title, x]));
  sheet.appendChild(head);

  if (plan.kind === "festive") {
    const body = festiveBody(plan.greet, tr);
    said.push(body);
    sheet.appendChild(body);
  } else if (plan.kind === "welcome") {
    const lead = document.createElement("p");
    lead.className = "wn-lead";
    lead.textContent = w("welcomeLead");
    sheet.appendChild(lead);
    said.push(lead);
    const { newCards, renamed } = plan.comeback;
    if (newCards.length > 0) {
      sheet.appendChild(subhead(w("newCards"), said));
      const row = document.createElement("ul");
      row.className = "wn-cards";
      for (const id of newCards.slice(0, 4) as CardId[]) {
        const li = document.createElement("li");
        li.className = "wn-cardpic";
        li.dataset.card = id;
        li.appendChild(portrait(id, 64));
        const name = document.createElement("span");
        name.textContent = cardNameIn(id, ARABIC);
        li.appendChild(name);
        said.push(name);
        row.appendChild(li);
      }
      sheet.appendChild(row);
    }
    if (renamed.length > 0) {
      sheet.appendChild(subhead(w("newNames"), said));
      const list = document.createElement("ul");
      list.className = "wn-names";
      for (const r of renamed.slice(0, 4)) {
        const li = document.createElement("li");
        li.className = "wn-name";
        li.dataset.card = r.id;
        li.appendChild(portrait(r.id as CardId, 44));
        const text = document.createElement("span");
        text.className = "wn-name__text";
        const now = document.createElement("b");
        now.textContent = r.to;
        const was = document.createElement("small");
        was.textContent = `${w("wasName")}: ${r.from}`;
        text.append(now, was);
        said.push(now, was);
        li.appendChild(text);
        list.appendChild(li);
      }
      sheet.appendChild(list);
    }
  } else {
    // The changes a child must know, one row each; then the smaller news
    // as small tiles, two to a row, so the whole update fits one screen.
    const items = newsItemsFor(plan.news);
    const list = document.createElement("ul");
    list.className = "wn-list";
    const more = document.createElement("ul");
    more.className = "wn-more";
    for (const item of items) {
      const li = document.createElement("li");
      const wide = WIDE_PICS.has(item.pic);
      li.className = "wn-item" + (item.line ? "" : " wn-item--small") + (wide ? " wn-item--wide" : "");
      li.dataset.pic = item.pic;
      const pic = newsPic(item.pic, portrait, tr);
      if (!wide) li.appendChild(pic);
      const text = document.createElement("span");
      text.className = "wn-item__text";
      const b = document.createElement("b");
      b.textContent = tr(...item.title);
      text.appendChild(b);
      said.push(b);
      if (wide) text.appendChild(pic); // under its title, across the row
      if (item.line) {
        const p = document.createElement("span");
        p.textContent = tr(...item.line);
        text.appendChild(p);
        said.push(p);
      }
      li.appendChild(text);
      (item.line ? list : more).appendChild(li);
    }
    sheet.appendChild(list);
    if (more.children.length > 0) sheet.appendChild(more);
  }

  const foot = document.createElement("div");
  foot.className = "wn-foot";
  if (welcome) {
    const warm = button({
      variant: "cta",
      icon: "play",
      label: w("warmUp"),
      onClick: () => {
        if (!takeDown()) return;
        onClosed(true);
        deps.startWarmUp();
      },
    });
    warm.classList.add("wn-warm");
    const line = document.createElement("p");
    line.className = "wn-warm-line";
    line.textContent = w("warmUpLine");
    foot.append(warm, line);
    said.push(line);
  }
  const wearsCrest = festive?.kind === "eid" && !!deps.wearCrest;
  if (wearsCrest) {
    // The Eid crest: one tap puts it on the child's towers (the wardrobe can change it back).
    const wear = button({
      variant: "cta",
      icon: "tower",
      label: tr(...FESTIVE_WORDS.wear),
      onClick: () => {
        if (!takeDown()) return;
        onClosed(false);
        deps.wearCrest?.();
      },
    });
    wear.classList.add("wn-warm", "fs-wear");
    foot.appendChild(wear);
  }
  const done = button({ variant: welcome || wearsCrest ? "secondary" : "cta", label: w("gotIt"), onClick: () => close() });
  done.classList.add("wn-done");
  foot.appendChild(done);
  // Round 11 review: while the sheet can still scroll (a small phone at the
  // biggest text), a soft fade and a small arrow over Got it say there is more.
  const hint = document.createElement("span");
  hint.className = "wn-more-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML = MORE_ARROW_SVG;
  foot.prepend(hint);
  sheet.appendChild(foot);
  watchMoreBelow(sheet);
  queueMicrotask(() => sheet.querySelector<HTMLButtonElement>(".wn-warm, .wn-done")?.focus({ preventScroll: true }));
  return { root, dispose: () => void takeDown() };
}

/** A small down arrow (a plain chevron), drawn, never a glyph. */
const MORE_ARROW_SVG = '<svg viewBox="0 0 24 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8 8-8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Is there more of `el` below what shows (more than a few pixels)? */
export function hasMoreBelow(el: { scrollHeight: number; scrollTop: number; clientHeight: number }): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight > 8;
}

/**
 * Keep the sheet's "more below" mark (class is-more) in step with its
 * scroll: after it is laid out, as it scrolls, and as it changes size (the
 * new cards' pictures land a moment later). Nothing runs once it is gone.
 */
function watchMoreBelow(sheet: HTMLElement): void {
  const check = (): void => {
    if (!sheet.isConnected) return;
    sheet.classList.toggle("is-more", hasMoreBelow(sheet));
  };
  sheet.addEventListener("scroll", check, { passive: true });
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(check);
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (!sheet.isConnected) {
        ro.disconnect();
        return;
      }
      check();
    });
    ro.observe(sheet);
  }
}

function subhead(text: string, said?: Element[]): HTMLElement {
  const h = document.createElement("h3");
  h.className = "wn-sub";
  h.textContent = text;
  said?.push(h);
  return h;
}

// ---- On Home ------------------------------------------------------------------------

/** What the Home installer needs (injectable for tests). */
export interface InstallDeps extends SheetDeps {
  store?: SheetStore | null;
  /** A Ramadan or Eid greeting due now (festiveWire.ts), or null. */
  festive?: () => FestiveGreeting | null;
  /** Today's date key (defaults to the tablet's local date). */
  today?: () => string;
  /** True while something on Home needs the child first (the first-gift pointer). */
  busy?: () => boolean;
}

/**
 * Put the sheet on Home (the "battle-top" slot) when one is due; on a quiet
 * visit, just remember the day. Returns the unregister function.
 */
export function installHomeSheet(deps: InstallDeps): () => void {
  let open: HomeSheet | null = null;
  let leaving = false;
  // A sheet was closed during this visit to Home: the next one waits until Home is left.
  let rested = false;
  const offScreen = on("screen", (s) => {
    if (s.id !== "home") rested = false;
  });
  const offSlot = registerHomeSlot("battle-top", () => {
    const store = deps.store === undefined ? defaultStore() : deps.store;
    const today = (deps.today ?? (() => dateKey(new Date())))();
    if (open && leaving) {
      // Home was redrawn in the same turn: keep the sheet as it is.
      leaving = false;
    } else {
      if (open || rested) return;
      // Never before the guided battle is done (the tutorial and the edition gate come first).
      if (!tutorialDone(store ?? undefined)) return;
      const busy = deps.busy?.() ?? false;
      const other = typeof document !== "undefined" && document.querySelector(".nc-backdrop, .um-backdrop, .rw-reveal") !== null;
      const plan = planSheet(store, today, ARABIC, deps.festive?.() ?? null);
      if (!plan) {
        noteVisit(store, today);
        return;
      }
      if (busy || other) return; // the next visit to Home has it
      // Messages that arrive while it is up (the boot's "Ready to play
      // offline!", a new season) wait and show once it is down.
      let release: (() => void) | null = null;
      const sheet: HomeSheet = buildHomeSheet(deps, plan, () => {
        release?.();
        if (open === sheet) open = null;
        rested = true;
        if (plan.kind === "news") markNewsSeen(store, plan.news.id);
        if (plan.kind === "festive") markGreetingSeen(store, plan.greet.id);
        noteVisit(store, today);
      });
      open = sheet;
      release = holdToasts();
      // Taken down unseen (Home left under it): the messages show now.
      const takeDown = sheet.dispose;
      sheet.dispose = () => {
        takeDown();
        release?.();
      };
      document.body.appendChild(sheet.root);
    }
    // Home is left under it (an invite link, a battle started elsewhere):
    // take it down unseen, so it comes back on the next Home. A redraw
    // renders the slot again at once and keeps it.
    const mine = open;
    return () => {
      if (!mine || open !== mine) return;
      leaving = true;
      queueMicrotask(() => {
        if (!leaving || open !== mine) return;
        leaving = false;
        open = null;
        mine.dispose();
      });
    };
  });
  return () => {
    offSlot();
    offScreen();
  };
}

/** Wire the sheets to the app: the warm-up match starts from the sheet. */
export function registerHomeSheet(ctx: AppCtx): () => void {
  return installHomeSheet({
    tr: ctx.tr,
    busy: () => giftGuideShowing(),
    startWarmUp: () => warmUp(ctx),
    // Ramadan and Eid (S50): the greeting due now, and the Eid crest's button.
    festive: () => festiveGreetingNow(),
    wearCrest: () => wearEidCrest(ctx),
  });
}

/** The warm-up from the sheet: a deck that cannot be played opens the deck editor, as Battle does. */
export function warmUp(ctx: AppCtx): void {
  const { meta } = ctx;
  if (!isOwnedDeck(meta.playerDeck, ownedSet(meta.profile.owned))) {
    ctx.openDeckPicker({ mode: "battle" });
    return;
  }
  ctx.closeDeckPicker();
  ctx.startWarmUp();
}
