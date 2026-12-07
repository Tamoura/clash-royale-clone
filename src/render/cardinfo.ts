import { levelMultiplier } from "../game/battle";
import { getCard, SPEED_TILES_PER_SEC, type CardId, type Rarity, type Speed } from "../game/cards";
import { ARABIC } from "../render3d/theme";
import { formatNum } from "../ui/i18n";
import { cardDisplayName } from "./cardNames";
import { agreeWith } from "./cardGender";

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** English/Arabic string pair — the Arabic edition shows Arabic tooltips. */
const tr = (en: string, ar: string): string => (ARABIC ? ar : en);
/**
 * A number for the Arabic line: Arabic-Indic digits, like the clock and the
 * costs (fmtNum). English lines keep their plain digits.
 */
const ar = (n: number): string => formatNum(n, true);
/** A number for the English line, grouped like every other English number ("3,400 HP"). */
const en = (n: number): string => formatNum(n, false);

const RARITY_AR: Record<Rarity, string> = {
  common: "شائع",
  rare: "نادر",
  epic: "ملحمي",
  legendary: "أسطوري",
};

const SPEED_AR: Record<string, string> = {
  slow: "بطيء",
  medium: "متوسط",
  fast: "سريع",
};

/** "Legendary" / "أسطوري": the rarity word in the battle tooltip and the card sheet. */
export function rarityWord(rarity: Rarity, arabic = ARABIC): string {
  return arabic ? RARITY_AR[rarity] ?? rarity : cap(rarity);
}
const rarityLabel = (rarity: Rarity): string => rarityWord(rarity);

/** English plural of a card name ("Skeletons" stays, "Pebble Golem" gains an s). */
/** Little machines a card builds and winds up (round 11): "winds up" / «تصنع», never "summons". */
const MADE_NOT_SUMMONED: ReadonlySet<CardId> = new Set<CardId>(["wind-up-beetle"]);

function plural(name: string): string {
  return name.endsWith("s") ? name : `${name}s`;
}

/** Short tooltip lines describing what a card is and does. */
export function cardStatLines(id: CardId): string[] {
  const card = getCard(id);
  const lines: string[] = [];
  if (card.id === "mirror") {
    lines.push(`${tr("Spell", "حيلة")} · ${rarityLabel(card.rarity)}`);
    lines.push(
      tr(
        "Replays the last card you played, for its cost +1",
        `تعيد لعب آخر بطاقة لعبتها مقابل كلفتها +${ar(1)}`,
      ),
    );
    return lines;
  }
  if (card.kind === "spell") {
    lines.push(`${tr("Spell", "حيلة")} · ${rarityLabel(card.rarity)}`);
    const bits: string[] = [];
    if (card.damage > 0) bits.push(tr(`${en(card.damage)} damage`, `${ar(card.damage)} ضرر`));
    if (card.stunSeconds > 0) {
      bits.push(tr(`${card.stunSeconds}s stun`, `صعق ${ar(card.stunSeconds)}\u00a0ث`));
    }
    if (card.rageSeconds > 0) {
      bits.push(
        tr(`${card.rageSeconds}s boost: faster troops`, `تسريع الوحدات ${ar(card.rageSeconds)}\u00a0ث`),
      );
    }
    if (card.heal > 0) bits.push(tr(`heals ${en(card.heal)}`, `يشفي ${ar(card.heal)}`));
    if (card.pull > 0) bits.push(tr("drags enemies to its center", "يسحب الأعداء إلى مركزها"));
    if (card.spawnUnit) {
      bits.push(
        tr(`unloads ${plural(cardDisplayName(card.spawnUnit))}`, `يطلق ${cardDisplayName(card.spawnUnit)}`),
      );
    }
    bits.push(tr(`radius ${card.radius}`, `نصف قطر ${ar(card.radius)}`));
    lines.push(bits.join(" · "));
    // Its own line, so the card sheet (which shows lines past the second)
    // tells kids the Comet takes a moment to fall.
    if ((card.landDelay ?? 0) > 0) {
      lines.push(tr(`Lands after ${card.landDelay}\u00a0s`, `يسقط بعد ${ar(card.landDelay ?? 0)}\u00a0ث`));
    }
    return lines;
  }
  const u = card.unit;
  const kind = card.kind === "building" ? tr("Building", "مبنى") : tr("Troop", "وحدة");
  const count = card.kind === "troop" && card.count > 1 ? ` ×${tr(String(card.count), ar(card.count))}` : "";
  lines.push(`${kind}${count} · ${rarityLabel(card.rarity)}`);
  lines.push(
    u.damage > 0
      ? tr(`${en(u.maxHp)} HP · ${en(u.damage)} damage`, `${ar(u.maxHp)} صحة · ${ar(u.damage)} ضرر`)
      : tr(`${en(u.maxHp)} HP`, `${ar(u.maxHp)} صحة`),
  );
  const traits: string[] = [];
  if (card.kind === "troop") {
    traits.push(
      ARABIC ? `سرعة ${SPEED_AR[u.speed] ?? u.speed}` : `${cap(u.speed)} speed`,
    );
  }
  if (u.attackRange > 1) traits.push(tr(`range ${u.attackRange}`, `مدى ${ar(u.attackRange)}`));
  if (u.flying) traits.push(tr("flies", "يطير"));
  if (u.targetsAir) traits.push(tr("hits air", "يضرب الجو"));
  if (u.targetsBuildingsOnly) traits.push(tr("targets buildings", "يستهدف المباني"));
  // Plain words for area damage (S26): the target and everyone around it.
  if (u.splashRadius > 0) traits.push(tr("hits a whole group", "يضرب مجموعة كاملة"));
  if (u.pierce) traits.push(tr("pierces", "يخترق"));
  // Round 11: a slowing hit (the Lamp Keeper's beam, the Ice Wizard's chill)
  // and an air hunter's extra-hard hit on flyers, in plain words.
  if (u.slowOnHit > 0) traits.push(tr("slows", "يُبطئ"));
  if ((u.airDamageFactor ?? 1) > 1) {
    const k = u.airDamageFactor ?? 1;
    traits.push(tr(`${k}x damage to flyers`, `ضرر ×${ar(k)} على الطائرين`));
  }
  if (u.recoil > 0) traits.push(tr("recoil kick", "ارتداد"));
  if (u.chargeDistance > 0) traits.push(tr("charges (2x)", `شحنة (×${ar(2)})`));
  if (u.jumpsRiver) traits.push(tr("jumps the river", "يقفز النهر"));
  if (card.kind === "troop" && card.deployAnywhere) traits.push(tr("Digs to any spot", "يحفر إلى أي مكان"));
  if (u.towerDamageFactor !== 1) {
    const pct = Math.round(u.towerDamageFactor * 100);
    traits.push(tr(`${pct}% damage to towers`, `${ar(pct)}٪ ضرر للأبراج`));
  }
  if (traits.length) lines.push(traits.join(" · "));
  const powers: string[] = [];
  if (u.spawnUnitId) {
    // Round 11 review: a machine she builds is made, never summoned (the
    // engineer is science and craft), and the verb agrees with the card's
    // Golden name (المهندسة is a woman: «تصنع»; قارعة الطبول: «تستدعي»).
    const made = MADE_NOT_SUMMONED.has(u.spawnUnitId);
    const name = cardDisplayName(u.spawnUnitId);
    const verb = agreeWith(id, made ? ["يصنع", "تصنع", "يصنعون", "تصنع"] : ["يستدعي", "تستدعي", "يستدعون", "تستدعي"]) ?? (made ? "يصنع" : "يستدعي");
    powers.push(tr(made ? `winds up ${plural(name)}` : `summons ${plural(name)}`, `${verb} ${name}`));
  }
  if (u.deathDamage > 0) powers.push(tr("bursts when it falls", "انفجار عند السقوط"));
  if (u.deathSpawnId && u.deathSpawnCount > 0) {
    const n = u.deathSpawnCount;
    const name = cardDisplayName(u.deathSpawnId);
    powers.push(
      card.kind === "building"
        ? tr(`Releases ${n} ${plural(name)} when it falls`, `يطلق ${ar(n)} من ${name} عند سقوطه`)
        : tr(`Splits into ${n} ${plural(name)}`, `ينقسم إلى ${ar(n)} من ${name}`),
    );
  }
  if (u.elixirInterval > 0) {
    powers.push(
      tr(`+1 spark / ${u.elixirInterval}s`, `+${ar(1)} شرارة كل ${ar(u.elixirInterval)}\u00a0ث`),
    );
  }
  if (card.kind === "building") {
    powers.push(tr(`${card.lifetime}s lifetime`, `يدوم ${ar(card.lifetime)}\u00a0ث`));
  }
  if (powers.length) lines.push(powers.join(" · "));
  return lines;
}

