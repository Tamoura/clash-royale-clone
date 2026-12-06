/**
 * The screens that load on first use (src/app/lazy.ts): each is its own
 * file in the build, out of the first download. Open one with openPiece()
 * or lazyCall() (src/ui/pieceWait.ts). Every piece is listed here, in the
 * order the quiet warm-up loads them once Home is up (the likeliest first).
 *
 * Keep every static import of these modules out of the start: a module
 * that the start imports directly stays in the first download whatever is
 * listed here (src/app/pieces.test.ts builds the game and checks it, and
 * names the import to change). Their light parts (a tile on Home, words a
 * results card says) live in small files the start imports instead. A
 * piece's stylesheet stays in the one stylesheet the first screen loads,
 * in the order it always had (also checked there).
 */
import { piece } from "./lazy";

/** A card's info sheet with Upgrade (src/ui/screens/cardInfo.ts); the tiles' numbers are ../ui/screens/cardProgress.ts. */
export const cardInfoPiece = piece("card info", () => import("../ui/screens/cardInfo"));
/** The deck editor, deck codes and a friend's deck link (src/ui/screens/deckPicker.ts); the slot switcher is ../ui/screens/deckSlots.ts. */
export const deckPickerPiece = piece("deck editor", () => import("../ui/screens/deckPicker"));
/** The gift reveal (src/ui/screens/chestReveal.ts): loaded before a gift is opened, so none is opened unseen. */
export const revealPiece = piece("gift reveal", () => import("../ui/screens/chestReveal"));
/** Settings, with the Grown-ups corner, its privacy words and the Problem report (src/ui/screens/settings.ts). */
export const settingsPiece = piece("settings", () => import("../ui/screens/settings"));
/** The Adventure Trail screen (src/ui/screens/adventure.ts); its tile and results card stay in the start. */
export const adventurePiece = piece("adventure", () => import("../ui/screens/adventure"));
/** The Four Banners screen (src/ui/screens/fourBanners.ts); its tile and words are ../ui/screens/fourBannersTile.ts. */
export const bannersPiece = piece("banners", () => import("../ui/screens/fourBanners"));
/** The attack puzzles and challenges screen (src/ui/screens/challenges.ts). */
export const challengesPiece = piece("challenges", () => import("../ui/screens/challenges"));
/** Watch: kept battles and the show-me clips (src/ui/screens/watch.ts); the results card is ../ui/watchAgain.ts. */
export const watchPiece = piece("watch", () => import("../ui/screens/watch"));
/** Family turns (src/ui/screens/family.ts); its hooks and results card are wired from ../ui/familyWire.ts. */
export const familyPiece = piece("family", () => import("../ui/screens/family"));
/** The Trophy Trail road (src/ui/screens/road.ts); its Trail card is ../ui/screens/roadTile.ts. */
export const roadPiece = piece("trophy trail", () => import("../ui/screens/road"));
/** Party modes (src/ui/screens/partyModes.ts); the Trail tile's NEW is ../ui/screens/partyTile.ts. */
export const partyPiece = piece("party modes", () => import("../ui/screens/partyModes"));
/** Draft: pick a deck card by card (src/ui/screens/draft.ts). */
export const draftPiece = piece("draft", () => import("../ui/screens/draft"));
/** Copy my save code, Load a save and Undo (src/ui/screens/saveSheet.ts); its words are ../ui/screens/saveWords.ts. */
export const savesPiece = piece("saves", () => import("../ui/screens/saveSheet"));
/** Keep your game safe: the home-screen tip and the installed-app hint (src/ui/screens/keepSafeSheet.ts). */
export const keepSafePiece = piece("keep safe", () => import("../ui/screens/keepSafeSheet"));
/** The Champion Studio (src/ui/screens/studio.ts). */
export const studioPiece = piece("studio", () => import("../ui/screens/studio"));
/** Play a friend's lobby, with the friend-game machinery (src/ui/screens/lobby.ts, ../match/onlineKit.ts). */
export const lobbyPiece = piece("lobby", () => import("../ui/screens/lobby"));
/**
 * The guided battle and Teach a grown-up (src/ui/tutorialOverlay.ts). A
 * first-time player's boot starts loading it at once, and the boot splash
 * stays up until it is in (main.ts), so the first battle starts as before.
 */
export const tutorialPiece = piece("tutorial", () => import("../ui/tutorialOverlay"));
