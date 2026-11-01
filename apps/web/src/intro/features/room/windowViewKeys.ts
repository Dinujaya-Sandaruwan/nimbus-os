import {
  Color,
  type ColorRepresentation,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';

import { EVENING, lerp3 } from '@/intro/shared/render/daylight';
import { textureSettings } from '@/intro/shared/textures/canvas';

/** One value for each look the room has. */
export interface Keys<T> {
  night: T;
  evening: T;
  day: T;
}

/** A colour with night, evening and day keys, written into `out` for a time of day. */
export function colorKeys(
  keys: Keys<ColorRepresentation>,
  scale = 1,
): (t: number, out: Color) => void {
  const night = new Color(keys.night).multiplyScalar(scale);
  const evening = new Color(keys.evening).multiplyScalar(scale);
  const day = new Color(keys.day).multiplyScalar(scale);
  return (t, out) => {
    if (t <= EVENING) out.copy(night).lerp(evening, t / EVENING);
    else out.copy(evening).lerp(day, (t - EVENING) / (1 - EVENING));
  };
}

/**
 * How much brighter the view is than the room it is seen from. By day the
 * outdoors is brighter than a room lit only through its window, so the view
 * runs bright, but not so far that the sky in the upper lights burns out to
 * flat white: it keeps its blue and its clouds, and the far towers fade into
 * it instead of glowing whiter than the sky. At night the lit room is the
 * brighter side, so the view keeps its own level.
 */
export const outsideGain = (t: number): number => lerp3(t, 1, 1.6, 2.4);

/** A number with night, evening and day keys. */
export function levelKeys(keys: Keys<number>): (t: number) => number {
  return (t) => lerp3(t, keys.night, keys.evening, keys.day);
}

interface PackOptions {
  /** Colour data in sRGB (true) or plain numbers (false). */
  color?: boolean;
  repeat?: boolean;
}

/**
 * Packs the RGB of one opaque canvas with the red channel of another as alpha.
 * A 2D canvas stores colour premultiplied by its alpha, which would wipe the
 * colour wherever the alpha is low, so the alpha is painted on its own canvas.
 */
export function packTexture(
  rgb: HTMLCanvasElement,
  alpha: HTMLCanvasElement | null,
  { color = true, repeat = false }: PackOptions = {},
): DataTexture {
  const { width, height } = rgb;
  const source = rgb.getContext('2d')?.getImageData(0, 0, width, height).data;
  const mask = alpha?.getContext('2d')?.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 4);
  // A DataTexture's first row is the bottom of the picture; a canvas's is the top.
  for (let y = 0; y < height; y++) {
    const from = y * width * 4;
    const to = (height - 1 - y) * width * 4;
    for (let x = 0; x < width * 4; x += 4) {
      data[to + x] = source?.[from + x] ?? 0;
      data[to + x + 1] = source?.[from + x + 1] ?? 0;
      data[to + x + 2] = source?.[from + x + 2] ?? 0;
      data[to + x + 3] = mask ? (mask[from + x] ?? 0) : 255;
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = textureSettings.anisotropy;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}
