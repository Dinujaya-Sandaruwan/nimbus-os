import {
  CanvasTexture,
  DataTexture,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  type Texture,
  UnsignedByteType,
} from 'three';

/** Set once from the quality tier before any texture is made. */
export const textureSettings = { anisotropy: 4 };

export interface Canvas2D {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export function createCanvas(width: number, height = width): Canvas2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return { canvas, ctx };
}

interface TextureOptions {
  /** Colour data (true) or linear data such as roughness (false). */
  color?: boolean;
  repeat?: [number, number];
}

function finish<T extends Texture>(texture: T, { color = true, repeat }: TextureOptions): T {
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = textureSettings.anisotropy;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  texture.needsUpdate = true;
  return texture;
}

export function canvasTexture(
  canvas: HTMLCanvasElement,
  options: TextureOptions = {},
): CanvasTexture {
  return finish(new CanvasTexture(canvas), options);
}

/** Turns a [0, 1] field into a grey texture through `map` (e.g. for roughness). */
export function fieldTexture(
  field: Float32Array,
  size: number,
  map: (value: number) => number,
  options: TextureOptions = {},
): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < field.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(map(field[i] ?? 0) * 255)));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return finish(new DataTexture(data, size, size, RGBAFormat, UnsignedByteType), {
    color: false,
    ...options,
  });
}

/** Tangent-space normal map from a tileable height field. */
export function normalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  options: TextureOptions = {},
): DataTexture {
  const data = new Uint8Array(size * size * 4);
  // Neighbour rows and columns, wrapped once up front rather than per sample.
  const left = Int32Array.from({ length: size }, (_, x) => (x + size - 1) % size);
  const right = Int32Array.from({ length: size }, (_, x) => (x + 1) % size);
  for (let y = 0; y < size; y++) {
    const row = y * size;
    const up = ((y + size - 1) % size) * size;
    const down = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const dx =
        ((height[row + (right[x] ?? 0)] ?? 0) - (height[row + (left[x] ?? 0)] ?? 0)) * strength;
      const dy = ((height[down + x] ?? 0) - (height[up + x] ?? 0)) * strength;
      // Math.hypot is several times slower than a plain square root here.
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (row + x) * 4;
      data[i] = Math.round((-dx / len) * 127.5 + 127.5);
      data[i + 1] = Math.round((-dy / len) * 127.5 + 127.5);
      data[i + 2] = Math.round((1 / len) * 127.5 + 127.5);
      data[i + 3] = 255;
    }
  }
  return finish(new DataTexture(data, size, size, RGBAFormat, UnsignedByteType), {
    color: false,
    ...options,
  });
}

/** Paints a [0, 1] field onto a canvas, blending between two colours. */
export function paintField(
  ctx: CanvasRenderingContext2D,
  field: Float32Array,
  size: number,
  dark: [number, number, number],
  light: [number, number, number],
): void {
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const t = field[i] ?? 0;
    image.data[i * 4] = dark[0] + (light[0] - dark[0]) * t;
    image.data[i * 4 + 1] = dark[1] + (light[1] - dark[1]) * t;
    image.data[i * 4 + 2] = dark[2] + (light[2] - dark[2]) * t;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

/** Word-wraps `text` to `maxWidth`; returns the y below the last line. */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let cursor = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = word;
      cursor += lineHeight;
    } else {
      line = next;
    }
  }
  if (line) {
    ctx.fillText(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}
