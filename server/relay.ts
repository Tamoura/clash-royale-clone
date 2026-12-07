// Online relay for 1v1 matches, on the LAN (`npm run play`) or the public
// internet behind TLS (see docs/deploy-multiplayer.md). Pure pairing/relay
// logic lives in the tested src/net/rooms.ts and src/net/validate.ts; this
// file is only the socket glue and the hardening around it: origin checks,
// rate limits, a wrong-code limit (server/joinGuard.ts), a per-IP connection
// cap, heartbeats, expiry sweeps, a health endpoint and graceful shutdown.
// Online play is friends-only: rooms are met by code, and the stranger
// queue (Quick match) stays off unless QUICK_MATCH=on (developers only).
// Someone who types a code waits at the door until the player who made the
// room says "Let them in?" yes. It welcomes more than one game version at a
// time (src/net/gameVersions.ts): each version meets only its own, and when
// two would meet, each side is told kindly who needs to update. Players are
// shown as a nickname id and a crest: the relay never receives, stores or
// logs a typed name.
//
// When a built game is next to it (dist/, see STATIC_DIR) it also serves the
// game itself (server/static.ts), so one process at one address is the whole
// online deploy: `npm run build:all && npm start`, Render, the Dockerfile.
//
// Dev:   npm run relay                 (vite-node, relay only)
// Prod:  npm run build:relay && npm run relay:prod   (bundled dist-server/relay.mjs, relay only)
// Both:  npm run build:all && npm start               (game + relay on $PORT)
import { createServer, type IncomingMessage } from "node:http";
import { randomBytes, randomInt } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { RoomHub, type Outbound } from "../src/net/rooms";
import { makeCodeGen } from "../src/net/codewords";
import { originAllowed, relayOriginPolicy } from "../src/net/origins";
import { PROTOCOL_VERSION, type ErrorReason, type ServerMsg } from "../src/net/protocol";
import { MAX_MESSAGE_BYTES, isParseError, parseRelayMsg, versionSets, type VersionSets } from "../src/net/validate";
import { GAME_VERSIONS } from "../src/net/gameVersions";
import { JoinGuard, addressKeys } from "./joinGuard";
import { openStaticSite } from "./static";

const env = process.env;
const PORT = Number(env.PORT ?? env.RELAY_PORT ?? 3110);
const MAX_CONN_PER_IP = Number(env.MAX_CONN_PER_IP ?? 8);
/**
 * Where the client IP comes from behind a proxy. "1": the right-most
 * X-Forwarded-For entry (the one our proxy appended; anything left of it was
 * sent by the client and can be forged). Any other value names a header the
 * edge proxy sets itself, e.g. "fly-client-ip", "cf-connecting-ip" or
 * "true-client-ip". Unset or "0": the socket address.
 *
 * On Render (RENDER_EXTERNAL_URL is set) the default is "true-client-ip".
 * Render's edge has been observed to overwrite that header with the real
 * client address (Render does not document it), while X-Forwarded-For keeps
 * whatever the client sent and ends in Render's own internal proxy, so "1"
 * would lump every player under one address. If the header ever goes
 * missing, clientIp() falls back to the socket address: every player then
 * shares one budget (see "Check the per-player limits" in the deploy guide).
 */
const TRUST_PROXY = (env.TRUST_PROXY ?? (env.RENDER_EXTERNAL_URL ? "true-client-ip" : "")).trim().toLowerCase();
/**
 * The built game to serve next to the relay. Unset: the dist/ folder beside
 * this file's folder (the repo's dist/ for both server/relay.ts and
 * dist-server/relay.mjs), used only when it holds an index.html. "off", or
 * the --relay-only flag (`npm run relay`, `npm run relay:prod`): relay only,
 * even when an old dist/ is lying around.
 */
const RELAY_ONLY = process.argv.slice(2).includes("--relay-only");
const STATIC_DIR = RELAY_ONLY ? "off" : (env.STATIC_DIR ?? "").trim();
/**
 * Quick match pairs strangers, so it is OFF unless QUICK_MATCH is exactly
 * "on" (for developers testing the queue). Banner Lanes is friends-only: the
 * game has no button for it, and a page that asks anyway gets
 * "quick-disabled". Room codes are the only way to meet someone.
 */
const QUICK_MATCH = env.QUICK_MATCH === "on";
/** "debug" adds client IPs and per-message detail; never on by default. */
const LOG_LEVEL = env.LOG_LEVEL === "debug" ? "debug" : "info";

