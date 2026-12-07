import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  RIVER_Y,
  canDeployTroopAt,
  inArena,
  inRiver,
  onBridge,
  towerSpots,
  type OpenLanes,
  type Side,
  type TowerKind,
} from "./arena";
import {
  CARDS,
  DEFAULT_DECK,
  SPEED_TILES_PER_SEC,
  getCard,
  type BuildingCard,
  type CardId,
  type TroopCard,
} from "./cards";
import { createElixir, trySpend, type ElixirState } from "./elixir";
import { TOWER_TROOPS, type TowerTroopId } from "./towers";
import type { AbilityId } from "./abilities";
import { createHand, playCard, type HandState } from "./hand";

export type EntityKind = "troop" | "building" | "princess-tower" | "king-tower";

/** Seconds a freshly deployed troop or building stands frozen. */
export const DEPLOY_DELAY = 1;

/** Spawners summon their first wave quickly, then every spawnInterval. */
export const FIRST_SPAWN_DELAY = 1;

export interface Entity {
  id: number;
  side: Side;
  kind: EntityKind;
  /** Which card spawned this entity (null for towers). */
  cardId: CardId | null;
  /**
   * The card this unit counts as for levels and damage credit: its own card,
   * or the spawner that summoned it (a Witch's skeletons are the Witch's).
   */
  sourceCardId: CardId | null;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  /** Seconds between attacks. */
  hitSpeed: number;
  attackRange: number;
  sightRange: number;
  /** Tiles per second; 0 for towers. */
  speed: number;
  targetsBuildingsOnly: boolean;
  /** Can this entity hit flying targets? */
  targetsAir: boolean;
  /** Flying entities path straight and are immune to ground-only attackers. */
  flying: boolean;
  /** Ground unit that leaps the river instead of detouring to a bridge. */
  jumpsRiver: boolean;
  /** Area damage around the struck target; 0 = single target. */
  splashRadius: number;
  /** Tiles of approach needed to charge; 0 = no charge mechanic. */
  chargeDistance: number;
  /** Distance walked toward the current target since the last hit. */
  chargeProgress: number;
  /** Projectile pierces every enemy along its flight line (false = single hit). */
  pierce: boolean;
  /** Tiles this entity hops backward (away from its target) after firing. */
  recoil: number;
  /** Seconds this entity's hits stun the target (0 = none). */
  stunOnHit: number;
  /** Seconds this entity's hits slow the target (0 = none). */
  slowOnHit: number;
  /** Number of enemies a single attack strikes at once (1 = normal). */
  chainCount: number;
  /** Multiplier on splash damage to non-primary targets (1 = full). */
  splashDamageFactor: number;
  /** Tiles within which this unit leaps onto a far target (0 = no jump). */
  jumpRange: number;
  /** Seconds until this unit can leap again. */
  jumpCooldown: number;
  /** Seconds of post-deployment freeze remaining. */
  deployTimer: number;
  /** Seconds of stun remaining (no moving or attacking). */
  stunTimer: number;
  /** Seconds of slow remaining (half move + attack speed). */
  slowTimer: number;
  /** HP lost per second (deployable buildings decay; 0 otherwise). */
  decayPerSec: number;
  /** Damage dealt to nearby enemies on death (0 = none). */
  deathDamage: number;
  /** Radius of the death blast in tiles. */
  deathRadius: number;
  /** Card whose units this entity periodically summons (null = none). */
  spawnUnitId: CardId | null;
  /** Card whose single units burst out where this entity dies (null = none). */
  deathSpawnId: CardId | null;
  /** How many units of deathSpawnId burst out (0 = none). */
  deathSpawnCount: number;
  /** Multiplier on this entity's hits against crown towers (1 = full). */
  towerDamageFactor: number;
  /** Multiplier on this entity's hits against flyers (absent = 1; above 1 an air hunter, sim v4). */
  airDamageFactor?: number;
  /**
   * Seconds left tunnelling underground (a Digger on its way): while above
   * 0 the unit only counts down and nothing can see, hit, heal, push or
   * pull it. Then the normal deploy pop-up runs.
   */
  burrowTimer: number;
  /** The whole tunnel's length in seconds (the renderer's progress bar). */
  burrowTotal: number;
  /** Seconds between summons. */
  spawnInterval: number;
  /** Seconds until the next summon (unused when spawnUnitId is null). */
  spawnTimer: number;
  /** Seconds per 1 elixir generated for the owner (0 = none). */
  elixirInterval: number;
  /** Seconds until the next elixir payout. */
  elixirTimer: number;
  radius: number;
  /** Seconds until the next attack is ready. */
  cooldown: number;
  targetId: number | null;
  /** King towers start inactive and wake when damaged or a princess falls. */
  active: boolean;
  /** Defender stationed on a princess tower (null elsewhere). */
  towerTroop?: TowerTroopId | null;
  /**
   * A guard's post (src/game/setup.ts): the troop holds this spot instead of
   * marching. It fights enemies that come within its sight of the post and
   * walks back to it when none are left. Absent for every other troop.
   */
  holdAt?: { x: number; y: number };
  /**
   * Played by the side's second player (team play, S44: src/game/team.ts).
   * An Elixir Collector pays that player. Absent for seat 0 and towers.
   */
  seat?: 1;
  /** Magazine: shots left / capacity (undefined or 0 capacity = unlimited). */
  ammo?: number;
  ammoMax?: number;
  /** Seconds per reloaded shot, and the countdown to the next one. */
  reloadSeconds?: number;
  reloadTimer?: number;
}

