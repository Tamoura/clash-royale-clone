import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BRIDGE_HALF_WIDTH,
  RIVER_HALF_WIDTH,
  RIVER_Y,
  nearestBridgeX,
} from "./arena";
import { tickAbilities } from "./abilities";
import {
  creditDamage,
  applySpell,
  distance,
  isBuilding,
  isBurrowed,
  isCrownTower,
  seatState,
  sideState,
  spawnDeathUnits,
  spawnUnits,
  type BattleResult,
  type BattleState,
  type Entity,
  type Projectile,
} from "./battle";
import { ELIXIR_MAX, SECONDS_PER_ELIXIR, tickElixir } from "./elixir";
import { endShieldStep, wallHolds } from "./shield";

/** Regular time length; the final minute of it is double elixir. */
export const BATTLE_DURATION = 180;
export const DOUBLE_ELIXIR_AT = 120;
/**
 * Sudden-death overtime length. One minute, all of it at triple elixir
 * (sim v3): the old two minutes mostly ended 0-0 on tower HP.
 */
export const OVERTIME_DURATION = 60;
/**
 * Overtime is decisive (sim v3): troop and building attacks, and death
 * blasts, hit crown towers this many times harder, so a push that lands
 * takes a crown instead of the match ending 0-0 on tower HP. Spells keep
 * their own tower factor (TOWER_SPELL_DAMAGE_FACTOR) and are not scaled.
 */
export const OVERTIME_TOWER_DAMAGE = 3;

/**
 * Sandbox/practice flat rate: high enough to refill an empty bar in a
 * single 30Hz tick (needs ≥ ELIXIR_MAX × SECONDS_PER_ELIXIR × 30 = 840).
 * Finite on purpose — Infinity would produce NaN on a zero-dt tick.
 */
export const SANDBOX_ELIXIR_RATE = 1000;

/**
 * The elixir curve: 1x for the first two minutes, 2x for the last regular
 * minute (3x in the Big Finish party twist, `finalMinuteRate`), 3x for all
 * of overtime.
 */
export function elixirMultiplier(state: Pick<BattleState, "overtime" | "time" | "finalMinuteRate">): 1 | 2 | 3 {
  if (state.overtime) return 3;
  if (state.time >= DOUBLE_ELIXIR_AT) return state.finalMinuteRate ?? 2;
  return 1;
}

export function isDoubleElixir(state: BattleState): boolean {
  return effectiveElixirMultiplier(state) >= 2;
}

/**
 * The elixir rate actually applied. A game-mode rate (3x triple, 7x mega) is a
 * flat override of the normal time-based curve; otherwise the curve applies.
 */
export function effectiveElixirMultiplier(state: BattleState): number {
  return state.elixirRate > 1 ? state.elixirRate : elixirMultiplier(state);
}

/**
 * The pace one side's Sparks fill at right now: the battle's, times the
 * side's own (a head start, src/game/setup.ts). The Sparks bar shows it.
 */
export function sideSparksMultiplier(state: BattleState, side: "player" | "enemy"): number {
  const own = (side === "player" ? state.player : state.enemy).sparksRate;
  const mult = effectiveElixirMultiplier(state);
  return own === undefined ? mult : mult * own;
}

/** Enemies that can be seen and hit right now (a burrowing Digger can't). */
function livingEnemiesOf(state: BattleState, e: Entity): Entity[] {
  return state.entities.filter((o) => o.side !== e.side && o.hp > 0 && !isBurrowed(o));
}

/** Overtime's multiplier on troop and building damage to crown towers. */
function towerHitScale(state: BattleState): number {
  return state.overtime ? OVERTIME_TOWER_DAMAGE : 1;
}

/**
 * Damage a hit deals to `target`: chip units (the Digger) hit crown towers
 * softly, and every hit on a crown tower lands 3x in overtime.
 */
function hitDamage(state: BattleState, damage: number, towerDamageFactor: number, target: Entity, airDamageFactor = 1): number {
  if (isCrownTower(target)) return damage * towerDamageFactor * towerHitScale(state);
  // An air hunter (the Kite Flyer, sim v4) hits flyers harder.
  return target.flying && airDamageFactor !== 1 ? damage * airDamageFactor : damage;
}