const MSG_RATE = 60; // messages per second, sustained
const MSG_BURST = 90;
const PAIR_LIMIT = 5; // create/join/quick per IP...
const PAIR_WINDOW_MS = 10_000; // ...per 10 seconds
const MAX_INVALID = 5;
const HEARTBEAT_MS = 15_000;
/**
 * Expiry sweep. Short, because it also ends a dropped seat's resume grace:
 * the friend left behind should hear "your friend left" within a few
 * seconds of the grace countdown reaching zero, not half a minute later.
 */
const SWEEP_MS = 5_000;
const MAX_BUFFERED = 1 << 20; // a client this far behind is cut off
const WS_PATHS = new Set(["/", "/ws"]);

type Level = "debug" | "info" | "warn" | "error";

/**
 * One-line JSON logs. IPs only ever appear at debug level. Nothing a player
 * chose to be called is ever logged: messages carry a nickname id at most,
 * and no log line includes a loadout.
 */
function log(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  if (level === "debug" && LOG_LEVEL !== "debug") return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

/** Each welcomed game version's lists, as sets (checked once, here). */
const VERSIONS: ReadonlyMap<number, VersionSets> = new Map(
  [...GAME_VERSIONS].map(([v, rules]) => [v, versionSets(rules)] as const),
);
const cryptoRandom = (): number => randomInt(2 ** 47) / 2 ** 47;
const hub = new RoomHub(makeCodeGen(cryptoRandom), {
  now: Date.now,
  rng: cryptoRandom,
  token: () => randomBytes(16).toString("hex"),
  seed: () => randomInt(2 ** 31),
});
const startedAt = Date.now();

interface Conn {
  id: string;
  ws: WebSocket;
  ip: string;
  alive: boolean;
  tokens: number;
  refilledAt: number;
  invalid: number;
  limitedAt: number;
}

const conns = new Map<string, Conn>();
const connsPerIp = new Map<string, number>();
const pairAttempts = new Map<string, number[]>();
/** Wrong room codes per address and per connection (server/joinGuard.ts). */
const joinGuard = new JoinGuard();
let nextId = 1;

function clientIp(req: IncomingMessage): string {
  if (TRUST_PROXY && TRUST_PROXY !== "0") {
    const header = TRUST_PROXY === "1" ? "x-forwarded-for" : TRUST_PROXY;
    const raw = req.headers[header];
    // Repeated headers arrive as an array (or comma-joined); the last value is the proxy's.
    const value = Array.isArray(raw) ? raw.join(",") : raw;
    const ip = value?.split(",").pop()?.trim();
    if (ip) return ip;
  }
  return req.socket.remoteAddress ?? "unknown";
}

function send(conn: Conn, msg: ServerMsg): void {
  const { ws } = conn;
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED) {
    log("warn", "slow-client", { conn: conn.id });
    ws.terminate();
    return;
  }
  ws.send(JSON.stringify(msg));
}

function deliver(actions: Outbound[]): void {
  for (const { to, msg } of actions) {
    const conn = conns.get(to);
    if (conn) send(conn, msg);
    if (msg.t === "start" && msg.role === "host") {
      log("info", "match-start", { conn: to, delay: msg.delay, mode: msg.mode.elixirRate });
    }
  }
}

function sendError(conn: Conn, reason: ErrorReason): void {
  send(conn, { t: "error", reason });
}

/** Token bucket: MSG_RATE per second, bursts up to MSG_BURST. */
function takeToken(conn: Conn, now: number): boolean {
  conn.tokens = Math.min(MSG_BURST, conn.tokens + ((now - conn.refilledAt) / 1000) * MSG_RATE);
  conn.refilledAt = now;
  if (conn.tokens < 1) return false;
  conn.tokens -= 1;
  return true;
}

/** At most PAIR_LIMIT create/join/quick per IP in any PAIR_WINDOW_MS. */
function allowPairing(ip: string, now: number): boolean {
  const recent = (pairAttempts.get(ip) ?? []).filter((t) => now - t < PAIR_WINDOW_MS);
  if (recent.length >= PAIR_LIMIT) {
    pairAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  pairAttempts.set(ip, recent);
  return true;
}

function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  return Buffer.from(data as ArrayBuffer).toString("utf8");
}

