/**
 * Watch again (S43) outside the Watch screen: the results screen's card
 * ("Show someone how it went!", Watch again and ×2) and the banner a
 * show-me clip opens with. The Watch screen itself (src/ui/screens/watch.ts)
 * loads on first use (src/app/pieces.ts); these show without it.
 */
import { registerResultExtra } from "../app/slots";
import type { BattleState } from "../game/battle";
import type { Clip } from "../content/clips";
import { button } from "./components";
import { fmtNum, tr } from "./i18n";
import { icon } from "./icons";

/** Playback speeds the Watch again card offers (the replay's pill also has 4×). */
export type WatchSpeed = 1 | 2;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * The banner a show-me clip opens with: its title, and under it the one
 * thing to watch for, so the child knows it from the start (it is on the
 * end sheet too).
 */
export function clipBannerText(c: Clip): string {
  return `${tr(c.spec.title[0], c.spec.title[1])}\n${tr(c.spec.line[0], c.spec.line[1])}`;
}

/** The results screen's card: Watch again at normal or double speed. */
export function watchAgainCard(onWatch: (speed: WatchSpeed) => void): HTMLElement {
  const card = el("div", "watch-again");
  card.innerHTML = icon("tv");
  const text = el("span", "watch-again__text", tr("Show someone how it went!", "أرِ غيرك كيف جرت المعركة!"));
  text.dir = "auto";
  card.appendChild(text);
  const row = el("span", "watch-again__buttons");
  const again = button({ variant: "secondary", icon: "play", label: tr("Watch again", "شاهد مجددًا"), onClick: () => onWatch(1) });
  again.classList.add("watch-again__go");
  const fast = button({
    variant: "secondary",
    icon: "fast",
    label: `×${fmtNum(2)}`,
    ariaLabel: tr("Watch again at double speed", "شاهد مجددًا بسرعة مضاعفة"),
    onClick: () => onWatch(2),
  });
  fast.classList.add("watch-again__fast");
  row.append(again, fast);
  card.appendChild(row);
  return card;
}

/**
 * Put the Watch again card on results screens. `find` says how to watch the
 * battle that just ended again (a kept battle, or the one being watched),
 * or null (friend games, the guided battle, Family turns, a forfeit).
 */
export function registerWatchAgain(find: (battle: BattleState) => ((speed: WatchSpeed) => void) | null): () => void {
  return registerResultExtra((s) => {
    if (s.online) return null;
    const watch = find(s.battle);
    return watch ? watchAgainCard(watch) : null;
  }, { last: true });
}
