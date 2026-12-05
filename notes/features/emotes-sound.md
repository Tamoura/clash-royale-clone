# Emotes and sound: drawn emotes (S08), the Music choice and Calm sound (S59) (round 8)

Branch `r8/emotes-sound`, built on round 7's `r7/integrate` at 23cf772
(round 7 is not live yet). Only pictures, sounds and settings changed:
`src/game`, `server/`, SIM_VERSION (3), PROTOCOL_VERSION (3), card ids,
storage keys, cache names and data-edition are as they were, and the relay
and its messages are untouched. No new storage key: the two new settings are
fields in `cr-clone-settings` (this tablet only, never in a save code).

Every Arabic word is a best effort; the list at the end is for the family's
native Arabic reader.

## S08: our own drawn emotes

What a child sees:

- The chat bubble's tray shows five drawn pictures instead of the tablet's
  emoji: a waving hand (hello), a thumbs up, a sparkle burst (wow), a heart
  and, new, a banner held high (cheer). They look the same on every tablet,
  in the game's inked toy style: flat colours, a dark outline, round shapes.
- The bubble over a king shows the same picture, drawn on the bubble's
  canvas from the same shapes, so tray and bubble always match.
- Each emote has its own tiny, soft sound (two rising blips for a wave, a
  shimmer for wow, a small "ta-da" with a flag's flutter for cheer, a bell
  for the crown, two soft claps...). Only sine and triangle tones and a
  breath of noise, all over within half a second, never louder than the old
  pop. Classic plays them on C, the Golden Age on D (its jingles' notes),
  with riq jingles on the cheer.
- Golden Age tints where they fit: teal cuffs with a gold band on the hands,
  a teal banner with a saffron stripe on a brass pole, teal and saffron
  sparkles, kite and rosette, turquoise and coral jewels on the crown. Hands
  are one warm tone in both editions.
- The Crown Pass emotes (crown, clap, fire, muscle, star, handshake) are
  drawn too. Two got kinder pictures, keeping their ids so an emote already
  won stays won: "fire" is now a kite and "muscle" a rosette (a prize
  ribbon of ten round petals). "star" is drawn as a sun with round rays
  standing apart from it, because the game draws no stars. Each has a name
  in both languages: the tray reads it out, and claiming one says "New
  emote: Kite" instead of showing an emoji. A pass tier shows the picture.
- Never a face: no laughing, crying or angry face, no king's or troop's
  face, no "oops". The crying face (id 1) is now retired like laughing (0)
  and angry (3): an older build sending it shows nothing here. The bot still
  only says wow, thumbs up or a wave, never cheer.

The wire, and older builds:

- Every build since friend games shipped accepts emote ids 0 to 7
  (`src/net/validate.ts` EMOTE_COUNT 8); an id of 8 or more fails the
  frame. Ids 0, 1 and 3 are the retired faces, and 2, 4, 5 and 6 keep their
  meaning (thumbs up, wave, wow, heart). The one free id, 7, carries cheer.
  So five is the most this protocol allows; a sixth would need a protocol
  and relay update on every tablet.
- The live build (81b23b6) has no picture for 7 and shows nothing; the
  match goes on. Tested (`src/ui/emotes.test.ts`, `src/match/onlineInvite.test.ts`
  with the live build's own table) and played (see "How it was checked").
- The send gap stays as it was (one emote every 2 s online).

How it works:

- `src/ui/emoteArt.ts`: eleven pictures on a 48 x 48 box, each a list of
  layers of SVG path data, circles and ellipses. `emoteSvg()` writes inline
  SVG for the tray and the Crown Pass; `drawEmote()` paints the same shapes
  on a canvas (Path2D). A layer is one silhouette: all its pieces' ink, then
  all their colour, so a hand's palm, fingers and thumb share one outline.
- `src/ui/emotes.ts`: the wire table now names pictures (`EMOTES`), the
  picker has five, `emoteArtFor()` replaces the old glyph lookup.
- `src/render3d/scene/fx/pool.ts` `paintBubble()` draws the inked disc as
  before, then the picture, in the edition's tints. `showEmote()` takes a
  picture name; a name with no picture shows nothing.
- `src/meta/pass.ts` `PASS_EMOTES`: id, picture and name; same ids, same
  unlock order, same key (`cr-clone-emotes-unlocked`).
- `src/audio/sound.ts` `emotePop(art)`: the sound per picture.
- The emoji guard (`src/ui/noEmoji.test.ts`) no longer exempts the emote
  list: the emotes are not emoji any more.

Guards: `src/ui/emoteArt.test.ts` checks every picture in both editions: no
text, no letters, no emoji; no arc in a path and no circle biting the
middle of another colour's (so nothing can make a crescent); four-pointed
sparkles, sun rays standing apart, ten rosette petals (no star); and that
the canvas paints exactly the SVG's elements, in the same colours and order.

## S59: Music (Full, Rhythm only, Off) and Calm sound

What a child and a grown-up see (Settings > Sound, both editions):

- Master volume, Music volume (the old "Music" slider, same place), Effects,
  then a new **Music** row: Full / Rhythm only / Off, with a line under it
  ("The tune and its drums", "Just the drums, no tune", "No music. Sound
  effects stay on."). Then **Calm sound** (off unless switched on), with
  "Softer sounds, gentle drums, no crowd cheers." under it. Mute everything
  stays last. The words name only what is heard.
- Rhythm only plays just the drum parts of the menu and battle music: no
  melody, no horns, no drone, no plucked final-seconds line. Hats and riq
  jingles stay (they are drums). The battle's hushed bed (a tutorial step
  holding the clock) is the drone, so Rhythm only waits in silence there.
- Off plays no music at all; the music keeps its place in time, as muted
  does, so switching back picks up where it is.
- Sound effects are not music: they stay on in every choice.
- Calm sound, for bedtime and younger children: effects about 4.5 dB softer
  and duller (a low-pass at 3.2 kHz), no crowd cheer or groan after a crown
  or at the end, and gentle drums (softer, the downbeat no harder, and
  overtime adds no rolls, ghost strokes or harder groove). Emote sounds go
  through the effects and are calmer too.
- The Classic menu tune had no drum part, so Rhythm only would have been
  silent there. It now has a light hand drum and shaker line (a soft
  frame-drum stroke on the beats, ghost shaker taps between). It plays
  quietly under the full tune too, as the Golden Age menu's darbuka always
  has (owner's choice made for them, see below).

How it works:

- `prefs.musicStyle` ("full" | "rhythm" | "off", default "full") and
  `prefs.calmSound` (default false) in `src/ui/prefs.ts`; the settings
  note in `src/meta/saveKeys.ts` names them.
- `src/audio/music.ts`: `styleParts()` (what a choice plays),
  `RHYTHM_LIFT` (how much Rhythm only lifts the drums, measured below),
  `CALM` (drum and effect levels, the low-pass), and the Classic menu's
  drum line (new letters K and P).
- `src/audio/sound.ts`: `playStep()` books only the drum parts under Rhythm
  only and nothing under Off; the effects bus feeds a low-pass before the
  master (open at 20 kHz unless Calm); `busGains()` softens the effects
  under Calm; `crowd()` stays quiet under Calm; the K and P voices.
- `src/ui/screens/settings.ts`: the Music row and the Calm switch; two new
  drawn icons (a hand drum, a soft cloud) in `src/ui/icons.ts`.

Loudness (the War Drums offline render harness: the game's own engine in
headless Chromium on an OfflineAudioContext, default volumes, the music
bus, EBU R128 integrated from 1 s; 38 s of menu, 61 s of battle):

| Track | Full | Rhythm only (lifted) | Rhythm only before the lift |
|---|---|---|---|
| Classic menu | -27.3 LUFS | -28.2 | far quieter (lift 2.4: -34.6) |
| Classic battle, normal / double / overtime | -30.9 / -29.7 / -28.7 | -31.0 / -29.9 / -28.5 | |
| Golden Age menu | -26.0 | -27.4 | (lift 2.4: -33.3) |
| Golden Age battle, normal / double / overtime | -31.0 / -30.1 / -29.2 | -31.1 / -30.5 / -29.1 | |

So Rhythm only plays within 1.4 LU of Full in the menus and 0.4 LU in
battle (`RHYTHM_LIFT`: menu 5, battle 1.2). True peak on the music bus stays
at -8.7 dBTP or below (Full: -10.1 or below), well under the limiter.

**Changed in the fix pass (menus only).** The review found Rhythm only in
the menus was about a third silence (one drum stroke about every 1.15 s)
and peaked louder than Full. Now, under Rhythm only and only there, a soft
shaker (riq) pulse plays on the off-beats between the drum's strokes
(`keep` in the menu tracks, `KEEP_LEVEL`, `KEEP_OFFBEAT`; a gentle bandpassed
noise voice, slow attack), and the menu lift is 3.5 instead of 5 (battle
stays 1.2). Measured the same way (the first 38 s of the menu, music bus;
"quiet" is the share of 400 ms windows below -45 LUFS):

| Menu | Full | Rhythm only before | Rhythm only now |
|---|---|---|---|
| Classic | -27.3 LUFS, TP -14.4, 0% quiet | -28.2, TP -11.2, 30% quiet | -32.3, TP -12.7, 0% quiet |
| Golden Age | -26.0, TP -12.8, 0% quiet | -27.4, TP -10.2, 37% quiet | -31.4, TP -13.5, 1% quiet |

Rhythm only is now a steady pulse, a few LU under Full (it is the lighter
choice). Its loudest 400 ms moments are 3 LU (Classic) and 4 LU (Golden
Age) under Full's. Its sample peaks are under Full's in the Golden Age
(2.6 dB over before) and 1.7 dB over in Classic (3.2 before), far below
the limiter; lowering the shared lift further would make the Golden Age
pulse quieter still, so it was left there. Calm sound with
Rhythm only: Classic -36.8, Golden Age -35.6. Nothing else changed: Full,
Off and every battle track book the same notes as before.

- The Classic menu's new drum line adds 0.1 LU to its Full mix (-27.4
  before, -27.3 now); the Golden Age menu and both battle tracks at Full
  are unchanged (-26.0, -30.9).
- Calm sound, music bus: Classic battle -33.3 / -31.9 (normal / overtime,
  against -30.9 / -28.7), Golden Age -33.3 / -32.2 (against -31.0 /
  -29.2); peaks about 5 dB lower. Menus: unchanged within 0.1 LU (Classic
  -27.4, Golden Age -26.0).
- Calm sound, battle effects (the War Drums 30 s event list: deploys, hits,
  a Fireball, a Comet, a tower falling with the crown cheer...), speaker
  output with no music. Classic: -30.5 LUFS without Calm, -35.0 with it
  (true peak -9.4 dBTP, now -15.1). Golden Age: -30.5 without, -35.1 with
  (true peak -10.8, now -14.9).
- Headless Chromium cannot be heard, so "by ear" here means the renders,
  their waveforms and these numbers. The renders are MP3s in the round's
  scratch folder (not in the repo) for the family to listen to.

## The tray with Crown Pass emotes (found while checking)

With every Crown Pass emote won, the tray holds eleven pictures (ten before
this round). In one row they ran off a phone's edge: at 390 x 844 the last
five, at 320 x 640 the last six, could not be reached. From six pictures the
tray now wraps into rows as wide as the cards and the King, hanging where
the five do and reaching down to the cards' bottom edge (`src/ui/styles/hud.css`,
the `.emote-tray:has(> :nth-child(6))` rule). At 390 x 844 that is two rows
in the tray's own space; at 360 and 320 wide it is three rows, and the top
row rises about 70 px over the board's edge (over your King's health
number) while the tray is open. The five battle emotes alone keep round 5's
single row, and online games never add the Crown Pass emotes (as before).
Tablets and desktops (the side panel) keep one row; all eleven fit there.
`src/render3d/emoteTrayRows.test.ts` checks the rule and the fit at six
phone and tablet sizes.

