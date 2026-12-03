/**
 * Party modes (S40): one always-open sheet, from its tile on the Events
 * tab, that lists every fun mode at once (Triple, Mega, Mirror, Crazy,
 * Draft) and the Mixed-up deck. There is no "this month", no rotation, no
 * reward track and no clock: a party battle pays what that battle pays
 * from Battle setup (match/party.ts), and Battle setup keeps its modes.
 *
 * A mode not open yet is not shown (the calm first Home: no padlocked
 * rows); one line at the foot names the next one and its goal.
 */
import type { AppCtx } from "../../app/ctx";
import type { CardId } from "../../game/cards";
import { PARTY_IDS, mixedDeck, partyFeature, partyGameMode, type PartyId } from "../../match/party";
import { isOwnedDeck, ownedSet } from "../../meta/progress";
import { FEATURE_LABEL, type Feature } from "../../meta/unlocks";
import { button } from "../components";
import { fmtNum } from "../i18n";
import { icon, type IconName } from "../icons";
import { deckCard, fitDeckArt } from "./draft";
import { unlockGoal } from "./battleSetup";
import { isFeatureNew, isUnlocked, markFeaturesSeen, mountSubscreen, newBadge, openSheet, sfx } from "./frame";
import { keepFitted } from "./tileFit";
import "../styles/party.css";

/** Each party mode's picture, name and one short line: [English, Arabic]. */
export const PARTY_TEXT: Readonly<Record<PartyId, { icon: IconName; name: [string, string]; line: [string, string] }>> = {
  triple: {
    icon: "elixir",
    name: [FEATURE_LABEL.triple[0], FEATURE_LABEL.triple[1]],
    line: ["Sparks fill three times as fast.", "الشرارات تمتلئ أسرع بثلاث مرات."],
  },
  mega: {
    icon: "bolt",
    name: [FEATURE_LABEL.mega[0], FEATURE_LABEL.mega[1]],
    line: ["Sparks fill seven times as fast!", "الشرارات تمتلئ أسرع بسبع مرات!"],
  },
  mirror: {
    icon: "users",
    name: [FEATURE_LABEL.mirror[0], FEATURE_LABEL.mirror[1]],
    line: ["Both sides get the same deck.", "الطرفان بالتشكيلة نفسها."],
  },
  crazy: {
    icon: "shuffle",
    name: [FEATURE_LABEL.crazy[0], FEATURE_LABEL.crazy[1]],
    line: ["Every card acts in a new way!", "كل بطاقة تتصرف بطريقة جديدة!"],
  },
  draft: {
    icon: "cards",
    name: [FEATURE_LABEL.draft[0], FEATURE_LABEL.draft[1]],
    line: ["Pick a deck card by card", "اختر تشكيلتك بطاقة بطاقة"],
  },
  mixed: {
    icon: "mixed",
    name: ["Mixed-up deck", "تشكيلة مخلوطة"],
    line: ["Eight cards you know, all mixed up.", "ثماني بطاقات تعرفها، مخلوطة معًا."],
  },
};

/** The party modes open now, in list order. */
export function openPartyIds(ctx: AppCtx): PartyId[] {
  return PARTY_IDS.filter((id) => {
    const f = partyFeature(id);
    return !f || isUnlocked(ctx, f);
  });
}

/** The party modes' unlocks that are open now (their NEW badges). */
function openPartyFeatures(ctx: AppCtx): Feature[] {
  return openPartyIds(ctx)
    .map(partyFeature)
    .filter((f): f is Feature => f !== null);
}

/** A party mode opened since it was last looked at: the tile wears NEW. */
export function partyIsNew(ctx: AppCtx): boolean {
  return openPartyFeatures(ctx).some((f) => isFeatureNew(ctx, f));
}

/** The next party mode still to open, or null when every one is open. */
export function nextPartyMode(ctx: AppCtx): PartyId | null {
  return PARTY_IDS.find((id) => {
    const f = partyFeature(id);
    return f !== null && !isUnlocked(ctx, f);
  }) ?? null;
}

/**
 * Start a party mode. Triple, Mega, Mirror and Crazy start a battle at
 * once with the saved deck (Mirror deals both sides one new deck); Draft
 * opens its picks; the Mixed-up deck shows its eight cards first.
 */
