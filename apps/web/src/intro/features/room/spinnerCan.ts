import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** The Spinner flavours on the desk. */
export type CanFlavour = 'original' | 'watermelon';

/** Label size: the wrap of a slim 250 ml can is about 1.6 times as long as it is tall. */
const W = 1024;
const H = 640;
const SANS = '"Inter Variable", "Helvetica Neue", sans-serif';

interface Palette {
  top: string;
  bottom: string;
  /** Darker diagonal swooshes across the metal (the watermelon can). */
  swoosh?: string;
  /** Small line over the drink name, when the can has one. */
  kicker?: string;
}

const PALETTES: Record<CanFlavour, Palette> = {
  // Metallic royal blue shading to violet at the foot.
  original: { top: '#2a4fe0', bottom: '#2d1d93' },
  // Metallic green with darker green swooshes.
  watermelon: {
    top: '#1caa4c',
    bottom: '#0c6b2f',
    swoosh: 'rgba(3,62,26,0.6)',
    kicker: 'FORMULATED',
  },
};

/** Draws at the label's own position and one wrap either side, so nothing breaks at the seam. */
function wrapped(draw: (dx: number) => void) {
  for (const dx of [-W, 0, W]) draw(dx);
}

/**
 * A trail of halftone dots swinging round an ellipse, swelling from nothing
 * and fading out again, a few rows deep: the ball's path printed on the can.
 */