/** An air hunter (sim v4): its hits on flyers count extra, and it looks up first. */
function huntsAir(e: Entity): boolean {
  return (e.airDamageFactor ?? 1) > 1;
}

/** The nearest flying troop an air hunter can see, or null. */
function flyerInSight(state: BattleState, e: Entity): Entity | null {
  return nearest(
    e,
    livingEnemiesOf(state, e).filter((o) => o.flying && o.kind === "troop" && gap(e, o) <= e.sightRange),
  );
}

/** Distance between hull edges, used for both range and sight checks. */
function gap(a: Entity, b: Entity): number {
  return distance(a, b) - a.radius - b.radius;
}

function nearest(from: Entity, candidates: Entity[]): Entity | null {
  let best: Entity | null = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = distance(from, c);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function findById(state: BattleState, id: number | null): Entity | null {
  if (id === null) return null;
  const e = state.entities.find((o) => o.id === id);
  return e && e.hp > 0 ? e : null;
}

/** Ground-only attackers cannot touch flyers. */
function canHit(e: Entity, o: Entity): boolean {
  return !o.flying || e.targetsAir;
}

/**
 * The set of enemies a single attack strikes. Normally just the primary
 * target; a chaining attacker (Electro Wizard, chainCount > 1) also picks the
 * next nearest in-range enemies so its bolt arcs to several foes at once.
 */
function chainTargets(state: BattleState, e: Entity, primary: Entity): Entity[] {
  if (e.chainCount <= 1) return [primary];
  const others = livingEnemiesOf(state, e)
    .filter((o) => o !== primary && canHit(e, o) && gap(e, o) <= e.attackRange + 0.5)
    .sort((a, b) => distance(e, a) - distance(e, b));
  return [primary, ...others].slice(0, e.chainCount);
}

function acquireTarget(state: BattleState, e: Entity): Entity | null {
  const enemies = livingEnemiesOf(state, e);
  if (isBuilding(e)) {
    // Towers/buildings only shoot troops, and only within range.
    const inRange = enemies.filter(
      (o) => o.kind === "troop" && canHit(e, o) && gap(e, o) <= e.attackRange,
    );
    return nearest(e, inRange);
  }
  if (e.holdAt) {
    // A guard (src/game/setup.ts) only answers enemies within its sight of
    // its post: it holds the spot instead of marching on the towers.
    const post = e.holdAt;
    return nearest(
      e,
      enemies.filter(
        (o) => canHit(e, o) && (!e.targetsBuildingsOnly || isBuilding(o)) && distance(post, o) - o.radius <= e.sightRange,
      ),
    );
  }
  if (e.targetsBuildingsOnly) {
    return nearest(e, enemies.filter(isBuilding));
  }
  // (An air hunter has already looked up first, in retarget, the only way
  // here: round 11 review, the same look here was never the one that chose.)
  // Head for the genuinely nearest enemy: any troop within sight plus
  // every building/tower (which troops always march toward).
  const candidates = enemies.filter(
    (o) =>
      canHit(e, o) &&
      (isBuilding(o) || (o.kind === "troop" && gap(e, o) <= e.sightRange)),
  );
  return nearest(e, candidates);
}

function retarget(state: BattleState, e: Entity): Entity | null {
  const current = findById(state, e.targetId);
  // An air hunter looks up first: a flyer in her sight before anything
  // else, and she leaves a ground foe (or a tower) for a flyer that comes
  // into sight. Every new target goes through here first.
  if (huntsAir(e) && !e.holdAt && !(current && current.flying)) {
    const flyer = flyerInSight(state, e);
    if (flyer) return flyer;
  }
  // Once engaged (the current target is within attack range), stay locked
  // onto it until it dies or leaves range — a newly deployed nearer enemy
  // can't pull an attacker off the foe it's already trading blows with.
  if (current && canHit(e, current) && gap(e, current) <= e.attackRange) {
    return current;
  }
  if (isBuilding(e)) {
    // Towers drop targets that leave range.
    if (current && current.kind === "troop" && gap(e, current) <= e.attackRange) {
      return current;
    }
    return acquireTarget(state, e);
  }
  // A guard never chases past its post's reach: it looks again each step.
  if (e.holdAt) return acquireTarget(state, e);
  // Troops stay locked onto enemy troops, but a troop that is merely
  // walking toward a building re-checks for closer threats.
  if (current && current.kind === "troop") return current;
  return acquireTarget(state, e);
}

/**
 * Where should a troop walk to reach its target? Straight at it on the
 * same half; via the nearest bridge when the river is in the way.
 */
export function moveGoal(e: Entity, target: { x: number; y: number }): { x: number; y: number } {
  if (e.flying || e.jumpsRiver) return target; // straight over the river
  const crossesRiver =
    (e.y - RIVER_Y) * (target.y - RIVER_Y) < 0 ||
    Math.abs(e.y - RIVER_Y) < RIVER_HALF_WIDTH;
  if (!crossesRiver) return target;
  const bx = nearestBridgeX(e.x);
  const towardEnemy = target.y < e.y ? -1 : 1;
  const exitY = RIVER_Y + towardEnemy * (RIVER_HALF_WIDTH + 0.4);
  if (Math.abs(e.x - bx) <= BRIDGE_HALF_WIDTH) {
    // In the bridge corridor: walk straight across to the far bank.
    return { x: bx, y: exitY };
  }
  // Not lined up yet: walk to the bridge entrance on our own bank.
  return { x: bx, y: RIVER_Y - towardEnemy * (RIVER_HALF_WIDTH + 0.4) };
}

function moveToward(e: Entity, goal: { x: number; y: number }, dt: number): number {
  const d = distance(e, goal);
  if (d < 1e-6) return 0;
  const step = Math.min(e.speed * dt, d);
  e.x += ((goal.x - e.x) / d) * step;
  e.y += ((goal.y - e.y) / d) * step;
  return step;
}

/** How far (tiles) a guard may stand from its post before it walks back. */
export const HOLD_SLACK = 0.1;

/** Tiles per second a ranged shot travels. */
export const PROJECTILE_SPEED = 9;

function dealDamage(state: BattleState, e: Entity, target: Entity): void {
  const charged = e.chargeDistance > 0 && e.chargeProgress >= e.chargeDistance;
  const damage = e.damage * (charged ? 2 : 1);
  const ranged = e.attackRange > 1;
  // A chaining attacker (Electro Wizard) splits its shot across the nearest
  // few enemies; everyone else strikes the single primary target.
  const targets = chainTargets(state, e, target);
  if (ranged) {
    // The shot must fly there first; damage lands on arrival.
    for (const t of targets) {
      const d = Math.max(1e-6, distance(e, t));
      state.projectiles.push({
        id: state.nextEntityId++,
        side: e.side,
        cardId: e.cardId,
        sourceCardId: e.sourceCardId,
        sourceKind: e.kind,
        towerTroop: e.towerTroop ?? null,
        sx: e.x,
        sy: e.y,
        x: e.x,
        y: e.y,
        targetId: t.id,
        speed: PROJECTILE_SPEED,
        damage,
        splashRadius: e.splashRadius,
        targetsAir: e.targetsAir,
        pierce: e.pierce,
        // A pierce shot flies straight along the firing line for its full
        // range, damaging everything it passes; a normal shot homes in.
        dirX: (t.x - e.x) / d,
        dirY: (t.y - e.y) / d,
        range: e.attackRange,
        hitIds: [],
        stunOnHit: e.stunOnHit,
        slowOnHit: e.slowOnHit,
        splashDamageFactor: e.splashDamageFactor,
        towerDamageFactor: e.towerDamageFactor,
        airDamageFactor: e.airDamageFactor ?? 1,
      });
    }
  } else {
    for (const t of targets) {
      const dealt = hitDamage(state, damage, e.towerDamageFactor, t, e.airDamageFactor);
      t.hp -= dealt;
      creditDamage(state, e.side, e.sourceCardId, dealt);
      if (e.stunOnHit > 0) t.stunTimer = Math.max(t.stunTimer, e.stunOnHit);
      if (e.slowOnHit > 0) t.slowTimer = Math.max(t.slowTimer, e.slowOnHit);
    }
    if (e.splashRadius > 0) {
      for (const o of livingEnemiesOf(state, e)) {
        if (targets.includes(o) || !canHit(e, o)) continue;
        if (distance(o, target) <= e.splashRadius + o.radius) {
          const splashDmg = hitDamage(state, damage * e.splashDamageFactor, e.towerDamageFactor, o, e.airDamageFactor);
          o.hp -= splashDmg;
          creditDamage(state, e.side, e.sourceCardId, splashDmg);
          if (e.stunOnHit > 0) o.stunTimer = Math.max(o.stunTimer, e.stunOnHit);
          if (e.slowOnHit > 0) o.slowTimer = Math.max(o.slowTimer, e.slowOnHit);
        }
      }
    }
  }
  e.chargeProgress = 0;
  e.cooldown = e.hitSpeed;
  // Recoil: the shooter kicks itself backward, away from its target.
  if (e.recoil > 0) {
    const d = Math.max(1e-6, distance(e, target));
    e.x += ((e.x - target.x) / d) * e.recoil;
    e.y += ((e.y - target.y) / d) * e.recoil;
  }
  state.events.push({
    type: "attack",
    kind: e.kind,
    cardId: e.cardId,
    ranged,
    x: e.x,
    y: e.y,
    targetX: target.x,
    targetY: target.y,
  });
}

/** Half-width of a pierce shot's hit corridor, in tiles. */
export const PIERCE_HALF_WIDTH = 0.5;

/** Shortest distance from point p to the segment a->b. */
function segmentDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  const ex = px - (ax + dx * t);
  const ey = py - (ay + dy * t);
  return Math.sqrt(ex * ex + ey * ey);
}

