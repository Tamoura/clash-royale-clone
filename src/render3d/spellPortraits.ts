/**
 * The spell cards' 3D pictures (S07). Each spell is posed from its own
 * battle effect, in the battle's colours, and is rendered like a troop's
 * card portrait: the same offscreen renderer, studio lights and ink
 * outline, drawn on the card's own backdrop (cardportraits.ts renders it
 * once and caches it, so menus only ever copy a finished picture).
 *
 * Classic and the Golden Age share most pictures. Two are their own:
 * Rage is a war horn bursting with sparks in Classic and a pair of war
 * drums (a naqqara) in the Golden Age, where the card is حماسة (zeal);
 * Heal is a glowing plus in Classic, as the battle's heal floats them,
 * and a physician's flask with herbs in the Golden Age (شفاء). No picture
 * carries a rune circle, a magic sign, a star, a crescent or any writing,
 * in either edition. (An ice caltrop for the Golden Freeze, حسك, was tried
 * and dropped: four ice spikes seen from the front read as a star. Both
 * editions show the ice crystals the battle's freeze is made of.)
 *
 * Every builder only makes meshes; nothing here touches the battle.
 */
import * as THREE from "three";
import type { CardId } from "../game/cards";
import { buildCometRock, outlineRig, toon } from "./characters3d";
import { teamColor } from "./teamColors";
import type { TeamPalette } from "../ui/prefs";

/** A posed spell, ready for the portrait camera. */
export interface SpellSubject {
  group: THREE.Group;
  /**
   * How the camera frames it. "height": the troop portrait's framing for a
   * subject this tall (the Comet's, unchanged). "fit": the camera fits the
   * subject's bounds so it fills the card and stays inside the hand's and
   * the Next card's narrower crop.
   */
  frame: "height" | "fit";
  height: number;
  /** Camera elevation in degrees for a "fit" frame (0: straight on). */
  tilt: number;
}

/** The spells that get a 3D picture (every spell card). */
export const SPELL_PICTURES = [
  "fireball",
  "arrows",
  "zap",
  "rage",
  "freeze",
  "heal",
  "tornado",
  "mirror",
  "skeleton-barrel",
  "comet",
] as const satisfies readonly CardId[];

// ---- Battle colours (scene/fx/atlas.ts and scene/fx/spells.ts) -----------------

/** The fireball's three flame tones and its hot core (the flame petal cell). */
export const FLAME = { rim: 0xd8431c, body: 0xff9a2e, core: 0xffe46b, hot: 0xfff2c4 } as const;
/** The fireball's smoke ribbon. */
export const SMOKE = { dark: 0x5e544d, light: 0x6c6058 } as const;
/** The battle arrow: cream feathers, a dark wood shaft, a steel head. */
export const ARROW = { feather: 0xe8dcc0, shaft: 0x7a5030, head: 0xa9b4c0 } as const;
/** The Zap bolt: a pale electric core in a saturated blue halo, and its flash. */
export const BOLT = { core: 0xd2ecff, side: 0x3d93ff, halo: 0x2f8dff, flash: 0xa9dcff } as const;
/** Freeze: the ice of the dome and the frost. */
export const ICE = { body: 0x9fe0ff, deep: 0x5fb8e8, frost: 0xe6f7ff } as const;
/** Heal: the plus signs and the glow they float up from. */
export const HEAL = { plus: 0x8ff0b4, face: 0xe6fff0, glow: 0x6ee7a0 } as const;
/** Tornado: the swirl's light and dark greys. */
export const SWIRL = { light: 0xe4ebf4, dark: 0xaab4c2, dust: 0xc8b896 } as const;
/** Brass for the Classic horn, copper and skin for the Golden drums. */
export const BRASS = { body: 0xe3aa3e, band: 0xa8731f, mouth: 0x4a2e10, spark: 0xffe46b, ember: 0xffb43a } as const;
export const DRUM = { bowl: 0xc4733c, head: 0xf2e2c0, rim: 0x6b3a1e, lace: 0x8a2e22, stick: 0x8a5a30 } as const;
/** The physician's flask: pale glass, a herbal amber draught, a cork, herbs. */
export const FLASK = { glass: 0xd4eee6, draught: 0xd9a03e, cork: 0xa77544, cord: 0x8a3a24, leaf: 0x3f8a3a, leafLight: 0x74b04e } as const;
export const MIRROR = { frame: 0xd9a93f, back: 0xa8782a, glass: 0xb9d3f5, shine: 0xf2f8ff } as const;
export const BARREL = { wood: 0xc08a4c, hoop: 0x4a4a55, dark: 0x3a2414, bone: 0xf3eee0, eye: 0x2a2433, skin: 0xe0a070, sand: 0xe8d5a8, steel: 0xd8e2ec, spear: 0x8a5a2e } as const;

// ---- Small builders ---------------------------------------------------------------

/** Unlit flat colour (flames, sparks, glass shine): no shading, no tone mapping. */
function flat(color: number, opacity = 1): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  mat.toneMapped = false;
  return mat;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], name: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  return m;
}

/** Turn a +y-built mesh to point along `dir`. */
function alongDir(o: THREE.Object3D, dir: THREE.Vector3): void {
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
}

/**
 * A flame tongue (a teardrop): a round end of radius `r` at the origin and
 * a tip `len` up the +y axis.
 */
function teardrop(r: number, len: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.cos(a)), r * Math.sin(a)));
  }
  for (let i = 1; i <= 12; i++) {
    const s = i / 12;
    pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.pow(1 - s, 1.25) * (1 + 0.18 * Math.sin(s * Math.PI))), s * len));
  }
  return new THREE.LatheGeometry(pts, 24);
}

/** A tube along `curve` whose radius follows `radius(t)` (a horn: thin mouthpiece, flared bell). */
function hornGeometry(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, seg = 40, ring = 20): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radius(t);
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z));
      uv.push(j / ring, t);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j;
      const b = a + ring + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A short spark streak (a capsule) from `from`, `len` long along `dir`. */
