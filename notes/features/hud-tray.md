# Round 4, the hand tray (S27)

A bigger Next card and chat bubble, and your King's face on KING. Built
in the round 4 fix pass on `r4/integrate` (the planned `r4/hud-tray`
branch was never made). Drawing only: `git diff db75fc8 -- src/game` is
empty, no stored key was added, no new player words.

## What changed

Phones and portrait tablets (the tall tray):

- The tray's first column is now a side column as tall as the elixir
  rail plus the cards' row. The chat bubble sits at its top, up off the
  bottom corner where palms rest; the Next card sits at its foot. The
  elixir rail runs over the cards and KING only.
- The Next card is as wide as that column: 52 x 65 px on a 390 px phone
  (was 34 x 43), 40 x 50 on a 320 px phone (was 25 x 31), 55 x 69 on a
  768 px tablet. `layout.ts` widens the column from 36 px at 299 px wide
  to 52 px at 390 (`NEXT_RAMP`, `NEXT_PHONE`); the hand's four cards give
  up that width (63 px wide on a 390 phone, was 67; still 56 px or more
  from 360 px up, 44 px on a 280 px cover screen as before).
- Its label ("Next", "التالية") is 12 px (13 px in the Golden Age), grows
  with the text setting to 14 px and no further, in a 16 px tab under the
  card. A small gold arrow in a dark disc on the card's inner edge points
  into the hand.
- The chat bubble is 30 px tall and the column's width, with a 48 x 48 px
  touch area. What reaches over it stays inside the tray's top padding and
  border, never over the board; what reaches under it only covers the
  Next card's top, which takes no touches.
- The tray is no taller: the bubble (30 px), 2 px, and the Next card fit
  in the rail's row, its gap and the cards' row at every size (the card is
  capped at the cards' row less 9 px). The tray is a few px shorter than
  before, because the cards are a little narrower.

Landscape and wide screens (the side panels):

- Next is a 51 x 64 px card (was 46 or 40 px tall), its arrow pointing
  up into the hand (2x2 panel) or down (stacked panel).
- The chat bubble is 48 x 48 px and sits 24 px up off the corner, with
  KING above it.

KING, everywhere:

- The ring shows your King's face, the edition's own tower king (the
  Classic crown with a pink gem; the Golden Age crown over a white
  turban), head and shoulders, in a 2 px rim of your team's colour (the
  colour-blind palette's when that is on). The capture is drawn once by
  the card-portrait renderer (`kingPortrait()` in `cardportraits.ts`) and
  cached per palette and per cast (modelled or drawn king).
- The power's own icon (sword, heart, bomb) is a small badge on the ring.
- The face is a little dimmer while the power charges; once charged, the
  ring turns gold and pulses gently (the existing `hudKingPulse`, off
  with reduced motion).
- Without WebGL for the capture the ring keeps the power's icon in the
  middle, as before.

## How it was checked

- Tests: `src/render3d/hudTray.test.ts` (Next label, arrow kept across a
  new card, 52 px card on a 390 phone, the side column fits at every tall
  size; the bubble's 48 x 48 touch area stays inside the tray; the side
  panels' raised bubble and 64 px Next; KING's face, rim colour in both
  palettes, the badge, no face without a capture; the pulse once charged
  and its reduced-motion rules). The layout and stylesheet tests
  (`layout.test.ts`, `layoutCss.test.ts`) pass unchanged except the
  stylesheet's default `--nw`, now 52 px (the 390 phone's).
- Board fit, measured on a hook build (both editions, host and guest
  views, 320x568, 360x740, 390x844, 768x1024, 1024x768, 1440x900,
  844x390): the tall tray never reaches the board (the board ends 20 to
  35 px above it, as before or a px more); the side panels sit beside the
  board. Card sizes in the side panels are unchanged except 740x360 (71
  px, was 72). The board's size is unchanged everywhere.
- By eye at DPR 1: 390x844 both editions, 320x568, 320x640 at 130% text
  (Golden Age), 768x1024 with the colour-blind palette, 1024x768 both
  editions, 844x390.

## Still open

- The tutorial's KING step points at the same button; its picture now
  has a face in it. Its words were not changed.
- The face is captured once per battle start (one offscreen render, as
  each hand card's portrait is). Not measured on a real low-end tablet.
