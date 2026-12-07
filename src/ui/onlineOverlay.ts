/**
 * The online match overlay: a DOM layer at --z-modal over the battle that
 * explains every network hiccup in plain words — waiting on the opponent,
 * the opponent reconnecting, our own reconnect, a paused friend, a pending
 * rematch, and matches that end without a winner — plus a small RTT pip
 * under the top bar. It reads OnlineSession.view() once per frame and only
 * touches the DOM when what it shows changes.
 *
 * It also keeps the result screen honest (match/online.ts places it there
 * through registerResultExtra): a bouncing "Your friend wants a rematch!"
 * banner with its own Rematch button when the other player asks first,
 * and "Your friend left the match" (or "Your opponent gave up", or "You
 * gave up this match" for the forfeiter) with a Find-a-new-game button
 * once a rematch can't happen. Then the result's own Rematch button steps
 * aside (online.css, keyed on this line's data-rematch), since it could
 * only open the lobby too.
 */
import "./styles/online.css";
import { on } from "../app/hooks";
import type { OnlineSession, OpponentExit, SessionView } from "../net/session";
import { RESUME_BACKOFF_MS } from "../net/session";
import { ARABIC } from "../render3d/theme";
import { button } from "./components";
import { fmtNum, fmtTime, tr } from "./i18n";
import { icon, type IconName } from "./icons";
import { reducedMotion } from "./prefs";
import { teamWord } from "../match/teamPlay";

/** A stall shorter than this is ordinary jitter and shows nothing. */
export const STALL_SHOW_MS = 400;
/** Waits longer than this offer a way out. */
const OFFER_LEAVE_MS = 10_000;
/**
 * How long a notice stays over the battle once it shows (Team up, S44: "Your
 * teammate had to go. Keep going!"): long enough for a child to read it
 * twice, where a battle banner is up for under two seconds.
 */
export const NOTICE_MS = 5000;

/** A notice's first sentence is its title; the rest sits under it ("Keep going!"). */
export function noticeLines(text: string): { title: string; body?: string } {
  const [title, ...more] = text.split(/(?<=[.!?؟])\s+/);
  return more.length > 0 ? { title, body: more.join(" ") } : { title };
}

/**
 * A calm notice's clock (pure; the overlay asks it on each frame it draws).
 * A notice waits until it is first asked for while the battle is on screen
 * (a friend still on the first-time guide sees it when the battle starts),
 * then stays NOTICE_MS. A battle that has ended drops it, so it never sits
 * over the result screen. Nothing here sets a timer.
 */
export class NoticeClock {
  private n: { text: string; icon: IconName; at: number | null } | null = null;

  set(text: string, ic: IconName): void {
    this.n = { text, icon: ic, at: null };
  }

  clear(): void {
    this.n = null;
  }

  /** The notice to show at `now` (ms), or null. */
  at(now: number, ended: boolean): { text: string; icon: IconName } | null {
    const n = this.n;
    if (!n) return null;
    n.at ??= now;
    if (ended || now - n.at >= NOTICE_MS) {
      this.n = null;
      return null;
    }
    return { text: n.text, icon: n.icon };
  }
}

export interface OverlayActions {
  onHome(): void;
  onLobby(): void;
  onLeave(): void;
  /** The opponent left mid-match (the result screen shows our win); quick = a quick match. */
  onOpponentLeft(exit: OpponentExit | null, quick: boolean): void;
  /** Accept the other player's rematch offer (the result banner's button). */
  onRematch(): void;
}

/** The mid-match banner when the opponent quits: quick = a quick-match stranger. */
export function opponentLeftBanner(exit: OpponentExit | null, quick: boolean): string {
  if (exit === "gave-up") return tr("Your opponent gave up — you win!", "استسلم خصمك — لقد فزت!");
  return quick
    ? tr("Your opponent left — you win!", "غادر خصمك — لقد فزت!")
    : tr("Your friend left — you win!", "غادر صديقك — لقد فزت!");
}

/** What the result screen says about the other player after the match. */
export type ResultOffer =
  | "none"
  /** They asked for a rematch: offer ours right there. */
  | "rematch"
  /** They forfeited mid-match. */
  | "gave-up"
  /** They left: dropped past the grace or closed the page mid-match, or left after it. */
  | "left"
  /** We forfeited (the forfeiter's own result): no rematch, a new game instead. */
  | "forfeit"
  /**
   * The match finished but the room is gone without the other player
   * leaving it (our link closed: a relay restart, the room's time limit,
   * a lost connection while the result is up). No rematch: a new game.
   */
  | "closed";

