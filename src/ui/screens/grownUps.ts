/**
 * The Grown-ups corner (S51): the things a child should not change alone,
 * behind the grown-up gate (ui/grownUpGate.ts). Settings shows one row for
 * it, "Grown-ups corner"; the gate opens first, then this sheet:
 *
 * - About this game: the one-screen "For grown-ups" card (free, no ads,
 *   nothing to buy, offline, backups, friend games, what stays on the
 *   tablet, the settings that help), and the privacy page, which opens
 *   outside the game. It is the game's only link out, and it lives here,
 *   behind a second gate of two sums (the corner itself also opens with
 *   the hold, a label a child can follow). The Golden Age opens the page at
 *   its Arabic half (#ar).
 * - Friend games: on or off for this tablet (off hides every way in and the
 *   game makes no connection to the game server), and the friend's emotes
 *   hidden in every friend game.
 * - Play time: the break reminder on the results screen after about 20, 40
 *   (the default) or 60 minutes of play, or off.
 * - Saves: Load a save, and Undo (or Redo) the last load.
 * - Players: Bring back the last player removed, while one is kept.
 * - Help: the Problem report.
 * - Rows other features add (registerGrownUpRows): read-aloud and the
 *   Helper in later rounds.
 * - A contact line, only when one is set (app/contact.ts).
 *
 * Every switch here is a device setting (app/grownUps.ts): it stays on this
 * tablet and never travels in a save code.
 */
import { contactLine } from "../../app/contact";
import { BREAK_CHOICES, grownUps, onGrownUps, setGrownUps, type BreakMinutes } from "../../app/grownUps";
import { segmented, toast } from "../components";
import { ARABIC } from "../../render3d/theme";
import { askGrownUp } from "../grownUpGate";
import { grownUpRows } from "../grownUpRows";
import { ACCESS, CARD_LINES, CONTACT_LEAD, type Words } from "../grownUpsWords";
import { fmtNum, measureAr, tr } from "../i18n";
import { icon, type IconName } from "../icons";
import { openSheet } from "./frame";
import { bringBackRows, PLAYER_WORDS, type PlayersDeps } from "./players";
import { problemReportRow } from "./problemReport";
import { loadRows, type SaveSheetDeps } from "./saveSheet";
import "../styles/grownups.css";

/** The privacy page, beside the game's own page (public/privacy.html). */
export const PRIVACY_PAGE = "privacy.html";
/** Its Arabic half (the section's id): the Golden Age opens the page there. */
export const PRIVACY_AR = "#ar";

// More rows for the corner, from other features (a read-aloud switch, the
// Helper): their registry is ../grownUpRows.ts, so a feature can add rows at
// boot while the corner itself loads on first use (src/app/pieces.ts).
export { registerGrownUpRows, type GrownUpRows } from "../grownUpRows";

function group(title: string, cls = ""): HTMLElement {
  const g = document.createElement("section");
  g.className = `v2-set-group${cls ? ` ${cls}` : ""}`;
  const h = document.createElement("h3");
  h.className = "v2-set-title";
  h.textContent = title;
  g.appendChild(h);
  return g;
}

/** A row's icon and label, with a short line under it. */
function head(ic: IconName, label: string, how: string, id: string): HTMLElement {
  const l = document.createElement("span");
  l.className = "v2-set-label";
  l.innerHTML = icon(ic);
  const t = document.createElement("span");
  t.className = "v2-set-words";
  t.textContent = label;
  const line = document.createElement("small");
  line.className = "v2-set-how";
  line.id = id;
  line.textContent = how;
  t.appendChild(line);
  l.appendChild(t);
  return l;
}

type GrownUpSwitch = "online" | "emoteMute";

