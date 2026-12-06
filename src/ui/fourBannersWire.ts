/**
 * Four Banners in play (S41): follows each run battle from its start to
 * its result, and tells the child what it meant.
 *
 * - A battle the run started (ctx.startBanners) is recorded when it ends:
 *   a win plants its banner, a loss uses a try, a draw changes nothing
 *   (meta/fourBanners.ts recordBattle). A battle left by a reload or a
 *   closed tab is never counted: the run simply waits.
 * - The results screen gets one card (app/slots.ts registerResultExtra,
 *   after the break reminder, which always comes first): our lane with the
 *   banner just planted dropping in (still, with less motion), and one or
 *   two lines (planted, the next bot, tries left, the run over or won).
 * - Play again reads "Next battle" or "Try again" and goes on with the run;
 *   once the run is won or over it reads "My banners" and opens the screen.
 *   OK (and Leave from the battle menu) goes back to the Four Banners screen.
 * - On Home, a run size that opens later (16 cards, then 32) gets one
 *   "Unlocked" toast. A child who already had the cards when this came is
 *   told by What's new instead, and sees the tile at once.
 */
import type { AppCtx, BannerBattle } from "../app/ctx";
import { on } from "../app/hooks";
import { registerResultExtra } from "../app/slots";
import type { BattleState } from "../game/battle";
import { foesFor } from "../content/bannerFoes";
import {
  loadBanners,
  pendingOpenToasts,
  recordBattle,
  runStatus,
  saveBanners,
  storedBanners,
  type BannersState,
  type BattleOutcome,
} from "../meta/fourBanners";
import { ARABIC } from "../render3d/theme";
import { lanePicture } from "./bannersArt";
import { toast } from "./components";
import { reducedMotion } from "./prefs";
// The Four Banners screen loads on first use (src/app/pieces.ts); its stylesheet
// stays here, where it always came in, so the one stylesheet is unchanged.
import "./styles/fourBanners.css";
import { RUN_NAME, allPlantedWords, bannerName, laneWords, plantedWords, startBannerBattle, triesWords } from "./screens/fourBannersTile";
import { tr } from "./i18n";

/** The run battle being started, until its matchStart. */
let pending: BannerBattle | null = null;
/** The run battle being played. */
let live: (BannerBattle & { battle: BattleState }) | null = null;

export interface BannerResult {
  battle: BattleState;
  index: number;
  outcome: BattleOutcome;
  before: BannersState;
  after: BannersState;
}
/** The last run battle that ended, for its results screen. */
let last: BannerResult | null = null;

/** main.ts calls this as a run battle starts (ctx.startBanners). */
export function noteBannerBattle(b: BannerBattle): void {
  pending = b;
}

/** The last result (tests). */
export function lastBannerResult(): BannerResult | null {
  return last;
}

function outcomeFor(winner: string, mySide: string): BattleOutcome {
  return winner === "draw" ? "draw" : winner === mySide ? "win" : "loss";
}

/** Record a finished run battle; returns what changed (also kept for the results screen). */
export function settleBannerBattle(battle: BattleState, winner: string, mySide: string): BannerResult | null {
  if (!live || live.battle !== battle) return null;
  const b = live;
  live = null;
  const before = loadBanners();
  const outcome = outcomeFor(winner, mySide);
  const after = recordBattle(before, b.runId, b.index, outcome);
  if (after !== before) saveBanners(after);
  last = { battle, index: b.index, outcome, before, after };
  return last;
}

/** What Play again says after a run battle, or null for any other battle. */
export function bannersAgainLabel(): string | null {
  const run = last?.after.run;
  if (!last || !run || run.id !== last.before.run?.id) return tr("My banners", "راياتي");
  if (runStatus(run) !== "battle") return tr("My banners", "راياتي");
  return last.outcome === "win" ? tr("Next battle", "المعركة التالية") : tr("Try again", "حاول مجددًا");
}

