/**
 * The "For grown-ups" card and the privacy page say the same, true things
 * (S51): every privacy line of the card is on the page in both languages,
 * the contact line shows only once one is set, and the facts the card
 * states are checked against the code they describe.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTACT_MARKS, contactLine, fillContact } from "../app/contact";
import { DEFAULT_DECK } from "../game/cards";
import { buildOnlineBattle } from "../net/session";
import { ACCESS, BACKUP, CARD_LINES, CONTACT_LEAD, FREE, FRIENDS_ONLY, OFFLINE, ON_TABLET, SERVER } from "./grownUpsWords";
import { PRIVACY_AR } from "./screens/grownUps";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);
const page = readFileSync(`${ROOT}public/privacy.html`, "utf8") as string;
const relay = readFileSync(`${ROOT}server/relay.ts`, "utf8") as string;

/** The page's visible text: tags and comments gone, entities read. */
function pageText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
}

describe("the privacy page says what the card says", () => {
  const text = pageText(page);

  it("has every privacy line of the card, word for word, in English and in Arabic", () => {
    for (const [en, ar] of [FREE, OFFLINE, BACKUP, SERVER, FRIENDS_ONLY, ON_TABLET]) {
      expect(text, en).toContain(en);
      expect(text, ar).toContain(ar);
    }
  });

  it("has an English half and a right-to-left Arabic half", () => {
    expect(page).toMatch(/<section lang="en" dir="ltr">/);
    // The Golden Age opens the page at its Arabic half (grownUps.ts PRIVACY_AR), and the tab's title reads in both.
    expect(page).toMatch(/<section id="ar" lang="ar" dir="rtl">/);
    expect(PRIVACY_AR).toBe("#ar");
    expect(page).toContain("<title>Banner Lanes: privacy · درب الرايات: الخصوصية</title>");
    expect(text).toContain("درب الرايات: الخصوصية");
  });

  it("is plain: no emoji, no ornament glyphs, no old names, nothing fetched from elsewhere", () => {
    expect(page).not.toMatch(/[☀-➿\u{1f000}-\u{1faff}]/u);
    // The old names are checked with every other page file in src/app/oldNames.test.ts.
    expect(page).not.toMatch(/Crown Rush|\belixir\b/i);
    expect(page).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(page).not.toMatch(/<script/i);
    // Never the game's offline shell (the service worker keeps only the game's page).
    expect(page).not.toContain("cr-app-shell");
  });

  it("shows a contact line only once one is set, in both languages", () => {
    expect(contactLine("")).toBeNull();
    expect(contactLine("   ")).toBeNull();
    const lead = { en: CONTACT_LEAD[0], ar: CONTACT_LEAD[1] };
    expect(page).toContain(CONTACT_MARKS.en);
    expect(page).toContain(CONTACT_MARKS.ar);
    // Empty: the page is unchanged (the markers are comments nobody sees).
    expect(fillContact(page, lead, "")).toBe(page);
    const filled = fillContact(page, lead, "family@example.org");
    const t = pageText(filled);
    expect(t).toContain(`${CONTACT_LEAD[0]} family@example.org`);
    expect(t).toContain(`${CONTACT_LEAD[1]} family@example.org`);
    // Written as text, never as markup.
    expect(fillContact(page, lead, "<b>x</b>")).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("the card's facts are true of the code", () => {
  it("online games ignore card levels: a friend game's battle has none on either side", () => {
    const battle = buildOnlineBattle({
      role: "host",
      hostDeck: [...DEFAULT_DECK],
      guestDeck: [...DEFAULT_DECK],
      mode: { elixirRate: 1, mirror: false, crazy: false },
      hostLoadout: null,
      guestLoadout: null,
      delay: 3,
      token: "t",
      code: null,
    });
    expect(battle.player.levels).toEqual({});
    expect(battle.enemy.levels).toEqual({});
  });

  it("the game server writes no internet address down: only its debug lines, never on by default, carry one", () => {
    const calls = [...relay.matchAll(/\blog\(\s*"(debug|info|warn|error)"([^;]*)\);/g)];
    expect(calls.length).toBeGreaterThan(10);
    for (const [all, level, rest] of calls) {
      if (level === "debug") continue;
      expect(rest, all).not.toMatch(/\bip\b|remoteAddress|nick|loadout|name:/);
    }
    expect(relay).toMatch(/const LOG_LEVEL = env\.LOG_LEVEL === "debug" \? "debug" : "info";/);
  });

  it("the card has seven lines, the settings line last, each with words in both languages", () => {
    expect(CARD_LINES).toHaveLength(7);
    expect(CARD_LINES[CARD_LINES.length - 1]).toBe(ACCESS);
    for (const [en, ar] of CARD_LINES) {
      expect(en.length).toBeGreaterThan(20);
      expect(ar).toMatch(/[؀-ۿ]/);
      // No digits: the Golden Age shows numbers in the Numbers choice, and these lines carry none.
      expect(`${en}${ar}`).not.toMatch(/[0-9٠-٩]/);
    }
    // Classic shows 123 always, so only the Golden Age line names the Numbers choice.
    expect(ACCESS[1]).toContain("شكل الأرقام");
    expect(ACCESS[0]).not.toMatch(/number/i);
    // Round 10: the corner's two rows for each player, named as their rows name them.
    expect(ACCESS[0]).toContain("read-aloud, and a Helper and slower pace");
    expect(ACCESS[1]).toContain("القراءة بصوت عالٍ، والمساعد والسرعة الأبطأ");
    // Round 10 review: a new player's guided battle comes before the corner
    // can be opened, so the card says how to hear it read aloud, with
    // Settings' own row name.
    expect(ACCESS[0]).toContain("turn read-aloud on, then use Settings, Replay the tutorial.");
    expect(ACCESS[1]).toContain("«أعد الدرس التعليمي»");
  });
});
