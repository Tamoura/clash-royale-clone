# Round 7 integration: Golden Age look and words

Branch `r7/integrate`, from 81b23b6. Four tracks merged in this order, each
with `--no-ff`: golden-floors, season-days (it already held golden-floors),
golden-troops, codes-numbers. Their own notes are golden-floors.md,
season-days.md, golden-troops.md and codes-numbers.md.

## Conflicts

Only Settings. season-days added the Seasonal decorations switch and
codes-numbers added the Numbers row, both at the end of Display, and both
imported `ARABIC`. Both rows stay, in this order: Text size, Numbers,
Seasonal decorations (the Numbers test pins "after Text size"). One import.
The test file keeps both new describe blocks whole.

## Fixed while integrating

- **Numbers guard and the Ramadan calendar.** The S65 guard fails on any
  `Intl` outside `src/ui/i18n.ts`. `src/meta/festive.ts` (S50) reads the
  tablet's Islamic date with `Intl.DateTimeFormat`, in Latin digits, and
  shows no number. The guard now has a short `CALENDAR_READERS` list with
  that one file. Only `DateTimeFormat` is allowed there, and the guard checks
  the file still reads in `-nu-latn` and formats nothing for show.
- **What's new for round 7** (Golden Age only). One screen: "Arenas in new
  colours" (three court tiles in their new colours, taken from the arena
  looks, each with your team circle) and "Numbers your way" (the abacus and
  the two choices, each in its own digits, taken from the Settings row).
  Then two small tiles: the team colour on the troops' heads (a turban with
  a team middle roll, drawn in SVG with plain cloth) and the animals in game
  codes (the lion from the code pictures). Ramadan and Eid are not announced.
  Classic changed nothing a child knows (only the team circle's dark rim is
  a little thicker), so Classic gets no sheet.
- **What's new per edition.** The newest update is now chosen per edition,
  so a Classic child who has not seen round 6's news still gets it. A later
  update seen in one edition counts as seen in the other, so switching never
  brings an older sheet back. A brand-new player marks the newest update of
  all as seen. Three tests changed on purpose (the commit says which).

## Seams checked

- Golden troops on the new court colours and under the Ramadan dusk: staged
  battles on all 11 Golden arena looks at 390x844, before (81b23b6), after,
  after with Ramadan, after with Ramadan and the colour-blind palette. Both
  sides read on every court. The closest pair is your blue on the indigo
  medina court under the dusk sky; it still reads (the tuned light blue and
  the thicker dark rim).
- Numbers choice: the Ramadan and Eid greetings carry no digits. Under 123 a
  battle shows the clock, Sparks, costs, tower plates, damage numbers and
  the result in 0-9; back on ١٢٣ the next battle shows Arabic digits.
- Room screen: [animal] word + number with the Latin code under it fits at
  320, 390 and 1024. A Classic page joins by the Latin code; a Golden page
  joins by typing the word with ال, without the shadda and with Arabic
  digits, number first or last.
- Eid crest: given once, worn from the greeting, kept after a reload, carried
  in a save code to a new tablet (the wardrobe shows it chosen there). With
  the switch off no crest is given.
- Settings at 320x640: both new rows fit inside the sheet (16-304 px).

## Numbers

- Tests: 265 files, 3,866 tests, all passing (81b23b6: 253 / 3,689).
- `src/game` and `server/` are unchanged; SIM_VERSION and PROTOCOL_VERSION
  are 3. The relay bundle is byte-identical to 81b23b6's.
- perf:budget on hook builds served by the production relay, fight frame
  draw calls / triangles, 81b23b6 then this branch then this branch in
  Ramadan:
  - Top level, Classic 390x844@2: 173/634,130, 174/634,254, 176/634,450.
  - Top level, Classic 1440x900@1: 178/659,318, 179/659,450, 178/659,326.
  - Top level, Golden 390x844@2: 194/655,580, 196/656,446, 202/657,662.
  - Top level, Golden 1440x900@1: 201/673,886, 202/674,630, 218/679,380.
  - Lowest level, Classic 390x844@2: 127/208,978, 127/208,978, 128/209,046.
  - Lowest level, Classic 1440x900@1: 128/229,394, 129/229,498, 130/229,566.
  - Lowest level, Golden 390x844@2: 148/225,776, 149/226,128, 156/227,476.
  - Lowest level, Golden 1440x900@1: 151/228,912, 150/229,128, 166/233,984.
  - All 11 Golden looks at 390x844@2, top and lowest level, with and
    without Ramadan (44 runs, 22 more on 81b23b6): every run within every
    gate. Most: empty 120 calls (legendary-peak, Ramadan) and 263,252
    triangles (frozen-peak, Ramadan; 81b23b6 already had 261,928 there),
    fight 210 calls and 665,008 triangles, 71 textures. Ramadan adds about
    6-8 calls on phones and 16-17 on wide views (the lantern strings).
- Shipped size (dist): 3,258,465 bytes on 81b23b6, 3,289,756 here. JavaScript
  1,957,915 to 1,986,069 bytes (gzip -9 615,368 to 625,608); CSS 266,136 to
  269,273 (gzip 52,402 to 52,986). No `window.__cr` and no festive staging in
  the shipped bundle.

## Open

- Settings at 320 px scrolls 6 px sideways inside the sheet, in both
  editions: the volume rows' value is pushed out. 81b23b6 does the same, so
  it is not from this round.
- The night looks still show a crescent moon outside Ramadan, and older
  bridge art has crescent finials (season-days.md, Open).

## Words for the family's Arabic reader (What's new)

- ساحات بألوان جديدة: "Arenas in new colours"
- لكل ساحة لونها الخاص.: "Each arena has its own colour."
- الأرقام كما تحب: "Numbers as you like". تحب is the usual address to any
  child; is it fine for a girl too, or should it be neutral?
- اخترها من الإعدادات.: "Choose them in Settings."
- لون فريقك على الرؤوس: "Your team's colour on the heads"
- حيوانات في رموز المباريات: "Animals in the game codes" (the lobby calls
  the code رمز مباراتك)
- Look: the turban picture on the heads tile, and the three court tiles.
