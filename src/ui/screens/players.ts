/**
 * Players on one tablet (S61), on screen:
 *
 * - "Who is playing?": each child taps their own badge (ui/playerCrests.ts).
 *   It opens when the game starts and the tablet has two players or more
 *   (after the edition gate and the boot, before Home, the guided battle or
 *   a friend's invite; never over a battle), once a session: a reload does
 *   not ask again. It also opens when the game comes back to Home after
 *   WHO_AGAIN_AFTER_MS away, the tablet having likely changed hands. With
 *   one player it never shows: the game opens straight to Home as before.
 * - The Me tab's Players card: Switch player, Add a player (a child can do
 *   it: the new player picks a badge and starts from the beginning in the
 *   tablet's edition), Change badge, and Remove a player.
 * - Removing a player is for a grown-up: main.ts plugs the grown-ups gate
 *   in (`setGrownUpGate`) with sums only, the sheet first offers that
 *   player's save code, and the last step is a hold. Their game is kept
 *   aside with the two removed before them, and the Grown-ups corner can
 *   bring any of the three back (bringBackRows).
 *
 * No names, no accounts, nothing sent anywhere. Switching and adding write
 * through meta/players.ts and then reload the page, so every loader reads
 * the new player's game.
 */
import type { AppCtx } from "../../app/ctx";
import { emit, on } from "../../app/hooks";
import { bootRecovery, markLeaving, myGen, setMyGen } from "../../app/playersBoot";
import { problemLog } from "../../app/problemLog";
import type { Recovery } from "../../meta/players";
import {
  MAX_PLAYERS,
  PLAYER_CREST_COUNT,
  addPlayer,
  bundleOf,
  bundleSummary,
  freeCrests,
  readRoster,
  removePlayer,
  removedPlayers,
  restoreRemoved,
  setPlayerCrest,
  switchPlayer,
  type PlayerBundle,
  type PlayerFail,
  type PlayerStore,
} from "../../meta/players";
import { button, holdToasts, toast, trapOrder } from "../components";
import { fmtNum, tr } from "../i18n";
import { icon } from "../icons";
import { PLAYER_CRESTS, playerCrestArt } from "../playerCrests";
import { PREFS_KEY } from "../prefs";
import { GIFT_PULSE_KEY } from "./chests";
import { holdSplashForReload } from "./editionGate";
import { applyDir, applyMotion, section } from "./frame";
import { saveErrorText } from "./saveWords";
// The save sheets load on first use (src/app/pieces.ts). What they used to
// bring into the start first still comes in here, in the same order, so the
// game starts up exactly as before (src/app/pieces.test.ts).
import "../../meta/saveCode";
import "../styles/save.css";
import { savesPiece } from "../../app/pieces";
import { lazyCall } from "../pieceWait";
const openCodeSheet = lazyCall(savesPiece, (m) => m.openCodeSheet);
import "../styles/players.css";

/** Set in sessionStorage once "Who is playing?" was answered (a reload does not ask again). */
export const PLAYER_PICKED_KEY = "cr-clone-player-picked";
/** Away this long, the tablet has likely changed hands: Home asks again. */
export const WHO_AGAIN_AFTER_MS = 20 * 60_000;
/** How long "Hold to remove" is held. */
export const HOLD_TO_REMOVE_MS = 2000;

/** What owns the screen already (a sheet, a dialog, the gift reveal, Home's own sheets). */
const BUSY = ".ui-sheet, .ui-modal, .rw-reveal, .wn-backdrop, .nc-backdrop, .um-backdrop, .wp-backdrop";

export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** What the screens need (injectable for tests). */
export interface PlayersDeps {
  store?: PlayerStore | null;
  session?: SessionStore | null;
  reload?: () => void;
  now?: () => number;
  /** Wait for this first (a battle left mid-way is counted for the player who left it). */
  before?: () => Promise<unknown>;
}

interface Resolved {
  store: PlayerStore | null;
  session: SessionStore | null;
  reload: () => void;
  now: () => number;
  before: () => Promise<unknown>;
}

function localStore(): PlayerStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): SessionStore | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function reloadPage(): void {
  holdSplashForReload();
  location.reload();
}

function resolve(d: PlayersDeps): Resolved {
  return {
    store: d.store === undefined ? localStore() : d.store,
    session: d.session === undefined ? sessionStore() : d.session,
    reload: d.reload ?? reloadPage,
    now: d.now ?? Date.now,
    before: d.before ?? (() => Promise.resolve()),
  };
}

