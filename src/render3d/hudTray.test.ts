/**
 * The hand tray a young child can use (round 4, S27): a Next card about
 * 52 x 64 px on a phone with its label and an arrow into the hand, a chat
 * bubble with a 48 x 48 px touch area up off the corner where palms rest,
 * your King's face in the KING ring in a rim of your team's colour with
 * the power's icon as a badge, and a gentle pulse once it is charged. The
 * side column holding the bubble and Next fits in the tray's height, so the
 * tray never grows over the board.
 *
 * The Hud runs in the fake DOM (as in hudPress.test.ts); the stylesheet is
 * read from disk (Vitest blanks stylesheet imports).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { createBattle as newBattle, type BattleState } from "../game/battle";
import type { AbilityId } from "../game/abilities";
import { installFakeDom, type FakeDocument, type FakeElement } from "../ui/fakeDom.testkit";
import { NEXT_PHONE, cardHeight, tallLayout } from "../ui/layout";
import type { Hud } from "./hud";

const face = vi.hoisted(() => ({ canvas: null as unknown }));
vi.mock("./cardportraits", () => ({ cardPortrait: () => null, kingPortrait: () => face.canvas }));

const hudCss: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of the first rule whose selector list holds exactly `selector`. */
function rule(selector: string): Record<string, string> {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(hudCss); m; m = re.exec(hudCss)) {
    const selectors = m[1].split(",").map((s) => s.trim().replace(/\s+/g, " "));
    if (!selectors.includes(selector)) continue;
    const out: Record<string, string> = {};
    for (const decl of m[2].split(";")) {
      const i = decl.indexOf(":");
      if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim().replace(/\s+/g, " ");
    }
    return out;
  }
  throw new Error(`no rule for ${selector}`);
}
const px = (value: string): number[] => [...value.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));

/** A battle with your King's power chosen (or none). */
const createBattle = (o: { abilities?: { player?: AbilityId } } = {}): BattleState => newBattle(undefined, undefined, {}, 1, {}, o.abilities ?? {});

let doc: FakeDocument;
let HudClass: typeof Hud;
// The Hud's own copies (each test loads fresh modules, so the prefs it listens to are these).
let setPrefs: typeof import("../ui/prefs").setPrefs;
let teamCss: typeof import("./teamColors").teamCss;
let tr: typeof import("../ui/i18n").tr;

function mount(battle: BattleState): Hud {
  const top = doc.createElement("div");
  const bottom = doc.createElement("div");
  const overlay = doc.createElement("div");
  doc.body.append(top, bottom, overlay);
  const hud: Hud = new HudClass(top as never, bottom as never, overlay as never, {
    onSelectCard: () => {},
    onDeployAt: () => {},
    onRestart: () => {},
  });
  hud.update(battle, "player");
  return hud;
}

beforeEach(async () => {
  vi.resetModules();
  HudClass = (await import("./hud")).Hud;
  setPrefs = (await import("../ui/prefs")).setPrefs;
  teamCss = (await import("./teamColors")).teamCss;
  tr = (await import("../ui/i18n")).tr;
  doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  face.canvas = Object.assign(doc.createElement("canvas"), { width: 160, height: 160 });
});

afterEach(() => {
  setPrefs({ teamPalette: "default" });
  vi.unstubAllGlobals();
});

