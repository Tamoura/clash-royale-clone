/**
 * Night light: every lantern, torch and lamp the set places pools warm
 * light on the ground beneath it and wears a small halo, and the castles'
 * windows glow. Pools are quads lying just above the floor (under the deploy
 * overlays, which draw after them), halos are camera-facing quads; each
 * family is one InstancedMesh.
 *
 * Light on a surface shows the surface: a pool lifts what lies under it (the
 * bricks, the grass) and lays a little of the lamp's own colour on top,
 * instead of a flat coloured disc. Both in one blend (LIT_BLEND). The court
 * stays the clearest place on the board: light from round it stops at its
 * rim (offCourtGlsl), and a halo is hardly wider than its lamp, so the
 * lamplight never lies over the fight like fog.
 *
 * Lamps come on one after another as evening falls (lamplight.ts) and are
 * full at night; night places (souk, medina, copper, the Marble Run) burn
 * from the start.
 */
import * as THREE from "three";
import { towerSpots, type Side } from "../../../game/arena";
import type { BattleState } from "../../../game/battle";
import { toWorld } from "../common";
import type { QualityLevel } from "../../quality";
import { offCourtGlsl } from "./beams";
import { LAMP_GLSL, LAMP_UNIFORMS, duskRamp, momentOf, placeHash, type LightKind } from "./lamplight";

export interface LightSpot {
  x: number;
  y: number;
  z: number;
  color: THREE.ColorRepresentation;
  /** Ground pool radius (world units; 0: too high up for one). */
  radius: number;
  /** Turns with the set (backdrop, surround) for the guest view. */
  backdrop?: boolean;
  /** Belongs to the lantern string at that end (hidden with it). */
  end?: "player" | "enemy";
  /** What it is (a lamp unless said), and its size across (0.4 unless said). */
  kind?: LightKind;
  size?: number;
  /** Its moment in the evening and its breath's phase (from its place unless said). */
  on?: number;
  phase?: number;
  /** In the outer ring, hidden with it at the lower dressing tiers. */
  outer?: boolean;
}

/** How strong a burning lamp's light is: NIGHT_NATIVE_FLOOR as it comes on, 1 at full night. */
export const NIGHT_NATIVE_FLOOR = 0.7;
export function poolIntensity(dayPhase: number, nightNative = false): number {
  const dusk = duskRamp(Math.min(1, Math.max(0, dayPhase)));
  return nightNative ? NIGHT_NATIVE_FLOOR + (1 - NIGHT_NATIVE_FLOOR) * dusk : dusk;
}

/** At a pool's middle: how much brighter the floor gets, and the share of the lamp's own colour laid over it. */
export const POOL_LIFT = 0.5;
export const POOL_TINT = 0.11;
/** The day courts' floors are pale already: their pools are this much weaker, so lit sand never turns to milk. */
const POOL_ON_PALE = 0.6;
/** Share of a halo's own colour it adds beside its lamp, and on the levels that draw no bloom. */
const HALO_TINT = 0.34;
const HALO_ALONE = 1.5;
/** How far inside the court's rim the light of the lamps round it still reaches. */
export const RIM_REACH = 0.8;

/** result = light + floor x (1 + lift): the shader's rgb is added, its alpha multiplies what is there; the frame's own alpha stays. */
export const LIT_BLEND = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.SrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

const VERT = /* glsl */ `
  attribute vec2 aLamp;
  uniform float uFace;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOn;
  varying vec2 vGround;
  varying float vInside;
  ${LAMP_GLSL}
  ${offCourtGlsl(-RIM_REACH, RIM_REACH)}
  void main() {
    vUv = uv * 2.0 - 1.0;
    vColor = instanceColor;
    vOn = lampOn(aLamp);
    vGround = (instanceMatrix * vec4(position, 1.0)).xz;
    vInside = step(offCourt(instanceMatrix[3].xz), 0.0); // the crossings' own lanterns
    vec4 at = modelViewMatrix * instanceMatrix * vec4(uFace > 0.0 ? vec3(0.0) : position, 1.0);
    // A halo turns to the camera and stands a little nearer than its lamp, so the lamp's own wall never cuts it.
    if (uFace > 0.0) at.xyz += vec3(position.xy * length(instanceMatrix[0].xyz), uFace);
    gl_Position = projectionMatrix * at;
  }
`;
const POOL_FRAG = /* glsl */ `
  uniform float uLevel;
  uniform float uGain;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOn;
  varying vec2 vGround;
  varying float vInside;
  ${offCourtGlsl(-RIM_REACH, RIM_REACH)}
  void main() {
    float q = max(0.0, 1.0 - dot(vUv, vUv));
    float a = q * q * (0.45 + 0.55 * q * q) * vOn * uLevel * uGain * max(0.7 * vInside, offCourt(vGround));
    gl_FragColor = vec4(vColor * a * ${POOL_TINT.toFixed(3)}, 1.0 + a * ${POOL_LIFT.toFixed(3)});
  }
`;
const HALO_FRAG = /* glsl */ `
  uniform float uLevel;
  uniform float uCore;
  uniform float uGain;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOn;
  void main() {
    // Powers of one round falloff (no root, no exponential: these quads draw on the weakest tablets too).
    float q = max(0.0, 1.0 - dot(vUv, vUv));
    float k = vOn * uLevel;
    float near = q * q * q;
    float a = (0.4 * near + 0.6 * near * near * near) * k * uGain;
    gl_FragColor = vec4(vColor * a * ${HALO_TINT.toFixed(3)} + mix(vColor, vec3(1.0), 0.12) * uCore * k * smoothstep(0.95, 1.0, q), 1.0);
  }
`;

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const POS = new THREE.Vector3();
const SCL = new THREE.Vector3();
const COL = new THREE.Color();
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

