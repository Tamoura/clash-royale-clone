# Round 10: art and names (the owner's rules sweep, round 7 look-alikes)

Track `r10/art-and-names`, built on ddbfdfe (rounds 1 to 9). Nothing here
changes a battle: `src/game` and `server` are untouched, SIM_VERSION and
PROTOCOL_VERSION stay 3, so replays and friend games keep working.

## Status

- [x] Stars, sparkles and crosses taken out of the art, both editions.
- [x] Ornament guard extended (glyphs, stars of any points and curved
  sparkles, upright crosses, in SVG, stylesheets, canvas paintings and 3D
  shapes, the Golden floor's bands and emblem).
- [x] Three Golden Age names renamed; the Classic Gatekeepers' titles.
- [x] Look-alikes: archers and bow princess, bats, the tower princess crew.
- [x] Pictures, browser checks, gates.

## What changed: the art

- Golden courts: the tile bands round the court and along the canal carry
  round medallions (a gold ring, a tile-colour field, a round centre) with
  a lozenge where four meet (`bandMotif` in
  `src/render3d/scene/arena/groundPaint.ts`); they were eight-point stars.
  The look field `star` is now `medallion`.
- The floor emblem on each half is a round medallion: a round centre, an
  inner ring, ten round beads and a rim (`rosetteShapes` in
  `src/render3d/scene/arena/build.ts`); it was a ten-point star.
- The Golden towers' tile band (parapet and turret drums,
  `paintZelligeBand` in `towerCraft.ts`): round medallions and lozenges.
- Battle effects (`src/render3d/scene/fx/atlas.ts`): the four-point
  sparkle is a round glint, hit sparks are round inked beads, the muzzle
  flash is a ring (no rays), healing floats up as hearts (a plus sign is a
  cross), the Golden heal mark has a ring of ten round petals round a
  heart, the Golden rage mark a chain of twelve interlaced rings; Classic
  heal marks a heart.
- A stunned troop sees three yellow swirls (it was three stars); a big hit's
  damage number starts with a lightning bolt (it was a star).
- Legendary cards carry four round gold beads (they were four-point
  twinkles).
- Icons: the Sparks icon is a little mint flame; the "sparkle" icon (What's
  new title, Surprise, Warm-up and others) is a party popper; sound effects
  show three round pops; text size a letter and an arrow up (it had a
  plus); the lantern has two upright ribs (crossed ribs drew a cross); the
  sword crest lies on a slant with a pointed blade (it stood upright on a
  straight guard, a cross).
- Emotes: wow is a party popper of round confetti (it was four-point
  sparkles); the kite has a lozenge inside, no crossed spars. The Kite
  player badge and the Eid crest's kite the same.
- The card cost badge's glint, the reward sparkles and the level-up burst
  are round (they were a four-ray spark, four-point stars and five-point
  stars). The New player tile shows a little figure in the dashed seat (it
  was a plus).
- Classic Heal's card picture: three hearts (they were plus signs). Spell
  portraits (3D) the same.
- Found by the new guard and fixed: the Golden hand tray's ornaments (now a
  lozenge, a bead, a lozenge; they were sparkles), the fire kite's crossed
  spars (3D), crossed panes on the lantern string, the Eid crest's kite
  spars, the treehouse picture's trunk through its platform (a cross), the
  flat Spark Well's spark, the flat skeleton's ribs, the Four squares
  banner's gap.

## The guard (`src/ui/ornaments.test.ts`)

Fails when:

- a star, crescent or cross glyph is typed or escaped anywhere shipped
  (source, styles, HTML), including four-point sparkles and the dingbat
  stars and crosses;
- any SVG picture (icons, emotes, crests, badges, card and arena pictures,
  Gatekeeper portraits) holds a star outline of any number of points
  (curved sparkles too: arcs and curve midpoints count as corners) or an
  upright cross (two plumb and level bars that stick out past each other),
  or the two-squares eight-point star;
- a stylesheet `clip-path` polygon draws one of those;
- a canvas painting (battle effects, damage numbers, stun swirls, the
  towers' tile band, legendary cards, every card's flat picture) records
  one, through a recording 2D context;
- the Golden floor's bands or emblem hold a star: the band motif and the
  emblem outlines must be convex and round.

## What changed: the names

Golden Age (ids, decks and saves unchanged; every line that names them):

| Card / place | Was | Now | Why |
| --- | --- | --- | --- |
| musketeer | إنكشاري | حامل البندقية | the old name was a real historical corps |
| mega-knight | أمير المماليك | فارس الرعد | the old name was a real historical title |
| jungle-arena | بساتين الغوطة | بساتين الرمّان | the old name was a real place now known for war |

Lines changed: card names, card lines, gender table, the guided first
battle (defend and spell steps), two puzzle hints, the Adventure hint, Teach
a grown-up ("ساعد مَن معك ليضع بطاقة X هنا"), the Thunder Drop
challenge (its short line and its long line, which the UI now gives itself
because the rules file still names the old title). What's new has a round
10 sheet (Golden: the new names; both: the new Sparks picture). The
welcome-back sheet never shows the retired names as "was".

Classic Gatekeepers, named for the round 9 Classic places, each portrait
redrawn in the place: Hazel the Lighthouse Keeper (was the Meadow Warden),
Flint the Lavender Farmer (was the Fossil Finder), Cobb the Treehouse
Builder (was the Forge Master), Wren the Boat Mender (was the Tinker).
Juniper the Ranger and Lumen the Lantern Owl keep theirs.

