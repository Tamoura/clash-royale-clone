# Own sounds and a level-up moment (round 4: S57, S35)

Two ideas from round 4, "battle feel". Only what is heard and seen
changes: `src/game` is untouched (`git diff db75fc8 -- src/game` is empty),
SIM_VERSION and PROTOCOL_VERSION stay 3, and replays play back the same.
No storage key, card id or save format changed, and no new key was added.

## S57: every spell and building sounds like itself

### Cast sounds (`CAST_CUES`, `castCue` in `src/audio/sound.ts`)

A 'spell' event plays its card's own cue. Before, everything the spell
switch did not know played the Arrows volley.

| Card (Classic / Golden Age) | Cue | Was |
|---|---|---|
| Heal / شفاء | warm notes rising up a major chord, a soft shimmer | Arrows |
| Tornado / زوبعة | one band of wind swinging up and down, a thin whistle | Arrows |
| Bone Barrel / برميل المشاة | a hollow wooden thunk, the staves clattering | Arrows |
| Thunder Knight / أمير المماليك (its landing slam) | a heavy thud a beat after its landing thump | Arrows |
| Lightning Wizard / نفّاط البرق (its landing zap) | three small crackles and a falling spark | Zap |
| Fireball, Arrows, Zap, Rage, Freeze | unchanged (the Fireball's boom waits for its picture to land, spells-fx S12) | |
| Comet / شِهاب | its whoosh and boom (unchanged) | |

- The Lightning Wizard's landing is reported by the battle as a Zap at its
  feet. The engine tells it apart by the deploy at the very same spot in
  the same batch of events (`landingOf`). A real Zap still zaps.
- The Mirror has no cue of its own: the battle reports a mirrored play as
  the card it copies, so it sounds like that card. Telling it apart would
  need a change to the battle.
- A spell added later with no entry gets a soft generic swish, never the
  Arrows volley.
- The Little Steel Guard had the Steel Guard's voice; it has its own
  lighter clink and higher whirr now.
- Shared on purpose, as before: the deploy thump (its pitch follows the
  cost), the melee hit, the ranged shot, the tower shot and the small troop
  fall. These are sounds of a kind of move, not of one card.

### Falls (`deathCue`)

| What fell | Sound | Was |
|---|---|---|
| A building (Cannon, Tombstone, Spark Well) | a short crunch (0.3 s) | the full tower collapse |
| A side tower | a shorter collapse, then a crown chime in the crown call's chord: bright and rising when we take it, soft and falling when we lose one | the tower collapse |
| The King's tower | two steps: a crack, then at `KING_FALL.secondAt` (0.42 s) a deeper, longer fall with stones settling; over by `KING_FALL.length` (1.75 s) | the tower collapse |
| The Balloon | its own pop and soft whump | the Fireball |

`kingFall()` is public and `KING_FALL` is exported for the victory
celebration planned for a later round (S16). No fall uses a sawtooth any
more.

### Ranged hits land (`src/audio/landings.ts`, `onLanding`)

The battle reports a shot when it is fired but not when it lands.
`LandingWatch` reads the shots in flight each frame (it only reads) and
calls a shot landed when it leaves the list where it would have reached
its target by then. A shot whose target fell first stays silent; line
shots (Arrow Mage, Axe Bearer) have no one spot and are left out.

- The sound is one short falling triangle note, a small wooden "tok":
  1150 Hz for troops, 720 Hz (and softer) for towers and buildings.
  Two nodes, plus the stereo panner every battle sound gets.
- Each family plays at most every `LAND_GAP_MS` (troops 120 ms, towers
  300 ms), and at most `LAND_VOICES` (2) start in any `LAND_WINDOW_SEC`
  (0.25 s): never more than 8 a second, however big the fight.
- A first version used band-passed noise; it measured about 15 dB under
  War Drums and would mostly go unheard, so it became the tok.

### Measured, not heard

Nothing here was listened to. Every sound was rendered offline through the
game's own engine (the War Drums harness, adapted: headless Chromium, an
OfflineAudioContext, a fixed random seed so old and new noise match) at
default settings, on the speaker path, and measured with ffmpeg's EBU R128
meter. TP is true peak (dBTP); M is the loudest 400 ms (LUFS).

