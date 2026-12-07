/**
 * Battle Setup: everything about the next bot match except the deck —
 * difficulty, game mode, tower troop and King's ability — in one bottom
 * sheet, opened from the chip row under the Battle button. Choices are
 * saved the moment they are made (the same keys main.ts loads at boot),
 * so the one-tap Battle button always plays the saved setup.
 *
 * Options gated by unlocks.ts show a lock with the arena that opens them,
 * by name and trophies ("Pebble Lighthouse · 100"), never a bare "Arena N".
 */
import { onlineAllowed } from "../../app/grownUps";
import type { AppCtx } from "../../app/ctx";
import { ABILITIES, ABILITY_IDS, saveAbility, type AbilityId } from "../../game/abilities";
import { TOWER_TROOP_IDS, saveTowerTroop, type TowerTroopId } from "../../game/towers";
import { towerTroopBlurb, towerTroopName } from "../../render/towerTroopText";
import * as Difficulty from "../../match/difficulty";
import { GAME_MODES, MODE_KEY, type GameMode } from "../../match/modes";
import { ARENAS, type ArenaDef } from "../../meta/arenas";
import { isOwnedDeck, ownedSet } from "../../meta/progress";
import { EARLY_GATE, FEATURE_LABEL, featureArena, modeFeature, nextUnlock, type Feature } from "../../meta/unlocks";
import { fmtNum } from "../i18n";
import { helperSetupGroup } from "../helperSetup";
import { button, segmented, toast, type SegmentOption } from "../components";
import { icon, type IconName } from "../icons";
import {
  isFeatureNew,
  isUnlocked,
  markFeaturesSeen,
  newBadge,
  openSheet,
  sfx,
  unlockFacts,
} from "./frame";

const { DIFFICULTIES, DIFF_AR, DIFF_BLURB, DIFF_KEY, DIFF_NAMES } = Difficulty;

// ---- Labels -------------------------------------------------------------------------

/** Known difficulty keys in gentlest-to-toughest order (unknown keys follow). */
const DIFF_ORDER = ["auto", "practice", "rookie", "easy", "normal", "hard"];

/**
 * Each level's name and line, by how it feels (Warm-up, Friendly, Steady,
 * Fair, Tough; match/difficulty.ts DIFF_NAMES), never by age or "easy".
 */
const DIFF_TEXT: Record<string, { en: string; ar: string; blurbEn: string; blurbAr: string }> = Object.fromEntries(
  Object.entries(DIFF_NAMES).map(([k, [en, ar]]) => {
    const [blurbEn, blurbAr] = DIFF_BLURB[k] ?? ["", ""];
    return [k, { en, ar, blurbEn, blurbAr }];
  }),
);

/**
 * Short mode names and icons (the stock names carry emoji we do not show).
 * The default mode is "Normal" everywhere, as in Play a friend: "Classic"
 * is also an edition's name, and on a Golden Age Home it read as if the
 * edition had changed. Its id stays "classic" (the saved choice).
 */
const MODE_TEXT: Record<string, { en: string; ar: string; icon: IconName }> = {
  classic: { en: "Normal", ar: "عادي", icon: "sword" },
  triple: { en: "Triple", ar: "ثلاثي", icon: "elixir" },
  mega: { en: "Mega", ar: "هائل", icon: "bolt" },
  mirror: { en: "Mirror", ar: "مرآة", icon: "users" },
  crazy: { en: "Crazy", ar: "جنون", icon: "shuffle" },
  finale: { en: "Big Finish", ar: "الختام الكبير", icon: "hourglass" },
  sandbox: { en: "Sandbox", ar: "تجربة", icon: "wrench" },
};
const TOWER_ICON: Record<TowerTroopId, IconName> = { princess: "arrow", cannoneer: "burst", duchess: "sword" };
const ABILITY_ICON: Record<AbilityId, IconName> = { rally: "flag", restore: "heart", salvo: "bomb" };

// ---- Lock captions ----------------------------------------------------------------

/** The arena whose trophies open a feature. */
export function lockArena(f: Feature): ArenaDef {
  return ARENAS[Math.min(ARENAS.length - 1, Math.max(0, featureArena(f)))];
}

/** The lock caption in words: [English, Arabic], e.g. "Pebble Lighthouse · 100". */
export function lockCaption(f: Feature, num: (n: number) => string = String): [string, string] {
  const a = lockArena(f);
  return [`${a.name} · ${num(a.trophies)}`, `${a.ar} · ${num(a.trophies)}`];
}

