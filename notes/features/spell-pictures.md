# Spell pictures

## Round 9 (S07): 3D pictures for every spell card

Branch `r9/spell-pictures` from 094879b. Drawing only: `git diff 81b23b6
-- src/game` and `-- server` are empty, SIM_VERSION and PROTOCOL_VERSION
stay 3, and no saved key was added (nothing to register in saveKeys.ts).
Status: done. All gates green (see "How it was checked").

### What children see

- Every spell card (Fireball, Arrows, Zap, Rage, Freeze, Heal, Tornado,
  Mirror, Bone Barrel; the Comet already had one) has a 3D picture made
  from its own battle effect, in the battle's own colours:
  - Fireball: the battle's falling fireball, a hot yellow core in a
    three-tone flame (the battle's flame petal colours), streaming up and
    right, shedding its dark smoke ribbon and a few embers.
  - Arrows: three of the battle's arrows (cream feathers, dark shaft,
    steel head) diving down to the left.
  - Zap: the battle's bolt, a pale electric-blue core in a blue halo,
    striking a blue flash ring on the ground, with sparks. (It was a
    yellow bolt before; the battle's bolt is blue.)
  - Freeze: ice crystals rising from a frosted mound, a little snow.
  - Heal, Classic: the battle's plus signs floating up off its green glow.
  - Tornado: a twisting funnel of grey rings, dust at its foot, a plank
    and two pebbles caught in it.
  - Mirror: a gold hand mirror with a bright shine across the glass.
  - Bone Barrel, Classic: a hooped barrel with one of the Bone Swarm
    peeking out in his team bandana, a bone flying off.
- Classic Rage is our own idea: a brass war horn sounding the charge,
  bursting with sparks; its cord and tassel are your team's colour. No
  bottle, no potion, no angry face.
- Golden Age (both editions get every picture; these are the Golden Age's own):
  - حماسة (Rage): a naqqara, the pair of small copper war drums, two
    sticks (one striking, one raised) and sparks off the skin; a band of
    your team's colour on each bowl.
  - شفاء (Heal): a physician's flask (round glass, an amber herbal
    draught, a cork and a tied cord) with herb sprigs behind it and a tied
    bundle of herbs at its foot. Nothing glows or bubbles: medicine, not a
    potion.
  - برميل المشاة: one of المشاة (turban in the team colour round a sand
    roll) peeks out of the barrel, hands on the rim, spear upright.
  - No Golden picture has a rune circle, magic sign, star, crescent or
    writing (a test checks names, textures, part rings).
- Rage's card colour is a deep lapis blue (#2f4f9e) instead of magenta
  (#c2257f, the other game's Rage colour family).
- Tiles clip their picture to the rounded edge (the Comet's tail used to
  poke past the top-right corner).
- Locked spells in the Cards tab now show as dark silhouettes, like
  locked troops (before: their dimmed painted art).
- What's new (round 9 update "2026-12-round-9", the same id the other
  round 9 tracks use): one row "New spell pictures / Each spell shows what
  it does." with two of the new pictures (Classic: Fireball and the horn;
  Golden Age: the drums and the flask).

### How it works

