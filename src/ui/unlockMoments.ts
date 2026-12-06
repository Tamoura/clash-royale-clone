/**
 * The calm first Home's moments: Sandbox (when the guided first battle
 * ends) and Challenges (after the first trophy win) each arrive with their
 * own short picture moment, one at a time: a big picture, "New:
 * Challenges!", one line, "Show me" and "Later". Other unlocks keep their
 * small toast.
 *
 * Only one moment shows per visit to Home, and none while something else
 * needs the kid first (the first-chest pointer, the New cards sheet).
 */
import type { Feature } from "../meta/unlocks";
import { ARABIC } from "../render3d/theme";
import { button, trapOrder } from "./components";
import { icon, type IconName } from "./icons";
import { reducedMotion } from "./prefs";
import { speakerButton } from "./readAloud";
import "./styles/newcards.css";

/** The features that get a moment of their own, in the order they arrive. */
export const MOMENT_FEATURES: readonly Feature[] = Object.freeze(["sandbox", "challenges"] as Feature[]);

export interface MomentWords {
  icon: IconName;
  title: readonly [string, string];
  line: readonly [string, string];
}

/** Each moment's picture and words: [English, Arabic], one short line. */
export const MOMENT_WORDS: Readonly<Record<"sandbox" | "challenges", MomentWords>> = Object.freeze({
  sandbox: {
    icon: "wrench",
    title: ["New: Sandbox!", "جديد: ساحة التجربة!"],
    line: ["Try any card, with no winning or losing.", "جرّب أي بطاقة، بلا فوز ولا خسارة."],
  },
  challenges: {
    icon: "puzzle",
    title: ["New: Challenges!", "جديد: التحديات!"],
    line: ["Small battles with gold for your first win.", "معارك صغيرة وذهب عند أول فوز."],
  },
});

export const MOMENT_BUTTONS = {
  show: ["Show me", "أرني"],
  later: ["Later", "لاحقًا"],
} as const satisfies Record<string, readonly [string, string]>;

/** Which pending features get a moment now: at most one, the first in order. */
export function momentDue(pending: readonly Feature[], busy: boolean): Feature | null {
  if (busy) return null;
  return MOMENT_FEATURES.find((f) => pending.includes(f)) ?? null;
}

/** Is a moment on screen now? */
export function momentOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector(".um-backdrop") !== null;
}

export interface MomentOpts {
  feature: "sandbox" | "challenges";
  tr: (en: string, ar: string) => string;
  /** "Show me": go to the new thing (the moment has closed itself). */
  onShow: () => void;
  /** Runs once when it closes, either way. */
  onClose?: () => void;
}

/** Build the moment (not yet on the page). */
export function buildMoment(o: MomentOpts): HTMLElement {
  const { tr } = o;
  const words = MOMENT_WORDS[o.feature];
  const root = document.createElement("div");
  root.className = "um-backdrop";
  root.dir = ARABIC ? "rtl" : "ltr";
  root.classList.toggle("nc-calm", reducedMotion());
  root.dataset.feature = o.feature;
  const card = document.createElement("section");
  card.className = "um-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "um-title");
  root.appendChild(card);

  let closed = false;
  const keys = new AbortController();
  const close = (): void => {
    if (closed) return;
    closed = true;
    keys.abort();
    root.remove();
    o.onClose?.();
  };
  document.addEventListener(
    "keydown",
    (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        close();
      } else if (ev.key === "Tab") {
        const items = Array.from(card.querySelectorAll<HTMLElement>("button:not([disabled])"));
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

  const pic = document.createElement("span");
  pic.className = "um-pic";
  pic.setAttribute("aria-hidden", "true");
  pic.innerHTML = icon(words.icon);
  const title = document.createElement("h2");
  title.id = "um-title";
  title.className = "um-title";
  title.textContent = tr(...words.title);
  const line = document.createElement("p");
  line.className = "um-line";
  line.textContent = tr(...words.line);
  // Read-aloud (S53): a speaker at the end of the line reads the title and the line.
  const say = speakerButton({ id: `moment.${o.feature}`, read: () => [title, line] });
  if (say) {
    const words = document.createElement("span");
    words.textContent = line.textContent;
    line.replaceChildren(words, say);
  }
  const actions = document.createElement("div");
  actions.className = "um-actions";
  const show = button({
    variant: "cta",
    size: "lg",
    label: tr(...MOMENT_BUTTONS.show),
    onClick: () => {
      close();
      o.onShow();
    },
  });
  show.classList.add("um-show");
  const later = button({ variant: "secondary", label: tr(...MOMENT_BUTTONS.later), onClick: close });
  later.classList.add("um-later");
  actions.append(show, later);
  card.append(pic, title, line, actions);
  queueMicrotask(() => show.focus({ preventScroll: true }));
  return root;
}
