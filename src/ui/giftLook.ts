/**
 * How a gift looks and what it is called, in both editions. Our own names
 * and look: in Classic a parcel that flies in on a kite ("Kite Parcel"),
 * in the Golden Age a wrapped gift (هدية) tied with a ribbon. No chests,
 * no locks, no timers. Kept light (no card canvases) so the result screen
 * can use it.
 */
import type { CardId } from "../game/cards";
import type { Gift, GiftSize } from "../meta/gifts";
import { cardDisplayName } from "../render/cardNames";
import { countAr, fmtNum, tr as uiTr } from "./i18n";
import { icon } from "./icons";

type Tr = (en: string, ar: string) => string;

/** A gift's name: "Kite Parcel" / "Big Kite Parcel", "هدية" / "هدية كبيرة". */
export function giftName(size: GiftSize, tr: Tr = uiTr): string {
  return size === "big" ? tr("Big Kite Parcel", "هدية كبيرة") : tr("Kite Parcel", "هدية");
}

/** A count of gifts: "1 gift", "3 gifts" / "هدية واحدة", "٣ هدايا". */
export function giftCount(n: number, tr: Tr = uiTr): string {
  return tr(n === 1 ? "1 gift" : `${fmtNum(n)} gifts`, countAr(n, "gift"));
}

/**
 * The Season over card's line for Crown Pass tiers earned but not collected
 * last month: "You also had 10 rewards waiting: here they are."
 */
export function leftLine(n: number, tr: Tr = uiTr, also = true): string {
  return also
    ? tr(
        n === 1 ? "You also had 1 reward waiting: here it is." : `You also had ${fmtNum(n)} rewards waiting: here they are.`,
        n === 1 ? "وكانت لديك مكافأة واحدة بانتظارك: ها هي." : `وكانت لديك ${countAr(n, "reward")} بانتظارك: ها هي.`,
      )
    : tr(
        n === 1 ? "You had 1 reward waiting: here it is." : `You had ${fmtNum(n)} rewards waiting: here they are.`,
        n === 1 ? "كانت لديك مكافأة واحدة بانتظارك: ها هي." : `كانت لديك ${countAr(n, "reward")} بانتظارك: ها هي.`,
      );
}

/** Internal ids of the old chests ("free" / "rare") as gift sizes. */
export function sizeOfChest(c: "free" | "rare"): GiftSize {
  return c === "rare" ? "big" : "small";
}

/**
 * The gift picture (CSS art, sized by font-size): a wrapped box with a
 * ribbon and a bow; Classic adds the little kite that carries it. `extra`
 * picks the size class (rw-gift--hero, --slot, --mini, --tiny).
 */
export function giftArt(size: GiftSize, extra = ""): HTMLElement {
  const g = document.createElement("div");
  g.className = `rw-gift rw-gift--${size} ${extra}`.trim();
  g.setAttribute("aria-hidden", "true");
  g.innerHTML =
    '<div class="rw-gift__shadow"></div><div class="rw-gift__box"></div>' +
    '<div class="rw-gift__lid"></div><div class="rw-gift__bow"><i></i><i></i></div>' +
    '<div class="rw-gift__kite"><i></i></div>';
  return g;
}

/** Total shards in a gift. */
export function shardCount(shards: Partial<Record<CardId, number>>): number {
  return Object.values(shards).reduce<number>((n, v) => n + (v ?? 0), 0);
}

/** A count of shards in words: "1 shard", "16 shards"; "شظيتان", "١٦ شظيةً" (the noun agrees with its number). */
export function shardWords(n: number, tr: Tr = uiTr): string {
  return tr(n === 1 ? "1 shard" : `${fmtNum(n)} shards`, countAr(n, "shard"));
}

/**
 * The shards on a gift's chip: "+16 shards" / "+١٦ شظيةً", always with the
 * word, so "+16" is never read as sixteen new cards. One or two read as
 * words alone in Arabic ("شظيتان"), where a plus sign before a word looks odd.
 */
export function shardChip(n: number, tr: Tr = uiTr): string {
  return tr(`+${shardWords(n, (en) => en)}`, n <= 2 ? countAr(n, "shard") : `+${countAr(n, "shard")}`);
}

/** What is inside, as words (an aria-label, a toast). */
export function insideWords(g: Pick<Gift, "gold" | "card" | "shards">, tr: Tr = uiTr): string {
  const parts = [tr(`${fmtNum(g.gold)} gold`, `${fmtNum(g.gold)} ذهب`)];
  if (g.card) parts.push(tr(`new card: ${cardDisplayName(g.card)}`, `بطاقة جديدة: ${cardDisplayName(g.card)}`));
  const s = shardCount(g.shards);
  if (s > 0) parts.push(shardWords(s, tr));
  return parts.join(tr(", ", "، "));
}

/**
 * What is inside, shown before opening: gold, the new card (by name) and
 * the shards. Plain chips, no odds and nothing hidden.
 */
export function giftInside(g: Pick<Gift, "gold" | "card" | "shards">, tr: Tr = uiTr): HTMLElement {
  const row = document.createElement("span");
  row.className = "rw-inside";
  const chip = (ic: Parameters<typeof icon>[0], text: string, cls = ""): void => {
    const c = document.createElement("span");
    c.className = `rw-inside__chip ${cls}`.trim();
    c.innerHTML = icon(ic);
    const t = document.createElement("b");
    t.textContent = text;
    c.appendChild(t);
    row.appendChild(c);
  };
  chip("coin", fmtNum(g.gold));
  if (g.card) chip("star", cardDisplayName(g.card), "rw-inside__chip--card");
  const s = shardCount(g.shards);
  if (s > 0) chip("cards", shardChip(s, tr));
  row.setAttribute("aria-label", insideWords(g, tr));
  return row;
}
