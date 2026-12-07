# Round 11 new cards (S44): Lamp Keeper, Toymaker, Kite Flyer, and the Giant pass

Track `r11/new-cards`, from `r11/rules-core` (b9ae4b0). Part of the one
battle-rules update (sim version 4, friend-game version 4, set once by the
rules core). Status: in progress (this file is kept current in each commit).

## What children will notice

Three new cards, each ONE card id in both editions:

| Card id | Classic | Golden Age | Role (eight words or fewer) | Sparks | Rarity | Unlocks at |
|---|---|---|---|---:|---|---|
| `lamp-keeper` | Lamp Keeper (a lighthouse keeper) | الفلكي, the astronomer | Her lamp beam slows a whole line. | 4 | rare | Pebble Lighthouse / واحة النخيل (100) |
| `toymaker` | Toymaker (an old workshop hand) | المهندسة, the engineer (a woman, full head cover) | Winds up clockwork beetles that march and nip. | 4 | epic | Glass Kilns / دار الصنّاع (1300) |
| `kite-flyer` | Kite Flyer (a young woman with a kite) | الصقّار, the falconer | Her kite swoops hard on flying enemies. | 3 | common | Windmill Gate / وادي الرمال (200) |

and the Toymaker's token, the `wind-up-beetle` (Classic "Wind-up Beetle",
Golden «خنفساء آلية»): a little clockwork beetle, never in a deck.

Why these places: the Lamp Keeper at the lighthouse; the Kite Flyer where
the windmills turn (the falconer in the desert valley), with the Bats she
answers; the Toymaker among the kilns, and the engineer in the House of
Craftsmen.

- Each card has a gentle trial battle ("Try the Lamp Keeper!", «جرّب الفلكي!»
  and so on), playable before it unlocks, from Challenges ("Try the new
  cards", newest first) and from its card info.
- Round 11's What's new sheet shows the three cards' pictures and names
  ("Three new cards" / «ثلاث بطاقات جديدة»), in both editions, with friend
  games on or off.
- Card info gains two plain traits: "slows" / «يُبطئ» (the Lamp Keeper's
  beam, and the Ice Wizard's chill, which never said so) and "3x damage to
  flyers" / «ضرر ×٣ على الطائرين».

Science and craft roles, never sorcery and never a real person: a lamp, a
brass astrolabe catching the sun, a wrench, a brass mallet, a kite, a
falcon. No stars, crosses, gear teeth or writing anywhere (the ornament
guard checks every flat picture; the 3D shapes are plain discs, rings,
boxes and triangles). The engineer wears a full head cover in both her
modelled and backup figures (tested).

## Rules underneath (sim version 4)

- `src/game/cards.ts`: the three cards and the token, last in `CARDS` (Crazy
  keeps every earlier card's roll) and after the Digger in `DECK`.
- `UnitStats.airDamageFactor` (optional, absent = 1): an AIR HUNTER's hits on
  flying troops count that many times (melee, shots, splash and piercing
  shots). An air hunter also looks up first: it picks a flyer in its sight
  before anything else, and leaves a ground foe for a flyer that comes into
  sight (`src/game/sim.ts` `huntsAir`, `flyerInSight`). Only the Kite Flyer
  has it (3); every other card hits flyers exactly as before (tested).
- A piercing shot now applies its slow and stun to everyone it crosses
  (`tickPierce`). Only the Lamp Keeper's pierces and slows; the Arrow Mage
  and the Axe Bearer pierce without slowing, as before (tested).
- The Toymaker is a spawner (like the Witch) whose summon is the beetle
  token: one beetle about two seconds after landing, then one every 4 s, at
  the Toymaker's level, credited to the Toymaker.
- No special-unit system, no evolutions, no levels above today's cap: three
  plain troops and one token, using the existing summon rule.
- The golden test battle is unchanged by the cards (it uses the starter deck).

## Server lists

`V4_NEW_CARDS` = `["lamp-keeper", "toymaker", "kite-flyer"]`, committed on
`r11/relay-first` first (df430fb) and merged into this branch (no copy). The
beetle is a token, never in a deck, so it is not listed. On `r11/relay-first`
the version test now allows version 4's list to run ahead of the game's own
cards (the server is published first); this branch's `src/game/newCards.test.ts`
checks the two lists are exactly equal. Deck codes: the three ids are appended
to `CODE_CARDS` (old codes keep their cards).

## Looks

- Modelled characters (the KayKit cast), `src/render3d/cast/variants.*.ts`:
  - Classic Lamp Keeper: yellow sou'wester with its long back brim, brown
    plait, sea-green jumper, brass lantern held out (Spellcast_Raise).
  - Classic Toymaker: mustard flat cap, round brass spectacles, white beard,
    leather apron (his side on a capelet and cape), brass wind-up key on his
    back, a big wrench (an open jaw: two straight prongs, never a ring or a
    cross).
  - Classic Kite Flyer: mint sun hat, two bunches, green dungarees, her delta
    kite high over her shoulder on its string (three panels, no spars).
  - Golden astronomer: cream turban on a team middle roll, white beard,
    indigo robe, brass astrolabe (a disc, its rim, one slanted pointer, a
    hanging ring).
  - Golden engineer: full olive head cover with her side's band, sea-green
    robe, leather apron, brass key at her hip, brass mallet.
  - Golden falconer: sand turban on a team middle roll, dark beard, sand
    robe, leather glove on his left fist with his falcon standing on it.
- Backup figures (`src/render3d/characters3d.ts`, shown before the cast is
  in): the same six people, plus the beetle in both editions (Classic enamel
  green with brass trim, Golden all brass with a turquoise collar; its side
  is one stripe down the shell; its key turns as it walks).
- Shots (`src/render3d/projectiles.ts`, `scene/fx/effects.ts`): the beam is a
  flat glowing streak (lamp white in Classic, sun gold in the Golden Age);
  the Kite Flyer's shot is her little delta kite swooping in (new form
  `kite`), the falconer's is his falcon diving, wings spread (new form
  `falcon`). One draw each.
- Flat pictures (`src/render/characters.ts`, where a tablet cannot draw 3D):
  all four in both editions.
- Card colours: sea teal, raspberry, brass and sky periwinkle.
- The beetle is set down at the Toymaker's feet (rises, never drops from the
  sky) and winds down in a little shower of brass sparks.