/**
 * Advance a piercing shot along its fixed firing line, damaging every
 * enemy whose body the segment crosses (each hit once), until spent.
 */
function tickPierce(state: BattleState, p: Projectile, dt: number): boolean {
  const step = Math.min(p.speed * dt, p.range);
  const fromX = p.x;
  const fromY = p.y;
  p.x += p.dirX * step;
  p.y += p.dirY * step;
  p.range -= step;
  for (const o of state.entities) {
    if (o.side === p.side || o.hp <= 0 || isBurrowed(o) || p.hitIds.includes(o.id)) continue;
    if (o.flying && !p.targetsAir) continue;
    if (segmentDistance(fromX, fromY, p.x, p.y, o.x, o.y) <= o.radius + PIERCE_HALF_WIDTH) {
      const dealt = hitDamage(state, p.damage, p.towerDamageFactor, o, p.airDamageFactor);
      o.hp -= dealt;
      creditDamage(state, p.side, p.sourceCardId, dealt);
      // A slowing beam (the Lamp Keeper, sim v4) chills everyone it crosses.
      if (p.stunOnHit > 0) o.stunTimer = Math.max(o.stunTimer, p.stunOnHit);
      if (p.slowOnHit > 0) o.slowTimer = Math.max(o.slowTimer, p.slowOnHit);
      p.hitIds.push(o.id);
    }
  }
  return p.range > 1e-6; // keep flying until its range is used up
}

