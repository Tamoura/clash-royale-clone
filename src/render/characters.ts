import type { CardId } from "../game/cards";
import { ARABIC } from "../render3d/theme";
import { sparksCss } from "../ui/sparksColors";

/**
 * Hand-drawn vector characters, replacing emoji placeholders.
 * Each troop is designed in a local space where the unit's radius is
 * 10 units; callers translate/scale so designs stay resolution-free.
 */
export interface Anim {
  /** Vertical hop offset in design units while walking. */
  bob: number;
  /** 1 right after an attack, decaying to 0 — drives weapon swings. */
  swing: number;
  /** Mirror the character (enemy units face the other way). */
  flip: boolean;
}

export const STILL: Anim = { bob: 0, swing: 0, flip: false };

const SKIN = "#f6c9a0";
const OUTLINE = "rgba(20,26,38,0.45)";

type Ctx = CanvasRenderingContext2D;

function outlined(ctx: Ctx, fill: string, draw: () => void): void {
  draw();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  outlined(ctx, fill, () => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  });
}

function box(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  outlined(ctx, fill, () => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  });
}

function eyes(ctx: Ctx, y: number, dx = 1.8, r = 0.8): void {
  ctx.fillStyle = "#1f2430";
  ctx.beginPath();
  ctx.arc(-dx, y, r, 0, Math.PI * 2);
  ctx.arc(dx, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawKnight(ctx: Ctx, anim: Anim): void {
  // Sword arm behind the torso, swinging forward on attack.
  ctx.save();
  ctx.translate(6, 1);
  ctx.rotate(0.6 - anim.swing * 1.5);
  box(ctx, -1, -11, 2.4, 9, 1, "#cfd8e3"); // blade
  box(ctx, -2.6, -2.6, 5.6, 2, 1, "#8d6e63"); // guard
  circle(ctx, 0, 1, 1.6, "#6d4c41"); // pommel hand
  ctx.restore();

  box(ctx, -5.5, -1, 11, 9, 3, "#54606f"); // armored torso
  box(ctx, -5.5, 5.2, 11, 2.2, 1, "#3a2a1c"); // belt
  circle(ctx, 0, -5, 5.6, SKIN); // head
  outlined(ctx, "#94a1ae", () => {
    // helmet dome
    ctx.beginPath();
    ctx.arc(0, -6, 5.9, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, -0.9, -6.5, 1.8, 4.5, 0.8, "#94a1ae"); // nose guard
  eyes(ctx, -3.6);
  // mustache
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-2, -0.8, 2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.moveTo(4, -0.8);
  ctx.arc(2, -0.8, 2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

function drawArcher(ctx: Ctx, anim: Anim): void {
  // Bow held out front; arrow nocks back on attack.
  ctx.save();
  ctx.translate(-6.2, -1);
  ctx.strokeStyle = "#8d6e63";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 6, -Math.PI * 0.38, Math.PI * 0.38); // bow limb
  ctx.stroke();
  ctx.strokeStyle = "#e8e3d8";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  const tipY = 6 * Math.sin(Math.PI * 0.38);
  const tipX = 6 * Math.cos(Math.PI * 0.38);
  ctx.moveTo(tipX, -tipY);
  ctx.lineTo(anim.swing * 3, 0); // string draws back
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  if (anim.swing > 0.1) {
    ctx.strokeStyle = "#c8b89a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(anim.swing * 3, 0);
    ctx.lineTo(-4, 0);
    ctx.stroke();
  }
  ctx.restore();

  box(ctx, -4.5, -1, 9, 8, 3, "#2e7d32"); // tunic
  circle(ctx, 0, -5, 5, SKIN); // head
  outlined(ctx, "#ec5fa3", () => {
    // pink hair
    ctx.beginPath();
    ctx.arc(0, -6, 5.3, Math.PI * 0.95, Math.PI * 0.05);
    ctx.closePath();
  });
  circle(ctx, 4.8, -8.2, 2, "#ec5fa3"); // bun
  eyes(ctx, -4);
}

function drawFirecracker(ctx: Ctx, anim: Anim): void {
  // Firework launcher tube on the shoulder, kicking up as it fires.
  ctx.save();
  ctx.translate(5.4, -1 - anim.swing * 2);
  ctx.rotate(-0.15);
  box(ctx, -1, -1.6, 7, 3.2, 1.5, "#d64027"); // tube
  box(ctx, 5, -2, 1.6, 4, 0.6, "#f2c14e"); // muzzle band
  circle(ctx, 6.6, 0, 1.2, "#ffd54f"); // packed firework
  ctx.restore();

  box(ctx, -4.5, -1, 9, 8, 3, "#e2542b"); // orange tunic
  circle(ctx, 0, -5, 5, SKIN); // head
  for (const s of [-1, 1]) circle(ctx, s * 5, -6, 1.6, "#3a2a1c"); // pigtails
  outlined(ctx, "#f2c14e", () => {
    // little party hat
    ctx.beginPath();
    ctx.moveTo(-3.4, -8.4);
    ctx.lineTo(3.4, -8.4);
    ctx.lineTo(0, -13);
    ctx.closePath();
  });
  eyes(ctx, -4.6);
}

function drawMagicArcher(ctx: Ctx, anim: Anim): void {
  // Dark bow out front with a glowing nocked arrow.
  ctx.save();
  ctx.translate(-6.2, -1);
  ctx.strokeStyle = "#37206b";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 6, -Math.PI * 0.4, Math.PI * 0.4); // bow limb
  ctx.stroke();
  ctx.strokeStyle = "#b39ddb";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  const tipY = 6 * Math.sin(Math.PI * 0.4);
  const tipX = 6 * Math.cos(Math.PI * 0.4);
  ctx.moveTo(tipX, -tipY);
  ctx.lineTo(anim.swing * 3, 0);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = "#b98bff"; // glowing magic arrow
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(anim.swing * 3, 0);
  ctx.lineTo(-7, 0);
  ctx.stroke();
  ctx.restore();

  box(ctx, -4.2, -1, 8.4, 9, 3, "#5e3aa6"); // mystic robe
  outlined(ctx, "#4a2d8f", () => {
    // pointed hood
    ctx.beginPath();
    ctx.arc(0, -5, 5.4, Math.PI * 0.92, Math.PI * 0.08);
    ctx.lineTo(0, -12);
    ctx.closePath();
  });
  circle(ctx, 0, -5, 4.4, SKIN); // shadowed face
  eyes(ctx, -4.6);
}

function drawGiant(ctx: Ctx, anim: Anim): void {
  // Fists; the leading one punches forward on attack.
  circle(ctx, -8.2, 3, 2.6, SKIN);
  circle(ctx, 8.2, 3 - anim.swing * 4, 2.8, SKIN);

  box(ctx, -7.5, -3, 15, 12, 5, "#c98850"); // barrel torso
  box(ctx, -2, 3, 4.5, 3.5, 1, "#a96f3d"); // patch
  ctx.strokeStyle = "rgba(20,26,38,0.3)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, 2); // shirt seam
  ctx.stroke();
  circle(ctx, 0, -7.5, 6, SKIN); // bald head
  outlined(ctx, "#8a5a35", () => {
    // beard around the jaw
    ctx.beginPath();
    ctx.arc(0, -6.2, 5.6, Math.PI * 0.12, Math.PI * 0.88);
    ctx.closePath();
  });
  eyes(ctx, -8.4);
  // heavy brow
  ctx.strokeStyle = "#5d3d22";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-3.6, -10.4);
  ctx.lineTo(-0.6, -9.8);
  ctx.moveTo(3.6, -10.4);
  ctx.lineTo(0.6, -9.8);
  ctx.stroke();
}

function drawMusketeer(ctx: Ctx, anim: Anim): void {
  // Musket across the front, kicking up on fire.
  ctx.save();
  ctx.translate(1, 0.5);
  ctx.rotate(-0.5 - anim.swing * 0.25);
  box(ctx, -3, -1.2, 7, 2.4, 1, "#6d4c41"); // stock
  box(ctx, 3.5, -0.8, 8.5, 1.6, 0.8, "#9aa3ad"); // barrel
  if (anim.swing > 0.35) {
    circle(ctx, 13.2, 0, 2.2 * anim.swing, "#ffb74d"); // muzzle flash
  }
  ctx.restore();

  box(ctx, -5, -1, 10, 9, 3, "#3f51b5"); // coat
  box(ctx, -5, 3.2, 10, 1.6, 0.8, "#283593"); // sash
  circle(ctx, 0, -5.5, 5, SKIN); // head
  outlined(ctx, "#263238", () => {
    // wide-brim hat
    ctx.beginPath();
    ctx.ellipse(0, -8.2, 7.4, 2.1, 0, 0, Math.PI * 2);
  });
  outlined(ctx, "#263238", () => {
    ctx.beginPath();
    ctx.arc(0, -8.4, 4.2, Math.PI, 0);
    ctx.closePath();
  });
  ctx.strokeStyle = "#e53935"; // feather
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(4, -11.5, 3.4, Math.PI * 0.6, Math.PI * 1.1);
  ctx.stroke();
  eyes(ctx, -4.6);
}

function drawMiniPekka(ctx: Ctx, anim: Anim): void {
  // Cleaver behind, chopping on attack.
  ctx.save();
  ctx.translate(6.4, -2);
  ctx.rotate(0.5 - anim.swing * 1.8);
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(-3.4, -9);
    ctx.lineTo(2.8, -9);
    ctx.lineTo(1.6, 0);
    ctx.closePath();
  });
  box(ctx, -1.2, 0, 2.4, 3.4, 1, "#6d4c41"); // handle
  ctx.restore();

  box(ctx, -5, -2, 10, 9, 2, "#202b3d"); // metal body
  box(ctx, -5.6, -11.5, 11.2, 9, 2.5, "#26334a"); // helmet head
  // horns
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(-8.4, -14);
    ctx.lineTo(-3.4, -11.5);
    ctx.closePath();
  });
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(5, -10);
    ctx.lineTo(8.4, -14);
    ctx.lineTo(3.4, -11.5);
    ctx.closePath();
  });
  // glowing eye
  ctx.save();
  ctx.shadowColor = "#4fd8ff";
  ctx.shadowBlur = 6;
  ctx.fillStyle = "#4fd8ff";
  ctx.beginPath();
  ctx.arc(0, -7, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  box(ctx, -3.5, 1, 7, 1.4, 0.7, "#10141c"); // chest slit
}

