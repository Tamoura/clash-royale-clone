/**
 * Family turns (S42) outside its screen: the battles' hooks, the results
 * screen's turn card, and what the battle's Play again, OK and Leave do
 * during a round. The screen (src/ui/screens/family.ts) loads on first use
 * (src/app/pieces.ts); until it is in there is no round, so each of these
 * does nothing, exactly as before.
 */
import type { AppCtx } from "../app/ctx";
import { on } from "../app/hooks";
import { familyPiece } from "../app/pieces";
import { registerResultExtra } from "../app/slots";
import type { BattleState } from "../game/battle";

/** Wire the round to the battles main.ts plays for it. Call once, where the game always did. */
export function registerFamilyWire(): void {
  on("matchStart", (m) => familyPiece.now()?.familyMatchStart(m));
  on("matchEnd", (m) => familyPiece.now()?.familyMatchEnd(m));
  registerResultExtra((s) => familyPiece.now()?.familyResultCard(s) ?? null, { battle: true });
}

/** The results screen's Play again during a round (the next turn, or the total); null otherwise. */
export function familyAgainLabel(battle: BattleState): string | null {
  return familyPiece.now()?.familyAgainLabel(battle) ?? null;
}

/** During a round, the battle's ways out come back to the round. True when it took over. */
export function familyTakesOver(ctx: AppCtx): boolean {
  return familyPiece.now()?.familyTakesOver(ctx) ?? false;
}
