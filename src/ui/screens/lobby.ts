/**
 * Online lobby: Play a friend, with a short room code or an invite link.
 * Online play is friends-only (the owner's decision): there is no Quick
 * match and no other way to meet a stranger (src/ui/friendsOnly.test.ts
 * keeps it that way). Shows who you are (name, crest, tower troop and
 * ability, and the nickname friends see), the mode, and a four-step status
 * for every attempt — with a Cancel at each step and every relay error in
 * plain words.
 *
 * Friend games show each player as a crest and a nickname from a list
 * ("Brave Lion 12"); the typed name stays on this tablet. When someone types
 * the code, the player who made the room is asked "Someone joined: Brave
 * Lion 12. Let them in?" with two buttons of the same size, and the match
 * starts only on a yes. "Not now" sends them away with a kind line and the
 * code keeps working. No clock or countdown shows while anyone waits.
 *
 * After Create a game the code shows very large beside a QR code the game
 * draws itself (S21, ui/qr.ts). It holds the same invite link that Copy
 * link and Share send, so the other tablet's own camera app opens the game
 * and joins; the game never asks for a camera.
 *
 * Team up (S44): "How do you want to play?" offers Each other (as
 * before) or Team up, the two friends on one side against the computer at
 * a level they choose together (the room's maker sets it). The first time
 * a player picks Team up, and before a friend's first team battle, a
 * short guide shows (ui/teamGuide.ts); the battle waits for it.
 *
 * The game server may be asleep (S22, match/wakeUp.ts). Opening this screen
 * sends it one plain wake-up request. A try that never reaches it, in about
 * the first 75 seconds, shows "Waking up the game server…" with a gentle
 * picture instead of an error, and tries again by itself, a little later
 * each time, with the typed code kept. Cancel, Play the bot while you wait,
 * or leaving the screen stops the tries. After that a calm line offers Try
 * again; nothing turns red.
 */
import "../styles/online.css";
// The session and its overlay come with this screen (they were in the start before).
import "../../match/onlineKit";
import type { AppCtx, LobbyOpts } from "../../app/ctx";
import { on } from "../../app/hooks";
import { reloadToNewest } from "../../app/offline";
import { ABILITIES } from "../../game/abilities";
import type { CardId } from "../../game/cards";
import { towerTroopName } from "../../render/towerTroopText";
import { normalizeCode } from "../../net/codewords";
import { CODE_WORD_AR, codeParts, hasArabicLetter, readRoomCode, sharedCode } from "../../net/codeWordsAr";
import type { Visitor } from "../../net/protocol";
import type { FailReason, MatchInfo, OnlineSession, SessionView } from "../../net/session";
import {
  ONLINE_MODE_IDS,
  beginOnlineMatch,
  cleanCode,
  inviteLink,
  leaveOnline,
  newOnlineSession,
  onOnlineChange,
  opponentDisplayName,
  onlineDeck,
  onlineMode,
  relayTarget,
  type OnlineModeId,
} from "../../match/online";
import { cardDisplayName } from "../../render/cardNames";
import { wakeRetry, wakeServer } from "../../match/wakeUp";
import { isOwnedDeck, ownedSet } from "../../meta/progress";
import { ARABIC } from "../../render3d/theme";
import type { MatchMode } from "../../net/protocol";
import type { HeadStart } from "../../match/twists";
import { TWIST_WORDS } from "../twistWords";
import { button, holdToasts, screenHeader, segmented, toast } from "../components";
import { codeAnimalSvg } from "../codeAnimals";
import { codeDigits, tr } from "../i18n";
import { icon, type CrestIndex } from "../icons";
import { nickname } from "../nickname";
import { getPrefs, newNick, ownNick, reducedMotion } from "../prefs";
import { qrSvg } from "../qr";
import { fillRoomCode, roomCodeShared, roomCodeText } from "../roomCode";
import { speakerButton } from "../readAloud";
import { teamGuide } from "../teamGuide";
import {
  TEAM_LEVELS,
  markTeamGuideSeen,
  saveTeamLevel,
  savedTeamLevel,
  teamGuideSeen,
  teamLevelBlurb,
  teamLevelName,
  teamWord,
  withAgainst,
} from "../../match/teamPlay";
import "../styles/team.css";

/**
 * The lobby once remembered its last tab ("quick" or "friend") here. There
 * are no tabs any more, so the value is never read; it is cleared when the
 * lobby opens, and whatever an old page stored stays harmless.
 */
const OLD_TAB_KEY = "cr-clone-lobby-tab";
/** How long "Opponent found" shows before the match takes over. */
const FOUND_MS = 1100;

type Flow = "create" | "join";
/** Play each other (as before) or Team up against the computer (S44). */
type Way = "versus" | "team";
/** The four steps every attempt walks through. */
type Step = 0 | 1 | 2 | 3;

