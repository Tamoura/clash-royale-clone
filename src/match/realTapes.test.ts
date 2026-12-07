/**
 * Two real "Last trophy battle" tapes (fixtures/): each a trophy battle
 * played by taps to its natural end on an earlier build (81b23b6, Classic;
 * 094879b, the Golden Age), exactly as that build saved it, with how it
 * ended there.
 *
 * Both were made under the battle rules before round 11's update (sim 3),
 * so they are labelled "Older version" and never played back with the new
 * rules: the game would show a different battle (S44). The same taps,
 * played again under today's rules, are the re-recorded fixtures
 * (tape-v4-*.json, rerecordedTapes.test.ts), and those play back exactly.
 */
import { describe, expect, it } from "vitest";
import { SIM_VERSION } from "../game/version";
import { tapeAge } from "./tape";
import r81 from "./fixtures/replay-81b23b6.json";
import base from "./fixtures/replay-094879b.json";

describe("real Last battle tapes from before the rules update", () => {
  for (const f of [r81, base]) {
    it(`the ${f.build} tape reads "Older version" (sim 3, this build is sim ${SIM_VERSION})`, () => {
      expect(f.tape.v).toBe(3);
      expect(tapeAge(f.tape)).toBe("older");
      // A real battle: many taps, to a natural end.
      expect(f.tape.deploys.length).toBeGreaterThan(20);
      expect(f.end.time).toBeGreaterThanOrEqual(180);
    });
  }

  it("this build's rules are newer than the ones they were made under", () => {
    expect(SIM_VERSION).toBeGreaterThan(3);
  });
});
