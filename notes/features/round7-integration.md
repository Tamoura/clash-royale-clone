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
- Shipped size (dist): 3,258,465 bytes on 81b23b6, 3,289,764 here. JavaScript
  1,957,915 to 1,986,069 bytes (gzip -9 615,368 to 625,599); CSS 266,136 to
  269,281 (gzip 52,402 to 52,987). No `window.__cr` and no festive staging in
  the shipped bundle.

## Fix pass (review findings)

Small commits after d5f309c, each with its tests.

- **No star, no crescent.** The Golden lattice behind menus, sheets and the
  hand tray (`--ar-khatam`, two squares, one turned 45 degrees) is now a
  lozenge lattice: a diamond tied to the tile's corners. The Golden Age
  tile on the first screen wears a round-petal rosette, not the ten-point
  star. A guard test reads every picture in the stylesheets, the first
  screen's cards and the Ramadan and Eid art, and fails on two equal
  squares on one centre or on a star outline. The bridges' arches and wall
  posts carry the towers' brass ball-and-spear top, and the moon is round
  all year in both editions; tests pin both. (The bridge and moon commit is
  the same change as on r9/golden-arenas, taken as is so the two merge
  cleanly.)
- **Modest dress.** Every Golden woman now wears a full head cover, each in
  her own colour (golden-troops.md, Open), and a test casts rays round each
  head: no hair on any side down to the nape, face open. The cover's
  collar drops under the chin in front: from the battle camera above it
  lay across the mouth, and in the darker covers it read as a beard. A
  test keeps the face clear between the chin and the brows.
- **Squint pairs.** Golden pairs at 0.75 or more: 15 before the fix pass,
  5 now, 6 on 81b23b6. The archers' quiver now rides high over the left
  shoulder (archers / bow princess 0.84 to 0.81). Three pairs are still
  new against 81b23b6 (golden-troops.md, Open, with what was tried); a
  different cut or colour of cover is a look for the family to choose.
- **A crescent by accident.** The firecracker's rocket tube had its gold
  band off the tube's axis, so from behind (how a child sees their own
  troops) it showed as a gold crescent on the plum end. The rim now sits
  on the axis at the mouth: a round gold cap. Older than this round.
- **Fallback rigs.** The five Golden rigs used while the troop pack is late
  wear a team piece up top, measured by the same test as the pack's rigs.
  Bats: unchanged (a deep violet swarm a few pixels tall; the circle and
  collar show the side). Owner's call.
- **Court colours.** The olive court of the Artisans' House turned honey
  under its warm light, 4.3 from the Training Ground on screen. A greener
  plaster broke the colour-blind orange team's clearance (6.5 against 11.6),
  so its light went neutral instead: 7.2 apart on screen. A test keeps all
  Golden courts 6 or more apart under each look's own sun and grade.
- **Ramadan lanterns on a phone.** In portrait the far end's fanoos hang
  bigger (scale 1.45), only while no long side is in the frame.
- **Greetings.** Each occasion is greeted once, even with the clock moved
  back and forth. Ramadan's greeting waits for 1 Ramadan (the lanterns still
  go up a few days early). Eid's greeting and crest come from the second
  day of Eid, never on a family's last fasting day or the Day of Arafah.
- **Room codes.** Pasting the game's own Share message ("نازلني! الرمز ذئب
  ٥٢٦ - WOLF526") joins its game. Inside an Arabic sentence the code reads
  word first ("ذئب ٥٢٦"), and the invite sheet and first screen say مباراة.
  More spellings read as their animal (codes-numbers.md, item 6). ثعلب stays
  the fox's twin in room codes; nicknames.ts says why. Three screen-reader
  labels say their numbers in the Numbers choice's digits.

### Fix pass gates

- `npx tsc --noEmit` clean. Tests: 265 files, 3,908 tests, all passing.
- `src/game` and `server/` unchanged against 81b23b6.
- `npm run build:all`: shipped size (dist) 3,290,370 bytes (81b23b6
  3,258,537 built the same way; d5f309c 3,289,764). JavaScript 1,986,657
  bytes, gzip -9 625,327 (81b23b6 1,957,932 and 614,571); CSS 269,299,
  gzip 52,985 (81b23b6 266,176 and 52,386). No `window.__cr` in the
  shipped bundle.