/** An on/off switch (role=switch) bound to a grown-up setting. */
function switchRow(ic: IconName, label: string, how: string, key: GrownUpSwitch): HTMLElement {
  const row = document.createElement("div");
  row.className = "v2-set-row";
  const howId = `gu-how-${key}`;
  row.appendChild(head(ic, label, how, howId));
  const sw = document.createElement("button");
  sw.type = "button";
  sw.className = "v2-switch";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", label);
  sw.setAttribute("aria-describedby", howId);
  sw.dataset.grownUp = key;
  const show = (): void => sw.setAttribute("aria-checked", String(grownUps()[key]));
  sw.addEventListener("click", () => {
    setGrownUps({ [key]: !grownUps()[key] });
    show();
  });
  show();
  row.appendChild(sw);
  return row;
}

/** A plain action row (the Settings look). */
function actionRow(ic: IconName, label: string, act: string, onClick: () => void, sub?: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "v2-set-action";
  b.dataset.act = act;
  b.innerHTML = icon(ic);
  const t = document.createElement("span");
  t.className = sub ? "v2-set-words" : "";
  t.textContent = label;
  if (sub) {
    const s = document.createElement("small");
    s.className = "v2-set-how";
    s.textContent = sub;
    t.appendChild(s);
  }
  b.appendChild(t);
  b.addEventListener("click", onClick);
  return b;
}

/** "20 min" / "٢٠ د" (a no-break space keeps the number and its unit together). */
export function minutesLabel(n: number): string {
  return tr(`${fmtNum(n)} min`, `${fmtNum(n)} د`);
}

/** What a screen reader says for it: "20 minutes" / "٢٠ دقيقةً" (never the letter د on its own). */
export function minutesSpoken(n: number): string {
  return tr(`${fmtNum(n)} minutes`, measureAr(n, "minute"));
}

/** The break reminder's choices: Off, 20, 40, 60 minutes. */
function breakRow(): HTMLElement {
  const row = document.createElement("div");
  row.className = "v2-set-row v2-set-row--stack";
  row.dataset.grownUp = "breakMinutes";
  row.appendChild(
    head(
      "clock",
      tr("Break reminder", "تذكير بالاستراحة"),
      tr("Play time is counted on this tablet only.", "يُحسب وقت اللعب على هذا الجهاز فقط."),
      "gu-how-break",
    ),
  );
  const on = tr("On the results screen, never in a battle.", "في شاشة النتيجة، وليس أثناء المعركة.");
  row.appendChild(
    segmented<BreakMinutes>({
      options: BREAK_CHOICES.map((m) =>
        m === 0
          ? { value: m, label: tr("Off", "إيقاف"), blurb: tr("No reminder.", "بلا تذكير.") }
          : { value: m, label: minutesLabel(m), ariaLabel: minutesSpoken(m), blurb: on },
      ),
      value: grownUps().breakMinutes,
      ariaLabel: tr("Break reminder", "تذكير بالاستراحة"),
      onChange: (v) => setGrownUps({ breakMinutes: v }),
    }),
  );
  return row;
}

/** The contact line (null when none is set). */
export function contactParagraph(value?: string): HTMLElement | null {
  const c = contactLine(value);
  if (!c) return null;
  const p = document.createElement("p");
  p.className = "gu-contact";
  p.appendChild(document.createTextNode(`${tr(...CONTACT_LEAD)} `));
  const b = document.createElement("bdi");
  b.className = "gu-contact__value";
  b.dir = "ltr";
  b.textContent = c;
  p.appendChild(b);
  return p;
}

/** Open the privacy page outside the game (a new tab or the browser); the Golden Age at its Arabic half. */
export function openPrivacyPage(open: (url: string) => void = defaultOpen, arabic: boolean = ARABIC): void {
  const page = arabic ? `${PRIVACY_PAGE}${PRIVACY_AR}` : PRIVACY_PAGE;
  let url = page;
  try {
    url = new URL(page, document.baseURI).href;
  } catch {
    // no base address (tests): the plain path
  }
  open(url);
}

function defaultOpen(url: string): void {
  try {
    window.open(url, "_blank", "noopener");
  } catch {
    // a browser that refuses: nothing opens, the game stays as it is
  }
}

