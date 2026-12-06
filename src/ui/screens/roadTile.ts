/**
 * The Trophy Trail (S20) on the Trail tab: the card into the road (the next
 * node, or how many rewards wait) and what it counts. The road screen
 * itself (./road.ts) loads on first use (src/app/pieces.ts).
 */
import type { AppCtx } from "../../app/ctx";
import { roadPiece } from "../../app/pieces";
import { claimable, loadRoad, nextRoadNode } from "../../meta/road";
import type { RoadNode } from "../../meta/roadRewards";
import { countAr, fmtNum } from "../i18n";
import { icon } from "../icons";
import { lazyCall } from "../pieceWait";

/** The road screen (it loads on first use). */
const openRoad = lazyCall(roadPiece, (m) => m.openRoad);

/** Highest trophies ever reached: road nodes stay reached through season resets. */
export function roadReached(ctx: AppCtx): number {
  const { meta } = ctx;
  return Math.max(meta.profile.trophies, meta.achievements.counters.bestTrophies, meta.season.best);
}

/** Road nodes waiting to be claimed right now. */
export function roadClaimable(ctx: AppCtx): RoadNode[] {
  return claimable(roadReached(ctx), loadRoad().claimed);
}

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