function dotTrail(
  ctx: CanvasRenderingContext2D,
  trail: {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    rot: number;
    from: number;
    to: number;
    size: number;
    rows: number;
  },
) {
  const { cx, cy, rx, ry, rot, from, to, size, rows } = trail;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  for (let row = 0; row < rows; row++) {
    const inset = row * size * 2.6;
    const dot = size * (1 - row * 0.28);
    const steps = Math.round((Math.abs(to - from) * Math.max(rx, ry)) / (size * 2.3));
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const r = dot * Math.sin(Math.PI * Math.pow(f, 0.75));
      if (r < 0.7) continue;
      const a = from + (to - from) * f;
      const ex = Math.cos(a) * (rx - inset);
      const ey = Math.sin(a) * (ry - inset);
      const x = cx + ex * cos - ey * sin;
      const y = cy + ex * sin + ey * cos;
      wrapped((dx) => {
        ctx.beginPath();
        ctx.arc(x + dx, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
}

/** Thin light streaks raking across the can, bright in the middle. */
function streaks(ctx: CanvasRenderingContext2D, rng: () => number, count: number) {
  for (let n = 0; n < count; n++) {
    const x = rng() * W;
    const y = rng() * H;
    const length = 160 + rng() * 320;
    const angle = -0.5 + (rng() - 0.5) * 0.2;
    const x1 = x + Math.cos(angle) * length;
    const y1 = y + Math.sin(angle) * length;
    const shine = ctx.createLinearGradient(x, y, x1, y1);
    const alpha = 0.25 + rng() * 0.45;
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = shine;
    ctx.lineWidth = 1 + rng() * 2.2;
    wrapped((dx) => {
      ctx.save();
      ctx.translate(dx, 0);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.restore();
    });
  }
}

/**
 * The logo's squared, techno capitals as stroke centrelines on a grid one
 * unit wide and 1.7 tall (y down), with the corners cut off at an angle.
 */
type Letter = 'S' | 'P' | 'I' | 'N' | 'E' | 'R';

const GLYPHS: Record<Letter, { width: number; strokes: [number, number][][] }> = {
  S: {
    width: 1,
    strokes: [
      [
        [1, 0],
        [0.32, 0],
        [0, 0.32],
        [0, 0.85],
        [1, 0.85],
        [1, 1.38],
        [0.68, 1.7],
        [0, 1.7],
      ],
    ],
  },
  P: {
    width: 1,
    strokes: [
      [
        [0, 1.7],
        [0, 0],
        [0.68, 0],
        [1, 0.32],
        [1, 0.6],
        [0.72, 0.9],
        [0, 0.9],
      ],
    ],
  },
  I: {
    width: 0,
    strokes: [
      [
        [0, 0.62],
        [0, 1.7],
      ],
    ],
  },
  N: {
    width: 1,
    strokes: [
      [
        [0, 1.7],
        [0, 0],
        [1, 1.7],
        [1, 0],
      ],
    ],
  },
  E: {
    width: 0.95,
    strokes: [
      [
        [0.95, 0],
        [0, 0],
        [0, 1.7],
        [0.95, 1.7],
      ],
      [
        [0, 0.85],
        [0.78, 0.85],
      ],
    ],
  },
  R: {
    width: 1,
    strokes: [
      [
        [0, 1.7],
        [0, 0],
        [0.68, 0],
        [1, 0.32],
        [1, 0.6],
        [0.72, 0.9],
        [0, 0.9],
      ],
      [
        [0.42, 0.9],
        [1, 1.7],
      ],
    ],
  },
};

const LOGO: Letter[] = ['S', 'P', 'I', 'N', 'N', 'E', 'R'];
const GAP = 0.6;
const STROKE = 0.34;

function logoLength(): number {
  return LOGO.reduce((sum, ch, i) => sum + GLYPHS[ch].width + (i ? GAP : 0), 0) + STROKE;
}

/** A white cricket ball with its red seam and the stitching either side, sitting over the I. */
function cricketBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e11d27';
  ctx.lineWidth = r * 0.18;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  shade.addColorStop(0, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(120,130,150,0.45)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // The seam curves across the ball, stitched both sides.
  ctx.strokeStyle = '#d0202a';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(x - r * 1.35, y, r * 1.25, -0.72, 0.72);
  ctx.stroke();
  ctx.strokeStyle = '#8a8f99';
  ctx.lineWidth = r * 0.07;
  for (const offset of [-0.22, 0.22]) {
    for (let a = -0.62; a <= 0.62; a += 0.16) {
      const rr = r * (1.25 + offset);
      const sx = x - r * 1.35 + Math.cos(a) * rr;
      const sy = y + Math.sin(a) * rr;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.06, sy - r * 0.04);
      ctx.lineTo(sx + r * 0.06, sy + r * 0.04);
      ctx.stroke();
    }
  }
}

/**
 * SPINNER up the can, reading bottom to top: red techno capitals outlined
 * in white over a soft shadow, with the cricket ball for the I's dot.
 * `x` is the left edge of the letters (their tops face left) and the word
 * runs from `bottom` up `length` pixels.
 */
function logo(ctx: CanvasRenderingContext2D, x: number, bottom: number, length: number) {
  const unit = length / logoLength();
  ctx.save();
  ctx.translate(x, bottom);
  ctx.rotate(-Math.PI / 2);
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 4;
  ctx.lineCap = 'butt';
  const paths: [number, number][][] = [];
  let ballAt: [number, number] = [0, 0];
  let advance = STROKE / 2;
  for (const ch of LOGO) {
    const glyph = GLYPHS[ch];
    for (const stroke of glyph.strokes) paths.push(stroke.map(([gx, gy]) => [advance + gx, gy]));
    if (ch === 'I') ballAt = [advance, 0.18];
    advance += glyph.width + GAP;
  }
  const trace = (path: [number, number][]) => {
    ctx.beginPath();
    path.forEach(([px, py], i) =>
      i ? ctx.lineTo(px * unit, py * unit) : ctx.moveTo(px * unit, py * unit),
    );
    ctx.stroke();
  };
  const outline = unit * 0.15;
  ctx.strokeStyle = 'rgba(8,6,30,0.45)';
  ctx.lineWidth = unit * STROKE + outline * 2 + 4;
  ctx.save();
  ctx.translate(-5, 7);
  paths.forEach(trace);
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = unit * STROKE + outline * 2;
  paths.forEach(trace);
  const red = ctx.createLinearGradient(0, 0, 0, unit * 1.7);
  red.addColorStop(0, '#ff3a3f');
  red.addColorStop(0.55, '#e11d27');
  red.addColorStop(1, '#a8101a');
  ctx.strokeStyle = red;
  ctx.lineWidth = unit * STROKE;
  paths.forEach(trace);
  cricketBall(ctx, ballAt[0] * unit, ballAt[1] * unit, unit * 0.3);
  ctx.restore();
}

/** Text running up the can (rotated a quarter turn anticlockwise), centred on `cx`, `cy`. */
function upText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, font: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 2);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** The four red vitamin capsules and their caption. */
function vitamins(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const pill = { w: 58, h: 26 };
  ['B2', 'B3', 'B6', 'B12'].forEach((label, i) => {
    const px = x + (i % 2) * (pill.w + 10);
    const py = y + Math.floor(i / 2) * (pill.h + 9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(px - 2, py - 2, pill.w + 4, pill.h + 4, (pill.h + 4) / 2);
    ctx.fill();
    ctx.fillStyle = '#d61c26';
    ctx.beginPath();
    ctx.roundRect(px, py, pill.w, pill.h, pill.h / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(px + pill.h / 2, py + 4, pill.w - pill.h, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 17px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + pill.w / 2, py + pill.h / 2 + 1);
  });
  ctx.font = `italic 700 22px ${SANS}`;
  ctx.fillText('Vitamins', x + pill.w + 5, y + pill.h * 2 + 28);
}

/** The back: volume, a white nutrition panel of fine print, a warning and the barcode. */
function backPanel(ctx: CanvasRenderingContext2D, rng: () => number, x: number) {
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 40px ${SANS}`;
  ctx.fillText('250ml', x, 92);
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText('CAFFEINATED DRINK · PRODUCT OF SRI LANKA', x, 120);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, 146, 220, 196, 8);
  ctx.fill();
  ctx.fillStyle = '#1b1d24';
  ctx.font = `800 15px ${SANS}`;
  ctx.fillText('NUTRITION INFORMATION', x + 12, 170);
  ctx.fillRect(x + 12, 178, 196, 2);
  for (let row = 0; row < 9; row++) {
    const y = 194 + row * 16;
    ctx.fillStyle = 'rgba(27,29,36,0.55)';
    ctx.fillRect(x + 12, y, 70 + rng() * 50, 5);
    ctx.fillRect(x + 168 + rng() * 14, y, 26, 5);
  }

  // Warning text, too fine to read: rows of grey ticks.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let row = 0; row < 6; row++) {
    let lx = x;
    while (lx < x + 220) {
      const word = 8 + rng() * 26;
      ctx.fillRect(lx, 366 + row * 12, Math.min(word, x + 220 - lx), 4);
      lx += word + 5;
    }
  }

  // Barcode on a white patch.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 30, 452, 150, 92);
  ctx.fillStyle = '#111111';
  let bx = x + 42;
  while (bx < x + 168) {
    const bar = 1 + Math.floor(rng() * 3) * 1.5;
    ctx.fillRect(bx, 460, bar, 64);
    bx += bar + 1.5 + Math.floor(rng() * 3) * 1.5;
  }
  ctx.font = `500 13px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('4 792024 017650', x + 105, 538);
}

/** A slice of watermelon: red flesh, pale and green rind, black pips. */
function watermelonSlice(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  for (const [color, radius] of [
    ['#0d5e24', r],
    ['#e8f2d0', r * 0.9],
    ['#f2354a', r * 0.84],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#1a1210';
  for (let i = 0; i < 7; i++) {
    const a = 0.35 + (i / 6) * (Math.PI - 0.7);
    const d = r * (i % 2 ? 0.42 : 0.6);
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * 0.035, r * 0.065, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The printed wall of a Spinner can, the Sri Lankan caffeinated drink sold
 * in slim 250 ml cans: metallic blue (or green for watermelon), SPINNER in
 * red techno capitals running up the front with a cricket ball over the I,
 * halftone dot trails swinging round like a spun ball's path, light streaks,
 * the vitamin capsules, the slogan in script and the fine print round the
 * back. The middle of the wrap is the front of the can.
 */
export function spinnerLabelTexture(flavour: CanFlavour): Texture {
  const palette = PALETTES[flavour];
  const rng = createRng(flavour === 'original' ? 71 : 72);
  const { canvas, ctx } = createCanvas(W, H);

  const metal = ctx.createLinearGradient(0, 0, 0, H);
  metal.addColorStop(0, palette.top);
  metal.addColorStop(1, palette.bottom);
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, W, H);
  // Softer, lighter bands where the ink is thinner over the bright metal.
  for (const [cx, w] of [
    [0.44, 0.08],
    [0.8, 0.05],
    [0.15, 0.06],
  ] as const) {
    const band = ctx.createLinearGradient((cx - w) * W, 0, (cx + w) * W, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect((cx - w) * W, 0, w * 2 * W, H);
  }

  if (palette.swoosh) {
    ctx.fillStyle = palette.swoosh;
    for (const [x0, lift] of [
      [0.05, 0.1],
      [0.42, 0.62],
      [0.7, 0.3],
    ] as const) {
      wrapped((dx) => {
        const sx = x0 * W + dx;
        const sy = lift * H;
        ctx.beginPath();
        ctx.moveTo(sx - 120, sy + 260);
        ctx.bezierCurveTo(sx + 40, sy + 120, sx + 220, sy - 40, sx + 460, sy - 130);
        ctx.lineTo(sx + 470, sy - 60);
        ctx.bezierCurveTo(sx + 240, sy + 20, sx + 80, sy + 170, sx - 40, sy + 300);
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  // The ball's path: white halftone trails looping round the logo.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  dotTrail(ctx, {
    cx: W * 0.5,
    cy: H * 0.5,
    rx: 330,
    ry: 210,
    rot: -0.35,
    from: 2.6,
    to: 6.6,
    size: 7,
    rows: 3,
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  dotTrail(ctx, {
    cx: W * 0.56,
    cy: H * 0.58,
    rx: 250,
    ry: 120,
    rot: 0.4,
    from: -0.4,
    to: 2.8,
    size: 5,
    rows: 2,
  });
  dotTrail(ctx, {
    cx: W * 0.06,
    cy: H * 0.45,
    rx: 200,
    ry: 260,
    rot: 0.2,
    from: 3.6,
    to: 6.0,
    size: 5,
    rows: 2,
  });
  streaks(ctx, rng, 14);

  // The logo up the front, the drink's name beside it.
  const top = H * 0.06;
  const bottom = flavour === 'watermelon' ? H * 0.8 : H * 0.92;
  logo(ctx, W * 0.405, bottom, bottom - top);
  ctx.fillStyle = '#ffffff';
  const nameX = W * 0.575;
  const middle = (top + bottom) / 2;
  if (palette.kicker) {
    upText(ctx, palette.kicker, nameX - 4, middle, `800 22px ${SANS}`);
    upText(ctx, 'CAFFEINATED DRINK', nameX + 28, middle, `900 34px ${SANS}`);
  } else {
    upText(ctx, 'CAFFEINATED DRINK', nameX + 8, middle, `900 38px ${SANS}`);
  }

  vitamins(ctx, W * 0.65, H * 0.07);

  if (flavour === 'watermelon') {
    // The slice under the drink's name and the flavour across the foot, both
    // kept within the face that turns to the room rather than round the side.
    watermelonSlice(ctx, W * 0.62, H * 0.765, 44);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#e01b2a';
    for (const [text, size, y] of [
      ['WATERMELON', 40, H * 0.875],
      ['FLAVORED', 30, H * 0.945],
    ] as const) {
      ctx.font = `italic 900 ${size}px ${SANS}`;
      ctx.lineWidth = size * 0.2;
      ctx.strokeText(text, W * 0.5, y);
      ctx.fillText(text, W * 0.5, y);
    }
  }

  // The slogan in silver script.
  ctx.fillStyle = '#eef0f6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 44px "Caveat", cursive`;
  const sloganY = flavour === 'watermelon' ? H * 0.42 : H * 0.84;
  ctx.fillText('Unleash the', W * 0.75, sloganY - 22);
  ctx.fillText('Champion in You', W * 0.75, sloganY + 20);

  backPanel(ctx, rng, W * 0.06);
  return canvasTexture(canvas);
}