## How it was checked

Gates (on this branch):

- `npx tsc --noEmit`: clean.
- `npx vitest run`: the full run on a machine shared with three other
  tracks (load average about 43 on 4 CPUs) passed 3894 of 3909 tests in 259
  of 270 files; the 15 that failed were all timeouts or timing checks in
  files this branch does not touch (sim self-play and pacing, bot ladder,
  rig bakes and budgets, arena and tower builds, the ornaments sweep, the
  placement map paint time). Run again alone, one worker, those 11 files
  pass: 245 of 245. The tray test was added after the full run (7 tests).
  This track's 13 test files: 168 of 168.
- `npm run build:all`: clean.
- `git diff 81b23b6 -- src/game` and `-- server`: empty.
- Bundle against 23cf772: the game's JS, CSS and HTML grow by 11,718 bytes
  (4,715 gzipped): `index.js` +11,203 (+4,625 gz), `index.css` +515 (+93
  gz). No new file, no new dependency.
- Merges: `git merge-tree` with `r8/grownups`, `r8/profiles` and
  `r8/rough-spots`: clean.
- A throwaway merge of all four round 8 branches (`r8/emotes-sound`,
  `r8/grownups`, `r8/profiles`, `r8/rough-spots`; never committed to a
  branch): `tsc` clean; 1859 tests in `src/ui`, `src/match`, `src/audio`,
  `src/meta` and the tray, bubble and effects tests pass (three slow files
  timed out under load and pass alone, 278 of 278).
