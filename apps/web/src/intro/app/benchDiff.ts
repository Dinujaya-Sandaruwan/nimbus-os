/** How far apart two screenshots are, per colour channel (0 to 255). */
export interface PixelDiff {
  width: number;
  height: number;
  /** Mean absolute difference over every R, G and B value. */
  meanAbs: number;
  /** Largest difference in any channel of any pixel. */
  maxAbs: number;
  /** Share of pixels (0 to 100) where some channel differs by more than the threshold. */
  overPct: number;
}

type Image = Blob | string;

async function pixels(image: Image): Promise<ImageData> {
  const blob = typeof image === 'string' ? await (await fetch(image)).blob() : image;
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D context for the diff');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Compares two screenshots (PNG blobs or data URLs) of the same size.
 * `heat` also returns a picture of where they differ, brightest where most.
 */
export async function pixelDiff(
  a: Image,
  b: Image,
  { threshold = 8, heat = false } = {},
): Promise<PixelDiff & { heat?: Blob }> {
  const [one, two] = await Promise.all([pixels(a), pixels(b)]);
  if (one.width !== two.width || one.height !== two.height) {
    throw new Error(`Sizes differ: ${one.width}x${one.height} vs ${two.width}x${two.height}`);
  }
  const { width, height } = one;
  const x = one.data;
  const y = two.data;
  const map = heat ? new ImageData(width, height) : null;
  let sum = 0;
  let max = 0;
  let over = 0;
  for (let i = 0; i < x.length; i += 4) {
    const dr = Math.abs((x[i] ?? 0) - (y[i] ?? 0));
    const dg = Math.abs((x[i + 1] ?? 0) - (y[i + 1] ?? 0));
    const db = Math.abs((x[i + 2] ?? 0) - (y[i + 2] ?? 0));
    const d = Math.max(dr, dg, db);
    sum += dr + dg + db;
    if (d > max) max = d;
    if (d > threshold) over += 1;
    if (map) {
      const v = Math.min(255, d * 8);
      map.data[i] = v;
      map.data[i + 1] = v;
      map.data[i + 2] = v;
      map.data[i + 3] = 255;
    }
  }
  const result: PixelDiff & { heat?: Blob } = {
    width,
    height,
    meanAbs: sum / ((x.length / 4) * 3),
    maxAbs: max,
    overPct: (over / (x.length / 4)) * 100,
  };
  if (map) {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')?.putImageData(map, 0, 0);
    result.heat = await canvas.convertToBlob({ type: 'image/png' });
  }
  return result;
}
