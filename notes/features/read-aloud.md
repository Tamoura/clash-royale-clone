# Read-aloud (S53, round 10)

For a child who cannot read yet: a speaker button next to a line reads
exactly the words on screen, with a voice that runs on the tablet itself.
Both editions. It is **off for everyone until a grown-up turns it on** in
the Grown-ups corner (behind the grown-up check), the owner's decision.

Nothing here changes a battle: `git diff 81b23b6 -- src/game` and
`-- server` stay empty, SIM_VERSION 3, PROTOCOL_VERSION 3, nothing under
`src/net` changed. Nothing new leaves the tablet.

Status: done. Built, tested, checked in the browser in both editions, all
gates green. Not tried on a real tablet (see "Still open").

## What grown-ups see

- Settings, Grown-ups corner, a new last group **Read aloud** (القراءة بصوت
  عالٍ): "The tablet's own voice reads the words. They never leave the
  tablet." with a speaker that plays that line as a sample, and three
  choices for **the player playing now**:
  - **Off** (the default): no speaker buttons anywhere; every screen is
    exactly as before.
  - **Tap to hear**: a speaker button beside the lessons, coach tips and
    card words.
  - **Auto**: the speaker buttons, and the guided battle's lessons and the
    coach's tip are read by themselves as they show.
- With two players or more the row says whose choice it is ("For the
  player playing now: Kite").
- When the tablet has no voice for the edition's language that works
  without the internet, a calm note says so ("This tablet has no English
  voice that works without the internet, so the speaker buttons stay
  hidden. You can add one in the tablet's own settings." / the Arabic one
  names an Arabic voice), the sample is hidden, and so is every speaker
  button. Voices that arrive late (tablets often load them a moment after
  the page) make the buttons appear at once.
- The For grown-ups card and the privacy page add one sentence to the
  "stays on this tablet" line: "Read-aloud, once a grown-up turns it on,
  uses only the tablet's own voice."

## What children see (only once a grown-up turned it on)

A round speaker button (34 px, with a 44 px tap area) in the line's own
flow, never over anything. While it reads it glows (and breathes, unless
motion is reduced); a second tap stops it.

| Where | What its speaker reads |
|---|---|
| The guided battle's coach bubble (and Teach a grown-up) | the coach's line and its small hint; beside the step dots, the row no taller than before |
| The coach's tip on the results card after a lost trophy battle | "Coach tip", then the tip; beside the heading, so the tip keeps the full width |
| Card info | the card's name (the sheet's title), then what it does |
| The New cards sheet | each card's name, its line, and where it is found |
| A new thing's moment (Sandbox, Challenges) | its title and its line |
| A gift's new card, on the summary under Collect | "Knight is new! Want it in your deck?" (never during the tap-through) |
| Challenges: card trials, attack puzzles, defense puzzles | the name, the chips' words (the goal "Knock down the left tower", "Cards: 3", "Won"…), the line |
| The Adventure Trail: each open or won battle | its name, its Gatekeeper ("Gatekeeper: Hazel, the Lighthouse Keeper"; round 10 gave the Classic Gatekeepers titles that fit their places), its line |
| A battle's start card (an attack puzzle's goal, a Gatekeeper's name and line, a defense goal) | its words; the card stays up until the reading ends |
| A Gatekeeper beaten, on the results card | "You beat Hazel!", their name, the new look and where to find it |
| What's new, Welcome back, the Ramadan and Eid greetings | one speaker by the title reads the whole sheet, line by line |

With **Auto**, each new lesson line, each nudge ("Not that one. Use the
glowing Knight card!") and the lesson's ending are read as they show, and
the coach's tip as the results card comes up. "(Wait for the sparks.)"
joining the same lesson is not a new line and is not read again.

## How it behaves

- **Only the tablet's own voices.** `speechSynthesis` with a voice whose
  `localService` is exactly true and whose language is the edition's
  (Arabic for the Golden Age, English for Classic; tags such as `ar-SA`,
  `ar_EG`, `en-GB`). Every utterance names that voice, so the browser never
  picks one that would send the words away. Among several: the one
  matching the tablet's own language tag, then the tablet's default, then
  the first (`pickVoice`). With none, nothing is ever spoken.
- **Exactly the words on screen.** A button reads its line's elements at
  the moment of the tap (`wordsOf`): the visible text, without pictures,
  hidden parts or the speaker itself, with nothing added or reworded. Each
  paragraph, heading or line break is its own piece, so the voice pauses
  where the eye does. Only invisible direction marks are dropped. Numbers
  are read as the Numbers choice shows them (١٢٣ or 123), because they are
  read from the screen.
- **One reading at a time.** A new one stops the last; a second tap stops
  it; an automatic reading never cuts off one the child asked for.
- **It stops** when its line's words change (a new lesson step, a nudge),
  when its line leaves the screen or is hidden (a sheet starts to slide
  away, the coach is put away, a start card goes), when the screen
  changes, when a battle ends, when the tab is hidden or the page goes.
- **Never in a friend game's battle**: from its start until it ends (or
  Home, which leaves it), nothing reads.
