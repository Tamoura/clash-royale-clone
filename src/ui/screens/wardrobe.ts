/**
 * The Tower wardrobe (S36), opened from the Profile tab: trims, banners
 * and crew outfits for your own towers. Looks only: your towers fight the
 * same. Looks are earned on the Trophy Trail, in Challenges and on the
 * Crown Pass (meta/wardrobe.ts); nothing is sold, there is no currency,
 * no grade and no "limited". "Surprise me" picks from the looks you have,
 * at once, with no reveal.
 *
 * Self-contained: the Profile tab only calls wardrobeEntry(); the battle
 * reads the looks through registerWardrobe() (main.ts), which hands them
 * to the towers before every battle and on Home. In a friend game the
 * friend's towers wear the default look on your screen.
 */
import type { AppCtx } from "../../app/ctx";
import { on } from "../../app/hooks";
import { challengesDone } from "../../match/rewards";
import { loadBanners } from "../../meta/fourBanners";
import { keepsakesOwned } from "../../meta/keepsakes";
import { loadGatesBeaten } from "../../meta/adventureProgress";
import { gatekeeperById } from "../../content/adventure";
import { towerFlairUnlocked } from "../../meta/pass";
import {
  LOOK_SLOTS,
  countChallengesWon,
  loadWardrobe,
  looksIn,
  ownsLook,
  resolveLooks,
  saveWardrobe,
  shownIn,
  surpriseMe,
  type Earn,
  type LookDef,
  type LookFacts,
  type LookSlot,
  type TowerLooks,
  type WardrobeChoice,
} from "../../meta/wardrobe";
import { setTowerLooks } from "../../render3d/scene3d";
import { ARABIC } from "../../render3d/theme";
import { button, toast } from "../components";
import { crestPatternArt } from "../crestArt";
import { countAr, fmtNum } from "../i18n";
import { icon } from "../icons";
import { openSheet, sfx } from "./frame";
import "../styles/wardrobe.css";

// ---- Owning and wearing ----------------------------------------------------------

/**
 * What owning looks at, from the progress this tablet has (all of it
 * travels in a save code). Keepsakes (the Eid crest) count in the Golden
 * Age only, so Classic never shows or wears one.
 */
export function wardrobeFacts(ctx: AppCtx): LookFacts {
  const { profile, achievements, season } = ctx.meta;
  return {
    reached: Math.max(profile.trophies, achievements?.counters?.bestTrophies ?? 0, season?.best ?? 0),
    challengesWon: countChallengesWon(challengesDone()),
    passFlair: towerFlairUnlocked(),
    keepsakes: ARABIC ? keepsakesOwned() : [],
    gates: loadGatesBeaten(),
    bannerRuns: loadBanners().done,
  };
}

/** The looks your towers wear now. */
export function currentLooks(ctx: AppCtx): TowerLooks {
  return resolveLooks(loadWardrobe(), wardrobeFacts(ctx));
}

/** Hand your looks to the towers (built afterwards). `friend`: the other side is a friend (default look). */
export function applyLooks(ctx: AppCtx, friend = false): void {
  setTowerLooks(currentLooks(ctx), friend);
}

let registered = false;

/** Give the towers your looks now, before every battle (friend games too) and on Home. Once, from main.ts. */
export function registerWardrobe(ctx: AppCtx): void {
  if (registered) return;
  registered = true;
  applyLooks(ctx);
  on("matchStart", (s) => applyLooks(ctx, s.online));
  on("screen", (s) => {
    if (s.id === "home") applyLooks(ctx);
  });
}

// ---- Words ---------------------------------------------------------------------------

const SLOT_TITLE: Readonly<Record<LookSlot, [string, string]>> = {
  trim: ["Trim", "الزينة"],
  banner: ["Banner", "الراية"],
  outfit: ["Crew outfit", "ملابس الحماة"],
};