### Arabic checklist (best effort; a fluent reader please check)

1. حامل البندقية (musketeer, masculine): "the musket bearer", what he
   carries. Alternatives: رامي البندقية, صاحب البندقية. Avoided البندقجي (an
   old corps word).
2. فارس الرعد (mega-knight, masculine): "the thunder horseman", the Classic
   card's own idea (Thunder Knight). Alternatives: فارس الصاعقة, البطل الهادر.
3. بساتين الرمّان (arena): "the pomegranate orchards". Alternatives: حدائق
   الرمّان, بساتين التين.
4. Card lines: «حامل البندقية يرمي من بعيد ويُسقط الطائرين من السماء!»,
   «فارس الرعد يقفز بضربة هائلة تسحق المجموعات!».
5. Guided battle: «شيء ضخم قادم! ضع حامل البندقية هنا.», «برجك وحامل
   البندقية يتعاونان على فيل الحرب. استعد…».
6. Puzzle hints: «فيل الحرب، ثم حامل البندقية خلفه…», «فيل الحرب وحامل
   البندقية يسارًا…».
7. Teach a grown-up: «شيء ضخم قادم! ساعد مَن معك ليضع بطاقة … هنا.» (was
   «على وضع»; with the two-word name that sentence came to nine words, one
   over the eight-word limit).
8. Thunder Drop: «فارس الرعد يهبط، ثم يهبط آخر!» and «فارس الرعد يهبط عند
   ٠:٠٢، ثم يهبط آخر بعده! حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠!».
9. What's new: «أسماء جديدة» / «حامل البندقية، فارس الرعد، بساتين الرمّان.»
   and «صورة جديدة للشرارات».

## What changed: look-alikes

- Golden bow princess: a lavender head cover falling over her shoulders
  with a team-colour hem, a royal violet robe, a bigger gold crown and a big
  gold bow. Her cover is as full as before (no head cover removed). Squint
  likeness with the archers (`tools/squint-sheet.mjs`, theirs from the
  front): as drawn 0.81 -> 0.73, same design at another size 0.71 -> 0.64.
  It was the closest Golden pair; the closest now is 0.77 (قارعة الطبول and
  سيّافة, not touched this round). Golden lightning thrower and princess
  0.75 -> 0.68 as a side effect.
- Golden bats: a small cap in the side's colour on top of the head (the
  TOP-THIRD RULE; the Classic bats keep their collar).
- Golden tower princess crew: the thin gold ring round a team hood (it read
  as a man's head cord) is now a broad team band on a sand silk hood; the
  team cape stays.

## Choices left to the owner

- The musket bearer still wears his tall white hat. It may recall the old
  corps' hat to a grown-up who knows it; a turban or a plain cap would
  avoid that.
- The tower princess has less team colour on her head than before (a broad
  band instead of the whole hood). Alternative: a team hood with no ring.
- Kept on purpose: round dots in the night sky, the "+" and "-" in numbers
  and the "x" on close buttons (marks, not ornaments), the letter A in the
  text-size icon, snowflakes, "Zzz" for sleep, the sun with rays.
- The Arabic names above (alternatives listed).

## Needs a rules release (`src/game`, not touched here)

- `src/game/tutorial.ts`: the defend and spell lines still name الإنكشاري.
  The UI shows its own lines (`src/ui/tutorialOverlay.ts`), so a child
  never sees them; the rules file should match next release.
- `src/game/challenges.ts`: the Thunder Drop `blurbAr` still names أمير
  المماليك; the UI overrides it (`src/render/challengeText.ts`).
  `src/game/challenges.test.ts` asserts the old name and should change with
  it.

## How it was checked

Pictures (DPR 2, before and after side by side) in the round's scratch
folder `an-owner`: Golden and Classic icons and emotes, battle effects,
floors and towers, cards and sparkles, a staged battle in each edition,
the Golden look-alikes with the squint numbers, the names screens, the
Classic Gatekeepers.

Browser checks (hook build of this branch, both editions): 390x844 touch,
320x640 touch with the biggest text, 1024x768 touch, 1440x900 mouse. At
each size: What's new (round 10 sheet), the Cards tab (new names on the
tiles), Home at 2450 trophies (بساتين الرمّان in the Golden Age), the
Adventure trail (Gatekeeper titles), and a staged battle (archers, bow
princess, bats, musket bearer and thunder horseman on both sides, a rage
and a heal mark, a stunned archer). No page errors, no text under 12 px, no
sideways scroll; looked at every picture. The shipped build (`npm run
build:all`, production relay): a real battle started from Home in each
edition (no test hooks in the page), and the same four screens at 390x844.

Gates on the last commit: `npx tsc --noEmit` clean; `npx vitest run` 335
files, 4963 tests, exit 0, no "Unhandled"; `npm run build:all` ok; `npm
audit` 0 vulnerabilities; `git diff 81b23b6 -- src/game` and `-- server`
empty; SIM_VERSION 3, PROTOCOL_VERSION 3. Perf budget (`--matrix`, every
look in both editions, on this branch's hook build): 26 runs within every
gate; the busiest fight is 192 calls and 691,812 triangles (Golden Age at
1440x900), the gates 450 and 850,000.

The full suite first failed once: the Ramadan and Eid greeting test pinned
"2026-12-round-9" as the newest What's new, so round 10's sheet covered the
greeting. The test now reads the newest update's id itself.
