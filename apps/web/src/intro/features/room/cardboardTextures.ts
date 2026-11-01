import { type Texture } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';
import { HAND_FONT } from '@/intro/shared/textures/stickyNote';

const SIZE = 512;
/** C-flute pitch: the faint washboard the corrugation telegraphs through the liner. */
const FLUTE_MM = 7.6;
const INK = 'rgba(38,32,30,0.72)';
const MARKER = 'rgba(18,18,24,0.9)';

export interface FaceMaps {
  map: Texture;
  normalMap: Texture;
}

/** Drawing on one face, in millimetres from its top-left corner. */
export interface Ink {
  ctx: CanvasRenderingContext2D;
  /** Height: 128 grey is the board's surface, darker is pressed in. */
  bump: CanvasRenderingContext2D;
  rng: () => number;
  width: number;
  height: number;
}

export interface Face {
  /** Size of the face in millimetres. */
  width: number;
  height: number;
  seed: number;
  /** Board from another batch is a shade lighter or darker. */
  tone?: number;
  draw?: (ink: Ink) => void;
}

/**
 * One face of a corrugated box: recycled kraft liner, mottled, with fibres
 * and dark specks in it and the flutes showing through as a faint
 * washboard; the edges greyed and rubbed pale where it has been carried;
 * then whatever `draw` prints, writes or tears on top.
 */
export function kraftFace(face: Face): FaceMaps {
  const rng = createRng(face.seed);
  const color = createCanvas(SIZE);
  const bump = createCanvas(SIZE);
  const sx = SIZE / face.width;
  const sy = SIZE / face.height;
  const tone = face.tone ?? 1;

  const mottle = fbm(SIZE, { cellsX: 5, cellsY: 5, octaves: 5, seed: face.seed });
  const image = color.ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const flute = Math.sin(((x / sx) * Math.PI * 2) / FLUTE_MM);
      const shade = tone * (0.88 + 0.18 * (mottle[i] ?? 0.5) + 0.022 * flute);
      image.data[i * 4] = 172 * shade;
      image.data[i * 4 + 1] = 127 * shade;
      image.data[i * 4 + 2] = 84 * shade;
      image.data[i * 4 + 3] = 255;
    }
  }
  color.ctx.putImageData(image, 0, 0);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, SIZE, SIZE);

  const ctx = color.ctx;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  bump.ctx.setTransform(sx, 0, 0, sy, 0, 0);
  // Fibres: short hairs of lighter and darker pulp.
  ctx.lineCap = 'round';
  for (let n = 0; n < 2600; n++) {
    const x = rng() * face.width;
    const y = rng() * face.height;
    const a = rng() * Math.PI;
    const l = 1 + rng() * 4;
    ctx.strokeStyle =
      rng() > 0.45 ? `rgba(212,178,132,${0.1 * rng()})` : `rgba(96,64,38,${0.12 * rng()})`;
    ctx.lineWidth = 0.25 + rng() * 0.35;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // Specks of recycled ink and grit.
  for (let n = 0; n < 500; n++) {
    ctx.fillStyle = `rgba(52,38,28,${0.15 + rng() * 0.3})`;
    ctx.fillRect(rng() * face.width, rng() * face.height, 0.4 + rng() * 0.8, 0.4 + rng() * 0.6);
  }
  // Handled edges: grey grime in a soft band, the liner rubbed pale on the very edge.
  ctx.filter = `blur(${(4 * sx).toFixed(1)}px)`;
  ctx.strokeStyle = 'rgba(70,58,48,0.22)';
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, face.width, face.height);
  ctx.filter = 'none';
  for (let n = 0; n < 160; n++) {
    const along = rng();
    const side = Math.floor(rng() * 4);
    const x = side < 2 ? along * face.width : side === 2 ? rng() * 3 : face.width - rng() * 3;
    const y = side >= 2 ? along * face.height : side === 0 ? rng() * 3 : face.height - rng() * 3;
    ctx.fillStyle = `rgba(214,190,152,${0.12 + rng() * 0.25})`;
    ctx.fillRect(x, y, 1 + rng() * 6, 0.6 + rng() * 1.6);
  }

  face.draw?.({ ctx, bump: bump.ctx, rng, width: face.width, height: face.height });

  const pixels = bump.ctx.getImageData(0, 0, SIZE, SIZE).data;
  const field = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const flute = Math.sin(((x / sx) * Math.PI * 2) / FLUTE_MM);
      field[i] = (pixels[i * 4] ?? 128) / 255 + 0.035 * flute + 0.012 * rng();
    }
  }
  return {
    map: canvasTexture(color.canvas),
    normalMap: normalTexture(field, SIZE, 1.4, { color: false }),
  };
}

