/**
 * Trophy Trail reward table: a node every 50 trophies up to 3000. Gold ramps
 * from 50 to 400 along the road, every 250 trophies adds bonus gold (it
 * paid gems before gifts: the same number of gems at GEM_GOLD each), and
 * each arena gate pays a big gift (a small gift sits between some gates).
 * Gates are keyed by arena id from ARENAS, so the arena list (arenas.ts)
 * stays the single source of names and thresholds and is never edited for
 * rewards.
 */
import { ARENAS, type ArenaDef } from "./arenas";
import { GEM_GOLD } from "./economy";

/** A gift on the trail: "free" is a small gift, "rare" a big one (internal ids kept from the old chests). */
export type RoadChest = "free" | "rare";

export interface RoadNode {
  /** Trophy threshold that unlocks the node (also its permanent id). */
  at: number;
  /** The gold ramp. */
  gold?: number;
  /** Bonus gold every ROAD_BONUS_EVERY trophies (paid with the ramp's gold; it paid gems before gifts). */
  bonus?: number;
  chest?: RoadChest;
  /** Arena id when this node is that arena's gate. */
  gate?: string;
}

export const ROAD_STEP = 50;
export const ROAD_MAX = 3000;
const GOLD_FIRST = 50;
const GOLD_LAST = 400;
/** Every this many trophies a node pays bonus gold (it paid gems before gifts). */
export const ROAD_BONUS_EVERY = 250;

/** The bonus at a ROAD_BONUS_EVERY node: the gems it used to pay (5, 10, 15) at GEM_GOLD each. */
export function roadBonusGold(at: number): number {
  return at % ROAD_BONUS_EVERY === 0 ? 5 * (1 + Math.floor(at / 1000)) * GEM_GOLD : 0;
}

/** Arena id -> the trophy count that opens it (Practice Meadow excluded). */
export const ROAD_GATES: Readonly<Record<string, number>> = Object.fromEntries(
  ARENAS.filter((a) => a.trophies > 0).map((a) => [a.id, a.trophies]),
);

const gateAt = new Map<number, string>(ARENAS.filter((a) => a.trophies > 0).map((a) => [a.trophies, a.id]));

/** Free chests sprinkled between gates: the very first node, then every 300. */
function freeChestAt(at: number): boolean {
  return at === ROAD_STEP || at % 300 === 150;
}

function buildRoad(): RoadNode[] {
  const count = ROAD_MAX / ROAD_STEP;
  const out: RoadNode[] = [];
  for (let i = 0; i < count; i++) {
    const at = (i + 1) * ROAD_STEP;
    const ramp = GOLD_FIRST + ((GOLD_LAST - GOLD_FIRST) * i) / (count - 1);
    const node: RoadNode = { at, gold: Math.round(ramp / 5) * 5 };
    const bonus = roadBonusGold(at);
    if (bonus > 0) node.bonus = bonus;
    const gate = gateAt.get(at);
    if (gate) {
      node.gate = gate;
      node.chest = "rare";
    } else if (freeChestAt(at)) {
      node.chest = "free";
    }
    out.push(node);
  }
  return out;
}

/** All the gold a node pays (its ramp and any bonus). */
export function nodeGold(n: RoadNode): number {
  return (n.gold ?? 0) + (n.bonus ?? 0);
}

/** Every road node, low to high. */
export const ROAD: readonly RoadNode[] = buildRoad();

export function roadNode(at: number): RoadNode | undefined {
  return ROAD.find((n) => n.at === at);
}

/** The arena a node's trophies stand in (a gate node opens its own arena). */
export function arenaOfNode(node: RoadNode): ArenaDef {
  let cur = ARENAS[0];
  for (const a of ARENAS) if (node.at >= a.trophies) cur = a;
  return cur;
}

/** The road split into arena sections, low to high, for the road screen. */
export function roadSections(): { arena: ArenaDef; nodes: RoadNode[] }[] {
  return ARENAS.map((arena) => ({
    arena,
    nodes: ROAD.filter((n) => arenaOfNode(n).id === arena.id),
  })).filter((s) => s.nodes.length > 0);
}