/** Running battle statistics shown on the result screen. */
export interface SideStats {
  damageDealt: number;
  elixirSpent: number;
  /** Elixir wasted sitting at a full bar — the honest "why they outspent you". */
  elixirLeaked: number;
  /** Extra elixir harvested from Elixir Collectors. */
  elixirCollected: number;
  /** Damage credited to each card this side played (report screen). */
  damageByCard: Partial<Record<CardId, number>>;
}

/** Card upgrade levels (absent = level 1). */
export type CardLevels = Partial<Record<CardId, number>>;

/**
 * Who plays a side's cards: seat 0, the side's own player, and seat 1, a
 * second player on the same side (team play, S44: src/game/team.ts). A
 * side without a teammate has only seat 0.
 */
export type Seat = 0 | 1;

/** One player's own hand and Sparks: what a seat plays its cards from. */
export interface SeatState {
  elixir: ElixirState;
  hand: HandState;
  /** This seat's Sparks spent and leaked (a side's seat 0 also keeps the side's damage). */
  stats: SideStats;
  levels: CardLevels;
  /** Last non-Mirror card this seat played — what a Mirror would copy. */
  lastPlayed: CardId | null;
  /**
   * This seat's own Sparks pace, times the battle's (src/game/setup.ts: a
   * head start, or "they start with less"). Absent = 1, the same pace as
   * the other side.
   */
  sparksRate?: number;
}

/** A side: its seat 0 player's hand and Sparks, its crowns and its King's power. */
export interface SideState extends SeatState {
  crowns: number;
  /** King's Ability chosen for this match (null = none) and its meter 0..1. */
  ability: AbilityId | null;
  abilityCharge: number;
  /**
   * The second player on this side (team play, S44: src/game/team.ts), with
   * their own hand and Sparks. The side's towers, crowns and King's power
   * are shared. Absent in every other battle.
   */
  mate?: SeatState;
}

export interface SpellEffect {
  cardId: CardId;
  x: number;
  y: number;
  radius: number;
  /** Seconds left to display. */
  ttl: number;
}

/** A ranged shot in flight; damage lands on arrival. */
export interface Projectile {
  id: number;
  side: Side;
  /** Tower defender that fired it (styles the shot); null for units. */
  towerTroop?: TowerTroopId | null;
  /** Card of the shooter (null for towers). */
  cardId: CardId | null;
  /** Card its damage is credited to (the shooter's sourceCardId). */
  sourceCardId: CardId | null;
  /** Shooter kind, for projectile styling. */
  sourceKind: EntityKind;
  /** Launch point (for arc rendering). */
  sx: number;
  sy: number;
  x: number;
  y: number;
  targetId: number;
  /** Tiles per second. */
  speed: number;
  damage: number;
  splashRadius: number;
  /** Whether the splash may hit flyers. */
  targetsAir: boolean;
  /** Pierces straight through every enemy in its path instead of homing. */
  pierce: boolean;
  /** Unit travel direction (pierce only); normalized. */
  dirX: number;
  dirY: number;
  /** Tiles of flight remaining before the pierce shot expires. */
  range: number;
  /** Ids of entities a pierce shot has already damaged (hit each once). */
  hitIds: number[];
  /** Seconds the impact stuns (0 = none) — the Electro Wizard zap. */
  stunOnHit: number;
  /** Seconds the impact slows (0 = none) — the Ice Wizard chill. */
  slowOnHit: number;
  /** Multiplier on splash damage to non-primary targets (1 = full). */
  splashDamageFactor: number;
  /** The shooter's multiplier on damage to crown towers (1 = full). */
  towerDamageFactor: number;
  /** The shooter's multiplier on damage to flyers (absent = 1, sim v4). */
  airDamageFactor?: number;
}

/** A cast spell still on its way down (the Comet); lands when ttl runs out. */
export interface PendingSpell {
  side: Side;
  cardId: CardId;
  x: number;
  y: number;
  /** Seconds until it lands. */
  ttl: number;
  /** Damage at landing, level-scaled when cast. */
  damage: number;
  radius: number;
  knockback: number;
}

/** A lingering area that boosts one side's troops (Rage). */
export interface BuffZone {
  side: Side;
  x: number;
  y: number;
  radius: number;
  /** Seconds of boost remaining. */
  ttl: number;
}

export interface BattleResult {
  winner: Side | "draw";
  playerCrowns: number;
  enemyCrowns: number;
}

/**
 * Gameplay moments recorded during deploys and ticks. The render/audio
 * layer drains this list each frame to trigger sounds and effects.
 */