describe("the Next card", () => {
  it("names the next card, and keeps its arrow into the hand when the card changes", () => {
    const b = createBattle();
    const hud = mount(b);
    const next = doc.querySelector(".hud-next")!;
    expect(next.querySelector(".hud-next-label")!.textContent).toBe(tr("Next", "التالية"));
    const art = next.querySelector(".hud-next-art")!;
    const arrow = art.querySelector(".hud-next-arrow")!;
    expect(arrow.getAttribute("aria-hidden")).toBe("true");
    expect(arrow.innerHTML).toContain("<svg");
    const first = art.querySelector("canvas");
    expect(first).not.toBeNull();
    expect(next.getAttribute("aria-label")!.startsWith(tr("Next: ", "التالية: "))).toBe(true);
    // Play the first card: the queue moves on and the art is redrawn; the arrow stays.
    const id = b.player.hand.cards[0];
    b.player.hand = { cards: [b.player.hand.queue[0], ...b.player.hand.cards.slice(1)], queue: [...b.player.hand.queue.slice(1), id] };
    hud.update(b, "player");
    expect(art.querySelectorAll("canvas")).toHaveLength(1);
    expect(art.querySelector("canvas")).not.toBe(first);
    expect(art.querySelector(".hud-next-arrow")).toBe(arrow);
  });

  it("is about 52 x 64 px on a phone, its label 12px or more, and fits the side column under the chat bubble", () => {
    const lay = tallLayout(390, 844);
    expect(lay.nextW).toBe(NEXT_PHONE);
    expect(NEXT_PHONE).toBe(52);
    const canvas = rule("#hud.v2 .hud-next-art canvas");
    expect(canvas.height).toBe("min(calc(var(--nw) * 1.25), calc(var(--ch) - 12px))");
    expect(canvas["aspect-ratio"]).toBe("4 / 5");
    expect(Math.min(lay.nextW * 1.25, lay.cardH - 12)).toBeCloseTo(64.9, 1);
    // The label: the scale's smallest step (12px, 13px in the Golden Age), at most 14px.
    expect(rule("#hud.v2 .hud-next-label")["font-size"]).toBe("min(var(--fs-xs), 14px)");
    // The column: the bubble (44px, raised 6px into the tray's padding, round
    // 10) sits 3px on the card's top, in the rail's row, its gap and the cards' row.
    const tray = rule("#hud.v2");
    expect(tray["grid-template-areas"]).toBe('"side elixir elixir" "side hand king"');
    const [rail] = px(tray["grid-template-rows"]);
    const [rowGap] = px(tray.gap);
    const bubble = px(rule(".hud-v2 .emote-bar .emote-toggle").height)[0];
    const raised = -px(rule(':root:not([data-layout="wide"]) .hud-v2 .emote-bar')["margin-top"])[0];
    const onCard = 3;
    expect(bubble).toBe(44);
    expect(raised).toBe(6);
    expect(rail + rowGap - (bubble - raised - onCard)).toBe(-12);
    expect(rule("#hud.v2 .hud-next")["grid-area"]).toBe("side");
    expect(rule("#hud.v2 .hud-next")["align-self"]).toBe("end");
    // Everywhere a tall tray is drawn, the card fits under the bubble and is never squeezed under 36px wide.
    for (const [w, h] of [[280, 653], [320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [768, 1024], [820, 1180]]) {
      const t = tallLayout(w, h);
      const art = Math.min(t.nextW * 1.25, cardHeight(t.cardW) - 12);
      expect(bubble - raised - onCard + art, `${w}x${h}`).toBeLessThanOrEqual(rail + rowGap + t.cardH + 1e-9);
      expect(t.nextW, `${w}x${h}`).toBeGreaterThanOrEqual(36);
    }
  });

  it("the side panels: a 64px card, its arrow turned toward the hand", () => {
    expect(px(rule(':root[data-layout="wide"] #hud.v2 .hud-next-art canvas').height)).toEqual([64]);
    expect(px(rule(':root[data-layout="wide"][data-panel="stacked"] #hud.v2 .hud-next-art canvas').height)).toEqual([64]);
    expect(rule(':root[data-layout="wide"] #hud.v2 .hud-next-arrow').transform).toBe("rotate(-90deg)");
    expect(rule(':root[data-layout="wide"][data-panel="stacked"] #hud.v2 .hud-next-arrow').transform).toBe("rotate(90deg)");
  });
});

describe("the chat bubble", () => {
  it("is at least 44 x 44 to the eye on every phone (round 10: it was 30 px tall)", () => {
    const toggle = rule(".hud-v2 .emote-bar .emote-toggle");
    expect(toggle.width).toBe("max(44px, min(var(--nw), 56px))");
    expect(px(toggle.height)).toEqual([44]);
    // It stays above the Next card it rests on, and above the faces' tray.
    expect(Number(toggle["z-index"])).toBeGreaterThan(Number(rule(".hud-v2 .emote-tray")["z-index"]));
    for (const [w, h] of [[320, 568], [320, 640], [360, 740], [390, 844], [768, 1024]]) {
      const t = tallLayout(w, h);
      expect(Math.max(44, Math.min(t.nextW, 56)), `${w}x${h}`).toBeGreaterThanOrEqual(44);
      // Wider than its column on a 320 px phone, it stays inside the gutter, off the Sparks rail.
      const over = (Math.max(44, Math.min(t.nextW, 56)) - t.nextW) / 2;
      expect(over, `${w}x${h}`).toBeLessThanOrEqual(Math.min(t.gutter, t.gap));
    }
  });

  it("has a 48 x 48 touch area, at the top of the side column, inside the tray", () => {
    const hit = rule(".hud-v2 .emote-bar .emote-toggle::after");
    expect(px(hit.width)[0]).toBeGreaterThanOrEqual(48);
    expect(px(hit.height)[0]).toBeGreaterThanOrEqual(48);
    const bar = rule(".hud-v2 .emote-bar");
    expect(bar["grid-area"]).toBe("side");
    expect(bar["align-self"]).toBe("start");
    // What reaches over the bubble stays within the tray's top padding and border, off the board.
    const tray = rule("#hud.v2");
    const [padTop] = px(tray.padding);
    const [border] = px(tray["border-top-width"]);
    const bubble = px(rule(".hud-v2 .emote-bar .emote-toggle").height)[0];
    const raised = -px(rule(':root:not([data-layout="wide"]) .hud-v2 .emote-bar')["margin-top"])[0];
    expect(raised + (px(hit.height)[0] - bubble) / 2).toBeLessThanOrEqual(padTop + border);
  });

  it("in the side panels: 48 x 48, raised 24px off the corner, under KING", () => {
    const bar = rule(':root[data-layout="wide"] .hud-v2 .emote-bar');
    expect(bar.bottom).toBe("calc(max(12px, env(safe-area-inset-bottom)) + 24px)");
    const toggle = rule(':root[data-layout="wide"] .hud-v2 .emote-bar .emote-toggle');
    expect(px(toggle.width)).toEqual([48]);
    expect(px(toggle.height)).toEqual([48]);
    const king = rule(':root[data-layout="wide"] #hud.v2 .hud-ability');
    expect(px(king.bottom)[1]).toBeGreaterThanOrEqual(24 + 48 + 8);
  });
});

describe("KING", () => {
  it("shows your King's face in a rim of your team's colour, with the power's icon as a badge", () => {
    const b = createBattle({ abilities: { player: "rally" } });
    mount(b);
    const btn = doc.querySelector(".hud-ability")!;
    expect(btn.hidden).toBe(false);
    expect(btn.classList.contains("has-face")).toBe(true);
    expect(btn.querySelector(".hud-ability-face canvas")).not.toBeNull();
    expect(btn.querySelector(".hud-ability-face")!.getAttribute("aria-hidden")).toBe("true");
    expect(btn.querySelector(".hud-ability-icon")!.innerHTML).toContain("<svg");
    expect((btn as FakeElement).style["--king-rim"]).toBe(teamCss("player", "main"));
    // The colour-blind palette repaints the rim.
    setPrefs({ teamPalette: "cb" });
    expect((btn as FakeElement).style["--king-rim"]).toBe(teamCss("player", "main", "cb"));
    expect(teamCss("player", "main", "cb")).not.toBe(teamCss("player", "main", "default"));
    // The badge sits on the ring; the face fills it.
    const badge = rule("#hud.v2 .hud-ability.has-face .hud-ability-icon");
    expect(badge.position).toBe("absolute");
    expect(px(badge.width)).toEqual([22]);
    expect(rule("#hud.v2 .hud-ability.has-face .hud-ability-face")["box-shadow"]).toBe("0 0 0 2px var(--king-rim, var(--team-player))");
  });

  it("without a face (no WebGL for the capture) keeps the power's icon in the middle", () => {
    face.canvas = null;
    mount(createBattle({ abilities: { player: "restore" } }));
    const btn = doc.querySelector(".hud-ability")!;
    expect(btn.classList.contains("has-face")).toBe(false);
    expect(btn.querySelector(".hud-ability-face canvas")).toBeNull();
    expect(btn.querySelector(".hud-ability-icon")!.innerHTML).toContain("<svg");
  });

  it("pulses gently once charged, and not with reduced motion", () => {
    const b = createBattle({ abilities: { player: "salvo" } });
    const hud = mount(b);
    const btn = doc.querySelector(".hud-ability")!;
    expect(btn.classList.contains("ready")).toBe(false);
    b.player.abilityCharge = 1;
    hud.update(b, "player");
    expect(btn.classList.contains("ready")).toBe(true);
    expect(rule("#hud.v2 .hud-ability.ready").animation).toBe("hudKingPulse 1.4s ease-in-out infinite");
    expect(hudCss).toMatch(/:root\[data-reduce-motion\] #hud\.v2 \.hud-ability\.ready/);
    // The KING's selector opens the reduced-motion block (alone now: the old "Open chest" glow beside it is gone).
    expect(hudCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*#hud\.v2 \.hud-ability\.ready\s*[,{]/);
  });
});
