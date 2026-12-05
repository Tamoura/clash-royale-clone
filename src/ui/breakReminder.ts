/**
 * The break reminder (S51): after about 40 minutes of play (or 20 or 60, or
 * never: the Grown-ups corner), the next results screen carries a small
 * card, "Good time for a break?", with a picture and one X to close it.
 *
 * Only ever on the results screen, a good place to stop: never in a battle,
 * never over Play again (it is the first of the screen's other lines, so a
 * phone's panel, which scrolls under its pinned buttons, shows it as it
 * opens), never a countdown or a lock. Once shown, the next one waits for another full
 * stretch of play. Play time is counted on this tablet only (app/playClock.ts)
 * and never sent anywhere.
 */
import { grownUps } from "../app/grownUps";
import { on } from "../app/hooks";
import { IDLE_MS, PlayClock, breakDue } from "../app/playClock";
import { registerResultExtra } from "../app/slots";
import { defaultKV, type KV } from "../meta/kv";
import { button } from "./components";
import { tr } from "./i18n";
import "./styles/grownups.css";

/** How often the clock is moved on while the page is open. */
export const TICK_MS = 15_000;

const INK = 'stroke="#1a1030" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';

/**
 * The picture: a glass of water with a straw, a green hill and a round sun
 * (drawn in the icons' hand: ink outline, flat fills; no writing, no faces).
 */
export const BREAK_ART =
  `<svg class="gu-break__art" viewBox="0 0 64 48" aria-hidden="true" focusable="false">` +
  `<circle ${INK} cx="50" cy="12" r="7" fill="#f6c14e"/>` +
  `<path ${INK} fill="none" d="M50 1.5v2.5M50 20v2.5M39.5 12h2.5M58 12h2.5M42.6 4.6l1.8 1.8M55.6 17.6l1.8 1.8M57.4 4.6l-1.8 1.8M44.4 17.6l-1.8 1.8"/>` +
  `<path ${INK} fill="#6fbf5a" d="M1 46c8-9 18-12 28-9s20 1 34-6v15z"/>` +
  `<path ${INK} fill="#dff3ff" d="M14 12h18l-2.4 30h-13.2z"/>` +
  `<path ${INK} fill="#4f8cff" d="M15.1 22h15.8l-1.6 20h-12.6z"/>` +
  `<path ${INK} fill="none" stroke="#ef4444" stroke-width="2.6" d="M27 5l-3 33"/>` +
  `<path ${INK} fill="none" d="M27 5l4-1.5"/>` +
  `</svg>`;

/** The card on the results screen. `onClose` runs when the X is tapped (the card is gone by then). */
export function breakCard(onClose?: () => void): HTMLElement {
  const card = document.createElement("div");
  card.className = "gu-break";
  card.setAttribute("role", "status");
  card.insertAdjacentHTML("beforeend", BREAK_ART);
  const text = document.createElement("div");
  text.className = "gu-break__text";
  const title = document.createElement("b");
  title.textContent = tr("Good time for a break?", "ما رأيك في استراحة قصيرة؟");
  const line = document.createElement("span");
  line.textContent = tr("Stand up, have a drink, rest your eyes.", "قم وتحرّك، واشرب ماءً، وأرِح عينيك.");
  text.append(title, line);
  const x = button({
    variant: "icon",
    icon: "close",
    ariaLabel: tr("Close", "إغلاق"),
    onClick: () => {
      card.remove();
      onClose?.();
    },
  });
  x.classList.add("gu-break__close");
  card.append(text, x);
  return card;
}

export interface BreakReminderDeps {
  now?: () => number;
  store?: KV | null;
  /** The minutes chosen in the Grown-ups corner (0: never). */
  minutes?: () => number;
  /** Whether the page is on screen. */
  visible?: () => boolean;
}

/**
 * Count play and put the card on the results screen when it is due. Call
 * once (main.ts). Returns the clock (for tests) and a function that undoes
 * the wiring.
 */
export function installBreakReminder(deps: BreakReminderDeps = {}): { clock: PlayClock; stop: () => void } {
  const now = deps.now ?? Date.now;
  const minutes = deps.minutes ?? (() => grownUps().breakMinutes);
  const visible =
    deps.visible ??
    ((): boolean => {
      try {
        return document.visibilityState !== "hidden";
      } catch {
        return true;
      }
    });
  const clock = new PlayClock({ now, store: deps.store === undefined ? defaultKV() : deps.store });
  let inBattle = false;
  let lastInput = now();
  const counting = (): boolean => visible() && (inBattle || now() - lastInput < IDLE_MS);
  const step = (): void => clock.step(counting());
  step();

  const offs: (() => void)[] = [];
  // A touch or a key: the quiet spell before it never counts; from now on the menu counts.
  const touched = (): void => {
    step();
    lastInput = now();
    step();
  };
  offs.push(on("input", touched));
  offs.push(
    on("matchStart", () => {
      step();
      inBattle = true;
      step();
    }),
  );
  offs.push(
    on("matchEnd", () => {
      step();
      inBattle = false;
      lastInput = now();
      step();
    }),
  );
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", touched, opts);
    window.addEventListener("keydown", touched, opts);
    offs.push(() => {
      window.removeEventListener("pointerdown", touched, opts);
      window.removeEventListener("keydown", touched, opts);
    });
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    const onVisible = (): void => {
      // Shown again: another tab may have counted meanwhile.
      if (visible()) clock.load();
      step();
    };
    document.addEventListener("visibilitychange", onVisible);
    offs.push(() => document.removeEventListener("visibilitychange", onVisible));
  }
  const timer = setInterval(step, TICK_MS);
  offs.push(() => clearInterval(timer));

  offs.push(
    registerResultExtra((end) => {
      if (end.replay) return null;
      step();
      if (!breakDue(clock.played(), minutes())) return null;
      clock.restart();
      return breakCard();
    }, { first: true }),
  );
  return {
    clock,
    stop: () => {
      for (const off of offs.splice(0)) off();
    },
  };
}