- `src/render3d/spellPortraits.ts`: one builder per spell (and edition),
  plain three.js meshes with the troops' toon material (`toon()`), the
  shared ink outline (`outlineRig`) on solid parts, unlit flat colour for
  flames, sparks and shine (as the Comet's tail). Team pieces take
  `teamColor("player", "main", palette)`.
- `src/render3d/cardportraits.ts` renders a spell like a troop: the same
  offscreen renderer, the same studio lights (the drawn rigs' strength),
  onto a transparent 320 px canvas, cached per card; the card frame draws
  the card's own backdrop under it. The Comet keeps its old framing.
- `fitSpellCamera`: the camera looks down `tilt` degrees, projects every
  drawn vertex and, over four passes, centres the shape and moves in or
  out until it fills FIT_HALF_WIDTH 0.6 across and FIT_HALF_HEIGHT 0.8 up
  and down. The hand and Next card show the middle ~72% of the square's
  width inside a gold border; at 0.72 and 0.65 the horn's mouthpiece was
  cut there, at 0.6 every picture stays whole (checked by eye at 390 and
  320 wide).
- In the background: `src/ui/spellPictureWarm.ts` (imported once from
  main.ts) waits for Home's first showing, then renders one spell picture
  per quiet moment (200 ms apart, requestIdleCallback when there is one),
  skipping ones already made. It waits while the tab is hidden, does
  nothing once the page is gone, and stops when all are made. A picture
  asked for first is simply made then, as troop portraits are.
- Without WebGL the drawn fallback (`src/render/characters.ts`) shows the
  horn (Classic Rage), the naqqara (Golden Rage) and the flask (Golden
  Heal); the purple potion cloud with its angry face is gone.

### Choices made and why

- Classic Rage: the spark-burst horn, not the gust banner. The game is
  Banner Lanes: banners fly over every lane and tower, so a banner would
  not stand out as a spell; a horn call is how a charge is sounded (and
  the battle music's own war horn), and its sparks tie to the Sparks.
- Rage's card colour: deep lapis blue. Picked by measuring candidates
  against every other spell's card colour under normal vision and the
  three colour-vision simulations (colorCheck.testkit.ts): crimson came
  within 1.3 to 4.6 (CIEDE2000) of the Bone Barrel's brown for
  colour-blind eyes, teal within 8 of the Tornado's grey; lapis keeps at
  least 20 from all of them and stands out most from the brass horn (59)
  and the copper drums (48). Lapis is also a Golden Age colour.
- Golden Freeze (حسك, "caltrops"): an ice caltrop (four ice spikes, one
  standing up) was built and dropped: seen from the front it read as a
  four-pointed star. Both editions show the ice crystals the battle's
  freeze dome is made of (see the owner list).
- Zap is blue (the battle's bolt colour), on its yellow card.
- The Fireball at the Next card: the dark smoke ribbon (unlined flat
  puffs, the battle's ribbon colours) and the ink round the flame keep it
  from melting into the orange card; shaded, outlined puffs read as rocks
  and were dropped.

### Tests

- `src/render3d/spellPortraits.test.ts`: every spell card has a picture
  in both editions; each comes from its battle effect (part names); the
  Classic horn and the Golden naqqara (two bowls, two skins, sticks) with
  no purple anywhere; the Golden flask with herbs (no plus) and the
  Classic plus; Rage's card colour is not purple or magenta; no writing,
  rune, star or lune (only procedural grain textures, part rings only as
  thin lines); team pieces in the chosen palette; framing (centred, inside
  the crop, filling it); every picture's big parts stand out from its card
  colour by more than 25 (CIEDE2000) for normal and all three
  colour-vision simulations.
- `src/render3d/cardportraits.test.ts`, `cometPortrait.test.ts`: spells
  render with the one shared renderer and are freed the same way.
- `src/render/characters.test.ts`: the drawn fallback Rage (horn, drums)
  and Golden Heal (flask), never the potion.
- `src/ui/spellPictureWarm.test.ts`: once per Home, one per quiet
  moment, skips made ones, waits while hidden, nothing once the page is gone.
- `src/ui/whatsNew.test.ts`, `festiveSheet.test.ts`: round 9's update
  (the same generic test changes the attack-puzzles track made, so the
  two merge cleanly), and the spells row in both editions.

### How it was checked

- Gates on the final tree: `npx tsc --noEmit` clean; `npx vitest run`
  4236 passed, exit 0, no "Unhandled"; `npm run build:all` ok; `npm
  audit` 0 vulnerabilities; both locked diffs empty; perf budget matrix
  (run with `--url` on this track's dev server) within every gate, the
  same counts as 094879b (Classic 390: empty 96 calls, fight 174).
- Timing (headless software rendering, so only relative): a spell
  picture's first render took 100 to 210 ms, troops 115 to 375 ms.
- Browser, hook build on the production relay and the shipped build:
  battles with a spell deck (Fireball, Rage, Heal in the Next card) at
  390x844 touch (both editions, DPR 2), 320x640 with the biggest text
  (both editions), 1024x768 (Golden Age), 1440x900 mouse (Classic);
  Cards tab, card info (Fireball, Rage, Heal) and the deck builder at
  390x844 (Classic; Golden Age with the colour-blind palette), 1024x768
  and 320x640 biggest text (shipped); locked spells as silhouettes; the
  What's new sheet at 320x640 biggest text (Golden Age), 390x844 and
  1440x900. No text under 12 px, no page errors. Every screenshot was
  looked at.
- Owner pictures (outside the repo): contact sheets before and after,
  every spell at tile, hand, Next (52 px), old Next (34 px) and foe card
  (40 px) sizes, default and colour-blind palettes, both editions; and
  phone battle crops with the Fireball and Rage in the Next card.

### Arabic checklist (for the family's reader)

1. «صور جديدة للحيل» (What's new title, "New spell pictures"). The Golden
   Age calls a spell حيلة (the card info's kind label), never تعاويذ.
   Alternatives: «صور جديدة لبطاقات الحيل», «رسوم جديدة للحيل».
2. «كل حيلة تُظهر ما تفعله.» ("Each spell shows what it does."). حيلة is
   feminine, so تُظهر and تفعله are feminine to agree. Alternatives:
   «صورة كل حيلة تُريك ما تفعله.», «كل حيلة تبدو كما تعمل.»
3. Picture for حماسة: a naqqara (نقّارة, the pair of small war drums).
   Does a pair of drums read as "zeal"? Alternative: a single large war
   drum (طبل) with sticks.
4. Picture for شفاء: a physician's flask with herbs. Could a flask read
   as a potion (سحر)? Alternatives: a mortar and pestle (هاون) with
   herbs, or a bundle of herbs alone.
5. حسك (Freeze) means caltrops, but its picture (and the battle's effect)
   is ice. Alternatives for the name: «تجميد» or «جليد»; or keep حسك and
   have the battle draw caltrops (a drawing change for a later round).

### Left for the owner (not built)

- The battle's Rage zone still glows purple and pink, and in the Golden
  Age its ground mark and the Heal's ground mark carry an eight-point star
  (scene/fx/atlas.ts paintRune and paintHeal). That is the battle's
  effect, not the card picture, so S07 left it; it is drawing only (no
  rules change) and could be a small follow-up: a gold or team ring
  without the star.
