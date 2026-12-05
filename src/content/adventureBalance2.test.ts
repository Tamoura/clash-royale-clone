/**
 * The Adventure Trail's balance, parts 3 and 4 (S38): the game's own bot
 * plays a typical child's deck at a typical child's level for that part,
 * against each battle's computer, over many seeded battles. Set
 * ADVENTURE_RATES=1 to print the rates.
 */
import { describe } from "vitest";
import { checkParts } from "./adventureBalance.shared.testkit";

describe("Adventure Trail balance, parts 3 and 4", () => {
  checkParts([2, 3]);
});
