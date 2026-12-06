/**
 * Card info sheet: portrait, name, rarity, level, shards, stats now and at
 * the next level, where the card is found, and explicit actions — Upgrade
 * (with a confirm for big spends), craft missing shards, and Use/Swap into
 * the deck. Tapping a card anywhere only opens this sheet; nothing is ever
 * spent without pressing a labelled button.
 */
import type { AppCtx } from "../../app/ctx";
import { getCard, type CardId, type Rarity } from "../../game/cards";
import { trialFor } from "../../game/challenges";
import { ARENAS, unlockTrophiesFor } from "../../meta/arenas";
import { addShards } from "../../meta/collection";
import { shardGoldPrice, spendGold, upgradeCost } from "../../meta/economy";
import { ownedSet, tryUpgradeCard } from "../../meta/progress";
import { cardStatLines, cardStatsAtLevel, type CardLevelStats } from "../../render/cardinfo";
import { cardDisplayName } from "../../render/cardNames";
import { cardBlurb } from "../../render/cardBlurbs";
import { makeCardCanvas } from "../cardFrame";
import { cardRefRow } from "../cardRefs";
import { badge, button, progressBar, toast } from "../components";
import { countAr, fmtNum, measureAr, sparks } from "../i18n";
import { icon, type IconName } from "../icons";
import { grownStats, playLevelUp, type LevelUpMoment } from "../levelUp";
import { reducedMotion } from "../prefs";
import { speakerButton } from "../readAloud";
import { RARITY_LINE, rarityPips } from "../rarityPips";
import { PACE_ICON, STAT_STEPS, TARGET_ICONS, statIcon, statKeysFor, statStep, type StatKey } from "./cardStats";
import { cardTileCanvas, tileName } from "./common";
import { arenaLabel, ask, openSheet, refreshTopBars, sfx } from "./frame";

/** Upgrades at or above this many gold ask before spending. */
export const CONFIRM_GOLD = 1000;

const RARITY: Record<Rarity, [string, string]> = {
  common: ["Common", "شائعة"],
  rare: ["Rare", "نادرة"],
  epic: ["Epic", "ملحمية"],
  legendary: ["Legendary", "أسطورية"],
};

export function rarityLabel(ctx: AppCtx, r: Rarity): string {
  return ctx.tr(...RARITY[r]);
}

/** Level and upgrade state for a card in the player's save. */
export function cardProgress(ctx: AppCtx, id: CardId): {
  owned: boolean;
  level: number;
  shards: number;
  need: number | null;
  gold: number | null;
  canUpgrade: boolean;
} {
  const { meta } = ctx;
  const owned = ownedSet(meta.profile.owned).has(id);
  const level = meta.cardLevels[id] ?? 1;
  const shards = meta.profile.shards[id] ?? 0;
  const cost = upgradeCost(getCard(id).rarity, level);
  return {
    owned,
    level,
    shards,
    need: cost?.shards ?? null,
    gold: cost?.gold ?? null,
    canUpgrade: owned && !!cost && shards >= cost.shards && meta.profile.gold >= cost.gold,
  };
}

/** The arena (index, names and trophies) where a card becomes findable. */
export function unlockArena(id: CardId): { index: number; name: string; ar: string; trophies: number } {
  const need = unlockTrophiesFor(id);
  const index = Math.max(0, ARENAS.findIndex((a) => a.trophies === need));
  return { index, name: ARENAS[index].name, ar: ARENAS[index].ar, trophies: ARENAS[index].trophies };
}

const SPEED_WORD: Record<string, [string, string]> = { slow: ["Slow", "بطيء"], medium: ["Medium", "متوسط"], fast: ["Fast", "سريع"] };
const TARGET_WORD: Record<CardLevelStats["targets"], [string, string]> = {
  ground: ["Ground", "الأرض"],
  "air-ground": ["Air and ground", "الجو والأرض"],
  buildings: ["Buildings", "المباني"],
  area: ["Everything in the area", "كل ما في المنطقة"],
};