/** The session facts the result line depends on. */
export interface OfferInput {
  view: SessionView;
  peerWantsRematch: boolean;
  opponentExit: OpponentExit | null;
  /** session.canRematch(); omitted = still open (the line then says nothing). */
  canRematch?: boolean;
}

/** Pick the result line for a session (pure; see {@link ResultOffer}). */
export function resultOffer(i: OfferInput): ResultOffer {
  if (i.view.t !== "ended") return "none";
  if (i.view.reason === "opponent-left") return i.opponentExit === "gave-up" ? "gave-up" : "left";
  if (i.view.reason === "forfeit") return "forfeit";
  if (i.view.reason !== "finished") return "none";
  if (i.peerWantsRematch) return "rematch";
  if (i.opponentExit) return "left";
  // The result's own Rematch button steps aside once a rematch can't
  // happen, so the line must offer the way on instead of saying nothing.
  return i.canRematch === false ? "closed" : "none";
}

/**
 * Whether the result screen's own Rematch button (render3d/result.ts) can
 * still rematch. When it can't, restartOnline() would only open the lobby,
 * so the button is hidden (online.css) and the result line carries "New
 * friend game" instead. While our rematch request waits it keeps its place
 * (the waiting card covers it).
 */
export function resultRematchOpen(i: { view: SessionView; canRematch: boolean }): boolean {
  return i.canRematch || i.view.t === "rematchWait";
}

/**
 * Words, icon and button for a result line; quick = a quick-match stranger;
 * team = a team game (S44), whose words are about the teammate and Play
 * again, calm, never a rematch against anyone.
 */
export function offerContent(
  o: ResultOffer,
  quick: boolean,
  team = false,
): { text: string; icon: IconName; button: string; action: "rematch" | "lobby" } | null {
  if (team) {
    switch (o) {
      case "rematch":
        return { text: teamWord("wantsAgain"), icon: "handshake", button: teamWord("playAgain"), action: "rematch" };
      case "gave-up":
      case "left":
        return { text: teamWord("mateLeft"), icon: "users", button: teamWord("newTeamGame"), action: "lobby" };
      case "forfeit":
      case "closed":
        return { text: tr("This game room closed", "أُغلقت غرفة اللعب هذه"), icon: "wifi", button: teamWord("newTeamGame"), action: "lobby" };
      case "none":
        return null;
    }
  }
  // "New friend game" (S21): it opens the friends-only lobby, never a stranger.
  const newFriendGame = tr("New friend game", "مباراة جديدة مع صديق");
  switch (o) {
    case "rematch":
      return {
        text: quick
          ? tr("Your opponent wants a rematch! Tap Rematch", "خصمك يريد مباراة ثأرية! اضغط «مباراة ثأرية»")
          : tr("Your friend wants a rematch! Tap Rematch", "صديقك يريد مباراة ثأرية! اضغط «مباراة ثأرية»"),
        icon: "handshake",
        button: tr("Rematch", "مباراة ثأرية"),
        action: "rematch",
      };
    case "gave-up":
      return { text: tr("Your opponent gave up", "استسلم خصمك"), icon: "flag", button: newFriendGame, action: "lobby" };
    case "left":
      return {
        text: quick
          ? tr("Your opponent left the match", "غادر خصمك المباراة")
          : tr("Your friend left the match", "غادر صديقك المباراة"),
        icon: "users",
        button: newFriendGame,
        action: "lobby",
      };
    case "forfeit":
      return { text: tr("You gave up this match", "استسلمت في هذه المباراة"), icon: "flag", button: newFriendGame, action: "lobby" };
    case "closed":
      return { text: tr("This game room closed", "أُغلقت غرفة اللعب هذه"), icon: "wifi", button: newFriendGame, action: "lobby" };
    case "none":
      return null;
  }
}

type Action = "home" | "lobby" | "leave" | "cancel";

interface Card {
  /** Stable identity: the DOM is rebuilt only when this changes. */
  key: string;
  icon: IconName | "spinner";
  title: string;
  body?: string;
  timer?: string;
  actions: Action[];
  /** Ended states block the arena; waits don't. */
  blocking: boolean;
  tone: "wait" | "end";
}

/** RTT quality bands for the pip. */
export function rttBand(ms: number): "good" | "ok" | "bad" {
  return ms < 120 ? "good" : ms < 250 ? "ok" : "bad";
}