- **The music dips** 14 dB under the voice and comes back after
  (`SoundEngine.speechDuck`), whether the music is the full tune or Rhythm
  only. Under Calm sound it dips and returns more slowly, and the voice is
  a little slower and softer. With Music Off nothing is touched. A results
  hold or a sting never brings the music up over the voice.
- **Loudness**: the main volume ("All sounds"); a tap is never silent
  (at least 30%). **Mute everything** keeps Auto quiet; a tap on a speaker
  still reads (the child asked).
- **Tablets that speak only after a tap**: with Auto, the first tap
  anywhere opens the voice with an empty line (no words), and a lesson the
  browser refused to read before that tap is read on it (only if it is
  still on screen).
- **Recorded lines later**: `RECORDED_LINES` in `src/ui/readAloud.ts` maps
  "<language>:<line id>" to a sound file and the exact words it says. It
  is empty. A recording plays only for a line whose on-screen words are
  exactly its words (otherwise the voice reads), so a changed line never
  plays an old recording. The owner's own voice is only ever their choice.

## Choices made for the owner (easy to change)

- **The labels: Off / Tap to hear / Auto** (إيقاف / بالضغط / تلقائي).
  "Tap to hear" says what the child does; "Buttons" names a thing a parent
  cannot picture yet. "Auto" is the word tablets use, and the line under
  the choice says exactly what it does. (`READ_ALOUD_WORDS` in
  `src/ui/readAloudWire.ts`.)
- **Each player's own choice**, kept on this tablet only:
  `cr-clone-read-aloud` (device, perPlayer in `src/meta/saveKeys.ts`;
  absent is Off). One sibling may not read yet while another does; it is
  not in save codes because the voices belong to the tablet.
- **Auto reads the lessons and the coach's tip only**, as the owner said.
  Puzzle goals, trail lines, Gatekeeper lines, card words and What's new
  wait for a tap. (To have Auto read a battle's start card too: one
  `autoRead` call in `showStartCard`, `src/render3d/hud.ts`.)
- **What's new has one speaker** for the whole sheet, so the sheet still
  fits one phone screen.
- **Speech pace** 0.9 of the voice's own (Calm sound 0.82 and 80% as
  loud); the music 14 dB down (`SPEECH_DUCK_DB`, `src/audio/sound.ts`).
- **No What's new line** for read-aloud: it is off until a grown-up turns
  it on, so children would read about something they cannot use. Parents
  learn of it from the For grown-ups card and the corner. The round's
  integration can add one if wanted.

## For the family's Arabic reader

Every Arabic word here is best effort. To grown-ups the corner speaks in
the plural (كم), as its other lines do.