function drawSkeleton(ctx: Ctx, anim: Anim): void {
  // Tiny bone sword.
  ctx.save();
  ctx.translate(5, 0);
  ctx.rotate(0.5 - anim.swing * 1.4);
  box(ctx, -0.8, -7, 1.6, 7, 0.8, "#e8e3d8");
  box(ctx, -2, -1.2, 4, 1.4, 0.7, "#bdb4a2");
  ctx.restore();

  // ribcage: a spine with its ribs curving out on each side (never right
  // across it: a straight rib across the spine drew a cross)
  ctx.strokeStyle = "#f5f2ea";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const y = 0.5 + i * 2.2;
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 1.1, y - 0.3);
      ctx.quadraticCurveTo(side * 3, y - 0.5, side * 3.4, y + 0.7);
    }
  }
  ctx.moveTo(0, -1);
  ctx.lineTo(0, 6.5); // spine
  ctx.stroke();
  circle(ctx, 0, -4.5, 4.6, "#f5f2ea"); // skull
  ctx.fillStyle = "#1f2430";
  ctx.beginPath();
  ctx.arc(-1.8, -5, 1.2, 0, Math.PI * 2);
  ctx.arc(1.8, -5, 1.2, 0, Math.PI * 2);
  ctx.fill();
  box(ctx, -1.6, -2.4, 3.2, 1.6, 0.6, "#dcd6c8"); // jaw
}

function drawWizard(ctx: Ctx, _anim: Anim): void {
  // fire orb
  ctx.save();
  ctx.translate(-6.5, 0);
  const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 3);
  g.addColorStop(0, "#ffe082");
  g.addColorStop(1, "#ff6a00");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  box(ctx, -4.5, -1, 9, 9, 3, "#3f6ad8"); // blue cloak
  box(ctx, -4.5, 2.4, 9, 1.6, 0.8, "#5d4037"); // leather belt
  circle(ctx, 0, -5, 5, SKIN); // head
  box(ctx, -1.4, -1.6, 2.8, 2.2, 1, "#5b3a21"); // goatee
  outlined(ctx, "#5b3a21", () => {
    // swept brown hair, no hat
    ctx.beginPath();
    ctx.arc(0, -6, 5.4, Math.PI * 0.95, Math.PI * 0.05);
    ctx.quadraticCurveTo(6, -10.5, 1.5, -10.6);
    ctx.quadraticCurveTo(-2, -11.5, -5.2, -7.8);
    ctx.closePath();
  });
  eyes(ctx, -5);
}

function drawWitch(ctx: Ctx, _anim: Anim): void {
  // green soul-fire orb
  ctx.save();
  ctx.translate(-6.5, 0);
  const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 3);
  g.addColorStop(0, "#ccff90");
  g.addColorStop(1, "#64dd17");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  box(ctx, -4.5, -1, 9, 9, 3, "#4a148c"); // dark robe
  box(ctx, -4.5, 2.4, 9, 1.6, 0.8, "#7b1fa2"); // sash
  circle(ctx, 0, -5, 5, "#cfd4f1"); // pale head
  box(ctx, -5, -3.4, 10, 2.2, 1, "#4e2a84"); // hair
  outlined(ctx, "#311b92", () => {
    // crooked witch hat
    ctx.beginPath();
    ctx.moveTo(-7, -7.5);
    ctx.lineTo(7, -7.5);
    ctx.lineTo(2, -8.8);
    ctx.lineTo(4, -14.5);
    ctx.lineTo(-3, -8.8);
    ctx.closePath();
  });
  circle(ctx, 5.5, 1.5, 1.7, "#f5f2ea"); // skull familiar
  eyes(ctx, -5);
}

function drawBabyDragon(ctx: Ctx, _anim: Anim): void {
  // wings
  for (const s of [-1, 1]) {
    outlined(ctx, "#81c784", () => {
      ctx.beginPath();
      ctx.moveTo(s * 4, -3);
      ctx.quadraticCurveTo(s * 11, -8, s * 9, 1);
      ctx.closePath();
    });
  }
  circle(ctx, 0, 0, 6.5, "#4caf50"); // body/head
  box(ctx, -2.6, 1.5, 5.2, 3, 1.4, "#66bb6a"); // snout
  ctx.strokeStyle = "#2e7d32";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2, 3.4);
  ctx.lineTo(2, 3.4);
  ctx.stroke();
  outlined(ctx, "#a5d6a7", () => {
    ctx.beginPath();
    ctx.moveTo(-2.5, -6);
    ctx.lineTo(-3.6, -9);
    ctx.lineTo(-0.9, -6.6);
    ctx.closePath();
  });
  outlined(ctx, "#a5d6a7", () => {
    ctx.beginPath();
    ctx.moveTo(2.5, -6);
    ctx.lineTo(3.6, -9);
    ctx.lineTo(0.9, -6.6);
    ctx.closePath();
  });
  eyes(ctx, -1.5, 2.4, 1);
}

function drawGargoyle(ctx: Ctx, _anim: Anim): void {
  for (const s of [-1, 1]) {
    outlined(ctx, "#4b5563", () => {
      ctx.beginPath();
      ctx.moveTo(s * 3, -2);
      ctx.quadraticCurveTo(s * 10, -7, s * 8, 2);
      ctx.closePath();
    });
  }
  box(ctx, -3.2, -1, 6.4, 7, 2.5, "#6b7280"); // body
  circle(ctx, 0, -4.5, 4.4, "#7b8494"); // head
  outlined(ctx, "#4b5563", () => {
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.lineTo(-3.2, -11);
    ctx.lineTo(-0.6, -8.6);
    ctx.closePath();
  });
  outlined(ctx, "#4b5563", () => {
    ctx.beginPath();
    ctx.moveTo(2, -8);
    ctx.lineTo(3.2, -11);
    ctx.lineTo(0.6, -8.6);
    ctx.closePath();
  });
  // glowing eyes
  ctx.fillStyle = "#ffd54f";
  ctx.beginPath();
  ctx.arc(-1.7, -5, 1, 0, Math.PI * 2);
  ctx.arc(1.7, -5, 1, 0, Math.PI * 2);
  ctx.fill();
}

