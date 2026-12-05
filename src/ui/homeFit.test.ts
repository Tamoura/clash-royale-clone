/**
 * Home's Battle tab on a phone (round 6's rough spots):
 * - a short phone (320 x 640) closes up so all three quests show at every
 *   text size in both editions, without touching 390 x 844 or tablets, and
 *   without making any word smaller or any Collect button shorter;
 * - the Season over card is compact: its trophy, title and Collect share the
 *   top row and what else it pays runs the card's width under them, so the
 *   quests stay in view; it keeps all its words and its one tap.
 * The sizes themselves were measured in a browser (notes/features/rough-spots.md).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import type { AppCtx } from "../app/ctx";
import type { InboxItem } from "../meta/inbox";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";

vi.mock("../render3d/scene3d", () => ({ setTowerFlair: () => {}, setTowerLooks: () => {} }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => null }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

const raw = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8") as string;
const noComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Every block of an at-rule whose prelude is exactly `head`. */
function blocks(css: string, head: string): string[] {
  const out: string[] = [];
  for (let at = css.indexOf(head + " {"); at >= 0; at = css.indexOf(head + " {", at + 1)) {
    const open = css.indexOf("{", at);
    let depth = 1;
    let i = open + 1;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    out.push(css.slice(open + 1, i - 1));
  }
  return out;
}

/** The declarations of `selector` in a block of rules, merged in order. */
function decls(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
  }
  return out;
}

const home = noComments(raw("./styles/home.css"));
const rewards = noComments(raw("./styles/rewards.css"));
const PHONE = "@media (max-width: 759.98px), (max-height: 599.98px)";
const SHORT = "@media (max-width: 759.98px) and (max-height: 719.98px), (max-height: 599.98px)";

describe("a short phone's Battle tab: all three quests in view", () => {
  const short = blocks(home, SHORT).join("\n");

  it("applies to short phones only: 390 x 844 and every tablet keep their layout", () => {
    expect(short.length).toBeGreaterThan(0);
    // Phones only (under the tablet width), and only up to 719 px tall: a
    // 390 x 844 phone (844 tall) and a tablet on its side (768 tall, 1024 wide) are outside it.
    expect(SHORT).toContain("(max-width: 759.98px) and (max-height: 719.98px)");
    expect(844).toBeGreaterThan(719.98);
    expect(1024).toBeGreaterThan(759.98);
  });

  it("closes up the parts round the quests", () => {
    expect(decls(short, '.v2-home[data-tab="battle"] .v2-panel').gap).toBe("6px");
    expect(decls(short, ".v2-home .home-battle")["min-height"]).toBe("54px");
    expect(decls(short, ".v2-home .v2-setup-chip")["padding-block"]).toBe("4px");
    expect(decls(short, ".v2-home .quest-board .v2-goal-label")["line-height"]).toBe("1.25");
    expect(decls(short, ".v2-home .quest-board .v2-section-head")["min-height"]).toBe("24px");
  });

  it("closes up Battle and, under it, Play a friend (round 8), Battle still the bigger, both easy to press", () => {
    // Named through the play row, so Battle's own later 68 px rule does not win.
    const battle = decls(short, ".v2-home .home-play-row .home-battle");
    const friend = decls(short, ".v2-home .home-play-row .home-friend");
    expect(battle["min-height"]).toBe("54px");
    expect(battle["line-height"]).toBe("1.1");
    expect(friend["min-height"]).toBe("44px");
    expect(parseFloat(battle["min-height"])).toBeGreaterThan(parseFloat(friend["min-height"]));
    // A row now (icon then words), so the icon keeps a little space from the words.
    expect(decls(short, ".v2-home .home-friend").gap).toBe("var(--sp-1)");
    // Battle's own rule comes later with fewer class names: the play row's rule must outrank it.
    expect(decls(home, ".v2-home .home-battle")["min-height"]).toBe("68px");
  });

  it("while the Season over card waits, the quests come before it (at the biggest text the card pushed every quest under the tab bar)", () => {
    const sel = [
      ".v2-home .v2-panel:has(.rw-inbox) .home-play-row",
      ".v2-home .v2-panel:has(.rw-inbox) .v2-setup-row",
      ".v2-home .v2-panel:has(.rw-inbox) .quest-board",
    ].join(",\n  ");
    expect(short).toContain(`${sel} { order: -1; }`);
    // Only on a short phone: 390 x 844 and tablets keep the card above the quests.
    expect(blocks(home, PHONE).join("\n")).not.toContain("order: -1");
  });

  it("never makes a word smaller, and the quests' Collect buttons stay a full 44 px", () => {
    expect(short).not.toMatch(/font-size|--fs-|--text-scale/);
    // A quest row is at least as tall as its Collect button...
    expect(decls(short, ".v2-home .quest-board .v2-goal")["min-height"]).toBe("44px");
    // ...and the button itself is not touched.
    expect(short).not.toContain(".v2-claim");
    expect(decls(home, ".v2-claim")["min-height"]).toBe("44px");
  });
});