/** One stat picture: what it shows, its bar step and its exact number(s). */
export interface StatCell {
  key: StatKey;
  label: string;
  step: number;
  /** The exact value, small under the bar ("1,200", "Melee", "Medium"). */
  value: string;
  /** What one more level adds ("+120"), or null. */
  up: string | null;
}

/**
 * The stat pictures for card info: health, damage, speed and range (a
 * spell's area), each with its bar step against its kind and its number
 * at this level, plus what the next level adds.
 */
export function statCells(id: CardId, a: CardLevelStats, b: CardLevelStats | null, tr: (en: string, ar: string) => string): StatCell[] {
  // Seconds in full in Arabic ("كل ١٫١ ثانية"): young readers do not know "ث".
  // The Arabic comma, not a middle dot: beside a number a dot reads as the
  // dot-like Arabic zero ("٢٥٢ ·" looked like ٢٥٢٠).
  const every = (v: number): string => tr(` · every ${fmtNum(v)}\u00a0s`, `، كل ${measureAr(v, "second", "acc")}`);
  const out: StatCell[] = [];
  for (const key of statKeysFor(id)) {
    const step = statStep(id, key) ?? 1;
    if (key === "hp" || key === "damage") {
      const x = key === "hp" ? a.hp : a.damage;
      const y = b ? (key === "hp" ? b.hp : b.damage) : null;
      if (x === null) continue;
      const delta = y !== null ? Math.round(y) - Math.round(x) : 0;
      let value = fmtNum(Math.round(x));
      // A fighter's damage says how often it lands: "220 · every 1.8 s".
      if (key === "damage" && a.hitSpeed !== null) value += every(a.hitSpeed);
      out.push({
        key,
        label: key === "hp" ? tr("Health", "الصحة") : tr("Damage", "الضرر"),
        step,
        value,
        up: delta > 0 ? `+${fmtNum(delta)}` : null,
      });
    } else if (key === "speed" && a.speed) {
      out.push({ key, label: tr("Speed", "السرعة"), step, value: tr(...SPEED_WORD[a.speed]), up: null });
    } else if (key === "range" && a.range !== null) {
      const value =
        a.kind !== "spell" && a.range <= 1
          ? tr("Close up", "قريب")
          : tr(`${fmtNum(a.range)} tiles`, measureAr(a.range, "tile"));
      out.push({ key, label: a.kind === "spell" ? tr("Area", "المساحة") : tr("Range", "المدى"), step, value, up: null });
    }
  }
  return out;
}

/**
 * The parts of the battle tooltip's trait lines that card info does not
 * already show: speed and range have their pictures, and who the card hits
 * has its own row ("Hits: Air and ground"), so "hits air" and "targets
 * buildings" would say it twice in slightly different words.
 */
const SHOWN_ELSEWHERE = /speed|range|hits air|targets buildings|سرعة|مدى|يضرب الجو|يستهدف المباني/i;
export function cardInfoTraits(lines: readonly string[]): string[] {
  return lines
    .slice(2)
    .map((line) =>
      line
        .split(" · ")
        .filter((bit) => !SHOWN_ELSEWHERE.test(bit))
        .join(" · "),
    )
    .filter(Boolean);
}

/** One picture line of a card that has no numbers of its own. */
export interface HowLine {
  icon: IconName;
  text: string;
}

/**
 * Mirror copies another card, so it has no health, damage or area of its
 * own: its info says what it does in three picture lines instead of stat
 * bars (battle.ts effectiveCard: the last card you played, not a Mirror,
 * at that card's cost + 1; nothing to copy before your first card).
 * null for every other card.
 */
export function howItWorks(id: CardId, tr: (en: string, ar: string) => string): HowLine[] | null {
  if (id !== "mirror") return null;
  return [
    { icon: "copy", text: tr("Copies the last card you played.", "تنسخ آخر بطاقة لعبتها.") },
    { icon: "elixir", text: tr("Costs that card's Sparks, plus 1.", "تكلّف شرارات تلك البطاقة وشرارةً إضافية.") },
    { icon: "hourglass", text: tr("Play another card first.", "العب بطاقة أخرى أولًا.") },
  ];
}