// ---- Words ------------------------------------------------------------------------------

/** Every sentence a child reads here, [English, Arabic], eight words or fewer (wordsPerLine). */
export const PLAYER_WORDS = {
  who: ["Who is playing?", "مَن يلعب؟"],
  newPlayer: ["New player", "لاعب جديد"],
  pickBadge: ["Pick your badge.", "اختر شارتك."],
  freshStart: ["A new player starts from the beginning.", "يبدأ اللاعب الجديد من البداية."],
  letsPlay: ["Let's play!", "هيا نلعب!"],
  back: ["Back", "رجوع"],
  close: ["Close", "إغلاق"],
  players: ["Players", "اللاعبون"],
  playingNow: ["Playing now", "يلعب الآن"],
  switchPlayer: ["Switch player", "بدّل اللاعب"],
  addPlayer: ["Add a player", "أضف لاعبًا"],
  changeBadge: ["Change badge", "غيّر الشارة"],
  removePlayer: ["Remove a player", "أزل لاعبًا"],
  shareLead: ["Sharing this tablet? Each player keeps their own game.", "تتشاركون هذا الجهاز؟ لكل لاعب لعبته الخاصة."],
  fourMost: ["Four players is the most.", "أربعة لاعبين هو الحد الأقصى."],
  badgeTaken: ["Another player has that badge.", "هذه الشارة للاعب آخر."],
  nothingChanged: ["Nothing changed.", "لم يتغيّر شيء."],
  removeTitle: ["Remove a player", "إزالة لاعب"],
  removePick: ["Which player should be removed?", "أي لاعب تريد إزالته؟"],
  removeBack: ["A grown-up can bring them back later.", "يمكن للكبار إعادته لاحقًا."],
  removeOnce: ["The last three removed can come back.", "يمكن إعادة آخر ثلاثة لاعبين أُزيلوا."],
  removeKeep: ["Copy their save code first to keep it.", "انسخ رمز حفظه أولًا للاحتفاظ بها."],
  copyCode: ["Copy their save code", "انسخ رمز حفظه"],
  holdRemove: ["Hold to remove", "اضغط مطولًا للإزالة"],
  remove: ["Remove", "إزالة"],
  removed: ["Player removed.", "أُزيل اللاعب."],
  bringBackTitle: ["Players", "اللاعبون"],
  bringBackHow: ["Removed from this tablet.", "أُزيل من هذا الجهاز."],
  bringBackBtn: ["Bring back", "أعِده"],
  broughtBack: ["They are back!", "عاد اللاعب!"],
  codeIntro: ["Keep this code. Load it later to bring this game back.", "احتفظ بهذا الرمز. حمّله لاحقًا لتعود هذه اللعبة."],
  grownUp: ["For grown-ups", "للكبار"],
} as const satisfies Record<string, readonly [string, string]>;

const w = (k: keyof typeof PLAYER_WORDS): string => tr(...(PLAYER_WORDS[k] as readonly [string, string]));

/** A badge's name in the edition's language. */
export function badgeName(crest: number): string {
  const c = PLAYER_CRESTS[crest] ?? PLAYER_CRESTS[0];
  return tr(...c.name);
}

/** The words for a player button: their badge, their name if they typed one, and their trophies. */
export function playerLabel(crest: number, b: PlayerBundle | null): string {
  const { trophies, name } = bundleSummary(b);
  const who = name ? `${badgeName(crest)}${tr(", ", "، ")}${name}` : badgeName(crest);
  return tr(`${who}: ${trophies} ${trophies === 1 ? "trophy" : "trophies"}`, `${who}، الكؤوس: ${fmtNum(trophies)}`);
}

function failText(reason: PlayerFail): string {
  if (reason === "storage") return saveErrorText("storage");
  if (reason === "full") return w("fourMost");
  if (reason === "crest") return w("badgeTaken");
  return w("nothingChanged");
}

/** An element with a class (and text). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Drawn art (SVG markup) in its own span. */
function art(markup: string, className = "wp-art"): HTMLElement {
  const a = el("span", className);
  a.setAttribute("aria-hidden", "true");
  a.innerHTML = markup;
  return a;
}

/** The trophies chip under a badge. */
function trophyChip(n: number): HTMLElement {
  const chip = el("span", "wp-trophies");
  chip.appendChild(art(icon("trophy"), "wp-ic"));
  chip.appendChild(el("b", "", fmtNum(n)));
  return chip;
}

// ---- When "Who is playing?" shows ---------------------------------------------------------

