/**
 * The Helper and Slower pace switches on screen (S55):
 *
 * - The Grown-ups corner (behind the grown-up check): one group, "Helper
 *   and slower pace", with one switch, "Allowed for this player". It is the
 *   player playing now's own (meta/helperSettings.ts); with more than one
 *   player on the tablet the row shows whose badge it is for.
 * - Battle setup: once a grown-up allowed them, two switches the child can
 *   turn off (and on) without a grown-up, "Helper" and "Slower pace". Not
 *   shown at all before that: nothing to wonder about, nothing to ask for.
 *
 * The names stay neutral ("Helper", "Slower pace"), never "easy" or "baby".
 */
import type { AppCtx } from "../app/ctx";
import { readRoster, type PlayerStore } from "../meta/players";
import { helperSettings, onHelperSettings, setHelperAllowed, setHelperSwitch, type HelperStore } from "../meta/helperSettings";
import { tr } from "./i18n";
import { icon, type IconName } from "./icons";
import { helperCrestArt } from "./helperArt";
import { HELPER_WORDS as W } from "./helperWords";
import { PLAYER_CRESTS, playerCrestArt } from "./playerCrests";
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

/** An on/off switch (role=switch) that reads `get` and writes through `set`. */
function switchButton(label: string, howId: string, get: () => boolean, set: (on: boolean) => void, key: string): HTMLButtonElement {
  const sw = el("button", "v2-switch");
  sw.type = "button";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", label);
  sw.setAttribute("aria-describedby", howId);
  sw.dataset.helper = key;
  const show = (): void => sw.setAttribute("aria-checked", String(get()));
  sw.addEventListener("click", () => {
    set(!get());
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
}

function pageStore(): (HelperStore & PlayerStore) | null {
  try {
    return typeof localStorage === "undefined" ? null : (localStorage as unknown as HelperStore & PlayerStore);
  } catch {
    return null;
  }
}

/** The player playing now's badge, when the tablet has more than one player (else null). */
function activeBadge(store: PlayerStore | null): number | null {
  try {
    const roster = store ? readRoster(store) : null;
    if (!roster || roster.players.length < 2) return null;
    return roster.players.find((p) => p.id === roster.active)?.crest ?? null;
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
  const badge = activeBadge(players);
  if (badge !== null) {
    // Whose switch it is: the badge the child taps on "Who is playing?", and its name.
    const who = el("span", "helper-corner__who");
    who.insertAdjacentHTML("beforeend", playerCrestArt(badge));
    const name = tr(...(PLAYER_CRESTS[badge] ?? PLAYER_CRESTS[0]).name);
    who.appendChild(el("span", "", `${say(W.forPlayer)} ${name}`));
    row.querySelector(".v2-set-words")?.appendChild(who);
  }
  row.appendChild(
    switchButton(say(W.allow), howId, () => helperSettings(store).allowed, (on) => setHelperAllowed(on, store), "allowed"),
  );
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
  g.appendChild(head);
  const row = (which: "helper" | "slower", pic: string, label: readonly [string, string], how: readonly [string, string]): HTMLElement => {
    const r = el("div", "v2-set-row helper-setup__row");
    const howId = `setup-how-${which}`;
    r.appendChild(rowHead(pic, say(label), say(how), howId));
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