export type BattleEvent =
  /** `seat` 1: a teammate's play (team play, S44); render only. */
  | { type: "deploy"; side: Side; cardId: CardId; x: number; y: number; seat?: 1 }
  | { type: "spell"; side: Side; cardId: CardId; x: number; y: number; seat?: 1 }
  | {
      type: "attack";
      kind: EntityKind;
      cardId: CardId | null;
      ranged: boolean;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
    }
  | {
      type: "death";
      kind: EntityKind;
      cardId: CardId | null;
      side: Side;
      x: number;
      y: number;
    }
  | { type: "crown"; winner: Side }
  | { type: "king-wake"; side: Side }
  | { type: "ability"; side: Side; ability: AbilityId; x: number; y: number }
  /** A burrowing troop (the Digger) breaks the surface. Render-only. */
  | { type: "emerge"; side: Side; cardId: CardId; x: number; y: number }
  /** A delayed spell (the Comet) hits the ground. Render-only. */
  | { type: "spell-land"; side: Side; cardId: CardId; x: number; y: number }
  /** A side raised its one lane shield (src/game/shield.ts); x, y: the middle of the wall. */
  | { type: "shield"; side: Side; lane: "left" | "right"; x: number; y: number }
  | { type: "finish"; winner: Side | "draw" };

export interface BattleState {
  entities: Entity[];
  player: SideState;
  enemy: SideState;
  /** Elapsed battle time in seconds. */
  time: number;
  overtime: boolean;
  result: BattleResult | null;
  effects: SpellEffect[];
  projectiles: Projectile[];
  buffZones: BuffZone[];
  /** Delayed spells in flight, in cast order. */
  pendingSpells: PendingSpell[];
  events: BattleEvent[];
  nextEntityId: number;
  /** Flat elixir-rate multiplier for game modes (1 = normal, 3 = triple, 7 = mega). */
  elixirRate: number;
  /**
   * How fast Sparks come in the last regular minute (src/game/setup.ts
   * rules): 3 in the Big Finish party twist. Absent = 2, the usual double.
   */
  finalMinuteRate?: 2 | 3;
  /**
   * Each side's one lane shield (src/game/shield.ts), when this battle has
   * them (Rookie battles). Absent = no lane shields at all.
   */
  shields?: { player: LaneShield; enemy: LaneShield };
}

/** One side's lane shield (src/game/shield.ts): used once, then gone. */
export interface LaneShield {
  /** The lane it stands in, or null before it is raised. */
  lane: "left" | "right" | null;
  /** Seconds it still stands (0 before it is raised and after it is down). */
  left: number;
}

interface TowerStats {
  hp: number;
  damage: number;
  hitSpeed: number;
  range: number;
  radius: number;
}

/**
 * Tower durability is proportioned against the troop roster the way CR
 * proportions its towers against tournament-standard cards: a princess
 * tower outlasts ~1.8 knights of HP, the king close to 3. (The old
 * 1400/2600 values melted in seconds against 3000+ HP win conditions.)
 */
const TOWER_STATS: Record<TowerKind, TowerStats> = {
  // Princess damage 120 to 100 (sim v3): level-1 matches ended in crowns
  // too rarely; the tower troops in towers.ts scale by the same 100/120.
  princess: { hp: 2534, damage: 100, hitSpeed: 0.8, range: 7.5, radius: 1.0 },
  king: { hp: 4008, damage: 130, hitSpeed: 1.0, range: 7.0, radius: 1.3 },
};

/** A crown tower's full health: a princess (side) tower's, or the King's. */
export function towerFullHp(kind: TowerKind): number {
  return TOWER_STATS[kind].hp;
}

/** Spells hit crown towers for a fraction of their listed damage. */
export const TOWER_SPELL_DAMAGE_FACTOR = 0.4;

function makeTower(
  state: BattleState,
  side: Side,
  kind: TowerKind,
  x: number,
  y: number,
  troop: TowerTroopId = "princess",
): Entity {
  const s = TOWER_STATS[kind];
  // The chosen defender rewrites HOW a princess tower fights; HP is the
  // tower's own. Kings always keep the King.
  const t = kind === "princess" ? TOWER_TROOPS[troop] : null;
  return {
    id: state.nextEntityId++,
    side,
    kind: kind === "king" ? "king-tower" : "princess-tower",
    cardId: null,
    sourceCardId: null,
    x,
    y,
    hp: s.hp,
    maxHp: s.hp,
    damage: t ? t.damage : s.damage,
    hitSpeed: t ? t.hitSpeed : s.hitSpeed,
    attackRange: t ? t.range : s.range,
    sightRange: t ? t.range : s.range,
    speed: 0,
    targetsBuildingsOnly: false,
    targetsAir: true,
    flying: false,
    jumpsRiver: false,
    splashRadius: t ? t.splashRadius : 0,
    chargeDistance: 0,
    chargeProgress: 0,
    pierce: false,
    recoil: 0,
    stunOnHit: 0,
    slowOnHit: 0,
    chainCount: 1,
    splashDamageFactor: 1,
    jumpRange: 0,
    jumpCooldown: 0,
    deployTimer: 0,
    stunTimer: 0,
    slowTimer: 0,
    decayPerSec: 0,
    deathDamage: 0,
    deathRadius: 0,
    spawnUnitId: null,
    deathSpawnId: null,
    deathSpawnCount: 0,
    towerDamageFactor: 1,
    burrowTimer: 0,
    burrowTotal: 0,
    spawnInterval: 0,
    spawnTimer: 0,
    elixirInterval: 0,
    elixirTimer: 0,
    radius: s.radius,
    cooldown: 0,
    targetId: null,
    active: kind !== "king",
    towerTroop: t ? troop : null,
    ammo: t?.ammoMax ?? 0,
    ammoMax: t?.ammoMax ?? 0,
    reloadSeconds: t?.reloadSeconds ?? 0,
    reloadTimer: t?.reloadSeconds ?? 0,
  };
}

