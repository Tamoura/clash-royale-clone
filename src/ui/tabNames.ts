/**
 * The four bottom tabs (S20): ids, pictures and names, as plain data so the
 * What's new sheet can draw the same tab bar without loading the screens.
 * screens/frame.ts builds the real tab bar from this list.
 */
import type { IconName } from "./icons";

/**
 * The tab ids stay the code's own names ("events" is the Trail tab,
 * "profile" the Me tab); children read the labels. There is no Shop:
 * nothing is sold, and growing a card with gold lives in that card's info.
 */
export type HomeTab = "cards" | "battle" | "events" | "profile";

/**
 * Bottom tabs in visual order (mirrored by dir=rtl in Arabic): Cards,
 * Battle (Home, with Play a friend), Trail (the Trophy Trail, the Crown
 * Pass and the events) and Me (you, your achievements, Settings).
 */
export const TABS: ReadonlyArray<readonly [HomeTab, IconName, string, string]> = [
  ["cards", "cards", "Cards", "البطاقات"],
  ["battle", "sword", "Battle", "قتال"],
  ["events", "flag", "Trail", "الرحلة"],
  ["profile", "profile", "Me", "أنا"],
];
