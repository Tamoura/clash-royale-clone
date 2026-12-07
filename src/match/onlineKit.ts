/**
 * The friend-game machinery: the session that talks to the game server
 * (src/net/session.ts) and its overlay (src/ui/onlineOverlay.ts). It loads
 * with Play a friend's lobby (src/ui/screens/lobby.ts, which loads on first
 * use, src/app/pieces.ts), the only place a friend game starts, so the
 * start download does without it. Loading it hands it to ./online.ts.
 * Nothing here connects anywhere: a session dials only when the lobby asks,
 * and only with friend games switched on (./online.ts newOnlineSession).
 */
import { OnlineSession } from "../net/session";
import { OnlineOverlay, opponentLeftBanner } from "../ui/onlineOverlay";
import { useOnlineKit } from "./online";

useOnlineKit({ OnlineSession, OnlineOverlay, opponentLeftBanner });
