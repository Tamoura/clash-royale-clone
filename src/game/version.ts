/**
 * Version of the simulation's rules: what a match computes from its decks,
 * seeds and inputs. Bump it whenever sim output changes on purpose (the
 * golden fixture in golden.test.ts records it and must be re-captured), and
 * bump PROTOCOL_VERSION (net/protocol.ts) with it, so pages running
 * different sims never meet online, plus the replay tape version in main.ts.
 *
 * v3: death blasts settle to a fixed point, spawned units take the
 * spawner's level, the rebalance, one-minute triple-elixir overtime,
 * princess towers at 100, and the Stone Golem, Digger and Comet.
 *
 * v4 (round 11, S44): the one rules update. Every battle change of the
 * round goes into it, once: the setup options for puzzles and the trail
 * (src/game/setup.ts: buildings standing at the start, a weaker tower,
 * troops that hold a spot, each side's own Sparks), a bot that can lead
 * with its theme cards, and the other round 11 tracks' changes. Friend
 * games: the server welcomes v3 and v4 pages and keeps them apart
 * (src/net/gameVersions.ts). Tapes from v3 read "Older version".
 */
export const SIM_VERSION = 4;
