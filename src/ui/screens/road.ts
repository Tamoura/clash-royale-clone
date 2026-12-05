/**
 * Trophy Trail: a vertical road from Kite Workshop (bottom) to the summit
 * (top), split by arena gates named in both editions. Reached nodes pulse
 * until claimed; a marker shows where the player stands. Opened from the
 * button at the top of the Trail tab (the 'trail' home slot).
 */
import "../styles/rewards.css";
import type { AppCtx } from "../../app/ctx";
import { ARENAS } from "../../meta/arenas";
import { claim, claimable, loadRoad, nextRoadNode, saveRoad } from "../../meta/road";
import { nodeGold, roadSections, type RoadNode } from "../../meta/roadRewards";
import { ARABIC } from "../../render3d/theme";
import { arenaPicture } from "../arenaArt";
import { button, rewardBursts, screenHeader, toast, walletChips } from "../components";
import { giftArt, giftName, sizeOfChest } from "../giftLook";
import { countAr, fmtNum } from "../i18n";
import { icon } from "../icons";
import { reducedMotion } from "../prefs";
import { buzz, rewardSound } from "./chestReveal";
import { earnAndOpen, grantGold } from "./chests";

/** Highest trophies ever reached: road nodes stay reached through season resets. */
export function roadReached(ctx: AppCtx): number {
  const { meta } = ctx;
  return Math.max(meta.profile.trophies, meta.achievements.counters.bestTrophies, meta.season.best);
}

/** Road nodes waiting to be claimed right now. */
export function roadClaimable(ctx: AppCtx): RoadNode[] {
  return claimable(roadReached(ctx), loadRoad().claimed);
}

/**
 * Claim one node: pay its gold (bursting from `from`, the Claim button,
 * into the wallet), then open its gift if it has one.
 */
export async function claimRoadNode(ctx: AppCtx, at: number, from?: Element | DOMRect): Promise<boolean> {
  const { tr } = ctx;
  const res = claim(loadRoad(), at, roadReached(ctx));
  if (!res) return false;
  // Save the claim first: a reload mid-reveal can never pay it twice.
  saveRoad(res.state);
  const n = res.node;
  const gold = nodeGold(n);
  grantGold(ctx, gold);
  rewardSound(ctx).claim?.();
  buzz("claim");
  if (gold > 0) toast(`+${fmtNum(gold)} ${tr("gold", "ذهب")}`, "success");
  if (from) await rewardBursts(from, gold, { gold: ctx.meta.profile.gold });
  if (n.chest) await earnAndOpen(ctx, sizeOfChest(n.chest), "trail", tr("Trophy Trail", "سلّم الكؤوس"));
  return true;
}

function arenaNumber(id: string): number {
  return ARENAS.findIndex((a) => a.id === id);
}

/** Reward chips for one node (its gift, its gold). */
export function nodeRewards(ctx: AppCtx, n: RoadNode): HTMLElement {
  const { tr } = ctx;
  const box = document.createElement("span");
  box.className = "rw-node__rewards";
  if (n.chest) {
    const c = document.createElement("span");
    c.className = "rw-reward rw-reward--chest";
    c.appendChild(giftArt(sizeOfChest(n.chest), "rw-gift--tiny"));
    c.title = giftName(sizeOfChest(n.chest), tr);
    box.appendChild(c);
  }
  const gold = nodeGold(n);
  if (gold > 0) {
    const g = document.createElement("span");
    g.className = "rw-reward";
    g.innerHTML = `${icon("coin")}<b>${fmtNum(gold)}</b>`;
    box.appendChild(g);
  }
  const parts = [
    n.chest ? giftName(sizeOfChest(n.chest), tr) : "",
    gold > 0 ? `${fmtNum(gold)} ${tr("gold", "ذهب")}` : "",
  ].filter(Boolean);
  box.setAttribute("aria-label", parts.join(", "));
  return box;
}

// ---- Home entry -------------------------------------------------------------------

/** How many Trail rewards wait, as the hub card says it: "3 rewards!" / "٣ مكافآت!". */
export function readyLine(ready: number, tr: AppCtx["tr"]): string {
  return tr(ready === 1 ? "1 reward!" : `${fmtNum(ready)} rewards!`, `${countAr(ready, "reward")}!`);
}

/** The Trail tab's button into the road: next node, or how many rewards wait. */
export function roadButton(ctx: AppCtx): HTMLElement {
  const { tr } = ctx;
  const ready = roadClaimable(ctx).length;
  const next = nextRoadNode(ctx.meta.profile.trophies);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "rw-hubcard rw-hubcard--road" + (ready > 0 ? " is-ready" : "");
  const art = document.createElement("span");
  art.className = "rw-hubcard__art";
  art.innerHTML = icon("trophy");
  const title = document.createElement("b");
  title.textContent = tr("Trophy Trail", "سلّم الكؤوس");
  const sub = document.createElement("span");
  sub.className = "rw-hubcard__sub";
  sub.textContent =
    ready > 0
      ? readyLine(ready, tr)
      : next
        ? `${tr("Next", "التالي")} ${fmtNum(next.at)}`
        : tr("Trail complete", "اكتمل السلّم");
  btn.append(art, title, sub);
  if (ready > 0) {
    // One small dot, never a number (S20): the line under the title says how many.
    const dot = document.createElement("span");
    dot.className = "rw-dot";
    dot.setAttribute("aria-hidden", "true");
    btn.appendChild(dot);
  }
  btn.setAttribute("aria-label", `${tr("Trophy Trail", "سلّم الكؤوس")}: ${sub.textContent}`);
  btn.addEventListener("click", () => openRoad(ctx));
  return btn;
}