export interface CornerDeps {
  /** Saves: the store and reload the save sheets use (tests pass their own). */
  saves?: SaveSheetDeps;
  /** Opens the privacy page (tests record the address instead). */
  open?: (url: string) => void;
  /** The contact (app/contact.ts by default). */
  contact?: string;
  /** Whether the tablet is online now (navigator.onLine by default). */
  online?: () => boolean;
  /** Whether the privacy page is kept for offline use (the offline store, by default). */
  pageKept?: () => Promise<boolean>;
  /** Players: the store the Bring back row reads (tests pass their own). */
  players?: PlayersDeps;
}

/**
 * Whether the privacy page is in the offline store (public/sw.js keeps it
 * with the game's files, so a page that has been open online has it).
 */
async function privacyPageKept(): Promise<boolean> {
  try {
    if (typeof caches === "undefined") return false;
    return (await caches.match(new URL(PRIVACY_PAGE, document.baseURI).href, { ignoreSearch: true })) !== undefined;
  } catch {
    return false;
  }
}

function browserOnline(): boolean {
  try {
    return typeof navigator === "undefined" || navigator.onLine !== false;
  } catch {
    return true;
  }
}

/** The corner's content. `close` closes the corner (before another sheet opens). */
export function buildGrownUps(close: () => void, deps: CornerDeps = {}): HTMLElement {
  const root = document.createElement("div");
  root.className = "v2-settings gu-corner";
  const then = (fn: () => void) => () => {
    close();
    fn();
  };

  const about = group(tr("About this game", "عن هذه اللعبة"));
  about.append(
    actionRow(
      "info",
      tr("For grown-ups", "معلومات للكبار"),
      "about",
      then(() => openGrownUpsCard({ onClose: () => openGrownUps(deps), contact: deps.contact })),
      tr("Free, offline, backups, friend games", "مجانية، دون إنترنت، النسخ الاحتياطي، مباريات الأصدقاء"),
    ),
    actionRow(
      "book",
      tr("Privacy page", "صفحة الخصوصية"),
      "privacy",
      () => {
        const askAndOpen = (): void => {
          // The way out of the game: two sums first, whichever way the corner was opened.
          close();
          // Opened inside the tap that passes the gate, so no browser counts it as a pop-up.
          void askGrownUp({ sumOnly: true, onPass: () => openPrivacyPage(deps.open) }).then(() => openGrownUps(deps));
        };
        if ((deps.online ?? browserOnline)()) {
          askAndOpen();
          return;
        }
        // Offline: the page opens from the offline store when it is kept
        // there (round 10 review: it is, once the game has been open online,
        // and the corner said it needed the internet). Only when it is not
        // kept (the game itself would open in its place): say where the same
        // words are.
        void (deps.pageKept ?? privacyPageKept)().then((kept) => {
          if (kept) askAndOpen();
          else
            toast(
              tr("The privacy page needs the internet. For grown-ups says the same.", "صفحة الخصوصية تحتاج إلى الإنترنت. وفي «معلومات للكبار» الكلام نفسه."),
              "neutral",
              5000,
            );
        });
      },
      tr("Opens outside the game", "تُفتح خارج اللعبة"),
    ),
  );
  root.appendChild(about);

  const friends = group(tr("Friend games", "مباريات الأصدقاء"));
  friends.append(
    switchRow(
      "globe",
      tr("Friend games", "مباريات الأصدقاء"),
      tr("Off hides Play a friend and opens no connection for it.", "عند الإيقاف يختفي «العب مع صديق» ولا تتصل اللعبة بخادم المباريات."),
      "online",
    ),
    switchRow(
      "mute",
      tr("Hide friends' emotes", "إخفاء تعابير الأصدقاء"),
      tr("In every friend game.", "في كل مباراة مع صديق."),
      "emoteMute",
    ),
  );
  root.appendChild(friends);

  const time = group(tr("Play time", "وقت اللعب"));
  time.appendChild(breakRow());
  root.appendChild(time);

  const saves = group(tr("Saves", "الحفظ"));
  saves.append(...loadRows(close, deps.saves));
  root.appendChild(saves);

  const back = bringBackRows({ ...deps.players, after: () => openGrownUps(deps) });
  if (back.length) {
    const players = group(tr(...PLAYER_WORDS.bringBackTitle));
    players.append(...back);
    root.appendChild(players);
  }

  const help = group(tr("Help", "المساعدة"));
  help.appendChild(problemReportRow(close));
  root.appendChild(help);

  for (const render of grownUpRows()) {
    try {
      render(root, close, () => openGrownUps(deps));
    } catch (err) {
      console.error("[grown-ups] rows failed", err);
    }
  }

  const contact = contactParagraph(deps.contact);
  if (contact) root.appendChild(contact);
  return root;
}