/** Two players or more, and not answered yet in this session. */
export function whoIsPlayingDue(deps: PlayersDeps = {}): boolean {
  const r = resolve(deps);
  if (!r.store) return false;
  const roster = readRoster(r.store);
  if (!roster || roster.players.length < 2) return false;
  try {
    return r.session?.getItem(PLAYER_PICKED_KEY) !== "1";
  } catch {
    return true;
  }
}

function markPicked(session: SessionStore | null): void {
  try {
    session?.setItem(PLAYER_PICKED_KEY, "1");
  } catch {
    // no session storage: a reload asks again, which is harmless
  }
}

// ---- Doing it ---------------------------------------------------------------------------

/**
 * Switch to player `id` and reload. The tab's own switch count moves on
 * before the keys change, so its guard keeps letting it write. A tab that
 * another tab's switch left behind just reloads.
 */
export async function switchAndReload(id: string, deps: PlayersDeps = {}): Promise<boolean> {
  const r = resolve(deps);
  if (!r.store) {
    toast(saveErrorText("storage"), "danger");
    return false;
  }
  await r.before();
  const res = switchPlayer(r.store, id, { gen: myGen(), now: r.now(), onGen: setMyGen });
  if (!res.ok) {
    if (res.reason === "stale" || res.reason === "busy") r.reload();
    else toast(failText(res.reason), "danger");
    return false;
  }
  // The usual keys hold the next player's game now: until the reload, this
  // page writes none of them (the play clock's last tick, the page being
  // hidden), so nothing of this player lands in theirs.
  markLeaving();
  markPicked(r.session);
  try {
    r.session?.removeItem(GIFT_PULSE_KEY); // the shelf pointer was for the player before
  } catch {
    // no session storage
  }
  r.reload();
  return true;
}

/** Add a player with this badge, then switch to them (they start fresh). */
export async function addAndReload(crest: number, deps: PlayersDeps = {}): Promise<boolean> {
  const r = resolve(deps);
  if (!r.store) {
    toast(saveErrorText("storage"), "danger");
    return false;
  }
  await r.before();
  const res = addPlayer(r.store, crest, myGen(), r.now());
  if (!res.ok) {
    if (res.reason === "stale" || res.reason === "busy") r.reload();
    else toast(failText(res.reason), "danger");
    return false;
  }
  return switchAndReload(res.id, { ...deps, before: undefined });
}

// ---- The overlay ------------------------------------------------------------------------

export interface WhoOpts extends PlayersDeps {
  /**
   * At the start of a visit: a child must pick (no close button), and the
   * screen behind is covered. From the Me tab: a close button, Escape and
   * the active badge all close it.
   */
  launch: boolean;
  /** Start on the badge picker for a new player. */
  adding?: boolean;
  /** The child picked the player who is playing already: carry on. */
  onStay?: () => void;
  /**
   * It is the first screen of the visit (main.ts at the start): say so on
   * the screen hook, with no scene, so the arena does not draw behind it.
   */
  firstScreen?: boolean;
}

/** The screen id "Who is playing?" gives the screen hook when it is the first screen. */
export const WHO_SCREEN = "who";

/**
 * The New player tile's picture: an empty dashed seat with a little gold
 * figure in it (it was a big plus sign, which draws a cross: the owner's
 * rule is that no cross is drawn anywhere).
 */
export function svgNewPlayer(): string {
  return (
    `<svg class="wp-plus" viewBox="0 0 64 64" aria-hidden="true" focusable="false">` +
    `<circle fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 5" cx="32" cy="32" r="28"/>` +
    `<path fill="#ffd23f" stroke="#1a1030" stroke-width="2.6" stroke-linejoin="round" d="M17.5 47.5c0-8.6 6.5-13.5 14.5-13.5s14.5 4.9 14.5 13.5z"/>` +
    `<circle fill="#ffd23f" stroke="#1a1030" stroke-width="2.6" cx="32" cy="23.5" r="8"/>` +
    `</svg>`
  );
}

/**
 * "Who is playing?" (and, inside it, the badge picker for a new player).
 * Returns the close function.
 */