function streak(from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, color: number): THREE.Mesh {
  const m = mesh(new THREE.CapsuleGeometry(r, len, 3, 8), flat(color), "spark");
  const d = dir.clone().normalize();
  alongDir(m, d);
  m.position.copy(from).addScaledVector(d, len / 2 + r);
  return m;
}

/** A burst of spark streaks and dots fanning out of `at` around `dir`. */
function sparkBurst(g: THREE.Group, at: THREE.Vector3, dir: THREE.Vector3, spread: number, scale = 1): void {
  const d = dir.clone().normalize();
  const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize();
  const fan = [-1, -0.5, 0, 0.5, 1];
  fan.forEach((f, i) => {
    const a = f * spread;
    const v = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    v.z += (i % 2 ? 0.25 : -0.1);
    const start = at.clone().addScaledVector(v, 0.05 * scale);
    const len = (i === 2 ? 0.34 : i % 2 ? 0.24 : 0.3) * scale;
    g.add(streak(start, v, len, 0.042 * scale, i % 2 ? BRASS.ember : BRASS.spark));
  });
  for (const [f, dist, r] of [[-0.75, 0.52, 0.05], [0.25, 0.6, 0.045], [0.8, 0.46, 0.04], [-0.2, 0.68, 0.035]] as const) {
    const a = f * spread;
    const v = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    const dot = mesh(new THREE.SphereGeometry(r * scale, 10, 8), flat(BRASS.spark), "spark");
    dot.position.copy(at).addScaledVector(v, dist * scale);
    g.add(dot);
  }
}

// ---- The pictures ------------------------------------------------------------------

/**
 * Fireball: the battle's falling comet, a hot core in a three-tone toon
 * flame streaming up and to the right, shedding its smoke ribbon. The
 * ribbon's dark puffs and the ink round the flame keep it from melting
 * into the orange card at the Next card's size.
 */
function fireball(): SpellSubject {
  const g = new THREE.Group();
  g.name = "fireball";
  const dir = new THREE.Vector3(1, 1.05, -0.3).normalize(); // where it came from
  const solid = new THREE.Group();
  // The smoke ribbon: soft flat puffs (unlined, like the battle's smoke
  // sprites) shrinking back along the flight path into one ribbon.
  const puffs: [number, number, number][] = [[0.82, 0.25, 0.03], [1.02, 0.22, -0.04], [1.2, 0.18, 0.02], [1.36, 0.14, -0.02], [1.49, 0.1, 0.01]];
  puffs.forEach(([d, r, w], i) => {
    const p = mesh(new THREE.SphereGeometry(r, 18, 12), flat(i % 2 ? SMOKE.light : SMOKE.dark), "fireball-ribbon");
    p.position.copy(dir).multiplyScalar(d);
    p.position.x += w;
    p.position.y -= w;
    p.position.z -= 0.3 + i * 0.02;
    g.add(p);
  });
  // The outer flame, with two side tongues (the battle's pinwheel of petals).
  const outer = mesh(teardrop(0.5, 1.15), flat(FLAME.rim), "fireball-flame");
  alongDir(outer, dir);
  solid.add(outer);
  for (const turn of [-0.55, 0.55]) {
    const tongue = mesh(teardrop(0.3, 0.86), flat(FLAME.rim), "fireball-flame");
    const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), turn);
    alongDir(tongue, d);
    tongue.position.copy(d).multiplyScalar(0.16);
    solid.add(tongue);
  }
  outlineRig(solid);
  g.add(solid);
  // The inner tones paint over the outer flame like the battle's petal
  // (each a little forward along the dive), then the hot core.
  const layer = (r: number, len: number, color: number, fwd: number, order: number): void => {
    const mat = flat(color);
    mat.depthTest = false;
    const m = mesh(teardrop(r, len), mat, "fireball-flame");
    alongDir(m, dir);
    m.position.copy(dir).multiplyScalar(-fwd);
    m.renderOrder = order;
    g.add(m);
  };
  layer(0.38, 0.88, FLAME.body, 0.07, 1);
  layer(0.26, 0.58, FLAME.core, 0.14, 2);
  const coreMat = flat(FLAME.hot);
  coreMat.depthTest = false;
  const core = mesh(new THREE.SphereGeometry(0.15, 16, 12), coreMat, "fireball-core");
  core.position.copy(dir).multiplyScalar(-0.15);
  core.renderOrder = 3;
  g.add(core);
  // Embers along the ribbon.
  for (const [d, w, r] of [[0.75, 0.32, 0.045], [1.05, -0.3, 0.04], [1.35, 0.3, 0.035]] as const) {
    const e = mesh(new THREE.SphereGeometry(r, 10, 8), flat(FLAME.core), "fireball-ember");
    e.position.copy(dir).multiplyScalar(d);
    e.position.x -= w;
    e.position.y += w;
    g.add(e);
  }
  return { group: g, frame: "fit", height: 0, tilt: 6 };
}

/** One battle arrow along +y, tip up: steel head, dark shaft, cream feathers. */
function arrowRig(): THREE.Group {
  const a = new THREE.Group();
  a.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 10), toon(ARROW.shaft), "arrow-shaft"));
  const head = mesh(new THREE.ConeGeometry(0.17, 0.36, 4), toon(ARROW.head), "arrow-head");
  head.scale.z = 0.45;
  head.position.y = 0.55 + 0.16;
  a.add(head);
  const feather = new THREE.Shape();
  feather.moveTo(0, 0);
  feather.lineTo(0.17, -0.1);
  feather.lineTo(0.17, -0.36);
  feather.lineTo(0, -0.3);
  feather.closePath();
  const fgeo = (): THREE.BufferGeometry => new THREE.ExtrudeGeometry(feather, { depth: 0.024, bevelEnabled: false });
  for (let i = 0; i < 3; i++) {
    const f = mesh(fgeo(), toon(ARROW.feather), "arrow-feather");
    const holder = new THREE.Group();
    holder.rotation.y = (i / 3) * Math.PI * 2 + 0.4;
    f.position.set(0.04, -0.2, -0.012);
    holder.position.y = -0.2;
    holder.add(f);
    a.add(holder);
  }
  return a;
}