// ---- Stats at a card level (card info sheet) ------------------------------

/** Who a card's attacks can hit. */
export type CardTargets = "ground" | "air-ground" | "buildings" | "area";

/**
 * A card's combat numbers at one level, with the same +10%-per-level
 * multiplier the sim applies (levelMultiplier). Values are unrounded so
 * they match the sim exactly; the UI rounds for display. null = the stat
 * does not apply to this card (a spell has no HP, a collector no DPS).
 */
export interface CardLevelStats {
  kind: "troop" | "building" | "spell";
  level: number;
  /** HP per unit (troops and buildings). */
  hp: number | null;
  /** Damage per hit (troops, buildings) or per cast (spells). */
  damage: number | null;
  /** Damage per second per unit. */
  dps: number | null;
  /** Seconds between hits. */
  hitSpeed: number | null;
  /** Attack range in tiles (troops/buildings) or the spell radius. */
  range: number | null;
  /** Move speed (troops only). */
  speed: Speed | null;
  /** Tiles per second for that speed. */
  tilesPerSec: number | null;
  targets: CardTargets;
  /** Units per deploy (1 for buildings and spells). */
  count: number;
}

/** Pure: the stats for card `id` at `level` (1 = base). */
export function cardStatsAtLevel(id: CardId, level: number): CardLevelStats {
  const card = getCard(id);
  const lvl = Math.max(1, Math.floor(level));
  const mult = levelMultiplier({ [id]: lvl }, id);
  if (card.kind === "spell") {
    return {
      kind: "spell",
      level: lvl,
      hp: null,
      damage: card.damage > 0 ? card.damage * mult : null,
      dps: null,
      hitSpeed: null,
      range: card.radius,
      speed: null,
      tilesPerSec: null,
      targets: "area",
      count: 1,
    };
  }
  const u = card.unit;
  const damage = u.damage > 0 ? u.damage * mult : null;
  return {
    kind: card.kind,
    level: lvl,
    hp: u.maxHp * mult,
    damage,
    dps: damage !== null && u.hitSpeed > 0 ? damage / u.hitSpeed : null,
    hitSpeed: damage !== null ? u.hitSpeed : null,
    range: damage !== null ? u.attackRange : null,
    speed: card.kind === "troop" ? u.speed : null,
    tilesPerSec: card.kind === "troop" ? SPEED_TILES_PER_SEC[u.speed] : null,
    targets: u.targetsBuildingsOnly ? "buildings" : u.targetsAir ? "air-ground" : "ground",
    count: card.kind === "troop" ? card.count : 1,
  };
}