/** A legal battle deck: exactly 8 unique, known cards. */
export function isValidDeck(cards: CardId[]): boolean {
  return (
    cards.length === 8 &&
    new Set(cards).size === 8 &&
    cards.every((id) => CARDS[id] !== undefined)
  );
}

/** Stat multiplier for a side playing cardId: +10% per level. */
export function levelMultiplier(levels: CardLevels, cardId: CardId): number {
  return 1 + 0.1 * ((levels[cardId] ?? 1) - 1);
}

export function createBattle(
  playerDeck: CardId[] = DEFAULT_DECK,
  enemyDeck: CardId[] = DEFAULT_DECK,
  levels: { player?: CardLevels; enemy?: CardLevels } = {},
  elixirRate = 1,
  towers: { player?: TowerTroopId; enemy?: TowerTroopId } = {},
  abilities: { player?: AbilityId | null; enemy?: AbilityId | null } = {},
): BattleState {
  const state: BattleState = {
    entities: [],
    player: {
      elixir: createElixir(),
      hand: createHand(playerDeck),
      crowns: 0,
      stats: { damageDealt: 0, elixirSpent: 0, elixirLeaked: 0, elixirCollected: 0, damageByCard: {} },
      levels: levels.player ?? {},
      lastPlayed: null,
      ability: abilities.player ?? null,
      abilityCharge: 0,
    },
    enemy: {
      elixir: createElixir(),
      hand: createHand(enemyDeck),
      crowns: 0,
      stats: { damageDealt: 0, elixirSpent: 0, elixirLeaked: 0, elixirCollected: 0, damageByCard: {} },
      levels: levels.enemy ?? {},
      lastPlayed: null,
      ability: abilities.enemy ?? null,
      abilityCharge: 0,
    },
    time: 0,
    overtime: false,
    result: null,
    effects: [],
    projectiles: [],
    buffZones: [],
    pendingSpells: [],
    events: [],
    nextEntityId: 1,
    elixirRate,
  };
  for (const side of ["player", "enemy"] as const) {
    for (const spot of towerSpots(side)) {
      state.entities.push(
        makeTower(state, side, spot.kind, spot.x, spot.y, towers[side] ?? "princess"),
      );
    }
  }
  return state;
}

export function sideState(state: BattleState, side: Side): SideState {
  return side === "player" ? state.player : state.enemy;
}

/**
 * The hand and Sparks a seat plays from: seat 0 is the side itself, seat 1
 * its teammate (team play, S44). Null for seat 1 on a side with no teammate.
 */
export function seatState(state: BattleState, side: Side, seat: Seat = 0): SeatState | null {
  const s = sideState(state, side);
  return seat === 0 ? s : (s.mate ?? null);
}

export function isBuilding(e: Entity): boolean {
  return e.kind !== "troop";
}

export function isCrownTower(e: Entity): boolean {
  return e.kind === "princess-tower" || e.kind === "king-tower";
}

/** Still tunnelling: out of reach of every attack, spell, heal and shove. */
export function isBurrowed(e: Entity): boolean {
  return e.burrowTimer > 0;
}

/** Most seconds a tunnel takes, however far the spot (tiles / 8 per second). */
export const MAX_BURROW_SECONDS = 3.3;
/** Tiles a burrowing troop tunnels per second. */
export const BURROW_TILES_PER_SEC = 8;

/**
 * Seconds a burrowing troop spends underground on its way from its own
 * King to (x, y): straight-line distance at 8 tiles/s, capped at 3.3 s.
 */
export function burrowSeconds(state: BattleState, side: Side, x: number, y: number): number {
  const king =
    state.entities.find((e) => e.side === side && e.kind === "king-tower") ??
    towerSpots(side).find((t) => t.kind === "king")!;
  return Math.min(MAX_BURROW_SECONDS, distance(king, { x, y }) / BURROW_TILES_PER_SEC);
}

/** Clearance (tiles beyond a body's radius) a dig spot keeps from towers and buildings. */
export const DIG_CLEARANCE = 0.6;

/**
 * Can a deploy-anywhere troop (the Digger) surface at (x, y)? Anywhere on
 * the field except the river water (bridges are fine) and on top of a
 * tower or building, either side's.
 */
export function canDigTo(state: BattleState, x: number, y: number): boolean {
  if (!inArena(x, y)) return false;
  if (inRiver(y) && !onBridge(x)) return false;
  return !state.entities.some(
    (e) => isBuilding(e) && e.hp > 0 && distance(e, { x, y }) < e.radius + DIG_CLEARANCE,
  );
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  // sqrt is IEEE-exact on every engine; hypot is not, and a one-ulp
  // difference would desync lockstep peers (iPhone vs Android).
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Spawn offsets so multi-unit cards don't stack on one point. */
const SPAWN_OFFSETS: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [
    [-0.7, 0],
    [0.7, 0],
  ],
  3: [
    [0, -0.6],
    [-0.7, 0.5],
    [0.7, 0.5],
  ],
};

