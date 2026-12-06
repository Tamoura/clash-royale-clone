/**
 * Rewards wiring: plugs the reward loop into the app through the hook bus
 * and the UI slots, so no shared screen is edited.
 *
 * - matchStart: apply tower flair, add unlocked emotes to the tray.
 * - matchEnd: Crown Pass crowns, Draft runs and road news (settleExtras),
 *   shown on the result screen through registerResultExtra. A finished
 *   Draft run puts a big gift on the shelf.
 * - Season rollover (checkSeason): archive the pass, queue the season
 *   payout with every Crown Pass tier earned but not claimed (S33).
 * - Home slots: battle-top (the rewards inbox), trail (the Trophy Trail
 *   button, first on the Trail tab), events (the Crown Pass track, its one
 *   place), profile (season history).
 *
 * Storage key owned here: 'cr-clone-draft-run' (the inbox's is in inbox.ts).
 */
import type { AppCtx } from "../app/ctx";
import { emit, on, type MatchEndPayload, type MatchStartPayload } from "../app/hooks";
import { registerHomeSlot, registerResultExtra } from "../app/slots";
import type { BattleState } from "../game/battle";
import { setTowerFlair } from "../render3d/scene3d";
import { ARABIC } from "../render3d/theme";
import { cardDisplayName } from "../render/cardNames";
import { button, toast } from "../ui/components";
import { emoteSvg } from "../ui/emoteArt";
import { giftCount, giftName, leftLine } from "../ui/giftLook";
import { fmtNum, nounAfterAr } from "../ui/i18n";
import { icon } from "../ui/icons";
import { passFraction } from "../ui/passText";
import { reducedMotion } from "../ui/prefs";
import { buzz, rewardSound } from "../ui/screens/rewardFeel";
import { earnGiftNow, grantGold } from "../ui/screens/chests";
import { flairLabel, flairTier, passTrack, seasonHistory, seasonName } from "../ui/screens/pass";
// The road screen loads on first use (src/app/pieces.ts); the arena pictures it
// brought into the start first still come in here, so the start runs as before.
import "../ui/arenaArt";
import { roadButton, roadReached } from "../ui/screens/roadTile";
import { onSeasonRollover } from "./achievements";
import { addShards } from "./collection";
import { INBOX_KEY, loadInbox, pushInbox, takeInbox, type InboxItem } from "./inbox";
import { readJson, writeJson } from "./kv";
import {
  loadPass,
  passProgress,
  savePass,
  seasonPayout,
  towerFlairUnlocked,
  unlockNextEmote,
  unlockTowerFlair,
  unlockedPassEmotes,
} from "./pass";
import { loadProfile } from "./progress";
import { loadRoad } from "./road";
import { clearOwed, decideOwed, type SeasonLeft } from "./seasonGifts";
import { DRAFT_RUN_WINS, settleExtras, type SettleExtras } from "./settleExtras";

// ---- Rewards inbox: payouts that wait on the Home screen ---------------------------
// The inbox itself lives in meta/inbox.ts (the tab bar counts it too).

export { INBOX_KEY, loadInbox, pushInbox, takeInbox, type InboxItem };
export const DRAFT_RUN_KEY = "cr-clone-draft-run";