/** Arrows: a volley of three of the battle's arrows diving down to the left. */
function arrows(): SpellSubject {
  const g = new THREE.Group();
  g.name = "arrows";
  const dive = -2.45; // radians about z: the tips point down and to the left
  const across = new THREE.Vector3(Math.cos(dive), Math.sin(dive), 0); // perpendicular to the flight
  const placed: [number, number, number, number][] = [
    // offset across, along, depth, fan
    [-0.34, 0.12, -0.1, 0.06],
    [0, -0.08, 0.1, 0],
    [0.34, 0.1, 0, -0.06],
  ];
  const along = new THREE.Vector3(-Math.sin(dive), Math.cos(dive), 0);
  for (const [o, l, z, fan] of placed) {
    const a = arrowRig();
    a.rotation.z = dive + fan;
    a.rotation.y = 0.0;
    a.position.copy(across).multiplyScalar(o).addScaledVector(along, l);
    a.position.z = z;
    g.add(a);
  }
  outlineRig(g);
  return { group: g, frame: "fit", height: 0, tilt: 4 };
}

/** Zap: the battle's bolt, a pale electric core in a blue halo, striking a flash on the ground. */
function zap(): SpellSubject {
  const g = new THREE.Group();
  g.name = "zap";
  const shape = new THREE.Shape();
  const pts: [number, number][] = [[0.2, 0.7], [-0.24, 0.02], [0.02, 0.04], [-0.18, -0.7], [0.3, 0.1], [0.04, 0.08], [0.32, 0.7]];
  shape.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) shape.lineTo(x, y);
  shape.closePath();
  const bolt = mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 }),
    [flat(BOLT.core), flat(BOLT.side)],
    "zap-bolt",
  );
  const boltGroup = new THREE.Group();
  boltGroup.add(bolt);
  boltGroup.rotation.set(0, 0.42, -0.08);
  outlineRig(boltGroup);
  g.add(boltGroup);
  // The halo: the bolt's shape again, larger, behind it.
  const halo = mesh(new THREE.ShapeGeometry(shape), flat(BOLT.halo, 0.5), "zap-halo");
  halo.scale.setScalar(1.22);
  halo.position.set(0.0, 0, -0.12);
  halo.rotation.copy(boltGroup.rotation);
  g.add(halo);
  // The flash where it strikes, flat on the ground, and a few sparks.
  const tip = new THREE.Vector3(-0.18, -0.72, 0.05).applyEuler(boltGroup.rotation);
  const flash = mesh(new THREE.CircleGeometry(0.42, 32), flat(BOLT.flash, 0.8), "zap-flash");
  flash.rotation.x = -Math.PI / 2;
  flash.position.set(tip.x, tip.y - 0.02, tip.z);
  g.add(flash);
  const ring = mesh(new THREE.TorusGeometry(0.5, 0.035, 6, 40), flat(BOLT.halo), "zap-ring");
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(flash.position);
  g.add(ring);
  for (const [x, y, r] of [[-0.42, -0.5, 0.045], [0.12, -0.46, 0.04], [-0.3, -0.32, 0.035], [0.2, -0.62, 0.035]] as const) {
    const s = mesh(new THREE.SphereGeometry(r, 10, 8), flat(BOLT.core), "zap-spark");
    s.position.set(tip.x + x + 0.18, y, 0.2);
    g.add(s);
  }
  return { group: g, frame: "fit", height: 0, tilt: 12 };
}

/**
 * Classic Rage: a brass war horn sounding the charge, bursting with sparks
 * (our own picture: no bottle, no potion, no angry face). Its cord and
 * tassel are your team's colour, like a troop's team piece.
 */
function rageHorn(team: number): SpellSubject {
  const g = new THREE.Group();
  g.name = "rage-horn";
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-0.62, -0.34, 0),
    new THREE.Vector3(-0.22, -0.66, 0.06),
    new THREE.Vector3(0.12, -0.52, 0.08),
    new THREE.Vector3(0.42, 0.1, 0.04),
  );
  const radius = (t: number): number => 0.07 + 0.09 * t + 0.26 * Math.pow(t, 4);
  const solid = new THREE.Group();
  solid.add(mesh(hornGeometry(curve, radius), toon(BRASS.body), "horn"));
  const frames = curve.computeFrenetFrames(40, false);
  const ringAt = (t: number, grow: number, color: number, tube: number, name: string): THREE.Mesh => {
    const i = Math.round(t * 40);
    const P = curve.getPointAt(t);
    const m = mesh(new THREE.TorusGeometry(radius(t) + grow, tube, 8, 28), toon(color), name);
    m.position.copy(P);
    alongDir(m, frames.tangents[i]);
    m.rotateX(Math.PI / 2); // the torus lies across the tube
    return m;
  };
  solid.add(ringAt(1, 0, BRASS.body, 0.035, "horn-rim"));
  solid.add(ringAt(0.36, 0.012, BRASS.band, 0.03, "horn-band"));
  solid.add(ringAt(0.72, 0.012, BRASS.band, 0.03, "horn-band"));
  solid.add(ringAt(0.02, 0.02, BRASS.band, 0.03, "horn-mouthpiece"));
  // The team cord slung between the bands, and its tassel.
  const a = curve.getPointAt(0.36);
  const b = curve.getPointAt(0.72);
  const cordCurve = new THREE.QuadraticBezierCurve3(a.clone().setY(a.y - 0.06), new THREE.Vector3((a.x + b.x) / 2, Math.min(a.y, b.y) - 0.3, 0.12), b.clone().setY(b.y - 0.1));
  const cord = mesh(new THREE.TubeGeometry(cordCurve, 16, 0.03, 6), toon(team), "team");
  solid.add(cord);
  const knot = cordCurve.getPoint(0.5);
  const tassel = mesh(new THREE.ConeGeometry(0.075, 0.2, 10), toon(team), "team");
  tassel.position.set(knot.x, knot.y - 0.1, knot.z);
  solid.add(tassel);
  outlineRig(solid);
  g.add(solid);
  // The bell's dark throat, and the burst of sparks it sounds.
  const end = frames.tangents[40].clone();
  const bell = curve.getPointAt(1);
  const throat = mesh(new THREE.CircleGeometry(radius(1) * 0.92, 28), flat(BRASS.mouth), "horn-throat");
  throat.position.copy(bell).addScaledVector(end, -0.01);
  throat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), end);
  g.add(throat);
  sparkBurst(g, bell.clone().addScaledVector(end, 0.12), end, 0.85, 1.15);
  return { group: g, frame: "fit", height: 0, tilt: 8 };
}

