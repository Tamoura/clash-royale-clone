import { describe, expect, it } from "vitest";
import { ICON_NAMES, icon, type IconName } from "./icons";

describe("icons", () => {
  it("every name renders an inline SVG", () => {
    expect(ICON_NAMES.length).toBeGreaterThan(50);
    for (const name of ICON_NAMES) {
      const svg = icon(name);
      expect(svg.startsWith("<svg"), name).toBe(true);
      expect(svg.endsWith("</svg>"), name).toBe(true);
      expect(svg).not.toContain("undefined");
    }
  });

  it("includes the revamp set and all twelve crests", () => {
    const wanted: IconName[] = [
      "elixir", "check", "lock", "back", "settings", "share", "copy", "handshake", "save",
      "bolt", "wrench", "shuffle", "heart", "upgrade", "flag", "music", "sfx", "wifi",
      "crown-filled", "crown-empty", "skull", "wing", "snow", "trophy", "chest", "gift",
      "coin", "play", "pause", "home", "info", "star",
    ];
    for (let i = 0; i < 12; i++) wanted.push(`crest-${i}` as IconName);
    for (const name of wanted) expect(ICON_NAMES).toContain(name);
  });

  it("has the battle-clarity glyphs (replay speed, KING charging)", () => {
    for (const name of ["fast", "hourglass", "tv", "clock", "flag"] as IconName[]) expect(ICON_NAMES).toContain(name);
  });

  it("has the placement glyphs (verdict pip, lane opened)", () => {
    for (const name of ["place-yes", "place-no", "place-wait", "unlock"] as IconName[]) expect(ICON_NAMES).toContain(name);
    expect(icon("place-yes")).toContain("var(--pip-yes");
  });

  it("has the card info stat pictures and the deck pace pictures", () => {
    for (const name of ["heart", "sword", "boot", "bow", "target", "feet", "wing", "tower", "turtle", "rabbit"] as IconName[]) {
      expect(ICON_NAMES).toContain(name);
    }
  });

  it("the stat and pace pictures never give one SVG element the same attribute twice", () => {
    for (const name of ["boot", "bow", "feet", "turtle", "rabbit"] as IconName[]) {
      for (const tag of icon(name).match(/<[a-z]+\s[^>]*>/g) ?? []) {
        const attrs = [...tag.matchAll(/\s([a-z-]+)=/g)].map((m) => m[1]);
        expect(new Set(attrs).size, `${name}: ${tag}`).toBe(attrs.length);
      }
    }
  });

  it("the Studio's How many pictures draw the number: one head, three, five, all inside the box", () => {
    const heads = (name: IconName): number => (icon(name).match(/<circle\b/g) ?? []).length;
    expect(["person", "people-3", "people-5"].map((n) => heads(n as IconName))).toEqual([1, 3, 5]);
    for (const name of ["person", "people-3", "people-5"] as IconName[]) {
      for (const tag of icon(name).match(/<[a-z]+\s[^>]*>/g) ?? []) {
        const attrs = [...tag.matchAll(/\s([a-z-]+)=/g)].map((m) => m[1]);
        expect(new Set(attrs).size, `${name}: ${tag}`).toBe(attrs.length);
      }
      // Every head and shoulder stays within the 24 x 24 box (plus half the 1.6 outline).
      for (const m of icon(name).matchAll(/cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)) {
        const [x, y, r] = [Number(m[1]), Number(m[2]), Number(m[3])];
        expect(x - r, name).toBeGreaterThanOrEqual(0.8);
        expect(x + r, name).toBeLessThanOrEqual(23.2);
        expect(y - r, name).toBeGreaterThanOrEqual(0.8);
      }
      const bodies = [...icon(name).matchAll(/d="M([\d.]+) ([\d.]+)a([\d.]+) [\d.]+ 0 0 1 ([\d.]+) 0z"/g)];
      expect(bodies.length, name).toBe(heads(name)); // a body under every head
      for (const m of bodies) {
        const [x0, foot, , w] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
        expect(x0, name).toBeGreaterThanOrEqual(0.8);
        expect(x0 + w, name).toBeLessThanOrEqual(23.2);
        expect(foot, name).toBeLessThanOrEqual(23.2);
      }
    }
  });

  it("has no dice picture: dice look like gambling (round 5)", () => {
    expect(ICON_NAMES as string[]).not.toContain("dice");
    for (const name of ICON_NAMES) expect(icon(name), name).not.toMatch(/dice/i);
  });

  it("has a big X for every sheet", () => {
    expect(ICON_NAMES).toContain("close");
  });

  it("passes the extra class through", () => {
    expect(icon("back", "icon-back")).toContain('class="ui-icon icon-back"');
  });
});