function handle(conn: Conn, data: RawData, isBinary: boolean): void {
  const now = Date.now();
  if (!takeToken(conn, now)) {
    if (now - conn.limitedAt > 1000) {
      conn.limitedAt = now;
      sendError(conn, "rate-limited");
      log("info", "rate-limited", { conn: conn.id });
    }
    return;
  }
  const parsed = isBinary ? ({ error: "bad-message" } as const) : parseRelayMsg(rawText(data), VERSIONS);
  if (isParseError(parsed)) {
    conn.invalid++;
    sendError(conn, parsed.error);
    log("debug", "invalid", { conn: conn.id, reason: parsed.error, count: conn.invalid });
    if (conn.invalid >= MAX_INVALID) {
      log("info", "closed-invalid", { conn: conn.id });
      conn.ws.close(1008, "too many invalid messages");
    }
    return;
  }
  const msg = parsed;
  const id = conn.id;
  if ((msg.t === "create" || msg.t === "join" || msg.t === "quick") && !allowPairing(conn.ip, now)) {
    sendError(conn, "rate-limited");
    log("info", "pairing-limited", { conn: id });
    return;
  }
  switch (msg.t) {
    case "create":
      log("info", "create", { conn: id, v: msg.v ?? 1 });
      deliver(hub.create(id, msg.deck, msg.mode, { loadout: msg.loadout, v: msg.v }));
      break;
    case "join": {
      // Too many wrong codes from this address (an IPv6 address also counts
      // toward its /56 and /48) or socket: refuse every join for a while, the
      // right code included, so guessing learns nothing.
      const keys = [...addressKeys(conn.ip), `conn:${id}`];
      if (joinGuard.blocked(keys, now)) {
        sendError(conn, "rate-limited");
        log("info", "join-limited", { conn: id });
        break;
      }
      log("info", "join", { conn: id, v: msg.v ?? 1 });
      const out = hub.join(id, msg.code, msg.deck, { loadout: msg.loadout, v: msg.v });
      const missed = out.some((o) => o.to === id && o.msg.t === "error" && o.msg.reason === "no-such-room");
      if (missed && joinGuard.miss(keys, now)) log("info", "join-blocked", { conn: id });
      deliver(out);
      break;
    }
    case "quick":
      if (!QUICK_MATCH) {
        sendError(conn, "quick-disabled");
        break;
      }
      log("info", "quick", { conn: id });
      deliver(hub.quick(id, msg.deck, msg.mode, { loadout: msg.loadout, v: msg.v }));
      break;
    case "cancel":
      deliver(hub.cancel(id));
      break;
    case "let-in": {
      log("info", "let-in", { conn: id, yes: msg.yes });
      const out = hub.letIn(id, msg.id, msg.yes);
      // "Not now" counts like a wrong code for the address that knocked, so
      // the same home cannot keep asking a host who said no.
      for (const o of out) {
        if (o.msg.t !== "error" || o.msg.reason !== "not-now") continue;
        const knocker = conns.get(o.to);
        if (knocker && joinGuard.miss([...addressKeys(knocker.ip), `conn:${knocker.id}`], now)) {
          log("info", "join-blocked", { conn: knocker.id });
        }
      }
      deliver(out);
      break;
    }
    case "frame":
      deliver(hub.relayFrame(id, msg.frame));
      break;
    case "sync":
      deliver(hub.relaySync(id, msg.tick, msg.checksum));
      break;
    case "ping":
      deliver(hub.ping(id, msg.at, msg.rtt));
      break;
    case "rematch":
      log("info", "rematch", { conn: id });
      // The other seat hears about it too (peer-rematch), so its result
      // screen can offer the rematch.
      deliver(hub.requestRematch(id));
      break;
    case "leave":
      log("info", "leave", { conn: id });
      deliver(hub.leave(id));
      break;
    case "resume":
      log("info", "resume", { conn: id });
      deliver(hub.resume(id, msg.code, msg.token, msg.haveTick));
      break;
    case "pause":
      deliver(hub.pause(id, msg.paused));
      break;
  }
}

const site =
  STATIC_DIR.toLowerCase() === "off"
    ? null
    : openStaticSite(STATIC_DIR ? resolve(STATIC_DIR) : fileURLToPath(new URL("../dist", import.meta.url)), (err) =>
        log("error", "static", { err: String(err) }),
      );
if (!site && STATIC_DIR && STATIC_DIR.toLowerCase() !== "off") {
  log("warn", "static-missing", { dir: STATIC_DIR, hint: "no index.html there; run npm run build:all" });
}

/**
 * Page origins allowed to connect (src/net/origins.ts): the ALLOWED_ORIGINS
 * comma list ("*" allows any), the service's own public URL on Render
 * (RENDER_EXTERNAL_URL), and always a page from this server's own host.
 * Left unset, it allows every site only on a relay-only server outside
 * NODE_ENV=production; a server that hands out the game takes its own pages.
 */
const ORIGINS = relayOriginPolicy(
  { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, NODE_ENV: env.NODE_ENV, RENDER_EXTERNAL_URL: env.RENDER_EXTERNAL_URL },
  site !== null,
);

/** The request path, parsed so "//x" stays a path (not a host). */
function requestUrl(req: IncomingMessage): URL {
  const raw = req.url ?? "/";
  return new URL(raw.startsWith("/") ? `http://relay${raw}` : `http://relay/${raw}`);
}