/** One kettle drum of the naqqara: a copper bowl, a cream skin head, lacing and a team band. */
function kettleDrum(r: number, team: number): THREE.Group {
  const d = new THREE.Group();
  const bowl = mesh(new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(DRUM.bowl), "drum-bowl");
  bowl.scale.y = 0.9;
  d.add(bowl);
  const head = mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.04, 32), toon(DRUM.head), "drum-head");
  head.position.y = 0.02;
  d.add(head);
  const rim = mesh(new THREE.TorusGeometry(r * 1.03, 0.032, 8, 32), toon(DRUM.rim), "drum-rim");
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.0;
  d.add(rim);
  const band = mesh(new THREE.TorusGeometry(r * 0.82, 0.05, 8, 32), toon(team), "team");
  band.rotation.x = Math.PI / 2;
  band.position.y = -r * 0.5;
  d.add(band);
  // Lacing from the rim down to the foot.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const top = new THREE.Vector3(Math.cos(a) * r * 1.0, -0.01, Math.sin(a) * r * 1.0);
    const foot = new THREE.Vector3(Math.cos(a + 0.3) * r * 0.25, -r * 0.88, Math.sin(a + 0.3) * r * 0.25);
    const mid = top.clone().lerp(foot, 0.5).multiplyScalar(1.12);
    const lace = mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(top, mid, foot), 6, 0.012, 4), toon(DRUM.lace), "drum-lace");
    d.add(lace);
  }
  return d;
}

/** A drumstick along +y with a round beater end at the top. */
function drumstick(): THREE.Group {
  const s = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.64, 10), toon(DRUM.stick), "drum-stick");
  s.add(shaft);
  const knob = mesh(new THREE.SphereGeometry(0.07, 14, 10), toon(DRUM.stick), "drum-stick");
  knob.position.y = 0.33;
  s.add(knob);
  return s;
}

/**
 * Golden Age Rage (حماسة, zeal): a naqqara, the pair of small war drums,
 * with two sticks mid-beat and a burst of sparks off the bigger drum's skin.
 * Each bowl wears a band of your team's colour.
 */
function rageNaqqara(team: number): SpellSubject {
  const g = new THREE.Group();
  g.name = "rage-naqqara";
  const solid = new THREE.Group();
  // The big drum in front, the small one behind it and a little higher (on
  // its stand), so the pair makes a compact picture.
  const big = kettleDrum(0.5, team);
  big.position.set(-0.12, 0, 0.15);
  solid.add(big);
  const small = kettleDrum(0.38, team);
  small.position.set(0.38, 0.12, -0.42);
  solid.add(small);
  // One stick striking the big drum, one raised over the small one for the next beat.
  const strike = drumstick(); // its beater end on the big drum's skin
  strike.rotation.set(0.25, 0, 2.53);
  strike.position.set(-0.06, 0.31, 0.3);
  solid.add(strike);
  const raised = drumstick();
  raised.rotation.set(-0.2, 0, 0.3);
  raised.position.set(0.45, 0.62, -0.25);
  solid.add(raised);
  outlineRig(solid);
  g.add(solid);
  sparkBurst(g, new THREE.Vector3(-0.3, 0.12, 0.4), new THREE.Vector3(-0.55, 1, 0.3), 0.8, 0.85);
  return { group: g, frame: "fit", height: 0, tilt: 26 };
}

/** One ice crystal along +y: a hexagonal prism with a pointed tip and a shine. */
function crystal(r: number, h: number, tip: number): THREE.Group {
  const c = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(r, r * 0.9, h, 6), toon(ICE.body), "ice");
  body.position.y = h / 2;
  c.add(body);
  const point = mesh(new THREE.ConeGeometry(r, tip, 6), toon(ICE.body), "ice");
  point.position.y = h + tip / 2;
  c.add(point);
  const shine = mesh(new THREE.BoxGeometry(r * 0.28, h * 0.8, 0.01), flat(ICE.frost, 0.85), "ice-shine");
  shine.position.set(-r * 0.32, h * 0.5, r * 0.82);
  c.add(shine);
  return c;
}

/** Classic Freeze: a cluster of ice crystals rising from a frosted mound, a little snow round it. */
function freezeCrystals(): SpellSubject {
  const g = new THREE.Group();
  g.name = "freeze";
  const solid = new THREE.Group();
  const mound = mesh(new THREE.SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), toon(ICE.frost), "frost");
  mound.scale.y = 0.32;
  solid.add(mound);
  const parts: [number, number, number, number, number, number, number][] = [
    // r, h, tip, x, z, tilt z, tilt x
    [0.2, 0.72, 0.3, 0, 0, 0.04, 0.05],
    [0.14, 0.44, 0.22, -0.3, 0.06, 0.48, 0.1],
    [0.15, 0.5, 0.24, 0.3, 0.02, -0.5, 0.05],
    [0.1, 0.28, 0.16, 0.12, 0.3, -0.25, 0.6],
    [0.09, 0.24, 0.14, -0.18, 0.28, 0.3, 0.55],
  ];
  for (const [r, h, tip, x, z, tz, tx] of parts) {
    const c = crystal(r, h, tip);
    c.position.set(x, 0.05, z);
    c.rotation.set(tx, 0.4, tz);
    solid.add(c);
  }
  outlineRig(solid);
  g.add(solid);
  snow(g, [[-0.55, 0.75], [0.5, 0.95], [0.62, 0.45], [-0.45, 1.05], [-0.68, 0.38]]);
  return { group: g, frame: "fit", height: 0, tilt: 14 };
}