function drawValkyrie(ctx: Ctx, _anim: Anim): void {
  // axe at the side
  ctx.save();
  ctx.translate(6.5, -1);
  box(ctx, -0.7, -6, 1.4, 11, 0.7, "#6d4c41"); // haft
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.arc(0, -5.5, 3.4, Math.PI * 0.6, Math.PI * 1.4);
    ctx.closePath();
  });
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.arc(0, -5.5, 3.4, Math.PI * 1.6, Math.PI * 0.4);
    ctx.closePath();
  });
  ctx.restore();

  box(ctx, -4.5, -1, 9, 8, 3, "#b71c1c"); // dress
  circle(ctx, 0, -5, 5, SKIN); // head
  outlined(ctx, "#e07b39", () => {
    // hair
    ctx.beginPath();
    ctx.arc(0, -6, 5.3, Math.PI * 0.95, Math.PI * 0.05);
    ctx.closePath();
  });
  box(ctx, -6.4, -6, 2, 7, 1, "#e07b39"); // braid
  eyes(ctx, -4);
}

function drawPrince(ctx: Ctx, _anim: Anim): void {
  // lance
  ctx.save();
  ctx.translate(5, 2);
  ctx.rotate(-0.8);
  box(ctx, -0.8, -10, 1.6, 12, 0.8, "#d7ccc8");
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(-1.4, -10);
    ctx.lineTo(0, -13.5);
    ctx.lineTo(1.4, -10);
    ctx.closePath();
  });
  ctx.restore();

  box(ctx, -4.5, -0.5, 9, 8, 3, "#fafafa"); // tabard
  box(ctx, -4.5, 1.6, 9, 1.6, 0.8, "#f2c14e"); // gold trim
  circle(ctx, 0, -5, 5, SKIN); // head
  outlined(ctx, "#f2c14e", () => {
    // gold helmet
    ctx.beginPath();
    ctx.arc(0, -6, 5.4, Math.PI, 0);
    ctx.closePath();
  });
  ctx.strokeStyle = "#e53935"; // plume
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(3.4, -11, 3.2, Math.PI * 0.55, Math.PI * 1.05);
  ctx.stroke();
  eyes(ctx, -4.2);
}

function drawHogRider(ctx: Ctx, _anim: Anim): void {
  // war hammer raised behind the rider
  ctx.save();
  ctx.translate(6, -6);
  ctx.rotate(0.5);
  box(ctx, -0.7, -5, 1.4, 7, 0.7, "#5d4037"); // haft
  box(ctx, -2.6, -7.6, 5.2, 3.2, 1, "#78909c"); // hammer head
  ctx.restore();

  // hog mount
  outlined(ctx, "#8a6a52", () => {
    ctx.beginPath();
    ctx.ellipse(0, 3.5, 6.5, 4, 0, 0, Math.PI * 2);
  });
  circle(ctx, 5.4, 3, 1.8, "#c99b84"); // snout
  circle(ctx, 5.8, 2.7, 0.4, "#1f2430"); // nostril
  circle(ctx, 3.6, 1.4, 0.55, "#1f2430"); // hog eye
  outlined(ctx, "#f5f2ea", () => {
    // tusk
    ctx.beginPath();
    ctx.moveTo(4.6, 4.4);
    ctx.lineTo(6.4, 5.8);
    ctx.lineTo(5.4, 3.8);
    ctx.closePath();
  });

  // rider torso + head with mohawk
  box(ctx, -2.6, -4.5, 5.2, 5, 2, "#9c6644");
  circle(ctx, 0, -7.5, 3.6, "#9c6644");
  box(ctx, -0.7, -12.4, 1.4, 3, 0.7, "#2d1b0e"); // mohawk
  eyes(ctx, -7.8);
}

function drawBalloon(ctx: Ctx, _anim: Anim): void {
  // striped envelope
  outlined(ctx, "#c62828", () => {
    ctx.beginPath();
    ctx.ellipse(0, -4, 6.5, 7.5, 0, 0, Math.PI * 2);
  });
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  ctx.ellipse(0, -4, 6.5, 7.5, 0, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();
  ctx.fillRect(-7, -6.2, 14, 1.8);
  ctx.fillRect(-7, -2.2, 14, 1.8);
  ctx.restore();
  // ropes
  ctx.strokeStyle = "#d7ccc8";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-4, 2.2);
  ctx.lineTo(-2, 6);
  ctx.moveTo(4, 2.2);
  ctx.lineTo(2, 6);
  ctx.stroke();
  // basket with skeleton pilot
  box(ctx, -2.6, 6, 5.2, 3, 1.2, "#8d6e63");
  circle(ctx, 0, 5.2, 1.6, "#f5f2ea");
  circle(ctx, -0.5, 5, 0.35, "#1f2430");
  circle(ctx, 0.5, 5, 0.35, "#1f2430");
  // bomb under the basket
  circle(ctx, 4.6, 8.2, 1.8, "#263238");
  circle(ctx, 4.9, 6.6, 0.5, "#ffa000");
}

function drawCannon(ctx: Ctx, _anim: Anim): void {
  // wheels
  circle(ctx, -4, 5.5, 2.6, "#4e342e");
  circle(ctx, 4, 5.5, 2.6, "#4e342e");
  circle(ctx, -4, 5.5, 1, "#8d6e63");
  circle(ctx, 4, 5.5, 1, "#8d6e63");
  box(ctx, -6, 2.5, 12, 2.4, 1.2, "#8d6e63"); // carriage
  // barrel angled up-right
  ctx.save();
  ctx.translate(0, 1);
  ctx.rotate(-0.5);
  box(ctx, -2.5, -8.5, 5, 9, 2, "#37474f");
  box(ctx, -3, -9.5, 6, 1.8, 0.9, "#263238"); // muzzle rim
  ctx.restore();
  circle(ctx, 0, 2, 2.6, "#263238"); // breech
}

function drawPekka(ctx: Ctx, _anim: Anim): void {
  // great sword at the side
  ctx.save();
  ctx.translate(7, 0);
  box(ctx, -1.2, -10.5, 2.4, 12, 1, "#dde4ec"); // blade
  box(ctx, -2.6, 1.5, 5.2, 1.6, 0.8, "#39455c"); // crossguard
  ctx.restore();

  box(ctx, -5, -1.5, 10, 9, 2, "#1a2333"); // armored body
  // glowing chest gem
  ctx.fillStyle = "#8c7bff";
  ctx.beginPath();
  ctx.arc(0, 2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  box(ctx, -6, -11.5, 12, 9, 2.5, "#222f47"); // massive helmet
  // glowing eye strip
  ctx.fillStyle = "#8c7bff";
  ctx.fillRect(-3.6, -8, 7.2, 1.8);
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(-6, -10);
    ctx.lineTo(-9.6, -14.5);
    ctx.lineTo(-4, -11.5);
    ctx.closePath();
  });
  outlined(ctx, "#b7c2cc", () => {
    ctx.beginPath();
    ctx.moveTo(6, -10);
    ctx.lineTo(9.6, -14.5);
    ctx.lineTo(4, -11.5);
    ctx.closePath();
  });
}

/**
 * The Golden Age shows the Tombstone as المعسكر (the camp): a striped tent
 * on sand with a gold pennant and a lantern by the door, never a grave.
 */
function drawCamp(ctx: Ctx): void {
  // packed sand
  outlined(ctx, "#c9a96e", () => {
    ctx.beginPath();
    ctx.ellipse(0, 6, 7.5, 3, 0, 0, Math.PI * 2);
  });
  // pole and pennant
  ctx.strokeStyle = "#6b4a2c";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(0, -11.5);
  ctx.stroke();
  outlined(ctx, "#f2c65a", () => {
    ctx.beginPath();
    ctx.moveTo(0, -11.5);
    ctx.lineTo(4.2, -10.4);
    ctx.lineTo(0, -9.2);
    ctx.closePath();
  });
  // the tent
  outlined(ctx, "#f0e4c8", () => {
    ctx.beginPath();
    ctx.moveTo(-6.2, 6);
    ctx.lineTo(0, -7.5);
    ctx.lineTo(6.2, 6);
    ctx.closePath();
  });
  // turquoise band round the skirt
  outlined(ctx, "#1aa3a0", () => {
    ctx.beginPath();
    ctx.moveTo(-5.1, 3.6);
    ctx.lineTo(5.1, 3.6);
    ctx.lineTo(6.2, 6);
    ctx.lineTo(-6.2, 6);
    ctx.closePath();
  });
  // doorway
  outlined(ctx, "#4a3426", () => {
    ctx.beginPath();
    ctx.moveTo(-1.9, 6);
    ctx.lineTo(0, 0.6);
    ctx.lineTo(1.9, 6);
    ctx.closePath();
  });
  // lantern by the door
  circle(ctx, -4.6, 1.6, 0.9, "#ffb347");
}

