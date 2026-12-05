import { describe, expect, it } from "vitest";
import { ARENAS } from "../meta/arenas";
import { SIM_VERSION } from "../game/version";
import { cardNameIn } from "../render/cardNames";
import { GOLDEN_GENDER } from "../render/cardGender";
import { playTape } from "../match/tape";
import { buildClips, specKey } from "./clipMaker";
import { CLIP_FILE } from "./clipData";
import { CLIP_SPECS } from "./clipSpecs";
import { showMeClips } from "./clips";
import { longestSentence } from "../ui/wordCount";

describe("the show-me clips (S43)", () => {
  it("are built under today's battle rules from today's specs (else: npm run clips)", () => {
    expect(CLIP_FILE.sim, "the battle rules changed: run npm run clips").toBe(SIM_VERSION);
    expect(CLIP_FILE.specKey, "a clip spec changed: run npm run clips").toBe(specKey());
    expect(CLIP_FILE.clips.map((c) => c.id)).toEqual(CLIP_SPECS.map((s) => s.id));
  });

  it("3 to 5 clips, one per arena, every one listed", () => {
    expect(CLIP_SPECS.length).toBeGreaterThanOrEqual(3);
    expect(CLIP_SPECS.length).toBeLessThanOrEqual(5);
    const arenas = CLIP_SPECS.map((s) => s.arena);
    expect(new Set(arenas).size).toBe(arenas.length);
    for (const a of arenas) expect(ARENAS.some((x) => x.id === a)).toBe(true);
    expect(showMeClips()).toHaveLength(CLIP_SPECS.length);
  });

  for (const clip of CLIP_FILE.clips) {
    it(`"${clip.id}" plays back exactly from both sides' moves`, () => {
      const played = playTape(clip.tape);
      expect(played.refused).toBe(0);
      expect(played.matched).toBe(true);
    });
  }

  it("each clip's battle shows its cards being played by the side below", () => {
    for (const spec of CLIP_SPECS) {
      const tape = CLIP_FILE.clips.find((c) => c.id === spec.id)!.tape;
      const mine = tape.moves.filter((m) => m[1] === 0).map((m) => m[2]);
      for (const id of spec.shows) {
        expect(spec.deck).toContain(id);
        expect(mine, `${spec.id} plays ${id}`).toContain(id);
      }
    }
  });

  it("rebuilding gives the very same clips (the tool is deterministic)", () => {
    expect(JSON.parse(JSON.stringify(buildClips()))).toEqual(JSON.parse(JSON.stringify(CLIP_FILE)));
  });

  it("names its cards in each edition, and every agreeing Arabic word fits the card's gender", () => {
    for (const spec of CLIP_SPECS) {
      const ar = `${spec.title[1]} ${spec.line[1]}`;
      for (const id of spec.shows) {
        expect(spec.title[0] + spec.line[0], `${spec.id} names ${id} in English`).toContain(cardNameIn(id, false));
        const golden = cardNameIn(id, true);
        expect(ar.includes(golden) || ar.includes(`ال${golden}`), `${spec.id} names ${golden}`).toBe(true);
      }
      for (const [id, word, gender] of spec.agrees) {
        expect(ar, `${spec.id}: ${word}`).toContain(word);
        expect(GOLDEN_GENDER[id], `${spec.id}: ${word} agrees with ${cardNameIn(id, true)}`).toBe(gender);
      }
    }
  });

  it("short lines a child reads comfortably (eight words or so a sentence)", () => {
    for (const spec of CLIP_SPECS) {
      for (const text of [spec.title[0], spec.title[1], spec.line[0], spec.line[1]]) {
        expect(longestSentence(text), text).toBeLessThanOrEqual(8);
      }
    }
  });
});