function snow(g: THREE.Group, at: readonly (readonly [number, number])[]): void {
  at.forEach(([x, y], i) => {
    const s = mesh(new THREE.SphereGeometry(i % 2 ? 0.045 : 0.06, 10, 8), flat(ICE.frost), "snow");
    s.position.set(x, y, 0.2);
    g.add(s);
  });
}

/** A rounded plus sign, extruded. */
function plusGeometry(arm: number, w: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const r = w * 0.32; // rounded ends
  const h = w / 2;
  s.moveTo(-h, arm - r);
  s.quadraticCurveTo(-h, arm, -h + r, arm);
  s.lineTo(h - r, arm);
  s.quadraticCurveTo(h, arm, h, arm - r);
  s.lineTo(h, h);
  s.lineTo(arm - r, h);
  s.quadraticCurveTo(arm, h, arm, h - r);
  s.lineTo(arm, -h + r);
  s.quadraticCurveTo(arm, -h, arm - r, -h);
  s.lineTo(h, -h);
  s.lineTo(h, -arm + r);
  s.quadraticCurveTo(h, -arm, h - r, -arm);
  s.lineTo(-h + r, -arm);
  s.quadraticCurveTo(-h, -arm, -h, -arm + r);
  s.lineTo(-h, -h);
  s.lineTo(-arm + r, -h);
  s.quadraticCurveTo(-arm, -h, -arm, -h + r);
  s.lineTo(-arm, h - r);
  s.quadraticCurveTo(-arm, h, -arm + r, h);
  s.lineTo(-h, h);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: w * 0.08, bevelSegments: 2 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Classic Heal: the battle's plus signs floating up off its green glow. */
function healPlus(): SpellSubject {
  const g = new THREE.Group();
  g.name = "heal";
  const solid = new THREE.Group();
  const big = mesh(plusGeometry(0.4, 0.3, 0.16), [toon(HEAL.face), toon(HEAL.plus)], "heal-plus");
  big.position.set(0, 0.5, 0.05);
  big.rotation.set(-0.12, 0.3, 0.05);
  solid.add(big);
  for (const [x, y, s, rz] of [[-0.52, 0.98, 0.42, 0.2], [0.55, 0.88, 0.34, -0.18]] as const) {
    const p = mesh(plusGeometry(0.4, 0.3, 0.16), [toon(HEAL.face), toon(HEAL.plus)], "heal-plus");
    p.scale.setScalar(s);
    p.position.set(x, y, -0.1);
    p.rotation.set(0, 0.3, rz);
    solid.add(p);
  }
  outlineRig(solid);
  g.add(solid);
  const glow = mesh(new THREE.CircleGeometry(0.62, 36), flat(HEAL.glow, 0.55), "heal-glow");
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.02;
  g.add(glow);
  const ring = mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 48), flat(HEAL.face), "heal-ring");
  ring.rotation.x = -Math.PI / 2;
  g.add(ring);
  return { group: g, frame: "fit", height: 0, tilt: 16 };
}

/** A sprig of herb: a stem with pairs of leaves, along +y. */
function herbSprig(len: number, leaf: number, color: number): THREE.Group {
  const s = new THREE.Group();
  const stem = mesh(new THREE.CylinderGeometry(0.014, 0.018, len, 6), toon(0x4f6e2a), "herb-stem");
  stem.position.y = len / 2;
  s.add(stem);
  const leaves = 4;
  for (let i = 0; i < leaves; i++) {
    const y = len * (0.3 + (i / leaves) * 0.72);
    for (const side of i === leaves - 1 ? [0] : [-1, 1]) {
      const l = mesh(new THREE.SphereGeometry(leaf, 12, 8), toon(color), "herb-leaf");
      l.scale.set(0.55, 1.3, 0.25);
      l.position.set(side * leaf * 0.9, y + (side ? 0 : leaf * 0.9), 0);
      l.rotation.z = side * -0.9;
      s.add(l);
    }
  }
  return s;
}

/**
 * Golden Age Heal (شفاء): a physician's flask, a round glass flask of a
 * herbal amber draught with a cork and a tied cord, herbs tucked behind
 * it and a small tied bundle at its foot. Nothing glows or bubbles: it is
 * medicine, not a potion.
 */