// ---- The road screen -----------------------------------------------------------------

export function openRoad(ctx: AppCtx): void {
  buildRoad(ctx, true);
  ctx.showPicker("road");
}

function buildRoad(ctx: AppCtx, scrollToMarker: boolean): void {
  const { pickerRoot, tr, meta } = ctx;
  const keepScroll = pickerRoot.scrollTop;
  pickerRoot.innerHTML = "";
  const screen = document.createElement("div");
  screen.className = "rw-screen rw-road-screen" + (reducedMotion() ? " is-calm" : "");
  if (ARABIC) screen.dir = "rtl";
  pickerRoot.appendChild(screen);

  const trophies = meta.profile.trophies;
  const reached = roadReached(ctx);
  const road = loadRoad();
  const claimedSet = new Set(road.claimed);
  const waiting = claimable(reached, road.claimed);

  // The wallet claims fly into (trophies stand on the "You" marker below).
  screen.appendChild(
    screenHeader({
      title: tr("Trophy Trail", "سلّم الكؤوس"),
      onBack: () => ctx.openHome(),
      backLabel: tr("Back", "رجوع"),
      trailing: walletChips(meta.profile.gold),
    }),
  );

  const intro = document.createElement("p");
  intro.className = "rw-note";
  const next = nextRoadNode(trophies);
  intro.textContent =
    waiting.length > 0
      ? tr(
          `${fmtNum(waiting.length)} reward${waiting.length === 1 ? "" : "s"} waiting. Tap Claim!`,
          `${countAr(waiting.length, "reward")} بانتظارك. اضغط استلم!`,
        )
      : next
        ? tr(`Win battles to reach ${fmtNum(next.at)} trophies for the next reward.`, `انتصر لتبلغ ${countAr(next.at, "trophy", "acc")} وتنال المكافأة التالية.`)
        : tr("You reached the end of the trail. Legend!", "بلغت قمة السلّم. أسطورة!");
  screen.appendChild(intro);

  const list = document.createElement("ol");
  list.className = "rw-road";
  list.setAttribute("aria-label", tr("Trophy Trail rewards", "مكافآت سلّم الكؤوس"));
  screen.appendChild(list);
  const calm = reducedMotion();

  let marker: HTMLElement | null = null;
  const addMarker = (): void => {
    if (marker) return;
    marker = document.createElement("li");
    marker.className = "rw-road__you";
    marker.innerHTML = `<span class="rw-road__youpin">${icon("profile")}</span><span>${tr("You", "أنت")} · ${icon("trophy")} ${fmtNum(trophies)}</span>`;
    list.appendChild(marker);
  };

  // Highest first: the road climbs up the screen.
  const sections = roadSections().slice().reverse();
  for (const sec of sections) {
    const nodes = sec.nodes.slice().reverse();
    for (const n of nodes) {
      if (!marker && trophies >= n.at) addMarker();
      const li = document.createElement("li");
      const done = claimedSet.has(n.at);
      const isReady = !done && n.at <= reached;
      li.className = "rw-node" + (done ? " is-claimed" : isReady ? " is-ready" : " is-locked") + (n.gate ? " is-gate" : "");
      if (calm) li.classList.add("is-calm");
      const dot = document.createElement("span");
      dot.className = "rw-node__dot";
      dot.innerHTML = done ? icon("check") : isReady ? icon("star") : icon("lock");
      const at = document.createElement("span");
      at.className = "rw-node__at";
      at.innerHTML = `${icon("trophy")}<b>${fmtNum(n.at)}</b>`;
      li.append(dot, at, nodeRewards(ctx, n));
      if (isReady) {
        const b = button({
          variant: "cta",
          label: tr("Claim", "استلم"),
          onClick: () => {
            b.disabled = true;
            void claimRoadNode(ctx, n.at, b).then(() => buildRoad(ctx, false));
          },
        });
        b.classList.add("rw-node__claim");
        li.appendChild(b);
      } else if (done) {
        const tag = document.createElement("span");
        tag.className = "rw-node__state";
        tag.textContent = tr("Claimed", "مُستلَمة");
        li.appendChild(tag);
      }
      list.appendChild(li);
    }
    // The arena's gate banner sits below its nodes (you climb into it).
    const gate = document.createElement("li");
    gate.className = "rw-gate" + (reached >= sec.arena.trophies ? " is-open" : "");
    const num = arenaNumber(sec.arena.id);
    // Each arena's picture (S06): its own place, drawn (the name is the text under it).
    gate.innerHTML =
      arenaPicture(sec.arena.id, ARABIC) +
      `<span class="rw-gate__num">${num === 0 ? tr("Start", "البداية") : `${tr("Arena", "الساحة")} ${fmtNum(num)}`}</span>` +
      `<b class="rw-gate__name"></b>` +
      `<span class="rw-gate__at">${icon("trophy")} ${fmtNum(sec.arena.trophies)}</span>`;
    gate.querySelector(".rw-gate__name")!.textContent = tr(sec.arena.name, sec.arena.ar);
    // Standing between this gate and the section's first node.
    if (!marker && trophies >= sec.arena.trophies) addMarker();
    list.appendChild(gate);
  }
  addMarker();

  // Land on the lowest waiting reward (else the marker), or keep the
  // place after a claim.
  requestAnimationFrame(() => {
    if (!scrollToMarker) {
      pickerRoot.scrollTop = keepScroll;
      return;
    }
    const ready = list.querySelectorAll<HTMLElement>(".rw-node.is-ready");
    const lowestReady = ready.length > 0 ? ready[ready.length - 1] : null;
    (lowestReady ?? marker)?.scrollIntoView({ block: "center", behavior: "auto" });
  });
}
