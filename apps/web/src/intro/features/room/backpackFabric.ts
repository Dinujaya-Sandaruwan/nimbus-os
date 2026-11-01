import { type Texture } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

export const FABRIC = '#2f3a33';
const SIZE = 512;

export interface Maps {
  map: Texture;
  normalMap: Texture;
}

/**
 * Ripstop at roughly 0.6 mm a pixel: a fine basket weave with a heavier
 * reinforcing thread every 6 mm or so, the grid that gives the cloth away.
 */
function ripstop(x: number, y: number): number {
  const weave = 0.5 + 0.25 * Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2);
  return weave + (x % 11 < 1.2 || y % 11 < 1.2 ? 0.32 : 0);
}

interface PanelOptions {
  fabric?: string;
  /** How much floor dust has settled into the lower part of the panel. */
  dust?: number;
  seed?: number;
  /** Tile the panel (for straps, whose UVs run in lengths of panel). */
  tile?: boolean;
}

/**
 * Colour and relief for one face of the bag, drawn by `draw` over ripstop
 * that has been lived with: heathered yarn, edges rubbed paler where they
 * catch, a few scuffs and floor dust worked into the bottom.
 */
export function bagPanel(
  draw?: (color: CanvasRenderingContext2D, height: CanvasRenderingContext2D) => void,
  { fabric = FABRIC, dust = 0.6, seed = 1, tile = false }: PanelOptions = {},
): Maps {
  const rng = createRng(seed);
  const color = createCanvas(SIZE);
  const height = createCanvas(SIZE);
  const c = color.ctx;
  c.fillStyle = fabric;
  c.fillRect(0, 0, SIZE, SIZE);
  // Slubs in the yarn: short lighter and darker dashes along the weft.
  for (let n = 0; n < 9000; n++) {
    c.fillStyle =
      rng() > 0.5 ? `rgba(255,255,255,${0.035 * rng()})` : `rgba(0,0,0,${0.07 * rng()})`;
    c.fillRect(rng() * SIZE, rng() * SIZE, 1 + rng() * 4, 1);
  }
  if (!tile) {
    // Edges rubbed pale where they catch on doorframes and desk legs.
    c.filter = 'blur(6px)';
    c.strokeStyle = 'rgba(180,186,176,0.1)';
    c.lineWidth = 18;
    c.strokeRect(0, 0, SIZE, SIZE);
    c.filter = 'none';
    // Scuffs: pale, short, roughly level smears.
    for (let n = 0; n < 7; n++) {
      c.strokeStyle = `rgba(190,190,180,${0.05 + rng() * 0.06})`;
      c.lineWidth = 2 + rng() * 5;
      const x = rng() * SIZE;
      const y = SIZE * (0.4 + rng() * 0.55);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 20 + rng() * 40, y + (rng() - 0.5) * 8);
      c.stroke();
    }
    if (dust > 0) {
      const settle = c.createLinearGradient(0, SIZE * 0.72, 0, SIZE);
      settle.addColorStop(0, 'rgba(150,140,122,0)');
      settle.addColorStop(1, `rgba(150,140,122,${0.2 * dust})`);
      c.fillStyle = settle;
      c.fillRect(0, SIZE * 0.72, SIZE, SIZE * 0.28);
    }
  }
  height.ctx.fillStyle = '#808080';
  height.ctx.fillRect(0, 0, SIZE, SIZE);
  draw?.(c, height.ctx);

  const pixels = height.ctx.getImageData(0, 0, SIZE, SIZE).data;
  const field = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      field[i] = (pixels[i * 4] ?? 0) / 255 + ripstop(x, y) * 0.2;
    }
  }
  const repeat: [number, number] | undefined = tile ? [1, 1] : undefined;
  return {
    map: canvasTexture(color.canvas, { repeat }),
    normalMap: normalTexture(field, SIZE, 2.4, { repeat }),
  };
}

type Path = (ctx: CanvasRenderingContext2D) => void;

