/**
 * Battle help on screen (S30; the rules are in match/foeHelp.ts): a small
 * picture card that pauses a solo battle.
 *
 * - A new enemy: the computer plays a card the child has never met. Once
 *   no card is picked in the hand, the battle pauses and the card shows its
 *   picture and "New! Beat it with: [a card you own]" (or a kind line), with
 *   a ring around it on the board.
 * - A long press (0.8 s, held still) on an enemy troop or building shows the
 *   same card for it, without "New!".
 * - The enemy King woken by a hit (not by a side tower falling): once ever,
 *   "Hitting the King wakes him. Take a side tower first!". In a friend game,
 *   which never pauses, it waits for the result screen instead.
 *
 * Only solo battles pause: never a friend game, a replay or the guided
 * first battle. The pause is a sim hold (app/hooks.ts registerSimHold) and
 * a frozen presentation (render3d/hud.ts reads foeHelpPausing()): the
 * battle clock and loop stop, nothing in the battle changes, and a replay
 * plays back the same. The card sits over the hand's tray (or by the hand
 * panel), never over the board; a light dim and the ring say "look here".
 * OK, a tap anywhere, Enter, Space or Esc closes it.
 *
 * The Settings switch "Card tips" covers the new-enemy card and the long
 * press, like a hand card's info: both are card info in battle, and a
 * grown-up who turned card tips off expects no new ones. The King tip is a
 * once-ever coach tip and is not covered.
 */
import "./styles/foeCard.css";
import { on, registerSimHold } from "../app/hooks";
import { registerResultExtra } from "../app/slots";
import type { Side } from "../game/arena";
import type { BattleState, Entity } from "../game/battle";
import type { CardId } from "../game/cards";
import {
  HELP_OK,
  HOLD_COOLDOWN_MS,
  HelpPacer,
  KING_TIP,
  counterFor,
  createKingWatch,
  foeCardWords,
  isNewFoe,
  kingWokeByAccident,
  loadHelpMemory,
  saveHelpMemory,
  type HelpMemory,
  type KingWatch,
} from "../match/foeHelp";
import { cardDisplayName } from "../render/cardNames";
import { ARABIC } from "../render3d/theme";
import { getPhase } from "./banner";
import { battleMenuOpen } from "./battleMenu";
import { makeCardCanvas } from "./cardFrame";
import { tr } from "./i18n";
import { icon } from "./icons";
import { getPrefs, reducedMotion } from "./prefs";
import { autoRead, isReading, speakerButton } from "./readAloud";

/** A finger (or mouse) held this long, and this still, on an enemy opens its card (the hand cards' hold). */
export const FOE_HOLD_MS = 800;
export const FOE_HOLD_SLOP_PX = 8;
/** A new enemy's card waits at most this long (battle seconds) for the hand to be free; then it is left for next time. */
export const NEW_FOE_WAIT_S = 6;
/** Where an enemy stands on screen: a body's middle, a flyer's higher. */
const BODY_H = 0.45;
const FLYER_H = 1.8;

export interface FoeHelpDeps {
  /** The board's canvas: long presses start there. */
  canvas: HTMLElement;
  /** Arena tile (x, y) at height h, in page px. */
  toScreen(x: number, y: number, h?: number): { x: number; y: number };
  /** The cards the child owns now. */
  owned(): readonly CardId[];
  /** A card is picked (or dragged) in the hand: a press then aims it. */
  cardPicked(): boolean;
  /** The guided first battle is on (it has its own coach). */
  tutorial(): boolean;
}

/** What a card shows, and for which enemy. */
interface Shown {
  kind: "new" | "hold" | "king";
  foe: CardId | null;
  /** The entity the ring follows, or a spot (a spell's) on the board. */
  entity: number | null;
  spot: { x: number; y: number } | null;
  root: HTMLElement;
  openedAt: number;
  /** The long press's own pointer: its release must not close the card. */
  holdPointer: number | null;
}

