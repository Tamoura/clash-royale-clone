/**
 * The eyes a mood puts on a face, and the block of ice round a frozen troop
 * (anim/moods.ts): flat drawings that always face the camera, all of them in
 * ONE draw call over one small picture painted here in code. They are listed
 * afresh every frame (add) into arrays made once, so nothing is allocated
 * while a battle runs, and the draw is off when no one is in a mood.
 */
import * as THREE from "three";
import { INK_COLOR } from "../../look/material";
import type { EyeKind } from "../../anim/moods";
import type { VfxPart } from "./pool";

/** Drawings at once. */
export const FACE_CAP = 96;

/** One pair of eyes in the picture (px), four in a row; the ice block stands under them. */
const EW = 128;
const EH = 96;
export const FACE_CELLS: readonly EyeKind[] = ["wide", "tight", "happy", "swirl", "left", "right", "keen", "soot", "sootShut", "wideOdd", "sootOdd"];
const ICE = { x: 0, y: EH * 3, w: 256, h: 256 } as const;
const SIZE = { w: EW * 4, h: EH * 3 + ICE.h } as const;

/** The smudges of a sooty face: a light ash, and where they lie (from, how far, how wide; px round the middle of the eyes). */
export const SMUDGE = "#8f929c";
export const SMUDGES = [[-50, 29, 15, 5, 7], [-45, 40, 9, 3, 5], [36, 33, 15, -5, 7], [38, 43, 9, -3, 5]] as const;

const CREAM = "#f6efe0";
const ink = `#${INK_COLOR.toString(16).padStart(6, "0")}`;

/** Paint a pair of eyes round (0, 0): the left one at -28, the right one at 28. */
export function paintEyes(c: CanvasRenderingContext2D, kind: EyeKind): void {
  c.lineCap = c.lineJoin = "round";
  // A line drawn in ink over a wider cream one: it reads on soot, on steel and on skin.
  const line = (path: () => void, w = 9): void => {
    for (const [style, width] of [[CREAM, w + 9], [ink, w]] as const) {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.beginPath();
      path();
      c.stroke();
    }
  };
  const both = (draw: (x: number, side: number) => void): void => {
    draw(-28, -1);
    draw(28, 1);
  };
  const disc = (x: number, y: number, r: number, fill: string): void => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  };
  // One eye wide, the other half as big: another face for the same surprise.
  const odd = kind === "wideOdd" || kind === "sootOdd";
  const ball = (x: number): void => {
    const r = odd && x > 0 ? 21 : 27;
    disc(x, 0, r, ink);
    disc(x, 0, r - 6, CREAM);
  };
  const sooty = kind === "soot" || kind === "sootShut" || kind === "sootOdd";
  if (sooty) {
    // Ash smudged by a sleeve: two thin light streaks on each cheek. The face itself stays clear: never a dark mask.
    c.strokeStyle = SMUDGE;
    for (const [x, y, dx, dy, w] of SMUDGES) {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dx, y + dy);
      c.stroke();
    }
  }
  if (kind === "sootShut") both((x) => line(() => (c.moveTo(x - 15, 0), c.quadraticCurveTo(x, 11, x + 15, 0))));
  else if (kind === "tight") both((x, s) => line(() => (c.moveTo(x + 13 * s, -13), c.lineTo(x - 11 * s, 0), c.lineTo(x + 13 * s, 13))));
  else if (kind === "happy") {
    both((x, s) => {
      c.fillStyle = "#ff7f9c";
      c.beginPath();
      c.ellipse(x + 13 * s, 26, 15, 10, 0, 0, 7);
      c.fill();
    });
    both((x) => line(() => (c.moveTo(x - 15, 5), c.quadraticCurveTo(x, -24, x + 15, 5))));
  } else if (kind === "swirl") {
    both((x, s) => {
      ball(x);
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.45 * s;
        c.lineTo(x + Math.cos(a) * i * 0.66, Math.sin(a) * i * 0.66);
      }
      c.stroke();
    });
  } else {
    both(ball);
    const look = kind === "left" ? -9 : kind === "right" ? 9 : 0;
    both((x, s) => disc(x + look - (kind === "keen" ? 4 * s : 0), kind === "keen" ? 4 : 0, kind === "wide" || odd || sooty ? 7 : 10, ink));
    // Determined: two thick brows down toward the middle, over the tops of the eyes.
    if (kind === "keen") both((x, s) => line(() => (c.moveTo(x + 24 * s, -24), c.lineTo(x - 17 * s, -10)), 12));
  }
}

