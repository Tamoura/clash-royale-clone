# Round 5, cards look (S09, S24)

Branch `r5/cards-look` from 8fcfbcc. Only what is drawn and written
changed: `git diff 8fcfbcc -- src/game` is empty, SIM_VERSION and
PROTOCOL_VERSION stay 3, no stored key or settings field was added, card
ids and save codes are untouched.

## What changed for children

### Rarity you can read without colour (S09)

- Every card picture has 1 to 4 small gems in its bottom corner at the end
  of the reading line (bottom right in Classic, bottom left in the Golden
  Age): common 1, rare 2, epic 3, legendary 4. The gems wear the rarity's
  colour too, but the count is the cue.
- Where: Cards tab, collection (found and not found yet), deck builder and
  its swap bar, draft picks, card info and its "Good vs" / "Watch out"
  cards, the chest reveal card and the chest summary, the deck swap after a
  chest, the pass shard picker, the new cards sheet, the trial challenges,
  the arena cards, the shop's card offers, and every card in the battle
  hand.
- They never cover the Sparks cost (top start corner), the upgrade arrow or
  deck tick (top end), the name or level (under the picture). A tile not
  found yet lifts its "In chests" / trophies line above them.
- Battle hand: a small column set into the card's side frame, clear of the
  cost droplet (5 px on a 320 px phone, 3 px on the smallest 44 px card),
  the missing Sparks and the level chip. The Next card has none (it is not
  in the hand yet).
- Added when round 5 was put together: the draft's "Your deck" cards and
  the new-enemy picture card in battle wear gems too. That card's small
  "Beat it with" chip (32 px) has none, like the Next card: too small to
  count them.
- Rare is copper now (#DF5320, was amber #F59E0B). Its distance from the
  legendary gold went from 16.7 to 39 (CIEDE2000), and for red-green
  colour blindness from 9.1 to 22. Every pair of rarities stays over 18
  apart for all three colour-blindness types (tested).
- Frames of our own for the special rarities, still paint only:
  - Classic: a kite-tail ribbon, diagonal bands (copper, purple, or gold
    with cream and sky blue).
  - Golden Age: a zellige tile border of small two-tone diamonds (copper
    and cream, purple and turquoise, gold and lapis). No script, no
    crescents.
  - Common cards keep a plain grey frame.
- The turning rainbow ring is gone everywhere (tiles, card info, chest
  reveal, summary, pass picker, battle hand). The chest room's legendary
  rays are gold, cream and sky blue in Classic. A legendary keeps a soft
  sweep of light in menus only; it stops with reduced motion and on the
  lowest graphics level.
- Lowest graphics level: the page gets `data-gfx="low"` while the battle
  runs on the last quality level; the battle hand's legendary frame is
  then a plain gold border.
- Words: card info says what a rarity means under its badge: "Found
  often." / "Special: found less often." / "Special: found rarely." /
  "Very special: hardest to find." Nothing says stronger (rarity never
  changes a card in battle). The chest reveal's Arabic word for common is
  now شائعة, the same as card info (was عادية, "ordinary"). No other
  player string talked about rarity strength (all checked).

### Sentences in an easy reading font (S24)

- Coach tips, card descriptions (card info, the battle hand's info box,
  the new cards sheet), sheets, hints, challenge lines and the help lines
  under the settings read in a plain font. Headings, card names, numbers,
  buttons and bold lead-ins ("Coach tip") keep the chunky fonts.
- Classic: Atkinson Hyperlegible (regular). Golden Age: Baloo Bhaijaan 2
  at 500, the Arabic font the game already ships, under its own family
  name ("Baloo Bhaijaan 2 Read") so the headings keep their 700/800.
- Both are woff2 files from @fontsource, copied into `assets/` and
  precached by the service worker with every other asset. Nothing is
  fetched from outside; the game reads the same offline (checked).
- Added bytes: 39,532 (Atkinson 17,208 + Baloo 500 22,324), under the
  60-120 KB estimate. No .woff copies ship for them.
- Licences: THIRD_PARTY_NOTICES.md, the in-game credits, the README.

Why this pair is the default:
- The battle hand's info box stays the same size (the owner asked for
  small card tips): Atkinson is as wide as Lilita One at the same size,
  and Baloo 500 is narrower than the 700 it replaces. Andika is 9% wider
  and Noto Naskh reads smaller at the same size.
- Atkinson Hyperlegible is made so similar letters never look alike (b d
  p q, I l 1). Andika's single-storey a and g are closer to how children
  learn to write, and it is the other good choice.
