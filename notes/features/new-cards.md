# Round 11 new cards (S44): Lamp Keeper, Toymaker, Kite Flyer, and the Giant pass

Track `r11/new-cards`, from `r11/rules-core` (b9ae4b0). Part of the one
battle-rules update (sim version 4, friend-game version 4, set once by the
rules core). Status: done on this branch; see "Hand-off" at the end for what the
integrator must re-run.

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
    kite flying beside her head on its string (three panels, no spars), so
    it shows inside her card picture too.
  - Golden astronomer: cream turban on a team middle roll, white beard,
    indigo robe, brass astrolabe (a disc, its rim, one slanted pointer, a
    hanging ring).
  - Golden engineer: full olive head cover with her side's band, sea-green
    robe, leather apron, brass key at her hip, brass mallet.
  - Golden falconer: sand turban on a team middle roll, dark beard, sand
    robe, a leather glove on his left fist and his falcon perched on his left
    shoulder (body, folded wings, fanned tail, cream breast, small gold beak).
    On the fist the bird hung out of sight in his pose, so it moved up.
- Backup figures (`src/render3d/characters3d.ts`, shown before the cast is
  in): the same six people, plus the beetle in both editions (Classic enamel
  green with brass trim, Golden all brass with a turquoise collar; its side
  is one stripe down the shell; its key turns as it walks; it nips with a
  pair of small pincers under its face).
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

Each card can be tried in its own trial battle (Try it), which plays before
the card unlocks. Round 11 review: the trials let a child try a card; they do
not teach it (the Toymaker and Kite Flyer trials are won by playing nothing,
like the older trials of the Stone Golem, the Digger and the Comet). The show-me clips are capped at five, one per arena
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

### Final lab (the stats as shipped)

`npm run lab` style random decks, offsets 10 and 11, 6,000 matches (about
1,780 games per card):

| Card | Win rate | Place of 44 |
|---|---:|---:|
| Lamp Keeper | 55.0% | 11 |
| Toymaker | 50.6% | 22 |
| Kite Flyer | 46.3% | 30 |

All three sit inside the 42-58% band the roster is tuned to (top: Little
Steel Guard 63.8%, as before this round; bottom: the Giant 36.5%). Pooled
over every run with the tuned stats, the Lamp Keeper is about 53%.

### `npm run balance` (each card swapped into the starter deck's Giant slot)

`npm run balance -- 32` (64 games each, against the unchanged starter deck):
Lamp Keeper 62.5%, Toymaker 84.4%, Kite Flyer 68.8%. Their neighbours: Wizard
68.8%, Ice Wizard 67.2%, Valkyrie 87.5%, Witch 92.2%, Bone Camp 87.5%. No new
card stands out. The same run is also the Giant's first number below: almost
every troop does better than the Giant in that slot (mirror 50.0%).

## The Giant pass (فيل الحرب in the Golden Age)

Before: 3600 HP, 240 damage every 1.5 s, slow, 5 Sparks.