| English | Arabic (chosen) | Why, and other choices |
|---|---|---|
| Read aloud (the group and the row) | القراءة بصوت عالٍ | the usual name of the feature in Arabic apps; or «اقرأ لي», «القراءة الصوتية», «القراءة بصوت مسموع» |
| The tablet's own voice reads the words. They never leave the tablet. | يقرأ صوت الجهاز نفسه الكلمات، ولا تغادر الكلمات الجهاز. | or «يقرأ الكلماتِ صوتُ الجهاز نفسه، ولا تخرج من الجهاز.» |
| Off | إيقاف | as the break reminder's Off |
| Tap to hear | بالضغط | the game says «اضغط» for tap everywhere; or «عند الضغط», «اضغط لتسمع», «زر السماعة» |
| Auto | تلقائي | or «تلقائيًا» |
| No speaker buttons. | بلا أزرار سماعة. | «سماعة» for the speaker picture; or «مكبّر الصوت» |
| A speaker button beside lessons, tips and card words. | زر سماعة بجانب الدروس والنصائح وكلمات البطاقات. | |
| Speaker buttons, and each lesson and coach tip is read as it shows. | أزرار السماعة، وتُقرأ الدروس ونصائح المدرب حين تظهر. | «نصائح المدرب» as the tip's heading «نصيحة المدرب» |
| For the player playing now: (badge) | للاعب الذي يلعب الآن: (الشارة) | the badge's name after a colon, so nothing has to agree with it |
| This tablet has no Arabic voice that works without the internet… | لا يوجد على هذا الجهاز صوت عربي يعمل دون إنترنت، لذلك تبقى أزرار السماعة مخفية. يمكنكم إضافة صوت من إعدادات الجهاز. | |
| Read aloud (the button's name for screen readers) | اقرأ لي | the child's own words ("read to me"); or «استمع», «اسمع» |
| (For grown-ups card and privacy page) Read-aloud, once a grown-up turns it on, uses only the tablet's own voice. | وحين تشغّلون القراءة بصوت عالٍ، لا تستخدم إلا صوت الجهاز نفسه. | to parents in the plural, like the rest of the card |

**For the ear** (no words to change, but please listen on the family's
tablet with an Arabic voice): how the voice reads ١٢٣ digits and «+٣٠
ذهب»; the game's own short vowels («معلَمها», «حرّاس»); card names that
are two words («فيل الحرب»); and whether the Golden Age's lines sound
right in that voice at all (some tablet voices read Gulf words oddly).

## Where it lives

- `src/ui/readAloud.ts`: the choice, the voices, the words on screen,
  speaking, stopping, `speakerButton`, `LineVoice`, `autoRead`, the
  recorded-lines seam.
- `src/ui/readAloudWire.ts`: the Grown-ups corner group, the hooks (friend
  game, battle end, new screen, hidden tab), the music duck, the first-tap
  voice opening. Installed from `src/main.ts` (`installReadAloud`).
- `src/ui/styles/readaloud.css`: the button and where it sits on each
  screen.
- `src/audio/sound.ts`: `speechDuck`, `SPEECH_DUCK_DB`.
- The speakers: `src/ui/tutorialOverlay.ts`, `src/match/coachTips.ts`,
  `src/ui/screens/cardInfo.ts`, `src/ui/newCards.ts`,
  `src/ui/unlockMoments.ts`, `src/ui/screens/chestReveal.ts`,
  `src/ui/screens/challenges.ts`, `src/ui/screens/adventure.ts`,
  `src/ui/adventureWire.ts`, `src/render3d/hud.ts` (the start card),
  `src/ui/whatsNew.ts`.
- `src/ui/grownUpsWords.ts` and `public/privacy.html`: the one new
  sentence for parents.

## Still open

- **Not tried on a real tablet.** Headless Chromium has no voices at all,
  so the browser checks used a stand-in voice list (a tablet English voice,
  a tablet Arabic voice, an online English voice) and the real one (none).
  Whether the family's tablets have an Arabic voice that works offline is
  not known (the card's own open question): if not, the corner says so and
  nothing shows. iPads have them built in; Android tablets usually need the
  voice data downloaded once in the tablet's text-to-speech settings.
- **Not heard**: the duck's depth and the voice's pace were set by
  reasoning, not by ear.
- **A real friend game** was not played in the browser for this: the
  block is checked by the hooks' tests, and no speaker appears in a friend
  battle anyway (the only in-battle speakers are the guided battle's and a
  solo start card's).
- **On a slow tablet** a battle's start card can be up only about 3.5 s
  after the battle loads (the card's time starts before loading ends; older
  than this round). A tap in that time keeps it up until read.
- The coach's bubble at 320 px with the biggest text squeezes its step
  dots a little to make room for the speaker (the dots shrink, nothing is
  covered).

## How it was checked

**Tests** (fake speech in `src/ui/fakeSpeech.testkit.ts`: no voices, a
voice that would send the words away, a tablet voice per language):

- `src/ui/readAloud.test.ts`: which voice (never one that is not on the
  tablet, the language per edition, tablet tags); buttons absent with Off,
  hidden with no voice, with only online voices, or with only the other
  language's voice, and shown when a voice arrives late; nothing spoken
  with a voice that is not local, by a tap, `say` or Auto; exact words
  (pictures, hidden and decorative parts left out, pieces at blocks and
  line breaks, ١٢٣ and 123 under the Numbers choice, words read at the
  tap); one reading at a time; a second tap stops; a step change stops and
  Auto reads the new line; a closing sheet stops it; a lost end event lets
  go and a timer does nothing once the page is gone; the duck down and up;
  never in a friend game's battle; Auto only with Auto and not muted; Calm
  sound's pace and loudness; the choice per player; recorded lines (empty;
  used only on an exact match; a fully recorded line plays with no voice);
  a lesson refused before the first tap read on it.
- `src/ui/readAloudWire.test.ts`: the corner group in both editions (the
  three choices, Off chosen, the stored key), the no-voice line and its
  going when a voice arrives, the sample, the player's badge with two
  players, the group installed last in the corner; a friend game's battle
  blocks reading until it ends or Home; a battle end and a new screen stop
  it; the music dips through the engine, not at all under Music Off; the
  first tap's empty line uses only the tablet's voice.
- `src/audio/speechDuck.test.ts`: 14 dB under the voice and back; a results
  hold or a sting never above the voice's level; Calm sound's slower fade;
  the music never started, stopped or turned up.
- `src/ui/readAloudScreens.test.ts`: every screen above, both editions,
  reads exactly its words; Off leaves each screen as before; no voice of
  the tablet's own hides the speaker and says nothing; Auto reads the
  coach's tip as the results card comes up; a closing What's new stops its
  reading; the gift's speaker shows only on the summary.

**Browser** (a hook build served by the production relay on this track's
port 5611; touch at 390x844, 320x640 with the biggest text, 1024x768, and
1440x900 with a mouse; both editions; every screenshot looked at; no page
error in any run):

- The corner's row at all four sizes in both editions, with the stand-in
  voices and with the real (none): the three choices, Auto stored, the
  no-voice note in both languages, the sample hidden with no voice.
- What's new: the speaker by the title reads the title and every line with
  the edition's tablet voice; the sheet still fits, no sideways scroll,
  nothing under 12 px.
- Card info at all four sizes: name and line read; closing the sheet
  mid-reading stops it.
- Challenges: 23 speakers (3 trials, 8 attack puzzles, 12 defense
  puzzles), none covering anything; "First Crown", "Knock down the left
  tower", "Big troop in front, shooters behind." (and the Golden Age's).
- The Adventure Trail and Hazel's Gate / «بوابة سامي»: the battle row read;
  in battle the Gatekeeper's start card with its speaker (phone, 320 px,
  tablet) read "Hazel, the Meadow Warden" (her title before round 10's art-and-names; now "Hazel, the Lighthouse Keeper"), "My garden troops never give
  up!"; an attack puzzle's card tapped late with a slow reading stayed up
  past its usual time and went when the reading ended.
- The guided battle with Auto (phone, 320 px with the biggest text, tablet,
  desktop with Tap to hear): the first lesson read by itself in the
  edition's voice; a wrong card pressed gave the nudge, which stopped the
  reading and read the nudge; a tap on the speaker read the line and never
  moved the lesson on; the bubble's top row stayed 20 px tall.
- A lost trophy battle (Forfeit) with Auto: the coach's tip read as the
  results card came up (phone, and 320 px with the biggest text after
  scrolling to it).
- Off in both editions: no speaker anywhere (What's new, card info,
  Challenges). Only online voices, or none: every speaker hidden, nothing
  said, with Tap to hear and with Auto.

**Owner pictures** (deviceScaleFactor 2) are in the round's scratch folder
`r10/ra-owner-shots`: What's new's speaker, the corner's row, the
no-voice note, the coach with its speaker, card info, each in both
editions.

**The shipped build** (`npm run build:all`, served by the production relay
on port 5612): no test hooks in the bundle; the corner's row (Classic with
the stand-in voices, the Golden Age at 320 px with the biggest text and no
voice: the note in Arabic, the sample hidden), What's new's speaker, and
the guided battle with Auto in the Golden Age (the first lesson and a
nudge read in the Arabic voice), no page error.

**Gates** (in this track's worktree):

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 339 files, 5,013 tests, all passing, exit 0, no
  "Unhandled" (round 9: 335 files, 4,941). The guards are in that run:
  tiny text, i18n lint, words per line, old names, ornaments, links out,
  the online switch's source guard, the save-key registry scan (the new
  key is registered), the brand test, the replay fixtures.
- `npm run build:all`: passes.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3; nothing under `src/net` changed.
- The speed check (`tools/perf-budget.mjs --matrix`, the same tool and
  matrix as `npm run perf:budget`, with `--url` on this track's hook build
  and port): all 26 runs within every gate, the same numbers as round 9
  (nothing here draws in the arena). Classic 390x844@2: 97 / 254,592 empty,
  173 / 637,612 fight; Golden Age 390x844@2: 94 / 252,468, 185 / 662,608.
- Shipped size: the main script 1,581,393 bytes, the styles 307,149 (the
  new code is about 41 KB of source before minifying).