let open: Shown | null = null;
let solo = false;

/** True while a battle help card holds a solo battle. */
export function foeHelpPausing(): boolean {
  return open !== null && solo;
}

/** The picture card's content (exported for tests). */
export function buildFoeCard(o: { kind: "new" | "hold" | "king"; foe: CardId | null; counter: CardId | null }): HTMLElement {
  const card = document.createElement("div");
  card.className = "foe-card";
  card.dataset.kind = o.kind;
  card.setAttribute("role", "dialog");
  card.dir = ARABIC ? "rtl" : "ltr";
  const pic = document.createElement("div");
  pic.className = "fc-pic";
  if (o.kind === "king" || !o.foe) {
    pic.innerHTML = icon("crown");
    pic.classList.add("is-king");
  } else {
    // The enemy's rarity gems, as on every card picture (rarityPips.ts).
    pic.appendChild(makeCardCanvas(o.foe, { style: "hud", size: 64, pips: true }));
  }
  const words = o.foe ? foeCardWords(o.kind === "new", o.counter) : null;
  if (words?.badge) {
    const badge = document.createElement("span");
    badge.className = "fc-new";
    badge.textContent = tr(...words.badge);
    pic.appendChild(badge);
  }
  const body = document.createElement("div");
  body.className = "fc-body";
  if (o.kind === "king" || !o.foe || !words) {
    const p = document.createElement("p");
    p.className = "fc-line fc-tip";
    p.textContent = tr(...KING_TIP);
    // Read-aloud (S53): a speaker at the tip's end reads it (the battle is stopped, so nothing is missed).
    const say = speakerButton({ id: "battlehelp.king", read: () => cardWords(card) });
    if (say) {
      const row = document.createElement("div");
      row.className = "fc-head ra-line";
      row.append(p, say);
      body.appendChild(row);
    } else body.appendChild(p);
    card.setAttribute("aria-label", tr(...KING_TIP));
  } else {
    const name = document.createElement("b");
    name.className = "fc-name";
    name.textContent = cardDisplayName(o.foe);
    // Read-aloud (S53): a speaker beside the name reads "New!", the name and
    // "Beat it with:" and its card, so the line below keeps its width.
    const say = speakerButton({ id: `battlehelp.${o.kind}`, read: () => cardWords(card) });
    if (say) {
      const head = document.createElement("div");
      head.className = "fc-head";
      head.append(name, say);
      body.appendChild(head);
    } else body.appendChild(name);
    const line = document.createElement("p");
    line.className = "fc-line";
    const lead = document.createElement("span");
    lead.textContent = tr(...words.line);
    line.appendChild(lead);
    if (o.counter) {
      const c = document.createElement("span");
      c.className = "fc-counter";
      c.dataset.card = o.counter;
      // A 32 px chip inside the line: no gems, like the hand's Next card
      // (too small to count them; the child's own card in the hand has them).
      c.appendChild(makeCardCanvas(o.counter, { style: "hud", size: 40 }));
      const n = document.createElement("b");
      n.textContent = cardDisplayName(o.counter);
      c.appendChild(n);
      line.append(" ", c);
    }
    body.appendChild(line);
    const said = [words.badge ? tr(...words.badge) : "", cardDisplayName(o.foe), tr(...words.line), o.counter ? cardDisplayName(o.counter) : ""];
    card.setAttribute("aria-label", said.filter(Boolean).join(" "));
  }
  const ok = document.createElement("button");
  ok.type = "button";
  ok.className = "fc-ok";
  ok.textContent = tr(...HELP_OK);
  card.append(pic, body, ok);
  return card;
}

/** A box in page px. */
export interface FcBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Kept from the tray's or the panel's edges, and the screen's. */
export const FC_EDGE = 6;
/** The card's widest (a tablet's tray would make one long line). */
export const FC_MAX_W = 360;
/** Narrower than this (a 320 px phone), the picture is smaller so the words keep their room. */
export const FC_NARROW_W = 330;
/** Beside a narrow hand panel the card may be wider than the panel, up to this. */
export const FC_MIN_W = 240;