function healFlask(): SpellSubject {
  const g = new THREE.Group();
  g.name = "heal-flask";
  const solid = new THREE.Group();
  // The flask's profile: a round belly, a neck and a lip. The belly below
  // the draught's line is the amber draught seen through the glass, the
  // rest is pale glass (two lathes on one profile).
  const R = 0.4;
  const line = Math.asin(0.06 / R); // the draught stands a little over the belly's widest
  const belly = (a0: number, a1: number, n: number): THREE.Vector2[] => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (a1 - a0);
      pts.push(new THREE.Vector2(Math.max(1e-4, R * Math.cos(a)), R + R * Math.sin(a)));
    }
    return pts;
  };
  const draught = mesh(new THREE.LatheGeometry(belly(-Math.PI / 2, line, 12), 32), toon(FLASK.draught), "flask-draught");
  solid.add(draught);
  const glassPts = belly(line, Math.PI * 0.36, 8);
  glassPts.push(new THREE.Vector2(0.1, R * 2 + 0.04));
  glassPts.push(new THREE.Vector2(0.095, R * 2 + 0.3));
  glassPts.push(new THREE.Vector2(0.13, R * 2 + 0.33));
  glassPts.push(new THREE.Vector2(0.13, R * 2 + 0.38));
  glassPts.push(new THREE.Vector2(0.09, R * 2 + 0.38));
  solid.add(mesh(new THREE.LatheGeometry(glassPts, 32), toon(FLASK.glass), "flask-glass"));
  const cork = mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.16, 14), toon(FLASK.cork), "flask-cork");
  cork.position.y = R * 2 + 0.42;
  solid.add(cork);
  const cord = mesh(new THREE.TorusGeometry(0.105, 0.022, 6, 20), toon(FLASK.cord), "flask-cord");
  cord.rotation.x = Math.PI / 2;
  cord.position.y = R * 2 + 0.12;
  solid.add(cord);
  // Herbs tucked behind the flask, and a tied bundle at its foot.
  const sprigs: [number, number, number, number, number][] = [
    [-0.28, -0.22, 1.05, 0.35, FLASK.leaf],
    [0.3, -0.2, 0.92, -0.4, FLASK.leafLight],
    [-0.02, -0.28, 1.2, 0.05, FLASK.leaf],
  ];
  for (const [x, z, len, rz, color] of sprigs) {
    const s = herbSprig(len, 0.075, color);
    s.position.set(x, 0.05, z);
    s.rotation.z = rz;
    solid.add(s);
  }
  const bundle = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const s = herbSprig(0.55, 0.06, i === 1 ? FLASK.leafLight : FLASK.leaf);
    s.rotation.z = -Math.PI / 2 + (i - 1) * 0.22;
    bundle.add(s);
  }
  const tie = mesh(new THREE.TorusGeometry(0.04, 0.016, 6, 14), toon(FLASK.cord), "herb-tie");
  tie.position.x = 0.1;
  tie.rotation.y = Math.PI / 2;
  bundle.add(tie);
  bundle.position.set(-0.32, 0.06, 0.42);
  bundle.rotation.y = -0.35;
  solid.add(bundle);
  outlineRig(solid);
  g.add(solid);
  // The glass's shine: two soft streaks on the belly (unlined).
  for (const [x, y, h, w] of [[-0.2, R + 0.12, 0.26, 0.05], [-0.1, R + 0.3, 0.1, 0.035]] as const) {
    const shine = mesh(new THREE.CapsuleGeometry(w, h, 3, 8), flat(0xffffff, 0.75), "flask-shine");
    shine.position.set(x, y, R * 0.92);
    shine.rotation.z = 0.5;
    g.add(shine);
  }
  return { group: g, frame: "fit", height: 0, tilt: 10 };
}

/** Tornado: the battle's swirl, a twisting funnel of grey rings with dust and a little debris. */
function tornado(): SpellSubject {
  const g = new THREE.Group();
  g.name = "tornado";
  const solid = new THREE.Group();
  const rings = 7;
  for (let i = 0; i < rings; i++) {
    const f = i / (rings - 1);
    const R = 0.12 + 0.5 * Math.pow(f, 1.15);
    const tube = 0.06 + 0.06 * f;
    const ring = mesh(new THREE.TorusGeometry(R, tube, 10, 36), toon(i % 2 ? SWIRL.dark : SWIRL.light), "tornado-ring");
    ring.rotation.x = Math.PI / 2 - 0.32;
    ring.rotation.y = (i % 2 ? 0.1 : -0.1);
    ring.position.set(Math.sin(f * 3.2) * 0.12, 0.08 + f * 1.25, 0);
    solid.add(ring);
  }
  for (const [x, y, r] of [[-0.3, 0.02, 0.13], [0.26, 0.0, 0.11], [0.02, -0.04, 0.15]] as const) {
    const puff = mesh(new THREE.IcosahedronGeometry(r, 2), toon(SWIRL.dust), "tornado-dust");
    puff.position.set(x, y, 0.12);
    solid.add(puff);
  }
  // Debris caught in the swirl: a plank and two pebbles.
  const plank = mesh(new THREE.BoxGeometry(0.26, 0.06, 0.05), toon(0x9a6a3e), "tornado-debris");
  plank.position.set(0.6, 1.0, 0.15);
  plank.rotation.z = 0.7;
  solid.add(plank);
  for (const [x, y, r] of [[-0.62, 0.78, 0.07], [0.5, 0.48, 0.06]] as const) {
    const p = mesh(new THREE.IcosahedronGeometry(r, 0), toon(0x7d7468), "tornado-debris");
    p.position.set(x, y, 0.15);
    solid.add(p);
  }
  outlineRig(solid);
  g.add(solid);
  return { group: g, frame: "fit", height: 0, tilt: 8 };
}

/** Mirror: a gold hand mirror with a bright shine across its glass. */
function mirror(): SpellSubject {
  const g = new THREE.Group();
  g.name = "mirror";
  const solid = new THREE.Group();
  const face = new THREE.Group();
  const back = mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 40), toon(MIRROR.back), "mirror-back");
  back.rotation.x = Math.PI / 2;
  back.position.z = -0.04;
  face.add(back);
  const frame = mesh(new THREE.TorusGeometry(0.44, 0.07, 12, 40), toon(MIRROR.frame), "mirror-frame");
  face.add(frame);
  const glass = mesh(new THREE.CircleGeometry(0.4, 40), toon(MIRROR.glass), "mirror-glass");
  glass.position.z = 0.0;
  face.add(glass);
  face.scale.set(0.88, 1.08, 1);
  solid.add(face);
  const handle = mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.52, 14), toon(MIRROR.frame), "mirror-handle");
  handle.position.y = -0.47 * 1.08 - 0.26;
  solid.add(handle);
  const collar = mesh(new THREE.TorusGeometry(0.08, 0.03, 8, 16), toon(MIRROR.back), "mirror-collar");
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.47 * 1.08 - 0.02;
  solid.add(collar);
  const knob = mesh(new THREE.SphereGeometry(0.095, 14, 10), toon(MIRROR.frame), "mirror-knob");
  knob.position.y = handle.position.y - 0.3;
  solid.add(knob);
  outlineRig(solid);
  g.add(solid);
  // The shine: two bright streaks across the glass (unlined, drawn on it).
  for (const [x, y, h, w] of [[-0.06, 0.06, 0.4, 0.05], [0.12, -0.06, 0.24, 0.035]] as const) {
    const shine = mesh(new THREE.CapsuleGeometry(w, h, 3, 8), flat(MIRROR.shine), "mirror-shine");
    shine.position.set(x * 0.88, y * 1.08, 0.03);
    shine.rotation.z = -0.75;
    shine.scale.z = 0.2;
    g.add(shine);
  }
  g.rotation.set(0, -0.35, -0.32);
  return { group: g, frame: "fit", height: 0, tilt: 6 };
}

