# Codes and numbers: Arabic room-code words, ١٢٣ or 123 (round 7)

Branch `r7/codes-numbers` (base 81b23b6). Ideas S46 (next step) and S65.
Only words, numbers and pictures on screen changed: `src/game`, `server/`,
SIM_VERSION (3), PROTOCOL_VERSION (3), card ids, storage keys, cache names
and data-edition are as they were. The relay bundle
(`dist-server/relay.mjs`) is byte for byte the one 81b23b6 builds. No new
storage key: the Numbers choice is one more field in `cr-clone-settings`
(this tablet only, never in a save code).

Every Arabic word is a best effort. The checklist at the end is for the
family's native Arabic reader; each word lives in one place.

## S65: Numbers, ١٢٣ or 123 (Golden Age)

What a child sees:

- Settings > Display has a new row, الأرقام ("Numbers"), with an abacus
  picture and two choices: ١٢٣ (picked unless changed) and 123. Each
  choice is the digits themselves. The line under it shows how the clock
  and gold will look: "الساعة ٢:٣٠ والذهب ١٬٢٥٠" or "الساعة 2:30 والذهب
  1,250". Classic has no row and always shows 123.
- The choice covers every number the Golden Age shows: trophies, gold,
  levels, quests, achievements, gifts, the Crown Pass, card info, card
  costs, the battle clock, Sparks, tower health plates, damage numbers,
  level shields, the result screen, dates (season names, the problem
  report), What's new and Welcome back, room codes and deck codes, and the
  words a screen reader says (aria labels).
- Switching shows at once: the Settings sheet writes its own numbers
  again (volumes, text sizes), the top bars refresh, and Home,
  Collection, Challenges or Gifts are drawn again under the sheet (Home
  keeps its tab and scroll). Screens that hold work in progress (the deck
  editor, Studio, a draft, the lobby) show the new digits when they next
  open. Settings is not reachable in a battle, so a battle shows the
  choice from the next battle on.
- With 123 the Arabic text keeps its own marks (، and words agree with
  their number as before: "10 هدايا", "31 يومًا"); thousands read
  "1,250", decimals "2.5".

How it works:

- `prefs.digits` ("arabic" | "western", default "arabic") in
  `src/ui/prefs.ts`; `src/meta/saveKeys.ts` names it in the settings note.
- `src/ui/i18n.ts` is the one place that writes digits:
  `arabicDigits()` reads the choice; every formatter (`formatNum`,
  `formatInt`, `formatTime`, `countAr`, `sparksAr`, `measureAr`, the new
  `formatDate`) uses `ar-EG` for ١٢٣ and `ar-EG-u-nu-latn` for 123;
  `tr()` and `trFirstVisit()` pass Arabic text through `localDigits()`, so
  a number typed into an Arabic string ("فُز في ٣ معارك") follows the
  choice too; `codeDigits()` shows a code's digits in the chosen digits.
- The sim's own Arabic words with numbers in them (challenge and tower
  troop blurbs) go through `localDigits()` in `src/render/challengeText.ts`
  and `src/render/towerTroopText.ts`; the King's abilities go through tr().
- Battle textures: the damage numbers' atlas (`GlyphLayer.syncDigits`,
  checked before each new number) and every level shield are painted again
  when the choice changes; the tower health plates write their numbers
  again and take the width of the new digits (Latin digits run wider).
- Guard: `src/ui/numbersChoice.test.ts` fails on any other number or date
  formatter (Intl, toLocaleString, an "ar-" locale), a hand-made Arabic
  digit (0x660 + d), Arabic digits in a string outside tr() or
  localDigits(), or a sim blurb read outside them. Short allowlists say
  why: the three code-box readers (they read ٠-٩ as 0-9), the data tables
  read through tr(), and the Numbers row's own labels.

## S46: room codes with an Arabic animal word and a picture

What a child sees (Golden Age):