export function openWhoIsPlaying(_ctx: Pick<AppCtx, "tr">, opts: WhoOpts): () => void {
  const r = resolve(opts);
  const root = document.createElement("div");
  root.className = `wp-backdrop${opts.launch ? " is-launch" : ""}`;
  applyDir(root);
  applyMotion(root);
  const sheet = document.createElement("section");
  sheet.className = "wp-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wp-title");
  root.appendChild(sheet);

  let closed = false;
  let busy = false;
  const keys = new AbortController();
  // At launch, the start-up messages ("Ready to play offline!", the new
  // season) wait until a badge is picked, as they wait for Home's sheets
  // (components.ts holdToasts): a child choosing a badge is not covered by
  // them, and none runs out unseen. A switch or an add that fails lets them
  // out at once, so its own message shows.
  const letToastsOut = opts.launch ? holdToasts() : (): void => {};
  const close = (): void => {
    if (closed) return;
    closed = true;
    keys.abort();
    root.remove();
    letToastsOut();
  };
  const stay = (): void => {
    markPicked(r.session);
    close();
    opts.onStay?.();
  };
  document.addEventListener(
    "keydown",
    (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !opts.launch) {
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
  if (!opts.launch) {
    root.addEventListener("click", (ev) => {
      if (ev.target === root) close();
    });
  }

  const head = (title: string, back?: () => void): void => {
    sheet.innerHTML = "";
    const h = document.createElement("header");
    h.className = "wp-head";
    if (back) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wp-x wp-back";
      b.setAttribute("aria-label", w("back"));
      b.innerHTML = icon("back", "icon-back");
      b.addEventListener("click", back);
      h.appendChild(b);
    }
    const t = document.createElement("h2");
    t.id = "wp-title";
    t.className = "wp-title";
    t.textContent = title;
    h.appendChild(t);
    if (!opts.launch) {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "wp-x";
      x.setAttribute("aria-label", w("close"));
      x.innerHTML = icon("close");
      x.addEventListener("click", close);
      h.appendChild(x);
    }
    sheet.appendChild(h);
  };

  const showWho = (): void => {
    head(w("who"));
    const roster = r.store ? readRoster(r.store) : null;
    const grid = document.createElement("div");
    grid.className = "wp-grid";
    const players = roster?.players ?? [{ id: "p1", crest: 0 }];
    for (const p of players) {
      const b = r.store ? bundleOf(r.store, p.id, r.now()) : null;
      const { trophies, name } = bundleSummary(b);
      const active = !roster || roster.active === p.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `wp-player${active ? " is-active" : ""}`;
      btn.dataset.player = p.id;
      btn.setAttribute("aria-label", playerLabel(p.crest, b));
      const nameEl = el("span", "wp-name", name);
      nameEl.hidden = !name;
      btn.append(art(playerCrestArt(p.crest)), nameEl, trophyChip(trophies));
      btn.addEventListener("click", () => {
        if (busy) return;
        if (active) {
          stay();
          return;
        }
        busy = true;
        sheet.classList.add("is-busy");
        void switchAndReload(p.id, r).then((ok) => {
          if (ok) return;
          letToastsOut();
          busy = false;
          sheet.classList.remove("is-busy");
        });
      });
      grid.appendChild(btn);
    }
    if (players.length < MAX_PLAYERS) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "wp-player wp-add";
      add.append(art(svgNewPlayer()), el("span", "wp-name", w("newPlayer")));
      add.addEventListener("click", () => showAdd(true));
      grid.appendChild(add);
    }
    sheet.appendChild(grid);
    queueMicrotask(() => sheet.querySelector<HTMLButtonElement>(".wp-player.is-active, .wp-player")?.focus({ preventScroll: true }));
  };

  const showAdd = (fromWho: boolean): void => {
    head(w("newPlayer"), fromWho ? showWho : undefined);
    const lead = document.createElement("p");
    lead.className = "wp-lead";
    lead.textContent = w("pickBadge");
    sheet.appendChild(lead);
    let picked = -1;
    const grid = document.createElement("div");
    grid.className = "wp-badges";
    grid.setAttribute("role", "radiogroup");
    grid.setAttribute("aria-label", w("pickBadge"));
    const free = r.store ? freeCrests(r.store) : Array.from({ length: PLAYER_CREST_COUNT - 1 }, (_, i) => i + 1);
    const go = button({
      variant: "cta",
      size: "lg",
      label: w("letsPlay"),
      onClick: () => {
        if (picked < 0 || busy) return;
        busy = true;
        go.disabled = true;
        sheet.classList.add("is-busy");
        void addAndReload(picked, r).then((ok) => {
          if (ok) return;
          letToastsOut();
          busy = false;
          go.disabled = false;
          sheet.classList.remove("is-busy");
        });
      },
    });
    go.classList.add("wp-go");
    go.disabled = true;
    for (const c of free) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wp-badge";
      b.dataset.crest = String(c);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", "false");
      b.setAttribute("aria-label", badgeName(c));
      b.append(art(playerCrestArt(c)), art(icon("check"), "wp-tick"));
      b.addEventListener("click", () => {
        picked = c;
        for (const o of Array.from(grid.querySelectorAll<HTMLElement>(".wp-badge"))) o.setAttribute("aria-checked", String(o === b));
        go.disabled = false;
      });
      grid.appendChild(b);
    }
    sheet.appendChild(grid);
    const fine = document.createElement("p");
    fine.className = "wp-fine";
    fine.textContent = w("freshStart");
    sheet.appendChild(fine);
    sheet.appendChild(go);
    queueMicrotask(() => grid.querySelector<HTMLButtonElement>(".wp-badge")?.focus({ preventScroll: true }));
  };

  if (opts.adding) showAdd(false);
  else showWho();
  document.body.appendChild(root);
  if (opts.firstScreen) emit("screen", { id: WHO_SCREEN, sceneMode: "none" });
  return close;
}