/** The barrel: bulging wood staves, iron hoops and a dark open top. */
function barrelRig(): { group: THREE.Group; top: number } {
  const b = new THREE.Group();
  const H = 0.82;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const y = (i / 12) * H;
    pts.push(new THREE.Vector2(0.34 + 0.08 * Math.sin((Math.PI * y) / H), y));
  }
  b.add(mesh(new THREE.LatheGeometry(pts, 28), toon(BARREL.wood), "barrel"));
  const lid = mesh(new THREE.CircleGeometry(0.35, 28), toon(BARREL.dark), "barrel-top");
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = H - 0.03;
  b.add(lid);
  for (const y of [0.1, H / 2, H - 0.1]) {
    const r = 0.34 + 0.08 * Math.sin((Math.PI * y) / H) + 0.012;
    const hoop = mesh(new THREE.TorusGeometry(r, 0.03, 6, 30), toon(BARREL.hoop), "barrel-hoop");
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    b.add(hoop);
  }
  return { group: b, top: H };
}

/**
 * Classic Bone Barrel: the barrel with one of the Bone Swarm peeking out,
 * hands on the rim, in his team bandana, and a bone flying off.
 */
function boneBarrel(team: number): SpellSubject {
  const g = new THREE.Group();
  g.name = "bone-barrel";
  const solid = new THREE.Group();
  const { group: barrel, top } = barrelRig();
  solid.add(barrel);
  const head = new THREE.Group();
  head.position.set(0, top + 0.16, 0.04);
  const skull = mesh(new THREE.SphereGeometry(0.24, 24, 18), toon(BARREL.bone), "skull");
  skull.scale.set(1, 0.95, 0.95);
  head.add(skull);
  const jaw = mesh(new THREE.SphereGeometry(0.15, 18, 12), toon(BARREL.bone), "skull-jaw");
  jaw.scale.set(1, 0.6, 0.9);
  jaw.position.set(0, -0.17, 0.04);
  head.add(jaw);
  const cap = mesh(new THREE.SphereGeometry(0.255, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.38), toon(team), "team");
  cap.rotation.x = -0.25;
  head.add(cap);
  solid.add(head);
  for (const x of [-0.26, 0.26]) {
    const hand = mesh(new THREE.SphereGeometry(0.07, 12, 10), toon(BARREL.bone), "skull-hand");
    hand.position.set(x, top + 0.02, 0.28);
    solid.add(hand);
  }
  // A bone flying off the burst.
  const bone = new THREE.Group();
  bone.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), toon(BARREL.bone), "bone"));
  for (const y of [-0.15, 0.15]) {
    for (const x of [-0.035, 0.035]) {
      const k = mesh(new THREE.SphereGeometry(0.045, 10, 8), toon(BARREL.bone), "bone");
      k.position.set(x, y, 0);
      bone.add(k);
    }
  }
  bone.position.set(0.58, top + 0.3, 0.05);
  bone.rotation.z = -0.9;
  solid.add(bone);
  outlineRig(solid);
  // Eyes: big round sockets with a glint (unlined, like every face's).
  for (const x of [-0.085, 0.085]) {
    const eye = mesh(new THREE.SphereGeometry(0.066, 14, 10), toon(BARREL.eye), "eye");
    eye.position.set(x, 0.0, 0.19);
    eye.scale.z = 0.5;
    head.add(eye);
    const glint = mesh(new THREE.SphereGeometry(0.02, 8, 6), flat(0xffffff), "eye");
    glint.position.set(x + 0.02, 0.025, 0.225);
    head.add(glint);
  }
  g.add(solid);
  g.rotation.set(0, 0.25, 0.1);
  return { group: g, frame: "fit", height: 0, tilt: 14 };
}

/**
 * Golden Age Bone Barrel (برميل المشاة): one of المشاة peeks out instead,
 * in his team turban round a sand roll, hands on the rim, spear upright.
 */
