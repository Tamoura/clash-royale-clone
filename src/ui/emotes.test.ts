import { describe, expect, it } from "vitest";
import mainSource from "../main.ts?raw";
import emotesSource from "./emotes.ts?raw";
import { EMOTE_COUNT, cleanFrame, parseClientMsg, playableCardIds } from "../net/validate";
import { EMOTE_ARTS, isEmoteArt } from "./emoteArt";
import { EMOTES, EMOTE_ID, EMOTE_PICKER, RETIRED_EMOTES, botReaction, emoteArtFor, type BotMoment } from "./emotes";

/**
 * The wire table of the build that is live today (81b23b6), copied as it
 * stands there: seven entries, ids 0..6. An older friend's tablet reads our
 * ids through this table.
 */
const OLDER_BUILD_EMOTES: readonly string[] = [
  "",
  "\u{1F62D}",
  "\u{1F44D}",
  "",
  "\u{1F44B}",
  "\u{1F62E}",
  "\u{2764}\u{FE0F}",
];

/** What each shared id meant on the older build; the drawn picture means the same. */
const SAME_MEANING: Record<number, string> = { 2: "thumbs", 4: "wave", 5: "wow", 6: "heart" };

describe("emotes: a friendly drawn set on stable wire ids", () => {
  it("fits the ids every build accepts (0..7) and keeps each shared id's meaning", () => {
    expect(EMOTE_COUNT).toBe(8);
    expect(EMOTES.length).toBeLessThanOrEqual(EMOTE_COUNT);
    for (const [id, art] of Object.entries(SAME_MEANING)) {
      expect(EMOTES[Number(id)]).toBe(art);
      expect(OLDER_BUILD_EMOTES[Number(id)]).not.toBe(""); // the older build shows these too
    }
  });

  it("every picture is drawn by us: a name from emoteArt.ts, never an emoji", () => {
    for (const art of EMOTES) if (art) expect(isEmoteArt(art)).toBe(true);
    expect(emotesSource).not.toMatch(/\p{Extended_Pictographic}|\\u\{1F/u);
  });

  it("retires laughing (0), crying (1) and angry (3): this build shows nothing for them", () => {
    expect(RETIRED_EMOTES).toEqual([0, 1, 3]);
    for (const id of RETIRED_EMOTES) {
      expect(EMOTES[id]).toBe("");
      expect(emoteArtFor(id)).toBeNull();
    }
  });

  it("drops ids it does not know (and junk)", () => {
    for (const id of [8, 255, -1, 1.5, Number.NaN]) expect(emoteArtFor(id)).toBeNull();
  });

  it("the picker offers five friendly emotes on the five open slots", () => {
    expect(EMOTE_PICKER).toHaveLength(5);
    const ids = EMOTE_PICKER.map((p) => p.id);
    expect([...ids].sort()).toEqual([2, 4, 5, 6, 7]);
    for (const p of EMOTE_PICKER) {
      expect(RETIRED_EMOTES).not.toContain(p.id);
      expect(emoteArtFor(p.id)).toBeTruthy();
      expect(p.id).toBeGreaterThanOrEqual(0);
      expect(p.id).toBeLessThan(EMOTE_COUNT);
      // Every button has a spoken name in both languages.
      expect(p.label[0].length).toBeGreaterThan(0);
      expect(p.label[1]).toMatch(/[؀-ۿ]/);
    }
    // The fifth is cheer, a banner held high, on the one id no build ever used.
    expect(EMOTE_ID.cheer).toBe(7);
    expect(emoteArtFor(7)).toBe("cheer");
  });

  it("a sixth emote would not fit: there is no free id under 8 left", () => {
    const free = EMOTES.map((a, id) => (a === "" && !RETIRED_EMOTES.includes(id) ? id : -1)).filter((id) => id >= 0);
    expect(free).toEqual([]);
    expect(EMOTES.length).toBe(EMOTE_COUNT);
  });

  it("no face anywhere: no laughing, crying or angry face, no oops", () => {
    for (const art of EMOTE_ARTS) expect(art).not.toMatch(/face|laugh|cry|angry|oops|king|troop/);
    for (const p of EMOTE_PICKER) expect(p.label.join(" ")).not.toMatch(/oops|ha ?ha|لول|هههه/i);
  });
});

describe("a friend on an older build", () => {
  it("has no picture for cheer (7): its table stops at 6, so it shows nothing", () => {
    // match/online.ts emoteGlyphFor (the same on that build) shows only an id
    // inside its table; onlineInvite.test.ts runs it on this very table.
    expect(OLDER_BUILD_EMOTES).toHaveLength(7);
    expect(OLDER_BUILD_EMOTES[EMOTE_ID.cheer]).toBeUndefined();
    for (const id of [2, 4, 5, 6]) expect(OLDER_BUILD_EMOTES[id]).toBeTruthy();
  });

  it("keeps the match: the relay and every page accept a frame carrying cheer", () => {
    const ids = playableCardIds();
    const frame = { tick: 12, side: "player", commands: [], emotes: [EMOTE_ID.cheer] };
    const parsed = parseClientMsg(JSON.stringify({ t: "frame", frame }), ids);
    expect("error" in parsed).toBe(false);
    expect(cleanFrame(frame, ids)).toEqual(frame);
    // Every id the picker sends is one the frame check accepts.
    for (const p of EMOTE_PICKER) expect(cleanFrame({ ...frame, emotes: [p.id] }, ids)).not.toBeNull();
    // An id past the table would be refused (which is why there is no sixth).
    expect(cleanFrame({ ...frame, emotes: [EMOTE_COUNT] }, ids)).toBeNull();
  });
});

describe("botReaction: the bot is a good sport", () => {
  const moments: BotMoment[] = [
    { type: "crown", byKid: true },
    { type: "crown", byKid: false },
    { type: "end", kidWon: true },
    { type: "end", kidWon: false },
    { type: "end", kidWon: null },
  ];

  it("never laughs, gloats, cheers for itself or celebrates the kid's loss", () => {
    for (const m of moments) {
      const id = botReaction(m);
      if (id === null) continue;
      expect(emoteArtFor(id)).toBeTruthy();
      expect(id).not.toBe(EMOTE_ID.cheer);
      expect(RETIRED_EMOTES).not.toContain(id);
    }
  });

  it("stays quiet when it takes the kid's tower", () => {
    expect(botReaction({ type: "crown", byKid: false })).toBeNull();
  });

  it("says wow when the kid takes its tower", () => {
    expect(emoteArtFor(botReaction({ type: "crown", byKid: true })!)).toBe("wow");
    expect(emoteArtFor(botReaction({ type: "crown", byKid: true, matchOver: false })!)).toBe("wow");
  });

  it("says one thing when the kid's crown ends the match: the end's thumbs up, not wow as well", () => {
    expect(botReaction({ type: "crown", byKid: true, matchOver: true })).toBeNull();
    expect(botReaction({ type: "crown", byKid: false, matchOver: true })).toBeNull();
  });

  it("gives a thumbs up when the kid wins and a friendly wave otherwise", () => {
    expect(emoteArtFor(botReaction({ type: "end", kidWon: true })!)).toBe("thumbs");
    expect(emoteArtFor(botReaction({ type: "end", kidWon: false })!)).toBe("wave");
    expect(emoteArtFor(botReaction({ type: "end", kidWon: null })!)).toBe("wave");
  });
});

describe("main.ts wires only the kind, drawn set", () => {
  it("has no emote emoji and no emote list of its own", () => {
    for (const g of ["\u{1F602}", "\u{1F923}", "\u{1F621}", "\u{1F620}", "\u{1F62D}", "\u{1F44B}", "\u{1F44D}"]) expect(mainSource.includes(g)).toBe(false);
    expect(mainSource).not.toMatch(/\bconst EMOTES\s*=/);
    expect(mainSource).not.toMatch(/politeBot/);
    // The tray buttons carry the drawing, not text.
    expect(mainSource).toMatch(/btn\.innerHTML = emoteSvg\(art, ARABIC\)/);
  });
});