// ---- Changing your badge ------------------------------------------------------------------

/** The badge picker for the player playing now (their own and every badge nobody else has). */
export function openChangeBadge(_ctx: Pick<AppCtx, "tr">, deps: PlayersDeps & { onDone?: () => void } = {}): () => void {
  const r = resolve(deps);
  const roster = r.store ? readRoster(r.store) : null;
  const mine = roster?.players.find((p) => p.id === roster.active);
  const root = document.createElement("div");
  root.className = "wp-backdrop";
  applyDir(root);
  applyMotion(root);
  const sheet = document.createElement("section");
  sheet.className = "wp-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wp-title");
  root.appendChild(sheet);
  const keys = new AbortController();
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    keys.abort();
    root.remove();
    deps.onDone?.();
  };
  document.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        close();
      }
    },
    { capture: true, signal: keys.signal },
  );
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close();
  });
  const h = document.createElement("header");
  h.className = "wp-head";
  const t = document.createElement("h2");
  t.id = "wp-title";
  t.className = "wp-title";
  t.textContent = w("changeBadge");
  const x = document.createElement("button");
  x.type = "button";
  x.className = "wp-x";
  x.setAttribute("aria-label", w("close"));
  x.innerHTML = icon("close");
  x.addEventListener("click", close);
  h.append(t, x);
  sheet.appendChild(h);
  const grid = document.createElement("div");
  grid.className = "wp-badges";
  grid.setAttribute("role", "radiogroup");
  grid.setAttribute("aria-label", w("changeBadge"));
  const choices = [...(mine ? [mine.crest] : []), ...(r.store ? freeCrests(r.store) : [])].sort((a, b) => a - b);
  for (const c of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "wp-badge";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(c === mine?.crest));
    b.setAttribute("aria-label", badgeName(c));
    b.append(art(playerCrestArt(c)), art(icon("check"), "wp-tick"));
    b.addEventListener("click", () => {
      if (!r.store || !mine) return close();
      const res = setPlayerCrest(r.store, mine.id, c);
      if (!res.ok) toast(failText(res.reason), "danger");
      close();
    });
    grid.appendChild(b);
  }
  sheet.appendChild(grid);
  document.body.appendChild(root);
  queueMicrotask(() => grid.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true }));
  return close;
}

// ---- Removing a player (grown-ups) --------------------------------------------------------

/**
 * The grown-ups gate (built by the grown-ups round in parallel): it asks a
 * grown-up and calls `done(true)` when one answered. Until it is wired with
 * setGrownUpGate, removing a player asks for a long press instead.
 */
export type GrownUpGate = (done: (ok: boolean) => void) => void;
let grownUpGate: GrownUpGate | null = null;

/** The seam the grown-ups gate plugs into (null: the long press stands in). */
export function setGrownUpGate(gate: GrownUpGate | null): void {
  grownUpGate = gate;
}

