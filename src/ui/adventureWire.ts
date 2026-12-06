/**
 * An Adventure Trail battle on the battle and results screens (S38): the
 * card at the start (the battle's twist, or the Gatekeeper's portrait and
 * line), a puzzle battle's goal chip, the results card (the banner marks,
 * the next battle opened, a Gatekeeper beaten and the look they gave, or a
 * gentler try after two misses), and Play again's own words ("Next battle"
 * after a win). The results card is a results line (app/slots.ts
 * registerResultExtra), so it sits with the others, the break reminder
 * first.
 */
import { registerResultExtra } from "../app/slots";
import { TWIST_ICON, gatekeeperById, type TrailBattle } from "../content/adventure";
import type { CardId } from "../game/cards";
import { trailFor, trailResult, type TrailResult } from "../match/adventurePlay";
import type { TrailRun, TrailVariant } from "../match/adventureRun";
import { PUZZLE_END_AT } from "../match/puzzleRun";
import { lookDef } from "../meta/wardrobe";
import type { BattleState } from "../game/battle";
import type { GoalClock } from "../render3d/hudModel";
import { ARABIC } from "../render3d/theme";
import { gatekeeperPortrait, markArt } from "./adventureArt";
import {
  GENTLER,
  LOOK_SLOT_WORDS,
  NEXT_BATTLE,
  PLAY_AGAIN,
  RESULT_WORDS,
  TRAIL_BOT,
  TRY_AGAIN,
  gatekeeperFull,
  variantLine,
} from "./adventureWords";
import { button } from "./components";
import { aimIcon, aimShort, aimText, missText, rulesShort, rulesText, solvedText } from "./goalWords";
import { tr } from "./i18n";
import { icon } from "./icons";
import { speakerButton } from "./readAloud";
import { flyerTip, markWords } from "./screens/adventureTile";
import "./styles/adventure.css";

/**
 * The opponent's name: the Gatekeeper's own, a puzzle's own name (there is
 * no computer player), or the trail's bot (it says it is a bot).
 */
export function trailOpponentName(b: TrailBattle): string {
  return tr(...trailOpponentNames(b));
}

/** The opponent's name in both languages, [English, Arabic] (a kept battle stores it, S43). */
export function trailOpponentNames(b: TrailBattle): readonly [string, string] {
  if (b.gate) return gatekeeperById(b.gate).name;
  return b.puzzle ? b.name : TRAIL_BOT;
}

/** The start card of a battle that keeps the match clock: its picture, words and version. */
export function trailStartCard(run: TrailRun): { art: string; head: string; sub: string | null; hint: string | null } {
  const b = run.trail;
  const v = variantLine(run.setup.variant);
  if (b.gate) {
    const g = gatekeeperById(b.gate);
    return { art: gatekeeperPortrait(g.id, ARABIC), head: tr(...gatekeeperFull(g)), sub: tr(...g.line), hint: v ? tr(...v) : null };
  }
  return { art: icon(TWIST_ICON[b.twist]), head: tr(...b.name), sub: tr(...b.blurb), hint: v ? tr(...v) : null };
}

/**
 * A puzzle battle's goal chip and start card (as the attack puzzles show
 * them), with the trail's hint on a gentler try.
 */
export function trailPuzzleClock(run: TrailRun): GoalClock | null {
  const p = run.puzzle;
  if (!p) return null;
  const { aim, rules } = p.puzzle.goal;
  const hint = run.setup.variant === "gentle" ? tr(...p.puzzle.hint) : null;
  return {
    kind: "goal",
    clock: false,
    endsAt: PUZZLE_END_AT,
    icon: aimIcon(aim),
    chip: () => ({ head: aimShort(aim), sub: rulesShort(rules, p.tracker.playsLeft()) }),
    start: { head: aimText(aim), sub: rulesText(rules, rules?.maxPlays ?? null), hint },
    reason: () => {
      const s = p.status;
      return s.state === "won" ? solvedText() : s.state === "lost" ? missText(s.why) : null;
    },
  };
}

/** Play again's words after a trail battle: the next battle after a win, else try again. */
export function trailAgainLabel(battle: BattleState): string | null {
  const r = trailResult(battle);
  if (!r) return trailFor(battle) ? tr(...TRY_AGAIN) : null;
  if (r.won) return r.next ? tr(...NEXT_BATTLE) : tr(...PLAY_AGAIN);
  return tr(...TRY_AGAIN);
}