- Play a friend > Create a game shows the room code as a picture of the
  animal, its Arabic word and the number, on one line: [lion] أسد ٤٩٨.
  Under it, small, the Latin code LION498 for a Classic friend. The line
  reads left to right, word then number, like LION then 498 under it.
- The code box takes the Arabic word: with or without ال, any alef or
  hamza form, ة or ه, ى or ي, a stretched letter (ـ) or vowel marks, with
  or without a space, the number before or after the word, in ١٢٣, 123 or
  Persian digits, even a digit at a time. Under the box the picture and
  the word it has read appear, so a child sees it understood. A few
  everyday Gulf words read too (بعير, ناقة, بسّة, قطو, قط, قبقب, فرس, ظبي,
  حصني and others).
- An Arabic word that is no code animal sends nothing and says "تأكّد من
  اسم الحيوان مع صديقك." ("Check the animal's name with your friend."),
  so it never costs a wrong guess.
- Share sends "نازلني! الرمز أسد ٤٩٨ - LION498" and the link; the
  copy-failed line, the first-time player's invite sheet and the first
  screen's joining line name the animal too. What is copied, linked or
  sent to the game server is always the Latin code.
- Classic: unchanged (LION498), except that its code box now also reads
  an Arabic word typed or pasted into it.

How it works:

- `src/net/codeWordsAr.ts`: the twenty twins (`CODE_WORD_AR`), the extra
  words (`CODE_WORD_AR_ALSO`), `foldArabic`, `readArabicCode`,
  `readRoomCode`. Every twin and extra word folds to its own spelling (the
  table refuses a clash when it is built).
- `cleanCode` (`src/match/online.ts`) uses `readRoomCode`, so the Join
  button and ?join= links turn the Arabic word into the Latin code before
  anything is sent. The relay imports `codewords.ts` only; new codes, the
  20,000 count and the wrong-guess limit are unchanged, and codes from
  81b23b6 and every retired word (GOAT, OWL and the rest) still join.
- `src/ui/codeAnimals.ts`: twenty pictures drawn in code, in the icons'
  hand (flat colours, the same dark ink, 24 x 24), shown at 64 px on the
  invite card and 40 px under the code box. Shapes only: no writing, no
  signs, no outside art.
- `src/ui/roomCode.ts`: how a code shows (`fillRoomCode`,
  `roomCodeText`, `roomCodeShared`).
- Deck codes show their digits in the chosen digits (٢٠ED-E٦BP under
  ١٢٣); Copy gives the code itself and the box reads both kinds.

## How it was checked

Tests (new or changed on purpose):

- `src/ui/numbersChoice.test.ts`: every formatter gives ١٢٣ or 123 by the
  choice, Classic always 123; the guard described above.
- `src/render3d/digitsChoice.test.ts`: damage-number atlas, level shields
  and health plates paint again (and plates resize) when the choice
  changes.
- `src/ui/screens/settings.test.ts`: the Numbers row in the Golden Age
  only, and the sheet writes its numbers again at once.
- `src/ui/prefs.test.ts`: `digits` defaults to "arabic" and keeps only
  the two values. The default-settings assertion gained the new field (on
  purpose).
- `src/net/codeWordsAr.test.ts`: the twenty twins are unique and fold
  apart; every spelling (ال, every alef and hamza form, ة/ه, ى/ي, ـ,
  vowel marks, spaces, digits before or after, ١٢٣/123/Persian, digits
  split by spaces) gives the same Latin code; every word round-trips for
  400 codes; old codes and retired words still read; unknown words read
  as nothing; the relay does not import the Arabic table; 20,000 codes.
- `src/ui/roomCode.test.ts`, `src/ui/codeAnimals.test.ts`,
  `src/ui/lobbyCode.test.ts`, `src/ui/screens/lobby.test.ts`: how a code
  shows and shares, twenty different pictures, the code box keeps what a
  child typed (changed on purpose: it used to turn "أسد٤٩٨" into LION498
  while typing) and the Create button reads the shown code from
  `data-code` (changed on purpose: the box now holds the picture too).

