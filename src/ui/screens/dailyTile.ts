/**
 * The Events tab's Daily battle tile line. No clock: a menu never counts
 * down at a child. Before the battle it says what it gives; once played it
 * says a new one comes tomorrow, and tomorrow's simply appears. The amount
 * is the one the Daily battle really pays (DAILY_BATTLE_GOLD).
 */
import { DAILY_BATTLE_GOLD } from "../../meta/economy";
import { fmtNum } from "../i18n";

type Tr = (en: string, ar: string) => string;

/** The line under "Daily battle": what it gives, or that a new one comes tomorrow. */
export function dailyTileSub(tr: Tr, done: boolean): string {
  return done
    ? tr("Done today. A new one tomorrow!", "أُنجزت اليوم. الجديدة غدًا!")
    : tr(`Today's battle: +${fmtNum(DAILY_BATTLE_GOLD)} gold`, `معركة اليوم: +${fmtNum(DAILY_BATTLE_GOLD)} ذهب`);
}