| Sound | TP | M max | Old sound at that moment |
|---|---|---|---|
| Fireball (loudest old spell, the ceiling) | -10.8 | -22.0 | |
| Heal | -19.4 | -27.6 | -18.8 / -33.7 (Arrows) |
| Tornado | -22.4 | -30.6 | -18.8 / -33.7 (Arrows) |
| Bone Barrel | -16.8 | -32.8 | -18.8 / -33.7 (Arrows) |
| Thunder Knight lands and slams | -14.6 | -25.1 | -12.5 / -27.1 |
| Lightning Wizard lands | -12.7 | -28.9 | -11.3 / -27.1 |
| Balloon bomb | -13.9 | -25.8 | -10.8 / -22.0 (Fireball) |
| Building falls | -17.2 | -32.1 | -15.3 / -27.9 (collapse) |
| Side tower falls, crown taken (with the crown call) | -15.0 | -24.1 | -14.1 / -23.8 |
| Side tower falls, crown lost (with the crown call) | -12.7 | -23.5 | -11.9 / -23.2 |
| King falls (alone) | -15.9 | -25.7 | -15.3 / -27.9 (collapse) |
| King falls, crown call and win jingle | -13.1 | -21.7 | -11.3 / -21.2 |
| Landing tok (troop / tower) | -26.6 / -29.2 | -44.2 / -47.1 | the archer's shot: -23.9 / -40.0 |
| Level-up chime (S35) | -21.4 | -30.2 | the coin chime: -21.0 / -32.4 |

- No new sound peaks or plays louder than the Fireball. Every fall peaks
  lower than the old collapse did at the same moment. The King's fall is
  2.2 LU louder than the old collapse in its loudest 400 ms because it has
  two steps; its peak is lower.