/** Fly each shot toward its (moving) target; impact on arrival. */
function tickProjectiles(state: BattleState, dt: number): void {
  state.projectiles = state.projectiles.filter((p) => {
    if (p.pierce) return tickPierce(state, p, dt);
    const target = state.entities.find((o) => o.id === p.targetId);
    if (!target || target.hp <= 0) return false; // fizzle mid-air
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const step = p.speed * dt;
    if (d <= step + target.radius * 0.5) {
      // Impact: damage the target, splash around it.
      const dealt = hitDamage(state, p.damage, p.towerDamageFactor, target, p.airDamageFactor);
      target.hp -= dealt;
      creditDamage(state, p.side, p.sourceCardId, dealt);
      if (p.stunOnHit > 0) target.stunTimer = Math.max(target.stunTimer, p.stunOnHit);
      if (p.slowOnHit > 0) target.slowTimer = Math.max(target.slowTimer, p.slowOnHit);
      if (p.splashRadius > 0) {
        for (const o of state.entities) {
          if (o.side === p.side || o.hp <= 0 || o === target || isBurrowed(o)) continue;
          if (o.flying && !p.targetsAir) continue;
          if (distance(o, target) <= p.splashRadius + o.radius) {
            const splashDmg = hitDamage(state, p.damage * p.splashDamageFactor, p.towerDamageFactor, o, p.airDamageFactor);
            o.hp -= splashDmg;
            creditDamage(state, p.side, p.sourceCardId, splashDmg);
            if (p.stunOnHit > 0) o.stunTimer = Math.max(o.stunTimer, p.stunOnHit);
            if (p.slowOnHit > 0) o.slowTimer = Math.max(o.slowTimer, p.slowOnHit);
          }
        }
      }
      return false;
    }
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
    return true;
  });
}