/** Where a look is earned, in a few words: [English, Arabic]. */
export function earnWords(e: Earn): [string, string] {
  switch (e.from) {
    case "start":
      return ["Yours from the start", "لك منذ البداية"];
    case "trail":
      return [`Trophy Trail ${fmtNum(e.trophies)}`, `سلّم الكؤوس ${fmtNum(e.trophies)}`];
    case "challenges":
      return [`Win ${fmtNum(e.wins)} challenges`, `اربح ${countAr(e.wins, "challenge", "acc")}`];
    case "pass":
      return ["Crown Pass", "تذكرة التاج"];
    case "keepsake":
      // Never shown before it is given (shownIn); this names it once it is.
      return ["An Eid keepsake", "تذكار العيد"];
    case "gate": {
      // The Gatekeeper who gives it, by name (each edition has its own).
      const g = gatekeeperById(e.gate);
      return [`Beat ${g.name[0]} on the Adventure`, `اهزم ${g.name[1]} في المغامرة`];
    }
    case "banners":
      return e.size === 4 ? ["Finish Four Banners", "أكمل جولة الرايات الأربع"] : ["Finish Two Banners", "أكمل جولة الرايتين"];
  }
}

/** Every way to earn a look, joined with "or". */
export function howToEarn(def: LookDef): [string, string] {
  const words = def.earn.map(earnWords);
  return [words.map((w) => w[0]).join(" or "), words.map((w) => w[1]).join(" أو ")];
}

// ---- Pictures (plain shapes: no writing, no crescent, no sign) ------------------------

const TEAM_BLUE = "#3b82f6";
const CREAM = "#f6ecd6";
const GOLD = "#f2c14e";
const INK = 'stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round"';

/** Each trim's colour (and whether it has the spire finials and the ruby). */
const TRIM_ART: Readonly<Record<string, { color: string; spire: boolean; ruby: boolean }>> = {
  stone: { color: "#cfc7b8", spire: false, ruby: false },
  gold: { color: GOLD, spire: true, ruby: false },
  ruby: { color: GOLD, spire: true, ruby: true },
  copper: { color: "#c87a46", spire: true, ruby: false },
  marble: { color: "#f1ede4", spire: true, ruby: false },
  bronze: { color: "#b08d57", spire: true, ruby: false },
  silver: { color: "#c9ced6", spire: true, ruby: false },
  jade: { color: "#5fae86", spire: true, ruby: false },
  emerald: { color: "#2fa36b", spire: true, ruby: false },
};

/** Each outfit's cloth (the usual is the crew's own cream). */
const OUTFIT_ART: Readonly<Record<string, string>> = {
  usual: "#f2ead8",
  forest: "#3f8a3c",
  sea: "#1f8f86",
  plum: "#8a4a9c",
  olive: "#7a8a2e",
  violet: "#7b52c4",
};