/**
 * Where the card goes (pure): over the tray, across it, its foot near the
 * tray's foot (a tall layout); above the hand panel over the scenery, or
 * inside the panel when there is no room above (the wide layout). Its
 * width is set first; `heightFor(width)` measures it.
 */
export function foeCardSpot(
  mode: "tall" | "wide",
  tray: FcBox,
  view: { w: number; h: number },
  heightFor: (width: number) => number,
): { left: number; top: number; width: number } {
  if (mode === "tall") {
    const lo = Math.max(tray.left, 0) + FC_EDGE;
    const hi = Math.min(tray.right, view.w) - FC_EDGE;
    const width = Math.min(FC_MAX_W, hi - lo);
    const h = heightFor(width);
    // In the tray's middle when it fits there; taller, its foot near the tray's foot.
    const mid = tray.top + (tray.bottom - tray.top - h) / 2;
    const top = mid >= tray.top + 3 ? mid : tray.bottom - FC_EDGE - h;
    return { left: lo + (hi - lo - width) / 2, top: Math.max(FC_EDGE, top), width };
  }
  const panelW = tray.right - tray.left;
  const width = Math.min(FC_MAX_W, view.w - 2 * FC_EDGE, Math.max(FC_MIN_W, panelW));
  // Its outer edge on the panel's outer edge (the screen side), so it stays off the board.
  const outerRight = tray.left + panelW / 2 > view.w / 2;
  const left = Math.max(FC_EDGE, Math.min(view.w - FC_EDGE - width, outerRight ? tray.right - width : tray.left));
  const h = heightFor(width);
  const above = tray.top - FC_EDGE - h;
  return { left, top: above >= FC_EDGE ? above : Math.max(FC_EDGE, Math.min(tray.top + FC_EDGE, view.h - FC_EDGE - h)), width };
}

/**
 * The enemy nearest page point (x, y), within `radius` px of where it is
 * drawn (a troop's middle, a flyer's higher): troops and buildings that are
 * up, never towers or a digger still underground.
 */