/**
 * The connection as 1 to 3 bars, like a phone's signal (no milliseconds on
 * screen): 3 good, 2 ok, 1 slow, 0 with no link at all (rtt < 0).
 */
export function connectionBars(rtt: number): 0 | 1 | 2 | 3 {
  if (rtt < 0) return 0;
  const band = rttBand(rtt);
  return band === "good" ? 3 : band === "ok" ? 2 : 1;
}

/** The bars in words, for a screen reader. */
export function connectionWords(bars: 0 | 1 | 2 | 3): string {
  switch (bars) {
    case 0:
      return tr("Connection lost", "انقطع الاتصال");
    case 1:
      return tr("Connection: slow, 1 of 3 bars", "الاتصال: بطيء");
    case 2:
      return tr("Connection: OK, 2 of 3 bars", "الاتصال: مقبول");
    case 3:
      return tr("Connection: good, 3 of 3 bars", "الاتصال: جيد");
  }
}

/**
 * What the overlay card shows for a session view (null: no card). quick: a
 * quick-match stranger ("your opponent"); a friend game says "your friend".
 * team: a team game (S44) says "your teammate", and its waits show no
 * clock (nothing to hurry: the computer waits too).
 */
export function overlayCard(v: SessionView, prev: SessionView["t"] | null, quick = false, team = false): Card | null {
  if (team) {
    const t = teamCard(v);
    if (t !== undefined) return t;
  }
  switch (v.t) {
    case "stalled": {
      if (v.ms < STALL_SHOW_MS) return null;
      return {
        key: `stalled${v.ms >= OFFER_LEAVE_MS ? "+" : ""}`,
        icon: "spinner",
        title: tr("Waiting for opponent…", "بانتظار الخصم…"),
        timer: fmtTime(v.ms / 1000),
        actions: v.ms >= OFFER_LEAVE_MS ? ["leave"] : [],
        blocking: false,
        tone: "wait",
      };
    }
    case "peerDropped":
      return {
        key: "dropped",
        icon: "spinner",
        title: tr("Opponent reconnecting…", "الخصم يعيد الاتصال…"),
        timer: tr(`${v.graceLeft}s`, `${fmtNum(v.graceLeft)}\u00a0ث`),
        actions: ["leave"],
        blocking: false,
        tone: "wait",
      };
    case "peerPaused":
      return {
        key: "paused",
        icon: "pause",
        title: tr("Opponent paused", "خصمك أوقف اللعبة مؤقتًا"),
        body: tr("They left the game for a moment.", "خرج من اللعبة للحظة."),
        actions: ["leave"],
        blocking: false,
        tone: "wait",
      };
    case "reconnecting":
      return {
        key: `reconnecting${v.attempt}`,
        icon: "spinner",
        title: tr("Reconnecting…", "جارٍ إعادة الاتصال…"),
        body: tr(
          `Attempt ${v.attempt} of ${RESUME_BACKOFF_MS.length}`,
          `المحاولة ${fmtNum(v.attempt)} من ${fmtNum(RESUME_BACKOFF_MS.length)}`,
        ),
        actions: ["leave"],
        blocking: false,
        tone: "wait",
      };
    case "rematchWait":
      return {
        key: "rematch",
        icon: "spinner",
        title: tr("Waiting for rematch…", "بانتظار مباراة الإعادة…"),
        body: quick
          ? tr("Your opponent needs to tap Rematch too.", "يجب أن يضغط خصمك «مباراة ثأرية» أيضًا.")
          : tr("Your friend needs to tap Rematch too.", "يجب أن يضغط صديقك «مباراة ثأرية» أيضًا."),
        actions: ["cancel"],
        blocking: true,
        tone: "wait",
      };
    case "ended":
      switch (v.reason) {
        case "desync":
          return {
            key: "desync",
            icon: "flag",
            title: tr("No contest — out of sync", "لا نتيجة — فقدنا التزامن"),
            body: tr(
              "Your two games stopped matching, so this one doesn't count.",
              "لم تعد اللعبتان متطابقتين، لذلك لا تُحتسب هذه المباراة.",
            ),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        case "no-contest":
          return {
            key: "no-contest",
            icon: "flag",
            title: tr("No contest — connection stalled", "لا نتيجة — توقف الاتصال"),
            body: tr(
              "Neither side could tell who dropped, so this one doesn't count.",
              "لم يتمكن أي طرف من معرفة من انقطع، لذلك لا تُحتسب هذه المباراة.",
            ),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        case "connection-lost":
          return {
            key: "lost",
            icon: "wifi",
            title: tr("Connection lost", "انقطع الاتصال"),
            body: tr("We couldn't get back into the match.", "لم نتمكن من العودة إلى المباراة."),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        case "server-restart":
          return {
            key: "restart",
            icon: "wrench",
            title: tr("The game server restarted", "أُعيد تشغيل خادم اللعبة"),
            body: tr("This match was stopped. Start a new one in a moment.", "توقفت هذه المباراة. ابدأ واحدة جديدة بعد قليل."),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        case "expired":
          return {
            key: "expired",
            icon: "info",
            title: tr("This match expired", "انتهت مهلة هذه المباراة"),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        case "opponent-left":
          // Mid-match the result screen shows the win; while waiting for a
          // rematch there is no result to fall back on, so say it here.
          if (prev !== "rematchWait") return null;
          return {
            key: "left-rematch",
            icon: "handshake",
            title: quick ? tr("Your opponent left", "غادر خصمك") : tr("Your friend left", "غادر صديقك"),
            body: tr("No rematch this time.", "لا مباراة إعادة هذه المرة."),
            actions: ["home", "lobby"],
            blocking: true,
            tone: "end",
          };
        default:
          return null;
      }
    default:
      return null;
  }
}

/** A team game's own cards (undefined: the same card as any friend game). */
function teamCard(v: SessionView): Card | null | undefined {
  const wait = (key: string, title: string, actions: Action[], body?: string, ic: IconName | "spinner" = "spinner"): Card => ({
    key,
    icon: ic,
    title,
    ...(body ? { body } : {}),
    actions,
    blocking: false,
    tone: "wait",
  });
  switch (v.t) {
    case "teamWait":
      // The teammate is reading the guide or getting ready: calm, and a way out after a while.
      if (v.ms < STALL_SHOW_MS) return null;
      return wait(`team-ready${v.ms >= OFFER_LEAVE_MS ? "+" : ""}`, teamWord("gettingReady"), v.ms >= OFFER_LEAVE_MS ? ["leave"] : []);
    case "stalled":
      if (v.ms < STALL_SHOW_MS) return null;
      return wait(`team-stalled${v.ms >= OFFER_LEAVE_MS ? "+" : ""}`, teamWord("waiting"), v.ms >= OFFER_LEAVE_MS ? ["leave"] : []);
    case "peerDropped":
      return wait("team-dropped", teamWord("reconnecting"), ["leave"]);
    case "peerPaused":
      return wait("team-paused", teamWord("paused"), ["leave"], tr("They left the game for a moment.", "خرج من اللعبة للحظة."), "pause");
    case "rematchWait":
      return { key: "team-again", icon: "spinner", title: teamWord("waiting"), body: teamWord("againToo"), actions: ["cancel"], blocking: true, tone: "wait" };
    default:
      return undefined;
  }
}

function actionLabel(a: Action): string {
  switch (a) {
    case "home":
      return tr("Home", "الرئيسية");
    case "lobby":
      return tr("New match", "مباراة جديدة");
    case "leave":
      return tr("Leave match", "مغادرة المباراة");
    case "cancel":
      return tr("Cancel", "إلغاء");
  }
}

/** The views in which the RTT pip shows (a match is on screen). */
const PIP_VIEWS = new Set<SessionView["t"]>(["playing", "stalled", "teamWait", "peerDropped", "peerPaused", "reconnecting"]);

export class OnlineOverlay {
  private readonly root: HTMLElement;
  private readonly pip: HTMLElement;
  private readonly scrim: HTMLElement;
  private readonly card: HTMLElement;
  private readonly cardIcon: HTMLElement;
  private readonly cardTitle: HTMLElement;
  private readonly cardBody: HTMLElement;
  private readonly cardTimer: HTMLElement;
  private readonly cardActions: HTMLElement;
  private session: OnlineSession | null = null;
  private unsub: (() => void) | null = null;
  private cardKey = "";
  private pipKey = "";
  private lastView: SessionView["t"] | null = null;
  private prevView: SessionView["t"] | null = null;
  /** A calm notice waiting to show, or showing (see {@link notice}). */
  private readonly notes = new NoticeClock();
  private topbarH = 0;
  private topbarCheckedAt = 0;
  /** The result screen's online line (see {@link resultLine}). */
  private offerEl: HTMLElement | null = null;
  private offerKey = "";
  /** The line's data-rematch: "no" hides the result's own Rematch button. */
  private rematchKey = "";

  constructor(private readonly actions: OverlayActions) {
    const root = document.createElement("div");
    root.className = "online-overlay";
    root.hidden = true;
    root.innerHTML =
      `<div class="oo-pip" role="img" hidden><i class="oo-pip__bar"></i><i class="oo-pip__bar"></i><i class="oo-pip__bar"></i></div>` +
      `<div class="oo-scrim" hidden></div>` +
      `<div class="oo-card" role="status" aria-live="polite" hidden>` +
      `<div class="oo-card__icon"></div><div class="oo-card__title"></div>` +
      `<div class="oo-card__body"></div><div class="oo-card__timer"></div>` +
      `<div class="oo-card__actions"></div></div>`;
    const q = (sel: string): HTMLElement => root.querySelector<HTMLElement>(sel)!;
    this.root = root;
    this.pip = q(".oo-pip");
    this.scrim = q(".oo-scrim");
    this.card = q(".oo-card");
    this.cardIcon = q(".oo-card__icon");
    this.cardTitle = q(".oo-card__title");
    this.cardBody = q(".oo-card__body");
    this.cardTimer = q(".oo-card__timer");
    this.cardActions = q(".oo-card__actions");
  }

  /** Follow a session until detach(). */
  attach(s: OnlineSession): void {
    this.detach();
    this.session = s;
    if (!this.root.isConnected) document.body.appendChild(this.root);
    this.root.hidden = false;
    this.unsub = on("frame", () => this.render());
  }

  detach(): void {
    this.unsub?.();
    this.unsub = null;
    this.session = null;
    this.notes.clear();
    this.showOffer("none", false);
    this.showRematch(true);
    this.cardKey = "";
    this.pipKey = "";
    this.lastView = null;
    this.prevView = null;
    this.root.hidden = true;
    this.card.hidden = true;
    this.scrim.hidden = true;
    this.pip.hidden = true;
  }

  /**
   * The live line for the result screen: what the other player did after
   * the match (or how they quit it). The same element is returned every
   * time and kept current each frame, so an offer that arrives while the
   * result is up shows at once. Hidden while there is nothing to say.
   */
  resultLine(): HTMLElement {
    if (!this.offerEl) {
      const el = document.createElement("div");
      el.className = "oo-offer";
      if (ARABIC) el.dir = "rtl"; // icon first, at the right, like the lobby
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.hidden = true;
      this.offerEl = el;
    }
    this.offerKey = "";
    this.rematchKey = "";
    this.renderOffer();
    return this.offerEl;
  }

  private renderOffer(): void {
    const s = this.session;
    if (!s || !s.inMatch) {
      this.showOffer("none", false);
      this.showRematch(true);
      return;
    }
    const view = s.view();
    const canRematch = s.canRematch();
    const offer = resultOffer({ view, peerWantsRematch: s.peerWantsRematch, opponentExit: s.opponentExit, canRematch });
    this.showOffer(offer, s.quickMatch, s.team);
    this.showRematch(resultRematchOpen({ view, canRematch }));
  }

  /** Tell the result panel whether its own Rematch button still rematches. */
  private showRematch(open: boolean): void {
    const el = this.offerEl;
    const key = open ? "yes" : "no";
    if (!el || key === this.rematchKey) return;
    this.rematchKey = key;
    el.dataset.rematch = key;
  }

  private showOffer(offer: ResultOffer, quick: boolean, team = false): void {
    const el = this.offerEl;
    const key = `${offer}:${quick ? 1 : 0}:${team ? 1 : 0}`;
    if (!el || key === this.offerKey) return;
    this.offerKey = key;
    const c = offerContent(offer, quick, team);
    el.hidden = !c;
    el.dataset.kind = offer;
    el.classList.toggle("is-still", reducedMotion());
    if (!c) {
      el.replaceChildren();
      return;
    }
    const ic = document.createElement("span");
    ic.className = "oo-offer__icon";
    ic.innerHTML = icon(c.icon);
    const text = document.createElement("span");
    text.className = "oo-offer__text";
    text.textContent = c.text;
    const btn = button({
      variant: c.action === "rematch" ? "cta" : "primary",
      label: c.button,
      onClick: () => (c.action === "rematch" ? this.actions.onRematch() : this.actions.onLobby()),
    });
    btn.classList.add("oo-offer__btn");
    el.replaceChildren(ic, text, btn);
    // A landscape phone may have scrolled the result past it: bring it in.
    if (el.isConnected && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }

  private render(): void {
    const s = this.session;
    if (!s) return;
    this.renderOffer();
    // Nothing to show until the match is on screen (the lobby has its own status).
    if (!s.inMatch || document.getElementById("deckpicker")?.classList.contains("show")) {
      this.showCard(null);
      this.showPip(null);
      return;
    }
    const v = s.view();
    if (v.t !== this.lastView) {
      this.prevView = this.lastView;
      this.lastView = v.t;
      if (v.t === "ended" && v.reason === "opponent-left" && this.prevView !== "rematchWait") {
        this.actions.onOpponentLeft(s.opponentExit, s.quickMatch);
      }
    }
    // A card the session needs comes first; a notice shows when there is none.
    this.showCard(overlayCard(v, this.prevView, s.quickMatch, s.team) ?? this.noticeCard(!!s.battle?.result));
    this.showPip(PIP_VIEWS.has(v.t) ? (v.t === "reconnecting" ? -1 : s.rtt) : null);
  }

  /**
   * A short, calm card over the battle that needs no answer (Team up: the
   * teammate had to go and this tablet plays on), timed by {@link NoticeClock}.
   * A card the session needs (reconnecting, paused) shows first.
   */
  notice(text: string, ic: IconName = "users"): void {
    this.notes.set(text, ic);
  }

  private noticeCard(ended: boolean): Card | null {
    const n = this.notes.at(performance.now(), ended);
    if (!n) return null;
    return { key: `notice|${n.text}`, icon: n.icon, ...noticeLines(n.text), actions: [], blocking: false, tone: "wait" };
  }

  private showCard(c: Card | null): void {
    if (!c) {
      if (this.cardKey !== "") {
        this.cardKey = "";
        this.card.hidden = true;
        this.scrim.hidden = true;
      }
      return;
    }
    if (c.key !== this.cardKey) {
      this.cardKey = c.key;
      this.card.hidden = false;
      this.card.dataset.tone = c.tone;
      this.card.classList.toggle("is-still", reducedMotion());
      this.scrim.hidden = !c.blocking;
      this.card.setAttribute("role", c.blocking ? "alertdialog" : "status");
      this.cardIcon.innerHTML = c.icon === "spinner" ? '<span class="oo-spinner"></span>' : icon(c.icon);
      this.cardTitle.textContent = c.title;
      this.cardBody.textContent = c.body ?? "";
      this.cardBody.hidden = !c.body;
      this.cardActions.replaceChildren(
        ...c.actions.map((a, i) =>
          button({
            variant: c.actions.length > 1 && i === c.actions.length - 1 ? "cta" : a === "leave" ? "ghost" : "secondary",
            label: actionLabel(a),
            onClick: () => this.run(a),
          }),
        ),
      );
      this.cardActions.hidden = c.actions.length === 0;
    }
    const timer = c.timer ?? "";
    if (this.cardTimer.textContent !== timer) this.cardTimer.textContent = timer;
    this.cardTimer.hidden = !timer;
  }

  /** rtt: ms, -1 for "no link", null to hide. */
  private showPip(rtt: number | null): void {
    const key = rtt === null ? "" : rtt < 0 ? "x" : String(Math.round(rtt / 5) * 5);
    if (key === this.pipKey) return;
    this.pipKey = key;
    this.pip.hidden = rtt === null;
    if (rtt === null) return;
    // Sit just under the top bar (its height varies with safe areas).
    const now = performance.now();
    if (now - this.topbarCheckedAt > 1000) {
      this.topbarCheckedAt = now;
      this.topbarH = document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 0;
      this.root.style.setProperty("--oo-top", `${Math.round(this.topbarH)}px`);
    }
    const band = rtt < 0 ? "bad" : rttBand(rtt);
    this.pip.dataset.q = band;
    // 1 to 3 bars, like a phone's signal: a child reads bars, not milliseconds.
    const bars = connectionBars(rtt);
    this.pip.dataset.bars = String(bars);
    this.pip.querySelectorAll<HTMLElement>(".oo-pip__bar").forEach((b, i) => b.classList.toggle("is-on", i < bars));
    this.pip.setAttribute("aria-label", connectionWords(bars));
  }

  private run(a: Action): void {
    if (a === "lobby") this.actions.onLobby();
    else if (a === "leave") this.actions.onLeave();
    else this.actions.onHome();
  }
}