/** A banner's pattern over the team cloth, centred at (cx, cy), `s` its scale. */
function patternArt(id: string, cx: number, cy: number, s: number): string {
  const r = (n: number): number => Math.round(n * 100) / 100;
  switch (id) {
    case "stripes":
      return [-1, 1].map((d) => `<rect fill="${CREAM}" x="${r(cx - 7 * s)}" y="${r(cy + d * 4 * s - 1.2 * s)}" width="${r(14 * s)}" height="${r(2.4 * s)}" rx="${r(0.6 * s)}"/>`).join("");
    case "diamonds":
      return [-1, 0, 1]
        .map((d) => {
          const y = cy + d * 5 * s;
          return `<path fill="${GOLD}" ${INK} stroke-width="${r(0.8 * s)}" d="M${r(cx)} ${r(y - 2.4 * s)}l${r(1.8 * s)} ${r(2.4 * s)}-${r(1.8 * s)} ${r(2.4 * s)}-${r(1.8 * s)}-${r(2.4 * s)}z"/>`;
        })
        .join("");
    case "chevrons":
      return [-1, 1]
        .map((d) => {
          const y = cy + d * 3.6 * s + 1.5 * s;
          return `<path fill="none" stroke="${CREAM}" stroke-width="${r(2.2 * s)}" stroke-linecap="round" stroke-linejoin="round" d="M${r(cx - 5 * s)} ${r(y)}l${r(5 * s)}-${r(3.6 * s)} ${r(5 * s)} ${r(3.6 * s)}"/>`;
        })
        .join("");
    case "tree":
      if (ARABIC) {
        // A date palm: a trunk and five fronds.
        const fronds = [-60, -30, 0, 30, 60]
          .map((a) => {
            const rad = (a * Math.PI) / 180;
            return `<path fill="none" stroke="${CREAM}" stroke-width="${r(1.8 * s)}" stroke-linecap="round" d="M${r(cx)} ${r(cy - 3 * s)}q${r(Math.sin(rad) * 3 * s)} ${r(-3 * s)} ${r(Math.sin(rad) * 6.5 * s)} ${r(-Math.cos(rad) * 4 * s + 2 * s)}"/>`;
          })
          .join("");
        return `<path fill="none" stroke="#d9b77a" stroke-width="${r(1.8 * s)}" stroke-linecap="round" d="M${r(cx)} ${r(cy + 7 * s)}q${r(0.8 * s)} ${r(-5 * s)} 0 ${r(-10 * s)}"/>${fronds}`;
      }
      // A fir: three tiers and a trunk.
      return (
        `<rect fill="#d9b77a" x="${r(cx - 1 * s)}" y="${r(cy + 4 * s)}" width="${r(2 * s)}" height="${r(3 * s)}"/>` +
        [
          [4, 6],
          [0, 5],
          [-4, 4],
        ]
          .map(([dy, w]) => `<path fill="${CREAM}" d="M${r(cx)} ${r(cy + (dy - 4) * s)}l${r(w * s)} ${r(5 * s)}h-${r(2 * w * s)}z"/>`)
          .join("")
      );
    case "crest":
      return crestPatternArt(cx, cy, s);
    case "kite":
      // A kite (the last Gatekeeper's look, S38): a cream diamond with one
      // gold cross-stick (as the towers draw it: never two crossed sticks,
      // which would read as a cross), and a ribbon tail with two little bows.
      return (
        `<path fill="${CREAM}" ${INK} stroke-width="${r(0.7 * s)}" d="M${r(cx)} ${r(cy - 6 * s)}l${r(3.6 * s)} ${r(4.4 * s)}-${r(3.6 * s)} ${r(5.6 * s)}-${r(3.6 * s)}-${r(5.6 * s)}z"/>` +
        `<path fill="none" stroke="${GOLD}" stroke-width="${r(0.7 * s)}" d="M${r(cx - 3.6 * s)} ${r(cy - 1.6 * s)}h${r(7.2 * s)}"/>` +
        `<path fill="none" stroke="${CREAM}" stroke-width="${r(0.9 * s)}" stroke-linecap="round" d="M${r(cx)} ${r(cy + 4 * s)}q${r(2 * s)} ${r(1.5 * s)} 0 ${r(3 * s)}t0 ${r(3 * s)}"/>` +
        `<path fill="${GOLD}" d="M${r(cx - 1.2 * s)} ${r(cy + 5.2 * s)}h${r(2.4 * s)}l-${r(1.2 * s)} ${r(1.2 * s)}z"/>`
      );
    case "pennants":
      // Two small cream pennants on gold staffs (Four Banners, S41).
      return [-1, 1]
        .map((d) => {
          const x = cx + d * 3.4 * s - 1.6 * s;
          return (
            `<rect fill="${GOLD}" x="${r(x - 0.5 * s)}" y="${r(cy - 4.5 * s)}" width="${r(1 * s)}" height="${r(9 * s)}"/>` +
            `<path fill="${CREAM}" d="M${r(x + 0.5 * s)} ${r(cy - 4.5 * s)}l${r(4.2 * s)} ${r(2.2 * s)}-${r(4.2 * s)} ${r(2.2 * s)}z"/>`
          );
        })
        .join("");
    case "quarters":
      // Four squares, two cream and two gold (Four Banners, S41), edge to
      // edge: a gap between them would show the cloth as a thin cross.
      return [
        [-1, -1, CREAM],
        [1, -1, GOLD],
        [-1, 1, GOLD],
        [1, 1, CREAM],
      ]
        .map(([dx, dy, fill]) => `<rect fill="${fill}" x="${r(cx + (Number(dx) < 0 ? -4 : 0) * s)}" y="${r(cy + (Number(dy) < 0 ? -4 : 0) * s)}" width="${r(4 * s)}" height="${r(4 * s)}"/>`)
        .join("");
    default:
      // The usual banner: a gold lozenge on a Classic side tower, plain cloth in the Golden Age.
      return ARABIC
        ? ""
        : `<path fill="${GOLD}" ${INK} stroke-width="${r(0.8 * s)}" d="M${r(cx)} ${r(cy - 4 * s)}l${r(3 * s)} ${r(4 * s)}-${r(3 * s)} ${r(4 * s)}-${r(3 * s)}-${r(4 * s)}z"/>`;
  }
}