- `perf:budget` (hook builds of this branch and of 23cf772, each on its own
  relay; 390 x 844 at DPR 2; draw calls / triangles):

  | Edition, level | Empty battle, this branch | 23cf772 | 12-card fight, this branch | 23cf772 |
  |---|---|---|---|---|
  | Classic, top (L0) | 96 / 251,210 | 96 / 251,210 | 176 / 634,282 | 175 / 634,382 |
  | Golden Age, top (L0) | 103 / 254,558 | 103 / 254,558 | 196 / 656,438 | 197 / 656,334 |
  | Classic, lowest (L4) | 65 / 107,053 | 65 / 107,053 | 126 / 208,874 | 128 / 209,046 |
  | Golden Age, lowest (L4) | 74 / 110,173 | 72 / 110,149 | 149 / 226,128 | 151 / 226,152 |

  The same within two draw calls, both ways (which troops and bubbles are
  on screen at the read moment differs from run to run; this branch adds no
  3D object and the bubble is the same one canvas sprite). The top level at
  1440 x 900 on this branch: Classic 100 / 276,278 empty, 182 / 659,534
  fight; Golden Age 109 / 272,738 and 203 / 674,518. Every run inside every
  gate.

Browser checks of the shipped build (the relay serving `dist/`, real
touch on phones, a mouse at 1440 x 900; quality low; every Crown Pass
emote won, the widest tray a child can have):