- Against War Drums in their own band: the landing tok sits about 2 dB
  over the music (an archer's shot 8 dB over), and the Tornado's wind
  5 dB over it (400-2400 Hz).
- A 20-second battle mix with War Drums (deploys, hits, shots and their
  landings, every new cast and fall, a side tower, then the King and the
  win): loudness -29.4 / -29.5 LUFS (Classic / Golden Age), the same as
  the old code at the same moments; true peak -11.5 / -11.8 dBTP (old
  -10.5 / -9.4).
- Web Audio nodes made: 44.2 / 47.0 a second over that mix, against
  38.5 / 41.3 for the old code; the landings are most of the difference.
  The worst case the cap allows for landings is 8 a second (24 nodes a
  second). The War Drums track alone is 22-56 a second (the old battle
  track was 30-101).
- Mute, the master and sound-effects sliders apply to every new sound (a
  test plays them all muted and at zero: nothing starts).

The listening sampler (one MP3 per new sound, the battle mixes, and a
`before` folder with the old sounds at the same moments, all with the same
+8 dB listening gain) is outside the repo, in the round 4 scratch folder
`r4/sound-previews`, with a README.

### Tests

`src/audio/ownSounds.test.ts` (with `fakeAudio.testkit.ts`, a recording
Web Audio stand-in): every spell id but the Mirror has its own cue and only
Arrows plays the Arrows volley; the engine plays a different sound for
every spell in both editions; the Thunder Knight's and Lightning Wizard's
landings in a real battle add their own cue, never the Arrows or the Zap;
every troop with a voice has a different one; buildings, side towers, the
King and the Balloon fall differently and none buzzes; the crown chime is
side-aware; the King's fall comes in two steps on `KING_FALL`; no new
sound's loudest moment passes the Fireball's (a rough guard; the renders
above are the measurement); muted and zero volume play nothing; the
landing gap and voice cap; `LandingWatch` on hand-made shots and on a
real battle where every tower shot that reaches a Giant is heard; the
audio wiring calls the landing from the frame hook.

## S35: a real level-up moment

Where a card is upgraded (its card info sheet, opened from the deck or
the collection), `src/ui/levelUp.ts` plays the moment on the sheet as it
now stands:

- The card hops (0.55 s) and a ring of ten gold stars bursts from its
  edge to just outside it (0.75 s). The new level and the numbers that
  grew (health and damage) swell for a moment in green (0.9 s), each from
  where its own text starts: the numbers are `dir="auto"`, so in the
  Golden Age a line of digits reads left to right and one with words right
  to left, and swelling them all from the sheet's edge pushed one stat
  into the next.
- The upgrade's own rising three-note chime (`SoundEngine.levelUp`: G B D
  in Classic, D F# A in the Golden Age) replaces the coin chime. Rewards
  and crafting shards keep the coin chime. The toast stays.
- The card is brought into view at once: the Upgrade button sits at the
  bottom of the sheet, and in the browser the card was scrolled out of
  sight on a phone and on a tablet. The stars and the stamp sit on the
  sheet's panel over the card, so the scrolling body never cuts them off.
- With reduced motion (the game's setting, or the tablet's on Auto) there
  is no hop, burst or swell: a still "Level 2!" stamp (المستوى ٢!) sits
  over the card, with the same chime. It is shown by a class and taken
  away by a timer, never by an animation, because the tablet's own
  reduced-motion rule cuts every animation to almost nothing. With the
  game's setting Off but the tablet asking for less motion, the stars are
  hidden and the stamp shows too.
- All of it is over in 1.1 s (`LEVEL_UP_MS`). A tap anywhere on the sheet
  ends it at once and does nothing else, so a quick double tap can't buy a
  second upgrade by accident.
- Levels stop at today's top level (11) as before.

Tests: `src/ui/levelUp.test.ts` (fake DOM): the chime and not the coin
chime; hop, ten stars, swell, all gone after 1.1 s; the card brought into
view; the burst placed on the panel over the card; reduced motion shows
only the still stamp until the end; the Golden Age stamp in Arabic with
Arabic digits; a tap ends the moment and never buys another upgrade, and
the button works again after; the top level; crafting keeps the coin chime.

## How it was checked

- `npx tsc --noEmit`, `npx vitest run`, `npm run build:all`, and
  `git diff db75fc8 -- src/game` (empty). `npm run perf:budget` was not
  run: nothing drawn in battle changed.
- Production build (`dist-server/relay.mjs`), Playwright Chromium, both
  editions, 320x640 (touch) and 1024x768 (tablet, touch), each with
  reduced motion off, the game's setting on, the tablet's setting on Auto,
  and the tablet's setting with the game's Off (16 runs): a common card
  (Knight) from the deck and a legendary (Comet, with its confirm) from the
  collection. The 1.1 s timer was held and the CSS animations paused at
  280-300 ms (`document.getAnimations()`) to look at the moment. Every run:
  the chime's three notes started and no coin chime; the card in view; a
  second tap during the moment spent nothing; the next upgrade worked
  after; no page or console errors. Pictures for the owner (390x844 at
  DPR 2, both editions, with and without reduced motion) are in the
  round 4 scratch folder `r4/level-up-pictures`.
- Battle sounds in the real app, both editions: the same source built with
  the test hook, a bot battle with real drags, troops spawned and their
  towers knocked down through the hook. The engine played its own cue for
  a real Balloon falling, a bot's Freeze, a side tower and the King (two
  steps), and Heal, Tornado, Bone Barrel, the slam, the Lightning
  Wizard's landing and a building fed in as events; landings for both
  families, never more than 2 in a quarter second. The shipped build: a
  bot battle with real drags, landings heard for tower and troop shots, no
  errors.

## Still open

- The sounds were measured, not heard. Please listen to the sampler, on a
  phone speaker too.
- The Mirror sounds like the card it copies (see above).
- On a 320 px phone one star of the ring can pass the screen edge for a
  moment, and a long stat line can swell past the sheet's edge; both are
  cut there, and the sheet never scrolls sideways (card info's body has
  `overflow-x: hidden`).

## For the family's Arabic reader

- المستوى ٢! (Level 2!): the still level-up stamp, the same words as the
  card's level line (المستوى ٢) with an exclamation mark. Best effort.
  The stamp now always stays on one line (word and number together, its
  text stopping at 18 px); before the round 4 fix, at 130% text on a
  320 px phone, it broke into "المستوى" and then "٢!" on a line of its own.
  Please check that the one-line form reads well, and say if a line break
  between the word and the number would ever be acceptable.

## Round 4 fixes (review)

- The hop's top edge: at the top of the hop the card's top border and cost
  badge went under the sheet's scrolling edge. The card's row now keeps
  14 px of room above it (`.v2-cardinfo-sheet .v2-ci-head`), and the scroll
  that brings it into view keeps that room. Checked on the shipped build
  with every animation held at 120 ms: the card's top stays 2.3 px inside
  the edge at 390 and 320 wide, 130% text too.
- The still stamp: one line, at most 18 px text, up to 12 px wider than
  the card on each side. "المستوى ١١!" at 130% on a 320 phone measured
  106 px across the tilted box over the 104 px card.
