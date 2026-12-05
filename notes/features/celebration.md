# A celebration on the field, then results music (round 9, S16)

Branch `r9/celebration`, from 094879b (the published end of round 8).
Nothing here changes what happens in a battle: `src/game` and `server/`
are untouched, SIM_VERSION and PROTOCOL_VERSION stay 3.

## Round 9 (S16)

### What children see and hear

- **The finish.** The winning blow still plays in slow motion, now for
  1.1 s (it was 1.6 s before the card). Then, for 2.4 s, a moment on the
  field:
  - **A win:** your King steps out from under his canopy, your King and
    your side towers' crews turn to you, puff up a little, hop and cheer
    with both arms up, and confetti in your team colour (with a little gold
    and cream) pops over each of your standing towers, three times. The
    stands cheer along.
  - **A loss:** your King gives a kind shrug (forearms out, palms open, head
    on one side). If his tower fell, he climbs up onto its rubble first,
    then shrugs: he is fine. Nothing on the other side cheers or mocks.
  - **A draw:** both Kings step forward and wave to each other.
  - A tap anywhere (or Enter, Space or Escape) skips straight to the card,
    except in the first 0.4 s after the finish (the finger that played the
    last card). After a skip the card's buttons wait 0.35 s, so the tap or
    key that skipped never presses OK or Play again.
  - With less motion (the setting or the tablet's own) there is no moment:
    the card comes after the same short pause as before (0.4 s).
- **The results card slides up** from the foot of the screen and stops
  under the top of the arena, so the fallen King, the confetti and the
  scoreboard stay in view (30% of the screen height, 140 to 300 px; on
  phones under 720 px tall 22%, 120 to 160 px). The dark scrim fades in
  under that line. The card's own timeline starts once it has slid up.
- **The scoreboard crown** changes and pops when the flying crown lands
  on it (it bumped about 0.9 s early before).
- **Sounds:** one rising chime per crown of yours as the card fills them;
  soft coin ticks while gold and trophies count up (never while trophies go
  down); a short results tune as the card comes (upbeat after a win, warm
  after a loss or a draw); and the loss jingle at the finish is kinder: three
  soft notes down onto a warm held chord, with no buzzy falling slide, and
  the crowd applauds softly instead of groaning (after a draw too).

### How it is built

- `src/render3d/celebration.ts`: the finish's timing (BLOW_MS 1100,
  MOMENT_MS 2400, SKIP_GUARD_MS 400, RESULT_TAP_GUARD_MS 350; reduced
  motion 400 ms and no moment).
- `src/render3d/hud.ts`: runs the timeline (slow motion, then
  `onFieldMoment`, then the card), the skip listeners, and the scoreboard
  crowns that wait for their flying crown (`crownFlying`, with a 1.5 s
  safety landing).
- `src/render3d/scene/celebrate.ts`: the moment on the field (which crew
  does what, the hops, the puff-up, the confetti bursts, the King on the
  rubble). Render only: it reads the battle, never writes it.
- `src/render3d/cast/poses.ts`: the cheer, the shrug and the wave as clips
  made over each crew's own idle. Each key says where a limb points in the
  character's frame, so the same pose fits every crew. The battle camera
  looks steeply down and the heads are big, so the hands are held wide and
  a little back, where the camera sees them beside the head.
  `tools/poseview.html` (dev server) shows them all.
- `src/render3d/cast/crew.ts`: the crew provider's `pose()`; towers.ts asks
  `crewMoment` each frame; `momentCrew` makes the King for the rubble.
- `src/render3d/scene/fx/presets.ts`: the `team-confetti` preset (big
  pieces, nudged toward the camera, at least 24 pieces at the lowest
  graphics level) and a `palette` emit option.
- `src/audio/music.ts`: the results tunes as data, "victory" and "warm",
  four bars each, melody (lead, bass, arp, pad) and drums as separate
  layers; they play once (`once`) and ring out a bar. Classic: brass over
  plucked bass and harp in D major (victory), flute over harp and pad
  (warm). Golden Age: the mizmar in maqam Rast over oud and qanun with a
  darbuka in Maqsum and riq (victory), the ney in maqam Bayati (warm).
  `RHYTHM_LIFT` has their lifts; the warm tune has a Rhythm only
  time-keeper like the menu's.