let openCorner: { close: () => void } | null = null;

/** Open the corner (the gate is already passed). */
export function openGrownUps(deps: CornerDeps = {}): { close: () => void } {
  openCorner?.close();
  let closeSheet: (() => void) | undefined;
  const content = buildGrownUps(() => closeSheet?.(), deps);
  // Keep the switches honest if the settings change meanwhile (another tab's change is read on the next open).
  const off = onGrownUps((s) => {
    content.querySelectorAll<HTMLElement>(".v2-switch[data-grown-up]").forEach((sw) => {
      const key = sw.dataset.grownUp as GrownUpSwitch;
      sw.setAttribute("aria-checked", String(s[key]));
    });
  });
  const s = openSheet({
    title: tr("Grown-ups corner", "ركن الكبار"),
    content,
    className: "gu-corner-sheet",
    onClose: () => {
      off();
      if (openCorner === handle) openCorner = null;
    },
  });
  closeSheet = s.close;
  // Counts as Settings for the screens that wait while it is up (frame.ts toastNewUnlocks).
  s.el.classList.add("v2-settings-sheet");
  const handle = { close: s.close };
  openCorner = handle;
  return handle;
}

/** Ask for a grown-up, then open the corner. Resolves true when it opened. */
export async function openGrownUpsGated(deps: CornerDeps = {}): Promise<boolean> {
  if (!(await askGrownUp())) return false;
  openGrownUps(deps);
  return true;
}

/** The lines of the card, each with its picture. */
const CARD_ICONS: readonly IconName[] = ["heart", "wifi", "save", "globe", "users", "shield", "sliders"];

/** The one-screen "For grown-ups" card's content. */
export function buildGrownUpsCard(contact?: string): HTMLElement {
  const root = document.createElement("div");
  root.className = "gu-card";
  const list = document.createElement("ul");
  list.className = "gu-card__list";
  CARD_LINES.forEach((w: Words, i) => {
    const li = document.createElement("li");
    li.className = "gu-card__item";
    if (w === ACCESS) li.dataset.line = "access";
    li.innerHTML = icon(CARD_ICONS[i] ?? "info");
    const p = document.createElement("p");
    p.textContent = tr(w[0], w[1]);
    li.appendChild(p);
    list.appendChild(li);
  });
  root.appendChild(list);
  const c = contactParagraph(contact);
  if (c) root.appendChild(c);
  return root;
}

/** Open the card. `onClose` runs once it is closed (the corner opens again). */
export function openGrownUpsCard(opts: { onClose?: () => void; contact?: string } = {}): { close: () => void } {
  const s = openSheet({
    title: tr("For grown-ups", "معلومات للكبار"),
    content: buildGrownUpsCard(opts.contact),
    className: "gu-card-sheet",
    onClose: opts.onClose,
  });
  return { close: s.close };
}

/**
 * The Settings group: one row, "Grown-ups corner". `beforeGate` runs first
 * (Settings closes, so the gate is the only sheet up); `cancelled` runs
 * when the gate closes unpassed (Settings opens again).
 */
export function grownUpsGroup(beforeGate?: () => void, cancelled?: () => void): HTMLElement {
  const g = group(tr("Grown-ups", "للكبار"), "gu-group");
  const row = actionRow(
    "lock",
    tr("Grown-ups corner", "ركن الكبار"),
    "grown-ups",
    () => {
      beforeGate?.();
      void openGrownUpsGated().then((opened) => {
        if (!opened) cancelled?.();
      });
    },
    tr("Ask a grown-up to open it.", "اطلب من أحد الكبار فتحه."),
  );
  g.appendChild(row);
  return g;
}