const server = createServer((req, res) => {
  const url = requestUrl(req);
  const path = url.pathname;
  if (site && path !== "/healthz" && path !== "/ws") {
    void site.serve(req, res, url);
    return;
  }
  if (req.method === "GET" && path === "/healthz") {
    const { rooms, queue } = hub.stats();
    const body = {
      ok: true,
      v: PROTOCOL_VERSION,
      versions: [...VERSIONS.keys()],
      rooms,
      conns: conns.size,
      queue,
      uptime: Math.round((Date.now() - startedAt) / 1000),
    };
    res.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    });
    res.end(JSON.stringify(body));
    return;
  }
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found\n");
});

const wss = new WebSocketServer({
  server,
  maxPayload: MAX_MESSAGE_BYTES,
  verifyClient: (info, done) => {
    const path = new URL(info.req.url ?? "/", "http://relay").pathname;
    if (!WS_PATHS.has(path)) return done(false, 404, "Not Found");
    const { host, "x-forwarded-host": forwardedHost } = info.req.headers;
    if (!originAllowed(info.origin, [host, forwardedHost], ORIGINS)) {
      log("info", "refused", { reason: "origin", origin: info.origin || null });
      return done(false, 403, "Origin not allowed");
    }
    const ip = clientIp(info.req);
    if ((connsPerIp.get(ip) ?? 0) >= MAX_CONN_PER_IP) {
      log("info", "refused", { reason: "conn-cap" });
      log("debug", "refused-ip", { ip });
      return done(false, 429, "Too Many Connections");
    }
    done(true);
  },
});

wss.on("connection", (ws, req) => {
  const ip = clientIp(req);
  const conn: Conn = {
    id: `c${nextId++}`,
    ws,
    ip,
    alive: true,
    tokens: MSG_BURST,
    refilledAt: Date.now(),
    invalid: 0,
    limitedAt: 0,
  };
  conns.set(conn.id, conn);
  connsPerIp.set(ip, (connsPerIp.get(ip) ?? 0) + 1);
  log("info", "connect", { conn: conn.id, conns: conns.size });
  log("debug", "connect-ip", { conn: conn.id, ip });

  ws.on("pong", () => {
    conn.alive = true;
  });
  ws.on("message", (data, isBinary) => {
    try {
      handle(conn, data, isBinary);
    } catch (err) {
      log("error", "handler", { conn: conn.id, err: String(err) });
    }
  });
  ws.on("error", (err) => {
    log("debug", "socket-error", { conn: conn.id, err: String(err) });
  });
  ws.on("close", () => {
    try {
      deliver(hub.drop(conn.id));
    } catch (err) {
      log("error", "drop", { conn: conn.id, err: String(err) });
    }
    conns.delete(conn.id);
    const left = (connsPerIp.get(ip) ?? 1) - 1;
    if (left > 0) connsPerIp.set(ip, left);
    else connsPerIp.delete(ip);
    log("info", "disconnect", { conn: conn.id, conns: conns.size });
  });
});

// Heartbeat: a socket that missed the previous ping is dead (phone slept,
// network vanished); terminating it lets the hub start the resume grace.
const heartbeat = setInterval(() => {
  for (const conn of conns.values()) {
    if (!conn.alive) {
      conn.ws.terminate();
      continue;
    }
    conn.alive = false;
    conn.ws.ping();
  }
}, HEARTBEAT_MS);

const sweeper = setInterval(() => {
  try {
    deliver(hub.sweep(Date.now()));
    const now = Date.now();
    for (const [ip, times] of pairAttempts) {
      if (times.every((t) => now - t >= PAIR_WINDOW_MS)) pairAttempts.delete(ip);
    }
    joinGuard.sweep(now);
  } catch (err) {
    log("error", "sweep", { err: String(err) });
  }
}, SWEEP_MS);

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  log("info", "shutdown", { signal, conns: conns.size });
  clearInterval(heartbeat);
  clearInterval(sweeper);
  for (const conn of conns.values()) {
    sendError(conn, "server-restart");
    conn.ws.close(1012, "server restart");
  }
  wss.close();
  server.close();
  // Give the close frames a moment to flush, then go.
  setTimeout(() => process.exit(0), 300);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// The WebSocketServer re-emits the HTTP server's errors (e.g. port in use).
wss.on("error", (err) => {
  log("error", "server", { err: String(err) });
  process.exit(1);
});

server.listen(PORT, () => {
  log("info", "listening", {
    port: PORT,
    v: PROTOCOL_VERSION,
    versions: [...VERSIONS.keys()],
    origins: ORIGINS.any ? ["*"] : [...ORIGINS.allowed, "(same host)"],
    quickMatch: QUICK_MATCH,
    trustProxy: TRUST_PROXY || "off",
    static: site?.root ?? "off",
  });
});