- `src/audio/sound.ts`: `playResults()` (waits for the jingle, out of the
  results duck), `crownChime(i)`, `coinTick(k)`, `LOSS_JINGLE`.
- `src/render3d/result.ts`: chimes, ticks, the tune, the button guard.

### Loudness (measured, not heard)

Headless Chromium cannot be heard, so "by ear" means renders, their
numbers and the MP3s for the family to listen to. The War Drums harness
was outside the repo and is gone; it is rebuilt in the repo this time:
`tools/sound-render.html` (the game's own `src/audio/sound.ts` on an
OfflineAudioContext, its scheduler pumped on the audio clock every 25 ms, a
fixed noise seed) and `tools/sound-render.mjs` (drives it on the dev server,
writes WAV and MP3 with a +10 dB listening gain, measures with ffmpeg's EBU
R128 meter). Speaker output at default volumes (master 1, music 0.5,
effects 0.8). I is integrated loudness (LUFS), M the loudest 400 ms, TP the
true peak (dBTP), "quiet" the share of 400 ms windows under -45 LUFS. The
tunes are measured over themselves (victory 6.4 s, warm 8.6 s), the menu
theme over 12 s, music alone.

| | Full: I / M / TP | Rhythm only | Calm, Full | Calm, Rhythm only |
|---|---|---|---|---|
| Classic victory | -30.5 / -29.0 / -15.7 | -34.1 / -31.1 / -15.0 | -30.7 / -29.3 / -17.0 | -38.5 / -35.5 / -19.4 |
| Classic warm | -30.6 / -28.9 / -17.5 | -35.1 / -31.3 / -17.1 | -30.7 / -29.0 / -18.2 | -39.5 / -35.7 / -21.5 |
| Classic menu (for comparison) | -30.5 / -28.8 / -18.3 | -35.7 / -32.0 / -17.6 | -30.6 / -28.8 / -18.8 | -40.2 / -36.4 / -22.1 |
| Golden victory | -29.7 / -28.0 / -13.7 | -32.5 / -30.1 / -16.0 | -30.0 / -28.5 / -14.9 | -36.6 / -34.2 / -20.4 |
| Golden warm | -28.9 / -26.3 / -17.3 | -34.0 / -30.3 / -16.3 | -29.0 / -26.4 / -18.1 | -38.2 / -34.4 / -20.6 |
| Golden menu (for comparison) | -29.2 / -26.8 / -16.0 | -34.6 / -30.8 / -16.7 | -29.2 / -26.9 / -16.8 | -38.7 / -34.9 / -21.0 |