export function startPartyMode(ctx: AppCtx, id: PartyId, seed: number = Date.now()): void {
  const f = partyFeature(id);
  if (f && !isUnlocked(ctx, f)) return; // never a mode that is not open
  if (id === "draft") {
    ctx.openDraft();
    return;
  }
  if (id === "mixed") {
    openMixedDeck(ctx, mixedDeck(ctx.meta.profile.owned, seed));
    return;
  }
  const mode = partyGameMode(id);
  if (!mode) return;
  // The saved deck plays (Mirror deals its own): one that cannot be played
  // opens the deck editor, as the Battle button does.
  if (!mode.mirror && !isOwnedDeck(ctx.meta.playerDeck, ownedSet(ctx.meta.profile.owned))) {
    ctx.openDeckPicker({ mode: "battle" });
    return;
  }
  ctx.closeDeckPicker();
  ctx.startParty({ mode, deck: null });
}

/** The Party modes sheet. */
export function openPartyModes(ctx: AppCtx): void {
  const { tr } = ctx;
  const content = document.createElement("div");
  content.className = "v2-party";
  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = tr("Pick one for your next battle.", "اختر واحدًا لمعركتك القادمة.");
  content.appendChild(hint);

  let close = (): void => undefined;
  const list = document.createElement("div");
  list.className = "v2-party-list";
  for (const id of openPartyIds(ctx)) {
    const t = PARTY_TEXT[id];
    const row = document.createElement("button");
    row.type = "button";
    row.className = `v2-link-row v2-party-row v2-party-row--${id}`;
    row.dataset.party = id;
    const pic = document.createElement("span");
    pic.className = "v2-party-pic";
    pic.innerHTML = icon(t.icon);
    const text = document.createElement("span");
    text.className = "v2-link-text";
    const big = document.createElement("b");
    big.textContent = tr(...t.name);
    const small = document.createElement("small");
    small.textContent = tr(...t.line);
    text.append(big, small);
    row.append(pic, text);
    const f = partyFeature(id);
    if (f && isFeatureNew(ctx, f)) row.appendChild(newBadge(ctx));
    row.insertAdjacentHTML("beforeend", icon("play", "v2-party-go"));
    row.addEventListener("click", () => {
      sfx(ctx, "uiTap");
      close();
      startPartyMode(ctx, id);
    });
    list.appendChild(row);
  }
  content.appendChild(list);

  // The next one on the road, in words, instead of a padlocked row.
  const next = nextPartyMode(ctx);
  const nf = next ? partyFeature(next) : null;
  if (next && nf) {
    const line = document.createElement("p");
    line.className = "v2-party-next";
    line.innerHTML = icon("flag");
    const words = document.createElement("span");
    const [goal, goalAr] = unlockGoal(nf, fmtNum);
    const [name, nameAr] = PARTY_TEXT[next].name;
    words.textContent = tr(`Next: ${name}. ${goal}.`, `التالي: ${nameAr}. ${goalAr}.`);
    line.appendChild(words);
    content.appendChild(line);
  }

  const s = openSheet({ title: tr("Party modes", "أنماط المرح"), content, className: "v2-party-sheet" });
  close = s.close;
  // Looking at the list clears the NEW badges (next time).
  markFeaturesSeen(ctx, openPartyFeatures(ctx));
}

/**
 * The Mixed-up deck: the eight cards as big pictures and one Go! that
 * starts the battle once (as the draft's "Your deck" does).
 */
export function openMixedDeck(ctx: AppCtx, deck: readonly CardId[]): void {
  const { tr } = ctx;
  const cards = [...deck];
  let started = false;
  const go = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("Go!", "هيا!"),
    ariaLabel: tr("Go! Battle with this deck", "هيا! قاتل بهذه التشكيلة"),
    onClick: () => {
      if (started) return; // one battle per tap, however fast the taps
      const mode = partyGameMode("mixed");
      if (!mode) return;
      started = true;
      ctx.closeDeckPicker();
      ctx.startParty({ mode, deck: cards });
    },
  });
  go.classList.add("v2-draft-go");
  const footer = document.createElement("div");
  footer.appendChild(go);
  let grid: HTMLElement | null = null;
  mountSubscreen(ctx, {
    id: "party",
    // Short enough for a 320 px phone's header in both editions.
    title: tr("Mixed-up deck", "تشكيلة مخلوطة"),
    footer,
    build: (body) => {
      const s = document.createElement("section");
      s.className = "v2-section v2-draft-deck v2-mixed-deck";
      const hint = document.createElement("p");
      hint.className = "v2-hint";
      hint.textContent = tr("Cards you know, all mixed up.", "بطاقات تعرفها، مخلوطة معًا.");
      s.appendChild(hint);
      const g = document.createElement("div");
      g.className = "v2-grid v2-draft-deck__grid";
      for (const id of cards) g.appendChild(deckCard(ctx, id));
      s.appendChild(g);
      body.appendChild(s);
      grid = g;
    },
  });
  const shown = grid as HTMLElement | null;
  if (shown) keepFitted([shown], () => fitDeckArt(shown, footer));
}