## Sounds (`src/audio/sound.ts`)

A voice on each play, per edition: the Lamp Keeper's low foghorn hoot and the
lamp's click (the astronomer: two soft brass rings); the Toymaker's wind-up
ratchet and a little "boing"; the kite catching the wind (the falcon's
cry). The beam hums and the kite swoops (the falcon cries as it dives)
instead of the usual shot (`attackCue`). The beetle falls with the small
squeak. Tested in `src/audio/newCardsSound.test.ts`.

## The computer opponents

They play the new cards through the usual rules (a shooter, a support troop),
and an air hunter answers a flyer first when the bot holds one: one draw
either way, so a hand without one plays exactly as before (`src/game/bot.ts`;
tested). `BOT_RULES` stays 1: no play of a deck without the new cards changed.

## Show-me clip: none added, on purpose

Each card's one move is taught by its own trial battle (Try it), which plays
before the card unlocks. The show-me clips are capped at five, one per arena
(round 9's rule, `clips.test.ts`), and all five are taken; the Lamp Keeper's
arena already shows the Cannon's pull. A clip would only repeat the trial.

## Balance

Measured with `npm run lab` (bot against bot, random decks, both orientations,
level 1), bundled with esbuild and split over two processes.

First stats against tuned stats (random decks; about 1,750 games per card per
6,000 matches; one run is about +/-1.2 points):

| Card | First stats | Win rate | Tuned stats | Win rate |
|---|---|---:|---|---:|
| Lamp Keeper | 650 HP, 100 dmg / 1.5 s, slow 1.5 s | 60.1% | 600 HP, 80 dmg / 1.5 s, slow 1.2 s | 51.4%, 52.1% |
| Toymaker | 800 HP, a beetle every 5 s | 44.6% | 900 HP, every 4.5 s | 48.0%, 44.5% |
| Kite Flyer | 420 HP, 70 dmg / 1.1 s, 3x on flyers | 40.1% | 520 HP, 85 dmg / 1.0 s, 3x on flyers | 46.4% |

The Toymaker then took a beetle every 4 s. Final numbers: see "Final lab" below.

(The Giant pass and the final lab table are filled in below as they finish.)

## For the family's Arabic reader

Every Arabic word is best effort; each says where it shows, why, and what else
could be said.

- «الفلكي» (the Lamp Keeper card in the Golden Age: "the astronomer"). A
  science role, not a person. With ال so it reads as a title, like المشاة.
  Alternatives: «عالم الفلك», «راصد السماء».
- «المهندسة» (the Toymaker card: "the engineer", a woman). Alternatives:
  «صانعة الآلات», «المخترعة».
- «خنفساء آلية» (the Toymaker's beetle: "a mechanical beetle"; feminine).
  Alternatives: «خنفساء نحاسية», «جُعَل آلي».
- «الصقّار» (the Kite Flyer card: "the falconer"). Note: the Gargoyles are
  «صقور الحرب» and the Imps «سرب الصقور» in the Golden Age, so a falconer
  fits the world; the falconer's own bird is drawn differently (hooded war
  falcons there, a brown-and-cream falcon on a glove here). Alternatives:
  «البازدار», «صاحب الصقر».
- Blurbs: «الفلكي يوجّه لمعة إسطرلابه النحاسي فتُبطئ كل عدوّ في طريقها!»,
  «المهندسة تصنع خنفساء آلية كل بضع ثوانٍ، فتمشي وتقرص!», «خنفساء آلية من
  ورشة المهندسة. تمشي وتقرص!», «الصقّار يطلق صقره على الطائرين أولًا، فيضربهم
  ضربة قوية!». «تقرص» (pinches) for a beetle, not «تعضّ» (bites).
- Card info: «يُبطئ» (slows), «ضرر ×٣ على الطائرين» (3x damage to flyers).
- Trials: «جرّب الفلكي!», «جرّب المهندسة!», «جرّب الصقّار!» with
  «تشكيلتك فيها …» (the deck word is تشكيلة, as the other trials): «لمعة
  إسطرلابه تُبطئ صفًّا كاملًا من الأعداء!», «تصنع خنافس آلية تمشي وتقرص!»,
  «صقره ينقضّ بقوة على الأعداء الطائرين!». Short lines: «لمعته تُبطئ صفًّا
  كاملًا!», «خنافس آلية تخرج لتساعد!», «الطائرون قادمون: صقره ينقضّ عليهم!».
- What's new: «ثلاث بطاقات جديدة» and «الفلكي والمهندسة والصقّار.»

## Choices made (easy to change)

- Golden Age genders: the astronomer and the falconer are men, the engineer a
  woman in a full head cover. Classic: the Lamp Keeper and the Kite Flyer are
  young women, the Toymaker an old man. (The Kite Flyer is a young woman, not
  a child: children are never fighters on the field.)
- The Kite Flyer's air bonus is 3x (easy to say on the card); her ground hit
  is light.
- The round 11 trials come before card wave 3's in "Try the new cards".

## Still open

- The Giant pass, the final lab table, the re-recorded tapes, clips and golden
  numbers, the Four Banners and trail checks, the browser checks and the owner
  pictures (in progress).
