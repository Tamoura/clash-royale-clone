# Golden Age words, first screen and tower tops (2026-12-01)

Branch `r3/golden-words` (base bd8a194). Ideas S45, S47, S48, S49, S67 and
the first slice of S46. Only what is shown on screen and the tower art
changed: the battle rules (`src/game`), ids, storage keys, the save-code
format and the online protocol are as they were. No new stored key.

Every Arabic word below is a best effort. The family's native Arabic reader
goes over the checklist at the end, and the words change in one place each.

## S49: no crescent on anything that is smashed in battle

- Side towers and the king's tower: each onion dome now has a brass ball
  and spear (`brassFinial` in `src/render3d/scene/arena/build.ts`, used by
  `towerDome`). It reaches exactly as high as the crescent did, so the HP
  plates and the framing keep their measure.
- Side-tower banners are plain team cloth (the gold crescent is gone). The
  king's banner keeps its eight-point star and ruby.
- Domes, zellige bands and horseshoe arches stay. The bridge posts and the
  bridge gateway (never smashed) keep their crescents.
- First screen, Golden Age card: the crescent-and-star crest is now the
  floor's ten-fold rosette, and the dome between two minarets is now a
  palace gate (battlements, horseshoe-arch gate with a gold frame, two
  squat domed towers with brass balls, no minaret). Tagline: "Faris riders,
  camels and domed towers" / "فرسان وجِمال وأبراج القباب".
- Guard: `src/ui/ornaments.test.ts` builds the towers as the game does and
  records every ring and cut-out shape while the keep is crafted. A part
  ring (a crescent) or a disc with an off-centre hole fails it. It also
  fails on an arc-only path (a crescent) in either edition's first-screen
  art, and on "crescent" / هلال in the edition copy.
- Cost: the brass top is 132 triangles against 200 for ball and crescent.
  perf-budget, Golden Age at 390x844@2: empty 259,458 to 254,554
  triangles, fight 660,578 to 655,902; draw calls the same within the
  usual one-or-two wobble (the keep is still one mesh).

## S47: Arabic first on the first screen

- On an Arabic tablet, or while the Golden Age card is picked, every Arabic
  line comes first and at least as large as English (heading 26 px against
  20 px, edition names 20 against 16), and Continue reads
  "متابعة · Continue". English tablet with Classic picked: as before.
- Edition descriptions are 16 px in both languages.
- Before an edition is picked, the ready-to-play-offline note speaks the
  tablet's language (`trFirstVisit` in `src/ui/i18n.ts`).

## S45: one word for the deck, another for all cards

- The 8 battle cards: تشكيلة ("line-up"): تشكيلتك, تشكيلة المعركة, slot
  names تشكيلة ١، ٢، ٣, رمز التشكيلة, شارك التشكيلة, حفظ التشكيلة, the
  add-to-deck question إضافة … إلى تشكيلتك؟, modes and achievements.
- Every card the child has: كل بطاقاتي ("all my cards") on the Collection
  button and screen; كل بطاقاتك inside a sentence to the child.
- The Studio's delete message: سيُزال من كل بطاقاتك ومن تشكيلتك (it said
  سطحك, "your rooftop").
- The new-card trials' blurbs (locked sim text) are reworded in
  `src/render/challengeText.ts`.
- The Arabic children's guide (`Kids-Presentation/*-ar.md`) uses the same
  words. The PDFs were not rebuilt (that needs the Marp tool).
- Guard: `src/ui/deckWords.test.ts` reads every English/Arabic pair outside
  `src/game`: a line about the deck must say تشكيلة, one about the
  collection must say كل بطاقات and not the deck word, and the Collection
  button and screen read كل بطاقاتي.

## S48: wording pass

- `countAr` / `nounAfterAr` (`src/ui/i18n.ts`) give a counted noun the form
  Arabic needs: "١٠ جواهر" to open a chest early, "باقٍ ٣١ يومًا" on the
  Crown Pass ("ينتهي غدًا" on the last day), trophies and shards in
  sentences.
- Gold is ذهب everywhere (the season reward said ذهبة).
- Card tiles say "مستوى ١" (was "م ١").
- "اجمع ١٬٠٠٠ كأس" has the thousands separator like every other number.
- Vowel marks only where a new name or keyword could be read two ways:
  حارس الحَجَر, شِهاب, الحِيَل.
- Guard: `src/ui/arabicWording.test.ts`.

## S67: Golden Age numbers that read as numbers

- The Arabic-Indic zero is a dot; the heavy outline (1.5 px each way and a
  3 px drop) ran "٣٬٠٠٠" into a blob. In the Golden Age every outlined DOM
  number uses `--cr-outline-num`, a 1 px ring and a 2 px drop, with a
  little letter spacing (`src/ui/styles/numbers.css`): trophy bar, gold and
  gems, shop prices, card levels, the Crown Pass bar, profile numbers, and
  in battle the clock, Sparks, card costs, crowns, trophies and levels.
  The trophy bar's number is 14 px (was 12). Classic is unchanged.
- Numbers drawn on canvas (tower and troop HP plates, level shields, damage
  numbers) were looked at, not changed: their zeros read as dots, and the
  battle-reading track is reworking those plates.
- Guard: `src/ui/numbers.test.ts`.

## S46, first slice: Arabic digits in codes

- Room codes: the code box, invite links and Join read Arabic-Indic (٠-٩)
  and Eastern Arabic (۰-۹) digits as 0-9 (`westernDigits` in
  `src/net/codewords.ts`), so "lion ٤٩٨" joins LION498. The relay sees the
  same code; the number of codes and the wrong-code limit are unchanged.
- Deck codes already read both digit sets (`src/meta/deckCode.ts`).
- Stop-gap (review fix): new codes leave out MULE, GOAT, OWL, TOAD, LYNX,
  PUMA, CARP and MOLE; eight animals every child knows take their places,
  so the number of codes is the same, and old codes still join
  (`src/net/codewords.ts`, `round3-fixes.md`).
- Next step (not built): friendly Arabic animal words with pictures, chosen
  by the native reader.

## For the native reader

Deck and collection words, the counted nouns, the vowel marks, the first
screen's tagline, and these questions:

- The top arena is still مدينة الأهلّة ("City of Crescents"). Keep it?
- The king's banner keeps an eight-point star (two squares). Keep it?
- The Golden Age elephant's howdah and the fire kite still carry a small
  crescent; they are troops, not towers, so this round left them.