- Both tunes at Full sit within 0.5 LU of the menu theme. The victory tune
  first measured 2 LU (Classic) and 5 LU (Golden Age) under it (its brass
  and mizmar are the battle's quieter second-horn patches), so its deck plays
  at +2 dB and +4.5 dB (`gain` in music.ts).
- Rhythm only plays the drum layers alone, 3 to 5 LU under Full, like the
  menu's (5 LU); its loudest 400 ms always under Full's; true peak at most
  1.0 dB over Full's (Golden warm), far under the limiter. Lifts:
  `RHYTHM_LIFT` victory 2, warm 4.2 (3.5 first: 6 LU under Full). Calm sound
  softens the drums by its usual 0.6, nothing else. Off plays nothing (test).
- Quiet share under Rhythm only: 21 to 26%, all of it the held last bar
  and its ring-out (the unit test checks a stroke at least every beat until
  the last bar).
- Web Audio nodes: 27 to 40 a second at Full, 10 to 14 under Rhythm only
  (the menu theme: 45 to 53).
- The card's sounds alone: the three crown chimes M -31 LUFS, TP -24 dBTP
  (just under the tune's loudest moments, and higher in pitch); the coin
  ticks M -41, TP -30.5 (about 10 dB under the tune).
- The loss jingle (Calm, no music), now against 094879b: integrated -34.3
  against -33.1 LUFS, TP -22.4 against -21.5 dBTP (Golden Age -34.2, -21.7).
  Its end (from the fourth note on): the buzz band (1-4 kHz) -80.8 dB against
  -58.3 (Golden Age -67.9), and the boom under 120 Hz, where the old sawtooth
  slid down to 98 Hz, -69.9 against -54.5 (Golden -74.0). The end is as long
  (-40.7 against -42.1 dB overall): a warm held chord in place of the slide.
- At the finish of a loss or a draw the crowd now gives a soft round of
  applause (12 claps, peaks at 0.05) instead of the falling "ohhh" groan,
  which was sawtooth voices sliding down. Calm sound: no crowd, as before.
- The whole finish as heard (jingle, applause or cheer, then the tune,
  chimes and ticks, default settings): I -29.9 / -30.7 LUFS (Classic win /
  loss), -29.1 / -29.1 (Golden Age); TP -15.7 / -17.5 and -13.5 / -17.3.

The renders (WAV and MP3) are in the round's scratch folder
`r9/cel/renders` (not in the repo).

### Choices made for the owner (easy to change)

- **Timing** (`src/render3d/celebration.ts`): the winning blow in slow
  motion for 1.1 s (it was 1.6 s before the card), then the moment for
  2.4 s, then the card: about 3.5 s from the finish to the card (1.6 s
  before). A tap (or Enter, Space, Escape) brings the card at once; a tap in
  the first 0.4 s after the finish does not count (the finger that played the
  last card), and after a skip the card's buttons wait 0.35 s. With less
  motion: no moment, the card after 0.4 s as before.
- **A win:** every crew of yours cheers (both arms up, pumping, hopping
  0.34 units, turned to you); the King steps out from under his canopy to
  the front of his dais and stands 22% bigger, the side-tower crews 12%
  (`KING_GROW`, `CREW_GROW`, `KING_STEP_OUT`), so a small figure on a phone
  reads. Confetti pops three times over each of your standing towers, King
  first: mostly your team colour and a light tint of it, a little gold and
  cream (`confettiPalette`, the `team-confetti` preset). The stands cheer.
- **A loss:** only your King moves, a kind shrug (forearms out, palms open,
  head on one side). After a fallen King he climbs onto his tower's rubble
  first (0.55 s in, the same crew in your wardrobe outfit), so the child
  sees he is fine. Nothing on the other side cheers.
- **A draw:** both Kings step forward and wave to each other with their free
  hand (the right holds the sword).
- **After Leave** (giving up a bot battle from the battle menu) there is no
  moment: the child asked to go, so the card comes after the 1.1 s blow.
- **The card** slides up from the foot of the screen, as tall as its lines,
  and never higher than 18% under the top (110 to 220 px; 15% and 96 to
  120 px on phones under 720 px tall). Lines further down scroll under the
  pinned buttons, as before. On phones the card's lines sit 4 px closer.
- **The scoreboard crown** waits for its flying crown (a 1.5 s safety
  landing if the flight never reports).
- **Sounds:** chimes for your crowns only (theirs fill quietly); coin ticks
  only while a number counts up, at most one every 70 ms; the results tune
  waits for the finish jingle to ring out and plays once (`once`), then the
  music rests until the next screen. A draw gets the warm tune.
- **The tunes:** Classic victory a brass fanfare in D major over plucked bass,
  harp, hand drum, snare and hat; Golden Age victory the mizmar in maqam Rast
  (its half-flat third and seventh: Rast is the festive maqam; Ajam, the major
  scale, is the plainer choice) over oud, qanun, darbuka in Maqsum and riq.
  Warm: the flute over harp and pad (Classic), the ney in Bayati, the menu's
  maqam (Golden Age).
- **The loss jingle:** three soft steps down onto a warm held chord (Classic
  G E D onto C major; Golden Age A G F onto D with its fifth and octave, no
  third, so it never sounds sad), all sine and triangle. Beyond the card:
  after a loss or a draw the crowd's falling "ohhh" groan (sawtooth voices
  sliding down) is replaced by a soft round of applause, since the card asks
  that nothing at the end mocks the child. The crowd still groans when a
  tower of yours falls during a battle (not part of S16).
- **The guided battle** (the tutorial): its ending card waits for the moment,
  coming with the results card (`resultShown`, a new hook) or 3.75 s after
  the finish at the latest; 0.3 s with less motion, as before.

### For the family's Arabic reader

Only two new lines, both in What's new (`src/ui/whatsNew.ts`):

1. «ملكك يحتفل معك» ("Your King celebrates with you"): ملك is masculine and
   so is يحتفل. Alternatives: «الملك يحتفل معك»، «ملكك يفرح معك»،
   «احتفال بعد الفوز».
2. «اضغط في أي مكان لترى مكافآتك.» ("Tap anywhere to see your rewards."):
   the game speaks to every child in the masculine, as always (اضغط، لترى،
   مكافآتك); مكافآت is the game's word for rewards (مكافآت سلّم الكؤوس).
   Alternatives: «المس الشاشة لترى مكافآتك.»، or without addressing the child
   «لمسة واحدة تُظهر المكافآت.».

Sounds, not words, but for the reader's ear too: the Golden Age victory tune
is in maqam Rast with its quarter tones (is it festive to a Gulf child's ear,
or would plain Ajam be better?), and the warm tune in Bayati like the menu.

### How it was checked

Hook builds (`NODE_ENV=development vite build`) of this branch and of
094879b, each served by the production relay (this branch on 5472; 094879b
on 5473, its friend games pointed at the 5472 relay), real touch on phones
and tablets, a mouse at 1440 x 900. Timings are read in the page
(performance.now()). The machine was shared with other tracks.

- **The moment**, both editions, 390 x 844 (win, a loss by a fallen King, a
  loss on time, a draw): your crews turn, puff up, hop and cheer under team
  confetti (three bursts over each tower); the King steps out from under his
  canopy; after a fallen King he stands up on the rubble and shrugs; on a
  draw both Kings wave; on a loss nothing on the other side moves. The card
  came 3.6 to 3.9 s after the finish (1.1 + 2.4 s plus the machine's lag).
  Close-ups at DPR 2 in the scratch folder `r9/cel/shots2`.
- **A tap skips**: the card came 21 ms after the tap (tap 2.3 s after the
  finish). **Less motion** (the tablet's setting): the card after 0.57 s,
  no moment.
- **The card and the arena above it**: 390 x 844, Classic, a 3-crown win
  with a gift and the break reminder due: the card stops 147 to 152 px from
  the top (the scoreboard, the far stands and gate in view), the break card
  sits above the pinned buttons and its X closes it. A loss: the card at
  158 px. 320 x 640 at the biggest text (Golden Age): the card stops 96 px
  down (the scoreboard in view); the break card is a scroll down inside the
  card (it was a scroll down before this round too), and its X closes it
  there. 1024 x 768 tablet (Classic, a win with the break reminder) and
  1440 x 900 with a mouse (Golden Age, a loss): the card at the foot of the
  board, the far King and stands in view. No sideways scroll, no text under
  12 px on the card, no page or console error in any run.
- **Play again keeps its timing** (390 x 844, Classic, three rounds each):
  tap to the next countdown 335 to 393 ms on 094879b, 282 to 337 ms now; to
  play 4.8 to 4.9 s on both. From the finish to the card: 1.7 to 1.8 s on
  094879b, 3.6 to 3.8 s now (the moment), 1.0 s when the child taps at 0.7 s.
- **Friend games and rematches**, played to a real draw after overtime (no
  cards played), then both players tap Rematch, the second about a second
  after the first. Every pairing reached the rematch, its clocks moving
  together with no errors:
  - this build hosting, 094879b joining: the 094879b player saw "Your friend
    wants a rematch!", tapped, and got the countdown 0.65 s later;
  - 094879b hosting, this build joining (after its moment): the same line,
    the countdown 2.2 s after its tap;
  - 094879b with 094879b: the second tap to the countdown 2.9 s;
  - this build with this build: 1.4 s.
  The spread comes from the busy machine (two matches ran at once), not the
  builds: the rematch path does not pass through the moment.

- **perf:budget** (`tools/perf-budget.mjs --matrix`, pointed with `--url`
  at the hook build on this track's own port, with the new `--moment`
  option), both editions, 390 x 844 at DPR 2 and 1440 x 900, at the top and
  the lowest graphics level. The empty battle and the 12-card fight are as
  round 8 measured them (top: Classic 96 / 251,210 and 175 / 634,410; Golden
  Age 103 / 250,118 and 196 / 660,286; lowest: 65 / 107,053, 125 / 208,888;
  72 / 108,109, 147 / 226,014). The moment, read 0.45 s into a win (the
  first confetti in the air) or 1.1 s into a loss (the King on his rubble),
  draw calls / triangles / textures, gated like the fight (450 / 850,000 /
  110):

  | | top level, win | top level, loss | lowest, win | lowest, loss |
  |---|---|---|---|---|
  | Classic 390 | 186 / 605,312 / 71 | 185 / 615,432 / 72 | 138 / 196,890 / 58 | 146 / 221,553 / 62 |
  | Classic 1440 | 190 / 630,380 / 71 | 188 / 640,498 / 72 | 142 / 217,414 / 58 | 151 / 242,181 / 62 |
  | Golden 390 | 206 / 639,644 / 70 | 220 / 712,770 / 74 | 161 / 216,672 / 57 | 167 / 237,425 / 61 |
  | Golden 1440 | 211 / 657,608 / 70 | 227 / 730,954 / 74 | 161 / 219,736 / 57 | 169 / 240,493 / 61 |

  The confetti is the shared particle pool (no draw call of its own); the
  King on the rubble is one skinned figure (a few calls, its bone texture).
  Every run within every gate. (The plain `npm run perf:budget` starts its
  own dev server on a port outside this track's range, so the same matrix
  was run with `--url` instead.)

- **The shipped build** (`npm run build:all`, the production relay on this
  track's port 5474), Classic 390 x 844 with touch: What's new shows the one
  round 9 item ("Your King celebrates with you" / "Tap anywhere to see your
  rewards."), on one screen, nothing under 12 px; a bot battle, the battle
  menu's Forfeit: the "Good try!" card slid up about 2 s after the tap (no
  moment after leaving), the top of the arena in view above it; Play again
  started the next battle; no page or console error. The shipped bundle has
  no `window.__cr` (the moment itself needs a real finish, so it was
  checked on the hook build, from the same source). What's new in the
  Golden Age at 320 x 640, biggest text: fits, no sideways scroll.
- **Gates** on this branch: `npx tsc --noEmit` clean; `npx vitest run` 296
  files, 4,277 tests, all pass, no unhandled errors; `npm run build:all`
  passes (dist 3,416,739 bytes in 9 entries, round 8: 3,401,799); `npm
  audit` 0 vulnerabilities; `git diff 81b23b6 -- src/game` and `-- server`
  empty; SIM_VERSION 3, PROTOCOL_VERSION 3.

Owner pictures at DPR 2 (before on 094879b, after on this branch, both
editions, a win and a loss) with one caption each are in the round's scratch
folder `r9/owner-shots/celebration` (`captions.txt`).

### Still open

- The moment was judged from screenshots, close-ups and numbers, and the
  music from renders and loudness numbers: nobody has heard it or watched it
  on a real tablet. The MP3s are in `r9/cel/renders` for the family.
- On a 320 x 640 phone at the biggest text the card stops 96 px down, so
  only the scoreboard shows above it, and the break reminder is a scroll
  down inside the card (it was before this round too, now about 80 px
  further). On a 390 x 844 phone a 3-crown win with a gift and the break
  reminder leaves the scoreboard and the far stands in view; lighter cards
  leave more.
- The tutorial's ending comes with the results card or 3.75 s after the
  finish at the latest; the whole guided battle was not replayed in a
  browser this round (its ending timer is in `src/ui/tutorialOverlay.ts`).
- The crowd still groans when one of your towers falls during a battle;
  only the end of the match changed.
- A gift line shows a small star icon next to a new card's name
  (`giftInside` in `src/ui/giftLook.ts`, older than this round): the owner's
  rule says no stars, for a later round.
- `npm run perf:budget` starts its own dev server on a port outside this
  track's range; the same matrix was run with `--url` on the hook build.
- A friend match cannot be finished early without changing the battle, so
  the rematch checks played real 4-minute draws; the timings spread with the
  machine's load.