function loadDraftWins(): number {
  const n = readJson<number>(DRAFT_RUN_KEY, 0);
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/** Turn the pass's owed tiers into leftovers (gifts on the shelf now) and hand them to `keep`, then forget them. */
function settleOwed(keep: (left: SeasonLeft) => void): void {
  const pass = loadPass(currentSeasonKey());
  if (!pass.owed?.length) return;
  let p;
  try {
    p = loadProfile(localStorage);
  } catch {
    return; // no storage: nothing was rolled either
  }
  const left = decideOwed(pass, { trophies: p.trophies, owned: p.owned, deck: p.deck });
  if (!left) return;
  keep(left);
  clearOwed(pass);
}

/** The season key the pass is checked against (set at boot by registerRewards). */
let seasonKeyNow = "";
function currentSeasonKey(): string {
  return seasonKeyNow;
}

// ---- Season rollover --------------------------------------------------------------
// Registered at import, so it is in place before main.ts runs checkSeason at boot.

onSeasonRollover(({ ended, nextKey }) => {
  seasonKeyNow = nextKey;
  loadPass(nextKey); // archives the ended month's pass; its unclaimed tiers move to `owed`
  const item: InboxItem = { id: `season-${ended.key}`, kind: "season", key: ended.key, best: ended.best, gold: seasonPayout(ended.best) };
  let pushed = false;
  settleOwed((left) => {
    pushInbox({ ...item, left });
    pushed = true;
  });
  if (!pushed) pushInbox(item);
});

// ---- Match settlement -----------------------------------------------------------------

const settled = new WeakMap<BattleState, SettleExtras>();

/** Settle the reward extras of one finished match (idempotent per battle). */
function settle(ctx: AppCtx, s: MatchEndPayload): SettleExtras {
  const hit = settled.get(s.battle);
  if (hit) return hit;
  const res = settleExtras(s, {
    pass: loadPass(ctx.meta.season.key),
    roadClaimed: loadRoad().claimed,
    reached: roadReached(ctx),
    draftWins: loadDraftWins(),
  });
  if (res.passCrownsAdded > 0) savePass(res.pass);
  writeJson(DRAFT_RUN_KEY, res.draftWins);
  if (res.draftReward) earnGiftNow(ctx, "big", "draft");
  settled.set(s.battle, res);
  return res;
}

function line(iconName: Parameters<typeof icon>[0], text: string, cls = ""): HTMLElement {
  const row = document.createElement("div");
  row.className = `rw-result__line ${cls}`.trim();
  row.innerHTML = icon(iconName);
  const span = document.createElement("span");
  span.textContent = text;
  row.appendChild(span);
  return row;
}

/** The result-screen lines: pass crowns, a waiting road reward, the Draft run. */
function resultLines(ctx: AppCtx, s: MatchEndPayload): HTMLElement | null {
  const { tr } = ctx;
  const res = settle(ctx, s);
  const box = document.createElement("div");
  box.className = "rw-result";
  if (ARABIC) box.dir = "rtl";
  if (res.passCrownsAdded > 0) {
    const n = res.passCrownsAdded;
    const p = passProgress(res.pass);
    const row = line("crown-filled", tr(`+${n} Crown Pass`, `+${fmtNum(n)} ${n === 1 ? "تاج" : "تيجان"} في تذكرة التاج`), "rw-result__line--pass");
    const bar = document.createElement("span");
    bar.className = "rw-minibar";
    const fill = document.createElement("i");
    fill.style.width = `${Math.round((p.into / p.need) * 100)}%`;
    bar.appendChild(fill);
    row.appendChild(bar);
    const tag = document.createElement("b");
    tag.className = "rw-result__tag";
    tag.textContent = res.passTierUp
      ? tr(`Tier ${p.tier}!`, `المستوى ${fmtNum(p.tier)}!`)
      : passFraction(p.into, p.need, ARABIC); // "٢ من ١٠" in Golden Age: no slash next to the dot-like zero
    row.appendChild(tag);
    box.appendChild(row);
  }
  if (res.roadNowClaimable.length > 0) {
    box.appendChild(line("trophy", tr("Trail reward ready", "مكافأة السلّم جاهزة"), "rw-result__line--road"));
  }
  if (res.draftReward) {
    box.appendChild(
      line(
        "gift",
        tr(`Draft run complete! A ${giftName("big", tr)} is on your shelf`, `اكتملت سلسلة الانتقاء! ${giftName("big", tr)} على رفّك`),
        "rw-result__line--draft",
      ),
    );
  } else if (s.kind === "draft" && !s.online && !s.replay && res.draftWins > 0) {
    box.appendChild(
      line("cards", tr(`Draft run: ${fmtNum(res.draftWins)}/${fmtNum(DRAFT_RUN_WINS)} wins`, `سلسلة الانتقاء: ${fmtNum(res.draftWins)}/${fmtNum(DRAFT_RUN_WINS)} انتصارات`)),
    );
  }
  return box.childElementCount > 0 ? box : null;
}

/**
 * Until the staged result screen (which appends resultExtras itself, on
 * #overlay.v2) lands, show the lines on the current result overlay.
 */
function legacyResult(ctx: AppCtx, s: MatchEndPayload): void {
  const overlay = document.getElementById("overlay");
  if (!overlay || overlay.classList.contains("v2")) return;
  overlay.querySelector(".rw-result")?.remove();
  const el = resultLines(ctx, s);
  if (!el) return;
  el.classList.add("rw-result--legacy");
  const again = overlay.querySelector(".again");
  if (again) overlay.insertBefore(el, again);
  else overlay.appendChild(el);
}

// ---- In-battle unlocks ----------------------------------------------------------------

function applyFlair(ctx: AppCtx): void {
  setTowerFlair(flairTier(ctx.meta.profile.trophies, towerFlairUnlocked()));
}

/** Add the Crown Pass emotes to the emote tray (solo only: online emotes are synced). */
function syncEmoteTray(ctx: AppCtx, s: MatchStartPayload): void {
  const bar = document.getElementById("emotes");
  const tray = bar?.querySelector<HTMLElement>(".emote-tray");
  if (!bar || !tray) return;
  tray.querySelectorAll(".rw-emote").forEach((b) => b.remove());
  if (s.online || s.replay) return;
  for (const e of unlockedPassEmotes()) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rw-emote";
    b.dataset.emote = e.id;
    // Drawn in the game's own style (ui/emoteArt.ts), the same on every tablet.
    b.innerHTML = emoteSvg(e.art, ARABIC);
    b.setAttribute("aria-label", ctx.tr(...e.name));
    b.addEventListener("click", () => {
      ctx.scene.showEmote(s.mySide, e.art);
      ctx.sound.emotePop(e.art);
      bar.classList.remove("open");
      bar.querySelector(".emote-toggle")?.setAttribute("aria-expanded", "false");
      emit("input", { kind: "emote" });
    });
    tray.appendChild(b);
  }
}