/**
 * Unit vectors at successive golden-angle turns (i * 2.399963 rad), printed
 * once and written as literals: engines may round cos/sin differently,
 * and spawn positions must be bit-identical across devices.
 */
const GOLDEN_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-0.7373687228988248, 0.6754904636562651],
  [0.08742526701888792, -0.9961710810331106],
  [0.6084394079172122, 0.7936003319639882],
  [-0.9847136453733523, -0.17418104551162786],
  [0.8437546783027774, -0.5367290217998061],
  [-0.25960297378670444, 0.9657154322061441],
  [-0.4609084518190998, -0.8874476880592571],
  [0.9393219267689524, 0.3430369045613937],
  [-0.9243447672458716, 0.3815583196120555],
  [0.42384391431564666, -0.9057352462489194],
  [0.2992862756311372, 0.9541633640099807],
  [-0.8652125920021994, -0.5014051960648551],
  [0.9766751323701531, -0.2147223458556279],
  [-0.5751267980834411, 0.8180642799476632],
  [-0.12851410715479883, -0.9917076808526819],
  [0.7646513642178746, 0.6444441722909311],
  [-0.9991458926375574, 0.04132172824917406],
  [0.708826497469649, -0.7053828722650627],
  [-0.04618708575452655, 0.9989328071044138],
];

/** UNIT_CIRCLE[n]: the n golden-angle directions used to pack n units (n = 1..20). */
export const UNIT_CIRCLE: readonly (readonly [number, number])[][] = Array.from(
  { length: GOLDEN_DIRS.length + 1 },
  (_, n) => GOLDEN_DIRS.slice(0, n),
);

/**
 * Spawn offsets for a multi-unit card. Small counts use the hand-tuned
 * presets; bigger swarms (Bats, Skeleton Army…) pack into an even,
 * deterministic phyllotaxis spiral so they don't all stack on one tile.
 * Counts past the table (none in the game; Crazy caps at 16) reuse its
 * directions on wider rings.
 */
function spawnOffsets(count: number): Array<[number, number]> {
  const preset = SPAWN_OFFSETS[count];
  if (preset) return preset;
  const dirs = UNIT_CIRCLE[UNIT_CIRCLE.length - 1];
  const out: Array<[number, number]> = [];
  const spacing = 0.42;
  for (let i = 0; i < count; i++) {
    const r = spacing * Math.sqrt(i);
    const [c, s] = dirs[i % dirs.length];
    out.push([c * r, s * r]);
  }
  return out;
}

/**
 * Spawn the units of a troop card directly, bypassing hand/elixir/zone
 * checks. Used by deployCard, spawners and tests. `sourceId` is the card
 * that summoned them (a Witch, a Tombstone, the Skeleton Barrel): the units
 * take that card's level and credit their damage to it.
 */
export function spawnUnits(
  state: BattleState,
  side: Side,
  cardId: CardId,
  x: number,
  y: number,
  sourceId?: CardId,
): Entity[] {
  const card = getCard(cardId);
  if (card.kind !== "troop") throw new Error(`${cardId} is not a troop card`);
  return spawnTroops(state, side, card, x, y, sourceId);
}

function spawnTroops(
  state: BattleState,
  side: Side,
  card: TroopCard,
  x: number,
  y: number,
  sourceId: CardId = card.id,
  offsets: Array<[number, number]> = spawnOffsets(card.count),
): Entity[] {
  const mult = levelMultiplier(sideState(state, side).levels, sourceId);
  const spawned: Entity[] = [];
  for (const [dx, dy] of offsets) {
    spawned.push({
      id: state.nextEntityId++,
      side,
      kind: "troop",
      cardId: card.id,
      sourceCardId: sourceId,
      x: x + dx,
      y: y + dy,
      hp: card.unit.maxHp * mult,
      maxHp: card.unit.maxHp * mult,
      damage: card.unit.damage * mult,
      hitSpeed: card.unit.hitSpeed,
      attackRange: card.unit.attackRange,
      sightRange: card.unit.sightRange,
      speed: SPEED_TILES_PER_SEC[card.unit.speed],
      targetsBuildingsOnly: card.unit.targetsBuildingsOnly,
      targetsAir: card.unit.targetsAir,
      flying: card.unit.flying,
      jumpsRiver: card.unit.jumpsRiver,
      splashRadius: card.unit.splashRadius,
      chargeDistance: card.unit.chargeDistance,
      chargeProgress: 0,
      pierce: card.unit.pierce,
      recoil: card.unit.recoil,
      stunOnHit: card.unit.stunOnHit,
      slowOnHit: card.unit.slowOnHit,
      chainCount: card.unit.chainCount,
      splashDamageFactor: card.unit.splashDamageFactor,
      jumpRange: card.unit.jumpRange,
      jumpCooldown: 0,
      deployTimer: DEPLOY_DELAY,
      stunTimer: 0,
      slowTimer: 0,
      radius: card.unit.radius,
      decayPerSec: 0,
      deathDamage: card.unit.deathDamage * mult,
      deathRadius: card.unit.deathRadius,
      spawnUnitId: card.unit.spawnUnitId,
      deathSpawnId: card.unit.deathSpawnId,
      deathSpawnCount: card.unit.deathSpawnCount,
      towerDamageFactor: card.unit.towerDamageFactor,
      // Only an air hunter carries the field (every other troop reads 1).
      ...(card.unit.airDamageFactor !== undefined ? { airDamageFactor: card.unit.airDamageFactor } : {}),
      burrowTimer: 0,
      burrowTotal: 0,
      spawnInterval: card.unit.spawnInterval,
      spawnTimer: FIRST_SPAWN_DELAY,
      elixirInterval: 0,
      elixirTimer: 0,
      cooldown: 0,
      targetId: null,
      active: true,
    });
  }
  state.entities.push(...spawned);
  return spawned;
}