/**
 * The Classic edition shows the Tombstone as the Bone Camp: a ridge tent of
 * patched canvas seen from its open front door, a gold pennant on the front
 * pole, a little campfire and a rally drum. Never a grave (no headstone,
 * skull or green glow), like the 3D camp.
 */
function drawBoneCamp(ctx: Ctx): void {
  // packed earth
  outlined(ctx, "#7d6646", () => {
    ctx.beginPath();
    ctx.ellipse(0.6, 6.2, 8.2, 3, 0, 0, Math.PI * 2);
  });
  // the tent's long side, running back to the right
  outlined(ctx, "#cdb88e", () => {
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(2.2, -7.9);
    ctx.lineTo(8.8, 4.4);
    ctx.lineTo(6.8, 6);
    ctx.closePath();
  });
  // a patch sewn on that side
  outlined(ctx, "#6f9a52", () => {
    ctx.beginPath();
    ctx.moveTo(4.1, -1.9);
    ctx.lineTo(5.5, -2.7);
    ctx.lineTo(6.3, -1.2);
    ctx.lineTo(4.9, -0.4);
    ctx.closePath();
  });
  // the front: a canvas triangle with an orange hem
  outlined(ctx, "#efe2c2", () => {
    ctx.beginPath();
    ctx.moveTo(-6.8, 6);
    ctx.lineTo(0, -6.5);
    ctx.lineTo(6.8, 6);
    ctx.closePath();
  });
  outlined(ctx, "#c98a3a", () => {
    ctx.beginPath();
    ctx.moveTo(-6.1, 4.7);
    ctx.lineTo(6.1, 4.7);
    ctx.lineTo(6.8, 6);
    ctx.lineTo(-6.8, 6);
    ctx.closePath();
  });
  // the open door the skeletons march out of
  outlined(ctx, "#3b2a22", () => {
    ctx.beginPath();
    ctx.moveTo(-2.8, 6);
    ctx.lineTo(0, 0.2);
    ctx.lineTo(2.8, 6);
    ctx.closePath();
  });
  // ridge pole, front pole and its pennant
  ctx.strokeStyle = "#7a5534";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-0.6, -6.1);
  ctx.lineTo(2.8, -8.3);
  ctx.moveTo(0, -6.5);
  ctx.lineTo(0, -11.5);
  ctx.stroke();
  outlined(ctx, "#f6c14e", () => {
    ctx.beginPath();
    ctx.moveTo(0, -11.5);
    ctx.lineTo(4.2, -10.4);
    ctx.lineTo(0, -9.2);
    ctx.closePath();
  });
  // a little campfire: stones, a flame and its bright heart
  for (const [sx, sy] of [[-8.6, 7.4], [-7.2, 8.3], [-5.6, 7.6]] as const) circle(ctx, sx, sy, 0.75, "#8f8a82");
  outlined(ctx, "#ff9a3a", () => {
    ctx.beginPath();
    ctx.moveTo(-7.1, 3.4);
    ctx.quadraticCurveTo(-5.4, 5.6, -6.2, 7.2);
    ctx.lineTo(-8.1, 7.2);
    ctx.quadraticCurveTo(-8.8, 5.4, -7.1, 3.4);
    ctx.closePath();
  });
  circle(ctx, -7.1, 6.3, 0.75, "#ffe07a");
  // the rally drum
  box(ctx, 6.2, 5.6, 3.6, 2.6, 0.6, "#9a4a2c");
  outlined(ctx, "#f1e3c6", () => {
    ctx.beginPath();
    ctx.ellipse(8, 5.6, 1.8, 0.7, 0, 0, Math.PI * 2);
  });
}

function drawTombstone(ctx: Ctx, _anim: Anim): void {
  if (ARABIC) drawCamp(ctx);
  else drawBoneCamp(ctx);
}

function drawCollector(ctx: Ctx, _anim: Anim): void {
  // wooden vat
  outlined(ctx, "#6d4c41", () => {
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(-5, 7);
    ctx.lineTo(5, 7);
    ctx.lineTo(6, -3);
    ctx.closePath();
  });
  // hoops
  ctx.strokeStyle = "#4e342e";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-5.8, 0);
  ctx.lineTo(5.8, 0);
  ctx.moveTo(-5.4, 4);
  ctx.lineTo(5.4, 4);
  ctx.stroke();
  // glowing surface + the little flame of mint light it makes (the Sparks
  // resource, as its icon draws it; it was a four-pointed spark: no star)
  outlined(ctx, sparksCss("main"), () => {
    ctx.beginPath();
    ctx.ellipse(0, -3, 5.6, 1.8, 0, 0, Math.PI * 2);
  });
  const g = ctx.createRadialGradient(0, -8.5, 0.5, 0, -8.5, 3.6);
  g.addColorStop(0, sparksCss("rim"));
  g.addColorStop(1, sparksCss("mid"));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.bezierCurveTo(0.8, -10.8, 3, -9.6, 3, -7.4);
  ctx.arc(0, -7.4, 3, 0, Math.PI);
  ctx.bezierCurveTo(-3, -9.6, -0.8, -10.8, 0, -13);
  ctx.closePath();
  ctx.fill();
}

/** A lumpy rock outline (8 bumps) of radius r, for the golems. */
function rockPath(ctx: Ctx, cx: number, cy: number, r: number, squash = 1): void {
  const bumps = [1, 0.9, 1.04, 0.92, 1, 0.88, 1.02, 0.94];
  ctx.beginPath();
  for (let i = 0; i < bumps.length; i++) {
    const a = (i / bumps.length) * Math.PI * 2 - Math.PI / 2;
    const k = r * bumps[i];
    const x = cx + Math.cos(a) * k;
    const y = cy + Math.sin(a) * k * squash;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Two glowing mint eye gems. */
function gemEyes(ctx: Ctx, y: number, dx: number, r: number): void {
  ctx.save();
  ctx.shadowColor = "#7dffd0";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "#7dffd0";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * dx, y - r);
    ctx.lineTo(s * dx + r, y);
    ctx.lineTo(s * dx, y + r);
    ctx.lineTo(s * dx - r, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStoneGolem(ctx: Ctx, anim: Anim): void {
  // Boulder fists; the leading one slams down on attack.
  outlined(ctx, "#8e928a", () => rockPath(ctx, -9, 4, 3.4));
  outlined(ctx, "#8e928a", () => rockPath(ctx, 9, 4 - anim.swing * 4, 3.6));
  outlined(ctx, "#8e928a", () => rockPath(ctx, 0, 1, 9, 0.92)); // boulder body
  // Cracks and the chest crystal.
  ctx.strokeStyle = "#3a3833";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(3, -1);
  ctx.lineTo(5, 2);
  ctx.lineTo(4, 5);
  ctx.moveTo(-5, 3);
  ctx.lineTo(-3.5, 6);
  ctx.stroke();
  outlined(ctx, "#4a7fd1", () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1.8, 2.6);
    ctx.lineTo(0, 5.2);
    ctx.lineTo(-1.8, 2.6);
    ctx.closePath();
  });
  // Small head sunk in, moss cap, eye gems under the brow.
  outlined(ctx, "#8e928a", () => rockPath(ctx, 0, -8, 4.4));
  outlined(ctx, "#6f9c3a", () => {
    ctx.beginPath();
    ctx.ellipse(0, -11.5, 4.2, 1.6, 0, 0, Math.PI * 2);
  });
  box(ctx, -4.2, -10.2, 8.4, 1.4, 0.6, "#676b64"); // brow ridge
  gemEyes(ctx, -7.8, 1.8, 1.1);
}

function drawPebbleGolem(ctx: Ctx, anim: Anim): void {
  outlined(ctx, "#8e928a", () => rockPath(ctx, -7, 3, 2.2));
  outlined(ctx, "#8e928a", () => rockPath(ctx, 7, 3 - anim.swing * 3, 2.3));
  outlined(ctx, "#8e928a", () => rockPath(ctx, 0, 0, 7)); // round pebble body
  gemEyes(ctx, -1, 2.4, 1.4);
  // Moss tuft with a two-leaf sprout: the cute read.
  outlined(ctx, "#6f9c3a", () => {
    ctx.beginPath();
    ctx.ellipse(0, -6.6, 3.4, 1.3, 0, 0, Math.PI * 2);
  });
  ctx.strokeStyle = "#4e7a2b";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -7.4);
  ctx.lineTo(0, -10);
  ctx.stroke();
  for (const s of [-1, 1]) {
    outlined(ctx, "#6f9c3a", () => {
      ctx.beginPath();
      ctx.ellipse(s * 1.6, -10.4, 1.7, 0.8, s * 0.4, 0, Math.PI * 2);
    });
  }
}