/** A team banner with its pattern: a cloth with swallow tails under a gold rod. */
function bannerArt(id: string, x: number, y: number, w: number, h: number): string {
  const s = w / 16;
  return (
    `<rect fill="${GOLD}" x="${x - 2}" y="${y - 2}" width="${w + 4}" height="2.4" rx="1.2"/>` +
    `<path fill="${TEAM_BLUE}" ${INK} d="M${x} ${y}h${w}v${h}l-${w / 4} -${w / 5} -${w / 4} ${w / 5} -${w / 4} -${w / 5} -${w / 4} ${w / 5}z"/>` +
    patternArt(id, x + w / 2, y + h * 0.48, s)
  );
}

/**
 * A crew figure from behind, as the battle shows your own: team hood,
 * outfit cloth and, in an outfit, its wide mantle round the base of the
 * head (cast/outfits.ts outfitMantle), wider than the head as in battle.
 */
function crewArt(outfit: string, cx: number, top: number, s: number): string {
  const cloth = OUTFIT_ART[outfit] ?? OUTFIT_ART.usual;
  const mantle =
    outfit === "usual"
      ? ""
      : `<path class="v2-wardrobe-mantle" fill="${cloth}" ${INK} d="M${cx - 5 * s} ${top + 11 * s}h${10 * s}q${5 * s} ${3 * s} ${6 * s} ${7 * s}q-${11 * s} ${3 * s} -${22 * s} 0q${1 * s} -${4 * s} ${6 * s} -${7 * s}z"/>`;
  return (
    `<path fill="${cloth}" ${INK} d="M${cx - 8 * s} ${top + 24 * s}q0 -${11 * s} ${8 * s} -${11 * s}q${8 * s} 0 ${8 * s} ${11 * s}z"/>` +
    mantle +
    `<circle fill="${TEAM_BLUE}" ${INK} cx="${cx}" cy="${top + 7 * s}" r="${6.5 * s}"/>`
  );
}

/** The whole tower in a set of looks: trim, banner and crew. */
export function towerArt(looks: TowerLooks): string {
  const t = TRIM_ART[looks.trim] ?? TRIM_ART.stone;
  const stone = "#b9b2a6";
  const roof = (x: number): string =>
    ARABIC
      ? `<path fill="${TEAM_BLUE}" ${INK} d="M${x - 7} 34q0 -10 7 -14q7 4 7 14z"/>`
      : `<path fill="${TEAM_BLUE}" ${INK} d="M${x - 7} 34l7 -16 7 16z"/>`;
  const finial = (x: number, y: number): string =>
    t.spire ? `<path fill="${t.color}" ${INK} d="M${x - 1.4} ${y}l1.4 -7 1.4 7z"/>` : `<circle fill="${GOLD}" ${INK} cx="${x}" cy="${y - 1}" r="2"/>`;
  return (
    `<svg class="v2-wardrobe-art" viewBox="0 0 96 96" aria-hidden="true" focusable="false">` +
    `<rect fill="${stone}" ${INK} x="16" y="40" width="64" height="52" rx="2"/>` +
    `<rect fill="${t.color}" ${INK} x="14" y="58" width="68" height="4" rx="1"/>` +
    [16, 34, 52, 70].map((x) => `<rect fill="${stone}" ${INK} x="${x}" y="33" width="10" height="9"/><rect fill="${t.color}" x="${x}" y="33" width="10" height="2.4"/>`).join("") +
    roof(14) +
    finial(14, ARABIC ? 20 : 18) +
    roof(82) +
    finial(82, ARABIC ? 20 : 18) +
    (t.ruby ? `<circle fill="#d61f4a" ${INK} cx="48" cy="60" r="2.6"/>` : "") +
    crewArt(looks.outfit, 48, 6, 1.1) +
    bannerArt(looks.banner, 38, 66, 20, 22) +
    `</svg>`
  );
}