- Settings > Sound, both editions, at 390 x 844, 320 x 640, 1024 x 768 and
  1440 x 900: the Music row's three choices sit inside the row (44 px tall;
  47 to 59 px at 320, where "Rhythm only" and "الإيقاع فقط" take two lines),
  nothing under 12 px, no sideways scroll; the choice is stored.
- What the menu music plays for each choice, counted from the page's own
  audio nodes over 6 s (both editions): Full, 72 to 106 tones of which 38
  to 54 are long melody, pad and drone notes; Rhythm only, 4 to 11 short
  drum tones and 6 to 14 noise hits, no long note; Off, nothing at all. In
  battle under Rhythm only the long notes are drum skins (about 180 Hz,
  0.78 s) and the rest are short effects.
- The battle tray: all eleven pictures on the screen at every size, in
  both editions and left-handed (two rows at 390 x 844, three at 320 x 640,
  one row in the tablet and desktop side panel). Tapping cheer paints the
  bubble over the King.
- No page errors in any of these runs. (The Golden Age tablet and desktop
  runs first stopped on a tap that took longer than 30 s to answer on the
  busy machine; with longer waits they passed like the rest.)
- Owner pictures at DPR 2, before (23cf772) and after, both editions, a
  390 x 844 phone: the tray open with every Crown Pass emote, and the wave
  in the bubble over the King. Before, the tray's last pictures ran off the
  screen; after, all eleven sit in two rows. They are in the round's
  scratch folder (`scratch-emotes-sound/owner/`), not in the repo.