/**
 * The units a dying entity bursts into where it fell (a Stone Golem's two
 * Pebble Golems, a Tombstone's last skeletons), one unit per spawn offset,
 * at the parent's level and credited to the parent's card.
 */
export function spawnDeathUnits(state: BattleState, e: Entity): Entity[] {
  if (!e.deathSpawnId || e.deathSpawnCount <= 0) return [];
  const card = getCard(e.deathSpawnId);
  if (card.kind !== "troop") return [];
  const units = spawnTroops(state, e.side, card, e.x, e.y, e.sourceCardId ?? card.id, spawnOffsets(e.deathSpawnCount));
  // A parent dying at the edge must not drop its spawn off the field.
  for (const u of units) {
    u.x = Math.min(ARENA_WIDTH - u.radius, Math.max(u.radius, u.x));
    u.y = Math.min(ARENA_HEIGHT - u.radius, Math.max(u.radius, u.y));
  }
  return units;
}

function spawnBuilding(state: BattleState, side: Side, card: BuildingCard, x: number, y: number): Entity {
  const mult = levelMultiplier(sideState(state, side).levels, card.id);
  const u = card.unit;
  const e: Entity = {
    id: state.nextEntityId++,
    side,
    kind: "building",
    cardId: card.id,
    sourceCardId: card.id,
    x,
    y,
    hp: u.maxHp * mult,
    maxHp: u.maxHp * mult,
    damage: u.damage * mult,
    hitSpeed: u.hitSpeed,
    attackRange: u.attackRange,
    sightRange: u.attackRange,
    speed: 0,
    targetsBuildingsOnly: false,
    targetsAir: u.targetsAir,
    flying: false,
    jumpsRiver: false,
    splashRadius: u.splashRadius,
    chargeDistance: 0,
    chargeProgress: 0,
    pierce: false,
    recoil: 0,
    stunOnHit: 0,
    slowOnHit: 0,
    chainCount: 1,
    splashDamageFactor: 1,
    jumpRange: 0,
    jumpCooldown: 0,
    deployTimer: DEPLOY_DELAY,
    stunTimer: 0,
    slowTimer: 0,
    decayPerSec: (u.maxHp * mult) / card.lifetime,
    deathDamage: u.deathDamage,
    deathRadius: u.deathRadius,
    spawnUnitId: u.spawnUnitId,
    deathSpawnId: u.deathSpawnId,
    deathSpawnCount: u.deathSpawnCount,
    towerDamageFactor: u.towerDamageFactor,
    burrowTimer: 0,
    burrowTotal: 0,
    spawnInterval: u.spawnInterval,
    spawnTimer: FIRST_SPAWN_DELAY,
    elixirInterval: u.elixirInterval,
    elixirTimer: u.elixirInterval,
    radius: u.radius,
    cooldown: 0,
    targetId: null,
    active: true,
  };
  state.entities.push(e);
  return e;
}

/**
 * Put a building card's building on the field directly, bypassing the
 * hand, Sparks and spot checks (src/game/setup.ts: buildings standing at a
 * battle's start). It takes `side`'s level for the card, as a played one.
 */
export function spawnBuildingCard(state: BattleState, side: Side, cardId: CardId, x: number, y: number): Entity {
  const card = getCard(cardId);
  if (card.kind !== "building") throw new Error(`${cardId} is not a building card`);
  return spawnBuilding(state, side, card, x, y);
}

/** Credit damage to a side's total and (when a card caused it) that card. */
export function creditDamage(
  state: BattleState,
  side: Side,
  cardId: CardId | null,
  amount: number,
): void {
  const stats = sideState(state, side).stats;
  stats.damageDealt += amount;
  if (cardId) stats.damageByCard[cardId] = (stats.damageByCard[cardId] ?? 0) + amount;
}

export function applySpell(
  state: BattleState,
  side: Side,
  cardId: CardId,
  x: number,
  y: number,
  damage: number,
  radius: number,
  stunSeconds = 0,
  knockback = 0,
  creditId: CardId | null | false = null,
): void {
  for (const e of state.entities) {
    if (e.side === side || e.hp <= 0 || isBurrowed(e)) continue;
    if (distance(e, { x, y }) > radius + e.radius) continue;
    // Only crown towers resist spells; deployed buildings take full damage.
    const dealt = damage * (isCrownTower(e) ? TOWER_SPELL_DAMAGE_FACTOR : 1);
    e.hp -= dealt;
    creditDamage(state, side, creditId === false ? null : (creditId ?? cardId), dealt);
    e.stunTimer = Math.max(e.stunTimer, stunSeconds);
    // Surviving troops get shoved away from the blast center.
    if (knockback > 0 && e.kind === "troop" && e.hp > 0) {
      const d = Math.max(0.1, distance(e, { x, y }));
      e.x += ((e.x - x) / d) * knockback;
      e.y += ((e.y - y) / d) * knockback;
    }
  }
  state.effects.push({ cardId, x, y, radius, ttl: 0.6 });
}