/** A small picture of one look, for its button. */
export function lookArt(slot: LookSlot, id: string): string {
  let body = "";
  if (slot === "trim") {
    const t = TRIM_ART[id] ?? TRIM_ART.stone;
    body =
      `<rect fill="#b9b2a6" ${INK} x="8" y="22" width="32" height="22" rx="1.5"/>` +
      `<rect fill="${t.color}" ${INK} x="6" y="28" width="36" height="5" rx="1"/>` +
      [8, 20, 32].map((x) => `<rect fill="#b9b2a6" ${INK} x="${x}" y="15" width="8" height="8"/><rect fill="${t.color}" ${INK} x="${x}" y="13" width="8" height="3"/>`).join("") +
      (t.spire ? `<path fill="${t.color}" ${INK} d="M22.4 13l1.6 -9 1.6 9z"/>` : "") +
      (t.ruby ? `<circle fill="#d61f4a" ${INK} cx="24" cy="30.5" r="2.4"/>` : "");
  } else if (slot === "banner") {
    body = bannerArt(id, 14, 8, 20, 30);
  } else {
    body = crewArt(id, 24, 8, 1.4);
  }
  return `<svg class="v2-look-art" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
}

// ---- The sheet -------------------------------------------------------------------------

/** The wardrobe sheet: a picture of your towers, Surprise me, and the three kinds of look. */
export function openWardrobe(ctx: AppCtx, onChange: () => void = () => undefined): void {
  const { tr } = ctx;
  const content = document.createElement("div");
  content.className = "v2-wardrobe";

  const head = document.createElement("div");
  head.className = "v2-wardrobe-head";
  const art = document.createElement("div");
  art.className = "v2-wardrobe-preview";
  head.appendChild(art);
  const side = document.createElement("div");
  side.className = "v2-wardrobe-side";
  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = tr("Looks only: your towers fight the same.", "للمظهر فقط: أبراجك تقاتل كما هي.");
  side.appendChild(hint);
  const surprise = button({
    variant: "secondary",
    icon: "sparkle",
    label: tr("Surprise me", "فاجئني"),
    ariaLabel: tr("Surprise me: pick from your looks", "فاجئني: اختر من مظاهرك"),
    onClick: () => {
      const facts = wardrobeFacts(ctx);
      const next = surpriseMe(currentLooks(ctx), facts);
      wear({ trim: next.trim, banner: next.banner, outfit: next.outfit });
    },
  });
  surprise.classList.add("v2-wardrobe-surprise");
  side.appendChild(surprise);
  head.appendChild(side);
  content.appendChild(head);

  const groups = document.createElement("div");
  groups.className = "v2-wardrobe-groups";
  content.appendChild(groups);

  /** Store a choice, dress the towers, and redraw the sheet (no animation). */
  const wear = (choice: WardrobeChoice): void => {
    saveWardrobe({ ...loadWardrobe(), ...choice });
    sfx(ctx, "uiTap");
    applyLooks(ctx);
    ctx.scene.refreshTowerLooks?.();
    paint();
    onChange();
  };

  const paint = (): void => {
    const facts = wardrobeFacts(ctx);
    const now = currentLooks(ctx);
    art.innerHTML = towerArt(now);
    groups.innerHTML = "";
    for (const slot of LOOK_SLOTS) {
      const g = document.createElement("section");
      g.className = `v2-wardrobe-group v2-wardrobe-group--${slot}`;
      const h = document.createElement("h3");
      h.textContent = tr(...SLOT_TITLE[slot]);
      g.appendChild(h);
      const row = document.createElement("div");
      row.className = "v2-wardrobe-row";
      row.setAttribute("role", "radiogroup");
      row.setAttribute("aria-label", tr(...SLOT_TITLE[slot]));
      for (const def of shownIn(slot, facts)) {
        const owned = ownsLook(def, facts);
        const chosen = now[slot] === def.id;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "v2-look" + (owned ? "" : " is-unearned") + (chosen ? " is-chosen" : "");
        b.dataset.slot = slot;
        b.dataset.look = def.id;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(chosen));
        b.tabIndex = chosen ? 0 : -1;
        b.innerHTML = lookArt(slot, def.id) + (chosen ? icon("check", "v2-look-check") : "");
        const name = document.createElement("span");
        name.className = "v2-look-name";
        name.textContent = tr(...def.name);
        b.appendChild(name);
        const [how, howAr] = howToEarn(def);
        if (!owned) {
          b.setAttribute("aria-disabled", "true");
          const where = document.createElement("small");
          where.className = "v2-look-how";
          where.textContent = tr(how, howAr);
          b.appendChild(where);
          b.setAttribute("aria-label", tr(`${def.name[0]}: ${how}`, `${def.name[1]}: ${howAr}`));
        }
        b.addEventListener("click", () => {
          if (!owned) {
            // Not yet: say where it comes from, gently. Nothing changes.
            sfx(ctx, "uiTap");
            toast(tr(`${def.name[0]}: ${how}.`, `${def.name[1]}: ${howAr}.`), "accent");
            return;
          }
          if (chosen) return;
          wear({ [slot]: def.id } as WardrobeChoice);
        });
        row.appendChild(b);
      }
      g.appendChild(row);
      groups.appendChild(g);
    }
  };
  paint();
  openSheet({ title: tr("Tower wardrobe", "خزانة الأبراج"), content, className: "v2-wardrobe-sheet" });
}

/** The Profile tab's way in: a card with a picture of your towers as they look now. */
export function wardrobeEntry(ctx: AppCtx, onChange: () => void = () => undefined): HTMLButtonElement {
  const { tr } = ctx;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "v2-feature-card v2-feature-card--wardrobe";
  const pic = document.createElement("span");
  pic.className = "v2-feature-icon v2-wardrobe-mini";
  pic.innerHTML = towerArt(currentLooks(ctx));
  const text = document.createElement("span");
  text.className = "v2-feature-text";
  const big = document.createElement("b");
  big.textContent = tr("Tower wardrobe", "خزانة الأبراج");
  const small = document.createElement("small");
  small.textContent = tr("Trims, banners and outfits for your towers", "زينة ورايات وملابس لأبراجك");
  text.append(big, small);
  b.append(pic, text);
  b.insertAdjacentHTML("beforeend", icon("back", "v2-chev"));
  b.addEventListener("click", () => {
    sfx(ctx, "uiTap");
    openWardrobe(ctx, () => {
      pic.innerHTML = towerArt(currentLooks(ctx));
      onChange();
    });
  });
  return b;
}

/** Every look's words (the guards read them): names, slot titles and where each is earned. */
export function wardrobeWords(): [string, string][] {
  const out: [string, string][] = Object.values(SLOT_TITLE).map((w) => [w[0], w[1]]);
  for (const slot of LOOK_SLOTS) {
    for (const def of looksIn(slot)) {
      out.push([def.name[0], def.name[1]]);
      out.push(howToEarn(def));
    }
  }
  return out;
}