function stroke(
  ctx: CanvasRenderingContext2D,
  path: Path,
  style: string,
  width: number,
  dash: number[] = [],
) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  path(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * A #8 coil zip: a recessed tape a centimetre wide, a raised coil of teeth
 * down its middle catching the light tooth by tooth, and the tape's stitching.
 */
function zip(color: CanvasRenderingContext2D, height: CanvasRenderingContext2D, path: Path) {
  stroke(color, path, '#161917', 18);
  stroke(height, path, '#5a5a5a', 18);
  stroke(color, path, '#2a2e2c', 8);
  stroke(color, path, '#4d5350', 7, [1.4, 1.8]);
  stroke(height, path, '#dadada', 7, [1.4, 1.8]);
}

/** A row of stitches, sunk into the fabric. */
function stitch(color: CanvasRenderingContext2D, height: CanvasRenderingContext2D, path: Path) {
  stroke(color, path, '#4b5650', 1.6, [5, 3]);
  stroke(height, path, '#555', 2, [5, 3]);
}

/** The main compartment's front: the zip running round its top, edge stitching, a lash tab. */
export function frontPanel(): Maps {
  return bagPanel(
    (color, height) => {
      stitch(color, height, (ctx) => ctx.strokeRect(9, 9, SIZE - 18, SIZE - 18));
      const zipPath: Path = (ctx) => {
        ctx.moveTo(26, 300);
        ctx.quadraticCurveTo(26, 34, 120, 34);
        ctx.lineTo(392, 34);
        ctx.quadraticCurveTo(486, 34, 486, 300);
      };
      zip(color, height, zipPath);
      // A storm flap's fold casting a soft line just above the zip.
      color.strokeStyle = 'rgba(0,0,0,0.25)';
      color.lineWidth = 3;
      color.beginPath();
      color.moveTo(120, 22);
      color.lineTo(392, 22);
      color.stroke();
      // Lash tab: a leather-look diamond, sewn on with a box stitch.
      for (const ctx of [color, height]) {
        ctx.fillStyle = ctx === color ? '#1a1c1b' : '#a8a8a8';
        ctx.beginPath();
        ctx.moveTo(SIZE / 2, SIZE - 96);
        ctx.lineTo(SIZE / 2 + 26, SIZE - 60);
        ctx.lineTo(SIZE / 2, SIZE - 24);
        ctx.lineTo(SIZE / 2 - 26, SIZE - 60);
        ctx.closePath();
        ctx.fill();
      }
      stitch(color, height, (ctx) => ctx.strokeRect(SIZE / 2 - 9, SIZE - 69, 18, 18));
    },
    { seed: 2 },
  );
}

/** The front pocket: zip across the top, a rubber patch with a worn logo, bound edges. */
export function pocketPanel(): Maps {
  return bagPanel(
    (color, height) => {
      stitch(color, height, (ctx) => ctx.strokeRect(12, 12, SIZE - 24, SIZE - 24));
      stitch(color, height, (ctx) => ctx.strokeRect(20, 20, SIZE - 40, SIZE - 40));
      zip(color, height, (ctx) => {
        ctx.moveTo(40, 92);
        ctx.lineTo(SIZE - 40, 92);
      });
      for (const ctx of [color, height]) {
        ctx.fillStyle = ctx === color ? '#232625' : '#b8b8b8';
        ctx.beginPath();
        ctx.roundRect(SIZE / 2 - 70, 250, 140, 66, 14);
        ctx.fill();
      }
      height.fillStyle = '#d0d0d0';
      for (const ctx of [color, height]) {
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
      }
      color.fillStyle = '#5d6660';
      color.fillText('TRAIL', SIZE / 2, 284);
      height.fillText('TRAIL', SIZE / 2, 284);
      // The raised letters are rubbed shiny-pale on their tops.
      color.fillStyle = 'rgba(160,170,160,0.25)';
      color.fillText('TRAIL', SIZE / 2 - 1, 283);
    },
    { seed: 3 },
  );
}

/** Stretch mesh for the bottle pocket: rows of diamond holes, dark where you see into them. */
export function meshPanel(): Maps {
  return bagPanel(
    (color, height) => {
      for (let y = 0; y < SIZE; y += 7) {
        for (let x = (y / 7) % 2 ? 3.5 : 0; x < SIZE; x += 7) {
          for (const ctx of [color, height]) {
            ctx.fillStyle = ctx === color ? '#0c0e0d' : '#2a2a2a';
            ctx.beginPath();
            ctx.moveTo(x, y - 2.6);
            ctx.lineTo(x + 2.4, y);
            ctx.lineTo(x, y + 2.6);
            ctx.lineTo(x - 2.4, y);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      // Elastic binding across the top.
      color.fillStyle = '#191c1a';
      color.fillRect(0, 0, SIZE, 34);
      height.fillStyle = '#b0b0b0';
      height.fillRect(0, 0, SIZE, 34);
    },
    { fabric: '#262b29', seed: 4 },
  );
}

/**
 * Nylon webbing: a tight twill rib running along its length, two denser
 * edge ribs, and fuzz where it has been pulled through buckles. UVs run u
 * along the strap, v across it.
 */
export function webbingMaps(): Maps {
  const size = 256;
  const rng = createRng(6);
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#1b1c1e';
  ctx.fillRect(0, 0, size, size);
  const field = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const across = y / size;
    const edge = across < 0.08 || across > 0.92 ? 0.25 : 0;
    for (let x = 0; x < size; x++) {
      field[y * size + x] = 0.5 + 0.2 * Math.sin((x + y) * 1.6) + 0.15 * Math.sin(y * 3.1) + edge;
    }
  }
  for (let n = 0; n < 2500; n++) {
    ctx.fillStyle = `rgba(255,255,255,${0.04 * rng()})`;
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 6, 1);
  }
  return {
    map: canvasTexture(canvas, { repeat: [1, 1] }),
    normalMap: normalTexture(field, size, 1.6, { repeat: [1, 1] }),
  };
}
