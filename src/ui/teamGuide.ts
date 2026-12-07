/**
 * Team up's short guided first time (S44): three small steps, each a
 * picture, a title and one line, with Next, then "Let's go!" (or "Got it"
 * when a child opened it to look). It sits in Play a friend: the first
 * time a player picks Team up, from "How we play together" any time, and
 * before a friend's first team battle starts (the battle waits for them:
 * src/net/session.ts). Every line has its speaker (read-aloud, when a
 * grown-up has turned it on), and with Auto each step is read as it shows.
 *
 * The pictures are the game's own icons and a small robot drawn here: no
 * writing and no marks (src/ui/ornaments.test.ts).
 */
import { button } from "./components";
import { icon } from "./icons";
import { autoRead, speakerButton, stopAutoReading } from "./readAloud";
import { reducedMotion } from "./prefs";
import { teamWord } from "../match/teamPlay";
import "./styles/team.css";

/**
 * The computer as the guide draws it: a round-cornered head, two round
 * eyes and a little antenna with a ball. Plain shapes only.
 */
export const TEAM_BOT_SVG =
  `<svg class="tg-bot" viewBox="0 0 48 48" aria-hidden="true">` +
  `<path d="M24 6v6" stroke="#1a1030" stroke-width="2.4" stroke-linecap="round"/>` +
  `<circle cx="24" cy="5" r="3" fill="#ff8a3d" stroke="#1a1030" stroke-width="2"/>` +
  `<rect x="9" y="12" width="30" height="24" rx="8" fill="#9aa7c7" stroke="#1a1030" stroke-width="2.4"/>` +
  `<circle cx="18" cy="23" r="4" fill="#fff" stroke="#1a1030" stroke-width="2"/>` +
  `<circle cx="30" cy="23" r="4" fill="#fff" stroke="#1a1030" stroke-width="2"/>` +
  `<circle cx="18" cy="23" r="1.6" fill="#1a1030"/>` +
  `<circle cx="30" cy="23" r="1.6" fill="#1a1030"/>` +
  `<path d="M18 31h12" stroke="#1a1030" stroke-width="2.4" stroke-linecap="round"/>` +
  `<rect x="15" y="37" width="18" height="7" rx="3" fill="#7f8bad" stroke="#1a1030" stroke-width="2.2"/>` +
  `</svg>`;

/** The three steps: [title key, line key, picture]. */
function steps(myCrest: number): { title: string; line: string; pic: string }[] {
  const other = (myCrest + 5) % 12;
  return [
    {
      title: teamWord("step1Title"),
      line: teamWord("step1Line"),
      // Two players' crests in front of the tower they both guard.
      pic: `<i class="tg-crest">${icon(`crest-${(myCrest % 12) as 0}`)}</i><i class="tg-tower">${icon("tower")}</i><i class="tg-crest">${icon(`crest-${other as 0}`)}</i>`,
    },
    {
      title: teamWord("step2Title"),
      line: teamWord("step2Line"),
      // Two hands of cards, each with its own Sparks.
      pic:
        `<i class="tg-hand tg-hand--a">${icon("cards")}<i class="tg-spark">${icon("elixir")}</i></i>` +
        `<i class="tg-hand tg-hand--b">${icon("cards")}<i class="tg-spark">${icon("elixir")}</i></i>`,
    },
    {
      title: teamWord("step3Title"),
      line: teamWord("step3Line"),
      // The computer with two Sparks.
      pic: `${TEAM_BOT_SVG}<i class="tg-spark tg-spark--big">${icon("elixir")}</i><i class="tg-spark tg-spark--big">${icon("elixir")}</i>`,
    },
  ];
}

export interface TeamGuideOpts {
  /** The player's own crest (their picture in step 1). */
  crest: number;
  /** The last step's button: "Let's go!" before a team battle, "Got it" when only looking. */
  finish: "go" | "gotIt";
  /** The last step's button was tapped. */
  onDone(): void;
}

/**
 * The guide as a card to put on the screen. It reads each step out with
 * Auto (lessons are read as they show); `dispose` stops that.
 */
export function teamGuide(o: TeamGuideOpts): { el: HTMLElement; dispose(): void } {
  const all = steps(o.crest);
  const card = document.createElement("section");
  card.className = "team-guide";
  card.classList.toggle("is-still", reducedMotion());
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", teamWord("guideTitle"));
  const head = document.createElement("h3");
  head.className = "tg-head";
  head.textContent = teamWord("guideTitle");
  const pic = document.createElement("div");
  pic.className = "tg-pic";
  pic.setAttribute("aria-hidden", "true");
  const titleRow = document.createElement("div");
  titleRow.className = "tg-title-row";
  const title = document.createElement("p");
  title.className = "tg-title";
  const line = document.createElement("p");
  line.className = "tg-line";
  const dots = document.createElement("div");
  dots.className = "tg-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < all.length; i++) dots.appendChild(document.createElement("i"));
  const actions = document.createElement("div");
  actions.className = "tg-actions";
  card.append(head, pic, titleRow, line, dots, actions);

  let at = 0;
  let disposed = false;
  const show = (): void => {
    if (disposed) return;
    const s = all[at];
    pic.innerHTML = s.pic;
    title.textContent = s.title;
    line.textContent = s.line;
    card.dataset.step = String(at + 1);
    dots.querySelectorAll("i").forEach((d, i) => d.classList.toggle("is-on", i === at));
    // The speaker reads the step's two lines as they are on screen.
    const say = speakerButton({ id: `team.guide.${at + 1}`, read: () => [title, line], className: "tg-say" });
    titleRow.replaceChildren(title, ...(say ? [say] : []));
    const last = at === all.length - 1;
    const next = button({
      variant: last ? "cta" : "primary",
      size: "lg",
      icon: last ? (o.finish === "go" ? "play" : "check") : undefined,
      label: last ? teamWord(o.finish) : teamWord("next"),
      onClick: () => {
        if (disposed) return;
        if (last) {
          stopAutoReading();
          o.onDone();
          return;
        }
        at++;
        show();
      },
    });
    next.classList.add("tg-next");
    actions.replaceChildren(next);
    // Auto: each step is read as it shows, like a lesson.
    autoRead(`team.guide.${at + 1}`, [title, line], card);
  };
  show();
  return {
    el: card,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopAutoReading();
    },
  };
}
