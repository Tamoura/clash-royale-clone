/**
 * The shapes shots fly in (round 12): each one merged into a single draw
 * with its own ink shell, big enough to know at phone size (a tile is about
 * 20 px on a phone). The shell is the same shape grown along its normals
 * with its faces turned inside out, so only its far side shows: an outline
 * without a second draw or a second material.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { INK_COLOR } from "../../look/material";

const C = new THREE.Color();
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const P = new THREE.Vector3();

export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

/** `g` placed, unindexed and painted: `lit` lightens the faces that look up (a toon light without lights). */
export function part(g: THREE.BufferGeometry, hex: number, p: Place = {}, lit = 0.28): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  M.compose(P.set(p.x ?? 0, p.y ?? 0, p.z ?? 0), Q.setFromEuler(E.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)), S.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1));
  out.applyMatrix4(M);
  out.deleteAttribute("uv");
  const nor = out.getAttribute("normal");
  const col = new Float32Array(nor.count * 3);
  C.setHex(hex);
  for (let i = 0; i < nor.count; i++) {
    const k = 1 - lit * (nor.getY(i) > 0.25 ? 0 : nor.getY(i) > -0.35 ? 0.6 : 1);
    col[i * 3] = C.r * k;
    col[i * 3 + 1] = C.g * k;
    col[i * 3 + 2] = C.b * k;
  }
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}