/** Drag enemy troops toward (x, y) — the Tornado's signature verb. */
function pullEnemies(
  state: BattleState,
  side: Side,
  x: number,
  y: number,
  radius: number,
  pull: number,
): void {
  for (const e of state.entities) {
    if (e.side === side || e.hp <= 0 || e.kind !== "troop" || isBurrowed(e)) continue;
    const d = distance(e, { x, y });
    if (d > radius + e.radius || d < 1e-6) continue;
    const step = Math.min(pull, d);
    e.x += ((x - e.x) / d) * step;
    e.y += ((y - e.y) / d) * step;
    e.x = Math.min(ARENA_WIDTH - e.radius, Math.max(e.radius, e.x));
    e.y = Math.min(ARENA_HEIGHT - e.radius, Math.max(e.radius, e.y));
  }
}

/** Restore HP to friendly troops in the radius (never above max, never towers). */
function healAllies(
  state: BattleState,
  side: Side,
  cardId: CardId,
  x: number,
  y: number,
  radius: number,
  amount: number,
): void {
  for (const e of state.entities) {
    if (e.side !== side || e.hp <= 0 || e.kind !== "troop" || isBurrowed(e)) continue;
    if (distance(e, { x, y }) > radius + e.radius) continue;
    e.hp = Math.min(e.maxHp, e.hp + amount);
  }
  state.effects.push({ cardId, x, y, radius, ttl: 0.6 });
}

/** Why a deploy would be rejected (or "ok" if it would succeed). */
export type DeployCheck = "ok" | "finished" | "not-in-hand" | "bad-spot" | "no-elixir";

/**
 * Lanes where `side` may push into enemy territory — opened wherever
 * the opponent's princess tower on that side has been destroyed (CR).
 */
export function openLanes(state: BattleState, side: Side): OpenLanes {
  const opp = side === "player" ? "enemy" : "player";
  const has = (left: boolean): boolean =>
    state.entities.some(
      (e) =>
        e.side === opp &&
        e.kind === "princess-tower" &&
        e.x < ARENA_WIDTH / 2 === left,
    );
  return { left: !has(true), right: !has(false) };
}

/**
 * Clearance (tiles, from tower centre) a troop deploy must keep from a
 * surviving enemy tower. The king needs a wide buffer so opening a lane
 * doesn't let you drop units straight onto it.
 */
const KING_DEPLOY_BUFFER = 4.5;
const PRINCESS_DEPLOY_BUFFER = 3;

/** Is (x, y) too close to a surviving enemy tower to deploy a troop? */
function nearEnemyTower(state: BattleState, side: Side, x: number, y: number): boolean {
  // Only enemy territory is restricted; your own half always has its clearance.
  const inEnemyHalf = side === "player" ? y < RIVER_Y : y > RIVER_Y;
  if (!inEnemyHalf) return false;
  const opp = side === "player" ? "enemy" : "player";
  return state.entities.some((e) => {
    if (e.side !== opp) return false;
    if (e.kind === "king-tower") return distance(e, { x, y }) < KING_DEPLOY_BUFFER;
    if (e.kind === "princess-tower") return distance(e, { x, y }) < PRINCESS_DEPLOY_BUFFER;
    return false;
  });
}

/**
 * What a card will actually do and cost when played by `side` right now.
 * For the Mirror that is the side's last-played card at +1 elixir; the
 * Mirror itself is unplayable (null) until something has been played.
 */
export function effectiveCard(
  state: BattleState,
  side: Side,
  cardId: CardId,
  seat: Seat = 0,
): { card: ReturnType<typeof getCard>; cost: number } | null {
  const card = getCard(cardId);
  if (cardId !== "mirror") return { card, cost: card.cost };
  const last = seatState(state, side, seat)?.lastPlayed ?? null;
  if (!last) return null;
  const copied = getCard(last);
  return { card: copied, cost: copied.cost + 1 };
}

/** Dry-run of deployCard, used for UI validity feedback. */
export function checkDeploy(
  state: BattleState,
  side: Side,
  cardId: CardId,
  x: number,
  y: number,
  seat: Seat = 0,
): DeployCheck {
  if (state.result) return "finished";
  // A seat plays from its own hand and Sparks (team play, S44).
  const me = seatState(state, side, seat);
  if (!me || !me.hand.cards.includes(cardId)) return "not-in-hand";
  // The Mirror validates as the card it would copy (spot rules and cost
  // both come from the copied card); with nothing to copy it's dead.
  const eff = effectiveCard(state, side, cardId, seat);
  if (!eff) return "bad-spot";
  const { card, cost } = eff;
  // A Digger tunnels: any dry tile (or bridge) clear of tower and building
  // bodies, with no lane or tower-buffer rule.
  const digs = card.kind === "troop" && card.deployAnywhere === true;
  const validSpot =
    card.kind === "spell"
      ? inArena(x, y)
      : digs
        ? canDigTo(state, x, y)
        : canDeployTroopAt(side, x, y, openLanes(state, side));
  if (!validSpot) return "bad-spot";
  // Even once a lane opens, troops can't be dropped right on the enemy's
  // towers — push-ins need a buffer (especially around the king tower).
  if (card.kind !== "spell" && !digs && nearEnemyTower(state, side, x, y)) return "bad-spot";
  if (!trySpend(me.elixir, cost)) return "no-elixir";
  return "ok";
}