// ---- Home slots ---------------------------------------------------------------------

function slotBox(cls: string): HTMLElement {
  const box = document.createElement("div");
  box.className = `rw-home ${cls}` + (reducedMotion() ? " is-calm" : "");
  if (ARABIC) box.dir = "rtl";
  return box;
}

/** The leftovers as chips: gifts, shards by card, flair, emotes (the gold is on the Collect button). */
function leftChips(ctx: AppCtx, left: SeasonLeft): HTMLElement {
  const { tr } = ctx;
  const row = document.createElement("span");
  row.className = "rw-inside rw-inbox__left";
  const chip = (ic: Parameters<typeof icon>[0], text: string): void => {
    const c = document.createElement("span");
    c.className = "rw-inside__chip";
    c.innerHTML = icon(ic);
    const b = document.createElement("b");
    b.textContent = text;
    c.appendChild(b);
    row.appendChild(c);
  };
  if (left.giftIds.length > 0) chip("gift", giftCount(left.giftIds.length, tr));
  for (const s of left.shards) chip("cards", `+${fmtNum(s.n)} ${cardDisplayName(s.card)}`);
  if (left.flair > 0) chip("crown", flairLabel(left.flair, tr));
  if (left.emotes > 0) chip("heart", left.emotes === 1 ? tr("New emote", "تعبير جديد") : tr(`${fmtNum(left.emotes)} new emotes`, `${fmtNum(left.emotes)} تعابير جديدة`));
  return row;
}

/** Pay the leftovers that are not on the shelf already: gold, shards, flair, emotes. */
function payLeft(ctx: AppCtx, left: SeasonLeft, extraGold: number): void {
  const { meta } = ctx;
  grantGold(ctx, extraGold + left.gold);
  if (left.shards.length > 0) {
    let shards = meta.profile.shards;
    for (const s of left.shards) shards = addShards(shards, s.card, s.n);
    meta.profile = { ...meta.profile, shards };
    ctx.persistProfile();
  }
  if (left.flair > 0) {
    const tier = unlockTowerFlair(left.flair);
    setTowerFlair(flairTier(meta.profile.trophies, tier));
  }
  for (let i = 0; i < left.emotes; i++) unlockNextEmote();
}

/**
 * A waiting payout on the Battle tab: the season reward and the pass tiers
 * it left. Its parts carry their own classes (title, sub, more, left, cta)
 * so the compact card (styles/rewards.css) can lay them out in rows.
 */