function drawDigger(ctx: Ctx, anim: Anim): void {
  // Pickaxe over the shoulder, chopping down on attack.
  ctx.save();
  ctx.translate(5.5, 1);
  ctx.rotate(-0.35 - anim.swing * 1.6);
  box(ctx, -0.6, -12, 1.2, 12, 0.5, "#7a5536"); // handle
  outlined(ctx, "#aeb7c2", () => {
    ctx.beginPath();
    ctx.moveTo(-5.5, -10);
    ctx.quadraticCurveTo(0, -14, 5.5, -10);
    ctx.quadraticCurveTo(0, -12.2, -5.5, -10);
    ctx.closePath();
  });
  ctx.restore();

  box(ctx, -5.2, -1, 10.4, 9, 3, "#8d6e4a"); // work shirt
  box(ctx, -5.2, 5.4, 10.4, 1.4, 0.6, "#3b2a1e"); // belt
  for (const x of [-3.2, 2.2]) box(ctx, x, -1, 1, 6.4, 0.4, "#2463d6"); // braces
  outlined(ctx, "#3b82f6", () => {
    // neckerchief
    ctx.beginPath();
    ctx.moveTo(-3.6, -1.6);
    ctx.lineTo(3.6, -1.6);
    ctx.lineTo(0, 1.8);
    ctx.closePath();
  });
  circle(ctx, 0, -6, 5.2, SKIN); // head
  circle(ctx, 0, -5, 1.6, "#eab48c"); // big nose
  box(ctx, -3.4, -3.8, 6.8, 1.4, 0.7, "#6b4a32"); // moustache
  eyes(ctx, -7, 1.9, 0.75);
  // Hard hat with a glowing headlamp.
  outlined(ctx, "#e8c547", () => {
    ctx.beginPath();
    ctx.arc(0, -9, 5.4, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, -6.4, -9.4, 12.8, 1.4, 0.7, "#b99a3a"); // brim
  ctx.save();
  ctx.shadowColor = "#fff3b0";
  ctx.shadowBlur = 6;
  circle(ctx, 0, -11.6, 1.6, "#fff3b0");
  ctx.restore();
}

// ---- Round 11 (S44): the three new cards' flat pictures, both editions.
// Classic: the Lamp Keeper, the Toymaker, the Kite Flyer. Golden Age: the
// astronomer, the engineer (a full head cover) and the falconer. Plain
// shapes only: no star, no cross, no writing, no gear teeth.

/** A Golden Age woman's full head cover behind and round the face (`r` the head's radius). */
function coverHead(ctx: Ctx, y: number, r: number, cloth: string, band: string): void {
  outlined(ctx, cloth, () => {
    ctx.beginPath();
    ctx.ellipse(0, y + 0.6, r * 1.3, r * 1.45, 0, 0, Math.PI * 2);
  });
  circle(ctx, 0, y + 0.4, r * 0.86, SKIN); // the face, open
  box(ctx, -r * 1.2, y - r * 1.02, r * 2.4, r * 0.5, r * 0.25, band); // her side's band
}

/** A Golden Age man's turban (cloth and a middle band). */
function turbanHead(ctx: Ctx, y: number, r: number, cloth: string, band: string): void {
  outlined(ctx, cloth, () => {
    ctx.beginPath();
    ctx.ellipse(0, y - r * 0.55, r * 1.12, r * 0.78, 0, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, -r * 1.12, y - r * 0.72, r * 2.24, r * 0.4, r * 0.2, band);
}

function drawLampKeeper(ctx: Ctx, anim: Anim): void {
  if (ARABIC) {
    // The astronomer: an indigo robe, a white beard, a cream turban, and the
    // brass astrolabe held up (a disc, its rim, one pointer from the middle
    // out to the rim like a clock's hand, a ring). Round 11: the pointer ran
    // rim to rim, and the disc read as a "no entry" sign.
    box(ctx, -5.6, -1, 11.2, 10, 3, "#3a3470");
    box(ctx, -5.6, 7.2, 11.2, 1.6, 0.8, "#e2b23c");
    circle(ctx, 0, -6, 5, SKIN);
    outlined(ctx, "#f0ebe0", () => {
      ctx.beginPath();
      ctx.ellipse(0, -2.4, 3.6, 3, 0, 0, Math.PI);
      ctx.closePath();
    });
    eyes(ctx, -6.6, 1.8, 0.7);
    turbanHead(ctx, -6, 5, "#e8dcc0", "#3b82f6");
    ctx.save();
    ctx.translate(6.4, -3 - anim.swing * 3);
    circle(ctx, 0, 0, 3.4, "#d9a441");
    ctx.strokeStyle = "#7a6a3a";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(2.2, -1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -4.3, 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // The Lamp Keeper: a sea-green jumper with cream stripes, a yellow
  // sou'wester with its long back brim, and the brass lantern held up.
  box(ctx, -5.2, -1, 10.4, 9, 3, "#2f6b5f");
  for (const y of [1.6, 4.4]) box(ctx, -5.2, y, 10.4, 1.1, 0.5, "#f2ead8");
  outlined(ctx, "#3b82f6", () => {
    ctx.beginPath();
    ctx.moveTo(-3.6, -1.6);
    ctx.lineTo(3.6, -1.6);
    ctx.lineTo(0, 1.6);
    ctx.closePath();
  });
  outlined(ctx, "#f2c33a", () => {
    ctx.beginPath();
    ctx.ellipse(0, -6.4, 7.2, 3.2, 0, 0, Math.PI);
    ctx.closePath();
  });
  circle(ctx, 0, -6, 4.8, SKIN);
  eyes(ctx, -6.4, 1.8, 0.7);
  outlined(ctx, "#f2c33a", () => {
    ctx.beginPath();
    ctx.arc(0, -8.4, 5, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, -6.2, -8.8, 12.4, 1.3, 0.6, "#c99a2a");
  ctx.save();
  ctx.translate(6.6, -1 - anim.swing * 3);
  box(ctx, -2.2, -3.4, 4.4, 1, 0.4, "#b8823a");
  ctx.save();
  ctx.shadowColor = "#ffe9a8";
  ctx.shadowBlur = 6;
  box(ctx, -1.8, -2.4, 3.6, 3.8, 0.8, "#ffe9a8");
  ctx.restore();
  box(ctx, -2.2, 1.4, 4.4, 1, 0.4, "#b8823a");
  ctx.restore();
}

function drawToymaker(ctx: Ctx, anim: Anim): void {
  // The wrench (the engineer's mallet) over the shoulder, swinging down on a hit.
  ctx.save();
  ctx.translate(5.4, 1);
  ctx.rotate(-0.4 - anim.swing * 1.5);
  if (ARABIC) {
    box(ctx, -0.6, -11, 1.2, 11, 0.5, "#7a5536");
    box(ctx, -3, -13.4, 6, 3, 1.2, "#d9a441");
  } else {
    box(ctx, -0.7, -10, 1.4, 10, 0.5, "#aeb7c2");
    box(ctx, -2.8, -11.2, 5.6, 1.4, 0.5, "#aeb7c2");
    for (const x of [-2.8, 1.6]) box(ctx, x, -13.4, 1.2, 2.4, 0.4, "#aeb7c2");
  }
  ctx.restore();
  if (ARABIC) {
    // The engineer: a sea-green robe, a leather apron, an olive head cover with her side's band.
    box(ctx, -5.4, -1, 10.8, 10, 3, "#3f6f62");
    box(ctx, -3.6, 0.4, 7.2, 7.4, 1.6, "#6a4a32");
    coverHead(ctx, -6.4, 4.4, "#7a7a3a", "#3b82f6");
    eyes(ctx, -6.4, 1.6, 0.7);
    return;
  }
  // The Toymaker: a mustard shirt under a leather apron, a white beard and
  // moustache, round brass spectacles and a flat cap.
  box(ctx, -5.4, -1, 10.8, 9, 3, "#d8b04a");
  box(ctx, -3.8, 0, 7.6, 8, 1.6, "#7a5232");
  circle(ctx, 0, -6, 5, SKIN);
  outlined(ctx, "#f0ebe0", () => {
    ctx.beginPath();
    ctx.ellipse(0, -2.6, 3.8, 3.2, 0, 0, Math.PI);
    ctx.closePath();
  });
  box(ctx, -3.2, -4.4, 6.4, 1.3, 0.6, "#f0ebe0");
  ctx.strokeStyle = "#b8823a";
  ctx.lineWidth = 0.7;
  for (const x of [-1.9, 1.9]) {
    ctx.beginPath();
    ctx.arc(x, -6.6, 1.3, 0, Math.PI * 2);
    ctx.stroke();
  }
  eyes(ctx, -6.6, 1.9, 0.55);
  outlined(ctx, "#3b82f6", () => {
    ctx.beginPath();
    ctx.ellipse(0, -10, 5.4, 2, 0, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, 1, -10.4, 4.6, 1.2, 0.6, "#2463d6");
}

function drawWindUpBeetle(ctx: Ctx, anim: Anim): void {
  // A round clockwork beetle: six little legs, a domed shell with its side's
  // stripe, toy eyes and a brass key on its back (a stem and a flat grip).
  ctx.strokeStyle = "#4a3a2a";
  ctx.lineWidth = 1.1;
  for (const s of [-1, 1]) {
    for (const y of [1, 3.2, 5.4]) {
      ctx.beginPath();
      ctx.moveTo(s * 4.6, y);
      ctx.lineTo(s * 7.2, y + 1.6 - anim.bob * 0.2);
      ctx.stroke();
    }
  }
  outlined(ctx, ARABIC ? "#c9963a" : "#3f8f4a", () => {
    ctx.beginPath();
    ctx.ellipse(0, 3, 6, 5.4, 0, 0, Math.PI * 2);
  });
  box(ctx, -0.9, -2.2, 1.8, 10.2, 0.9, "#3b82f6");
  circle(ctx, 0, 8.4, 2.6, "#4a3a2a");
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-1, 8.6, 0.8, 0, Math.PI * 2);
  ctx.arc(1, 8.6, 0.8, 0, Math.PI * 2);
  ctx.fill();
  box(ctx, -0.5, -5.4, 1, 3.4, 0.4, "#d9a441");
  // The key's flat grip: a solid oval (never a ring on a stem).
  outlined(ctx, "#d9a441", () => {
    ctx.beginPath();
    ctx.ellipse(0, -6.8, 2.4, 1.4, 0, 0, Math.PI * 2);
  });
}

function drawKiteFlyer(ctx: Ctx, anim: Anim): void {
  if (ARABIC) {
    // The falconer: a sand robe with his side's sash, a beard, a sand turban,
    // and his falcon standing on his gloved fist.
    box(ctx, -5.4, -1, 10.8, 10, 3, "#e6d8b8");
    box(ctx, -5.4, 3.4, 10.8, 1.8, 0.8, "#3b82f6");
    circle(ctx, 0, -6, 5, SKIN);
    outlined(ctx, "#3a2a20", () => {
      ctx.beginPath();
      ctx.ellipse(0, -2.6, 3.2, 2.6, 0, 0, Math.PI);
      ctx.closePath();
    });
    eyes(ctx, -6.6, 1.8, 0.7);
    turbanHead(ctx, -6, 5, "#b9a888", "#3b82f6");
    box(ctx, -8.4, -2 - anim.swing * 2, 3, 3.6, 1, "#7a5232"); // the glove
    outlined(ctx, "#86694f", () => {
      ctx.beginPath();
      ctx.ellipse(-6.9, -5.4 - anim.swing * 2, 1.9, 2.6, 0, 0, Math.PI * 2);
    });
    circle(ctx, -6.9, -8.4 - anim.swing * 2, 1.4, "#86694f");
    circle(ctx, -6.6, -4.8 - anim.swing * 2, 1, "#e8dcc0");
    outlined(ctx, "#e2b23c", () => {
      ctx.beginPath();
      ctx.moveTo(-5.8, -8.6 - anim.swing * 2);
      ctx.lineTo(-4.6, -8.2 - anim.swing * 2);
      ctx.lineTo(-5.8, -7.8 - anim.swing * 2);
      ctx.closePath();
    });
    return;
  }
  // The Kite Flyer: a yellow T-shirt and green dungarees, two bunches, a mint
  // sun hat, and her delta kite high on its string (three panels, no spars).
  ctx.strokeStyle = "#f2ead8";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(4.6, 1);
  ctx.lineTo(7.4, -10.6 - anim.swing * 2);
  ctx.stroke();
  const kx = 7.4;
  const ky = -13 - anim.swing * 2;
  const panel = (pts: [number, number][], fill: string): void =>
    outlined(ctx, fill, () => {
      ctx.beginPath();
      ctx.moveTo(kx + pts[0][0], ky + pts[0][1]);
      for (const [px, py] of pts.slice(1)) ctx.lineTo(kx + px, ky + py);
      ctx.closePath();
    });
  panel([[0, -3.4], [-3.4, 2.6], [-1.1, 2.6]], "#b06ad8");
  panel([[0, -3.4], [-1.1, 2.6], [1.1, 2.6]], "#f2d24a");
  panel([[0, -3.4], [1.1, 2.6], [3.4, 2.6]], "#b06ad8");
  box(ctx, -5, -1, 10, 5, 2.6, "#f2d24a");
  box(ctx, -5, 3, 10, 5.4, 2.4, "#4f8a4a");
  box(ctx, -3, 0.6, 6, 3.6, 1, "#4f8a4a");
  for (const x of [-5.4, 5.4]) circle(ctx, x, -5.4, 1.8, "#5a3a26");
  circle(ctx, 0, -6, 4.8, SKIN);
  eyes(ctx, -6, 1.8, 0.7);
  outlined(ctx, "#9ad8b8", () => {
    ctx.beginPath();
    ctx.ellipse(0, -9.2, 7, 1.6, 0, 0, Math.PI * 2);
  });
  outlined(ctx, "#9ad8b8", () => {
    ctx.beginPath();
    ctx.arc(0, -9.4, 4.4, Math.PI, 0);
    ctx.closePath();
  });
  box(ctx, -4.4, -10.4, 8.8, 1.2, 0.6, "#3b82f6");
}

const TROOP_PAINTERS: Partial<Record<CardId, (ctx: Ctx, anim: Anim) => void>> = {
  knight: drawKnight,
  archers: drawArcher,
  firecracker: drawFirecracker,
  "magic-archer": drawMagicArcher,
  giant: drawGiant,
  musketeer: drawMusketeer,
  "mini-pekka": drawMiniPekka,
  skeletons: drawSkeleton,
  wizard: drawWizard,
  witch: drawWitch,
  "hog-rider": drawHogRider,
  balloon: drawBalloon,
  "baby-dragon": drawBabyDragon,
  gargoyles: drawGargoyle,
  valkyrie: drawValkyrie,
  prince: drawPrince,
  pekka: drawPekka,
  cannon: drawCannon,
  tombstone: drawTombstone,
  "elixir-collector": drawCollector,
  // New swarm/area cards reuse the closest existing art for their tiles.
  bats: drawGargoyle,
  minions: drawGargoyle,
  "skeleton-army": drawSkeleton,
  executioner: drawValkyrie,
  "stone-golem": drawStoneGolem,
  "pebble-golem": drawPebbleGolem,
  digger: drawDigger,
  "lamp-keeper": drawLampKeeper,
  toymaker: drawToymaker,
  "wind-up-beetle": drawWindUpBeetle,
  "kite-flyer": drawKiteFlyer,
};

/**
 * Draw a troop centered at (x, y) with pixel radius r.
 * `teamColor` paints the ground ring so sides stay readable.
 */
export function drawTroopCharacter(
  ctx: Ctx,
  cardId: CardId,
  x: number,
  y: number,
  r: number,
  teamColor: string,
  anim: Anim,
): void {
  const painter = TROOP_PAINTERS[cardId];
  if (!painter) return;

  // Ground shadow + team ring.
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.85, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fill();
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y - anim.bob * (r / 10));
  const s = r / 10;
  ctx.scale(anim.flip ? -s : s, s);
  painter(ctx, anim);
  ctx.restore();
}

function drawFireballArt(ctx: Ctx): void {
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 8);
  g.addColorStop(0, "#ffe082");
  g.addColorStop(0.55, "#ff9800");
  g.addColorStop(1, "#e64a19");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  // trailing flames
  ctx.fillStyle = "rgba(255,152,0,0.75)";
  ctx.beginPath();
  ctx.moveTo(-6, -5.5);
  ctx.quadraticCurveTo(-13, -9, -9, -1);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 3);
  ctx.quadraticCurveTo(-14, 5, -8, 6.5);
  ctx.closePath();
  ctx.fill();
}

function drawArrowsArt(ctx: Ctx): void {
  ctx.strokeStyle = "#8d6e63";
  ctx.lineWidth = 1.8;
  for (const dx of [-5, 0, 5]) {
    ctx.beginPath();
    ctx.moveTo(dx + 4, -8);
    ctx.lineTo(dx - 3, 6);
    ctx.stroke();
    // head
    ctx.fillStyle = "#9aa3ad";
    ctx.beginPath();
    ctx.moveTo(dx - 3.8, 8.2);
    ctx.lineTo(dx - 4.2, 4.4);
    ctx.lineTo(dx - 0.8, 5.8);
    ctx.closePath();
    ctx.fill();
    // fletching
    ctx.strokeStyle = "#e53935";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(dx + 4, -8);
    ctx.lineTo(dx + 6.5, -9.5);
    ctx.moveTo(dx + 4, -8);
    ctx.lineTo(dx + 2, -10.5);
    ctx.stroke();
    ctx.strokeStyle = "#8d6e63";
    ctx.lineWidth = 1.8;
  }
}

function drawZapArt(ctx: Ctx): void {
  // glow
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
  g.addColorStop(0, "rgba(255,241,118,0.9)");
  g.addColorStop(1, "rgba(255,241,118,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  // jagged bolt
  outlined(ctx, "#ffd600", () => {
    ctx.beginPath();
    ctx.moveTo(2.5, -9);
    ctx.lineTo(-3.5, 0.5);
    ctx.lineTo(-0.5, 0.5);
    ctx.lineTo(-2.5, 9);
    ctx.lineTo(3.5, -1.5);
    ctx.lineTo(0.5, -1.5);
    ctx.closePath();
  });
}

/**
 * Rage, drawn (the fallback when no 3D picture can be made). Classic: a
 * brass war horn sounding the charge, sparks bursting from its bell. The
 * Golden Age (حماسة): a naqqara, two small war drums, with two sticks.
 * Our own pictures: no bottle, no potion, no angry face.
 */
function drawRageArt(ctx: Ctx): void {
  if (ARABIC) return drawNaqqaraArt(ctx);
  // Sparks out of the bell (behind the horn's outline).
  ctx.lineCap = "round";
  for (const [a, len, c] of [[-1.25, 6, "#ffe46b"], [-0.75, 7, "#ffb43a"], [-0.25, 6.5, "#ffe46b"], [0.2, 5, "#ffb43a"]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(5.5 + Math.cos(a) * 3, -4.5 + Math.sin(a) * 3);
    ctx.lineTo(5.5 + Math.cos(a) * (3 + len), -4.5 + Math.sin(a) * (3 + len));
    ctx.stroke();
  }
  // The horn: a curved brass tube widening into a bell at the upper right.
  outlined(ctx, "#e3aa3e", () => {
    ctx.beginPath();
    ctx.moveTo(-9.5, 4.5);
    ctx.quadraticCurveTo(-2, 10, 3, -1.5);
    ctx.lineTo(1.5, -7.5);
    ctx.lineTo(10, -2.5);
    ctx.lineTo(5.5, 0.5);
    ctx.quadraticCurveTo(-1.5, 12.5, -10, 6.5);
    ctx.closePath();
  });
  // The bell's dark throat and two bands.
  outlined(ctx, "#4a2e10", () => {
    ctx.beginPath();
    ctx.ellipse(5.8, -5, 4.4, 1.6, -2.6, 0, Math.PI * 2);
  });
  ctx.strokeStyle = "#a8731f";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4.6, 6.2);
  ctx.lineTo(-4.4, 8.8);
  ctx.moveTo(0.8, 3.2);
  ctx.lineTo(2.6, 5.4);
  ctx.stroke();
  // A team-blue tassel hanging from the horn.
  ctx.strokeStyle = "#3b82f6";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2, 7.6);
  ctx.lineTo(-2, 10);
  ctx.stroke();
  outlined(ctx, "#3b82f6", () => {
    ctx.beginPath();
    ctx.moveTo(-2, 9.5);
    ctx.lineTo(-3.2, 12);
    ctx.lineTo(-0.8, 12);
    ctx.closePath();
  });
}

/** Golden Age Rage (حماسة): a naqqara, two copper kettle drums, a stick striking. */
function drawNaqqaraArt(ctx: Ctx): void {
  const drum = (x: number, y: number, r: number): void => {
    outlined(ctx, "#c4733c", () => {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.95, 0, 0, Math.PI);
      ctx.closePath();
    });
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.8, y + r * 0.5);
    ctx.quadraticCurveTo(x, y + r * 0.75, x + r * 0.8, y + r * 0.5);
    ctx.stroke();
    outlined(ctx, "#f2e2c0", () => {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.38, 0, 0, Math.PI * 2);
    });
  };
  drum(5.5, 2, 5);
  drum(-3.5, 1, 6.5);
  // Two sticks: one on the big drum's skin, one raised.
  ctx.lineCap = "round";
  for (const [x0, y0, x1, y1] of [[4.5, -9, -3, 0], [11, -6, 7.5, -10.5]] as const) {
    ctx.strokeStyle = "#8a5a30";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    circle(ctx, x1, y1, 1.3, "#8a5a30");
  }
  // Sparks off the skin.
  for (const [a, c] of [[-2.4, "#ffe46b"], [-1.9, "#ffb43a"], [-2.9, "#ffe46b"]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3 + Math.cos(a) * 2, -0.5 + Math.sin(a) * 2);
    ctx.lineTo(-3 + Math.cos(a) * 6, -0.5 + Math.sin(a) * 6);
    ctx.stroke();
  }
}

function drawFreezeArt(ctx: Ctx): void {
  // icy glow
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
  g.addColorStop(0, "rgba(178,235,255,0.95)");
  g.addColorStop(1, "rgba(79,216,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  // six-arm snowflake
  ctx.strokeStyle = "#e3f6ff";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dx * 8, dy * 8);
    // side barbs
    ctx.moveTo(dx * 5, dy * 5);
    ctx.lineTo(dx * 5 + Math.cos(a + 2.3) * 2.2, dy * 5 + Math.sin(a + 2.3) * 2.2);
    ctx.moveTo(dx * 5, dy * 5);
    ctx.lineTo(dx * 5 + Math.cos(a - 2.3) * 2.2, dy * 5 + Math.sin(a - 2.3) * 2.2);
    ctx.stroke();
  }
  circle(ctx, 0, 0, 1.3, "#ffffff");
}


/** A heart, its point down, centred near (0, 0), `w` across. */
function heartPath(ctx: Ctx, w: number): void {
  const h = w * 0.92;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.bezierCurveTo(-w * 0.18, h * 0.32, -w * 0.5, h * 0.1, -w * 0.5, -h * 0.12);
  ctx.bezierCurveTo(-w * 0.5, -h * 0.52, -w * 0.06, -h * 0.58, 0, -h * 0.32);
  ctx.bezierCurveTo(w * 0.06, -h * 0.58, w * 0.5, -h * 0.52, w * 0.5, -h * 0.12);
  ctx.bezierCurveTo(w * 0.5, h * 0.1, w * 0.18, h * 0.32, 0, h * 0.5);
  ctx.closePath();
}

/**
 * Heal: a soft green heart in a glowing ring (it was a plus sign: a plus is
 * a cross, and no cross is drawn anywhere). In the Golden Age (شفاء) a
 * physician's flask with herbs instead: a round glass flask of an amber
 * draught, a cork and a tied cord, with a sprig of leaves at its side.
 */
function drawHealArt(ctx: Ctx): void {
  if (ARABIC) return drawFlaskArt(ctx);
  ctx.fillStyle = "#1d5e38";
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8effb0";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "#6ee7a0";
  heartPath(ctx, 15);
  ctx.fill();
  ctx.fillStyle = "#d9ffe6";
  ctx.save();
  ctx.translate(-1.6, -1.4);
  heartPath(ctx, 6.4);
  ctx.fill();
  ctx.restore();
}

/** Golden Age Heal (شفاء): the physician's flask with herbs. */
function drawFlaskArt(ctx: Ctx): void {
  // Herbs behind the flask: two sprigs of leaves.
  for (const [x, tilt, c] of [[-6.5, -0.35, "#3f8a3a"], [6.5, 0.35, "#74b04e"]] as const) {
    ctx.strokeStyle = "#4f6e2a";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x * 0.6, 9);
    ctx.lineTo(x + Math.sin(tilt) * 4, -6);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const y = 6 - i * 3.6;
      const lx = x * 0.6 + ((x + Math.sin(tilt) * 4 - x * 0.6) * (9 - y)) / 15;
      outlined(ctx, c, () => {
        ctx.beginPath();
        ctx.ellipse(lx + (i % 2 ? 1.6 : -1.6), y, 1.1, 2.2, i % 2 ? 0.7 : -0.7, 0, Math.PI * 2);
      });
    }
  }
  // The glass belly, its lower part the amber draught.
  outlined(ctx, "#d4eee6", () => {
    ctx.beginPath();
    ctx.arc(0, 3.5, 7, 0, Math.PI * 2);
  });
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 3.5, 6.4, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#d9a03e";
  ctx.fillRect(-7, 2.5, 14, 9);
  ctx.restore();
  // The neck, the cork and the tied cord.
  outlined(ctx, "#d4eee6", () => {
    ctx.beginPath();
    ctx.rect(-1.8, -9, 3.6, 6.4);
  });
  outlined(ctx, "#a77544", () => {
    ctx.beginPath();
    ctx.rect(-2, -11.5, 4, 2.8);
  });
  ctx.strokeStyle = "#8a3a24";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(2, -6);
  ctx.stroke();
  // The glass's shine.
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.quadraticCurveTo(-4.6, 2.5, -3.6, 4.5);
  ctx.stroke();
}

