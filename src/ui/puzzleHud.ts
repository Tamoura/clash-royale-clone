/**
 * An attack puzzle on the battle and results screens (S39): the goal chip
 * and the goal card (render3d/hud.ts draws them from the GoalClock built
 * here), and on the results screen after two missed tries, the puzzle's
 * hint. The hint is a results line (app/slots.ts registerResultExtra), so it
 * sits with the other lines, the break reminder first.
 */
import { registerResultExtra } from "../app/slots";
import { hintReady } from "../meta/puzzleProgress";
import { PUZZLE_END_AT, puzzleFor, type PuzzleRun } from "../match/puzzleRun";
import type { GoalClock } from "../render3d/hudModel";
import { aimIcon, aimShort, aimText, hintLabel, missText, rulesShort, rulesText, solvedText } from "./goalWords";
import { tr } from "./i18n";
import { icon } from "./icons";

/** The puzzle's hint in the edition's words, once two tries have missed; else null. */
export function puzzleHint(run: Pick<PuzzleRun, "puzzle">): string | null {
  const p = run.puzzle;
  return hintReady(p.id) ? tr(p.hint[0], p.hint[1]) : null;
}

/** What the HUD shows for a puzzle: the goal chip, its clock (or none), the start card and the result's why. */
export function puzzleClock(run: PuzzleRun): GoalClock {
  const p = run.puzzle;
  const { aim, rules } = p.goal;
  return {
    kind: "goal",
    clock: p.clock,
    endsAt: PUZZLE_END_AT,
    icon: aimIcon(aim),
    chip: () => ({ head: aimShort(aim), sub: rulesShort(rules, run.tracker.playsLeft()) }),
    start: { head: aimText(aim), sub: rulesText(rules, rules?.maxPlays ?? null), hint: puzzleHint(run) },
    reason: () => {
      const v = run.status;
      return v.state === "won" ? solvedText() : v.state === "lost" ? missText(v.why) : null;
    },
  };
}

/** The hint card for the results screen. */
export function hintCard(text: string): HTMLElement {
  const card = document.createElement("div");
  card.className = "puzzle-hint";
  card.setAttribute("role", "note");
  card.insertAdjacentHTML("beforeend", icon("info"));
  const words = document.createElement("div");
  words.className = "puzzle-hint__text";
  const title = document.createElement("b");
  title.textContent = hintLabel();
  const line = document.createElement("span");
  line.dir = "auto";
  line.textContent = text;
  words.append(title, line);
  card.appendChild(words);
  return card;
}

/** Put the hint on the results screen after a missed try, once two have missed. Call once (main.ts). */
export function registerPuzzleResults(): () => void {
  return registerResultExtra((end) => {
    if (end.replay || end.online) return null;
    const run = puzzleFor(end.battle);
    if (!run || run.status.state !== "lost") return null;
    const hint = puzzleHint(run);
    return hint ? hintCard(hint) : null;
  }, { battle: true });
}
