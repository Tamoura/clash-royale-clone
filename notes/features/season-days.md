# Round 7: Ramadan and Eid (S50)

Branch `r7/season-days`, on `r7/golden-floors` (81b23b6 plus the Golden
floors). Golden Age only: nothing changes in Classic.

## What changed for children

- **The tablet's own calendar.** The game reads today's Islamic date from
  the browser's own calendar data: the Umm al-Qura calendar first, the
  plain Islamic calendar where that one is missing, and nothing at all on
  a browser that has neither (no decorations, no keepsake, no error). It
  works offline; nothing is fetched. The windows, in the tablet's Islamic
  calendar:
  - **Ramadan: 28 Sha'ban to the last day of Ramadan.** The lanterns go up
    two or three days early: the official calendar can be a day off local
    moon sighting, the first night is the evening before the first fast,
    and families hang their lanterns in the days before. The greeting
    waits for 1 Ramadan (fix pass).
  - **Eid al-Fitr: 2 to 4 Shawwal; Eid al-Adha: 11 to 14 Dhu al-Hijjah**
    (fix pass; they started on the tablet's first day of Eid). A family
    whose local Eid is a day after the tablet's calendar would otherwise
    see the greeting on its last day of the fast or on the Day of Arafah.
    A greeting a day late is kinder, and the window still covers every
    family's own days of Eid.
- **Ramadan's lanterns.** Strings of the lanterns the Golden Age arenas
  already hang (the look's own glass colours plus a warm amber), swagging
  over the far end of the arena on every screen and along both sides on
  screens wide enough to show the sides. They hang off the court, never
  over the middle of the lanes, and the near end stays clear so nothing
  crowds the hand of cards.
- **A warm dusk sky** in battle while the lanterns are up: the sky turns
  violet at the top and apricot at the horizon, the sun is a late
  afternoon gold, the shade gets a soft violet fill and the lamp pools glow
  as they do at dusk. The court itself keeps its brightness (a test holds
  the floor within half a percent of a normal day), so troops and team
  colours read as before, the colour-blind pair included. The moon, on the
  night arenas, is round all year in both editions (fix pass), so no
  crescent hangs among the lanterns. It is dusk all day: nothing depends on the hour.
- **Home** gets the same dusk: a violet-into-apricot band over the far
  town on phones, and an evening fade round the arena on a tablet held
  sideways.
- **A greeting once per Ramadan.** The first time a child comes to Home in
  Ramadan, a calm sheet says "رمضان كريم" with a picture of a lantern
  string and one line, "الفوانيس تزيّن كل الساحات." (Lanterns light up every
  arena), and a Got it button. It never comes back that Ramadan. It is a
  Home sheet like Welcome back and What's new, so it never shows over a
  battle, the guided first battle or the edition gate, and never with
  another sheet (Welcome back first, then the greeting, then What's new,
  one per visit to Home). No date, no number, no countdown.
- **An Eid keepsake: the Eid crest.** The first time the game opens in an
  Eid window (either Eid), the child is given the Eid crest, a banner for
  their towers: a rosette of ten round petals over a band of gold
  diamonds, drawn from the game's own motifs. The whole keepsake, as the
  greeting shows it, is a round shield with a band of diamonds and the
  rosette, on a swallow-tailed banner, with a kite flying over it. No
  crescent, no star, no building, no writing. Home then shows one Eid
  sheet, "عيد مبارك!", with the crest, "تذكار لأبراجك: شعار العيد." and
  "يبقى لك دائمًا. تجده في خزانة الأبراج.", a button "ضعه على أبراجي" (Put it on
  my towers) and Got it. The crest is given once and kept forever: it is a
  progress key, so it travels in save codes, and nothing ever takes it
  back. It is never announced in advance: the wardrobe does not show it
  until it is owned, and no screen mentions it before.
- **Where the crest lives: the Tower wardrobe** (Me, Tower wardrobe,
  Banner). Chosen over a badge on the Me screen because a banner is
  something the child sees on their own towers in every battle and can
  put on or take off; the wardrobe already has the "only what you own"
  rules, Surprise me and save codes; and it costs no extra drawing (it
  replaces the banner's pattern, within the banner's 120-triangle budget).
- **Settings, Display: "Seasonal decorations"** ("زينة رمضان والعيد",
  "فوانيس في رمضان وتهنئة في العيد."), Golden Age only, on by default. Off
  takes the lanterns, the dusk sky and the greeting down at once (no
  reload) and gives no crest; a crest already given stays. The switch is
  in the settings blob, so it stays on this tablet and never rides in a
  save code.
- Nothing invites late-night play: the decorations follow the date only,
  never the hour; there is no streak, no reward for coming back, no
  notification and nothing to miss (the crest waits for whichever Eid
  comes next).

## Keys

- `cr-clone-keepsakes` (progress, JSON `{ "eid-crest": "<the Eid it came
  at>" }`): keepsakes owned. Travels in save codes.
- `cr-clone-festive-seen` (device, text): the last Ramadan or Eid greeting
  shown on this tablet.
- `seasonal` inside `cr-clone-settings` (settings class, no new key).

## How it works (for the next person)

- `src/meta/festive.ts`: the seam. `festiveOf(date)` gives Ramadan, an Eid
  or nothing for a Date, with an occasion id (`ramadan-1448`,
  `eid-1448-10`, `eid-1448-12`); `readHijri` reads the calendar
  (`islamic-umalqura`, then `islamic`; a browser that does not know a
  calendar quietly resolves to the Gregorian one, which is skipped);
  `FESTIVE_WINDOWS` holds the windows; `festiveState` is the rule (Golden
  Age, switch on, Ramadan for the lanterns).
- `src/meta/keepsakes.ts`: `giveEidCrest` (once, never removed).
- `src/ui/festiveWire.ts`: reads the day at start and on every Home,
  puts the decorations up or down, marks `<html data-festive>` for Home's
  CSS, gives the crest; `wearEidCrest` for the greeting's button.
- `src/ui/festiveSheet.ts` and `src/ui/whatsNew.ts`: the greetings, as a
  third kind of Home sheet. `src/ui/crestArt.ts`: the SVG pictures.
- `src/render3d/scene/arena/festoons.ts`: the lantern strings (built once
  per arena look, batched, no shadows, lighter lanterns); `FESTIVE_DUSK`
  in `src/render3d/scene/sky.ts`: the dusk colours.
- `src/render3d/scene/views/towerCraft.ts`: the crest banner pattern in 3D.
- Staging, hook build only (`import.meta.env.DEV`): `?festive=ramadan`,
  `?festive=eid`, `?festive=eid:eid-1448-10`, `?festive=none`, and
  `window.__cr.festive("ramadan")`. `perf-budget --festive ramadan`. The
  shipped game always follows the calendar and has neither.

## How it was checked

- Tests (new: `festive.test.ts`, `keepsakes.test.ts`, `festoons.test.ts`,
  `festiveSheet.test.ts`, `festiveWire.test.ts`; added to: wardrobe,
  wardrobe screen, settings, prefs, ornaments, tower looks). Both edges of
  every window, every day of a year swept, the fallback from Umm al-Qura
  to the plain Islamic calendar, a browser with no Islamic calendar
  (Gregorian only, a throwing formatter, no formatter, no formatToParts,
  non-Latin digits, an invalid date), the real calendar on fixed days of
  2026 (never today), the switch (decorations down and back up at once,
  no crest with it off, a crest already given kept), Home re-reading the
  day, the greeting once per Ramadan, the Eid greeting only with a crest
  from this Eid, the crest given once, kept, and carried through a save
  code, Classic never showing it, the lanterns off the court and out of
  the middle, the court's brightness at dusk, and no crescent in any new
  shape or picture. Two existing wardrobe tests changed on purpose
  (the earn sources now include the keepsake, and "everything owned at the
  top of the trail" now means everything but the keepsake).
- Gates: `tsc --noEmit` clean; `vitest run` 258 files, 3,791 tests (was
  253 / 3,689); `npm run build:all` clean; `git diff 81b23b6 -- src/game`
  and `server/` empty; SIM_VERSION and PROTOCOL_VERSION still 3.
- perf:budget, Ramadan staged (`--festive ramadan`), empty board / 12-card
  fight, calls and triangles, against 81b23b6:

  | Level | View | Edition | 81b23b6 | Ramadan |
  | --- | --- | --- | --- | --- |
  | top | 390x844@2 | Classic | 98 / 175, 251,234 / 634,386 | 98 / 175, 251,234 / 634,390 |
  | top | 1440x900@1 | Classic | 102 / 178, 276,302 / 659,322 | 102 / 179, 276,302 / 659,454 |
  | top | 390x844@2 | Golden | 105 / 196, 254,582 / 655,826 | 112 / 203, 255,930 / 657,174 |
  | top | 1440x900@1 | Golden | 111 / 203, 272,762 / 674,078 | 128 / 219, 277,722 / 678,970 |
  | lowest | 390x844@2 | Classic | 65 / 127, 107,053 / 208,978 | 65 / 126, 107,053 / 208,874 |
  | lowest | 1440x900@1 | Classic | 69 / 128, 127,597 / 229,394 | 69 / 130, 127,597 / 229,566 |
  | lowest | 390x844@2 | Golden | 72 / 147, 110,149 / 225,672 | 79 / 155, 111,497 / 227,124 |
  | lowest | 1440x900@1 | Golden | 76 / 150, 113,241 / 228,844 | 93 / 166, 118,201 / 233,700 |

  Classic is unchanged (within the usual one or two calls of wobble).
  Ramadan costs the Golden Age 7 calls and about 1,350 triangles on a
  phone (the far-end strings) and 16 to 17 calls and about 5,000
  triangles on a wide screen (the side strings too), and one texture (the
  dusk sky). The 1440 empty board was already over the 260,000-triangle
  target before (272,762), and stays under the 300,000 gate. Eid adds
  nothing (no lanterns; the crest banner replaces a banner's pattern).
  Every Golden look, one by one, Ramadan staged:

  | Court | Top 390x844@2 | Top 1440x900@1 | Lowest 390x844@2 | Lowest 1440x900@1 |
  | --- | --- | --- | --- | --- |
  | courtyard | 112 / 255,930, 203 / 657,178 | 128 / 277,722, 218 / 678,842 | 79 / 111,497, 154 / 227,020 | 93 / 118,201, 168 / 233,872 |
  | oasis | 112 / 251,902, 203 / 653,158 | 128 / 273,694, 220 / 675,014 | 79 / 107,469, 156 / 223,164 | 93 / 114,173, 168 / 229,844 |
  | dunes | 112 / 252,110, 204 / 653,426 | 128 / 273,902, 220 / 675,210 | 79 / 107,677, 156 / 223,372 | 93 / 114,381, 166 / 229,880 |
  | souk | 117 / 255,932, 209 / 657,240 | 135 / 277,724, 226 / 678,976 | 84 / 111,499, 160 / 227,124 | 100 / 118,203, 173 / 233,702 |
  | copper | 114 / 254,730, 205 / 655,990 | 130 / 274,892, 222 / 676,204 | 81 / 108,857, 156 / 224,378 | 95 / 113,677, 168 / 229,176 |
  | andalus | 112 / 255,684, 203 / 656,932 | 128 / 275,846, 220 / 677,170 | 79 / 111,251, 154 / 226,774 | 93 / 116,071, 166 / 231,570 |
  | artisans | 111 / 255,828, 203 / 657,160 | 127 / 275,990, 219 / 677,310 | 78 / 111,395, 154 / 227,020 | 92 / 116,215, 165 / 231,714 |
  | alhambra | 110 / 255,660, 204 / 656,992 | 128 / 275,846, 220 / 677,158 | 79 / 111,251, 154 / 226,774 | 93 / 116,071, 166 / 231,570 |
  | atlas | 112 / 263,276, 204 / 664,596 | 128 / 283,726, 220 / 685,046 | 79 / 113,083, 155 / 228,708 | 93 / 118,191, 166 / 233,688 |
  | ghouta | 112 / 256,840, 204 / 658,164 | 128 / 277,002, 220 / 678,318 | 79 / 109,887, 156 / 225,582 | 93 / 114,707, 168 / 230,378 |
  | medina | 118 / 255,908, 212 / 657,256 | 140 / 277,724, 232 / 679,048 | 87 / 111,499, 162 / 227,022 | 105 / 118,203, 180 / 233,874 |

  Against the Golden floors table (the same courts at 390x844@2, top
  level, no lanterns) that is 4 to 9 more calls and 1,100 to 1,400 more
  triangles per court. All 44 runs are within every gate; the heaviest is
  the Atlas board at 1440x900 (empty 128 calls / 283,726 triangles, over
  the 260,000 target as it already was without lanterns, under the
  300,000 gate; fight 220 / 685,046), and the most calls are the medina's
  (140 empty, 232 fight, under 220 and 450).

- Shipped bundle against 81b23b6: JavaScript 1,971,546 bytes (+13,631),
  619,822 gzipped (+5,267); CSS 267,378 (+1,242); dist 3,273,338
  (+14,873). The shipped build has no `window.__cr` and no `?festive=`.
- The shipped build with the browser clock set (Playwright), so the real
  calendar path ran: Golden Age 390x844 touch on 2027-02-20 (Ramadan:
  lanterns, dusk, greeting once), 320x640 touch on 2027-03-10 (Eid
  al-Fitr: crest given, Eid sheet, wardrobe), a tablet 1024x768 on
  2027-02-20, a portrait tablet 820x1180 on 2027-05-17 (Eid al-Adha:
  `eid-1448-12`), 1440x900 with a mouse on 2027-02-20, and 390x844 today
  (nothing, as expected); Classic 390x844 on 2027-02-20 and 1440x900
  today (nothing: no lanterns, no greeting, no switch, no crest). No
  console errors, no sideways scroll, nothing under 12px.
- The hook build, staged: Home and battle at 390x844, 1024x768 and
  1440x900 before (81b23b6) and after; the Eid greeting, "Put it on my
  towers", the wardrobe and the crest flying in battle; a reload shows no
  second greeting; the switch off takes the lanterns, the dusk and the
  `<html>` mark down at once; Classic has no switch and stays plain even
  with `?festive=ramadan`. The colour-blind pair with reduced motion in
  Ramadan reads as before.
- A friend game between this build (Ramadan staged) and 81b23b6 on one
  relay: both pages agreed on every checksum sync, no errors; the host
  saw the lanterns and dusk, the guest its usual arena.

## Open

- Done in the fix pass: the bridges' arches and wall posts carry the
  towers' brass ball-and-spear top, and the moon is round all year.
- On a phone the Home dusk band is gentle (the arena picture at the top
  of Home is small); on a sideways tablet it is clear.
- At the second Eid of a year, a child who already has the crest gets no
  greeting and nothing new (one keepsake, once). A second keepsake or an
  Eid greeting every Eid would be a small change in `festiveSheet.ts`.
- The greeting-seen mark is per tablet: a child who moves to a new tablet
  with a save code in the middle of Ramadan sees the Ramadan greeting once
  more there. It keeps every occasion greeted (the newest twelve), so
  moving the tablet's clock back and forth never greets one twice (fix
  pass; it used to keep only the last one).
- On a phone in portrait the far end's fanoos hang bigger (scale 1.45,
  as big as still clears the kerb; the usual 1.1 elsewhere), a second
  set shown only while no long side is in the frame.

## Arabic words to check (family's native reader)

- "رمضان كريم": Ramadan Kareem, the greeting's title.
- "الفوانيس تزيّن كل الساحات.": Lanterns decorate every arena.
- "عيد مبارك!": Eid Mubarak.
- "تذكار لأبراجك: شعار العيد.": A keepsake for your towers: the Eid crest.
- "يبقى لك دائمًا. تجده في خزانة الأبراج.": It stays yours always. You find it
  in the Tower wardrobe.
- "ضعه على أبراجي": Put it on my towers (the Eid sheet's button).
- "شعار العيد يرفرف على أبراجك.": The Eid crest flies on your towers (the note
  after the button).
- "شعار العيد": the crest's name in the wardrobe. Is "شعار" right for a
  crest on a banner, or would "وسام العيد" or "راية العيد" sit better?
- "تذكار العيد": An Eid keepsake (how the wardrobe says it was earned).
- "زينة رمضان والعيد": the Settings switch, Seasonal decorations (in Arabic it
  names Ramadan and Eid; in English it says Seasonal decorations).
- "فوانيس في رمضان وتهنئة في العيد.": Lanterns in Ramadan, a greeting at Eid
  (the switch's line).

## Golden Age looks to check

- The dusk sky in battle (violet top, apricot horizon, warm sun): festive
  and calm, or too strong? Does the court still feel like daytime to
  play on?
- The lantern strings: the right number, the right colours, hung where
  they should be (far end on phones; far end and sides on wide screens)?
- The Home dusk on a phone (gentle) and on a sideways tablet.
- The Eid crest: the rosette of ten round petals, the band of diamonds,
  the swallow-tailed banner and the kite. Does it read as Eid joy, with
  nothing that looks like a religious sign?
- The crest on the towers in battle: the rosette over three gold
  diamonds on the team cloth.
- The lantern icon in Settings and on the Ramadan sheet.
- The bridges' brass tops among Ramadan's lanterns (they were crescents).