/** Tornado: a grey spiral funnel. */
function drawTornadoArt(ctx: Ctx): void {
  ctx.strokeStyle = "#cfd6e0";
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const w = 9 - i * 2.1;
    ctx.lineWidth = 2.4 - i * 0.35;
    ctx.beginPath();
    ctx.arc(0, -5 + i * 3.4, w, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  }
  ctx.fillStyle = "#aab4c4";
  ctx.beginPath();
  ctx.arc(0, 8.4, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Skeleton Barrel: a wooden keg with a peeking skull. In the Golden Age it
 * is برميل المشاة (the foot-soldier barrel), so one of the المشاة peeks
 * out instead: a turbaned face, two hands on the rim and his spear tip.
 * That edition has no undead.
 */
function drawBarrelArt(ctx: Ctx): void {
  ctx.fillStyle = "#8a5a30";
  ctx.beginPath();
  ctx.ellipse(0, 1, 7.5, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5c3a1c";
  ctx.lineWidth = 1.4;
  for (const y of [-4, 1, 6]) {
    ctx.beginPath();
    ctx.moveTo(-7.2, y);
    ctx.quadraticCurveTo(0, y + 1.6, 7.2, y);
    ctx.stroke();
  }
  if (ARABIC) return drawBarrelSoldier(ctx);
  circle(ctx, 0, -6.5, 4, "#f5f2ea");
  circle(ctx, -1.5, -7, 1, "#1f2430");
  circle(ctx, 1.5, -7, 1, "#1f2430");
}

/** Golden Age: a foot soldier (one of المشاة) peeking over the barrel's rim. */
function drawBarrelSoldier(ctx: Ctx): void {
  // His spear, held upright behind him: shaft, then the steel tip.
  ctx.strokeStyle = "#6b4426";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(4.6, -2.5);
  ctx.lineTo(5.6, -12);
  ctx.stroke();
  outlined(ctx, "#d8e2ec", () => {
    ctx.beginPath();
    ctx.moveTo(5.75, -15.2);
    ctx.lineTo(6.75, -11.6);
    ctx.lineTo(4.65, -11.8);
    ctx.closePath();
  });
  // Face, smiling, with small eyes (never a skull's sockets).
  circle(ctx, 0, -6, 3.7, SKIN);
  ctx.fillStyle = "#3a2a1e";
  ctx.beginPath();
  ctx.arc(-1.25, -6, 0.55, 0, Math.PI * 2);
  ctx.arc(1.25, -6, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9a5a3a";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(0, -4.9, 1.1, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // Cream turban with a sand wrap, as on the 3D المشاة.
  outlined(ctx, "#f5f0e6", () => {
    ctx.beginPath();
    ctx.ellipse(0, -8.6, 4.3, 2.9, 0, Math.PI, 0);
    ctx.lineTo(4.3, -8.1);
    ctx.ellipse(0, -8.1, 4.3, 1.1, 0, 0, Math.PI);
    ctx.closePath();
  });
  ctx.strokeStyle = "#e8d5a8";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-3.9, -9.4);
  ctx.quadraticCurveTo(0, -7.6, 3.9, -9.4);
  ctx.stroke();
  // The barrel's front rim over his chin, and his hands gripping it.
  outlined(ctx, "#8a5a30", () => {
    ctx.beginPath();
    ctx.ellipse(0, -2.3, 6.9, 1.4, 0, 0, Math.PI * 2);
  });
  for (const x of [-4.4, 4.4]) {
    outlined(ctx, SKIN, () => {
      ctx.beginPath();
      ctx.ellipse(x, -3.2, 1.3, 0.8, 0, 0, Math.PI * 2);
    });
  }
}

/** Comet: a dark flaming rock diving down-left, its fire streaming behind it. */
function drawCometArt(ctx: Ctx): void {
  // Flame tail, widest at the rock, streaming to the upper right.
  const tail = (color: string, w: number, len: number): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-2 - w * 0.7, 2 - w * 0.7);
    ctx.quadraticCurveTo(len * 0.45, -len * 0.2, len * 0.7, -len * 0.7);
    ctx.quadraticCurveTo(len * 0.2, -len * 0.45, -2 + w * 0.7, 2 + w * 0.7);
    ctx.closePath();
    ctx.fill();
  };
  tail("rgba(230,74,25,0.9)", 6.5, 15);
  tail("rgba(255,152,0,0.95)", 4.8, 12);
  tail("#ffe082", 3, 8.5);
  // The rock: a lumpy basalt boulder split by lava veins.
  outlined(ctx, "#5a4740", () => rockPath(ctx, -2.5, 2.5, 6.2));
  ctx.strokeStyle = "#ffa040";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-6.5, 1);
  ctx.lineTo(-3, 2.5);
  ctx.lineTo(-1.5, 6);
  ctx.moveTo(-3, 2.5);
  ctx.lineTo(1.5, 0.5);
  ctx.moveTo(-4.5, -2);
  ctx.lineTo(-2.5, -0.5);
  ctx.stroke();
  // Embers.
  ctx.fillStyle = "#ffc061";
  for (const [x, y, r] of [[7, -6, 0.9], [9.5, -3, 0.7], [4.5, -9, 0.6]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMirrorArt(ctx: Ctx): void {
  // Ornate gold hand mirror; the glass echoes a tiny second card.
  ctx.fillStyle = "#d9a93f";
  ctx.beginPath();
  ctx.ellipse(0, -2.5, 8, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b9c9f0";
  ctx.beginPath();
  ctx.ellipse(0, -2.5, 6, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Reflection sweep.
  ctx.strokeStyle = "#eef4ff";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-3.4, 1.5);
  ctx.lineTo(2.4, -6.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.8, 2.2);
  ctx.lineTo(3.6, -3.8);
  ctx.stroke();
  // Handle + finial.
  ctx.fillStyle = "#d9a93f";
  ctx.fillRect(-1.4, 6, 2.8, 5.5);
  circle(ctx, 0, 12, 1.6, "#b0812a");
}

/** Static portrait used for HUD card slots and the next-card preview. */
export function drawCardArt(
  ctx: Ctx,
  cardId: CardId,
  x: number,
  y: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  if (cardId === "fireball") drawFireballArt(ctx);
  else if (cardId === "arrows") drawArrowsArt(ctx);
  else if (cardId === "zap") drawZapArt(ctx);
  else if (cardId === "rage") drawRageArt(ctx);
  else if (cardId === "freeze") drawFreezeArt(ctx);
  else if (cardId === "heal") drawHealArt(ctx);
  else if (cardId === "tornado") drawTornadoArt(ctx);
  else if (cardId === "skeleton-barrel") drawBarrelArt(ctx);
  else if (cardId === "mirror") drawMirrorArt(ctx);
  else if (cardId === "comet") drawCometArt(ctx);
  else TROOP_PAINTERS[cardId]?.(ctx, STILL);
  ctx.restore();
}
