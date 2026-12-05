/**
 * The show-me clips the Watch screen lists (S43): each spec's words with
 * its built tape (clipData.ts, written by `npm run clips`). A clip whose
 * tape is missing, or was built under other battle rules, is left out
 * rather than played wrong (clips.test.ts fails first, so a build never
 * ships that way).
 */
import { tapeAge, type Tape } from "../match/tape";
import { CLIP_FILE } from "./clipData";
import { CLIP_SPECS, type ClipSpec } from "./clipSpecs";

export interface Clip {
  spec: ClipSpec;
  tape: Tape;
}

/** The clips that play exactly in this build, in arena order. */
export function showMeClips(): Clip[] {
  const out: Clip[] = [];
  for (const spec of CLIP_SPECS) {
    const built = CLIP_FILE.clips.find((c) => c.id === spec.id);
    if (built && tapeAge(built.tape) === "current") out.push({ spec, tape: built.tape });
  }
  return out;
}

export function clipById(id: string): Clip | null {
  return showMeClips().find((c) => c.spec.id === id) ?? null;
}