/** A save store holding one player's game, so the usual save code sheet can show their code. */
export function bundleSaveStore(b: PlayerBundle): PlayerStore {
  const data: Record<string, string> = { ...b.keys, [PREFS_KEY]: JSON.stringify({ playerName: b.prefs.playerName, crest: b.prefs.crest }) };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

/** After the finger lifts, the sheet waits this long: the lift's click lands on the hold button, not on what is under it. */
export const AFTER_HOLD_MS = 300;
/** A release that never comes (a lost touch): the sheet closes anyway after this long. */
const RELEASE_FALLBACK_MS = 4000;

/**
 * A button that does its job only after it is held for `ms` (a tap does
 * nothing): a bar fills while it is held and empties when it is let go.
 * `onDone` is given `released`, which settles once the finger (or key) that
 * held it is let go: a sheet that closes on done waits for it, so the click
 * the lift makes lands on this button, never on what the sheet covered (the
 * Me tab's Add a player sits right there).
 */
export function holdButton(
  label: string,
  ms: number,
  onDone: (released: Promise<void>) => void,
  now: () => number = () => performance.now(),
): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ui-btn ui-btn--primary ui-btn--lg wp-hold";
  const fill = el("span", "wp-hold-fill");
  fill.setAttribute("aria-hidden", "true");
  b.append(fill, el("span", "ui-btn__label", label));
  let start = -1;
  let raf = 0;
  let done = false;
  let release: (() => void) | null = null;
  const released = (): void => {
    if (!release) return;
    const r = release;
    release = null;
    window.setTimeout(r, AFTER_HOLD_MS);
  };
  const paint = (): void => {
    if (start < 0 || done) return;
    const t = Math.min(1, (now() - start) / ms);
    fill.style.transform = `scaleX(${t})`;
    if (t >= 1) {
      done = true;
      cancelAnimationFrame(raf);
      const after = new Promise<void>((resolve) => {
        release = resolve;
      });
      window.setTimeout(released, RELEASE_FALLBACK_MS);
      onDone(after);
      return;
    }
    raf = requestAnimationFrame(paint);
  };
  const begin = (): void => {
    if (start >= 0 || done) return;
    start = now();
    b.classList.add("is-holding");
    raf = requestAnimationFrame(paint);
  };
  const stop = (): void => {
    if (done) {
      released();
      return;
    }
    start = -1;
    cancelAnimationFrame(raf);
    b.classList.remove("is-holding");
    fill.style.transform = "scaleX(0)";
  };
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    begin();
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, stop);
  b.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      begin();
    }
  });
  b.addEventListener("keyup", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      stop();
    }
  });
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  return b;
}

/** Remove a player: pick one (never the one playing), offer their save code, then confirm. */
export function openRemovePlayer(ctx: Pick<AppCtx, "tr">, deps: PlayersDeps & { onDone?: () => void } = {}): void {
  if (grownUpGate) grownUpGate((ok) => ok && removeSheet(ctx, deps));
  else removeSheet(ctx, deps);
}

function removeSheet(_ctx: Pick<AppCtx, "tr">, deps: PlayersDeps & { onDone?: () => void }): void {
  const r = resolve(deps);
  const roster = r.store ? readRoster(r.store) : null;
  if (!r.store || !roster) return;
  const store = r.store;
  const root = document.createElement("div");
  // Under the sheets: "Copy their save code" opens the save code sheet over it.
  root.className = "wp-backdrop wp-backdrop--under";
  applyDir(root);
  applyMotion(root);
  const sheet = document.createElement("section");
  sheet.className = "wp-sheet wp-remove";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "wp-title");
  root.appendChild(sheet);
  const keys = new AbortController();
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    keys.abort();
    root.remove();
    deps.onDone?.();
  };
  document.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        close();
      }
    },
    { capture: true, signal: keys.signal },
  );
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close();
  });
  const head = (back?: () => void): void => {
    sheet.innerHTML = "";
    const h = document.createElement("header");
    h.className = "wp-head";
    if (back) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wp-x wp-back";
      b.setAttribute("aria-label", w("back"));
      b.innerHTML = icon("back", "icon-back");
      b.addEventListener("click", back);
      h.appendChild(b);
    }
    const t = document.createElement("h2");
    t.id = "wp-title";
    t.className = "wp-title";
    t.textContent = w("removeTitle");
    const x = document.createElement("button");
    x.type = "button";
    x.className = "wp-x";
    x.setAttribute("aria-label", w("close"));
    x.innerHTML = icon("close");
    x.addEventListener("click", close);
    h.append(t, x);
    sheet.appendChild(h);
    const tag = el("p", "wp-grownup");
    tag.append(art(icon("users"), "wp-ic"), el("span", "", w("grownUp")));
    sheet.appendChild(tag);
  };
  const pick = (): void => {
    head();
    const lead = document.createElement("p");
    lead.className = "wp-lead";
    lead.textContent = w("removePick");
    sheet.appendChild(lead);
    const grid = document.createElement("div");
    grid.className = "wp-grid";
    for (const p of roster.players) {
      if (p.id === roster.active) continue;
      const b = bundleOf(store, p.id, r.now());
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wp-player";
      btn.dataset.player = p.id;
      btn.setAttribute("aria-label", playerLabel(p.crest, b));
      btn.append(art(playerCrestArt(p.crest)), trophyChip(bundleSummary(b).trophies));
      btn.addEventListener("click", () => confirmOne(p.id, p.crest, b));
      grid.appendChild(btn);
    }
    sheet.appendChild(grid);
  };
  const confirmOne = (id: string, crest: number, b: PlayerBundle | null): void => {
    head(pick);
    sheet.appendChild(art(playerCrestArt(crest, "wp-crest wp-crest--big"), "wp-who"));
    for (const k of ["removeBack", "removeOnce", "removeKeep"] as const) {
      const p = document.createElement("p");
      p.className = "wp-lead";
      p.textContent = w(k);
      sheet.appendChild(p);
    }
    if (b) {
      const copy = button({
        variant: "secondary",
        size: "lg",
        icon: "copy",
        label: w("copyCode"),
        onClick: () => void openCodeSheet({ store: bundleSaveStore(b) }, { intro: w("codeIntro") }),
      });
      copy.classList.add("wp-copy");
      sheet.appendChild(copy);
    }
    const doRemove = (released: Promise<void>): void => {
      const res = removePlayer(store, id, myGen(), r.now());
      if (!res.ok) {
        if (res.reason === "stale" || res.reason === "busy") r.reload();
        else toast(failText(res.reason), "danger");
        return;
      }
      toast(w("removed"), "success");
      sheet.classList.add("is-busy");
      void released.then(close);
    };
    // A hold even after the grown-ups gate: one stray tap never removes anyone.
    const yes = holdButton(w("holdRemove"), HOLD_TO_REMOVE_MS, doRemove);
    yes.classList.add("wp-remove-yes");
    sheet.appendChild(yes);
  };
  pick();
  document.body.appendChild(root);
}

