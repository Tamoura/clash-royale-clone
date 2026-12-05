// Rebuilds the show-me clips (S43) from src/content/clipSpecs.ts and writes
// src/content/clipData.ts, which the game plays. Run it whenever the battle
// rules or a clip's spec change (src/content/clips.test.ts says when):
//
//   npm run clips
//
// Each clip is one of our own battles, played off screen with the game's
// own sim; its file keeps both sides' moves, so a change to the computer
// opponent never changes a clip already built.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildClips } from "../src/content/clipMaker";

const out = resolve(import.meta.dirname ?? ".", "../src/content/clipData.ts");
const file = buildClips();
const body = [
  "// Written by tools/build-clips.ts (npm run clips) from clipSpecs.ts: do not edit by hand.",
  'import type { ClipFile } from "./clipMaker";',
  "",
  "export const CLIP_FILE: ClipFile = " + JSON.stringify(file) + ";",
  "",
].join("\n");
writeFileSync(out, body);
for (const c of file.clips) {
  const mine = c.tape.moves.filter((m) => m[1] === 0).length;
  const theirs = c.tape.moves.filter((m) => m[1] === 1).length;
  console.log(`${c.id}: ${c.tape.end.steps} steps, ${mine} + ${theirs} moves, crowns ${c.tape.end.crowns.join("-")}`);
}
console.log(`wrote ${out}`);