/**
 * Delayed spells (the Comet) count down and land in cast order: the blast
 * goes through applySpell, so crown towers take the usual spell fraction.
 * The epsilon lands a 1.8 s fall on its 54th 30 Hz tick, not the 55th.
 */
function tickPendingSpells(state: BattleState, dt: number): void {
  if (state.pendingSpells.length === 0) return;
  for (const p of state.pendingSpells) p.ttl -= dt;
  const landing = state.pendingSpells.filter((p) => p.ttl <= 1e-9);
  if (landing.length === 0) return;
  state.pendingSpells = state.pendingSpells.filter((p) => p.ttl > 1e-9);
  for (const p of landing) {
    applySpell(state, p.side, p.cardId, p.x, p.y, p.damage, p.radius, 0, p.knockback);
    state.events.push({ type: "spell-land", side: p.side, cardId: p.cardId, x: p.x, y: p.y });
  }
}

/** Speed/attack-rate multiplier for troops inside a friendly rage zone. */
export const RAGE_BOOST = 1.35;

/** Is this entity currently inside a friendly rage zone? */
export function isRaged(state: BattleState, e: Entity): boolean {
  return state.buffZones.some(
    (z) => z.side === e.side && distance(e, z) <= z.radius + e.radius,
  );
}

function rageBoost(state: BattleState, e: Entity): number {
  return isRaged(state, e) ? RAGE_BOOST : 1;
}

/**
 * Spawner troops (e.g. the Witch) summon a wave every spawnInterval. The
 * wave takes the spawner's level and credits its damage to the spawner.
 */
function tickSpawner(state: BattleState, e: Entity, dt: number): void {
  if (!e.spawnUnitId) return;
  e.spawnTimer -= dt;
  if (e.spawnTimer > 0) return;
  const toward = e.side === "player" ? -1 : 1;
  spawnUnits(state, e.side, e.spawnUnitId, e.x, e.y + toward * (e.radius + 0.5), e.sourceCardId ?? undefined);
  e.spawnTimer += e.spawnInterval;
}

/** Elixir collectors pay their owner 1 elixir every elixirInterval. */
function tickCollector(state: BattleState, e: Entity, dt: number): void {
  if (e.elixirInterval <= 0) return;
  e.elixirTimer -= dt;
  if (e.elixirTimer > 0) return;
  e.elixirTimer += e.elixirInterval;
  // A teammate's collector pays the teammate (team play, S44).
  const owner = (e.seat === 1 ? seatState(state, e.side, 1) : null) ?? sideState(state, e.side);
  const before = owner.elixir.amount;
  owner.elixir = { amount: Math.min(ELIXIR_MAX, before + 1) };
  // Result-screen accounting: harvested income (a full bar wastes the drop).
  owner.stats.elixirCollected += owner.elixir.amount - before;
  // Purple payout ring for the renderer.
  state.effects.push({ cardId: e.cardId!, x: e.x, y: e.y, radius: 0.8, ttl: 0.5 });
}