/** The parts merged with an ink shell `grow` world units out. Takes the parts over. */
export function inked(parts: THREE.BufferGeometry[], grow = 0.045): THREE.BufferGeometry {
  C.setHex(INK_COLOR);
  const shells = parts.map((g) => {
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    // One smooth normal per corner, so the shell never splits at an edge.
    const at = new Map<string, [number, number, number]>();
    const key = (i: number): string => `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    for (let i = 0; i < pos.count; i++) {
      const k = key(i);
      const n = at.get(k) ?? [0, 0, 0];
      n[0] += nor.getX(i);
      n[1] += nor.getY(i);
      n[2] += nor.getZ(i);
      at.set(k, n);
    }
    const p = new Float32Array(pos.count * 3);
    const c = new Float32Array(pos.count * 3);
    for (let t = 0; t < pos.count; t += 3) {
      for (let j = 0; j < 3; j++) {
        const i = t + [0, 2, 1][j]; // turned inside out
        const n = at.get(key(i))!;
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        const o = (t + j) * 3;
        p[o] = pos.getX(i) + (n[0] / l) * grow;
        p[o + 1] = pos.getY(i) + (n[1] / l) * grow;
        p[o + 2] = pos.getZ(i) + (n[2] / l) * grow;
        c[o] = C.r;
        c[o + 1] = C.g;
        c[o + 2] = C.b;
      }
    }
    const s = new THREE.BufferGeometry();
    s.setAttribute("position", new THREE.BufferAttribute(p, 3));
    s.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    s.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return s;
  });
  const all = [...shells, ...parts];
  const out = mergeGeometries(all, false)!;
  for (const g of all) g.dispose();
  return out;
}

/** A ball with a lit cap toward the sky and a small shine (a cannonball, a magic orb). */
export function ballShape(r: number, color: number): THREE.BufferGeometry {
  C.setHex(color).lerp(new THREE.Color(0xffffff), 0.55);
  const shine = C.getHex();
  return inked([
    part(new THREE.SphereGeometry(r, 12, 9), color, {}, 0.42),
    part(new THREE.SphereGeometry(r * 0.34, 8, 6), shine, { x: -r * 0.3, y: r * 0.68, z: r * 0.32 }, 0),
  ]);
}

/** A stubby round-nosed bullet flying along +z: a brass case and a pale nose. */
export function bulletShape(r: number): THREE.BufferGeometry {
  return inked([
    part(new THREE.CylinderGeometry(r, r * 0.92, r * 2.2, 9), 0xe0a23a, { rx: Math.PI / 2, z: -r * 0.7 }),
    part(new THREE.SphereGeometry(r, 9, 7), 0xffe6a8, { z: r * 0.4, sz: 1.5 }),
  ], 0.05);
}

/** A double axe lying flat (it whirls about y): a wrapped haft and two broad wedge blades. */
export function axeShape(size: number, steel: number): THREE.BufferGeometry {
  const blade = (side: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    s.moveTo(0.1, -0.13);
    s.lineTo(0.78, -0.52);
    s.quadraticCurveTo(1.0, 0, 0.78, 0.52);
    s.lineTo(0.1, 0.13);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 5 });
    return part(g, steel, { rx: -Math.PI / 2, ry: side > 0 ? 0 : Math.PI, y: side > 0 ? -0.06 * size : -0.06 * size, z: 0.62 * size, sx: size, sy: size, sz: size }, 0.2);
  };
  return inked([
    part(new THREE.CylinderGeometry(0.09 * size, 0.09 * size, 2.1 * size, 7), 0x8a5a34, { rx: Math.PI / 2 }),
    part(new THREE.CylinderGeometry(0.115 * size, 0.115 * size, 0.4 * size, 7), 0xd8a03c, { rx: Math.PI / 2, z: -0.72 * size }),
    blade(1),
    blade(-1),
  ], 0.05);
}

/** A chunky bone (it tumbles): a shaft with two round knobs at each end. */
export function boneShape(size: number, color: number): THREE.BufferGeometry {
  const parts = [part(new THREE.CylinderGeometry(size * 0.2, size * 0.2, size * 1.5, 7), color, { rx: Math.PI / 2 })];
  for (const z of [-1, 1]) for (const x of [-1, 1]) parts.push(part(new THREE.SphereGeometry(size * 0.32, 8, 6), color, { x: x * size * 0.26, z: z * size * 0.8 }));
  return inked(parts);
}

/** A flight feather flying point first along +z: a pale quill and a brown vane with a cream bar. */
export function quillShape(size: number, color: number): THREE.BufferGeometry {
  const leaf = (w: number, l: number, hex: number, y: number, z: number): THREE.BufferGeometry =>
    part(new THREE.SphereGeometry(size, 9, 6), hex, { y, z, sx: w, sy: 0.12, sz: l });
  return inked([
    leaf(0.42, 1.25, color, 0, -size * 0.35),
    leaf(0.43, 0.3, 0xf0dcae, 0.012, -size * 0.75),
    part(new THREE.ConeGeometry(size * 0.12, size * 1.1, 6), 0xf6ecd2, { rx: Math.PI / 2, z: size * 1.2 }),
  ], 0.04);
}

/** An arrow, big enough to follow on a phone: a stout shaft, a broad steel head and three swept feathers. */
export function arrowShape(shaft: number, fletch: number, length: number): THREE.BufferGeometry {
  const parts = [
    part(new THREE.CylinderGeometry(0.06, 0.06, length, 7), shaft, { rx: Math.PI / 2 }),
    part(new THREE.OctahedronGeometry(0.18), 0xc3ccd8, { z: length / 2 + 0.08, sx: 0.95, sy: 0.6, sz: 1.8 }, 0.35),
  ];
  // A feather: long along the shaft, swept back to a slanted end.
  const fin = new THREE.Shape();
  fin.moveTo(0.2, 0);
  fin.lineTo(-0.14, 0.17);
  fin.lineTo(-0.3, 0.17);
  fin.lineTo(-0.2, 0);
  fin.closePath();
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: false });
    // Its length along the flight (+z), its height out from the shaft, one feather up and two to the sides.
    g.translate(0, 0.045, -0.015).rotateY(-Math.PI / 2).rotateZ((i / 3) * Math.PI * 2);
    parts.push(part(g, fletch, { z: -length / 2 + 0.2 }, 0.15));
  }
  return inked(parts, 0.04);
}

/** An ice crystal pointing along its flight, with a paler heart and two chips riding beside it. */
export function crystalShape(size: number, color: number): THREE.BufferGeometry {
  return inked([
    part(new THREE.OctahedronGeometry(size), color, { rz: Math.PI / 4, sx: 0.62, sy: 0.62, sz: 1.9 }, 0.35),
    part(new THREE.OctahedronGeometry(size * 0.5), 0xf4fcff, { y: size * 0.22, z: size * 0.35, rz: Math.PI / 4, sx: 0.7, sy: 0.7, sz: 1.7 }, 0.1),
    part(new THREE.OctahedronGeometry(size * 0.4), color, { x: size * 0.75, z: -size * 0.7, sz: 1.6 }, 0.3),
    part(new THREE.OctahedronGeometry(size * 0.34), color, { x: -size * 0.7, z: -size * 0.95, sz: 1.6 }, 0.3),
  ], 0.045);
}

/** A round ball of lightning: a deep blue ball, a pale core showing through its top and an ink shell. */
export function sparkShape(size: number, color: number): THREE.BufferGeometry {
  return inked([
    part(new THREE.SphereGeometry(size, 12, 9), color, {}, 0.45),
    part(new THREE.SphereGeometry(size * 0.62, 10, 8), 0xe6faff, { y: size * 0.45, z: size * 0.28 }, 0),
  ], 0.05);
}