function forgetOldTab(): void {
  try {
    localStorage.removeItem(OLD_TAB_KEY);
  } catch {
    // storage blocked: nothing was stored either
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** How many characters the code box takes: an Arabic word with ال, vowel marks, spaces and the number fit. */
export const CODE_BOX_CHARS = 24;

/**
 * The code box's sanitizer, as the kid types: Latin typing or pasting
 * ("carp-86 ", "Lion 42", "lion4o") becomes the code the relay knows at
 * once (CARP86, LION42, LION40; normalizeCode in src/net/codewords.ts).
 * Arabic typing ("الأسد ٤٩٨") is left as typed while the word is being
 * written, without marks that are never part of a code: Join turns it into
 * the Latin code (readRoomCode in src/net/codeWordsAr.ts).
 */
export function sanitizeCode(raw: string): string {
  if (!hasArabicLetter(raw)) return normalizeCode(raw);
  return Array.from(raw.replace(/[<>"'`&\\/=;(){}]/g, ""))
    .slice(0, CODE_BOX_CHARS)
    .join("");
}

/**
 * A whole message pasted into the code box: the Share message ("نازلني!
 * الرمز أسد ٤٩٨ - LION498" or "Battle me! Code LION498") with or without
 * its link is longer than the box, which would cut it off before the code.
 * Its code goes in instead (sharedCode). Null when the paste fits and
 * already reads as a code, or holds no one code: it is pasted as it is.
 */
export function pastedCode(text: string): string | null {
  if (text.length <= CODE_BOX_CHARS && cleanCode(text)) return null;
  return sharedCode(text);
}

/**
 * What the code box shows it has understood (the Golden Age): the animal
 * and the code word's Arabic twin with the number, once the typing reads
 * as one of the twenty words; null until then.
 */
export function codeBoxEcho(raw: string): { word: string; number: string; svg: string } | null {
  if (!raw.trim()) return null;
  const { word, rest } = codeParts(readRoomCode(raw));
  return word ? { word: CODE_WORD_AR[word], number: codeDigits(rest, true), svg: codeAnimalSvg(word, "lobby-echo__animal") } : null;
}

/** A friend game's mode with the head start its maker gives the friend (S44; none is left out). */
export function withHeadStart(mode: MatchMode, headStart: HeadStart): MatchMode {
  return headStart === 0 ? mode : { ...mode, guestHeadStart: headStart };
}

/** Every relay refusal, in words a kid understands. */
export function failText(reason: FailReason, flow: Flow): string {
  switch (reason) {
    case "no-such-room":
      return tr("No game with that code. Check it and try again.", "لا توجد مباراة بهذا الرمز. تحقّق منه وحاول مجددًا.");
    case "room-full":
      return tr("That game already has two players.", "هذه المباراة فيها لاعبان بالفعل.");
    case "expired":
      return tr("That game timed out. Make a new one.", "انتهت مهلة هذه المباراة. أنشئ واحدة جديدة.");
    case "rate-limited":
      // A join is refused after too many wrong codes (server/joinGuard.ts),
      // for up to ten minutes, or after very fast repeats (the pairing limit,
      // seconds): "a little while" is true for both. A create only meets the
      // pairing limit.
      return flow === "join"
        ? tr(
            "Too many wrong codes. Wait a little. Then check the code with your friend.",
            "رموز خاطئة كثيرة. انتظر قليلًا، ثم تأكّد من الرمز مع صديقك.",
          )
        : tr("Too many tries. Wait a few seconds.", "محاولات كثيرة. انتظر بضع ثوانٍ.");
    case "server-restart":
      return tr("The game server is restarting. Try again in a minute.", "خادم اللعبة يُعاد تشغيله. حاول بعد دقيقة.");
    case "update-required":
      return tr("New version — reload", "إصدار جديد — أعد التحميل");
    case "bad-message":
      // Mostly a new page meeting a relay that is still being updated (the
      // same protocol version, a message it does not know yet): waiting is
      // what helps, a reload does not (docs/deploy-multiplayer.md (i)).
      return tr("The game server may be updating. Try again in a few minutes.", "ربما يجري تحديث خادم اللعبة. حاول مجددًا بعد بضع دقائق.");
    case "resume-failed":
      return tr("Couldn't rejoin that match.", "تعذّرت العودة إلى تلك المباراة.");
    case "quick-disabled":
      // Only an old page could ask for a stranger; online is friends-only.
      return tr("Online games are with friends only. Make a game or type your friend's code.", "اللعب عبر الإنترنت مع الأصدقاء فقط. أنشئ مباراة أو اكتب رمز صديقك.");
    case "unreachable":
      // A next step a child can take: a grown-up checks the connection.
      return tr(
        "Couldn't reach the game server. Ask a grown-up to check the Wi-Fi.",
        "تعذّر الوصول إلى خادم اللعبة. اطلب من أحد الكبار أن يتفقّد الواي فاي.",
      );
    case "not-now":
      // The joiner may be a friend who got a "Not now" by mistake, or someone
      // with the wrong code: kind either way, and nothing about who said it.
      return tr(
        "The other player said not now. Check the code with your friend.",
        "قال اللاعب الآخر: ليس الآن. تأكّد من الرمز مع صديقك.",
      );
    case "room-closed":
      return tr("That game was closed. Ask your friend to make a new one.", "أُغلقت تلك المباراة. اطلب من صديقك أن ينشئ واحدة جديدة.");
    case "friend-update":
      // Our game is newer than the friend's who made the room (S44): they
      // need to update, and their room closed (it was told to update), so a
      // new code comes after. Round 11 review: name the button their screen
      // shows ("Reload", «أعد التحميل»), not "update", which a young child
      // does not know. A plain fact, no blame.
      return tr(
        "Your friend's game is older. Ask them to tap Reload. Then ask them for a new code.",
        "لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم اطلب منه رمزًا جديدًا.",
      );
  }
}

/** How a friend-game nickname reads here: "Friends see you as Brave Lion 12". */
export function seenAsLine(nick: number): string {
  const name = nickname(nick) ?? "";
  return tr(`Friends see you as ${name}`, `يراك أصدقاؤك باسم ${name}`);
}

/**
 * The host's question when someone types the code: "Someone joined: Brave
 * Lion 12. Let them in?" (their nickname in this tablet's words).
 */
export function knockQuestion(guest: Visitor | null): string {
  const name = guest ? nickname(guest.nick) : null;
  return name
    ? tr(`Someone joined: ${name}. Let them in?`, `انضمّ أحدهم: ${name}. هل تسمح له بالدخول؟`)
    : tr("Someone joined. Let them in?", "انضمّ أحدهم. هل تسمح له بالدخول؟");
}

/**
 * The status line while an attempt is under way (never a clock): waiting
 * for a friend, what just happened at the door, or the guest's wait to be
 * let in.
 */
export function waitLine(v: SessionView): string {
  switch (v.t) {
    case "connecting":
      return tr("Connecting…", "جارٍ الاتصال…");
    case "asked":
      return knockQuestion(v.guest);
    case "knocking":
      return tr("Waiting for your friend to let you in…", "بانتظار أن يُدخلك صديقك…");
    case "waiting":
      switch (v.after) {
        case "letting-in":
          return tr("Letting them in…", "جارٍ إدخاله…");
        case "not-now":
          return tr("OK, not now. Your code still works for your friend.", "حسنًا، ليس الآن. رمزك ما زال يعمل لصديقك.");
        case "left":
          return tr("They left. Waiting for your friend to join…", "غادر. بانتظار انضمام صديقك…");
        case "older":
          // A friend with an older game typed the code and was told to
          // update (S44); the room and its code still wait for them.
          return tr(
            "Your friend's game is older. Ask them to tap Reload. Then they can type your code again.",
            "لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم يكتب رمزك مرة أخرى.",
          );
        default:
          return tr("Waiting for your friend to join…", "بانتظار انضمام صديقك…");
      }
    default:
      return "";
  }
}

/** The game server is waking (tries go on by themselves), or still asleep once they stop. */
export type WakeState = "waking" | "asleep";

/** The status card's words while the game server wakes (S22): never an error, never a clock. */
export function wakeLines(state: WakeState): { line: string; sub: string } {
  return state === "waking"
    ? {
        line: tr("Waking up the game server… this can take a minute.", "جارٍ إيقاظ خادم اللعبة… قد يستغرق هذا دقيقة."),
        sub: tr("The game keeps trying by itself.", "تواصل اللعبة المحاولة وحدها."),
      }
    : {
        line: tr("The game server is still waking up.", "ما زال خادم اللعبة يستيقظ."),
        sub: tr("Try again in a minute. A grown-up can check the Wi-Fi.", "حاول مجددًا بعد دقيقة. ويمكن لأحد الكبار أن يتفقّد الواي فاي."),
      };
}

/** The button that leaves the wait for a bot battle. */
export function playBotLabel(): string {
  return tr("Play the bot while you wait", "العب ضد الروبوت وأنت تنتظر");
}

/**
 * A sun coming up over a hill: the waking picture (drawn here, no outside
 * art). The sun rises and its rays turn slowly; with less motion it stands
 * still (online.css).
 */
export const WAKE_ART =
  `<svg class="lobby-wake__art" viewBox="0 0 96 64" aria-hidden="true">` +
  `<g class="lobby-wake__rise">` +
  `<g class="lobby-wake__rays" stroke="#ffc83d" stroke-width="3.5" stroke-linecap="round">` +
  [0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => {
      const r = (a * Math.PI) / 180;
      const p = (d: number): string => `${(48 + Math.cos(r) * d).toFixed(1)} ${(36 + Math.sin(r) * d).toFixed(1)}`;
      return `<path d="M${p(19)}L${p(26)}"/>`;
    })
    .join("") +
  `</g>` +
  `<circle cx="48" cy="36" r="14" fill="#ffd84d" stroke="#1a1030" stroke-width="2.4"/>` +
  `</g>` +
  `<path d="M-2 66V50Q22 38 48 46T98 44V66Z" fill="#5cbf5a" stroke="#1a1030" stroke-width="2.4" stroke-linejoin="round"/>` +
  `<path d="M10 56q6-3 12 0M66 55q5-3 10 0" fill="none" stroke="#2f8a3a" stroke-width="2" stroke-linecap="round"/>` +
  `</svg>`;

/**
 * "Let them in" and "Not now": two buttons of the same size and weight of
 * place, side by side, so neither answer is the easy one to hit.
 */
export function answerButtons(onYes: () => void, onNo: () => void): HTMLButtonElement[] {
  const yes = button({ variant: "primary", size: "lg", icon: "check", label: tr("Let them in", "أدخِله"), onClick: () => onYes() });
  const no = button({ variant: "secondary", size: "lg", label: tr("Not now", "ليس الآن"), onClick: () => onNo() });
  for (const b of [yes, no]) b.classList.add("lobby-answer");
  yes.dataset.answer = "yes";
  no.dataset.answer = "no";
  return [yes, no];
}

/** Labels for the four status steps (step 2 depends on the flow; a team game says teammate). */
/** The friend (or, in Team up, the teammate) went before the battle began. */
export function leftBeforeStart(team: boolean): string {
  return team ? teamWord("mateLeftBefore") : tr("Your opponent left before the match started.", "غادر خصمك قبل بدء المباراة.");
}

export function stepLabels(flow: Flow, team = false): [string, string, string, string] {
  return [
    tr("Connecting", "الاتصال"),
    flow === "join" ? tr("Joining", "الانضمام") : team ? teamWord("waitMate") : tr("Waiting for friend", "بانتظار صديقك"),
    team ? teamWord("mateFound") : tr("Opponent found", "وجدنا خصمًا"),
    tr("Syncing", "المزامنة"),
  ];
}

/** Scroll `node` into view in the lobby's scroller (no-op where the browser cannot). */
function scrollToTop(node: HTMLElement, block: ScrollLogicalPosition = "start"): void {
  try {
    if (typeof node.scrollIntoView === "function") node.scrollIntoView({ block, inline: "nearest" });
  } catch {
    // an old browser without options: leave the page where it is
  }
}

/** Tears down the lobby that is on screen (timers, subscriptions). */
let disposeOpen: (() => void) | null = null;

export function openFriendLobby(ctx: AppCtx, deck: CardId[], opts: LobbyOpts = {}): void {
  const { pickerRoot, meta } = ctx;
  disposeOpen?.();
  leaveOnline();
  const target = relayTarget();
  const configured = target.url !== null;
  // Play a friend opened (Home, Battle setup's friend row, a result's New
  // friend game): start the game server waking. One plain request, at most
  // once a minute, never while a grown-up has friend games off (S22).
  if (configured) wakeServer({ relayUrl: target.url });
  const { deck: netDeck, swappedFor } = onlineDeck(deck);

  forgetOldTab();
  let modeId: OnlineModeId = (ONLINE_MODE_IDS as readonly string[]).includes(meta.gameMode.id)
    ? (meta.gameMode.id as OnlineModeId)
    : "classic";
  let session: OnlineSession | null = null;
  let flow: Flow = "create";
  let found: MatchInfo | null = null;
  let foundTimer = 0;
  let disposed = false;
  // Team up (S44): the way to play, the computer's level, and the guide on screen.
  let way: Way = "versus";
  let teamLevel = savedTeamLevel();
  /** The first-time guide over the lobby's choices (picked Team up), or in the status card (a first team battle). */
  let guide: { el: HTMLElement; dispose(): void; where: "choose" | "found" } | null = null;

  pickerRoot.innerHTML = "";
  const root = el("div", "lobby-v2");
  if (ARABIC) root.dir = "rtl";
  pickerRoot.appendChild(root);

  root.appendChild(screenHeader({ title: tr("Play a friend", "العب مع صديق"), onBack: () => ctx.openHome(), backLabel: tr("Back", "رجوع") }));

  // ---- Who I am
  const me = el("section", "lobby-me");
  const prefs = getPrefs();
  const crest = el("div", "lobby-me__crest");
  crest.innerHTML = icon(`crest-${(prefs.crest % 12) as CrestIndex}`);
  const meText = el("div", "lobby-me__text");
  meText.appendChild(el("div", "lobby-me__name", prefs.playerName || tr("You", "أنت")));
  const ability = ABILITIES[meta.abilityChoice];
  const loadoutLine = el("div", "lobby-me__loadout");
  loadoutLine.insertAdjacentHTML("beforeend", icon("shield"));
  loadoutLine.appendChild(el("span", "", towerTroopName(meta.towerTroop)));
  loadoutLine.insertAdjacentHTML("beforeend", icon("crown"));
  loadoutLine.appendChild(el("span", "", tr(ability.name, ability.ar)));
  meText.appendChild(loadoutLine);
  // The nickname friends see (the name above never leaves this tablet).
  const nickRow = el("div", "lobby-me__nick");
  const nickText = el("span", "lobby-me__nick-text");
  const reroll = button({
    variant: "icon",
    icon: "shuffle",
    ariaLabel: tr("New nickname", "لقب جديد"),
    onClick: () => {
      newNick();
      paintNick();
    },
  });
  reroll.classList.add("lobby-me__reroll");
  nickRow.append(nickText, reroll);
  meText.appendChild(nickRow);
  const paintNick = (): void => {
    nickText.textContent = seenAsLine(ownNick());
  };
  paintNick();
  me.append(crest, meText);
  root.appendChild(me);

  // ---- How do you want to play? Each other, or Team up (S44)
  const wayWrap = el("section", "lobby-way");
  wayWrap.appendChild(el("h3", "lobby-label", teamWord("playLabel")));
  const waySeg = segmented<Way>({
    options: [
      { value: "versus", label: teamWord("versus"), icon: "sword", blurb: teamWord("versusBlurb") },
      { value: "team", label: teamWord("team"), icon: "handshake", blurb: teamWord("teamBlurb") },
    ],
    value: way,
    ariaLabel: teamWord("playLabel"),
    onChange: (w) => {
      way = w;
      // The first time a player picks Team up, the short guide shows.
      if (w === "team" && !teamGuideSeen()) openGuide("choose");
      paintWay();
    },
  });
  wayWrap.appendChild(waySeg);
  root.appendChild(wayWrap);
  // Where the guide shows over the choices (Team up picked, or "How we play together").
  const choiceGuide = el("div", "lobby-guide lobby-guide--choose");
  choiceGuide.hidden = true;
  root.appendChild(choiceGuide);

  // ---- Not set up on this site
  if (!configured) {
    const off = el("div", "lobby-note lobby-note--off");
    off.innerHTML = icon("lock");
    off.appendChild(
      el(
        "p",
        "",
        tr(
          "Online play is not set up on this site yet. You can still battle the bot.",
          "اللعب عبر الإنترنت غير مُفعّل على هذا الموقع بعد. ما زال بإمكانك مواجهة الروبوت.",
        ),
      ),
    );
    root.appendChild(off);
  }

  // ---- Mode chips
  const modeWrap = el("section", "lobby-modes");
  modeWrap.appendChild(el("h3", "lobby-label", tr("Mode", "النمط")));
  const modeSeg = segmented<OnlineModeId>({
    options: ONLINE_MODE_IDS.map((id) => {
      const g = onlineMode(id).game;
      return {
        value: id,
        label:
          id === "classic"
            ? tr("Normal", "عادي")
            : id === "triple"
              ? tr("Triple", "ثلاثي")
              : id === "mega"
                ? tr("Mega", "هائل")
                : tr("Crazy", "جنون"),
        icon: id === "crazy" ? "shuffle" : id === "classic" ? undefined : "bolt",
        blurb: tr(g.blurb, g.blurbAr),
      };
    }),
    value: modeId,
    ariaLabel: tr("Mode", "النمط"),
    onChange: (m) => {
      modeId = m;
    },
  });
  modeWrap.appendChild(modeSeg);
  // A head start for the friend who joins (S44): chosen by whoever makes the
  // game, never for themselves, and shown on both screens in the battle.
  // It reaches the battle only through a game made here (Create a game).
  let headStart: HeadStart = 0;
  modeWrap.appendChild(el("h3", "lobby-label lobby-label--head", tr(...TWIST_WORDS.lobbyLabel)));
  const headSeg = segmented<string>({
    options: [
      { value: "0", label: tr(...TWIST_WORDS.sizeNone) },
      { value: "1", label: tr(...TWIST_WORDS.sizeSmall), icon: "rabbit" },
      { value: "2", label: tr(...TWIST_WORDS.sizeBig), icon: "rabbit" },
    ],
    value: "0",
    ariaLabel: tr(...TWIST_WORDS.lobbyLabel),
    onChange: (v) => {
      headStart = v === "2" ? 2 : v === "1" ? 1 : 0;
    },
  });
  headSeg.classList.add("lobby-headstart");
  modeWrap.appendChild(headSeg);
  modeWrap.appendChild(el("p", "lobby-note lobby-note--head", tr(...TWIST_WORDS.lobbyNote)));
  root.appendChild(modeWrap);

  // ---- Team up: the computer's level, chosen together (the room's maker sets it)
  const levelWrap = el("section", "lobby-level");
  levelWrap.appendChild(el("h3", "lobby-label", teamWord("levelLabel")));
  const levelSeg = segmented<number>({
    options: TEAM_LEVELS.map((lv) => ({ value: lv, label: teamLevelName(lv), blurb: teamLevelBlurb(lv) })),
    value: teamLevel,
    ariaLabel: teamWord("levelLabel"),
    onChange: (lv) => {
      teamLevel = lv;
      saveTeamLevel(lv);
    },
  });
  levelWrap.appendChild(levelSeg);
  const levelLine = el("p", "lobby-level__line");
  const levelWords = el("span", "", teamWord("levelLine"));
  const levelSay = speakerButton({ id: "team.level", read: () => [levelWords] });
  levelLine.append(levelWords, ...(levelSay ? [levelSay] : []));
  levelWrap.appendChild(levelLine);
  const howBtn = button({ variant: "ghost", icon: "info", label: teamWord("how"), onClick: () => openGuide("choose") });
  howBtn.classList.add("lobby-how");
  levelWrap.appendChild(howBtn);
  root.appendChild(levelWrap);

  // ---- Create or join
  const friendPanel = el("section", "lobby-panel lobby-panel--friend");
  const createBtn = button({
    variant: "cta",
    size: "lg",
    icon: "handshake",
    label: tr("Create a game", "أنشئ مباراة"),
    onClick: () => startCreate(),
  });
  const createLabel = createBtn.querySelector<HTMLElement>(".ui-btn__label");
  createBtn.classList.add("lobby-wide");
  const orLine = el("div", "lobby-or", tr("or join with a code", "أو انضم برمز"));
  const joinRow = el("form", "lobby-join");
  const codeInput = el("input", "lobby-code-input");
  codeInput.placeholder = tr("CODE", "الرمز");
  codeInput.maxLength = CODE_BOX_CHARS;
  codeInput.autocomplete = "off";
  codeInput.spellcheck = false;
  codeInput.autocapitalize = "characters";
  codeInput.inputMode = "text";
  codeInput.enterKeyHint = "go";
  codeInput.dir = "ltr";
  codeInput.setAttribute("aria-label", tr("Friend's game code", "رمز مباراة صديقك"));
  // The Golden Age: under the box, the animal and word it has read ("أسد ٤٩٨"), so a child sees it understood.
  const echo = el("div", "lobby-echo");
  echo.hidden = true;
  const showEcho = (): void => {
    const e = ARABIC ? codeBoxEcho(codeInput.value) : null;
    echo.hidden = !e;
    if (!e) return;
    echo.innerHTML = e.svg;
    echo.append(el("bdi", "lobby-echo__word", e.word), el("bdi", "lobby-echo__num", e.number));
  };
  codeInput.addEventListener("input", () => {
    const clean = sanitizeCode(codeInput.value);
    if (clean !== codeInput.value) codeInput.value = clean;
    showEcho();
  });
  codeInput.addEventListener("paste", (e) => {
    const code = pastedCode(e.clipboardData?.getData("text") ?? "");
    if (!code) return;
    e.preventDefault();
    codeInput.value = code;
    showEcho();
  });
  const joinBtn = button({ variant: "primary", label: tr("Join", "انضم"), onClick: () => undefined });
  joinBtn.type = "submit";
  joinRow.append(codeInput, joinBtn);
  joinRow.addEventListener("submit", (e) => {
    e.preventDefault();
    startJoin(codeInput.value);
  });
  friendPanel.append(createBtn, orLine, joinRow, echo);

  // The invite card (shown after Create).
  const invite = el("div", "lobby-invite");
  invite.hidden = true;
  invite.appendChild(el("div", "lobby-label", tr("Your game code", "رمز مباراتك")));
  // Classic: the code. The Golden Age: the animal, its Arabic word and the number, the Latin code small under them.
  // Beside it (under it on a phone) the QR code of the invite link, for the other tablet's own camera (S21).
  const inviteBody = el("div", "lobby-invite__body");
  const codeBig = el("div", "lobby-code lobby-code--big");
  codeBig.dir = "ltr";
  const qrBox = el("figure", "lobby-qr");
  const qrArt = el("div", "lobby-qr__art");
  const qrNote = el("figcaption", "lobby-qr__note", tr("Or your friend points their camera here.", "أو يوجّه صديقك كاميرا جهازه إلى هنا."));
  qrBox.append(qrArt, qrNote);
  inviteBody.append(codeBig, qrBox);
  invite.appendChild(inviteBody);
  const inviteRow = el("div", "lobby-invite__row");
  inviteRow.append(
    button({ variant: "secondary", icon: "copy", label: tr("Copy link", "انسخ الرابط"), onClick: () => void copyLink() }),
    button({ variant: "primary", icon: "share", label: tr("Share", "مشاركة"), onClick: () => void shareLink() }),
  );
  invite.appendChild(inviteRow);
  invite.appendChild(el("p", "lobby-sub", tr("Send the link, or read the code to your friend.", "أرسل الرابط أو اقرأ الرمز لصديقك.")));
  // The card pops in a little smaller than it ends: scrolled to the top
  // while it grows, its top (the "Your game code" line) would end above the
  // screen. So the new code's card is brought to the top again once the pop ends.
  let popScroll = false;
  invite.addEventListener("animationend", () => {
    if (!popScroll) return;
    popScroll = false;
    scrollToTop(invite);
  });

  // The status card (every attempt).
  const status = el("div", "lobby-status");
  status.hidden = true;
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const steps = el("ol", "lobby-steps");
  const stepEls: HTMLLIElement[] = [];
  const stepLabelEls: HTMLSpanElement[] = [];
  for (let i = 0; i < 4; i++) {
    const li = el("li", "lobby-step");
    const dot = el("span", "lobby-step__dot");
    dot.innerHTML = icon("check");
    const label = el("span", "lobby-step__label");
    li.append(dot, label);
    stepEls.push(li);
    stepLabelEls.push(label);
    steps.appendChild(li);
  }
  const statusLine = el("div", "lobby-status__line");
  // A second, smaller line: who the guest is shown as, or the host's reminder.
  const statusSub = el("p", "lobby-sub lobby-status__sub");
  statusSub.hidden = true;
  const foundCard = el("div", "lobby-found");
  foundCard.hidden = true;
  const foundCrest = el("span", "lobby-found__crest");
  const foundName = el("span", "lobby-found__name");
  foundCard.append(foundCrest, foundName);
  const statusActions = el("div", "lobby-status__actions");
  // While the game server wakes: a sun coming up over a hill (S22).
  const wakeArt = el("div", "lobby-wake");
  wakeArt.innerHTML = WAKE_ART;
  wakeArt.hidden = true;
  // A first team battle's guide waits here (S44): the battle starts on its last button.
  const guideSlot = el("div", "lobby-guide");
  guideSlot.hidden = true;
  status.append(steps, wakeArt, foundCard, guideSlot, statusLine, statusSub, statusActions);

  root.append(friendPanel, invite, status);

  // ---- Notes
  const notes = el("section", "lobby-notes");
  const note = (ic: "info" | "wifi" | "star", text: string): void => {
    const n = el("div", "lobby-note");
    n.innerHTML = icon(ic);
    n.appendChild(el("p", "", text));
    notes.appendChild(n);
  };
  note(
    "info",
    tr(
      "Online games are only with friends who have your code. Share it with people you know.",
      "اللعب عبر الإنترنت مع الأصدقاء الذين لديهم رمزك فقط. شاركه مع من تعرفهم.",
    ),
  );
  note("info", tr("Card levels are equal online, so skill decides.", "مستويات البطاقات متساوية عبر الإنترنت، فالمهارة هي الحَكَم."));
  if (swappedFor) {
    note(
      "star",
      tr(
        `Your Champion is your own design, so it stays home online. ${cardDisplayName(swappedFor)} takes its place.`,
        `بطلك من تصميمك، لذلك يبقى خارج اللعب عبر الإنترنت. تحلّ ${cardDisplayName(swappedFor)} مكانه.`,
      ),
    );
  }
  if (target.lan) {
    note("wifi", tr("You both need to be on the same Wi-Fi.", "يجب أن تكونا على شبكة الواي فاي نفسها."));
  }
  root.appendChild(notes);

  if (!configured) {
    for (const b of [createBtn, joinBtn]) b.disabled = true;
    codeInput.disabled = true;
  }

  // ---- Attempts --------------------------------------------------------

  /**
   * A run of tries that has not reached the game server yet (S22): when it
   * began, how many tries again so far, and what to try (a new game, or
   * joining this code).
   */
  let tries: { startedAt: number; retry: number; flow: Flow; code: string | null } | null = null;
  /** The game server is waking (tries go on by themselves) or still asleep (Try again); null otherwise. */
  let wake: WakeState | null = null;
  let retryTimer = 0;
  /** The session whose failure the tries already answered. */
  let wakeSeen: OnlineSession | null = null;
  const now = (): number => performance.now();

  function begin(f: Flow): OnlineSession | null {
    stopAttempt();
    problem = null;
    const s = newOnlineSession(ctx);
    if (!s) return null;
    session = s;
    flow = f;
    found = null;
    // Hold the first match on the lobby long enough to show who we met.
    s.onMatch = (m) => {
      if (disposed || session !== s) return;
      found = m;
      // A first team battle: the guide first; the battle (and the teammate's tablet) waits for it.
      if (m.team && !teamGuideSeen()) {
        openGuide("found");
        render();
        return;
      }
      render();
      foundTimer = window.setTimeout(
        () => {
          foundTimer = 0;
          if (session !== s) return;
          if (s.view().t === "ended") {
            // They cancelled while we were showing "opponent found".
            leaveOnline();
            session = null;
            found = null;
            showProblem(leftBeforeStart(!!m.team));
            return;
          }
          s.onMatch = (next) => beginOnlineMatch(ctx, next);
          beginOnlineMatch(ctx, m);
        },
        FOUND_MS,
      );
    };
    render();
    return s;
  }

  /** A new run of tries, started by the child (Create a game, Join, an invite link, Try again). */
  function freshTries(flow: Flow, code: string | null): void {
    stopTrying();
    tries = { startedAt: now(), retry: 0, flow, code };
  }

  function startCreate(): void {
    freshTries("create", null);
    tryNow();
  }

  /** One try of the current run: a new game, or the code the child typed (kept as it was). */
  function tryNow(): void {
    if (!tries) return;
    if (tries.flow === "create") {
      // Team up: the normal pace, the level chosen together (the relay keeps it for version 4 games).
      // A team game never carries a head start: the two friends are on one side,
      // and the head start's choice is hidden with the modes while Team up is picked.
      const mode = way === "team" ? { elixirRate: 1, mirror: false, teamFoe: teamLevel } : withHeadStart(onlineMode(modeId).match, headStart);
      begin("create")?.create(netDeck, mode);
    }
    else if (tries.code) begin("join")?.join(tries.code, netDeck);
  }

  /**
   * After every session change: a try that reached the game server ends the
   * run; one that never opened, while the server may still be waking, is
   * tried again by itself a little later; after the window, the calm line.
   */
  function checkWake(): void {
    const s = session;
    if (!s || !tries) return;
    const v = s.view();
    if (v.t === "waiting" || v.t === "asked" || v.t === "knocking" || s.rtt != null) {
      tries = null;
      wake = null;
      return;
    }
    if (v.t !== "failed" || v.reason !== "unreachable" || wakeSeen === s) return;
    wakeSeen = s;
    const next = wakeRetry(tries.startedAt, now(), tries.retry);
    if (!next) {
      wake = "asleep";
      return;
    }
    wake = "waking";
    retryTimer = window.setTimeout(() => {
      retryTimer = 0;
      if (disposed || !tries) return;
      tries.retry++;
      tryNow();
    }, next.retryIn);
  }

  /** Stop trying by ourselves (Cancel, a new try by the child, the bot, leaving the screen). */
  function stopTrying(): void {
    if (retryTimer) window.clearTimeout(retryTimer);
    retryTimer = 0;
    tries = null;
    wake = null;
  }

  /** Try again from the calm line: a fresh run with the same game or code. */
  function tryAgain(): void {
    const t = tries;
    if (!t) return startCreate();
    freshTries(t.flow, t.code);
    tryNow();
  }

  /** Play the bot while you wait: the tries stop, and a bot battle starts with the saved deck. */
  function playBot(): void {
    cancel();
    const { meta } = ctx;
    if (!isOwnedDeck(meta.playerDeck, ownedSet(meta.profile.owned))) {
      ctx.openDeckPicker({ mode: "battle" });
      return;
    }
    ctx.closeDeckPicker();
    ctx.startLadder();
  }

  function startJoin(raw: string): void {
    const code = cleanCode(raw);
    if (!code) {
      codeInput.focus();
      // An Arabic word that is not one of the code animals: say so, and send nothing.
      showProblem(
        hasArabicLetter(raw)
          ? tr("Check the animal's name with your friend.", "تأكّد من اسم الحيوان مع صديقك.")
          : tr("Type your friend's code first.", "اكتب رمز صديقك أولًا."),
      );
      return;
    }
    // Latin typing shows the code it became; Arabic typing stays as the child wrote it.
    if (!hasArabicLetter(codeInput.value)) codeInput.value = code;
    freshTries("join", code);
    tryNow();
  }

  /**
   * The first-time guide to team play (ui/teamGuide.ts). "choose": over the
   * lobby's choices (Team up picked, or "How we play together"), closed by
   * Got it. "found": in the status card before a first team battle, whose
   * Let's go! starts it.
   */
  function openGuide(where: "choose" | "found"): void {
    closeGuide();
    const g = teamGuide({
      crest: getPrefs().crest,
      finish: where === "found" ? "go" : "gotIt",
      onDone: () => {
        markTeamGuideSeen();
        closeGuide();
        if (where === "found") startFound();
        else render();
      },
    });
    guide = { ...g, where };
    if (where === "found") {
      guideSlot.replaceChildren(g.el);
      guideSlot.hidden = false;
    } else {
      choiceGuide.replaceChildren(g.el);
      choiceGuide.hidden = false;
      scrollToTop(g.el, "nearest");
    }
    render();
  }

  function closeGuide(): void {
    const g = guide;
    guide = null;
    if (!g) return;
    g.dispose();
    g.el.remove();
    guideSlot.hidden = true;
    choiceGuide.hidden = true;
  }

  /** The team we found: after the guide, the match takes over (as after "Opponent found"). */
  function startFound(): void {
    const s = session;
    const m = found;
    if (disposed || !s || !m) return;
    if (s.view().t === "ended") {
      leaveOnline();
      session = null;
      found = null;
      showProblem(leftBeforeStart(!!m.team));
      return;
    }
    s.onMatch = (next) => beginOnlineMatch(ctx, next);
    beginOnlineMatch(ctx, m);
  }

  /** Each other or Team up: their own choices and their own Create button. */
  function paintWay(): void {
    const team = way === "team";
    if (createLabel) createLabel.textContent = team ? teamWord("create") : tr("Create a game", "أنشئ مباراة");
    render();
  }

  /** Leave the current attempt's session (any step). */
  function stopAttempt(): void {
    if (foundTimer) window.clearTimeout(foundTimer);
    foundTimer = 0;
    if (guide?.where === "found") closeGuide();
    if (session) leaveOnline();
    session = null;
    found = null;
  }

  /** Abandon the current attempt and any tries still to come. */
  function cancel(): void {
    stopTrying();
    stopAttempt();
    render();
  }

  let problem: string | null = null;
  function showProblem(text: string): void {
    problem = text;
    render();
  }

  async function copyLink(): Promise<void> {
    const code = currentCode();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      toast(tr("Link copied", "نُسخ الرابط"), "success", undefined, { now: true });
    } catch {
      toast(tr(`Copy failed — your code is ${code}`, `تعذّر النسخ — رمزك ${roomCodeText(code)}`), "danger", undefined, { now: true });
    }
  }

  async function shareLink(): Promise<void> {
    const code = currentCode();
    if (!code) return;
    const url = inviteLink(code);
    const text = tr(`Battle me! Code ${code}`, `نازلني! الرمز ${roomCodeShared(code)}`);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: document.title, text, url });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === "AbortError") return; // the player closed the sheet
      }
    }
    await copyLink();
  }

  function currentCode(): string | null {
    const v = session?.view();
    return v?.t === "waiting" ? v.code : null;
  }

  // ---- Rendering -------------------------------------------------------

  /** Start-up messages held while the QR is on screen (released when it goes). */
  let releaseToasts: (() => void) | null = null;
  function letToastsOut(): void {
    const r = releaseToasts;
    releaseToasts = null;
    r?.();
  }

  function render(): void {
    if (disposed) return;
    const v = session?.view() ?? null;
    // While the server wakes, the tries are one long attempt: the panel stays hidden between them.
    const active = (v !== null && v.t !== "failed" && v.t !== "ended" && v.t !== "idle") || wake === "waking";
    const asked = v?.t === "asked" ? v : null;
    // The calm "still waking up" card stands alone too, so it never drops
    // below Create / Join on a small phone (its OK brings them back).
    // The guide over the choices stands alone until Got it.
    const choosing = guide?.where === "choose";
    friendPanel.hidden = active || wake === "asleep" || choosing;
    wayWrap.hidden = active || wake === "asleep";
    modeWrap.hidden = active || wake === "asleep" || way === "team" || choosing;
    levelWrap.hidden = active || wake === "asleep" || way !== "team" || choosing;
    // The nickname is sent with each attempt: no new one mid-attempt.
    reroll.disabled = active;

    const waitingCode = v?.t === "waiting" ? v.code : null;
    invite.hidden = !waitingCode;
    // While the game waits for a friend (or the server wakes), the You card
    // folds away: the code and its QR, or the waking card, fit the screen.
    me.hidden = !!waitingCode || !!wake;
    let newCode = false;
    if (waitingCode && codeBig.dataset.code !== waitingCode) {
      fillRoomCode(codeBig, waitingCode);
      // The QR code holds the invite link itself (the same one Copy link and Share send).
      qrArt.innerHTML = qrSvg(inviteLink(waitingCode), { label: tr("QR code to join this game", "رمز QR للانضمام إلى هذه المباراة"), className: "lobby-qr__svg" }) ?? "";
      qrBox.hidden = !qrArt.innerHTML;
      newCode = true;
    }
    // While the QR is up, start-up messages wait (a toast over the code
    // would stop a friend's camera reading it); the child's own taps still answer.
    const qrUp = !!waitingCode && !qrBox.hidden;
    if (qrUp && !releaseToasts) releaseToasts = holdToasts();
    else if (!qrUp) letToastsOut();
    // The code has just come: bring it to the top, so the whole QR is on screen.
    if (newCode) {
      scrollToTop(invite);
      popScroll = true;
    }

    // A try that never reached the server while it wakes is not a failure here (S22).
    const failed = v?.t === "failed" && !(wake && v.reason === "unreachable") ? v.reason : null;
    status.hidden = !active && !failed && !problem && !wake;
    if (status.hidden) return;
    steps.hidden = !!wake;
    wakeArt.hidden = !wake;

    // Which step are we on?
    let step: Step = 0;
    if (found) step = foundTimer || guide?.where === "found" ? 2 : 3;
    else if (v?.t === "waiting" || v?.t === "asked" || v?.t === "knocking") step = 1;
    // A join has no "waiting" reply: the first pong says the socket is up,
    // and any refusal other than "unreachable" came from the relay itself.
    else if (flow === "join" && (session?.rtt != null || (failed && failed !== "unreachable"))) step = 1;
    else if (failed && failed !== "unreachable") step = 1;
    const teamGame = found ? found.team !== null : flow === "create" && way === "team";
    const labels = stepLabels(flow, teamGame);
    stepEls.forEach((li, i) => {
      if (stepLabelEls[i].textContent !== labels[i]) stepLabelEls[i].textContent = labels[i];
      li.dataset.state = failed || problem ? (i < step ? "done" : i === step ? "error" : "todo") : i < step ? "done" : i === step ? "now" : "todo";
    });
    status.dataset.tone = failed || problem ? "error" : wake === "asleep" ? "calm" : wake === "waking" ? "waking" : "busy";
    status.classList.toggle("is-still", reducedMotion());

    // Opponent card: who we met, or who is at the door.
    const shown = found ? found.opponent : asked ? asked.guest : null;
    foundCard.hidden = !found && !asked;
    foundCard.classList.toggle("lobby-found--knock", !!asked && !found);
    foundCard.classList.toggle("lobby-found--team", !!found?.team);
    if (!foundCard.hidden) {
      foundCrest.innerHTML = icon(`crest-${((shown?.crest ?? 0) % 12) as CrestIndex}`);
      foundName.textContent = opponentDisplayName(shown);
    }

    // Status line (no clock or countdown, whoever waits).
    let line = "";
    if (failed) line = failText(failed, flow);
    else if (problem) line = problem;
    else if (wake) line = wakeLines(wake).line;
    else if (found && guide?.where === "found") line = "";
    else if (found) line = foundTimer ? tr("Get ready!", "استعد!") : tr("Setting up the arena…", "نجهّز الساحة…");
    else if (v) line = waitLine(v);
    if (statusLine.textContent !== line) statusLine.textContent = line;
    let sub = "";
    // A team we found: who with, and against which computer.
    if (!failed && !problem && found?.team) sub = withAgainst(opponentDisplayName(found.team.mate), found.team.level);
    if (!failed && !problem && !found) {
      if (wake) sub = wakeLines(wake).sub;
      else if (asked) sub = tr("Only let in a friend you know.", "أدخِل فقط صديقًا تعرفه.");
      else if (v?.t === "knocking") sub = seenAsLine(ownNick());
    }
    if (statusSub.textContent !== sub) statusSub.textContent = sub;
    statusSub.hidden = !sub;

    // Actions: cancel while busy; retry/reload when it failed; the two
    // answers while someone is at the door.
    const key = `${failed ?? ""}|${problem ?? ""}|${active}|${found ? 1 : 0}|${asked?.id ?? ""}|${wake ?? ""}|${guide?.where ?? ""}`;
    if (statusActions.dataset.key !== key) {
      const changed = statusActions.dataset.key !== undefined && statusActions.dataset.key !== "";
      statusActions.dataset.key = key;
      // A new state of the card (waking to still asleep, a knock, an error): its buttons in view.
      if (changed && !waitingCode) scrollToTop(status, "nearest");
      statusActions.classList.toggle("lobby-status__actions--answer", !!asked && !found);
      // While the server wakes: one button a row, the long "Play the bot while you wait" on one line.
      statusActions.classList.toggle("lobby-status__actions--stack", !!wake && !failed && !problem);
      const btns: HTMLButtonElement[] = [];
      if (asked && !found) {
        const s = session;
        btns.push(
          ...answerButtons(
            () => s?.answer(true),
            () => s?.answer(false),
          ),
        );
      } else if (wake === "waking" && !failed && !problem) {
        // Waiting on the server: the bot meanwhile, or stop.
        btns.push(
          button({ variant: "cta", icon: "sword", label: playBotLabel(), onClick: () => playBot() }),
          button({ variant: "secondary", label: tr("Cancel", "إلغاء"), onClick: () => cancel() }),
        );
      } else if (wake === "asleep" && !failed && !problem) {
        // Still asleep after the tries: calm, with Try again first.
        btns.push(
          button({ variant: "cta", label: tr("Try again", "حاول مجددًا"), onClick: () => tryAgain() }),
          button({ variant: "secondary", icon: "sword", label: playBotLabel(), onClick: () => playBot() }),
          button({ variant: "ghost", label: tr("OK", "حسنًا"), onClick: () => cancel() }),
        );
      } else if (failed === "update-required") {
        btns.push(button({ variant: "cta", label: tr("Reload", "أعد التحميل"), onClick: () => void reloadToNewest() }));
      } else if (failed || problem) {
        btns.push(
          button({
            variant: "secondary",
            label: tr("OK", "حسنًا"),
            onClick: () => {
              problem = null;
              if (session) leaveOnline();
              session = null;
              render();
            },
          }),
        );
        if (failed && flow === "create") {
          btns.push(button({ variant: "cta", label: tr("Try again", "حاول مجددًا"), onClick: () => startCreate() }));
        }
      } else if (active && !found) {
        btns.push(button({ variant: "secondary", label: tr("Cancel", "إلغاء"), onClick: () => cancel() }));
      } else if (found) {
        btns.push(button({ variant: "ghost", label: tr("Cancel", "إلغاء"), onClick: () => cancel() }));
      }
      statusActions.replaceChildren(...btns);
    }
  }

  // Live updates: session changes only (no clock ticks on this screen).
  const unChange = onOnlineChange(() => {
    checkWake();
    render();
  });
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (disposeOpen === dispose) disposeOpen = null;
    if (foundTimer) window.clearTimeout(foundTimer);
    guide?.dispose();
    // Leaving the screen stops the tries (S22), and lets any waiting message out.
    stopTrying();
    letToastsOut();
    // A match that started keeps its session; an unfinished attempt is left.
    if (session && !session.inMatch) leaveOnline();
    unChange();
    unScreen();
  };
  disposeOpen = dispose;
  const unScreen = on("screen", (e) => {
    if (e.id !== "lobby") dispose();
  });

  render();
  ctx.showPicker("lobby");

  // An invite link (or a prefilled code) joins straight away.
  if (opts.code && configured) {
    codeInput.value = opts.code;
    showEcho();
    startJoin(opts.code);
  }
}
