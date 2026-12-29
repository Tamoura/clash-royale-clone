/**
 * THE HAPPY FACE of a cast character (round 14): a big open smile and wide
 * eyes it shows for a moment (greet.ts), folded away the rest of the time.
 *
 * At battle size a head is about 24 px wide on a phone and an eye 2 px, so
 * only two things can change a face there: the MOUTH (the packs' heads have
 * none) and the size of the EYES. Brows, cheeks and lids are a pixel or
 * less: they are left as they are.
 *
 * It is part of the one baked draw. A team code below zero marks its
 * vertices: they sit at the origin, no size at all, until the unit's uFace
 * says smile.
 */
import * as THREE from "three";
import type { Variant } from "./types";

/** Team code of a face's parts (bake.ts keeps 0, 1 and 2 for cloth). */
export const FACE_CODE = -1;

/** The mouth: half as wide as `w`, its middle at `y` (rest pose, before the head grows). */
const MOUTH = { w: 0.2, y: 1.38, up: 0.06, down: 0.15 };
const DARK = 0x4a1c22;
const TEETH = 0xf4ead8;

/** A smile between two curves: `top` and `low` give its height at x = -1..1. */
function lip(top: (x: number) => number, low: (x: number) => number, n = 8, k = 1): THREE.BufferGeometry {
  const p: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = ((i / n) * 2 - 1) * k;
    p.push(x * MOUTH.w, MOUTH.y + top(x), 0, x * MOUTH.w, MOUTH.y + low(x), 0);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/** The corners turn up; the lower lip hangs in a round bow. */
const topLip = (x: number): number => MOUTH.up * (x * x * 1.3 - 0.3);
const lowLip = (x: number): number => topLip(x) - MOUTH.down * Math.sqrt(Math.max(0, 1 - x * x));

/** A wide eye over the painted one: a dark oval with a light in it. */
const EYE = { x: 0.2, y: 1.61, rx: 0.075, ry: 0.115 };
const oval = (x: number, y: number, rx: number, ry: number, lift: number): THREE.BufferGeometry => new THREE.CircleGeometry(1, 10).scale(rx, ry, 1).translate(x, y, lift);

/** A helm with nothing but dark inside it smiles in the light of its visor. */
const LIT = 0xffc04a;
const LUM = new THREE.Color();
const hollow = (v: Variant): boolean => typeof v.paint?.["0,0"] === "number" && LUM.setHex(v.paint["0,0"]).getHSL({ h: 0, s: 0, l: 0 }).l < 0.05;

/** The parts of a variant's happy face. */
export function faceParts(v: Variant): { geo: THREE.BufferGeometry; color: number }[] {
  if (hollow(v)) {
    return [...[-1, 1].map((s) => ({ geo: oval(s * EYE.x, EYE.y - 0.02, 0.07, 0.09, 0.02), color: LIT })), { geo: lip(topLip, lowLip), color: LIT }];
  }
  return [
    ...[-1, 1].flatMap((s) => [
      { geo: oval(s * EYE.x, EYE.y, EYE.rx, EYE.ry, 0), color: 0x1f1a24 },
      { geo: oval(s * EYE.x + 0.022, EYE.y + 0.042, 0.03, 0.036, 0.012), color: 0xfff6e6 },
    ]),
    { geo: lip(topLip, lowLip), color: DARK },
    { geo: lip((x) => topLip(x) - 0.006, (x) => Math.max(lowLip(x), topLip(x) - 0.052), 6, 0.86).translate(0, 0, 0.012), color: TEETH },
  ];
}

/** How far the mouth stands off the face it is laid on. */
const OFF = 0.02;

/** Lay a mouth's vertex on the front of the head baked so far (`position`, `index`): the frontmost surface at its x and y. */
export function onFace(v: THREE.Vector3, position: Float32Array, skinIndex: Uint16Array, index: readonly number[], head: number): void {
  const lift = v.z + OFF;
  let best = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i];
    if (skinIndex[a * 4] !== head) continue;
    const b = index[i + 1];
    const c = index[i + 2];
    const ax = position[a * 3];
    const ay = position[a * 3 + 1];
    const bx = position[b * 3] - ax;
    const by = position[b * 3 + 1] - ay;
    const cx = position[c * 3] - ax;
    const cy = position[c * 3 + 1] - ay;
    const d = bx * cy - by * cx;
    if (Math.abs(d) < 1e-9) continue;
    const px = v.x - ax;
    const py = v.y - ay;
    const s = (px * cy - py * cx) / d;
    const t = (bx * py - by * px) / d;
    if (s < 0 || t < 0 || s + t > 1) continue;
    const z = position[a * 3 + 2] * (1 - s - t) + position[b * 3 + 2] * s + position[c * 3 + 2] * t;
    if (z > best) best = z;
  }
  if (best > -Infinity) v.z = best + lift;
}

/** The vertex shader's share: fold the happy face away until it is wanted. */
export const FACE_VERTEX = "if (teamCode < -0.5) transformed *= uFace;";
