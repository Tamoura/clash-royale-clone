/**
 * The screens that load on first use (src/app/lazy.ts): each is its own
 * file in the build, out of the first download. Open one with openPiece()
 * (src/ui/pieceWait.ts). Every piece is listed here, in the order the quiet
 * warm-up loads them once Home is up (the likeliest first).
 *
 * Keep every static import of these modules out of the start: a module
 * that the start imports directly stays in the first download whatever is
 * listed here (src/app/pieces.test.ts builds the game and checks it). A
 * piece imports no stylesheet of its own: its styles stay in the one
 * stylesheet the first screen loads, in the order they always had.
 */
import { piece } from "./lazy";

/** The Champion Studio (src/ui/screens/studio.ts). */
export const studioPiece = piece("studio", () => import("../ui/screens/studio"));
/** Play a friend's lobby (src/ui/screens/lobby.ts). */
export const lobbyPiece = piece("lobby", () => import("../ui/screens/lobby"));