How it was measured:
- the random-deck lab above: the Giant is last of 44 (36.5%; it was 39.3%
  pooled in round 9's 12,000 matches);
- `npm run balance`: nearly every other troop beats the Giant as the starter
  deck's win card (Skeletons 89%, Valkyrie 87.5%); only the Boar Rider
  45.3%, the Princess 42.2% and the Stone Golem 45.3% do worse;
- a forced lab: random decks that hold the Giant against random decks
  without it, 1,200 games per run, three seed sets (one run is about +/-1.4);
- the bot ladder for children: the near-random beginner (the novice
  stand-in) with the starter deck against each computer level, 200 games.

| Giant | Seeds 0 | Seeds 1 | Seeds 2 | Beginner wins vs Practice / Friendly / Steady / Fair / Hard |
|---|---:|---:|---:|---|
| as now (3600 HP, 240, 1.5 s) | 37.0% | 39.3% | 39.2% | 96% / 64.5% / 35.5% / 15% / 0% |
| 3800 HP | 37.6% | 39.0% | | |
| 4000 HP | 39.2% | 39.9% | 40.6% | 96.5% / 65.5% / 29.5% / 15% / 0% |
| 280 damage | 38.2% | | | 96.5% / 63.5% / 34.5% / 16% / 0% |
| 300 damage | | 40.1% | 38.9% | 96% / 61.5% / 35% / 15.5% / 0% |
| a hit every 1.3 s | 38.0% | 39.9% | 39.2% | 96.5% / 65% / 34.5% / 16.5% / 0% |
| a hit every 1.2 s | | 40.3% | 39.2% | 96% / 63.5% / 35% / 14.5% / 0% |
| 3800 HP and 1.35 s | | 38.5% | 38.1% | 96% / 64.5% / 32% / 18% / 0% |
| 3900 HP and 260 damage | 39.5% | | | 96.5% / 64% / 28.5% / 17.5% / 0% |
| walks at medium speed | | 40.6% | 41.8% | 94.5% / 53% / 29.5% / 14.5% / 0% |

What the numbers show:
- No stat change in a sensible range lifts the Giant by more than one run's
  noise (+0.5 to +1.5 points; only medium speed reaches +2.5).
- The changes that lift it most make the computer's own Giant harder for a
  beginner: 4000 HP takes the beginner's wins against Steady from 35.5% to
  29.5%; medium speed takes them against Friendly from 64.5% to 53%.
- So the Giant stays as it is: 3600 HP, 240 damage every 1.5 s, slow.
  After: unchanged (the same numbers as "as now").
- What would help is how the computer plays a slow tank (it sends the
  Giant alone more often than with support), not the Giant's numbers.

### The Giant pass, done in this release (round 11 review, GD-2)

The review pointed out that this release is the one rules update, so a
later bot change would mean another version both friends must install. So
the bot change is in this release (`src/game/bot.ts`, `isSlowTank`):

- A slow tank (the Giant, the Royal Giant, the Stone Golem) that would
  leave fewer than 4 Sparks (`SLOW_TANK_SUPPORT`) starts at the back,
  beside its own King's tower, instead of at the bridge alone; its long
  walk refills the Sparks.
- While it walks up its own half, the support goes down just behind it, so
  the two arrive together (at the bridge, the support ran on ahead).
- Only a careful computer plans this (`plansTankPush`: slips under 30% of
  its plays, `TANK_PLAN_SLIPS`). Warm-up, Friendly and Steady keep the old
  bridge drop; Fair, Tough, the lab's and the puzzle solver's computers
  plan it.
- The Giant's numbers stay 3600 HP, 240 every 1.5 s, slow.

Measured with `npm run lab` (bot against bot, random decks, 6,000 matches
on seeds 30 to 32; about +/-1.2 points per card):

| Card | Before | After |
|---|---:|---:|
| Giant | 42.4% (39th of 44) | 47.9% (27th) |
| Royal Giant | 39.4% (44th) | 46.2% (32nd) |
| Stone Golem | 46.0% | 53.3% |
| Lamp Keeper / Toymaker / Kite Flyer | 52.1 / 49.8 / 46.9% | 49.8 / 48.2 / 47.2% |

(With a threshold of 3 Sparks instead of 4 the Giant did not move, 42.6%:
the lab's computer pushes at 8 Sparks, so a Giant left exactly 3.)

For children nothing changes at the ladder: every ladder level pushes at a
full bar (10 Sparks), so its Giant always leaves 5 and still goes to the
bridge. The near-random beginner with the starter deck, 200 battles per
level, before and after: Warm-up 193 and 193 wins, Friendly 119 and 119,
Steady 74 and 74, Fair 24 and 24, Tough 0 and 0. A first try without the
careful-computer rule made a sleepy computer that pushes early (Warm-up
with the quick personality's tweak, a test's what-if) harder: the beginner
won 135 of 200 instead of 154 (Friendly with it: 33 instead of 41). With
the rule both are back to 154 and 41 (`novice.test.ts` caught it). The
tapes, the clips and the golden battle came out the same (`npm run tapes`,
`npm run clips`, `golden.test.ts`); the bot test's whole-match snapshot was
re-captured.

## Four Banners with the new cards

The new cards join the collections children own early (the Lamp Keeper at
the second arena, the Kite Flyer at the third), so the Four Banners checks
met new decks. Four checks went out of their bands; the fix was one card in
four computer decks (`src/content/bannerFoes.ts`), never a level:

| Bot | Change | Was out of band | Before | After |
|---|---|---|---|---|
| Wall Bot (Two Banners) | Lamp Keeper for Skeletons | beginner, 16 cards | 20/20 (a walkover) | 17/20 |
| Sky Bot (Two Banners) | Skeletons for the Boar Rider (its flyers lead) | Friendly child after a loss, random 16 #3 | 28% | 63% |
| Swift Bot (Four Banners) | Kite Flyer for the Archers | beginner, 32 cards | 19/20 (a walkover) | 17/20 |
| Giant Bot (Four Banners) | Lamp Keeper for the Musketeer | Steady child, random 32 #1 | 25% | 40% |

Every other number stays in its band (all of `bannerFoes.test.ts`,
`bannerBalance2.test.ts` and `bannerBalance4.test.ts` pass). Sky Bot is now
gentler for a Steady child (40-70% became 70-80% on first tries), still
the harder of the two Two Banners bots for the beginner in total.

## Recordings

`npm run tapes` and `npm run clips` were re-run after every rules change:
the four version 4 tapes and `src/content/clipData.ts` came out identical
(none of them plays a new card, and no older card changed), and the golden
battle numbers in `src/game/golden.test.ts` are unchanged (simVersion 4).
`SIM_VERSION` and `PROTOCOL_VERSION` stay 4.

## For the family's Arabic reader

Every Arabic word is best effort; each says where it shows, why, and what else
could be said.

- «الفلكي» (the Lamp Keeper card in the Golden Age: "the astronomer"). A
  science role, not a person. With ال so it reads as a title, like المشاة.
  Alternatives: «عالم الفلك», «راصد السماء».
- «المهندسة» (the Toymaker card: "the engineer", a woman). Alternatives:
  «صانعة الآلات», «المخترعة».
- «خنفساء آلية» (the Toymaker's beetle: "a mechanical beetle"; feminine).
  Alternatives: «خنفساء نحاسية». (Round 11 review: «جُعَل آلي» is struck
  out: «جُعَل» is the scarab, an ancient sacred amulet.)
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
- The Giant keeps its stats (see "The Giant pass"): a buff the numbers can
  see makes the computer's Giant harder for beginners. If the family would
  rather older children's Giant be a little stronger, 4000 HP is the
  smallest change that shows (+1.4 points), at about 6 points of the
  beginner's wins against Steady.
- Four Banners: one card in four computer decks, never a computer level, so
  each bot keeps its theme and its place in the run.

## How it was checked

- Tests: `src/game/newCards.test.ts` (rules, server list, deck codes, bot
  answer, a whole deterministic battle), `src/audio/newCardsSound.test.ts`,
  the challenge, card info, blurb, names, What's new, arenas, Four Banners,
  cast, rig, ornament and Golden head-cover tests; then the full suite.
- Pictures I looked at myself (`?gallery=` on the dev server, front and back,
  modelled and backup figures, both editions), which led to the fixes in
  "Looks": hand props shown in the idle pose, no painted hair bun on the
  mage figures, the Toymaker's cap seated on his head (a thin floating arc
  could read as a crescent), the astrolabe held upright, the wind-up keys
  with flat oval grips (a ring on a stem could read as a sign), the kite
  beside her head, the falcon on his shoulder, the beetle's two pincers.
- Browser checks on a hook build served by the friend-game server, both
  editions, at 320x640 with the biggest text, 1024x768 and 1440x900 (and
  the phone size for the owner pictures): What's new, the card list, each
  new card's info, a hand of the new cards, and a battle with all three
  (and a beetle) against knights and a flyer. No page errors, no text under
  12 px, no sideways scroll at any size.
- The same battle at the lowest graphics level (`?quality=low`), both
  editions at 1024x768: the figures and shots draw, no errors.
- The shipped build (`npm run build:all`, served by the friend-game server):
  both editions show "Three new cards" in What's new and the three cards in
  the card list, with no page errors.
- Gates on the last commit: `npx tsc --noEmit` clean; `npx vitest run` 367
  files, 5,342 tests, all passing, no unhandled errors; `npm run build:all`
  done; `npm audit` 0 vulnerabilities; the perf budget (`--matrix` against
  a hook build on this track's own port) 26 runs within every gate (fight
  at most 191 calls and 681,928 triangles; the empty-field triangle targets
  that read "over target" at 1440x900 and in the Classic ice and snow looks
  are as before this round: targets, not gates).

## Pictures for the family (twice the pixels)

In the scratch folder `owner-new-cards/`, for each edition (`classic-*`,
`golden-*`): 1 the battle deck with the three cards, 2 each card's info,
3 the three on the far side walking in (the beetle beside the Toymaker),
4 a fight at the river, 5 the whole battle screen, 6 each figure on its
stand.

## Hand-off (for whoever joins the round 11 branches)

- `src/content/bannerFoes.ts`: the twists track gives every computer a
  `leadWith` list on the same lines this track changed (one card each in
  four decks). Keep both: their `leadWith` cards are all still in the
  decks. Then re-run `bannerFoes.test.ts`, `bannerBalance2.test.ts` and
  `bannerBalance4.test.ts`, because the two changes together move those
  numbers (bots that lead with their theme play differently).
- `src/game/bot.ts`: this track adds one rule (an air hunter answers a
  flyer first, the same single random draw, in `tryDefend`); the twists
  track adds the lane shield (`tryShield`). They touch different functions.
- `src/ui/whatsNew.ts`: both tracks add lines to the round 11 entry.
- `src/net/gameVersions.ts`: the server list came from `r11/relay-first`
  (merged, not copied); keep `newCards.test.ts`'s exact check.
- After joining: `npm run tapes`, `npm run clips` and the golden numbers
  again (they did not change on this branch).
