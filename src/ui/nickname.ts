/**
 * A friend-game nickname in words, in this tablet's edition: "Brave Lion 12"
 * in Classic, "أسد شجاع ١٢" in the Golden Age (Arabic puts the adjective
 * after the animal, and the number in Arabic-Indic digits). The id comes
 * from src/net/nicknames.ts; only the id ever travels.
 */
import { NICK_ADJECTIVES, NICK_ANIMALS, nickParts } from "../net/nicknames";
import { ARABIC } from "../render3d/theme";
import { formatNum } from "./i18n";

/** The nickname for `id` in one edition, or null when `id` is not a nickname. */
export function nicknameIn(id: number, arabic: boolean): string | null {
  const p = nickParts(id);
  if (!p) return null;
  const [adjEn, adjAr] = NICK_ADJECTIVES[p.adjective];
  const [animalEn, animalAr] = NICK_ANIMALS[p.animal];
  const n = formatNum(p.number, arabic);
  return arabic ? `${animalAr} ${adjAr} ${n}` : `${adjEn} ${animalEn} ${n}`;
}

/** The nickname for `id` in this tablet's edition, or null. */
export function nickname(id: number): string | null {
  return nicknameIn(id, ARABIC);
}
