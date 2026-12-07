/**
 * In-match rulesets (Normal, Triple, Mega, Mirror, Crazy, Big Finish,
 * Sandbox). The first one's id stays "classic": it is the saved choice.
 */
import { SANDBOX_ELIXIR_RATE } from "../game/sim";

export interface GameMode {
  id: string;
  name: string;
  nameAr: string;
  blurb: string;
  blurbAr: string;
  /** Flat elixir rate (1 normal, 3 triple, 7 mega). */
  elixirRate: number;
  /** Both players battle with the same random deck. */
  mirror: boolean;
  /**
   * The Big Finish party twist (S44, round 11): Sparks come three times as
   * fast in the last regular minute instead of twice (src/game/setup.ts
   * rules.finalMinuteRate). Overtime stays triple, as always.
   */
  finale?: boolean;
}

export const GAME_MODES: GameMode[] = [
  { id: "classic", name: "Normal", nameAr: "عادي", blurb: "Your deck, normal sparks", blurbAr: "تشكيلتك، وشرارات عادية", elixirRate: 1, mirror: false },
  { id: "triple", name: "Triple Sparks ⚡3", nameAr: "شرارات ثلاثية ⚡3", blurb: "3× sparks the whole match", blurbAr: "ثلاثة أضعاف الشرارات طوال المباراة", elixirRate: 3, mirror: false },
  { id: "mega", name: "Mega Sparks ⚡7", nameAr: "شرارات هائلة ⚡7", blurb: "7× sparks — total chaos", blurbAr: "سبعة أضعاف الشرارات — فوضى كاملة", elixirRate: 7, mirror: false },
  { id: "mirror", name: "Mirror Match", nameAr: "مباراة المرآة", blurb: "Both get the same random deck", blurbAr: "كلاكما بنفس التشكيلة العشوائية", elixirRate: 1, mirror: true },
  { id: "crazy", name: "Crazy", nameAr: "جنون", blurb: "Every card scrambled — counts, spawns & stats go wild", blurbAr: "كل البطاقات مخلوطة — الأعداد والقدرات تجنّ", elixirRate: 1, mirror: false },
  { id: "finale", name: "Big Finish", nameAr: "الختام الكبير", blurb: "Triple Sparks in the last minute!", blurbAr: "شرارات ثلاثية في الدقيقة الأخيرة!", elixirRate: 1, mirror: false, finale: true },
  { id: "sandbox", name: "Sandbox 🛠️", nameAr: "ساحة التجربة 🛠️", blurb: "Practice: endless sparks, sleeping bot, reset anytime — no rewards", blurbAr: "تدريب: شرارات لا تنفد، روبوت نائم، إعادة في أي وقت — بلا جوائز", elixirRate: SANDBOX_ELIXIR_RATE, mirror: false },
];

export const MODE_KEY = "cr-clone-mode";

export function loadMode(): GameMode {
  const id = localStorage.getItem(MODE_KEY);
  return GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[0];
}