/**
 * A lock pill naming the arena that opens `f` and its trophies:
 * lock icon, "Pebble Lighthouse", "·", trophy icon, "100". The parts are
 * separate spans so a narrow option can stack them on two lines.
 */
export function arenaLockBadge(ctx: AppCtx, f: Feature): HTMLElement {
  const a = lockArena(f);
  const b = document.createElement("span");
  b.className = "v2-lock v2-lock--arena";
  const [en, ar] = lockCaption(f, fmtNum);
  b.title = ctx.tr(en, ar);
  b.setAttribute(
    "aria-label",
    ctx.tr(`Unlocks at ${a.name}, ${fmtNum(a.trophies)} trophies`, `يُفتح في ${a.ar} عند ${fmtNum(a.trophies)} كأس`),
  );
  const name = document.createElement("span");
  name.className = "v2-lock__arena";
  name.innerHTML = icon("lock");
  const label = document.createElement("span");
  label.textContent = ctx.tr(a.name, a.ar);
  name.appendChild(label);
  const dot = document.createElement("span");
  dot.className = "v2-lock__dot";
  dot.textContent = "·";
  dot.setAttribute("aria-hidden", "true");
  const cups = document.createElement("span");
  cups.className = "v2-lock__trophies";
  cups.innerHTML = icon("trophy");
  const n = document.createElement("span");
  n.textContent = fmtNum(a.trophies);
  cups.appendChild(n);
  b.append(name, dot, cups);
  return b;
}

// ---- More on the road ---------------------------------------------------------------

/** A picture for each feature on the "More on the road" strip. */
const FEATURE_ICON: Record<Feature, IconName> = {
  sandbox: "wrench",
  challenges: "puzzle",
  towerTroops: "tower",
  abilities: "crown",
  triple: "elixir",
  mirror: "users",
  mega: "bolt",
  crazy: "shuffle",
  draft: "cards",
};

/** The goal that opens `f`, in short words: [English, Arabic]. */
export function unlockGoal(f: Feature, num: (n: number) => string = String): [string, string] {
  const gate = EARLY_GATE[f];
  if (gate === "tutorial") return ["Finish your first battle", "أنهِ معركتك الأولى"];
  if (gate === "trophyWin") return ["Win a trophy battle", "انتصر في معركة كؤوس"];
  const a = lockArena(f);
  return [`Reach ${a.name} · ${num(a.trophies)}`, `ابلغ ${a.ar} · ${num(a.trophies)}`];
}

/**
 * "More on the road": one strip with only the next thing to unlock and
 * its goal (a padlock, its picture, its name, and the goal in words). It
 * stands in for every padlocked row; a tap says the goal in a sentence.
 * null once everything is open.
 */
export function roadStrip(ctx: AppCtx): HTMLButtonElement | null {
  const { tr } = ctx;
  const f = nextUnlock(unlockFacts(ctx));
  if (!f) return null;
  const [name, nameAr] = FEATURE_LABEL[f];
  const [goal, goalAr] = unlockGoal(f, fmtNum);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "v2-road-strip";
  b.dataset.feature = f;
  const head = document.createElement("span");
  head.className = "v2-road-strip__head";
  head.innerHTML = icon("flag");
  const h = document.createElement("span");
  h.textContent = tr("More on the road", "المزيد في رحلتك");
  head.appendChild(h);
  const row = document.createElement("span");
  row.className = "v2-road-strip__next";
  row.innerHTML = `<span class="v2-road-strip__pic">${icon(FEATURE_ICON[f])}${icon("lock", "v2-road-strip__lock")}</span>`;
  const text = document.createElement("span");
  text.className = "v2-road-strip__text";
  const n = document.createElement("b");
  n.textContent = tr(name, nameAr);
  const g = document.createElement("small");
  g.textContent = tr(goal, goalAr);
  text.append(n, g);
  row.appendChild(text);
  b.append(head, row);
  const said = tr(`${name}: ${goal}.`, `${nameAr}: ${goalAr}.`);
  b.setAttribute("aria-label", tr(`More on the road. Next: ${said}`, `المزيد في رحلتك. التالي: ${said}`));
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    toast(said, "accent");
  });
  return b;
}

const noEmoji = (s: string): string =>
  s.replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, "").replace(/\s{2,}/g, " ").trim();