/**
 * Who a card's "Hits" row names. Rage and Heal hit nobody: they help your
 * own troops in their circle (cards.ts rageSeconds, heal), so their row says
 * that instead of "Everything in the area".
 */
export function targetsRow(id: CardId, a: CardLevelStats, tr: (en: string, ar: string) => string): { label: string; words: string; icons: readonly IconName[] } {
  const card = getCard(id);
  if (card.kind === "spell" && a.damage === null && (card.heal > 0 || card.rageSeconds > 0)) {
    return { label: tr("Helps", "يساعد"), words: tr("Your troops in the area", "جنودك في المنطقة"), icons: ["users"] };
  }
  return { label: tr("Hits", "يضرب"), words: tr(...TARGET_WORD[a.targets]), icons: TARGET_ICONS[a.targets] };
}

/** The picture lines block (howItWorks). */
function howBlock(lines: HowLine[]): HTMLElement {
  const list = document.createElement("ul");
  list.className = "v2-ci-how";
  for (const l of lines) {
    const li = document.createElement("li");
    li.innerHTML = icon(l.icon);
    const t = document.createElement("span");
    t.dir = "auto";
    t.textContent = l.text;
    li.appendChild(t);
    list.appendChild(li);
  }
  return list;
}

/** The five-step bar: `step` lit segments of STAT_STEPS. */
function statBar(step: number, spoken: string): HTMLElement {
  const bar = document.createElement("span");
  bar.className = "v2-ci-bar";
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", spoken);
  bar.dataset.step = String(step);
  for (let i = 1; i <= STAT_STEPS; i++) {
    const seg = document.createElement("i");
    if (i <= step) seg.className = "is-on";
    bar.appendChild(seg);
  }
  return bar;
}

/** The pictures block: one cell per stat, then who it hits. */
function statGrid(ctx: AppCtx, id: CardId, a: CardLevelStats, b: CardLevelStats | null): HTMLElement {
  const { tr } = ctx;
  const grid = document.createElement("div");
  grid.className = "v2-ci-statgrid";
  for (const c of statCells(id, a, b, tr)) {
    const cell = document.createElement("div");
    cell.className = "v2-ci-stat";
    cell.dataset.stat = c.key;
    const head = document.createElement("span");
    head.className = "v2-ci-stat__head";
    head.innerHTML = icon(statIcon(c.key, a.kind));
    const label = document.createElement("span");
    label.textContent = c.label;
    head.appendChild(label);
    const num = document.createElement("span");
    num.className = "v2-ci-stat__num";
    num.dir = "auto";
    // Speed also gets its picture: a turtle, a boot or a rabbit (the deck pace's).
    if (c.key === "speed" && a.speed) num.insertAdjacentHTML("beforeend", icon(PACE_ICON[a.speed], "v2-ci-pace"));
    num.append(c.value);
    if (c.up) {
      const up = document.createElement("b");
      up.className = "is-up";
      up.textContent = c.up;
      up.setAttribute("aria-label", tr(`${c.up} at the next level`, `${c.up} في المستوى التالي`));
      num.append(" ", up);
    }
    cell.append(
      head,
      statBar(c.step, tr(`${c.label}: ${c.step} of ${STAT_STEPS}`, `${c.label}: ${fmtNum(c.step)} من ${fmtNum(STAT_STEPS)}`)),
      num,
    );
    grid.appendChild(cell);
  }
  // Who it hits: small pictures (feet for ground, a wing for air, a tower
  // for buildings), with the words beside them.
  if (!(a.kind !== "spell" && a.damage === null)) {
    const row = targetsRow(id, a, tr);
    const cell = document.createElement("div");
    cell.className = "v2-ci-stat v2-ci-stat--targets";
    cell.dataset.stat = "targets";
    const head = document.createElement("span");
    head.className = "v2-ci-stat__head";
    head.innerHTML = icon("target");
    const label = document.createElement("span");
    label.textContent = row.label;
    head.appendChild(label);
    const pics = document.createElement("span");
    pics.className = "v2-ci-targets";
    pics.setAttribute("aria-hidden", "true");
    pics.innerHTML = row.icons.map((n) => icon(n)).join("");
    const num = document.createElement("span");
    num.className = "v2-ci-stat__num";
    num.textContent = row.words;
    cell.append(head, pics, num);
    grid.appendChild(cell);
  }
  return grid;
}