Gates: `npx tsc --noEmit` clean; `npx vitest run` 258 files, 3,750 tests,
all pass (81b23b6: 253 files, 3,689); `npm run build:all` passes;
`git diff 81b23b6 -- src/game` and `-- server` empty; relay bundle
identical to 81b23b6's; no `window.__cr` in the production bundle.

Shipped size against 81b23b6: main script 1,215,256 to 1,232,982 bytes
(gzip -9 419,358 to 425,579); styles 266,136 to 267,407 (gzip 52,402 to
52,595); the whole `dist` 3,258,465 to 3,277,462.

perf:budget (battle drawing changed only in when textures repaint), this
branch against 81b23b6, fight scene, draw calls / triangles:

| Quality | View | Edition | This branch | 81b23b6 |
|---|---|---|---|---|
| high | 390x844@2 | Classic | 176 / 634,450 | 174 / 634,254 |
| high | 1440x900@1 | Classic | 180 / 659,522 | 178 / 659,326 |
| high | 390x844@2 | Golden Age | 197 / 655,898 | 196 / 655,834 |
| high | 1440x900@1 | Golden Age | 202 / 674,014 | 202 / 674,018 |
| low | 390x844@2 | Classic | 127 / 208,978 | 127 / 208,978 |
| low | 1440x900@1 | Classic | 129 / 229,498 | 130 / 229,566 |
| low | 390x844@2 | Golden Age | 148 / 225,776 | 148 / 225,774 |
| low | 1440x900@1 | Golden Age | 149 / 228,740 | 150 / 228,844 |

Empty scenes are the same on both. The small fight differences move both
ways (which troops are mid-swing when the frame is taken); every run is
inside every gate.

In the browser (production build on the production relay; battle checks
on a hook build):

- Golden Age, 390x844 touch: Settings shows الأرقام with ١٢٣ and 123;
  picking 123 changes the line under it, the text-size labels, the top
  bar (1,150 and 2,500) and Home under the sheet (trail 1,150 / 1,300,
  quests) at once; picking ١٢٣ again brings them back. No console errors,
  no sideways scroll.
- Golden Age battle under 123: clock 2:57, Sparks 6, card costs 3 3 4 3,
  plates 2534 and 4008, damage numbers 160 and 220, level shield 6, the
  leave question (−20 كأسًا) and the result screen in 123. Back to Home,
  ١٢٣ in Settings, next battle: plates ٢٥٣٤ and ٤٠٠٨, shield ٦. Classic
  battle: 2:59, 5, 3 3 4 3, 2534, 4008, 6, as before.
- Room code, Golden Age: [cat] قطّة ٩١٢ with CAT912 under it, the
  picture 64 px, word left of the number. A second Golden tablet typed
  "القطّة ٩١٢" (and another time "الثعلب ٠٢٧"): the picture and word
  showed under the box, the host was asked "انضمّ أحدهم…" and both
  played. "مرحبا ٤٩٨" sent nothing and showed the kind line. Under 123 the
  number shows 259 after the word.
- Classic 390: no Numbers row; the code shows DUCK346 as before.
- 320x640: the Numbers row fits (16 to 304 px); the code line fits; the
  longest word with a three-digit number (سلطعون ٨٨٨) goes under the
  picture with its number and stays inside the card.
- 1024x768 touch and 1440x900 with a mouse: Settings and the lobby fit,
  no errors.
- Friend games across builds (this build and 81b23b6 on one relay): a
  Golden Age room from this build joined by the 81b23b6 Classic page
  typing LION278; an 81b23b6 Classic room (HORSE991) joined by this
  build typing "حصان ٩٩١". Both matches started on both pages.

## Open

- What's new: this round's tracks should share one update entry; a
  Golden-only tile for the Numbers choice ("الأرقام: ١٢٣ أو 123 في
  الإعدادات") and the room-code animals would fit there. Not added here so
  the round's tracks do not each add a separate update (only the newest
  shows).
