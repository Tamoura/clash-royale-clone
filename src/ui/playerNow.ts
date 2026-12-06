/**
 * Whose setting a Grown-ups corner row changes, on a tablet with two
 * players or more: the player's badge and "For the player playing now:
 * Lion". Round 10's two per-player rows, Read aloud and the Helper, sit
 * side by side at the end of the corner and say it the same way, so a
 * grown-up reads it once and sees it again where it applies.
 *
 * With one player there is no line: there is no one else it could be for.
 */
import { playerCount, readRoster, type PlayerStore } from "../meta/players";
import { tr } from "./i18n";
import { PLAYER_CRESTS, playerCrestArt } from "./playerCrests";
import "./styles/playerNow.css";

/** The words before the badge's name (to grown-ups; the name after a colon, so nothing has to agree with it). */
export const PLAYER_NOW_WORDS = ["For the player playing now:", "للاعب الذي يلعب الآن:"] as const;

function pageStore(): PlayerStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The badge of the player playing now, with two players or more (null with one, or when nothing can be read). */
export function playingNowBadge(store: PlayerStore | null = pageStore()): number | null {
  try {
    if (!store || playerCount(store) < 2) return null;
    const r = readRoster(store);
    return r?.players.find((p) => p.id === r.active)?.crest ?? null;
  } catch {
    return null;
  }
}

/**
 * The line itself: the badge picture and "For the player playing now:
 * Lion" (null with one player). `className` adds the row's own class.
 */
export function playerNowLine(store: PlayerStore | null = pageStore(), className = ""): HTMLElement | null {
  const badge = playingNowBadge(store);
  if (badge === null) return null;
  const who = document.createElement("span");
  who.className = `gu-player-now${className ? ` ${className}` : ""}`;
  who.insertAdjacentHTML("beforeend", playerCrestArt(badge));
  const words = document.createElement("span");
  words.textContent = `${tr(...PLAYER_NOW_WORDS)} ${tr(...(PLAYER_CRESTS[badge] ?? PLAYER_CRESTS[0]).name)}`;
  who.appendChild(words);
  return who;
}
