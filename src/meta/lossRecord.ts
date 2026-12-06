/**
 * Which battles add one to "Losses" on the player card (ui/screens/
 * profile.ts): real solo battles lost, counted like the achievements' wins.
 * A miss on the Adventure Trail (S38) or at an attack puzzle (S39) is not a
 * loss: those screens promise a miss costs nothing, and a child retrying a
 * puzzle ten times must not see ten losses.
 */
import type { MatchEndPayload } from "../app/hooks";

export function countsAsLoss(
  m: Pick<MatchEndPayload, "kind" | "online" | "replay" | "sandbox" | "winner" | "mySide">,
  puzzleTry: boolean,
): boolean {
  if (m.online || m.replay || m.sandbox || m.winner === "draw" || m.winner === m.mySide) return false;
  if (m.kind === "adventure" || puzzleTry) return false;
  return true;
}
