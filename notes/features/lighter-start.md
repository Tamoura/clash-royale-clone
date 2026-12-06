# A lighter start download (round 10, track lighter-start)

Round 9 made the first download about 257 KB bigger (the main script went
from 1,336,273 to 1,566,327 bytes). This track wins it back without
changing what children see: the screens a child opens from Home load on
first use (dynamic `import()`), so the first download is what Home and the
first battle need. No battle rule changes: `src/game` and `server` are
untouched, SIM_VERSION and PROTOCOL_VERSION stay 3.

Status: in progress.

## How it works

- `src/app/lazy.ts`: a piece is one module loaded on first use. `now()` is
  the module once in (so a loaded piece opens at once, exactly as before);
  `load()` loads it once, and a failed load is forgotten so the next try
  asks the network again. `warmPieces()` loads every piece quietly, one at
  a time in idle time, never under a battle, once Home is up.
- `src/app/pieces.ts`: the list of pieces.
- `src/ui/pieceWait.ts`: `openPiece(piece, use)`. Loaded: runs at once.
  Still loading: taps are held at once, and after 0.3 s a small "Loading…"
  card with the boot splash's moving bar shows. Failed (or still loading
  after 15 s): a kind message, "Oops! This part did not load / Check that
  the internet is on, then try again." with Try again (the big button) and
  Back. It never opens over a screen that took over in the meantime.
- Styles: a piece imports no stylesheet of its own; every style stays in
  the one stylesheet the first screen loads, in the order it always had
  (checked: the built CSS is the same as before apart from the wait card).

## Done so far

- The Champion Studio and Play a friend's lobby.