export function inboxCard(ctx: AppCtx, item: InboxItem, refresh: () => void): HTMLElement {
  const { tr } = ctx;
  const card = document.createElement("div");
  card.className = `rw-inbox rw-inbox--${item.kind}`;
  const art = document.createElement("div");
  art.className = "rw-inbox__art";
  art.innerHTML = icon(item.kind === "season" ? "trophy" : "crown-filled");
  const text = document.createElement("div");
  text.className = "rw-inbox__text";
  const title = document.createElement("b");
  title.className = "rw-inbox__title";
  const sub = document.createElement("span");
  sub.className = "rw-inbox__sub";
  text.append(title, sub);
  const left = item.left;
  const seasonGold = item.kind === "season" ? item.gold : 0;
  if (item.kind === "season") {
    title.textContent = tr("Season over!", "انتهى الموسم!");
    sub.textContent = tr(
      `${seasonName(item.key)}: best ${fmtNum(item.best)} trophies`,
      `${seasonName(item.key)}: أفضل ${fmtNum(item.best)} ${nounAfterAr(item.best, "trophy")}`,
    );
  } else {
    title.textContent = tr("Crown Pass rewards", "مكافآت تذكرة التاج");
    sub.textContent = item.left.months.map(seasonName).join(tr(", ", "، "));
  }
  if (left && left.tiers > 0) {
    const more = document.createElement("span");
    more.className = "rw-inbox__more";
    more.textContent = leftLine(left.tiers, tr, item.kind === "season");
    text.append(more, leftChips(ctx, left));
  }
  const total = seasonGold + (left?.gold ?? 0);
  const cta = button({
    variant: "cta",
    icon: total > 0 ? "coin" : undefined,
    label: total > 0 ? `+${fmtNum(total)}` : tr("Collect", "استلم"),
    ariaLabel: tr(`Collect ${fmtNum(total)} gold`, `استلم ${fmtNum(total)} ذهب`),
    onClick: () => {
      // Pay first, then take it off the inbox: a reward is never lost half way.
      const still = loadInbox().find((i) => i.id === item.id);
      if (!still) return;
      cta.disabled = true;
      if (still.left) payLeft(ctx, still.left, still.kind === "season" ? still.gold : 0);
      else if (still.kind === "season") grantGold(ctx, still.gold);
      takeInbox(item.id);
      rewardSound(ctx).claim?.();
      buzz("claim");
      const gifts = still.left?.giftIds.length ?? 0;
      toast(
        gifts > 0
          ? tr(`+${fmtNum(total)} gold. ${giftCount(gifts, tr)} on your shelf!`, `+${fmtNum(total)} ذهب. ${giftCount(gifts, tr)} على رفّك!`)
          : tr(`Season reward: +${fmtNum(total)} gold`, `مكافأة الموسم: +${fmtNum(total)} ذهب`),
        "success",
      );
      refresh();
    },
  });
  cta.classList.add("rw-inbox__cta");
  card.append(art, text, cta);
  return card;
}

let registered = false;

/** Register the reward loop's hooks and slots (once, after AppCtx exists). */
export function registerRewards(ctx: AppCtx): void {
  if (registered) return;
  registered = true;
  const { meta } = ctx;

  seasonKeyNow = meta.season.key;
  // An old save's pass from an earlier month that rolled over without a
  // month change here: its unclaimed tiers still wait, so pay them too.
  settleOwed((left) => pushInbox({ id: `pass-${left.months.join("-")}`, kind: "pass", left }));
  applyFlair(ctx);

  on("matchStart", (s) => {
    applyFlair(ctx);
    syncEmoteTray(ctx, s);
    document.querySelector("#overlay .rw-result")?.remove();
  });
  on("matchEnd", (s) => {
    settle(ctx, s);
    legacyResult(ctx, s);
  });
  on("screen", (s) => {
    if (s.id === "home") applyFlair(ctx);
  });
  registerResultExtra((s) => resultLines(ctx, s));

  const refresh = (): void => ctx.openHome();

  registerHomeSlot("battle-top", (host) => {
    const items = loadInbox();
    if (items.length === 0) return;
    const box = slotBox("rw-home--battle");
    for (const item of items) box.appendChild(inboxCard(ctx, item, refresh));
    host.appendChild(box);
  });
  registerHomeSlot("trail", (host) => {
    const box = slotBox("rw-home--trail");
    box.appendChild(roadButton(ctx));
    host.appendChild(box);
  });
  registerHomeSlot("events", (host) => {
    const box = slotBox("rw-home--events");
    box.appendChild(passTrack(ctx, refresh));
    host.appendChild(box);
  });
  registerHomeSlot("profile", (host) => {
    const box = slotBox("rw-home--profile");
    box.appendChild(seasonHistory(ctx));
    host.appendChild(box);
  });
}