/**
 * Attempt to play a card for `side` at (x, y), from `seat`'s hand and
 * Sparks (seat 1: a teammate's, team play S44; seat 0 otherwise).
 * Returns false (with no state change) if the card is not in hand,
 * unaffordable, or the position is invalid.
 */
export function deployCard(
  state: BattleState,
  side: Side,
  cardId: CardId,
  x: number,
  y: number,
  seat: Seat = 0,
): boolean {
  if (checkDeploy(state, side, cardId, x, y, seat) !== "ok") return false;
  const me = seatState(state, side, seat)!;
  const firstId = state.nextEntityId;
  const eventsAt = state.events.length;
  // The hand rotates the card that was PLAYED (mirror stays a mirror in
  // the cycle), but everything else executes the EFFECTIVE card.
  const { card, cost } = effectiveCard(state, side, cardId, seat)!;
  me.elixir = trySpend(me.elixir, cost)!;
  me.stats.elixirSpent += cost;
  me.hand = playCard(me.hand, cardId);
  if (cardId !== "mirror") me.lastPlayed = cardId;
  if (card.kind === "spell") {
    state.events.push({ type: "spell", side, cardId: card.id, x, y });
    if (card.rageSeconds > 0) {
      state.buffZones.push({ side, x, y, radius: card.radius, ttl: card.rageSeconds });
      state.effects.push({ cardId: card.id, x, y, radius: card.radius, ttl: card.rageSeconds });
    } else if ((card.landDelay ?? 0) > 0) {
      // A delayed spell (the Comet): the 'spell' event above lets the
      // renderer telegraph it; the damage lands in sim.tick, landDelay later.
      state.pendingSpells.push({
        side,
        cardId: card.id,
        x,
        y,
        ttl: card.landDelay!,
        damage: card.damage * levelMultiplier(me.levels, card.id),
        radius: card.radius,
        knockback: card.knockback,
      });
    } else {
      // The Tornado drags enemies into the center BEFORE damage lands,
      // so a well-placed cast bunches a push onto its own blast.
      if (card.pull > 0) pullEnemies(state, side, x, y, card.radius, card.pull);
      if (card.damage > 0 || card.stunSeconds > 0) {
        applySpell(
          state,
          side,
          card.id,
          x,
          y,
          card.damage * levelMultiplier(me.levels, card.id),
          card.radius,
          card.stunSeconds,
          card.knockback,
        );
      }
      if (card.heal > 0) healAllies(state, side, card.id, x, y, card.radius, card.heal);
      // The Skeleton Barrel bursts open where it lands — a spell that
      // delivers troops anywhere on the field, enemy side included.
      if (card.spawnUnit) spawnUnits(state, side, card.spawnUnit, x, y, card.id);
    }
  } else if (card.kind === "building") {
    state.events.push({ type: "deploy", side, cardId: card.id, x, y });
    spawnBuilding(state, side, card, x, y);
  } else {
    state.events.push({ type: "deploy", side, cardId: card.id, x, y });
    const units = spawnTroops(state, side, card, x, y);
    if (card.deployAnywhere) {
      const secs = burrowSeconds(state, side, x, y);
      for (const u of units) {
        u.burrowTimer = secs;
        u.burrowTotal = secs;
      }
    }
    // The Electro Wizard lands with a zap that stuns nearby enemies.
    if (card.id === "electro-wizard") {
      state.events.push({ type: "spell", side, cardId: "zap", x, y });
      applySpell(state, side, "zap", x, y, 50, 2.5, 0.5, 0, "electro-wizard");
    }
    // The Mega Knight drops from the sky and slams: AoE damage that shoves
    // surrounding enemy troops outward in every direction.
    if (card.id === "mega-knight") {
      state.events.push({ type: "spell", side, cardId: "mega-knight", x, y });
      applySpell(state, side, "mega-knight", x, y, 140, 3, 0, 1.8);
    }
  }
  // A teammate's play (team play, S44): what it put on the field is theirs
  // (an Elixir Collector pays them), and its moments say so (render only).
  if (seat === 1) markSeat(state, firstId, eventsAt);
  return true;
}

/** Mark the entities and events a seat 1 play made (ids from `firstId`, events from `eventsAt`). */
function markSeat(state: BattleState, firstId: number, eventsAt: number): void {
  for (const e of state.entities) if (e.id >= firstId) e.seat = 1;
  for (let i = eventsAt; i < state.events.length; i++) {
    const ev = state.events[i];
    if (ev.type === "deploy" || ev.type === "spell") ev.seat = 1;
  }
}