/** Play again after a run battle: the next battle while the run goes on, else the screen. */
export function bannersAgain(ctx: AppCtx): void {
  if (startBannerBattle(ctx)) return;
  ctx.hud.dismiss();
  ctx.openBanners();
}

/** The results screen's card for a run battle (null for any other battle). */
export function bannerResultCard(r: BannerResult): HTMLElement | null {
  const run = r.after.run;
  if (!run) return null;
  const status = runStatus(run);
  const fresh = r.outcome === "win" ? r.index : undefined;
  const card = document.createElement("div");
  card.className = "fb-result" + (reducedMotion() ? " is-still" : "");
  card.dataset.outcome = r.outcome;
  card.innerHTML = lanePicture({
    size: run.size,
    planted: run.planted,
    next: status === "battle",
    fresh,
    golden: ARABIC,
    label: laneWords(tr, run.planted, run.size),
  });
  const text = document.createElement("div");
  text.className = "fb-result-text";
  const big = document.createElement("b");
  const small = document.createElement("span");
  if (status === "won") {
    big.textContent = allPlantedWords(tr, run.size);
    const firstTime = (run.size === 4 ? r.before.done.four : r.before.done.two + r.before.done.four) === 0;
    small.textContent = firstTime
      ? tr("New looks in your Tower wardrobe!", "مظاهر جديدة في خزانة الأبراج!")
      : tr("Another run done. Well played!", "جولة أخرى مكتملة. أحسنت اللعب!");
  } else if (r.outcome === "win") {
    big.textContent = tr(`${bannerName(tr, r.index)} planted!`, `غُرست ${bannerName(tr, r.index)}!`);
    const foe = foesFor(run.size)[run.planted];
    small.textContent = tr(`Next: ${foe.name[0]}`, `التالي: ${foe.name[1]}`);
  } else if (status === "over") {
    big.textContent = tr("The run is over.", "انتهت الجولة.");
    small.textContent = plantedWords(tr, run.planted);
  } else if (r.outcome === "draw") {
    big.textContent = tr("A draw uses no try.", "التعادل لا يستهلك محاولة.");
    small.textContent = triesWords(tr, run.tries);
  } else {
    big.textContent = triesWords(tr, run.tries);
    // After a loss its bot plays a step gentler (meta/fourBanners.ts nextFoe): say so.
    small.textContent = tr("Next try is gentler. Or swap some cards.", "المحاولة التالية ألطف. أو بدّل بعض البطاقات.");
  }
  big.dir = "auto";
  small.dir = "auto";
  text.append(big, small);
  card.appendChild(text);
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", tr(...RUN_NAME[run.size]));
  return card;
}

let registered = false;

/** Once, from main.ts. */
export function registerFourBanners(ctx: AppCtx): void {
  if (registered) return;
  registered = true;
  on("matchStart", (s) => {
    if (s.kind === "banners" && !s.online && !s.replay && pending) {
      live = { ...pending, battle: s.battle };
    } else {
      live = null;
    }
    pending = null;
  });
  on("matchEnd", (s) => {
    if (s.kind !== "banners" || s.online || s.replay) return;
    settleBannerBattle(s.battle, s.winner, s.mySide);
  });
  registerResultExtra((s) => {
    if (s.kind !== "banners" || !last || last.battle !== s.battle) return null;
    return bannerResultCard(last);
  }, { battle: true });
  on("screen", (s) => {
    if (s.id !== "home") return;
    // Wait while a sheet or a moment covers Home: the toast comes next time.
    if (document.querySelector(".nc-backdrop, .um-backdrop, .wn-backdrop, .v2-settings-sheet, .wp-sheet")) return;
    const stored = storedBanners();
    const { sizes, state } = pendingOpenToasts(stored, ctx.meta.profile.owned);
    if (state !== stored) saveBanners(state);
    sizes.forEach((size, i) => {
      window.setTimeout(() => {
        if (typeof document === "undefined") return;
        toast(tr(`Unlocked: ${RUN_NAME[size][0]}!`, `فُتح: ${RUN_NAME[size][1]}!`), "accent");
      }, 600 + i * 900);
    });
  });
}
