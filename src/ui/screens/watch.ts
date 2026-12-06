/**
 * Watch again (S43): the Trail tab's Watch screen and the results screen's
 * Watch again card.
 *
 * The screen has two lists. "Your battles": the last few solo battles
 * this player kept (meta/replays.ts), newest first, each with what it was,
 * how it ended and a Watch button; a battle from other battle rules says
 * "Older version" and has no button (it would not play the same). The
 * older single tape of the last trophy battle, from before this update,
 * shows too until a newer trophy battle is kept. "Watch and learn": the
 * show-me clips (src/content/clips.ts), one per arena, each showing a card
 * or two at work.
 *
 * The results screen of every solo battle that was kept (and of a battle
 * being watched) gets a small card: "Show someone how it went!", with Watch
 * again and a ×2 button for double speed. The replay's own speed pill
 * (1×, 2×, 4×) works as before.
 */
import type { AppCtx } from "../../app/ctx";
import { registerResultExtra } from "../../app/slots";
import type { BattleState } from "../../game/battle";
import type { CardId } from "../../game/cards";
import { showMeClips, type Clip } from "../../content/clips";
import { archetypeName, type ArchetypeId } from "../../match/botNames";
import { tapeAge, type Tape } from "../../match/tape";
import { savedTapes, type SavedTape } from "../../meta/replays";
import { challengeNameIn } from "../../render/challengeText";
import { makeCardCanvas } from "../cardFrame";
import { button, sheet } from "../components";
import { fmtNum, tr } from "../i18n";
import { icon, type IconName } from "../icons";
import { mountSubscreen } from "./frame";
import { markTileSeen } from "../../meta/tilesSeen";
import { PARTY_TEXT } from "./partyModes";
import "../styles/watch.css";

/** Playback speeds the Watch again card offers (the replay's pill also has 4×). */
export type WatchSpeed = 1 | 2;

/** What a kept battle was: its icon and its name, [English, Arabic]. */
export function tapeKindWords(t: Pick<Tape, "kind" | "mode" | "party" | "setup" | "title">): { icon: IconName; name: [string, string] } {
  switch (t.kind) {
    // Round 9's own battles name themselves (the trail battle, the run).
    case "adventure":
      return { icon: "flag", name: t.title ?? ["Adventure", "المغامرة"] };
    case "banners":
      return { icon: "flag", name: t.title ?? ["Four Banners", "أربع رايات"] };
    case "challenge": {
      const ch = t.setup.challenge;
      return { icon: "puzzle", name: ch ? [challengeNameIn(ch, false), challengeNameIn(ch, true)] : ["Challenge", "تحدٍّ"] };
    }
    case "daily":
      return { icon: "calendar", name: ["Daily battle", "المعركة اليومية"] };
    case "draft":
      return { icon: "cards", name: ["Draft", "الانتقاء"] };
    case "warmup":
      return { icon: "sparkle", name: ["Warm-up", "إحماء"] };
    case "clip":
      return { icon: "tv", name: ["Show-me clip", "مقطع قصير"] };
    default:
      break;
  }
  const party = t.party ? PARTY_TEXT[t.party as keyof typeof PARTY_TEXT] : undefined;
  if (party) return { icon: party.icon, name: [party.name[0], party.name[1]] };
  if (t.mode === "sandbox") return { icon: "hammer", name: ["Sandbox", "ساحة التجربة"] };
  return { icon: "trophy", name: ["Trophy battle", "معركة كؤوس"] };
}

/** How a kept battle ended, for the child who played it: [English, Arabic]. */
export function outcomeWords(winner: Tape["end"]["winner"]): [string, string] {
  if (winner === "player") return ["You won", "فزت"];
  if (winner === "enemy") return ["Good try", "محاولة جميلة"];
  return ["Draw", "تعادل"];
}