function actEntity(state: BattleState, e: Entity, dt: number): void {
  // Tunnelling (the Digger): nothing to do but dig. It surfaces with an
  // 'emerge' event, then runs the normal deploy pop-up from the next tick.
  if (isBurrowed(e)) {
    e.burrowTimer -= dt;
    if (e.burrowTimer <= 1e-9) {
      e.burrowTimer = 0;
      state.events.push({ type: "emerge", side: e.side, cardId: e.cardId!, x: e.x, y: e.y });
    }
    return;
  }
  // Chilled units (Ice Wizard) crawl and swing at half speed until it wears off.
  if (e.slowTimer > 0) e.slowTimer -= dt;
  const slowFactor = e.slowTimer > 0 ? 0.5 : 1;
  // Raged units recover from attacks and cover ground faster.
  const boostedDt = dt * rageBoost(state, e) * slowFactor;
  e.cooldown = Math.max(0, e.cooldown - boostedDt);
  // Magazine defenders (Dagger Duchess) reload one shot at a time.
  if (e.ammoMax && (e.ammo ?? 0) < e.ammoMax) {
    e.reloadTimer = (e.reloadTimer ?? e.reloadSeconds ?? 0) - dt;
    if (e.reloadTimer <= 0) {
      e.ammo = (e.ammo ?? 0) + 1;
      e.reloadTimer = e.reloadSeconds ?? 0;
    }
  }
  if (!e.active) return;

  // Stunned units stand helpless until the stun wears off.
  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    return;
  }

  const target = retarget(state, e);
  e.targetId = target?.id ?? null;

  // Freshly deployed units pick targets (and face them) but act later.
  if (e.deployTimer > 0) {
    e.deployTimer -= dt;
    return;
  }
  tickSpawner(state, e, dt);
  tickCollector(state, e, dt);
  if (e.jumpCooldown > 0) e.jumpCooldown -= dt;
  if (!target) {
    // A guard with nobody to fight walks back to its post.
    if (e.holdAt && e.kind === "troop" && distance(e, e.holdAt) > HOLD_SLACK) moveToward(e, moveGoal(e, e.holdAt), boostedDt);
    return;
  }

  if (gap(e, target) <= e.attackRange) {
    const loaded = !e.ammoMax || (e.ammo ?? 0) > 0;
    if (e.cooldown === 0 && loaded) {
      dealDamage(state, e, target);
      if (e.ammoMax) e.ammo = (e.ammo ?? 0) - 1;
    }
  } else if (e.kind === "troop") {
    // Leapers (Mega Knight) bound onto a far target and slam on landing
    // instead of plodding the whole way; otherwise they walk closer.
    if (canJump(e, target)) {
      jumpToTarget(state, e, target);
    } else {
      const step = moveToward(e, moveGoal(e, target), boostedDt);
      if (e.chargeDistance > 0) e.chargeProgress += step;
    }
  }
}

/** Closest a leaper bothers to jump — adjacent targets it just hits. */
const JUMP_MIN_GAP = 2.2;
/** Seconds a leaper must recover before it can jump again. */
const JUMP_COOLDOWN = 3.5;

function canJump(e: Entity, target: Entity): boolean {
  if (e.jumpRange <= 0 || e.jumpCooldown > 0) return false;
  const g = gap(e, target);
  return g > JUMP_MIN_GAP && g <= e.jumpRange;
}

/**
 * Bound onto the target, landing in melee range, and slam the ground:
 * area damage that shoves surrounding enemy troops outward.
 */
function jumpToTarget(state: BattleState, e: Entity, target: Entity): void {
  const d = Math.max(1e-6, distance(e, target));
  const land = target.radius + e.radius + e.attackRange * 0.5;
  e.x = target.x - ((target.x - e.x) / d) * land;
  e.y = target.y - ((target.y - e.y) / d) * land;
  applySpell(state, e.side, "mega-knight", e.x, e.y, e.damage, e.splashRadius + 1, 0, 1.4);
  e.jumpCooldown = JUMP_COOLDOWN;
  e.cooldown = e.hitSpeed; // recover before the first swing after landing
  e.chargeProgress = 0;
}

/** Death-bomb units (e.g. the Balloon) blast nearby enemies as they die. */
function explodeOnDeath(state: BattleState, e: Entity): void {
  if (e.deathDamage <= 0) return;
  for (const o of livingEnemiesOf(state, e)) {
    if (distance(o, e) <= e.deathRadius + o.radius) {
      const dealt = isCrownTower(o) ? e.deathDamage * towerHitScale(state) : e.deathDamage;
      o.hp -= dealt;
      creditDamage(state, e.side, e.sourceCardId, dealt);
    }
  }
  state.effects.push({
    cardId: e.cardId ?? "fireball",
    x: e.x,
    y: e.y,
    radius: e.deathRadius,
    ttl: 0.6,
  });
}

