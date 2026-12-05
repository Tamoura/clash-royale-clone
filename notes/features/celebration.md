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
  soft notes down onto a warm held chord, with no buzzy falling slide.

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

### Still to do in this round

- Tests for the HUD timeline, the skip and the crown landing; the tutorial
  ending; What's new; loudness renders; perf budget; browser checks in both
  editions at every size; play again and rematch timing.