/** "2 - 1" in the edition's digits, your crowns first (the line reads in its own direction). */
export function crownsText(crowns: readonly [number, number]): string {
  return `${fmtNum(crowns[0])} - ${fmtNum(crowns[1])}`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function chip(cls: string, ic: IconName, text: string): HTMLElement {
  const c = el("span", `v2-challenge-chip ${cls}`);
  c.innerHTML = icon(ic);
  c.appendChild(el("span", "", text));
  return c;
}

/** One kept battle: what it was, against whom, how it ended, and Watch. */
function battleRow(ctx: AppCtx, e: SavedTape): HTMLElement {
  const t = e.tape;
  const kind = tapeKindWords(t);
  const row = el("article", "challenge-row v2-challenge watch-row");
  row.dataset.tape = String(e.id);
  const badge = el("span", "v2-challenge-badge");
  badge.innerHTML = icon(kind.icon);
  row.appendChild(badge);
  const info = el("div", "challenge-info");
  info.appendChild(el("div", "challenge-name", tr(...kind.name)));
  const chips = el("div", "v2-challenge-chips");
  const won = t.end.winner === "player";
  chips.appendChild(chip(won ? "is-cleared" : "", won ? "crown" : "heart", tr(...outcomeWords(t.end.winner))));
  const crowns = chip("watch-crowns", "crown-filled", crownsText(t.end.crowns));
  crowns.setAttribute("aria-label", tr(`Crowns ${fmtNum(t.end.crowns[0])} to ${fmtNum(t.end.crowns[1])}`, `التيجان ${fmtNum(t.end.crowns[0])} مقابل ${fmtNum(t.end.crowns[1])}`));
  chips.appendChild(crowns);
  const older = tapeAge(t) === "older";
  if (older) chips.appendChild(chip("watch-older", "info", tr("Older version", "إصدار أقدم")));
  info.appendChild(chips);
  if (t.foe && t.foe in { balanced: 1, beatdown: 1, cycle: 1, siege: 1 }) {
    info.appendChild(el("div", "challenge-blurb", tr(`Against ${archetypeName(t.foe as ArchetypeId)}`, `ضد ${archetypeName(t.foe as ArchetypeId)}`)));
  }
  if (older) {
    info.appendChild(el("div", "challenge-blurb", tr("Played with older rules, so it can't be shown.", "لُعبت بقواعد أقدم، فلا يمكن عرضها.")));
  }
  row.appendChild(info);
  if (!older) {
    const play = button({
      variant: "cta",
      icon: "play",
      label: tr("Watch", "شاهد"),
      ariaLabel: tr(`Watch ${kind.name[0]}`, `شاهد ${kind.name[1]}`),
      onClick: () => ctx.watchTape(e.id, 1),
    });
    play.classList.add("challenge-play");
    row.appendChild(play);
  }
  return row;
}

/**
 * The older single tape of the last trophy battle (before this update).
 * From other battle rules or another computer it is "Older version", with
 * no Watch button, as a kept battle is.
 */
function legacyRow(ctx: AppCtx): HTMLElement {
  const row = el("article", "challenge-row v2-challenge watch-row");
  row.dataset.tape = "last";
  const badge = el("span", "v2-challenge-badge");
  badge.innerHTML = icon("trophy");
  row.appendChild(badge);
  const info = el("div", "challenge-info");
  info.appendChild(el("div", "challenge-name", tr("Last trophy battle", "آخر معركة كؤوس")));
  row.appendChild(info);
  if (ctx.legacyReplayAge() === "older") {
    const chips = el("div", "v2-challenge-chips");
    chips.appendChild(chip("watch-older", "info", tr("Older version", "إصدار أقدم")));
    info.appendChild(chips);
    info.appendChild(el("div", "challenge-blurb", tr("Played with older rules, so it can't be shown.", "لُعبت بقواعد أقدم، فلا يمكن عرضها.")));
    return row;
  }
  const play = button({
    variant: "cta",
    icon: "play",
    label: tr("Watch", "شاهد"),
    onClick: () => {
      ctx.closeDeckPicker();
      ctx.startReplay();
    },
  });
  play.classList.add("challenge-play");
  row.appendChild(play);
  return row;
}

/**
 * The banner a show-me clip opens with: its title, and under it the one
 * thing to watch for, so the child knows it from the start (it is on the
 * end sheet too).
 */
export function clipBannerText(c: Clip): string {
  return `${tr(c.spec.title[0], c.spec.title[1])}\n${tr(c.spec.line[0], c.spec.line[1])}`;
}

/** One show-me clip: its cards' pictures, its title and line, and Watch. */
function clipRow(ctx: AppCtx, c: Clip): HTMLElement {
  const row = el("article", "challenge-row v2-challenge watch-row watch-clip");
  row.dataset.clip = c.spec.id;
  const art = el("span", "watch-clip__cards");
  for (const id of c.spec.pictured ?? c.spec.shows) {
    const canvas = makeCardCanvas(id as CardId, { size: 64, pips: true });
    canvas.classList.add("watch-clip__card");
    art.appendChild(canvas);
  }
  row.appendChild(art);
  const info = el("div", "challenge-info");
  const title = el("div", "challenge-name", tr(c.spec.title[0], c.spec.title[1]));
  title.dir = "auto";
  info.appendChild(title);
  const line = el("div", "challenge-blurb", tr(c.spec.line[0], c.spec.line[1]));
  line.dir = "auto";
  info.appendChild(line);
  row.appendChild(info);
  const play = button({
    variant: "secondary",
    icon: "play",
    label: tr("Watch", "شاهد"),
    ariaLabel: tr(`Watch: ${c.spec.title[0]}`, `شاهد: ${c.spec.title[1]}`),
    onClick: () => ctx.watchClip(c.spec.id),
  });
  play.classList.add("challenge-play");
  row.appendChild(play);
  return row;
}

function sectionTitle(text: string): HTMLElement {
  return el("h3", "v2-challenge-section", text);
}

/** Show the legacy tape's row: it exists and no trophy battle of this build is kept yet. */
export function showLegacy(hasLegacy: boolean, kept: readonly SavedTape[]): boolean {
  return hasLegacy && !kept.some((e) => e.tape.kind === "ladder" && !e.tape.party && e.tape.mode !== "sandbox");
}

/** The Watch screen (the Trail tab's Watch again tile). */
export function openWatch(ctx: AppCtx): void {
  markTileSeen("watch");
  mountSubscreen(ctx, {
    id: "watch",
    title: tr("Watch again", "شاهد مجددًا"),
    build: (body) => {
      const intro = el("p", "v2-hint", tr("Watch your battles, or see how cards work.", "شاهد معاركك، أو تعلّم كيف تعمل البطاقات."));
      body.appendChild(intro);
      body.appendChild(sectionTitle(tr("Your battles", "معاركك")));
      const list = el("div", "v2-challenges watch-list");
      const kept = savedTapes();
      for (const e of kept) list.appendChild(battleRow(ctx, e));
      if (showLegacy(ctx.hasReplay(), kept)) list.appendChild(legacyRow(ctx));
      if (list.children.length === 0) {
        list.appendChild(el("p", "v2-empty watch-empty", tr("Play a battle, and it shows here.", "العب معركة، وستظهر هنا.")));
      }
      body.appendChild(list);
      body.appendChild(sectionTitle(tr("Watch and learn", "شاهد وتعلّم")));
      const clips = el("div", "v2-challenges watch-list");
      for (const c of showMeClips()) clips.appendChild(clipRow(ctx, c));
      body.appendChild(clips);
    },
  });
}

/**
 * A show-me clip's end: its title and line again, Watch again, and More
 * clips (the Watch screen). Closing it any other way (its X, the dark
 * edge) also goes back to the clips. Returns a quiet close for the game to
 * take it down when something else starts (no action then).
 */
export function clipEndSheet(c: Clip, act: { again: () => void; more: () => void }): () => void {
  let quiet = false;
  let acted = false;
  const run = (fn: () => void): void => {
    if (acted) return;
    acted = true;
    fn();
  };
  const content = el("div", "watch-end");
  const line = el("p", "watch-end__line", tr(c.spec.line[0], c.spec.line[1]));
  line.dir = "auto";
  content.appendChild(line);
  const row = el("div", "watch-end__buttons");
  const again = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("Watch again", "شاهد مجددًا"),
    onClick: () => {
      quiet = true;
      s.close();
      run(act.again);
    },
  });
  const more = button({
    variant: "secondary",
    size: "lg",
    icon: "tv",
    label: tr("More clips", "مقاطع أخرى"),
    onClick: () => {
      quiet = true;
      s.close();
      run(act.more);
    },
  });
  row.append(again, more);
  content.appendChild(row);
  const s = sheet({
    title: tr(c.spec.title[0], c.spec.title[1]),
    content,
    onClose: () => {
      if (!quiet) run(act.more);
    },
  });
  s.el.classList.add("watch-end-sheet");
  return () => {
    quiet = true;
    acted = true;
    s.close();
  };
}