// ---- Bringing a player back (the Grown-ups corner) --------------------------------------------

/**
 * The Grown-ups corner's rows for the players removed and kept (the last
 * three, newest first): each with their badge, their name and trophies,
 * and Bring back. Empty when none is kept. `after` runs once one is back.
 */
export function bringBackRows(deps: PlayersDeps & { after?: () => void } = {}): HTMLElement[] {
  const r = resolve(deps);
  const store = r.store;
  if (!store) return [];
  const full = (readRoster(store)?.players.length ?? 1) >= MAX_PLAYERS;
  return removedPlayers(store).map((kept) => {
    const row = el("div", "v2-set-row wp-bring");
    row.dataset.removed = kept.id;
    const label = el("span", "v2-set-label");
    label.appendChild(art(playerCrestArt(kept.crest), "wp-art wp-bring__crest"));
    const words = el("span", "v2-set-words", playerLabel(kept.crest, kept.bundle));
    words.appendChild(el("small", "v2-set-how", full ? w("fourMost") : w("bringBackHow")));
    label.appendChild(words);
    row.appendChild(label);
    const go = button({
      variant: "secondary",
      label: w("bringBackBtn"),
      onClick: () => {
        const res = restoreRemoved(store, myGen(), kept.id);
        if (!res.ok) {
          if (res.reason === "stale" || res.reason === "busy") r.reload();
          else toast(failText(res.reason), "danger");
          return;
        }
        toast(w("broughtBack"), "success");
        deps.after?.();
      },
    });
    go.classList.add("wp-bring__go");
    go.setAttribute("aria-label", `${w("bringBackBtn")}: ${badgeName(kept.crest)}`);
    if (full) go.disabled = true;
    row.appendChild(go);
    return row;
  });
}

/** The newest of bringBackRows, or null (kept for callers that show one). */
export function bringBackRow(deps: PlayersDeps & { after?: () => void } = {}): HTMLElement | null {
  return bringBackRows(deps)[0] ?? null;
}

// ---- The Me tab's card -----------------------------------------------------------------------