/**
 * The lump of ice round a frozen troop, in shares of its box (x right, y
 * down): a rough chunk with chipped corners (its rim and, in the same order,
 * the edge of its clear front), and a blunt crystal at each foot like the
 * ones that stand round a Freeze (left edge, peak, right edge, shoulders).
 */
const RIM = [[0.09, 0.97], [0.03, 0.64], [0.05, 0.33], [0.14, 0.1], [0.3, 0.07], [0.44, 0], [0.7, 0.03], [0.86, 0.12], [0.95, 0.34], [0.97, 0.61], [0.91, 0.97]] as const;
const FRONT = [[0.15, 0.95], [0.1, 0.63], [0.13, 0.37], [0.2, 0.22], [0.33, 0.18], [0.46, 0.14], [0.68, 0.16], [0.78, 0.23], [0.86, 0.39], [0.88, 0.62], [0.84, 0.95]] as const;
const FOOT = [[0, 0.09, 0.2, 0.73, 0.6, 0.7], [0.78, 0.89, 1, 0.64, 0.52, 0.71]] as const;

/** Paint the ice into a w x h box: clear where the troop looks out, frosted round the rim. */
export function paintIce(c: CanvasRenderingContext2D, w: number, h: number, golden: boolean): void {
  const [deep, mid, pale] = golden ? ["#14607a", "#7fdce0", "#eefcf9"] : ["#1c4f9e", "#8accff", "#f1f9ff"];
  const shape = (pts: readonly (readonly [number, number])[], fill: string, a: number, line = 0): void => {
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(7 + x * (w - 14), 7 + y * (h - 14));
    c.closePath();
    c.globalAlpha = a;
    c.fillStyle = c.strokeStyle = fill;
    c.lineWidth = line;
    if (line) c.stroke();
    else c.fill();
  };
  c.lineJoin = "round";
  // Solid enough to be a block, clear enough for the face; two broad lights slant across it.
  shape(FRONT, mid, 0.13);
  shape([[0.1, 0.63], [0.36, 0.17], [0.6, 0.16], [0.17, 0.95], [0.13, 0.95]], pale, 0.1);
  shape([[0.77, 0.24], [0.84, 0.39], [0.5, 0.95], [0.4, 0.95]], pale, 0.07);
  // One facet between each two corners of the rim: white where it faces up, blue down the right side.
  for (let i = 0; i + 1 < RIM.length; i++) shape([RIM[i], RIM[i + 1], FRONT[i + 1], FRONT[i]], i < 7 ? pale : mid, i < 3 ? 0.42 + 0.14 * (i % 2) : i < 7 ? 0.78 - 0.16 * (i % 2) : 0.7 - 0.2 * (i % 2));
  shape(FRONT, deep, 0.3, 3);
  // Frost along the foot.
  shape([[0.1, 0.99], [0.12, 0.88], [0.27, 0.92], [0.4, 0.86], [0.55, 0.93], [0.7, 0.87], [0.9, 0.93], [0.91, 0.99]], pale, 0.8);
  shape(RIM, deep, 0.95, 8);
  for (const [x0, px, x1, l, py, r] of FOOT) {
    const e = x1 - 0.06;
    const m = Math.max(l, r) + 0.04;
    const all = [[x0, 0.98], [x0, l], [px, py], [x1, r], [x1, 0.98]] as const;
    shape(all, pale, 0.92);
    shape([[x0, 1 - 0.02], [x0, l], [e, m], [e, 0.98]], mid, 0.7);
    shape([[e, m], [px, py], [x1, r], [x1, 0.98], [e, 0.98]], deep, 0.35);
    shape(all, deep, 0.95, 7);
  }
  c.globalAlpha = 1;
}