/** Difficulty keys on offer, read from DIFFICULTIES at call time. */
export function difficultyKeys(current: string): string[] {
  const keys = Object.keys(DIFFICULTIES);
  // 'auto' is a pseudo-option where the difficulty module supports it.
  const supportsAuto = typeof (Difficulty as unknown as Record<string, unknown>).autoTier === "function";
  if ((supportsAuto || current === "auto") && !keys.includes("auto")) keys.push("auto");
  if (current && !keys.includes(current)) keys.push(current);
  const rank = (k: string): number => {
    const i = DIFF_ORDER.indexOf(k);
    return i < 0 ? DIFF_ORDER.length : i;
  };
  return keys.sort((a, b) => rank(a) - rank(b));
}

export function difficultyLabel(ctx: AppCtx, key: string): string {
  const t = DIFF_TEXT[key];
  if (t) return ctx.tr(t.en, t.ar);
  return ctx.tr(key[0].toUpperCase() + key.slice(1), DIFF_AR[key] ?? key);
}

export function modeLabel(ctx: AppCtx, m: GameMode): string {
  const t = MODE_TEXT[m.id];
  return t ? ctx.tr(t.en, t.ar) : ctx.tr(noEmoji(m.name), noEmoji(m.nameAr));
}

const modeIcon = (m: GameMode): IconName => MODE_TEXT[m.id]?.icon ?? "sword";

/** Features this sheet can unlock (for the NEW dot on the chip row). */
const SETUP_FEATURES: Feature[] = ["sandbox", "triple", "mirror", "mega", "crazy", "towerTroops", "abilities"];

// ---- Unlock enforcement ----------------------------------------------------------

/**
 * Snap saved choices that are still locked back to the defaults (Normal,
 * Princess, Royal Rally), so a one-tap battle never plays a locked setup.
 */
export function enforceUnlocks(ctx: AppCtx): void {
  const { meta } = ctx;
  const mf = modeFeature(meta.gameMode.id);
  if (mf && !isUnlocked(ctx, mf)) {
    meta.gameMode = GAME_MODES[0];
    store(MODE_KEY, meta.gameMode.id);
  }
  if (!isUnlocked(ctx, "towerTroops") && meta.towerTroop !== TOWER_TROOP_IDS[0]) {
    meta.towerTroop = TOWER_TROOP_IDS[0];
    saveTowerTroop(meta.towerTroop);
  }
  if (!isUnlocked(ctx, "abilities") && meta.abilityChoice !== ABILITY_IDS[0]) {
    meta.abilityChoice = ABILITY_IDS[0];
    saveAbility(meta.abilityChoice);
  }
}

/**
 * One tap: the saved deck and setup straight into a bot match (the Home
 * Battle button and Battle setup's Start). A deck that cannot be played
 * (a card was deleted) opens the deck editor instead.
 */
export function startSetupBattle(ctx: AppCtx): void {
  const { meta } = ctx;
  if (!isOwnedDeck(meta.playerDeck, ownedSet(meta.profile.owned))) {
    ctx.openDeckPicker({ mode: "battle" });
    return;
  }
  enforceUnlocks(ctx);
  sfx(ctx, "uiTap");
  ctx.closeDeckPicker();
  ctx.startLadder();
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage blocked: the choice lasts for this session
  }
}

// ---- Chip row ---------------------------------------------------------------------

/** The setup summary under the Battle button; tapping it opens the sheet. */
export function setupChipRow(ctx: AppCtx, onChange: () => void): HTMLButtonElement {
  const { meta, tr } = ctx;
  const row = document.createElement("button");
  row.type = "button";
  row.className = "v2-setup-row";
  row.setAttribute("aria-label", tr("Battle setup: opponent, mode and loadout", "إعداد المعركة: الخصم والنمط والتجهيز"));
  const chip = (ic: IconName, text: string, kind = ""): string =>
    `<span class="v2-setup-chip"${kind ? ` data-chip="${kind}"` : ""}>${icon(ic)}<span>${escapeHtml(text)}</span></span>`;
  let html = chip("gauge", difficultyLabel(ctx, meta.difficulty)) + chip(modeIcon(meta.gameMode), modeLabel(ctx, meta.gameMode));
  // The loadout picks say what they are ("Tower: Princess", "King: Royal
  // Rally"), never a bare picture; the row wraps to a second line instead.
  if (isUnlocked(ctx, "towerTroops")) {
    html += chip(TOWER_ICON[meta.towerTroop], towerChipLabel(ctx, meta.towerTroop), "tower");
  }
  if (isUnlocked(ctx, "abilities")) {
    html += chip(ABILITY_ICON[meta.abilityChoice], kingChipLabel(ctx, meta.abilityChoice), "king");
  }
  const fresh = SETUP_FEATURES.some((f) => isFeatureNew(ctx, f));
  row.innerHTML = `<span class="v2-setup-chips">${html}</span>`;
  const more = document.createElement("span");
  more.className = "v2-setup-more" + (fresh ? " has-new" : "");
  more.innerHTML = icon("sliders");
  // New options say NEW in words, as Party modes and Mirror Match do: a red
  // dot on Home means only "something to collect" (S20).
  if (fresh) more.appendChild(newBadge(ctx));
  row.appendChild(more);
  if (fresh) row.setAttribute("aria-description", tr("New options unlocked", "خيارات جديدة مفتوحة"));
  row.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    openBattleSetup(ctx, onChange);
  });
  return row;
}