- perf:budget on a hook build served by the production relay, fight frame
  draw calls / triangles, 81b23b6 then this head:
  - Top level, Classic 390x844@2: 173/634,130, 174/634,254.
  - Top level, Classic 1440x900@1: 178/659,318, 181/659,482.
  - Top level, Golden 390x844@2: 194/655,580, 195/660,150 (Ramadan
    203/661,630).
  - Top level, Golden 1440x900@1: 201/673,886, 201/678,334 (Ramadan
    221/683,582).
  - Lowest level, Classic 390x844@2: 127/208,978, 126/208,874.
  - Lowest level, Classic 1440x900@1: 128/229,394, 128/229,394.
  - Lowest level, Golden 390x844@2: 148/225,776, 147/225,986 (Ramadan
    154/227,334).
  - Lowest level, Golden 1440x900@1: 151/228,912, 149/229,054 (Ramadan
    165/234,028).
  - The Golden looks touched by the fix pass (training-camp,
    builders-workshop, legendary-peak) at 390x844@2, top and lowest
    level, with and without Ramadan: every run within every gate. The
    brass bridge tops take about 4,400 triangles off an empty Golden
    battle at the top level; the troops' new pieces (collars, quiver,
    tube rim) add about 3,700 to a fight.
  - The machine was shared and loaded (load average 25 to 30), and five
    top-level runs timed out before their battle started (the tool clicks
    Start 0.6 s after opening the sheet). Those five were measured with a
    scratch copy of the tool that waits until the battle is playing; what
    it counts and the gates are the same.

## Open

- Eid starts a day late on purpose (fix pass): the greeting and the Eid
  crest come on the tablet's second day of Eid, so a family whose Eid is a
  day after the tablet's calendar never sees "عيد مبارك!" on its last day
  of the fast or on the Day of Arafah. Families whose Eid matches the
  tablet see nothing on the first day of Eid. If the owner prefers the
  first day, it is one number per Eid in `FESTIVE_WINDOWS`
  (`src/meta/festive.ts`).
- Settings at 320 px scrolls 6 px sideways inside the sheet, in both
  editions: the volume rows' value is pushed out. 81b23b6 does the same, so
  it is not from this round.
- Older art not named in this round's review: the player crests (both
  editions, `src/ui/icons.ts`) include a five-point star emblem and a
  crescent emblem, several screens use a five-point star icon for stars
  earned and best season, and the Golden hand tray's ornament is "✦ ❖ ✦"
  (two four-point sparkles round a diamond, `#hud::before`). Changing a
  crest emblem changes what a child already picked, so this is the
  owner's call.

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

From the review (fix pass):

1. Eid crest line "شعار العيد يرفرف على أبراجك": a شعار (emblem, also
   "logo" or "slogan") does not flutter, and the thing is a banner.
   Perhaps "راية العيد ترفرف على أبراجك." (the verb then feminine).
2. "رمضان كريم" follows the card, but some Gulf families avoid it and say
   "رمضان مبارك" or "مبارك عليكم الشهر". Which one?
3. "الأرقام كما تحب", "اخترها", "تجده", "تأكّد" and "ضعه" speak to a boy, as
   the whole game does (masculine for everyone, no feminine forms). Keep it,
   or use neutral wording here, such as "الأرقام على ذوقك" and "مكانه خزانة
   الأبراج"?
4. Done in the fix pass: the first screen's joining line and the invite
   sheet now say "مباراة ذئب ٥٢٦" (they said "joining a wolf" and اللعبة).
   Is مباراة right in both?
5. At Eid al-Adha a child who got the crest at Eid al-Fitr sees no
   greeting. Is a plain "عيد مبارك!" wanted then?
6. Older: "١٠٠%" uses the Latin % sign, not "٪", and the replay speed
   button says "٢x" where other places say "×٢". Which forms?

Looks from the fix pass:

7. The faint lattice behind every Golden menu, sheet and the hand tray is
   now lozenges (a diamond tied to its neighbours, a small diamond where
   four tiles meet); it was the eight-point star of two squares. Right?
8. The Golden Age tile on the first screen and in Settings > Edition shows
   a round-petal rosette (the floor's rosette), not the ten-point star.
9. The bridges' arches and wall posts wear the towers' brass ball and
   spear, and the night moon is round all year.
10. The women troops' full head covers, the collar under the chin, the
    archers' quiver over the shoulder, and the firecracker's gold tube cap
    (golden-troops.md, Arabic words and looks).
