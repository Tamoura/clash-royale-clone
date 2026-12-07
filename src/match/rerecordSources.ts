/**
 * The replay fixtures re-recorded under today's rules (S44), and where each
 * comes from: a real battle the game kept on an earlier build
 * (fixtures/*.json, sim 3, now "Older version"). Shared by
 * tools/record-tapes.ts (npm run tapes), which writes them, and
 * rerecordedTapes.test.ts, which checks them. Test and tool code only:
 * nothing here ships.
 */
import r81 from "./fixtures/replay-81b23b6.json";
import r094 from "./fixtures/replay-094879b.json";
import helped from "./fixtures/tape-helped-r10.json";
import helpedInt from "./fixtures/tape-helped-r10-integrated.json";
import { rerecordLegacy, rerecordTape, type LegacyTape } from "./rerecord";
import type { Tape } from "./tape";

export interface ReplaySource {
  /** The fixture it is re-recorded from. */
  from: string;
  /** The re-recorded fixture's file name. */
  out: string;
  about: string;
  /** The older Last battle tape (format 3) and the look it is shown in, or a format 4 tape. */
  legacy?: { tape: LegacyTape; arena: string };
  tape?: Tape;
}

export const REPLAY_SOURCES: readonly ReplaySource[] = [
  {
    from: "replay-81b23b6.json",
    out: "tape-v4-81b23b6.json",
    about: "A trophy battle (Classic) played by taps to its natural end on a build of 81b23b6.",
    legacy: { tape: r81.tape as unknown as LegacyTape, arena: "training-camp" },
  },
  {
    from: "replay-094879b.json",
    out: "tape-v4-094879b.json",
    about: "A trophy battle (the Golden Age) played by taps to its natural end on a build of 094879b.",
    legacy: { tape: r094.tape as unknown as LegacyTape, arena: "training-camp" },
  },
  {
    from: "tape-helped-r10.json",
    out: "tape-v4-helped-r10.json",
    about: "A helped trophy battle (Classic, Slower pace and the Helper on) kept by the game on r10/helper.",
    tape: helped.tape as unknown as Tape,
  },
  {
    from: "tape-helped-r10-integrated.json",
    out: "tape-v4-helped-r10-integrated.json",
    about: "A helped trophy battle (Classic) kept by the game on the integrated round 10 build.",
    tape: helpedInt.tape as unknown as Tape,
  },
];

/** A source played again under today's rules. */
export function rerecordSource(s: ReplaySource): Tape {
  if (s.legacy) return rerecordLegacy(s.legacy.tape, s.legacy.arena);
  if (s.tape) return rerecordTape(s.tape);
  throw new Error(`${s.from}: nothing to re-record`);
}
