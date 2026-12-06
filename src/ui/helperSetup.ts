/**
 * The Helper and Slower pace switches on screen (S55):
 *
 * - The Grown-ups corner (behind the grown-up check): one group, "Helper
 *   and slower pace", with one switch, "Allowed for this player". It is the
 *   player playing now's own (meta/helperSettings.ts); with more than one
 *   player on the tablet the row shows whose badge it is for. Turning it on
 *   asks two sums first (the door-that-matters check, no hold).
 * - Battle setup: once a grown-up allowed them, two switches the child can
 *   turn off (and on) without a grown-up, "Helper" and "Slower pace". Not
 *   shown at all before that: nothing to wonder about, nothing to ask for.
 *
 * The names stay neutral ("Helper", "Slower pace"), never "easy" or "baby".
 */
import type { AppCtx } from "../app/ctx";
import type { PlayerStore } from "../meta/players";
import { helperSettings, onHelperSettings, setHelperAllowed, setHelperSwitch, type HelperStore } from "../meta/helperSettings";
import { askGrownUp, type GateOpts } from "./grownUpGate";
import { tr } from "./i18n";
import { icon, type IconName } from "./icons";
import { helperCrestArt } from "./helperArt";
import { HELPER_WORDS as W } from "./helperWords";
import { playerNowLine } from "./playerNow";
import { speakerButton } from "./readAloud";
import "./styles/helper.css";

const say = (w: readonly [string, string]): string => tr(w[0], w[1]);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A row's picture (an icon or drawn art), its label and its short line under it. */
function rowHead(pic: string, label: string, how: string, howId: string): HTMLElement {
  const l = el("span", "v2-set-label");
  l.insertAdjacentHTML("beforeend", pic);
  const t = el("span", "v2-set-words", label);
  const line = el("small", "v2-set-how", how);
  line.id = howId;
  t.appendChild(line);
  l.appendChild(t);
  return l;
}

/**
 * An on/off switch (role=switch) that reads `get` and writes through `set`.
 * With `askToTurnOn`, turning it on is left to that (it turns it on itself
 * once it may); the switch shows what is stored after.
 */
function switchButton(
  label: string,
  howId: string,
  get: () => boolean,
  set: (on: boolean) => void,
  key: string,
  askToTurnOn?: () => Promise<void>,
): HTMLButtonElement {
  const sw = el("button", "v2-switch");
  sw.type = "button";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", label);
  sw.setAttribute("aria-describedby", howId);
  sw.dataset.helper = key;
  const show = (): void => sw.setAttribute("aria-checked", String(get()));
  sw.addEventListener("click", () => {
    const next = !get();
    if (next && askToTurnOn) {
      void askToTurnOn().then(show, show);
      return;
    }
    set(next);
    show();
  });
  show();
  return sw;
}

export interface HelperUiDeps {
  /** The helper switches' store (localStorage by default). */
  store?: HelperStore | null;
  /** The players' store, for whose badge the corner's switch is (localStorage by default). */
  players?: PlayerStore | null;
  /** The grown-up check (ui/grownUpGate.ts askGrownUp by default; tests pass their own dice). */
  ask?: (opts: GateOpts) => Promise<boolean>;
  /** Close the corner before the check (so the check is the only sheet up), and open it again after. */
  closeCorner?: () => void;
  reopenCorner?: () => void;
}

function pageStore(): (HelperStore & PlayerStore) | null {
  try {
    return typeof localStorage === "undefined" ? null : (localStorage as unknown as HelperStore & PlayerStore);
  } catch {
    return null;
  }
}

/** The Grown-ups corner's group: "Helper and slower pace", allowed for this player. */
export function helperCornerGroup(deps: HelperUiDeps = {}): HTMLElement {
  const store = deps.store === undefined ? pageStore() : deps.store;
  const players = deps.players === undefined ? pageStore() : deps.players;
  const g = el("section", "v2-set-group helper-corner");
  g.appendChild(el("h3", "v2-set-title", say(W.title)));
  const row = el("div", "v2-set-row helper-corner__row");
  const howId = "gu-how-helper";
  row.appendChild(rowHead(helperCrestArt("ui-icon helper-corner__crest"), say(W.allow), say(W.allowHow), howId));
  // Whose switch it is: the badge the child taps on "Who is playing?", and
  // its name, said as Read aloud's row beside it says it (ui/playerNow.ts).
  const who = playerNowLine(players, "helper-corner__who");
  if (who) row.querySelector(".v2-set-words")?.appendChild(who);
  // Turning it on changes how this player's battles are played (and their
  // trophies count the same), so it asks the door-that-matters check first:
  // two sums right in a row and no hold, whose label a child who reads could
  // follow (round 10 review), as removing a player does. The corner closes
  // so the check is the only sheet up, and opens again after (on once the
  // sums were right). Turning it off asks nothing.
  const askToAllow = async (): Promise<void> => {
    const ask = deps.ask ?? ((o: GateOpts) => askGrownUp(o));
    deps.closeCorner?.();
    try {
      if (await ask({ sumOnly: true })) setHelperAllowed(true, store);
    } finally {
      deps.reopenCorner?.();
    }
  };
  const sw = switchButton(say(W.allow), howId, () => helperSettings(store).allowed, (on) => setHelperAllowed(on, store), "allowed", askToAllow);
  row.appendChild(sw);
  g.appendChild(row);
  return g;
}

/**
 * Battle setup's group: the child's two switches, once a grown-up allowed
 * them for this player; null before that (the group is not there at all).
 */
export function helperSetupGroup(_ctx: Pick<AppCtx, "tr">, deps: HelperUiDeps = {}): HTMLElement | null {
  const store = deps.store === undefined ? pageStore() : deps.store;
  if (!helperSettings(store).allowed) return null;
  const g = el("section", "v2-setup-group helper-setup");
  const head = el("div", "v2-setup-head");
  head.appendChild(el("h3", "", say(W.setupTitle)));
  // Read-aloud (S53): one speaker in the heading reads the group (its title,
  // then each switch's name and line), so a child who cannot read knows what
  // the two switches do before turning one off.
  const said: string[] = [say(W.setupTitle)];
  const speaker = speakerButton({ id: "setup.helper", read: () => said });
  if (speaker) head.appendChild(speaker);
  g.appendChild(head);
  const row = (which: "helper" | "slower", pic: string, label: readonly [string, string], how: readonly [string, string]): HTMLElement => {
    const r = el("div", "v2-set-row helper-setup__row");
    const howId = `setup-how-${which}`;
    r.appendChild(rowHead(pic, say(label), say(how), howId));
    said.push(say(label), say(how));
    r.appendChild(switchButton(say(label), howId, () => helperSettings(store)[which], (on) => setHelperSwitch(which, on, store), which));
    return r;
  };
  // The turtle: "slow" in the card info's pace pictures too.
  const slowIcon: IconName = "turtle";
  g.append(
    row("helper", helperCrestArt("ui-icon helper-setup__crest"), W.helper, W.helperHow),
    row("slower", icon(slowIcon), W.slower, W.slowerHow),
  );
  // Another tab's change, or the corner's, is read on the next open; this page's at once.
  const off = onHelperSettings((s) => {
    if (!g.isConnected) {
      off();
      return;
    }
    g.querySelectorAll<HTMLElement>(".v2-switch[data-helper]").forEach((sw) => {
      const k = sw.dataset.helper as "helper" | "slower";
      sw.setAttribute("aria-checked", String(s[k]));
    });
  });
  return g;
}

