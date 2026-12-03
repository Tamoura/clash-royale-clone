/**
 * Battle help at the moment a child needs it (S30), as pure rules (the
 * screen side is ui/foeCard.ts):
 *
 * - A new enemy: the first time the computer plays a card the child has
 *   never met (not in their collection, never shown before), a solo battle
 *   pauses for a one-line picture card, "New! Beat it with: [a card you
 *   own]". The card to name comes from the cards' own good-vs data
 *   (render/cardBlurbs.ts): the cards listed as beating it, then the cards
 *   that list it as one they are good against, only cards the child owns,
 *   the ones in this battle's deck first. With none, a kind line instead.
 * - An enemy troop held still (a long press) in a solo battle pauses and
 *   shows the same picture card, without "New!".
 * - Waking the enemy King by hitting him (not by taking a side tower) gets
 *   a one-time tip: "Hitting the King wakes him. Take a side tower first!"
 *
 * Kept rare, so a battle never stutters: at most AUTO_PER_BATTLE new-enemy
 * cards a battle, and AUTO_GAP_S seconds of battle time between any two
 * cards that come by themselves (a new enemy, the King tip). A card held
 * up by these waits for a later play of the same card. A long press is
 * the child's own ask; it only waits HOLD_COOLDOWN_MS after the last card
 * closed, so one long press never opens two.
 *
 * What the child has met lives on this device ("cr-clone-battle-help"): a
 * list of card ids and whether the King tip was shown. It never goes into
 * a save code (meta/saveKeys.ts); on a new tablet the cards say "New!" once
 * more, which does no harm.
 */
import type { Side } from "../game/arena";
import type { BattleEvent } from "../game/battle";
import { CARDS, type CardId } from "../game/cards";
import { CARD_BLURBS } from "../render/cardBlurbs";

export const BATTLE_HELP_KEY = "cr-clone-battle-help";
/** Seconds of battle time between two cards that come by themselves. */
export const AUTO_GAP_S = 20;
/** New-enemy cards in one battle at most. */
export const AUTO_PER_BATTLE = 2;
/** After a card closes, a long press waits this long before it may open another (ms). */
export const HOLD_COOLDOWN_MS = 1000;
/** The met list keeps at most this many ids (more than there are cards). */
const MET_MAX = 200;

export interface HelpMemory {
  /** Enemy cards already shown to the child as new. */
  met: CardId[];
  /** The King tip was shown. */
  kingTip: boolean;
}

const isCardId = (v: unknown): v is CardId => typeof v === "string" && Object.prototype.hasOwnProperty.call(CARDS, v);

/** A stored memory, cleaned (junk reads as nothing met yet). */
export function parseHelpMemory(raw: string | null): HelpMemory {
  if (!raw) return { met: [], kingTip: false };
  try {
    const o = JSON.parse(raw) as { met?: unknown; kingTip?: unknown } | null;
    const met = Array.isArray(o?.met) ? [...new Set(o.met.filter(isCardId))].slice(0, MET_MAX) : [];
    return { met, kingTip: o?.kingTip === true };
  } catch {
    return { met: [], kingTip: false };
  }
}

export interface HelpStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStore(): HelpStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadHelpMemory(store: HelpStore | null = defaultStore()): HelpMemory {
  try {
    return parseHelpMemory(store?.getItem(BATTLE_HELP_KEY) ?? null);
  } catch {
    return { met: [], kingTip: false };
  }
}

export function saveHelpMemory(m: HelpMemory, store: HelpStore | null = defaultStore()): void {
  try {
    store?.setItem(BATTLE_HELP_KEY, JSON.stringify({ met: m.met.slice(0, MET_MAX), kingTip: m.kingTip }));
  } catch {
    // storage blocked: the cards may say "New!" again next time
  }
}

/**
 * A card the child has never met: not one they own, not shown before, and
 * a real card (not the Studio champion, whose art is the child's own).
 */
export function isNewFoe(id: CardId, memory: HelpMemory, owned: readonly CardId[]): boolean {
  return isCardId(id) && id !== "champion" && !owned.includes(id) && !memory.met.includes(id);
}

/**
 * The card to name in "Beat it with:": from the good-vs data, the cards
 * listed as beating `foe`, then the cards that list `foe` as one they are
 * good against; only cards the child owns, the ones in `deck` (this
 * battle's) first, each list in its own order. Null when they own none.
 */