- The Golden Age keeps one font family for headings and sentences, so the
  screens feel like one game; Noto Naskh is closer to school books.
- Smallest download of the pairs (Noto Naskh alone is 53 KB a weight).

Pictures for the owner (DPR 2), side by side, now / pair A (default) /
pair B, with Readex Pro as a third Golden Age choice:
the round 5 scratch folder `r5/font-choices/`
(`classic-` and `golden-` `coach-tip`, `card-description`, `sheet`).
Before/after of the tiles and the battle hand:
`r5/cards-look-pictures/` in the same folder.
Switching pairs is one change in `src/ui/styles/reading.css` (the two
faces and the `--cr-font-read` stacks) plus the package.

## How it was checked

- `npx tsc --noEmit` clean. `npx vitest run`: 221 files, 3,328 tests, all
  passing (8fcfbcc: 218 / 3,301). New: `src/ui/rarityPips.test.ts`,
  `src/ui/rarityOnTiles.test.ts` (a guard that every card picture gets its
  gems, the collection tile, the battle hand), `src/ui/readingFont.test.ts`,
  and the graphics attribute in `src/ui/motionAttr.test.ts`.
- `npm run build:all` OK. Shipped bundle 3,130,702 -> 3,178,313 bytes
  (+47,611: the two fonts 39,532, CSS +4,747, JS +3,210; JS gzip +1,247).
  Both fonts are in `dist/sw.js`'s precache list.
- `npm run perf:budget` (hook builds of 8fcfbcc and this branch): all runs
  within every gate, and the same counts within the usual 2-call wobble:
  390x844@2 Classic fight 176 calls / 628,998 triangles (was 176 /
  629,006), Golden 196 / 655,834 (197 / 655,906); 1440x900 Classic 180 /
  654,078 (180 / 654,074), Golden 203 / 674,074 (201 / 673,886). The gems
  and frames are page elements, not 3D.
- Production build (`node dist-server/relay.mjs`), Playwright Chromium,
  both editions, no page or console errors:
  - 390x844 and 320x640 with real touch: Cards tab (all 49 tiles with
    gems, the gem strip 10.9-11.7 px tall), card info (rarity line, reading font,
    chunky title), a battle where a held card shows its info box and a
    dragged card is placed, and the new card brings its own gems.
  - 820x1180 tablet and 1440x900 with a mouse: tiles, card info, the rest
    tip (237 x 72-79 above the panel at 1440, 340 x 54-79 in the tray on
    the tablet), every hand card's gems clear of its cost.
  - Reduced motion with the colour-blind palette: frames still, no sweep.
  - `?quality=low`: `data-gfx="low"`, plain gold legendary frame in the
    hand.
  - Offline: after the service worker settled, offline reload, card info
    reads in Atkinson / Baloo 500 from the cache.
- Card info box in battle, the longest lines held on each card with real
  touch (8fcfbcc's production build against this branch's dev build): 390 px the same sizes as 8fcfbcc in both editions; at 320 px no
  box is taller than before. Two moved: Classic Stone Golem now goes across
  the tray (308 x 72, was beside 203 x 89), and Golden Balloon now fits
  beside with its name run in (150 x 97, 7 px over the tray's top edge,
  inside the allowed 8; was across 308 x 79).
- Dev build by eye at DPR 1/2: chest reveal and summary, deck builder and
  swap, deck swap after a chest, locked tiles at 320, the battle hand at
  320, 390 and 1440.

## Still open

- Choosing the reading fonts with the children (the pictures above).
- The Next card has no gems.
- The Golden Age arch frame was not drawn (the card allowed an arch or
  zellige; zellige was built).
- Andika, Noto Naskh Arabic and Readex Pro are not shipped, only shown in
  the pictures.

## Arabic words to check

- تجدها كثيرًا. (Found often.)
- مميزة: تجدها أقل. (Special: found less often.)
- مميزة: تجدها نادرًا. (Special: found rarely.)
- مميزة جدًا: الأصعب في إيجادها. (Very special: hardest to find.)
- شائعة for a common card in the chest reveal (was عادية, "ordinary").
- خط Atkinson Hyperlegible: رخصة SIL للخطوط المفتوحة 1.1 (credits line).
- The Golden Age sentence font itself: Baloo Bhaijaan 2 at 500 against
  Noto Naskh Arabic (school-book Naskh) and Readex Pro, in the pictures.
