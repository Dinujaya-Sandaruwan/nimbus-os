import { type Object3D, Texture } from 'three';

import { sceneTextures } from './textureUpload';

type Drawable = HTMLCanvasElement | HTMLImageElement | ImageBitmap;

const flag = Object.getOwnPropertyDescriptor(Texture.prototype, 'needsUpdate');

function drawable(image: unknown): image is Drawable {
  return (
    image instanceof HTMLCanvasElement ||
    image instanceof HTMLImageElement ||
    (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)
  );
}

interface Pixels {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

/** RGBA8 pixel data, as a DataTexture holds it. */
function rgbaPixels(image: unknown): image is Pixels {
  const { data, width, height } = (image ?? {}) as Partial<Pixels>;
  return (
    (data instanceof Uint8Array || data instanceof Uint8ClampedArray) &&
    typeof width === 'number' &&
    typeof height === 'number' &&
    data.length === width * height * 4
  );
}

/** Halves RGBA8 pixels, averaging each 2x2 block, until they fit within `max`. */
export function halvePixels(image: Pixels, max: number): Pixels {
  let { data, width, height } = image;
  while (Math.max(width, height) > max) {
    const w = Math.max(1, width >> 1);
    const h = Math.max(1, height >> 1);
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const y0 = Math.min(2 * y, height - 1) * width;
      const y1 = Math.min(2 * y + 1, height - 1) * width;
      for (let x = 0; x < w; x++) {
        const x0 = Math.min(2 * x, width - 1);
        const x1 = Math.min(2 * x + 1, width - 1);
        for (let c = 0; c < 4; c++) {
          const sum =
            (data[(y0 + x0) * 4 + c] ?? 0) +
            (data[(y0 + x1) * 4 + c] ?? 0) +
            (data[(y1 + x0) * 4 + c] ?? 0) +
            (data[(y1 + x1) * 4 + c] ?? 0);
          out[(y * w + x) * 4 + c] = (sum + 2) >> 2;
        }
      }
    }
    data = out;
    width = w;
    height = h;
  }
  return { data, width, height };
}

/**
 * Sends the scene's textures to the GPU no bigger than `max` texels on
 * their longest side, for devices short of memory and bandwidth. Call
 * before the textures are first uploaded. Each big canvas or image is
 * swapped for a scaled copy; a canvas painted again later (a chalk note
 * being written) is copied again whenever its texture is flagged for
 * upload, so it keeps working. RGBA8 pixel data (the view outside, painted
 * once) is halved in place of the original. Returns how many textures were
 * limited.
 */
export function limitTextureSize(root: Object3D, max: number): number {
  if (max <= 0 || !flag?.set) return 0;
  // Texture's own setter, called on each limited texture after its copy is redrawn.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const setFlag = flag.set as (this: Texture, value: boolean) => void;
  /** Redraws each limited image's copy from it, by the source they share. */
  const copies = new Map<Texture['source'], () => void>();
  let limited = 0;
  for (const texture of sceneTextures(root)) {
    const image: unknown = texture.source.data;
    let copy = copies.get(texture.source);
    if (!copy && rgbaPixels(image)) {
      if (Math.max(image.width, image.height) <= max) continue;
      texture.source.data = halvePixels(image, max);
      // Painted once, so there is nothing to copy again.
      copies.set(texture.source, () => undefined);
      limited += 1;
      continue;
    }
    if (!copy) {
      if (!drawable(image)) continue;
      const longest = Math.max(image.width, image.height);
      if (longest <= max) continue;
      const scale = max / longest;
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(image.width * scale));
      small.height = Math.max(1, Math.round(image.height * scale));
      const context = small.getContext('2d');
      if (!context) continue;
      context.imageSmoothingQuality = 'high';
      copy = () => {
        context.clearRect(0, 0, small.width, small.height);
        context.drawImage(image, 0, 0, small.width, small.height);
      };
      copy();
      texture.source.data = small;
      copies.set(texture.source, copy);
    }
    const redraw = copy;
    Object.defineProperty(texture, 'needsUpdate', {
      configurable: true,
      set(this: Texture, value: boolean) {
        if (value) redraw();
        setFlag.call(this, value);
      },
    });
    limited += 1;
  }
  return limited;
}
