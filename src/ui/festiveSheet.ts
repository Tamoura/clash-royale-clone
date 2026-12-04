/**
 * The Ramadan and Eid greetings (S50), Golden Age only. Each is one calm
 * sheet over Home, shown through the same Home sheet as What's new and
 * Welcome back (ui/whatsNew.ts), so it is never over a battle, the guided
 * first battle or the edition gate, never with another sheet, and one per
 * visit to Home. No countdown, no "days left", nothing to miss.
 *
 * - Ramadan: "رمضان كريم" once per Ramadan on this tablet, with the lantern
 *   string the arenas hang.
 * - Eid: when the Eid crest was given at this Eid (meta/keepsakes.ts), once,
 *   with the crest and where to find it, and a button that puts it on the
 *   child's towers.
 *
 * Both need "Seasonal decorations" on: turned off, no greeting shows. The
 * greeting last shown is kept in 'cr-clone-festive-seen' (device class: a
 * one-time notice about this tablet; never in a save code).
 */
import type { Festive } from "../meta/festive";
import { eidCrestArt, lanternStringArt } from "./crestArt";

export const FESTIVE_SEEN_KEY = "cr-clone-festive-seen";

/** A greeting to show: which occasion, and its id ("ramadan-1447", "eid-1447-10"). */
export interface FestiveGreeting {
  kind: "ramadan" | "eid";
  id: string;
}

/** The greetings' words: [English, Arabic], eight words or fewer a sentence. */
export const FESTIVE_WORDS = Object.freeze({
  ramadanTitle: ["Ramadan Kareem", "رمضان كريم"],
  ramadanLine: ["Lanterns light up every arena.", "الفوانيس تزيّن كل الساحات."],
  eidTitle: ["Eid Mubarak!", "عيد مبارك!"],
  eidLine: ["A keepsake for your towers: the Eid crest.", "تذكار لأبراجك: شعار العيد."],
  eidKeep: ["It stays yours. Find it in the Tower wardrobe.", "يبقى لك دائمًا. تجده في خزانة الأبراج."],
  wear: ["Put it on my towers", "ضعه على أبراجي"],
  worn: ["The Eid crest flies on your towers.", "شعار العيد يرفرف على أبراجك."],
} as const satisfies Record<string, readonly [string, string]>);

/** The slice of Storage the greeting needs. */
export interface GreetStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function seen(store: GreetStore | null): string | null {
  try {
    return store?.getItem(FESTIVE_SEEN_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * The greeting due now, or null. `allowed`: the Golden Age with "Seasonal
 * decorations" on. `crestFrom`: the occasion the Eid crest came at, if the
 * child has it. Unreadable storage never nags: no greeting.
 */
export function greetingDue(
  store: GreetStore | null,
  festive: Festive | null,
  allowed: boolean,
  crestFrom: string | undefined,
): FestiveGreeting | null {
  if (!allowed || !festive || !store) return null;
  let last: string | null;
  try {
    last = store.getItem(FESTIVE_SEEN_KEY);
  } catch {
    return null;
  }
  if (last === festive.id) return null;
  if (festive.day === "ramadan") return { kind: "ramadan", id: festive.id };
  // Eid: only when the crest was given at this very Eid (here, or on the
  // tablet a save code came from).
  return crestFrom === festive.id ? { kind: "eid", id: festive.id } : null;
}

/** The greeting was shown and closed: it does not come back for this occasion. */
export function markGreetingSeen(store: GreetStore | null, id: string): void {
  try {
    if (seen(store) !== id) store?.setItem(FESTIVE_SEEN_KEY, id);
  } catch {
    // storage blocked: it may show again, which is harmless
  }
}

/** The sheet's body: the picture and its lines (the sheet adds the title and buttons). */
export function festiveBody(greet: FestiveGreeting, tr: (en: string, ar: string) => string): HTMLElement {
  const w = (k: keyof typeof FESTIVE_WORDS): string => tr(...(FESTIVE_WORDS[k] as readonly [string, string]));
  const body = document.createElement("div");
  body.className = `fs-body fs-body--${greet.kind}`;
  const pic = document.createElement("span");
  pic.className = "fs-pic";
  pic.setAttribute("aria-hidden", "true");
  pic.innerHTML = greet.kind === "ramadan" ? lanternStringArt("fs-art") : eidCrestArt("fs-art");
  body.appendChild(pic);
  const lines = greet.kind === "ramadan" ? [w("ramadanLine")] : [w("eidLine"), w("eidKeep")];
  for (const text of lines) {
    const p = document.createElement("p");
    p.className = "fs-line";
    p.textContent = text;
    body.appendChild(p);
  }
  return body;
}

/** The sheet's title for a greeting. */
export function festiveTitle(greet: FestiveGreeting, tr: (en: string, ar: string) => string): string {
  const [en, ar] = greet.kind === "ramadan" ? FESTIVE_WORDS.ramadanTitle : FESTIVE_WORDS.eidTitle;
  return tr(en, ar);
}