- The keyboard-shortcut digits on hand cards (1 to 4, for a physical
  keyboard) stay 0-9: they name the keys.
- Save codes (for moving tablets) stay Latin: they are not numbers a
  child reads.

## For the native Arabic reader

Words (English meaning in brackets). Each lives in one place:
`src/net/codeWordsAr.ts` for the animals, `src/ui/screens/settings.ts`
for the Numbers row, `src/ui/screens/lobby.ts` for the lobby lines.

1. The default: ١٢٣. Should the Golden Age start with ١٢٣ or with 123?
   (`DEFAULT_PREFS.digits` in `src/ui/prefs.ts`.)
2. الأرقام ("Numbers"), the Settings row. The two choices are the digits
   themselves, ١٢٣ and 123, so neither needs a name (in the Gulf ١٢٣ is
   often called "Indian" and 123 "Arabic" or "English", which confuses).
3. "الساعة ٢:٣٠ والذهب ١٬٢٥٠" / "الساعة 2:30 والذهب 1,250" ("The clock
   2:30 and gold 1,250"), the line under the row.
4. The twenty code animals, picked as words young Gulf children know:
   أسد (lion), دبّ (bear), ذئب (wolf), ضفدع (frog), غزال (gazelle, for
   DEER), جمل (camel), صقر (falcon, for HAWK), فقمة (seal), سلطعون (crab;
   never سرطان), حصان (horse), نمر (tiger), حوت (whale), بطّة (duck),
   ثعلب (fox), حمامة (dove), باندا (panda), نحلة (bee), بجعة (swan),
   قطّة (cat), دبّور (wasp).
5. ثعلب for FOX: the friend-game nickname list leaves the fox out because,
   said of a person, it can mean "sly". A room code names no one, and the
   fox is a common animal in children's stories, so it stays here. If
   that still reads badly, swap it for حصني (the Gulf word for the fox) or
   another animal; only the shown word changes.
6. Extra words the code box reads (never shown): بعير and ناقة (camel),
   بسّة, قطو, قطوة, بزون and قط (cat), قبقب (crab, Gulf), فرس (horse),
   ظبي and غزالة (gazelle), ضفدعة and the slip ظفدع (frog), بط (duck),
   يمامة (dove), نحل (bee), زنبور (wasp), حصني and حصيني (fox, Gulf). Add
   or remove any; each must read as one animal only. سرطان stays out
   (the card: never the word that also names an illness).
7. "تأكّد من اسم الحيوان مع صديقك." ("Check the animal's name with your
   friend."), when the box holds an Arabic word that is no code animal.
8. The code inside sentences: "نازلني! الرمز أسد ٤٩٨ - LION498" (Share),
   "صديقك أنشأ مباراة أسد ٤٩٨ وينتظرك!" (invite sheet), "جارٍ الانضمام
   إلى مباراة أسد ٤٩٨…" (first screen), "تعذّر النسخ — رمزك أسد ٤٩٨"
   (copy failed). Fix pass: inside a sentence the code now reads word
   first, right to left ("أسد ٤٩٨"), like the Share message (it read
   "٤٩٨ أسد"), and the invite sheet and the first screen say مباراة
   ("game") before it (they said اللعبة, or nothing: "joining a lion").

Golden Age looks:

9. The room code card reads left to right, [lion] أسد ٤٩٨, so the word
   sits over LION and the number over 498 in the Latin line under it
   (sentences read right to left since the fix pass, see 8). An Arabic
   reader may read the card from the right ("٤٩٨ أسد"); the box accepts
   either order. Keep it, or run the card right to left too?
10. The twenty animal pictures (`src/ui/codeAnimals.ts`): friendly faces
    and side views in the icons' style. Is each animal clear, and is any
    picture unwelcome?
11. Deck codes under ١٢٣ show Arabic digits among Latin letters
    (٢٠ED-E٦BP-CKHT). Readable, or should deck codes keep 0-9?
12. The abacus picture on the Numbers row.
