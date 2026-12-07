/**
 * The Golden Age's Numbers choice (S65): every number it shows in ١٢٣ or
 * in 123. Each choice is the digits themselves, and its line under the
 * row shows the clock and gold as they will look. These words never go
 * through tr(), which writes numbers in the chosen digits: they must show
 * both kinds whatever is picked. Settings (which loads on first use) draws
 * the row; What's new shows the same two choices.
 */
import type { DigitChoice } from "./prefs";

export const DIGIT_OPTIONS: readonly { value: DigitChoice; label: string; blurb: string }[] = [
  { value: "arabic", label: "١٢٣", blurb: "الساعة ٢:٣٠ والذهب ١٬٢٥٠" },
  { value: "western", label: "123", blurb: "الساعة 2:30 والذهب 1,250" },
];