export interface CardInfoOpts {
  /** Runs after anything changed (level, gold, deck). */
  onChange?: () => void;
}

/** Open the card info sheet for `id`. */
export function openCardInfo(ctx: AppCtx, id: CardId, opts: CardInfoOpts = {}): void {
  const { tr } = ctx;
  const content = document.createElement("div");
  content.className = "v2-cardinfo";
  let swapping = false;
  /** The level-up moment playing on the sheet, if any (S35). */
  let moment: LevelUpMoment | null = null;

  const changed = (): void => {
    refreshTopBars(ctx);
    opts.onChange?.();
    render();
  };

  async function upgrade(): Promise<void> {
    const p = cardProgress(ctx, id);
    if (!p.owned || p.gold === null) return;
    if (p.gold >= CONFIRM_GOLD) {
      const ok = await ask({
        title: tr("Upgrade this card?", "ترقية هذه البطاقة؟"),
        body: tr(
          `Spend ${fmtNum(p.gold)} gold and ${fmtNum(p.need ?? 0)} shards to raise ${cardDisplayName(id)} to level ${fmtNum(p.level + 1)}.`,
          `أنفق ${fmtNum(p.gold)} ذهب و${countAr(p.need ?? 0, "shard", "acc")} لرفع ${cardDisplayName(id)} إلى المستوى ${fmtNum(p.level + 1)}.`,
        ),
        okLabel: tr("Upgrade", "ترقية"),
        cancelLabel: tr("Not now", "ليس الآن"),
      });
      if (!ok) return;
    }
    const { meta } = ctx;
    const res = tryUpgradeCard({ ...meta.profile, deck: meta.playerDeck, levels: meta.cardLevels }, id);
    if (!res.ok) {
      toast(tr("Not enough gold or shards yet", "لا يكفي الذهب أو الشظايا بعد"), "danger");
      return;
    }
    meta.profile = res.profile;
    meta.cardLevels = meta.profile.levels;
    ctx.persistProfile();
    const level = meta.cardLevels[id] ?? p.level + 1;
    // The upgrade's own rising chime (rewards keep the coin chime).
    sfx(ctx, "levelUp");
    toast(tr(`${cardDisplayName(id)} is now level ${fmtNum(level)}!`, `${cardDisplayName(id)} الآن في المستوى ${fmtNum(level)}!`), "success");
    changed();
    // The moment plays on the sheet as it now stands, at the new level.
    moment?.stop();
    moment = playLevelUp(content, {
      level,
      grown: grownStats(cardStatsAtLevel(id, p.level), cardStatsAtLevel(id, level)),
      calm: reducedMotion(),
      tr,
    });
  }

  async function craft(missing: number): Promise<void> {
    const price = missing * shardGoldPrice(getCard(id).rarity);
    if (price >= CONFIRM_GOLD) {
      const ok = await ask({
        title: tr("Craft shards?", "صنع الشظايا؟"),
        body: tr(`Spend ${fmtNum(price)} gold on ${fmtNum(missing)} shards.`, `أنفق ${fmtNum(price)} ذهب على ${countAr(missing, "shard", "acc")}.`),
        okLabel: tr("Craft", "اصنع"),
        cancelLabel: tr("Not now", "ليس الآن"),
      });
      if (!ok) return;
    }
    const { meta } = ctx;
    const left = spendGold(meta.profile.gold, price);
    if (left === null) return;
    meta.profile = { ...meta.profile, gold: left, shards: addShards(meta.profile.shards, id, missing) };
    ctx.persistProfile();
    sfx(ctx, "claim");
    changed();
  }

  function useCard(swapOut: CardId | null): void {
    const { meta } = ctx;
    const deck = meta.playerDeck.slice();
    if (deck.includes(id)) return;
    if (swapOut === null) {
      if (deck.length >= 8) return;
      deck.push(id);
    } else {
      const i = deck.indexOf(swapOut);
      if (i < 0) return;
      deck[i] = id;
    }
    meta.playerDeck = deck;
    meta.profile = { ...meta.profile, deck };
    ctx.persistProfile();
    swapping = false;
    toast(tr(`${cardDisplayName(id)} joined your deck`, `انضمت ${cardDisplayName(id)} إلى تشكيلتك`), "success");
    changed();
  }

  function render(): void {
    moment?.stop();
    moment = null;
    content.innerHTML = "";
    const card = getCard(id);
    const p = cardProgress(ctx, id);
    const where = unlockArena(id);

    // ---- Head: portrait, name, rarity, level, shards
    const head = document.createElement("div");
    head.className = "v2-ci-head";
    const art = document.createElement("div");
    art.className = `v2-ci-art rarity-${card.rarity}` + (p.owned ? "" : " is-locked");
    art.appendChild(cardTileCanvas(id));
    art.appendChild(rarityPips(card.rarity));
    const cost = document.createElement("span");
    cost.className = "v2-cost";
    cost.textContent = fmtNum(card.cost);
    cost.setAttribute("aria-label", sparks(card.cost));
    art.appendChild(cost);
    head.appendChild(art);

    const meta = document.createElement("div");
    meta.className = "v2-ci-meta";
    const tags = document.createElement("div");
    tags.className = "v2-ci-tags";
    const rb = badge(rarityLabel(ctx, card.rarity));
    rb.classList.add(`v2-rarity`, `v2-rarity--${card.rarity}`);
    tags.appendChild(rb);
    const kind = card.kind === "spell" ? tr("Spell", "حيلة") : card.kind === "building" ? tr("Building", "مبنى") : tr("Troop", "وحدة");
    tags.appendChild(badge(kind));
    meta.appendChild(tags);
    // What the rarity means: special, never stronger (rarityPips.ts).
    const rl = document.createElement("p");
    rl.className = "v2-ci-rarity-line";
    rl.dir = "auto";
    rl.textContent = tr(...RARITY_LINE[card.rarity]);
    meta.appendChild(rl);
    const lvl = document.createElement("div");
    lvl.className = "v2-ci-level";
    lvl.textContent = p.owned ? tr(`Level ${fmtNum(p.level)}`, `المستوى ${fmtNum(p.level)}`) : tr("Not found yet", "لم تُعثر عليها بعد");
    meta.appendChild(lvl);
    if (p.owned) {
      meta.appendChild(
        p.need === null
          ? progressBar({ value: 1, max: 1, label: tr("Max level", "أعلى مستوى") })
          : progressBar({
              value: p.shards,
              max: p.need,
              label: tr(`${fmtNum(p.shards)} / ${fmtNum(p.need)} shards`, `${fmtNum(p.shards)} / ${fmtNum(p.need)} شظايا`),
            }),
      );
    }
    head.appendChild(meta);
    content.appendChild(head);

    // ---- What the card does, in kid words, before any numbers
    const blurb = cardBlurb(id);
    if (blurb) {
      const what = document.createElement("div");
      what.className = "v2-ci-blurb";
      const line = document.createElement("p");
      line.dir = "auto";
      line.textContent = tr(blurb.en, blurb.ar);
      // Read-aloud (S53): the card's name (the sheet's title) and what it does, from a speaker at the line's end.
      const say = speakerButton({
        id: `card.${id}`,
        read: () => [sheetRef.el.querySelector<HTMLElement>(".ui-sheet__title"), line],
      });
      if (say) {
        const row = document.createElement("div");
        row.className = "ra-line";
        row.append(line, say);
        what.appendChild(row);
      } else what.appendChild(line);
      // Good vs / Watch out: small card pictures, the same row the battle's
      // long-press bubble shows. Tapping one opens that card.
      const openRef = (ref: CardId): void => {
        sfx(ctx, "uiTap");
        sheetRef.close();
        openCardInfo(ctx, ref, opts);
      };
      const refs = (label: string, ids: CardId[], cls: string): void => {
        const row = cardRefRow({
          label,
          ids,
          cls: `v2-ci-refs ${cls}`,
          canvas: (ref) => makeCardCanvas(ref, { style: "tile", size: 64, pips: true }),
          onTap: openRef,
          tapLabel: (name) => tr(`${name}: open card`, `${name}: افتح البطاقة`),
        });
        if (row) what.appendChild(row);
      };
      refs(tr("Good vs", "قوية ضد"), blurb.good, "is-good");
      refs(tr("Watch out", "احذر من"), blurb.watch, "is-watch");
      content.appendChild(what);
    }

    // ---- Stats as pictures: a bar against cards of the same kind, the
    // exact number small underneath, and what the next level adds.
    const now = cardStatsAtLevel(id, p.level);
    const next = p.owned && p.need !== null ? cardStatsAtLevel(id, p.level + 1) : null;
    // Mirror has no numbers of its own: picture lines say what it does.
    const how = howItWorks(id, tr);
    content.appendChild(how ? howBlock(how) : statGrid(ctx, id, now, next));
    if (now.count > 1) {
      const count = document.createElement("p");
      count.className = "v2-ci-count";
      count.innerHTML = icon("users");
      const t = document.createElement("span");
      t.textContent = tr(`${fmtNum(now.count)} in each card`, `${fmtNum(now.count)} في كل بطاقة`);
      count.appendChild(t);
      content.appendChild(count);
    }

    // Traits (flies, splash, summons...) from the battle tooltip lines.
    const traits = cardInfoTraits(cardStatLines(id));
    if (traits.length) {
      const t = document.createElement("p");
      t.className = "v2-ci-traits";
      t.textContent = traits.join(" · ");
      content.appendChild(t);
    }

    const found = document.createElement("p");
    found.className = "v2-ci-found";
    found.innerHTML = icon("trophy");
    const fs = document.createElement("span");
    fs.textContent =
      id === "champion"
        ? tr("Made in the Champion Studio", "صُنعت في ورشة البطل")
        : tr(`Found from ${arenaLabel(ctx, where.index)}: ${where.name}`, `تظهر من ${arenaLabel(ctx, where.index)}: ${where.ar}`);
    found.appendChild(fs);
    content.appendChild(found);

    // ---- Actions
    const actions = document.createElement("div");
    actions.className = "v2-ci-actions";
    if (p.owned && p.gold !== null && p.need !== null) {
      const up = button({
        variant: "cta",
        size: "lg",
        icon: "upgrade",
        label: tr(`Upgrade (${fmtNum(p.gold)} gold)`, `ترقية (${fmtNum(p.gold)} ذهب)`),
        onClick: () => void upgrade(),
      });
      up.classList.add("v2-ci-upgrade");
      up.disabled = !p.canUpgrade;
      actions.appendChild(up);
      const missing = Math.max(0, p.need - p.shards);
      if (missing > 0) {
        const price = missing * shardGoldPrice(card.rarity);
        const hint = document.createElement("p");
        hint.className = "v2-ci-hint";
        // One shard, or more: "1 more shard ... craft it", "3 more shards ... craft them".
        const one = missing === 1;
        hint.textContent = tr(
          `${fmtNum(missing)} more ${one ? "shard" : "shards"} needed. Open gifts, or craft ${one ? "it" : "them"} with gold.`,
          `ما زالت تنقصك ${countAr(missing, "shard")}. افتح الهدايا أو اصنعها بالذهب.`,
        );
        actions.appendChild(hint);
        const c = button({
          variant: "secondary",
          icon: "hammer",
          label: tr(`Craft ${fmtNum(missing)} ${one ? "shard" : "shards"} (${fmtNum(price)} gold)`, `اصنع ${countAr(missing, "shard", "acc")} (${fmtNum(price)} ذهب)`),
          onClick: () => void craft(missing),
        });
        c.disabled = ctx.meta.profile.gold < price;
        actions.appendChild(c);
      } else if (!p.canUpgrade) {
        const hint = document.createElement("p");
        hint.className = "v2-ci-hint";
        hint.textContent = tr(
          `You need ${fmtNum(p.gold - ctx.meta.profile.gold)} more gold.`,
          `تحتاج ${fmtNum(p.gold - ctx.meta.profile.gold)} ذهب إضافي.`,
        );
        actions.appendChild(hint);
      }
    }
    if (p.owned) {
      const deck = ctx.meta.playerDeck;
      if (deck.includes(id)) {
        const inDeck = document.createElement("p");
        inDeck.className = "v2-ci-indeck";
        inDeck.innerHTML = icon("check");
        const s = document.createElement("span");
        s.textContent = tr("In your battle deck", "ضمن تشكيلتك");
        inDeck.appendChild(s);
        actions.appendChild(inDeck);
      } else if (deck.length < 8) {
        actions.appendChild(button({ variant: "primary", icon: "cards", label: tr("Add to deck", "أضف إلى التشكيلة"), onClick: () => useCard(null) }));
      } else if (!swapping) {
        actions.appendChild(
          button({
            variant: "primary",
            icon: "cards",
            label: tr("Use in deck", "استخدمها في التشكيلة"),
            onClick: () => {
              swapping = true;
              render();
            },
          }),
        );
      } else {
        const pickHead = document.createElement("p");
        pickHead.className = "v2-ci-hint";
        pickHead.textContent = tr("Tap the card to swap out:", "اضغط البطاقة التي ستخرج:");
        actions.appendChild(pickHead);
        const grid = document.createElement("div");
        grid.className = "v2-ci-swap";
        for (const other of deck) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = `v2-tile rarity-${getCard(other).rarity}`;
          b.setAttribute("aria-label", tr(`Swap out ${cardDisplayName(other)}`, `أخرج ${cardDisplayName(other)}`));
          const art = document.createElement("div");
          art.className = "v2-tile-art";
          art.appendChild(cardTileCanvas(other));
          art.appendChild(rarityPips(getCard(other).rarity));
          b.append(art, tileName(other));
          b.addEventListener("click", () => useCard(other));
          grid.appendChild(b);
        }
        actions.appendChild(grid);
        actions.appendChild(button({ variant: "ghost", label: tr("Cancel", "إلغاء"), onClick: () => ((swapping = false), render()) }));
      }
    }
    // A card with its own trial battle (the newer cards): try it any time,
    // even before it unlocks. A new player meets these cards here, as
    // normal unlocks, instead of on a sheet on their first day.
    const trial = trialFor(id);
    if (trial) {
      const tryIt = button({
        variant: p.owned ? "secondary" : "cta",
        icon: "play",
        label: tr("Try it", "جرّبها"),
        ariaLabel: tr(`Try the ${cardDisplayName(id)} in its own battle`, `جرّب ${cardDisplayName(id)} في معركتها`),
        onClick: () => {
          sheetRef.close();
          ctx.closeDeckPicker();
          ctx.startChallenge(trial);
        },
      });
      tryIt.classList.add("v2-ci-try");
      actions.appendChild(tryIt);
    }
    if (id === "champion") {
      actions.appendChild(
        button({
          variant: "secondary",
          icon: "hammer",
          label: tr("Edit in the Studio", "عدّل في الورشة"),
          onClick: () => {
            sheetRef.close();
            ctx.openStudio();
          },
        }),
      );
    }
    if (actions.children.length > 0) content.appendChild(actions);
  }

  render();
  const sheetRef = openSheet({ title: cardDisplayName(id), content, className: "v2-cardinfo-sheet" });
}
