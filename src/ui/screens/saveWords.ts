/**
 * Saves (S23) outside the save sheets: the flag Home reads after a load
 * (so it can say it worked), what to tell the kid when a code does not load
 * (or the tablet is full), and Load a save's own picture. The sheets
 * themselves (./saveSheet.ts, ./keepSafeSheet.ts) load on first use
 * (src/app/pieces.ts).
 */
import { GAME_NAME, GAME_NAME_AR } from "../../app/brand";
import type { SaveError } from "../../meta/saveCode";
import { tr } from "../i18n";

/** Set (this session) just before the reload, so Home can say it worked. */
export const SAVE_LOADED_KEY = "cr-clone-save-loaded";

/** What to tell the kid when a code does not load (or storage is full). */
export function saveErrorText(reason: SaveError | "storage" | "no-backup" | "file"): string {
  switch (reason) {
    case "empty":
      return tr("Paste a save code first, or pick a save file.", "الصق رمز الحفظ أولًا، أو اختر ملف الحفظ.");
    case "too-big":
      return tr("That is much too long to be a save code.", "هذا أطول بكثير من رمز الحفظ.");
    case "not-a-code":
      return tr(
        `That isn't a ${GAME_NAME} save code. Check you copied all of it.`,
        `هذا ليس رمز حفظ من ${GAME_NAME_AR}. تأكد أنك نسخته كاملًا.`,
      );
    case "deck-code":
      return tr("That's a deck code, not a save code.", "هذا رمز تشكيلة، وليس رمز حفظ.");
    case "typo":
      return tr(
        "Part of this code is wrong or missing. Copy the whole code again and paste it.",
        "جزء من هذا الرمز خطأ أو ناقص. انسخ الرمز كاملًا مرة أخرى والصقه.",
      );
    case "newer":
      return tr(
        `This save is from a newer ${GAME_NAME}. Update the game, then try again.`,
        `هذا الحفظ من نسخة أحدث من ${GAME_NAME_AR}. حدّث اللعبة ثم حاول مرة أخرى.`,
      );
    case "wrong-game":
      return tr("This code is for a different game.", "هذا الرمز للعبة أخرى.");
    case "damaged":
      return tr(
        "This code is broken. Make a new one on the other tablet and try again.",
        "هذا الرمز تالف. اصنع رمزًا جديدًا في الجهاز الآخر وحاول مرة أخرى.",
      );
    case "empty-save":
      return tr("This save has no progress in it yet.", "لا يوجد تقدّم في هذا الحفظ بعد.");
    case "storage":
      return tr(
        "There is no room to save on this tablet. Nothing was changed.",
        "لا توجد مساحة للحفظ في هذا الجهاز. لم يتغيّر شيء.",
      );
    case "no-backup":
      return tr("There is nothing to undo.", "لا يوجد شيء للتراجع عنه.");
    case "file":
      return tr("That file could not be read. Try pasting the code.", "تعذّرت قراءة هذا الملف. جرّب لصق الرمز.");
  }
}

const INK = 'stroke="#1a1030" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
/**
 * 'Load a save': an arrow going down into a tray (the shared icon set has
 * no download glyph; drawn in its style: ink outline, flat fills).
 */
/** Load a save's own picture (a tray and a green arrow in); What's new shows it too. */
export const LOAD_ICON =
  `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">` +
  `<path ${INK} fill="#4f8cff" d="M2.5 13.5h5.2l1.6 2.6h5.4l1.6-2.6h5.2v7.5h-19z"/>` +
  `<path ${INK} fill="#3ee07a" d="M12 14.2 6.6 8.8h3.5V2.6h3.8v6.2h3.5z"/></svg>`;