/** The picture all the drawings come from (made once a page: every battle shares it). */
let picture: THREE.CanvasTexture | null = null;
function facePicture(golden: boolean): THREE.CanvasTexture {
  if (picture) return picture;
  const cv = document.createElement("canvas");
  cv.width = SIZE.w;
  cv.height = SIZE.h;
  const c = cv.getContext("2d");
  if (c) {
    FACE_CELLS.forEach((kind, i) => {
      c.save();
      c.translate(((i % 4) + 0.5) * EW, (Math.floor(i / 4) + 0.5) * EH);
      paintEyes(c, kind);
      c.restore();
    });
    c.translate(ICE.x, ICE.y);
    paintIce(c, ICE.w, ICE.h, golden);
  }
  picture = new THREE.CanvasTexture(cv);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.flipY = false;
  picture.userData.shared = true;
  return picture;
}

// aAt: where, and how far toward the camera; aBox: size, tilt, strength; aCell: its part of the picture.
const VERT = /* glsl */ `attribute vec4 aAt;
attribute vec4 aBox;
attribute vec4 aCell;
varying vec2 vUv2;
varying float vA;
void main() {
vUv2 = aCell.xy + aCell.zw * vec2(position.x + 0.5, 0.5 - position.y);
vA = aBox.w;
vec2 p = position.xy * aBox.xy;
float c = cos(aBox.z), s = sin(aBox.z);
vec4 v = viewMatrix * vec4(aAt.xyz, 1.0);
v.xyz += vec3(p.x * c - p.y * s, p.x * s + p.y * c, aAt.w);
gl_Position = projectionMatrix * v;
}`;
const FRAG = /* glsl */ `uniform sampler2D uMap;
varying vec2 vUv2;
varying float vA;
void main() {
gl_FragColor = texture2D(uMap, vUv2);
gl_FragColor.a *= vA;
if (gl_FragColor.a < 0.02) discard;
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class FaceLayer implements VfxPart {
  readonly mesh: THREE.Mesh;
  private readonly at = new Float32Array(FACE_CAP * 4);
  private readonly box = new Float32Array(FACE_CAP * 4);
  private readonly cell = new Float32Array(FACE_CAP * 4);
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly geo = new THREE.InstancedBufferGeometry();
  private used = 0;

  constructor(golden: boolean) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute("position", quad.getAttribute("position"));
    this.attrs = [this.at, this.box, this.cell].map((a) => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute);
    this.geo.setAttribute("aAt", this.attrs[0]);
    this.geo.setAttribute("aBox", this.attrs[1]);
    this.geo.setAttribute("aCell", this.attrs[2]);
    this.geo.instanceCount = 1;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: facePicture(golden) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.name = "faces";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  private put(x: number, y: number, z: number, push: number, w: number, h: number, tilt: number, a: number, u: number, v: number, uw: number, vh: number): void {
    if (this.used >= FACE_CAP) return;
    const i = this.used++ * 4;
    const { at, box, cell } = this;
    at[i] = x;
    at[i + 1] = y;
    at[i + 2] = z;
    at[i + 3] = push;
    box[i] = w;
    box[i + 1] = h;
    box[i + 2] = tilt;
    box[i + 3] = a;
    cell[i] = u / SIZE.w;
    cell[i + 1] = v / SIZE.h;
    cell[i + 2] = uw / SIZE.w;
    cell[i + 3] = vh / SIZE.h;
  }

  /** A pair of eyes at world (x, y, z) for this frame, `w` world units wide, narrowed to `turn` (1 full face, 0 side on; below 0 the other way round). */
  eyes(kind: EyeKind, x: number, y: number, z: number, w: number, turn: number, tilt: number): void {
    const i = FACE_CELLS.indexOf(kind);
    const back = turn < 0 ? 1 : 0;
    this.put(x, y, z, 0.7, w * Math.abs(turn), (w * EH) / EW, tilt, 1, ((i % 4) + back) * EW, Math.floor(i / 4) * EH, EW * (1 - 2 * back), EH);
  }

  /** A block of ice round world (x, y, z) for this frame. */
  ice(x: number, y: number, z: number, w: number, h: number, a: number): void {
    this.put(x, y, z, 1, w, h, 0, a, ICE.x, ICE.y, ICE.w, ICE.h);
  }

  /** Upload this frame's drawings and start the next frame's list. */
  flush(): void {
    const n = this.used;
    this.used = 0;
    this.mesh.visible = n > 0;
    if (!n) return;
    this.geo.instanceCount = n;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }

  reset(): void {
    this.used = 0;
    this.mesh.visible = false;
  }
}
