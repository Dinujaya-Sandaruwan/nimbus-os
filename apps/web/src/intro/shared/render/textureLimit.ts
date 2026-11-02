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

/**
 * Sends the scene's canvas and image textures to the GPU no bigger than
 * `max` texels on their longest side, for devices short of memory and
 * bandwidth. Call before the textures are first uploaded. Each big image is
 * swapped for a scaled copy; a canvas painted again later (a chalk note
 * being written) is copied again whenever its texture is flagged for
 * upload, so it keeps working. Returns how many textures were limited.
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