export function foeAt(
  entities: readonly Entity[],
  foeSide: Side,
  x: number,
  y: number,
  toScreen: (ax: number, ay: number, h?: number) => { x: number; y: number },
  radius: number,
): Entity | null {
  let best: Entity | null = null;
  let bestD = radius;
  for (const e of entities) {
    if (e.side !== foeSide || e.hp <= 0 || (e.kind !== "troop" && e.kind !== "building") || e.burrowTimer > 0) continue;
    const p = toScreen(e.x, e.y, e.flying ? FLYER_H : BODY_H);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/** One board tile's length on screen near (ax, ay), in px (the finger's reach on a troop). */
function tilePx(toScreen: FoeHelpDeps["toScreen"], ax: number, ay: number): number {
  const a = toScreen(ax, ay);
  const b = toScreen(ax + 1, ay);
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function installFoeHelp(deps: FoeHelpDeps): () => void {
  let battle: BattleState | null = null;
  let mySide: Side = "player";
  let memory: HelpMemory = loadHelpMemory();
  const pacer = new HelpPacer();
  let king: KingWatch = createKingWatch("player");
  /** A new enemy waiting for the hand to be free. */
  let pendingNew: { foe: CardId; x: number; y: number; at: number } | null = null;
  /** The King tip is due in this battle (shown when the pacer allows, else on the result screen). */
  let kingDue: BattleState | null = null;
  let closedAt = -Infinity;
  /** Watching a replay: nothing is shown or remembered. */
  let replay = false;
  /** A long press under way. */
  let press: { id: number; x: number; y: number; timer: number } | null = null;
  /** The King tip on a results card, for read-aloud's Auto. */
  const kingNotes = new WeakMap<BattleState, HTMLElement>();

  const foeSide = (): Side => (mySide === "player" ? "enemy" : "player");
  const live = (): boolean =>
    !!battle && solo && !deps.tutorial() && getPhase() === "playing" && !battle.result && !battleMenuOpen();

  const close = (): void => {
    const s = open;
    if (!s) return;
    open = null;
    closedAt = performance.now();
    s.root.remove();
    document.documentElement.classList.remove("foe-open");
    window.removeEventListener("keydown", onKey, true);
  };

  const onKey = (ev: KeyboardEvent): void => {
    if (!open) return;
    // Nothing else hears a key while the card is up (no card picks, no KING).
    ev.stopPropagation();
    if (ev.key === "Escape" || ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      close();
    }
  };

  /** Ring and card where they belong (the battle is paused, so once is enough; again on a resize). */
  const place = (s: Shown): void => {
    const card = s.root.querySelector<HTMLElement>(".foe-card");
    const ring = s.root.querySelector<HTMLElement>(".fc-ring");
    const hud = document.getElementById("hud");
    if (card && hud) {
      const r = hud.getBoundingClientRect();
      const wide = document.documentElement.dataset.layout === "wide";
      const spot = foeCardSpot(
        wide ? "wide" : "tall",
        { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        { w: window.innerWidth, h: window.innerHeight },
        (w) => {
          card.style.width = `${Math.round(w)}px`;
          card.classList.toggle("narrow", w < FC_NARROW_W);
          return card.offsetHeight;
        },
      );
      card.style.width = `${Math.round(spot.width)}px`;
      card.classList.toggle("narrow", spot.width < FC_NARROW_W);
      card.style.left = `${Math.round(spot.left)}px`;
      card.style.top = `${Math.round(spot.top)}px`;
    }
    if (ring && battle) {
      const e = s.entity !== null ? battle.entities.find((x) => x.id === s.entity && x.hp > 0) : undefined;
      const at = e ? { x: e.x, y: e.y, h: e.flying ? FLYER_H : BODY_H } : s.spot ? { ...s.spot, h: 0 } : null;
      ring.hidden = !at;
      if (at) {
        const p = deps.toScreen(at.x, at.y, at.h);
        const d = Math.max(44, tilePx(deps.toScreen, at.x, at.y) * (e?.kind === "building" || s.kind === "king" ? 3 : 2.2));
        ring.style.width = ring.style.height = `${Math.round(d)}px`;
        ring.style.left = `${Math.round(p.x - d / 2)}px`;
        ring.style.top = `${Math.round(p.y - d / 2)}px`;
      }
    }
  };

  const show = (kind: Shown["kind"], foe: CardId | null, entity: Entity | null, spot: { x: number; y: number } | null, holdPointer: number | null = null): void => {
    if (open || !battle) return;
    const deck = mySide === "player" ? [...battle.player.hand.cards, ...battle.player.hand.queue] : [...battle.enemy.hand.cards, ...battle.enemy.hand.queue];
    const counter = foe ? counterFor(foe, deps.owned(), deck) : null;
    const root = document.createElement("div");
    root.className = "foe-help";
    root.classList.toggle("still", reducedMotion());
    const dim = document.createElement("div");
    dim.className = "fc-dim";
    const ring = document.createElement("div");
    ring.className = "fc-ring";
    ring.setAttribute("aria-hidden", "true");
    ring.hidden = true;
    const card = buildFoeCard({ kind, foe, counter });
    root.append(dim, ring, card);
    document.body.appendChild(root);
    const s: Shown = { kind, foe, entity: entity?.id ?? null, spot, root, openedAt: performance.now(), holdPointer };
    open = s;
    // The tray's own things wait out of sight under the card (none peeks out cut at its edge).
    document.documentElement.classList.add("foe-open");
    place(s);
    // Any press closes it (but not the long press's own release, nor a press
    // in the same instant it opened: a double tap is one).
    root.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.pointerId === s.holdPointer) return;
      if (performance.now() - s.openedAt < 250) return;
      close();
    });
    root.addEventListener("pointerup", (ev) => {
      if (ev.pointerId === s.holdPointer) s.holdPointer = null;
    });
    card.querySelector<HTMLButtonElement>(".fc-ok")?.addEventListener("click", () => close());
    window.addEventListener("keydown", onKey, true);
    card.querySelector<HTMLButtonElement>(".fc-ok")?.focus({ preventScroll: true });
    // Read-aloud's Auto: the card is read as it opens. The battle is stopped
    // until OK, so the child misses nothing while it reads; the reading
    // stops when the card goes (it is the reading's owner).
    autoRead(`battlehelp.${kind}`, cardWords(card), card);
    if (foe && !memory.met.includes(foe) && !deps.owned().includes(foe)) {
      memory = { ...memory, met: [...memory.met, foe] };
      saveHelpMemory(memory);
    }
    if (kind === "king") {
      memory = { ...memory, kingTip: true };
      saveHelpMemory(memory);
      kingDue = null;
    }
  };

  const cancelPress = (): void => {
    if (!press) return;
    window.clearTimeout(press.timer);
    press = null;
  };

  const onCanvasDown = (ev: PointerEvent): void => {
    cancelPress();
    if (ev.button !== 0 || !live() || open || !getPrefs().cardTips || deps.cardPicked()) return;
    if (performance.now() - closedAt < HOLD_COOLDOWN_MS) return;
    const id = ev.pointerId;
    const x = ev.clientX;
    const y = ev.clientY;
    // The enemy under the finger as it goes down: the one the child means,
    // even if it walks on a little during the hold. Nothing there: no hold.
    const reach = Math.max(28, tilePx(deps.toScreen, 9, 16) * 1.4);
    const target = battle ? foeAt(battle.entities, foeSide(), x, y, deps.toScreen, reach) : null;
    if (!target) return;
    press = {
      id,
      x,
      y,
      timer: window.setTimeout(() => {
        press = null;
        if (!battle || !live() || open || deps.cardPicked() || !getPrefs().cardTips) return;
        const e = battle.entities.find((t) => t.id === target.id && t.hp > 0);
        if (e?.cardId) show("hold", e.cardId, e, null, id);
      }, FOE_HOLD_MS),
    };
  };
  const onMove = (ev: PointerEvent): void => {
    if (!press || ev.pointerId !== press.id) return;
    if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > FOE_HOLD_SLOP_PX) cancelPress();
  };
  const onUp = (ev: PointerEvent): void => {
    if (press && ev.pointerId === press.id) cancelPress();
  };
  deps.canvas.addEventListener("pointerdown", onCanvasDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  const onResize = (): void => {
    if (open) place(open);
  };
  window.addEventListener("resize", onResize);

  const begin = (b: BattleState, side: Side, isSolo: boolean, isReplay: boolean): void => {
    close();
    cancelPress();
    battle = b;
    mySide = side;
    solo = isSolo;
    replay = isReplay;
    memory = loadHelpMemory();
    pacer.reset();
    king = createKingWatch(side);
    pendingNew = null;
    kingDue = null;
  };

  const offs = [
    registerSimHold(() => foeHelpPausing()),
    on("matchStart", (m) => begin(m.battle, m.mySide, !m.online && !m.replay, m.replay)),
    on("screen", (s) => {
      if (s.id !== "battle") {
        close();
        cancelPress();
      }
    }),
    on("battleEvent", ({ ev, mySide: side }) => {
      const b = battle;
      if (!b || side !== mySide || replay || deps.tutorial()) return;
      if (kingWokeByAccident(king, ev) && !memory.kingTip) kingDue = b;
      if (!solo || !getPrefs().cardTips) return;
      if ((ev.type === "deploy" || ev.type === "spell") && ev.side === foeSide() && !pendingNew) {
        if (isNewFoe(ev.cardId, memory, deps.owned()) && pacer.canShow("new", b.time)) {
          pendingNew = { foe: ev.cardId, x: ev.x, y: ev.y, at: b.time };
        }
      }
    }),
    on("frame", ({ battle: b }) => {
      if (!b || b !== battle) return;
      if (open) return;
      if (!live() || deps.cardPicked()) {
        if (pendingNew && b.time - pendingNew.at > NEW_FOE_WAIT_S) pendingNew = null;
        return;
      }
      if (kingDue === b && pacer.canShow("king", b.time)) {
        pacer.shown("king", b.time);
        const k = b.entities.find((e) => e.side === foeSide() && e.kind === "king-tower");
        show("king", null, null, k ? { x: k.x, y: k.y } : null);
        return;
      }
      if (pendingNew) {
        const p = pendingNew;
        pendingNew = null;
        if (b.time - p.at > NEW_FOE_WAIT_S || !pacer.canShow("new", b.time) || !getPrefs().cardTips) return;
        pacer.shown("new", b.time);
        // The ring goes round the nearest unit it brought (a spell: where it was cast).
        let unit: Entity | null = null;
        let best = Infinity;
        for (const e of b.entities) {
          if (e.side !== foeSide() || e.hp <= 0 || (e.cardId !== p.foe && e.sourceCardId !== p.foe)) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < best) {
            best = d;
            unit = e;
          }
        }
        show("new", p.foe, unit, unit ? null : { x: p.x, y: p.y });
      }
    }),
    // A friend game never pauses: its King tip (or a solo one the battle
    // ended before) waits for the result screen.
    registerResultExtra((s) => {
      if (kingDue !== s.battle || memory.kingTip || s.replay) return null;
      memory = { ...memory, kingTip: true };
      saveHelpMemory(memory);
      kingDue = null;
      const box = kingTipNote();
      kingNotes.set(s.battle, box);
      return box;
    }),
    // Read-aloud's Auto: the King tip on the results card is read as the card
    // comes up, like the coach's tip. A lost battle's own coach tip is read
    // first (it is about that battle): this one waits its turn and is read
    // only when nothing else is being read (the speaker reads it any time).
    on("resultShown", ({ battle: b }) => {
      const box = kingNotes.get(b);
      if (!box) return;
      queueMicrotask(() => {
        const text = box.isConnected ? box.querySelector<HTMLElement>(".ui-coach-tip__text") : null;
        if (text && !isReading()) autoRead("coach.king-wake", [text], box);
      });
    }),
  ];
  return () => {
    close();
    cancelPress();
    for (const off of offs) off();
    deps.canvas.removeEventListener("pointerdown", onCanvasDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("resize", onResize);
  };
}

/** The King tip on the result screen, in the coach tip's box. */
function kingTipNote(): HTMLElement {
  const box = document.createElement("div");
  box.className = "ui-coach-tip";
  box.dataset.tip = "king-wake";
  box.setAttribute("role", "note");
  if (ARABIC) box.dir = "rtl";
  box.insertAdjacentHTML("beforeend", icon("crown"));
  const text = document.createElement("p");
  text.className = "ui-coach-tip__text";
  const head = document.createElement("b");
  head.textContent = tr("Coach tip", "نصيحة المدرب");
  // Read-aloud (S53): a speaker beside "Coach tip" reads it and the tip, as on the lost battle's coach tip.
  const say = speakerButton({ id: "coach.king-wake", read: () => [text] });
  text.append(head, ...(say ? [say] : []), document.createElement("br"), document.createTextNode(tr(...KING_TIP)));
  box.appendChild(text);
  return box;
}

/** What the battle help card says, in the order the eye meets it ("New!", the name, its line; or the King tip). */
function cardWords(card: HTMLElement): HTMLElement[] {
  const parts = [".fc-new", ".fc-name", ".fc-line"].map((q) => card.querySelector<HTMLElement>(q));
  return parts.filter((e): e is HTMLElement => e !== null);
}