/** The lit windows of a castle's two front round towers (towerCraft.ts drumWindow), world units: out from its middle, up, toward the camera. */
const WINDOW = {
  princess: { dx: 0.92, ys: [1.32, 2.56], dz: 1.25 },
  king: { dx: 1.24, ys: [1.6, 3.18], dz: 1.68 },
} as const;
const WINDOWS_PER_TOWER = 4;
const WINDOW_COLOR = 0xffb050;

/** Halo width for a lamp of this kind and size: hardly wider than the lamp. */
const haloSize = ({ kind, size = 0.4 }: LightSpot): number => (kind === "window" || kind === "door" ? 0.4 + size : 0.55 + size * 1.1);

/** The pool a found lamp throws on the ground: none from high up. */
export function poolRadius(kind: LightKind, y: number, size: number): number {
  if (y > 2.7) return 0;
  return (kind === "window" ? 1.1 : kind === "door" ? 1.4 : 1.7) + size;
}

function family(name: string, n: number, frag: string, face: number, core: number): THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const geo = new THREE.PlaneGeometry(face ? 1 : 2, face ? 1 : 2);
  geo.setAttribute("aLamp", new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...LAMP_UNIFORMS, uLevel: { value: 0 }, uFace: { value: face }, uCore: { value: core }, uGain: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    ...LIT_BLEND,
  });
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.name = name;
  m.frustumCulled = false;
  m.visible = false;
  m.userData.noBatch = true;
  // The shader reads instanceColor, so it must exist even when unused.
  for (let i = 0; i < n; i++) m.setColorAt(i, COL.set(0));
  return m;
}

export class LightPools {
  readonly group = new THREE.Group();
  private readonly pools: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly halos: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly windows: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly towers: Array<{ side: Side; x: number; y: number; kind: "princess" | "king" }> = [];
  private alive = -1;
  private view: Side = "player";
  private endsShown = { player: true, enemy: true };
  private outerShown = true;
  private plain = false;

  constructor(readonly spots: readonly LightSpot[], private readonly nightNative: boolean) {
    this.group.name = "light pools";
    this.group.userData.noBatch = true;
    this.group.userData.spots = spots; // every light of the set, for whoever draws with them (tests, tools)
    const n = Math.max(1, spots.length);
    this.pools = family("floor light", n, POOL_FRAG, 0, 0);
    this.pools.renderOrder = -1; // under the deploy overlays
    this.pools.material.uniforms["uGain"].value = nightNative ? 1 : POOL_ON_PALE;
    this.halos = family("halos", n, HALO_FRAG, 0.35, 0);
    for (const side of ["enemy", "player"] as const) {
      for (const t of towerSpots(side)) this.towers.push({ side, x: t.x, y: t.y, kind: t.kind });
    }
    this.windows = family("castle windows", this.towers.length * WINDOWS_PER_TOWER, HALO_FRAG, 0.35, 0.8);
    this.group.add(this.pools, this.halos, this.windows);
    spots.forEach((s, i) => {
      COL.set(s.color);
      this.pools.setColorAt(i, COL);
      this.halos.setColorAt(i, COL);
      const on = s.on ?? momentOf(s.kind ?? "lamp", s.x, s.z);
      const phase = s.phase ?? placeHash(s.z + 3, s.x);
      for (const m of [this.pools, this.halos]) (m.geometry.getAttribute("aLamp") as THREE.BufferAttribute).setXY(i, on, phase);
    });
    // The castles' lamps are among the first: whoever lives there is at home.
    COL.set(WINDOW_COLOR);
    const lamp = this.windows.geometry.getAttribute("aLamp") as THREE.BufferAttribute;
    for (let i = 0; i < this.windows.count; i++) {
      this.windows.setColorAt(i, COL);
      lamp.setXY(i, 0.04 + (i % WINDOWS_PER_TOWER) * 0.06, (i * 0.37) % 1);
    }
    this.layout();
  }

