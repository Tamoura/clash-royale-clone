/**
 * Ramadan and Eid at run time (S50), Golden Age only:
 *
 * - The day comes from the tablet's own calendar (meta/festive.ts), read at
 *   start and again each time Home shows (a tablet left open over midnight).
 * - In Ramadan, with "Seasonal decorations" on, the arenas hang their extra
 *   lantern strings and take the warm dusk sky (Battle3D.setFestive), on
 *   Home and in battle. The switch takes them down at once.
 * - At Eid, with the switch on, the Eid crest is given the first time the
 *   game opens in the window (meta/keepsakes.ts). It stays forever.
 * - The greetings go through Home's sheet (ui/whatsNew.ts, festiveSheet.ts).
 *
 * Classic never reads the calendar for any of this: nothing changes there.
 * Nothing is fetched and nothing leaves the tablet.
 */
import type { AppCtx } from "../app/ctx";
import { on } from "../app/hooks";
import { festiveNow, festiveState, type FestiveState } from "../meta/festive";
import { EID_CREST, giveEidCrest, loadKeepsakes } from "../meta/keepsakes";
import { loadWardrobe, saveWardrobe } from "../meta/wardrobe";
import { ARABIC } from "../render3d/theme";
import { toast } from "./components";
import { FESTIVE_WORDS, greetingDue, type FestiveGreeting } from "./festiveSheet";
import { getPrefs, onPrefs } from "./prefs";
import { applyLooks } from "./screens/wardrobe";

/** Today's state on this tablet. Classic never reads the calendar. */
export function festiveToday(now: Date = new Date()): FestiveState {
  return festiveState(ARABIC ? festiveNow(now) : null, ARABIC, getPrefs().seasonal);
}

/** The Ramadan or Eid greeting due now, if any (Home's sheet asks). */
export function festiveGreetingNow(store: Storage | null = safeStorage(), now: Date = new Date()): FestiveGreeting | null {
  const s = festiveToday(now);
  if (!s.allowed) return null;
  return greetingDue(store, s.festive, s.allowed, loadKeepsakes(store)[EID_CREST]);
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The scene's side of it (Battle3D.setFestive). */
export interface FestiveScene {
  setFestive(on: boolean): void;
}

/**
 * Bring the decorations and the keepsake up to date: the lanterns and dusk
 * sky on or off, and the Eid crest given if today is Eid. Returns the state.
 */
export function refreshFestive(scene: FestiveScene | null, now: Date = new Date()): FestiveState {
  const s = festiveToday(now);
  scene?.setFestive(s.decorations);
  markRoot(s.decorations);
  giveEidCrest(s.festive, s.allowed);
  return s;
}

/** <html data-festive="ramadan"> while the decorations are up: Home's dusk sky (styles/home.css, tablet.css). */
function markRoot(on: boolean): void {
  try {
    const root = globalThis.document?.documentElement;
    if (!root) return;
    if (on) root.dataset.festive = "ramadan";
    else delete root.dataset.festive;
  } catch {
    // No DOM (tests): nothing to mark.
  }
}

/** The Eid greeting's button: the crest on the child's towers now (the wardrobe changes it back). */
export function wearEidCrest(ctx: AppCtx): void {
  saveWardrobe({ ...loadWardrobe(), banner: "crest" });
  applyLooks(ctx);
  ctx.scene.refreshTowerLooks?.();
  toast(ctx.tr(...FESTIVE_WORDS.worn), "success");
}

let registered = false;

/** Wire it once from main.ts: now, on every Home, and when the switch changes. */
export function registerFestive(ctx: AppCtx): void {
  if (registered) return;
  registered = true;
  refreshFestive(ctx.scene);
  on("screen", (s) => {
    if (s.id === "home") refreshFestive(ctx.scene);
  });
  let seasonal = getPrefs().seasonal;
  onPrefs((p) => {
    if (p.seasonal === seasonal) return;
    seasonal = p.seasonal;
    refreshFestive(ctx.scene);
  });
}