A friend match between the live build and this one (the live build's own
files, 81b23b6, on its own port with its socket passed through to this
build's relay, so both meet in one room):

- Round 1: the live build hosts (Classic, 390 x 844, real taps), this build
  joins (Golden Age, 390 x 844, real taps). The host sent its four, this
  build all five. The live build drew the wave, thumbs up, wow and heart it
  received (its own emoji) and drew nothing at all for cheer (no bubble);
  this build drew all nine bubbles. No page errors, no "out of sync".
- Round 2, the other way round: this build hosts (Classic, 1440 x 900,
  mouse) and sends all five, cheer last; the live build joins (Golden Age,
  320 x 640, real taps) and sends its four after the cheer arrived. The
  live build drew the four it knows, nothing for cheer, then its own four;
  this build drew all nine, the last four sent after the cheer. Both pages
  showed the same match clock at the end (2:42 and ٢:٤٢). No page errors.
- On a machine this busy the matches crawl (a second or two of match time
  a minute), and the relay closes any match after 12 minutes, which ended
  round 1 with "This match expired" on both sides, the same for both
  builds; it has nothing to do with emotes.

## Fix pass (after the round 8 review)

- **Hand emotes in the bubble.** On a phone the wave, thumbs up, clapping
  and good game hands turned into pale blobs on the off-white bubble. The
  bubble (and only the bubble: the tray is unchanged) now draws the hands
  in a deeper skin tone (`BUBBLE_SKIN`) with a heavier outline
  (`BUBBLE_INK` times the line width). Checked at 390 x 844 in both
  editions; perf:budget below, in round8-integration.md.
- **Rhythm only in the menus**: above.
- **The Music rows' Arabic words**: above.
- Not heard by ear: headless Chromium plays no sound, so the new menu pulse
  was judged by renders, waveforms and numbers; the family should listen
  once. The first 38 s of each menu, before and after (Full, Rhythm only,
  Calm with Rhythm only), are MP3s in the round's scratch folder
  (`r8/fix-scratch/audio/`), not in the repo.

## Open, and for later

- Round 9 (S16): the new results music needs a Rhythm only version and a
  Calm version. `styleParts()`, `RHYTHM_LIFT` (add the new track's own lift,
  measured the same way) and `CALM` in `src/audio/music.ts` are the seams.
- The friend's emotes can be hidden by a grown-up: that switch is the
  Grown-ups corner's (`r8/grownups`, `src/app/grownUps.ts`); this branch adds no
  mute of its own. The two branches merge cleanly (tried with
  `git merge-tree`); in the merge, `showOnlineEmote` checks the mute first,
  then shows the picture and plays its sound.
- What's new has no line yet for the drawn emotes and the Music choice;
  whoever writes round 8's What's new sheet can add them (`emoteSvg()` can
  draw the pictures there).
- The emote ids are full: 0 to 7 are all used or retired. A sixth new
  battle emote needs a protocol and relay update on every tablet.
- On the narrowest phones (320 and 360 wide) a child with every Crown Pass
  emote opens a three-row tray whose top row covers their own King's health
  number until a picture is picked or the tray closes.
- Not this branch's, seen while checking: at 320 x 640 the volume sliders'
  percentages (100%, 50%, 80%) run a few pixels past the screen's right
  edge in Settings > Sound, the same at 23cf772. The round's 320 look-over
  (`r8/rough-spots`) may want it.
- Owner's choices made for them (easy to change):
  - the fifth emote is cheer, a banner held high, named "Let's go!" (the
    Crown Pass already has a handshake for "good game"); the bot never
    sends it;
  - fire became a kite, muscle a rosette, and star is drawn as a sun;
  - wow is a burst of four-pointed sparkles (glints, not stars);
  - the crying face (id 1) is retired with laughing and angry;
  - the Classic menu's new light drum line also plays under the full tune;
  - Rhythm only lifts the drums (menus 3.5 times with a soft shaker pulse
    between strokes, battle 1.2 times); Calm sound: effects about 4.5 dB softer
    and duller, drums at 0.6, no crowd;
  - the Music volume slider is now named "Music volume", since the new row
    is called "Music" (in Arabic the slider stays «الموسيقى» and the new
    row is «نوع الموسيقى», so neither wraps at 390 px);
  - with six or more emotes the tray wraps into rows (above).

## Arabic words to check

New or changed words, with what they mean in English:

- هيّا! : "Let's go!" (the cheer emote's name in the tray)
- تاج : "Crown" (Crown Pass emote)
- تصفيق : "Clapping"
- طائرة ورقية : "Kite" (was the fire emote)
- وسام : "Rosette" (a prize ribbon; was the muscle emote). Is "وسام"
  right for a ribbon rosette, or is "شارة" or "وردة الفوز" better?
- شمس : "Sunshine" (the star emote, drawn as a sun)
- مباراة جميلة! : "Good game!" (the handshake)
- تعبير جديد: طائرة ورقية : "New emote: Kite" (the Crown Pass claim line,
  now with the emote's name instead of an emoji)
- كاملة : "Full"; اللحن مع الطبول : "The tune and its drums"
- الإيقاع فقط : "Rhythm only"; الطبول وحدها بلا لحن : "Just the drums,
  no tune"
- إيقاف : "Off"; بلا موسيقى. تبقى المؤثرات. : "No music. Sound effects
  stay on."
- الموسيقى : "Music volume" (the old Music slider; was renamed صوت الموسيقى
  in the track, which wrapped onto two lines at 390 px; back to its old
  word in the fix pass)
- نوع الموسيقى : "Music" (the new row's title; was الموسيقى)
- صوت هادئ : "Calm sound"; أصوات أنعم وطبول هادئة بلا هتاف. : "Softer
  sounds, gentle drums, no crowd cheers."
