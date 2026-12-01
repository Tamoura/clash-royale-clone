# Screens round 3: names, calm first Home, text sizes, short lines (2026-12-01)

Branch `r3/screens` from bd8a194. Four ideas: S18, S19, S23, S25.
The battle rules (`src/game`) did not change. No save is lost.

## S18: card names and card info in pictures

- Every card tile (Cards tab, collection, deck picker, draft, the chest
  "You got" summary) has its name under the picture. Long names shrink to
  fit, on up to two lines, never under 12 px. Names come from the edition.
- Card info shows each stat as a picture (heart, sword, boot, bow, target)
  with a five-step bar. The bar compares the card with cards of the same
  kind. The exact number stays, small, under the bar.
- "Good vs" and "Watch out" are small card pictures, built from the same
  parts as the battle long-press bubble. Tap one to open that card.
- A rabbit, boot or turtle next to the deck's average Sparks cost says
  fast, medium or slow.
- Code: `src/ui/screens/common.ts` (`tileName`), `src/ui/screens/cardStats.ts`,
  `src/ui/cardRefs.ts`, `src/ui/screens/cardInfo.ts`.

## S19: a calm first Home

- New key `cr-clone-first-steps` (progress class, in save codes): trophy
  battles played and won. Older saves are seeded from their wins and
  losses, so a player with progress counts as a veteran at once.
- The New cards sheet shows only for older saves, or after five trophy
  battles. Before that, new cards come as normal unlocks with a Try it
  battle in card info.
- Sandbox opens when the tutorial ends. Challenges open after the first
  trophy win. Each gets its own short picture moment ("New: Sandbox!",
  "New: Challenges!"), one at a time, never over another sheet.
- Locked rows are gone. One "More on the road" strip shows only the next
  unlock and its goal.
- Computer modes unlock the same way Play a friend allows them, so the
  locks match. Triple, Mega and Crazy Sparks are open from the start.
- Code: `src/meta/firstSteps.ts`, `src/ui/firstStepsWire.ts`,
  `src/ui/unlockMoments.ts`, `src/meta/unlocks.ts`, `src/ui/screens/frame.ts`,
  `src/ui/screens/battleSetup.ts`, `src/ui/newCards.ts`.

## S23: one text scale with floors

- Sizes: 12 (smallest), 14 (smaller), 16 (everyday), 20 (coach). Arabic is
  one step larger: 13, 16, 18, 22, with roomier line spacing.
- The Settings text size now also sets `data-text-scale` on the page, so
  the card grid drops to three columns at the biggest size on small phones.
- Contrast is 4.5:1 or better on small labels, locked options and the
  Golden Age empty chest label.
- A tile that is not ready yet shows its padlock and goal, and says why
  when tapped.
- The tutorial has a big Next button. "Tap anywhere" no longer blinks.
- Checks: `src/ui/textSize.test.ts` fails on any font size off the scale or
  under 12 px. `npm run arabic-marks -- --url <server>` writes fully
  vowelled Arabic into the tightest spots and saves pictures.

## S25: eight words or fewer per line

- Coach tips, tutorial lines, challenge blurbs and goals, and the sheets
  keep each sentence to eight words, in both languages.
- A challenge goal is a picture: three shields and a clock (0:40). Each
  challenge has a one-line blurb.
- The New cards sheet has one line per card.
- Tutorial wording lives in the tutorial overlay, not in `src/game`.
- Check: `src/ui/wordsPerLine.test.ts` (`src/ui/wordCount.ts`).

## How to check

1. `npm run build:all`, then `NODE_ENV=production PORT=4451 node dist-server/relay.mjs`.
2. Fresh browser: play the tutorial. Home shows Sandbox's moment. Battle
   setup has no padlocks. Win a trophy battle: Challenges' moment shows.
3. After five trophy battles the New cards sheet appears.
4. Settings, text size largest, 320 px wide: names fit, nothing under 12 px.
5. Repeat in the Golden Age edition.

## Known gaps

- The battle long-press bubble (`hud.ts`) was not changed to use the new
  shared row; both use the same class names and look the same.
- The Daily tile's countdown is left for idea S34.
- The edition gate's own text belongs to the Golden Age words track.
- Every new Arabic line is on the checklist for the family's Arabic reader.