function line(tag: "b" | "span" | "p", text: string): HTMLElement {
  const e = document.createElement(tag);
  e.dir = "auto";
  e.textContent = text;
  return e;
}

/** The child's deck and a way to change it, for a flyer battle's tip (content/adventure.ts needsAirHitters). */
export interface TrailDeckOpts {
  deck: () => readonly CardId[];
  changeDeck: () => void;
}

/** The results card for a settled trail battle (null when there is nothing to say). */
export function trailResultCard(
  r: TrailResult,
  startGentle: (b: TrailBattle, v: TrailVariant) => void,
  deckOpts?: TrailDeckOpts,
): HTMLElement | null {
  const card = document.createElement("div");
  card.className = "adv-result";
  card.setAttribute("role", "note");
  if (!r.won) {
    // A flyer battle missed with a deck that cannot reach them: say why, and how to change it.
    const tip = deckOpts ? flyerTip(r.battle, deckOpts.deck(), deckOpts.changeDeck) : null;
    if (tip) card.appendChild(tip);
    if (!r.gentle) return tip ? card : null;
    card.append(line("b", tr(...RESULT_WORDS.gentleAsk)), line("span", tr(...RESULT_WORDS.gentleWhy)));
    const b = button({
      variant: "secondary",
      icon: "heart",
      label: tr(...GENTLER),
      onClick: () => startGentle(r.battle, "gentle"),
    });
    b.classList.add("adv-result-gentle");
    card.appendChild(b);
    return card;
  }
  if (r.gate) {
    const g = r.gate;
    const head = document.createElement("div");
    head.className = "adv-result-gate";
    head.insertAdjacentHTML("beforeend", gatekeeperPortrait(g.id, ARABIC));
    const words = document.createElement("div");
    const beat = line("b", tr(...RESULT_WORDS.beat(g)));
    const who = line("span", tr(...gatekeeperFull(g)));
    words.append(beat, who);
    head.appendChild(words);
    card.appendChild(head);
    const said: HTMLElement[] = [beat, who];
    const look = lookDef(g.look.slot, g.look.id);
    if (look) {
      // Beside the portrait, under the name (round 10): the new look and its
      // chip come a line higher, in view on a phone with the break reminder.
      const newLook = line("span", tr(...RESULT_WORDS.newLook));
      words.appendChild(newLook);
      const kind = LOOK_SLOT_WORDS[look.slot];
      const chip = line("span", `${tr(...kind)}: ${tr(...look.name)}`);
      chip.className = "adv-result-look";
      const lines = [chip, line("span", tr(...RESULT_WORDS.findLook))];
      card.append(...lines);
      said.push(newLook, ...lines);
    }
    // Read-aloud (S53): a Gatekeeper beaten, their name and the look they gave, from a speaker beside them.
    const say = speakerButton({ id: `trail.gate.${g.id}`, read: () => said });
    if (say) head.appendChild(say);
  }
  // The banner marks this battle can give, the ones earned now in colour.
  const marks = document.createElement("div");
  marks.className = "adv-result-marks";
  marks.appendChild(line("b", tr(...RESULT_WORDS.marks)));
  for (const m of r.marks) {
    const row = document.createElement("div");
    row.className = "adv-result-mark" + (m.earned ? " is-on" : " is-off");
    row.insertAdjacentHTML("beforeend", markArt(m.id, m.earned));
    row.appendChild(line("span", tr(...markWords(r.battle, m.id))));
    marks.appendChild(row);
  }
  card.appendChild(marks);
  if (r.finished) card.appendChild(line("b", tr(...RESULT_WORDS.finished)));
  else if (r.first && r.next) card.appendChild(line("span", tr(...RESULT_WORDS.nextOpen(r.next.name))));
  if (r.first && r.variant !== "hard") card.appendChild(line("span", tr(...RESULT_WORDS.harderOpen)));
  return card;
}

/** Put the trail's card on the results screen. Call once (main.ts). */
export function registerAdventureResults(startGentle: (b: TrailBattle, v: TrailVariant) => void, deckOpts?: TrailDeckOpts): () => void {
  return registerResultExtra((end) => {
    if (end.replay || end.online || end.kind !== "adventure") return null;
    const r = trailResult(end.battle);
    return r ? trailResultCard(r, startGentle, deckOpts) : null;
  }, { battle: true });
}