/** The tower troop chip under the Battle button: "Tower: Princess" in the edition's own names. */
export function towerChipLabel(ctx: AppCtx, id: TowerTroopId): string {
  const name = towerTroopName(id);
  return ctx.tr(`Tower: ${name}`, `البرج: ${name}`);
}

/** The King's ability chip: "King: Royal Rally". */
export function kingChipLabel(ctx: AppCtx, id: AbilityId): string {
  const a = ABILITIES[id];
  return ctx.tr(`King: ${a.name}`, `الملك: ${a.ar}`);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

// ---- Sheet ------------------------------------------------------------------------

interface GroupOpts<T> {
  title: string;
  options: (SegmentOption<T> & { feature?: Feature | null })[];
  value: T;
  set: (v: T) => void;
  /** The whole group is locked behind this feature. */
  lockedBy?: Feature;
}

/** A titled segmented group; locked options get a lock and their arena. */
function setupGroup<T>(ctx: AppCtx, o: GroupOpts<T>): HTMLElement {
  const g = document.createElement("section");
  g.className = "v2-setup-group";
  const head = document.createElement("div");
  head.className = "v2-setup-head";
  const h = document.createElement("h3");
  h.textContent = o.title;
  head.appendChild(h);
  g.appendChild(head);

  // A locked choice is not shown at all: the "More on the road" strip
  // names the next thing to unlock instead of a row of padlocks.
  const groupLocked = o.lockedBy && !isUnlocked(ctx, o.lockedBy) ? o.lockedBy : null;
  if (groupLocked) {
    g.hidden = true;
    g.classList.add("is-locked");
  } else if (o.lockedBy && isFeatureNew(ctx, o.lockedBy)) {
    head.appendChild(newBadge(ctx));
  }

  let current = o.value;
  const seg = segmented<T>({
    options: o.options,
    value: o.value,
    ariaLabel: o.title,
    onChange: (v) => {
      const opt = o.options.find((x) => x.value === v);
      if (groupLocked || (opt?.feature && !isUnlocked(ctx, opt.feature))) {
        // Keyboard arrows can land on a locked option: refuse it.
        seg.setValue(current);
        return;
      }
      current = v;
      sfx(ctx, "uiTap");
      o.set(v);
    },
  });
  const buttons = seg.querySelectorAll<HTMLButtonElement>(".ui-seg__opt");
  o.options.forEach((opt, i) => {
    const b = buttons[i];
    if (!b) return;
    const locked = groupLocked ?? (opt.feature && !isUnlocked(ctx, opt.feature) ? opt.feature : null);
    if (locked) {
      b.disabled = true;
      b.hidden = true;
      b.classList.add("is-locked");
    } else if (opt.feature && isFeatureNew(ctx, opt.feature)) {
      b.appendChild(newBadge(ctx));
    }
  });
  g.appendChild(seg);
  return g;
}

/** Open the Battle Setup sheet. `onChange` runs after any saved change. */
export function openBattleSetup(ctx: AppCtx, onChange: () => void = () => undefined): void {
  const { meta, tr } = ctx;
  const content = document.createElement("div");
  content.className = "v2-setup";

  // Difficulty
  const diff = content.appendChild(
    setupGroup<string>(ctx, {
      title: tr("Computer opponent", "خصم الكمبيوتر"),
      options: difficultyKeys(meta.difficulty).map((k) => {
        const t = DIFF_TEXT[k];
        return { value: k, label: difficultyLabel(ctx, k), blurb: t ? tr(t.blurbEn, t.blurbAr) : undefined };
      }),
      value: meta.difficulty,
      set: (k) => {
        meta.difficulty = k;
        store(DIFF_KEY, k);
        onChange();
      },
    }),
  );
  diff.classList.add("v2-setup-group--diff");

  // The Helper and Slower pace (S55): the child's own two switches, only
  // once a grown-up allowed them for this player in the Grown-ups corner.
  const assist = helperSetupGroup(ctx);
  if (assist) content.appendChild(assist);

  // Game mode
  const modes = setupGroup<string>(ctx, {
    title: tr("Game mode", "نمط اللعب"),
    // Only the modes open now; the strip below names the next one.
    options: GAME_MODES.filter((m) => {
      const f = modeFeature(m.id);
      return !f || isUnlocked(ctx, f);
    }).map((m) => ({
      value: m.id,
      label: modeLabel(ctx, m),
      icon: modeIcon(m),
      blurb: noEmoji(tr(m.blurb, m.blurbAr)),
      feature: modeFeature(m.id),
    })),
    value: meta.gameMode.id,
    set: (id) => {
      meta.gameMode = GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[0];
      store(MODE_KEY, meta.gameMode.id);
      onChange();
    },
  });
  modes.classList.add("v2-setup-group--modes");
  content.appendChild(modes);

  // Tower troop
  content.appendChild(
    setupGroup<TowerTroopId>(ctx, {
      title: tr("Tower troop", "حامي الأبراج"),
      lockedBy: "towerTroops",
      options: TOWER_TROOP_IDS.map((id) => {
        return { value: id, label: towerTroopName(id), icon: TOWER_ICON[id], blurb: towerTroopBlurb(id) };
      }),
      value: meta.towerTroop,
      set: (id) => {
        meta.towerTroop = id;
        saveTowerTroop(id);
        onChange();
      },
    }),
  );

  // King's ability
  content.appendChild(
    setupGroup<AbilityId>(ctx, {
      title: tr("King's ability", "قدرة الملك"),
      lockedBy: "abilities",
      options: ABILITY_IDS.map((id) => {
        const d = ABILITIES[id];
        return { value: id, label: tr(d.name, d.ar), icon: ABILITY_ICON[id], blurb: tr(d.blurb, d.blurbAr) };
      }),
      value: meta.abilityChoice,
      set: (id) => {
        meta.abilityChoice = id;
        saveAbility(id);
        onChange();
      },
    }),
  );

  // The one next unlock, instead of padlocked rows.
  const strip = roadStrip(ctx);
  if (strip) content.appendChild(strip);

  // Links: deck and online
  const links = document.createElement("div");
  links.className = "v2-setup-links";
  const link = (ic: IconName, label: string, sub: string, fn: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "v2-link-row";
    const text = document.createElement("span");
    text.className = "v2-link-text";
    const big = document.createElement("b");
    big.textContent = label;
    const small = document.createElement("small");
    small.textContent = sub;
    text.append(big, small);
    b.insertAdjacentHTML("beforeend", icon(ic));
    b.appendChild(text);
    b.insertAdjacentHTML("beforeend", icon("back", "v2-chev"));
    b.addEventListener("click", fn);
    links.appendChild(b);
    return b;
  };
  let close = (): void => undefined;
  link("cards", tr("Edit deck", "تعديل التشكيلة"), tr("Choose your 8 cards", "اختر بطاقاتك الثماني"), () => {
    close();
    ctx.openDeckPicker({ mode: "battle" });
  });
  const owned = ownedSet(meta.profile.owned);
  const hasChampion = meta.playerDeck.includes("champion");
  // The friend row: only while friend games are on for this tablet (the Grown-ups corner, S51).
  if (onlineAllowed()) {
    const online = link(
      "globe",
      tr("Play online", "العب عبر الإنترنت"),
      hasChampion
        ? tr("Your Champion is for bot battles only", "بطلك لمعارك الروبوت فقط")
        : tr("Play a friend with a code", "العب مع صديق بالرمز"),
      () => {
        close();
        ctx.openLobby();
      },
    );
    online.disabled = hasChampion || !isOwnedDeck(meta.playerDeck, owned);
  }
  content.appendChild(links);

  // Start: the setup as chosen, straight into a battle (the same as the
  // Home Battle button), so a child never has to find the way back first.
  const start = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("Start", "ابدأ"),
    ariaLabel: tr("Start a battle against the computer", "ابدأ معركة ضد الكمبيوتر"),
    onClick: () => {
      close();
      startSetupBattle(ctx);
    },
  });
  start.classList.add("v2-setup-start");
  content.appendChild(start);

  const s = openSheet({ title: tr("Battle setup", "إعداد المعركة"), content, className: "v2-setup-sheet" });
  close = s.close;
  // Looking at the sheet clears its NEW badges (next time).
  markFeaturesSeen(ctx, SETUP_FEATURES);
}