  /** Lights by the backdrop turn with it; end strings hide with theirs. */
  orient(view: Side, ends: { player: boolean; enemy: boolean }): void {
    this.view = view;
    this.endsShown = ends;
    this.layout();
    this.alive = -1;
  }

  /**
   * As the quality level draws: the outer ring's lamps with their ring, the
   * halos stronger where there is no bloom to carry the glow, and none on the
   * castles (whose windows are painted lit) at the levels without beams.
   */
  dress(level: Pick<QualityLevel, "dressing" | "bloom" | "beams">): void {
    for (const m of [this.halos, this.windows]) m.material.uniforms["uGain"].value = level.bloom > 0 ? 1 : HALO_ALONE;
    this.plain = !level.beams;
    const outer = level.dressing === "full";
    if (outer === this.outerShown) return;
    this.outerShown = outer;
    this.layout();
  }

  private layout(): void {
    this.spots.forEach((s, i) => {
      const flip = s.backdrop && this.view === "enemy" ? -1 : 1;
      const k = (!s.end || this.endsShown[s.end]) && (!s.outer || this.outerShown) ? 1 : 0;
      const r = s.radius * k;
      M.compose(POS.set(s.x * flip, 0.015, s.z * flip), FLAT, SCL.set(r, r, 1));
      this.pools.setMatrixAt(i, M);
      M.compose(POS.set(s.x * flip, s.y, s.z * flip), Q.identity(), SCL.setScalar(haloSize(s) * k));
      this.halos.setMatrixAt(i, M);
    });
    this.pools.instanceMatrix.needsUpdate = true;
    this.halos.instanceMatrix.needsUpdate = true;
  }

  /** Light the front windows of every standing tower, on the side that looks at the camera. */
  private placeWindows(aliveMask: number): void {
    const face = this.view === "player" ? 1 : -1;
    this.towers.forEach((t, i) => {
      const w = toWorld(t.x, t.y);
      const spec = WINDOW[t.kind];
      const on = (aliveMask >> i) & 1;
      for (let j = 0; j < WINDOWS_PER_TOWER; j++) {
        M.compose(POS.set(w.x + (j & 1 ? spec.dx : -spec.dx), spec.ys[j >> 1], w.z + face * spec.dz), Q.identity(), SCL.setScalar(on * (t.kind === "king" ? 1.05 : 0.9)));
        this.windows.setMatrixAt(i * WINDOWS_PER_TOWER + j, M);
      }
    });
    this.windows.instanceMatrix.needsUpdate = true;
  }

  /**
   * Per frame: `eve` is how far the evening has come (lamplight.ts
   * eveningAt; which lamps burn), the day phase how strong they shine.
   * Castle windows follow which towers stand. Returns the strength.
   */
  update(dayPhase: number, state: BattleState | undefined, eve = this.nightNative ? 1 : duskRamp(dayPhase)): number {
    const on = eve > 0.001;
    const level = on ? NIGHT_NATIVE_FLOOR + (1 - NIGHT_NATIVE_FLOOR) * duskRamp(dayPhase) : 0;
    for (const m of [this.pools, this.halos, this.windows]) {
      m.material.uniforms["uLevel"].value = level;
      m.visible = on && (m === this.windows ? !this.plain : this.spots.length > 0);
    }
    if (on) {
      let mask = 0;
      if (state) {
        for (const e of state.entities) {
          if (e.kind !== "princess-tower" && e.kind !== "king-tower") continue;
          for (let i = 0; i < this.towers.length; i++) {
            const t = this.towers[i];
            if (t.side === e.side && t.x === e.x && t.y === e.y) mask |= 1 << i;
          }
        }
      } else {
        mask = (1 << this.towers.length) - 1;
      }
      if (mask !== this.alive) {
        this.alive = mask;
        this.placeWindows(mask);
      }
    }
    return level;
  }

  /** Free the instance buffers (the meshes' geometry and materials go with the arena). */
  dispose(): void {
    for (const m of [this.pools, this.halos, this.windows]) m.dispose();
  }
}