/** Bodies can squeeze a little, like CR's soft crowds. */
const COLLISION_SLACK = 0.9;

/**
 * Soft collision: overlapping bodies shove apart. Troops push each
 * other (heavier shoves lighter), buildings and towers never move,
 * and air/ground occupy separate planes. Two relaxation passes keep
 * dense crowds stable without a physics engine.
 */
function resolveCollisions(state: BattleState): void {
  // A burrowing troop is underground: nothing bumps into it.
  const solids = state.entities.filter((e) => e.hp > 0 && !isBurrowed(e));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < solids.length; i++) {
      for (let j = i + 1; j < solids.length; j++) {
        const a = solids[i];
        const b = solids[j];
        if (a.flying !== b.flying) continue;
        const minDist = (a.radius + b.radius) * COLLISION_SLACK;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= minDist) continue;
        if (d < 1e-6) {
          // Perfectly stacked: nudge apart deterministically.
          dx = 0.01 * (((a.id + b.id) % 7) - 3 || 1);
          dy = 0.01 * (((a.id * 3 + b.id) % 5) - 2 || 1);
          d = Math.sqrt(dx * dx + dy * dy);
        }
        const overlap = minDist - d;
        const nx = dx / d;
        const ny = dy / d;
        const aMoves = a.kind === "troop";
        const bMoves = b.kind === "troop";
        if (aMoves && bMoves) {
          const aShare = b.radius / (a.radius + b.radius); // big shoves small
          a.x -= nx * overlap * aShare;
          a.y -= ny * overlap * aShare;
          b.x += nx * overlap * (1 - aShare);
          b.y += ny * overlap * (1 - aShare);
        } else if (aMoves) {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
        } else if (bMoves) {
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }
}

/**
 * The arena has walls: movement, recoil, and collision shoves can never
 * carry a troop's body off the field. Towers/buildings are placed in
 * bounds and never move, so only troops need penning in.
 */
function clampToArena(state: BattleState): void {
  for (const e of state.entities) {
    if (e.kind !== "troop") continue;
    e.x = Math.min(ARENA_WIDTH - e.radius, Math.max(e.radius, e.x));
    e.y = Math.min(ARENA_HEIGHT - e.radius, Math.max(e.radius, e.y));
  }
}

/**
 * Settle every death this tick. A death blast can kill something that sits
 * EARLIER in the entity list (crown towers are always first), so passes
 * repeat until one finds no new casualty: every dead entity gets its blast,
 * its death event and its crown exactly once before the dead are removed.
 */
function processDeaths(state: BattleState): void {
  const done = new Set<number>();
  let fresh = true;
  while (fresh) {
    fresh = false;
    // Index loop: entities appended mid-pass are visited in the same pass.
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      if (e.hp > 0 || done.has(e.id)) continue;
      done.add(e.id);
      fresh = true;
      settleDeath(state, e);
    }
  }
  state.entities = state.entities.filter((e) => e.hp > 0);
}

/**
 * One entity's death: its blast, the death event, crowns and the king, and
 * any units it bursts into (appended, so the same pass skips them alive).
 */
function settleDeath(state: BattleState, e: Entity): void {
  explodeOnDeath(state, e);
  state.events.push({
    type: "death",
    kind: e.kind,
    cardId: e.cardId,
    side: e.side,
    x: e.x,
    y: e.y,
  });
  if (e.kind === "princess-tower") {
    const winner = e.side === "player" ? "enemy" : "player";
    const me = sideState(state, winner);
    me.crowns = Math.min(3, me.crowns + 1);
    state.events.push({ type: "crown", winner });
    wakeKing(state, e.side);
  } else if (e.kind === "king-tower") {
    const winner = e.side === "player" ? "enemy" : "player";
    sideState(state, winner).crowns = 3;
    state.events.push({ type: "crown", winner });
    finish(state, winner);
  }
  spawnDeathUnits(state, e);
}