/** The Players card on the Me tab. `rerender` draws the tab again after a change that stays on it. */
export function playersCard(ctx: Pick<AppCtx, "tr">, rerender: () => void, deps: PlayersDeps = {}): HTMLElement {
  const r = resolve(deps);
  const roster = r.store ? readRoster(r.store) : null;
  const count = roster?.players.length ?? 1;
  const crest = roster?.players.find((p) => p.id === roster.active)?.crest ?? 0;
  const s = section(w("players"));
  s.el.classList.add("wp-card");
  const row = document.createElement("div");
  row.className = "wp-card-row";
  if (count >= 2) {
    const me = el("div", "wp-me");
    me.append(art(playerCrestArt(crest, "wp-crest wp-crest--me")), el("span", "wp-me-label", w("playingNow")));
    me.setAttribute("aria-label", `${w("playingNow")}: ${badgeName(crest)}`);
    me.setAttribute("role", "img");
    row.appendChild(me);
  } else {
    const lead = document.createElement("p");
    lead.className = "wp-card-lead";
    lead.textContent = w("shareLead");
    row.appendChild(lead);
  }
  s.el.appendChild(row);
  const actions = document.createElement("div");
  actions.className = "wp-card-actions";
  if (count >= 2) {
    const sw = button({
      variant: "primary",
      size: "lg",
      icon: "users",
      label: w("switchPlayer"),
      onClick: () => void openWhoIsPlaying(ctx, { ...deps, launch: false }),
    });
    sw.classList.add("wp-switch");
    actions.appendChild(sw);
  }
  if (count < MAX_PLAYERS) {
    const add = button({
      variant: "secondary",
      size: count >= 2 ? undefined : "lg",
      label: w("addPlayer"),
      onClick: () => void openWhoIsPlaying(ctx, { ...deps, launch: false, adding: true }),
    });
    add.classList.add("wp-add-btn");
    actions.appendChild(add);
  }
  if (count >= 2) {
    const change = button({ variant: "ghost", label: w("changeBadge"), onClick: () => void openChangeBadge(ctx, { ...deps, onDone: rerender }) });
    change.classList.add("wp-change");
    const remove = button({ variant: "ghost", label: w("removePlayer"), onClick: () => openRemovePlayer(ctx, { ...deps, onDone: rerender }) });
    remove.classList.add("wp-remove-btn");
    actions.append(change, remove);
  }
  s.el.appendChild(actions);
  return s.el;
}

// ---- Coming back after a long time away ------------------------------------------------------

let hiddenAt = -1;
let screenNow = "";
let inMatch = false;

export interface AwayDeps extends PlayersDeps {
  hidden: () => boolean;
  /** Something already owns the screen. */
  busy: () => boolean;
  open: () => void;
}

/**
 * The page was hidden and is shown again: after WHO_AGAIN_AFTER_MS away,
 * on Home, with nothing else open and two players or more, ask again.
 * Returns true when it opened.
 */
export function onVisibility(deps: AwayDeps): boolean {
  const r = resolve(deps);
  if (deps.hidden()) {
    hiddenAt = r.now();
    return false;
  }
  const away = hiddenAt < 0 ? 0 : r.now() - hiddenAt;
  hiddenAt = -1;
  if (away < WHO_AGAIN_AFTER_MS || inMatch || screenNow !== "home" || deps.busy()) return false;
  if (!r.store || (readRoster(r.store)?.players.length ?? 1) < 2) return false;
  deps.open();
  return true;
}

/** Tests only. */
export function resetAwayForTests(screen = "", match = false): void {
  hiddenAt = -1;
  screenNow = screen;
  inMatch = match;
}

/**
 * A switch a closed tab had cut off was finished or undone at this start
 * (app/playersBoot.ts): one line in the local problem log, so a grown-up
 * who asks for help can see it happened. Nothing about the players.
 */
export function noteRecovery(rec: Recovery, log: { record(kind: "error", err: unknown, where?: string): unknown } = problemLog): boolean {
  if (rec === "none" || rec === "tidied") return false;
  log.record("error", new Error(`Players: a switch cut off half way was ${rec} at start`), "players");
  return true;
}

let registered = false;

/** Wire the "after a long time away" question once (main.ts). */
export function registerPlayers(ctx: AppCtx): void {
  if (registered) return;
  registered = true;
  noteRecovery(bootRecovery());
  on("screen", (s) => {
    screenNow = s.id;
  });
  on("matchStart", () => {
    inMatch = true;
  });
  on("matchEnd", () => {
    inMatch = false;
  });
  if (typeof document === "undefined") return;
  document.addEventListener("visibilitychange", () => {
    onVisibility({
      hidden: () => document.visibilityState === "hidden",
      busy: () => {
        try {
          return document.querySelector(BUSY) !== null;
        } catch {
          return true;
        }
      },
      open: () => void openWhoIsPlaying(ctx, { launch: true, onStay: () => undefined }),
    });
  });
}
