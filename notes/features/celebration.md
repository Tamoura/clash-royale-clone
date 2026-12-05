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

### Still to do in this round

- Tests for the HUD timeline, the skip and the crown landing; the tutorial
  ending; What's new; loudness renders; perf budget; browser checks in both
  editions at every size; play again and rematch timing.