function wakeKing(state: BattleState, side: Entity["side"]): void {
  for (const e of state.entities) {
    if (e.side === side && e.kind === "king-tower" && !e.active) {
      e.active = true;
      state.events.push({ type: "king-wake", side: e.side });
    }
  }
}

function wakeDamagedKings(state: BattleState): void {
  for (const e of state.entities) {
    if (e.kind === "king-tower" && e.hp < e.maxHp && !e.active) {
      wakeKing(state, e.side);
    }
  }
}

/** Advance the battle by dt seconds. No-op once a result is set. */
export function tick(state: BattleState, dt: number): void {
  if (state.result) return;
  state.time += dt;

  tickAbilities(state, dt);
  const mult = effectiveElixirMultiplier(state);
  for (const side of [state.player, state.enemy]) {
    // A teammate's own bar fills too (team play, S44), at the same pace.
    for (const me of side.mate ? [side, side.mate] : [side]) {
      // A seat's own pace (a head start, src/game/setup.ts) on top of the battle's.
      const m = me.sparksRate === undefined ? mult : mult * me.sparksRate;
      // Track elixir wasted at a capped bar (skip sandbox's firehose rate) —
      // the result screen uses it to explain spending gaps honestly.
      const potential = (dt * m) / SECONDS_PER_ELIXIR;
      const before = me.elixir.amount;
      me.elixir = tickElixir(me.elixir, dt, m);
      if (mult < 50) {
        me.stats.elixirLeaked += Math.max(0, potential - (me.elixir.amount - before));
      }
    }
  }

  for (const effect of state.effects) effect.ttl -= dt;
  state.effects = state.effects.filter((f) => f.ttl > 0);

  for (const zone of state.buffZones) zone.ttl -= dt;
  state.buffZones = state.buffZones.filter((z) => z.ttl > 0);
  tickPendingSpells(state, dt);

  // Deployed buildings decay over their lifetime.
  for (const e of state.entities) {
    if (e.kind === "building") e.hp -= e.decayPerSec * dt;
  }

  wakeDamagedKings(state);
  // A standing lane shield (src/game/shield.ts) holds the other side's
  // troops in front of it: who it holds is read before anyone moves.
  const held = wallHolds(state);
  for (const e of [...state.entities]) {
    if (e.hp > 0) actEntity(state, e, dt);
  }
  tickProjectiles(state, dt);
  resolveCollisions(state);
  clampToArena(state);
  endShieldStep(state, held, dt);
  wakeDamagedKings(state);
  processDeaths(state);
  checkClock(state);
}

function finish(state: BattleState, winner: BattleResult["winner"]): void {
  state.result = {
    winner,
    playerCrowns: state.player.crowns,
    enemyCrowns: state.enemy.crowns,
  };
  state.events.push({ type: "finish", winner });
}

function checkClock(state: BattleState): void {
  if (state.result) return;
  const crownDiff = state.player.crowns - state.enemy.crowns;
  if (!state.overtime) {
    if (state.time < BATTLE_DURATION) return;
    if (crownDiff !== 0) finish(state, crownDiff > 0 ? "player" : "enemy");
    else state.overtime = true;
    return;
  }
  // Sudden death: the tie broke the moment anyone took a crown.
  if (crownDiff !== 0) {
    finish(state, crownDiff > 0 ? "player" : "enemy");
  } else if (state.time >= BATTLE_DURATION + OVERTIME_DURATION) {
    finish(state, towerHpTiebreak(state));
  }
}

/**
 * CR's last resort when overtime ends still tied on crowns: whoever's
 * most-damaged tower is healthier wins; identical damage is a draw.
 */
function towerHpTiebreak(state: BattleState): BattleResult["winner"] {
  const worst = (side: Entity["side"]): number =>
    Math.min(
      ...state.entities
        .filter((e) => e.side === side && isBuilding(e) && e.cardId === null)
        .map((e) => e.hp),
    );
  const p = worst("player");
  const en = worst("enemy");
  if (p === en) return "draw";
  return p > en ? "player" : "enemy";
}