export function counterFor(foe: CardId, owned: readonly CardId[], deck: readonly CardId[] = []): CardId | null {
  const listed: CardId[] = [...(CARD_BLURBS[foe]?.watch ?? [])];
  for (const [id, b] of Object.entries(CARD_BLURBS) as [CardId, { good: CardId[] }][]) {
    if (b.good.includes(foe) && !listed.includes(id)) listed.push(id);
  }
  const mine = listed.filter((id) => id !== foe && id !== "champion" && owned.includes(id));
  return mine.find((id) => deck.includes(id)) ?? mine[0] ?? null;
}

/** The picture card's words: [English, Arabic] each. */
export interface FoeCardWords {
  /** "New!" over the picture (a new enemy only). */
  badge: [string, string] | null;
  /** "Beat it with:" before the counter's picture, or the kind line alone. */
  line: [string, string];
}

/**
 * What the picture card says for `foe` (named by its picture and name) with
 * `counter` (null: none owned). The Arabic names the enemy (العدو) instead
 * of a pronoun: many Golden Age names are feminine (صاحبة القوس, سيّافة,
 * طائرة نارية), and "اهزمه" (beat him) would read wrong under them.
 */
export function foeCardWords(isNew: boolean, counter: CardId | null): FoeCardWords {
  return {
    badge: isNew ? ["New!", "جديد!"] : null,
    line: counter
      ? ["Beat it with:", "اهزم العدو بهذه:"]
      : ["Watch what it does, then try a card!", "راقب ما يفعله العدو، ثم جرّب بطاقة!"],
  };
}

/** The one-time King tip, eight words or fewer a sentence (ui/wordCount.ts). */
export const KING_TIP: [string, string] = [
  "Hitting the King wakes him. Take a side tower first!",
  "ضرب الملك يوقظه. أسقط برجًا جانبيًا أولًا!",
];

/** The OK button that closes a card. */
export const HELP_OK: [string, string] = ["OK!", "حسنًا!"];

// ---- How often ------------------------------------------------------------------

/**
 * The rate limit for cards that come by themselves, one per battle: at
 * most AUTO_PER_BATTLE new enemies, AUTO_GAP_S seconds of battle time
 * apart (the King tip keeps the same gap, and does not count against the
 * new enemies).
 */
export class HelpPacer {
  private lastAt = -Infinity;
  private newShown = 0;

  constructor(
    private readonly gap = AUTO_GAP_S,
    private readonly perBattle = AUTO_PER_BATTLE,
  ) {}

  /** A new battle starts the count over. */
  reset(): void {
    this.lastAt = -Infinity;
    this.newShown = 0;
  }

  /** May a card of this kind come by itself at battle time `t` (s)? */
  canShow(kind: "new" | "king", t: number): boolean {
    if (t - this.lastAt < this.gap) return false;
    return kind === "king" || this.newShown < this.perBattle;
  }

  /** One came at `t`. */
  shown(kind: "new" | "king", t: number): void {
    this.lastAt = t;
    if (kind === "new") this.newShown++;
  }

  /** Cards that came by themselves this battle, new enemies only. */
  get newCount(): number {
    return this.newShown;
  }
}

// ---- The King woken by accident -----------------------------------------------

/** What the King watch has seen of one battle: has a side tower of the enemy fallen yet? */
export interface KingWatch {
  /** The enemy: the side whose King the child would wake. */
  foe: Side;
  sideFell: boolean;
}

export function createKingWatch(mySide: Side): KingWatch {
  return { foe: mySide === "player" ? "enemy" : "player", sideFell: false };
}

/**
 * Fold one battle event in. True on the event where the enemy King woke
 * while both his side towers stood: he was hit (by a troop, a spell or a
 * King power), so the child woke him by accident. Taking a side tower wakes
 * him too (the sim reports the tower's fall first): that one is the plan.
 */
export function kingWokeByAccident(w: KingWatch, ev: BattleEvent): boolean {
  if (ev.type === "death" && ev.kind === "princess-tower" && ev.side === w.foe) {
    w.sideFell = true;
    return false;
  }
  return ev.type === "king-wake" && ev.side === w.foe && !w.sideFell;
}