function soldierBarrel(team: number): SpellSubject {
  const g = new THREE.Group();
  g.name = "soldier-barrel";
  const solid = new THREE.Group();
  const { group: barrel, top } = barrelRig();
  solid.add(barrel);
  const head = new THREE.Group();
  head.position.set(0, top + 0.16, 0.04);
  head.add(mesh(new THREE.SphereGeometry(0.22, 24, 18), toon(BARREL.skin), "face"));
  const roll = mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 28), toon(BARREL.sand), "turban-roll");
  roll.rotation.x = Math.PI / 2 - 0.2;
  roll.position.y = 0.1;
  head.add(roll);
  const crown = mesh(new THREE.SphereGeometry(0.21, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), toon(team), "team");
  crown.position.y = 0.12;
  crown.rotation.x = -0.2;
  head.add(crown);
  solid.add(head);
  for (const x of [-0.26, 0.26]) {
    const hand = mesh(new THREE.SphereGeometry(0.07, 12, 10), toon(BARREL.skin), "hand");
    hand.position.set(x, top + 0.02, 0.28);
    solid.add(hand);
  }
  const spear = new THREE.Group();
  spear.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8), toon(BARREL.spear), "spear"));
  const tip = mesh(new THREE.ConeGeometry(0.07, 0.22, 8), toon(BARREL.steel), "spear-tip");
  tip.position.y = 0.6;
  spear.add(tip);
  spear.position.set(0.3, top + 0.2, -0.05);
  spear.rotation.z = -0.12;
  solid.add(spear);
  outlineRig(solid);
  for (const x of [-0.075, 0.075]) {
    const eye = mesh(new THREE.SphereGeometry(0.03, 10, 8), toon(BARREL.eye), "eye");
    eye.position.set(x, 0.0, 0.205);
    head.add(eye);
  }
  const smile = mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 16, Math.PI * 0.8), toon(0x8a4a30), "mouth");
  smile.rotation.z = Math.PI + Math.PI * 0.1;
  smile.position.set(0, -0.07, 0.2);
  head.add(smile);
  g.add(solid);
  g.rotation.set(0, 0.25, 0.1);
  return { group: g, frame: "fit", height: 0, tilt: 14 };
}

/**
 * The Comet's card art: the basalt rock diving toward the lower left with a
 * flame tail streaming up and right behind it (unlit glow shells, no bloom
 * here, so the bands of colour do the work) and a few embers.
 */
function comet(): SpellSubject {
  const g = new THREE.Group();
  const rock = buildCometRock(0.52);
  rock.position.set(-0.18, 0.62, 0);
  rock.rotation.set(0.4, 0.6, 0.2);
  g.add(rock);
  const tail = new THREE.Group();
  tail.position.copy(rock.position);
  tail.rotation.z = -0.75; // stream toward the upper right
  const flame = (color: number, r: number, h: number, y: number): void => {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false });
    mat.toneMapped = false;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18, 1, true), mat);
    cone.position.y = y;
    cone.rotation.x = Math.PI; // wide end at the rock
    tail.add(cone);
  };
  flame(0xff5a1f, 0.62, 1.5, 0.7);
  flame(0xff9a2a, 0.5, 1.15, 0.55);
  flame(0xffe08a, 0.36, 0.75, 0.38);
  tail.renderOrder = -1;
  g.add(tail);
  const ember = new THREE.MeshBasicMaterial({ color: 0xffc061 });
  ember.toneMapped = false;
  for (const [x, y, r] of [[0.5, 1.25, 0.05], [0.72, 1.0, 0.04], [0.3, 1.45, 0.035], [0.84, 1.36, 0.03]] as const) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), ember);
    e.position.set(x, y, 0.1);
    g.add(e);
  }
  outlineRig(rock);
  return { group: g, frame: "height", height: 1.5, tilt: 0 };
}

/**
 * The posed picture for a spell card in an edition (`arabic`: the Golden
 * Age), or null for a card that is not a spell with a picture. Team pieces
 * wear your side's colour in `palette`.
 */
export function spellSubject(id: CardId, arabic: boolean, palette: TeamPalette = "default"): SpellSubject | null {
  const team = teamColor("player", "main", palette, null);
  switch (id) {
    case "fireball":
      return fireball();
    case "arrows":
      return arrows();
    case "zap":
      return zap();
    case "rage":
      return arabic ? rageNaqqara(team) : rageHorn(team);
    case "freeze":
      return freezeCrystals();
    case "heal":
      return arabic ? healFlask() : healPlus();
    case "tornado":
      return tornado();
    case "mirror":
      return mirror();
    case "skeleton-barrel":
      return arabic ? soldierBarrel(team) : boneBarrel(team);
    case "comet":
      return comet();
    default:
      return null;
  }
}

/**
 * How much of the square picture a "fit" subject may fill (half its width
 * and height, as a share). The hand and the Next card show the middle ~72%
 * of the square's width (a 4:5 crop, zoomed in) inside a gold border, so a
 * spell keeps a little inside that.
 */
export const FIT_HALF_WIDTH = 0.6;
export const FIT_HALF_HEIGHT = 0.8;

/**
 * Point `camera` at a "fit" subject, looking down `tilt` degrees: its drawn
 * shape (every vertex, as the camera sees it) is centred and fills the
 * square picture up to FIT_HALF_WIDTH across and FIT_HALF_HEIGHT up and
 * down, so it reads as big as it can on a tile and is never cut by the
 * hand's or the Next card's narrower crop.
 */
export function fitSpellCamera(camera: THREE.PerspectiveCamera, group: THREE.Group, tilt: number): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const target = box.getCenter(new THREE.Vector3());
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const t = THREE.MathUtils.degToRad(tilt);
  const back = new THREE.Vector3(0, Math.sin(t), Math.cos(t));
  // Every drawn point (ink hulls follow their mesh's shape).
  const pts: THREE.Vector3[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === "outline") return;
    const pos = m.geometry.getAttribute("position");
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  });
  let dist = Math.max(size.x / FIT_HALF_WIDTH, size.y / FIT_HALF_HEIGHT, 0.5) / 2 / tanHalf + size.z / 2;
  const place = (): void => {
    camera.position.copy(target).addScaledVector(back, dist);
    camera.near = Math.max(0.01, dist - size.length() - 1);
    camera.far = dist + size.length() + 2;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  const p = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    place();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const q of pts) {
      p.copy(q).project(camera);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    if (!Number.isFinite(minX)) break;
    // Centre the shape, then move in or out until it meets the limits.
    const half = dist * tanHalf;
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    target.addScaledVector(right, ((minX + maxX) / 2) * half).addScaledVector(up, ((minY + maxY) / 2) * half);
    dist *= Math.max((maxX - minX) / 2 / FIT_HALF_WIDTH, (maxY - minY) / 2 / FIT_HALF_HEIGHT);
  }
  place();
}