/** The results screen's card: Watch again at normal or double speed. */
export function watchAgainCard(onWatch: (speed: WatchSpeed) => void): HTMLElement {
  const card = el("div", "watch-again");
  card.innerHTML = icon("tv");
  const text = el("span", "watch-again__text", tr("Show someone how it went!", "أرِ غيرك كيف جرت المعركة!"));
  text.dir = "auto";
  card.appendChild(text);
  const row = el("span", "watch-again__buttons");
  const again = button({ variant: "secondary", icon: "play", label: tr("Watch again", "شاهد مجددًا"), onClick: () => onWatch(1) });
  again.classList.add("watch-again__go");
  const fast = button({
    variant: "secondary",
    icon: "fast",
    label: `×${fmtNum(2)}`,
    ariaLabel: tr("Watch again at double speed", "شاهد مجددًا بسرعة مضاعفة"),
    onClick: () => onWatch(2),
  });
  fast.classList.add("watch-again__fast");
  row.append(again, fast);
  card.appendChild(row);
  return card;
}

/**
 * Put the Watch again card on results screens. `find` says how to watch the
 * battle that just ended again (a kept battle, or the one being watched),
 * or null (friend games, the guided battle, Family turns, a forfeit).
 */
export function registerWatchAgain(find: (battle: BattleState) => ((speed: WatchSpeed) => void) | null): () => void {
  return registerResultExtra((s) => {
    if (s.online) return null;
    const watch = find(s.battle);
    return watch ? watchAgainCard(watch) : null;
  }, { last: true });
}