/** The ISO "this way up" mark: two arrows over a bar, in a box. */
export function upArrows({ ctx }: Ink, x: number, y: number, size: number, color = INK) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * 0.07;
  ctx.strokeRect(x, y, size, size);
  for (const ax of [x + size * 0.32, x + size * 0.68]) {
    ctx.fillRect(ax - size * 0.045, y + size * 0.36, size * 0.09, size * 0.4);
    ctx.beginPath();
    ctx.moveTo(ax - size * 0.15, y + size * 0.4);
    ctx.lineTo(ax, y + size * 0.16);
    ctx.lineTo(ax + size * 0.15, y + size * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(x + size * 0.15, y + size * 0.8, size * 0.7, size * 0.06);
}

/** The box maker's certificate printed on a flap: a ringed seal of tiny capitals. */
export function certificate({ ctx }: Ink, cx: number, cy: number, r: number) {
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = r * 0.04;
  for (const k of [1, 0.78]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = ['BOX CERTIFICATE', 'SINGLE WALL', 'EDGE CRUSH TEST', '32 ECT', 'MAX 30 KG'];
  lines.forEach((line, i) => {
    ctx.font = `700 ${r * (i === 3 ? 0.24 : 0.11)}px "Arial Narrow", sans-serif`;
    ctx.fillText(line, cx, cy + (i - 2) * r * 0.24, r * 1.4);
  });
  ctx.font = `700 ${r * 0.12}px "Arial Narrow", sans-serif`;
  const ring = 'MADE BY HALDEN PACKAGING  ·  ';
  for (let i = 0; i < ring.length * 2; i++) {
    const a = -Math.PI / 2 + (i / (ring.length * 2)) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r * 0.89, cy + Math.sin(a) * r * 0.89);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(ring[i % ring.length] ?? '', 0, 0);
    ctx.restore();
  }
}

/** The chasing-arrows recycling loop. */
export function recycle({ ctx }: Ink, cx: number, cy: number, r: number) {
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = r * 0.16;
  for (let k = 0; k < 3; k++) {
    const a0 = (k / 3) * Math.PI * 2 - Math.PI / 2 + 0.25;
    const a1 = a0 + (Math.PI * 2) / 3 - 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
    const tip = { x: cx + Math.cos(a1 + 0.2) * r, y: cy + Math.sin(a1 + 0.2) * r };
    const back = a1 + 0.2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(
      tip.x + Math.cos(back - 0.5) * r * 0.45 + Math.cos(a1) * r * 0.2,
      tip.y + Math.sin(back - 0.5) * r * 0.45 + Math.sin(a1) * r * 0.2,
    );
    ctx.lineTo(
      tip.x + Math.cos(back + 0.5) * r * 0.45 - Math.cos(a1) * r * 0.2,
      tip.y + Math.sin(back + 0.5) * r * 0.45 - Math.sin(a1) * r * 0.2,
    );
    ctx.closePath();
    ctx.fill();
  }
}

/** Marker-pen handwriting, a little crooked, the ink pooling where the nib paused. */
export function marker(
  { ctx }: Ink,
  text: string,
  x: number,
  y: number,
  size: number,
  angle = 0,
  struck = false,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `700 ${size}px ${HAND_FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = MARKER;
  ctx.fillText(text, 0, 0);
  if (struck) {
    const w = ctx.measureText(text).width;
    ctx.strokeStyle = MARKER;
    ctx.lineWidth = size * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-size * 0.1, -size * 0.32);
    ctx.lineTo(w + size * 0.1, -size * 0.26);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Where old tape was peeled off: the top liner torn away with it, leaving
 * a pale fibrous strip with ragged edges and scraps of tape still stuck.
 */
export function tapeScar({ ctx, bump, rng }: Ink, x: number, y: number, w: number, h: number) {
  const ragged = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k <= 20; k++) c.lineTo(x + (k / 20) * w, y + (rng() - 0.5) * 2.5);
    for (let k = 20; k >= 0; k--) c.lineTo(x + (k / 20) * w, y + h + (rng() - 0.5) * 2.5);
    c.closePath();
  };
  ctx.fillStyle = 'rgba(214,188,148,0.85)';
  ragged(ctx);
  ctx.fill();
  bump.fillStyle = '#6c6c6c';
  ragged(bump);
  bump.fill();
  // Scraps of amber tape that would not come away.
  for (let n = 0; n < 4; n++) {
    ctx.fillStyle = `rgba(168,112,52,${0.35 + rng() * 0.25})`;
    ctx.fillRect(x + rng() * w * 0.9, y + rng() * h * 0.5, 4 + rng() * 14, h * (0.3 + rng() * 0.4));
  }
}

/** A die-cut hand hold: a dark slot, the cut edge showing pale corrugation round it. */
export function handhold({ ctx, bump }: Ink, cx: number, cy: number, w: number, h: number) {
  const slot = (c: CanvasRenderingContext2D, grow: number) => {
    c.beginPath();
    c.roundRect(cx - w / 2 - grow, cy - h / 2 - grow, w + 2 * grow, h + 2 * grow, h / 2 + grow);
  };
  ctx.fillStyle = 'rgba(200,170,124,0.9)';
  slot(ctx, 2.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,86,52,0.7)';
  ctx.lineWidth = 0.6;
  for (let x = cx - w / 2 - 2; x < cx + w / 2 + 2; x += 1.9) {
    ctx.beginPath();
    ctx.moveTo(x, cy - h / 2 - 2.4);
    ctx.lineTo(x, cy + h / 2 + 2.4);
    ctx.stroke();
  }
  ctx.fillStyle = '#17110c';
  slot(ctx, 0);
  ctx.fill();
  bump.fillStyle = '#202020';
  slot(bump, 0);
  bump.fill();
}

/**
 * A crushed corner: the outer liner split and peeled back, the fluted
 * medium showing through in ribs, creases running away from the damage.
 */
export function crushedCorner(
  { ctx, bump, rng }: Ink,
  x: number,
  y: number,
  dx: number,
  dy: number,
) {
  const patch = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx * (30 + rng() * 6), y);
    for (let k = 1; k < 7; k++) {
      const a = (k / 7) * (Math.PI / 2);
      const r = 18 + rng() * 12;
      c.lineTo(x + dx * Math.cos(a) * r, y + dy * Math.sin(a) * r);
    }
    c.lineTo(x, y + dy * (26 + rng() * 6));
    c.closePath();
  };
  ctx.fillStyle = 'rgba(190,150,104,1)';
  patch(ctx);
  ctx.fill();
  ctx.save();
  patch(ctx);
  ctx.clip();
  for (let fx = x - 40; fx < x + 40; fx += FLUTE_MM / 2) {
    ctx.fillStyle = 'rgba(110,76,44,0.45)';
    ctx.fillRect(fx, y - 40, FLUTE_MM / 4, 80);
  }
  ctx.restore();
  bump.save();
  patch(bump);
  bump.clip();
  for (let fx = x - 40; fx < x + 40; fx += FLUTE_MM / 2) {
    bump.fillStyle = (Math.round((fx - x) / (FLUTE_MM / 2)) & 1) === 0 ? '#5a5a5a' : '#767676';
    bump.fillRect(fx, y - 40, FLUTE_MM / 2, 80);
  }
  bump.restore();
  // Torn liner edge rolled back, pale and furry.
  ctx.strokeStyle = 'rgba(226,204,166,0.8)';
  ctx.lineWidth = 1.2;
  patch(ctx);
  ctx.stroke();
  // Creases running out from the crush.
  for (let k = 0; k < 5; k++) {
    const a = rng() * (Math.PI / 2);
    const r0 = 22;
    const r1 = 40 + rng() * 40;
    for (const [c, style] of [
      [ctx, 'rgba(80,54,32,0.35)'],
      [bump, '#5e5e5e'],
    ] as const) {
      c.strokeStyle = style;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(x + dx * Math.cos(a) * r0, y + dy * Math.sin(a) * r0);
      c.lineTo(x + dx * Math.cos(a) * r1, y + dy * Math.sin(a) * r1);
      c.stroke();
    }
  }
}

/** The gap where the top flaps meet: dark inside, cut flute edges either side of it. */
export function flapSeam({ ctx, bump, width }: Ink, y: number) {
  ctx.fillStyle = '#1a120c';
  ctx.fillRect(0, y - 1.6, width, 3.2);
  bump.fillStyle = '#202020';
  bump.fillRect(0, y - 1.6, width, 3.2);
  ctx.fillStyle = 'rgba(206,174,128,0.85)';
  for (const edge of [-1, 1]) {
    for (let x = 0; x < width; x += FLUTE_MM / 2) {
      ctx.fillRect(x, y + edge * 2.1 - 0.5, FLUTE_MM / 4, 1);
    }
  }
}

/** A dried coffee ring: a darker tide line round a faint stain. */
export function coffeeRing({ ctx }: Ink, cx: number, cy: number, r: number) {
  const stain = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
  stain.addColorStop(0, 'rgba(96,58,30,0.06)');
  stain.addColorStop(0.92, 'rgba(96,58,30,0.12)');
  stain.addColorStop(1, 'rgba(96,58,30,0)');
  ctx.fillStyle = stain;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(86,50,24,0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.96, 0.3, Math.PI * 1.85);
  ctx.stroke();
}

/**
 * Brown packing tape: amber film with lighter streaks along the roll and a
 * few trapped bubbles. The alpha map cuts the dispenser's zigzag teeth into
 * both ends.
 */
export function tapeMaps(): { map: Texture; alphaMap: Texture } {
  const rng = createRng(77);
  const { canvas, ctx } = createCanvas(1024, 32);
  ctx.fillStyle = '#a86f36';
  ctx.fillRect(0, 0, 1024, 32);
  for (let n = 0; n < 40; n++) {
    ctx.fillStyle = `rgba(230,190,130,${0.04 + rng() * 0.08})`;
    ctx.fillRect(0, rng() * 32, 1024, 0.6 + rng() * 1.5);
  }
  for (let n = 0; n < 30; n++) {
    ctx.strokeStyle = `rgba(250,224,180,${0.2 + rng() * 0.2})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(rng() * 1024, 4 + rng() * 24, 1 + rng() * 4, 0.8 + rng() * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const alpha = createCanvas(1024, 32);
  alpha.ctx.fillStyle = '#fff';
  alpha.ctx.fillRect(0, 0, 1024, 32);
  alpha.ctx.fillStyle = '#000';
  for (const [x0, dir] of [
    [0, 1],
    [1024, -1],
  ] as const) {
    alpha.ctx.beginPath();
    alpha.ctx.moveTo(x0, 0);
    for (let k = 0; k <= 8; k++) alpha.ctx.lineTo(x0 + dir * (k % 2 ? 4 : 0.5), k * 4);
    alpha.ctx.lineTo(x0, 32);
    alpha.ctx.closePath();
    alpha.ctx.fill();
  }
  return {
    map: canvasTexture(canvas),
    alphaMap: canvasTexture(alpha.canvas, { color: false }),
  };
}

/** The side of a pizza box: kraft with the cut E-flute edge of the lid showing along the top. */
export function fluteEdgeTexture(): Texture {
  const { canvas, ctx } = createCanvas(512, 64);
  ctx.fillStyle = '#b8936a';
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#d4b48a';
  ctx.fillRect(0, 0, 512, 3);
  ctx.fillRect(0, 13, 512, 2);
  ctx.fillStyle = '#5b412a';
  ctx.fillRect(0, 3, 512, 10);
  ctx.strokeStyle = '#cba57a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 0.5) {
    const y = 8 + 4 * Math.sin((x / 4.6) * Math.PI * 2);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  return canvasTexture(canvas);
}