describe("the Season over card is compact", () => {
  it("its trophy, title and Collect share the top row; the leftovers run the card's whole width", () => {
    const card = decls(rewards, ".rw-inbox");
    expect(card.display).toBe("grid");
    expect(card["grid-template-areas"]).toBe('"art title cta" "art sub cta" "more more more" "left left left"');
    expect(decls(rewards, ".rw-inbox__text").display).toBe("contents");
    expect(decls(rewards, ".rw-inbox__text b")["grid-area"]).toBe("title");
    expect(decls(rewards, ".rw-inbox__text .rw-inbox__sub")["grid-area"]).toBe("sub");
    expect(decls(rewards, ".rw-inbox__text .rw-inbox__more")["grid-area"]).toBe("more");
    expect(decls(rewards, ".rw-inbox__left")["grid-area"]).toBe("left");
    expect(decls(rewards, ".rw-inbox__cta")["grid-area"]).toBe("cta");
  });

  it("while it waits on a phone the quest board closes up too", () => {
    const phone = blocks(home, PHONE).join("\n");
    expect(decls(phone, ".v2-home .v2-panel:has(.rw-inbox) .quest-board .v2-goal")["min-height"]).toBe("44px");
    expect(decls(phone, ".v2-home .v2-panel:has(.rw-inbox) .quest-board .v2-goal-label")["line-height"]).toBe("1.25");
  });

  afterEach(() => vi.unstubAllGlobals());

  const item: InboxItem = {
    id: "season-2026-11",
    kind: "season",
    key: "2026-11",
    best: 1340,
    gold: 320,
    left: { tiers: 10, gold: 367, shards: [{ card: "knight", n: 20 }], gifts: ["free", "rare"], flair: 1, emotes: 1, months: ["2026-11"], giftIds: ["g1", "g2"] },
  };

  for (const [ed, tr] of [
    ["Classic", (en: string): string => en],
    ["Golden Age", (_en: string, ar: string): string => ar],
  ] as const) {
    it(`keeps every word and its one tap (${ed})`, async () => {
      installFakeDom();
      // Modules on the way listen on window and read storage at import time.
      const mem = new Map<string, string>();
      const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, length: 0, clear: () => mem.clear() };
      vi.stubGlobal("localStorage", storage);
      vi.stubGlobal("sessionStorage", storage);
      vi.stubGlobal("addEventListener", () => {});
      vi.stubGlobal("removeEventListener", () => {});
      vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
      const { inboxCard } = await import("../meta/rewardsWire");
      const card = inboxCard({ tr } as unknown as AppCtx, item, () => {}) as unknown as FakeElement;
      const part = (cls: string): FakeElement | null => card.querySelector(`.${cls}`);
      expect(part("rw-inbox__title")!.textContent).toBe(tr("Season over!", "انتهى الموسم!"));
      expect(part("rw-inbox__sub")!.textContent).toMatch(tr("best", "أفضل"));
      expect(part("rw-inbox__more")!.textContent).toMatch(tr("rewards waiting", "بانتظارك"));
      expect(part("rw-inbox__left")!.querySelectorAll(".rw-inside__chip")).toHaveLength(4);
      // One tap: the Collect button is the card's only button.
      expect(card.querySelectorAll("button")).toHaveLength(1);
      expect(part("rw-inbox__cta")!.tagName.toLowerCase()).toBe("button");
    });
  }
});

describe("Settings on a 320 x 640 phone (round 8 look-over)", () => {
  it("a volume row keeps its value on the sheet: the slider gives way, not the 100%", () => {
    const row = decls(home, ".v2-set-row");
    const label = decls(home, ".v2-set-row--slider .v2-set-label");
    const range = decls(home, ".v2-set-row--slider .v2-range");
    const value = { ...decls(home, ".v2-set-value"), ...decls(home, ".v2-set-row--slider .v2-set-value") };
    expect(row.gap).toBe("var(--sp-3)"); // 12 px
    expect(label.width).toBe("40%");
    expect(value.flex).toBe("none");
    // The row's inside at 320 px wide, measured: 320 less the sheet's and the row's side padding.
    const inside = 264;
    const need = 0.4 * inside + 2 * 12 + parseFloat(range["min-width"]) + parseFloat(value["min-width"]);
    expect(need).toBeLessThanOrEqual(inside);
  });

  it("a choice too wide for one row (Graphics, Golden Age at 130%) wraps onto a second row inside its box", () => {
    expect(decls(home, ".v2-settings .ui-seg__group")["flex-wrap"]).toBe("wrap");
    // Equal shares where it fits, as before: the options keep their zero basis.
    expect(decls(noComments(raw("./styles/components.css")), ".ui-seg__opt").flex).toBe("1 1 0");
  });
});
