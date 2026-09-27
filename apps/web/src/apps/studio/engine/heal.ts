/**
 * Retouching: filling holes smoothly from their surroundings, and healing,
 * which copies texture from a source but takes colour and light from
 * around the target, so the patch blends in.
 */
import { expandMask } from './mask-ops';
import { cropMask, maskBounds, type Mask } from './mask';
import { clonePixels, cropPixels, type Pixels, type Rect } from './pixels';

/**
 * Fills values whose weight is below 1 from their surroundings, in place:
 * values are averaged down an image pyramid by weight, then blended back
 * up, which gives a smooth membrane over each hole.
 */
export function pullPush(
  values: Float32Array,
  weights: Float32Array,
  width: number,
  height: number,
  channels: number,
): void {
  if (width <= 1 && height <= 1) return;
  const w2 = Math.max(1, Math.ceil(width / 2));
  const h2 = Math.max(1, Math.ceil(height / 2));
  const coarse = new Float32Array(w2 * h2 * channels);
  const coarseWeights = new Float32Array(w2 * h2);
  let complete = true;
  for (let y = 0; y < h2; y++) {
    for (let x = 0; x < w2; x++) {
      let weight = 0;
      const o = (y * w2 + x) * channels;
      for (let dy = 0; dy < 2; dy++) {
        const yy = y * 2 + dy;
        if (yy >= height) continue;
        for (let dx = 0; dx < 2; dx++) {
          const xx = x * 2 + dx;
          if (xx >= width) continue;
          const j = yy * width + xx;
          const w = weights[j] ?? 0;
          if (w <= 0) continue;
          weight += w;
          for (let c = 0; c < channels; c++) {
            coarse[o + c] = (coarse[o + c] ?? 0) + (values[j * channels + c] ?? 0) * w;
          }
        }
      }
      if (weight > 0)
        for (let c = 0; c < channels; c++) coarse[o + c] = (coarse[o + c] ?? 0) / weight;
      const clamped = Math.min(1, weight);
      coarseWeights[y * w2 + x] = clamped;
      if (clamped < 1) complete = false;
    }
  }
  if (!complete) pullPush(coarse, coarseWeights, w2, h2, channels);
  // Push: blend each partly known value with the coarser level beneath it.
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h2 - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(h2 - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < width; x++) {
      const j = y * width + x;
      const w = Math.min(1, weights[j] ?? 0);
      if (w >= 1) continue;
      const fx = Math.min(w2 - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w2 - 1, x0 + 1);
      const tx = fx - x0;
      for (let c = 0; c < channels; c++) {
        const a = coarse[(y0 * w2 + x0) * channels + c] ?? 0;
        const b = coarse[(y0 * w2 + x1) * channels + c] ?? 0;
        const d = coarse[(y1 * w2 + x0) * channels + c] ?? 0;
        const e = coarse[(y1 * w2 + x1) * channels + c] ?? 0;
        const up = (a + (b - a) * tx) * (1 - ty) + (d + (e - d) * tx) * ty;
        const k = j * channels + c;
        values[k] = (values[k] ?? 0) * w + up * (1 - w);
      }
      weights[j] = 1;
    }
  }
}

/** Fills the masked area smoothly from the colours around it. */
export function inpaint(pixels: Pixels, mask: Mask): Pixels {
  const n = pixels.width * pixels.height;
  const values = Float32Array.from(pixels.data);
  const weights = new Float32Array(n);
  for (let i = 0; i < n; i++)
    weights[i] = (mask.data[i] ?? 0) >= 255 ? 0 : 1 - (mask.data[i] ?? 0) / 255;
  pullPush(values, weights, pixels.width, pixels.height, 4);
  return blendByMask(pixels, values, mask);
}

function blendByMask(pixels: Pixels, values: Float32Array, mask: Mask): Pixels {
  const out = clonePixels(pixels);
  for (let i = 0; i < mask.data.length; i++) {
    const m = (mask.data[i] ?? 0) / 255;
    if (m === 0) continue;
    for (let c = 0; c < 4; c++) {
      const k = i * 4 + c;
      const v = pixels.data[k] ?? 0;
      out.data[k] = v + ((values[k] ?? 0) - v) * m;
    }
  }
  return out;
}

/**
 * Heals the masked area of `target` with `source` (same size, already
 * aligned): the source's detail plus a smooth correction that makes it
 * match the target around the edge of the mask.
 */
export function healWithSource(target: Pixels, source: Pixels, mask: Mask): Pixels {
  const n = target.width * target.height;
  const diff = new Float32Array(n * 4);
  const weights = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const known = (mask.data[i] ?? 0) === 0;
    weights[i] = known ? 1 : 0;
    if (!known) continue;
    for (let c = 0; c < 4; c++) {
      diff[i * 4 + c] = (target.data[i * 4 + c] ?? 0) - (source.data[i * 4 + c] ?? 0);
    }
  }
  pullPush(diff, weights, target.width, target.height, 4);
  const values = new Float32Array(n * 4);
  for (let k = 0; k < values.length; k++) values[k] = (source.data[k] ?? 0) + (diff[k] ?? 0);
  return blendByMask(target, values, mask);
}

/**
 * How different the ring around a region looks when moved by (dx, dy).
 * The ring is in `region` coordinates.
 */
function ringCost(pixels: Pixels, ring: Mask, region: Rect, dx: number, dy: number): number {
  const { width, data } = pixels;
  let cost = 0;
  let count = 0;
  for (let y = 0; y < ring.height; y++) {
    for (let x = 0; x < ring.width; x++) {
      if (!ring.data[y * ring.width + x]) continue;
      const a = ((y + region.y) * width + x + region.x) * 4;
      const b = a + (dy * width + dx) * 4;
      for (let c = 0; c < 3; c++) cost += Math.abs((data[a + c] ?? 0) - (data[b + c] ?? 0));
      count++;
    }
  }
  return count ? cost / count : Infinity;
}

/** Roughness of an area: how much neighbouring pixels differ. */
function roughness(pixels: Pixels, rect: Rect): number {
  const { width, data } = pixels;
  let sum = 0;
  let count = 0;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x + 1; x < rect.x + rect.width; x++) {
      const a = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) sum += Math.abs((data[a + c] ?? 0) - (data[a + c - 4] ?? 0));
      count++;
    }
  }
  return count ? sum / count : 0;
}

/** `rect` grown by `margin` on every side, clipped to the image. */
function around(rect: Rect, margin: number, width: number, height: number): Rect {
  const x = Math.max(0, rect.x - margin);
  const y = Math.max(0, rect.y - margin);
  return {
    x,
    y,
    width: Math.min(width, rect.x + rect.width + margin) - x,
    height: Math.min(height, rect.y + rect.height + margin) - y,
  };
}

/**
 * Spot healing: tries source areas all around the masked region and heals
 * from the one whose surroundings match best (smoother areas are
 * preferred, so blemishes aren't copied). Falls back to a smooth fill.
 */
export function spotHeal(pixels: Pixels, mask: Mask): Pixels {
  const bounds = maskBounds(mask);
  if (!bounds) return clonePixels(pixels);
  const { width, height } = pixels;
  const margin = Math.max(3, Math.round(Math.max(bounds.width, bounds.height) * 0.25));
  const region = around(bounds, margin, width, height);
  const localMask = cropMask(mask, region);
  const hard = { ...localMask, data: localMask.data.map((v) => (v > 0 ? 255 : 0)) };
  const grown = expandMask(hard, margin);
  const ring = {
    ...grown,
    data: grown.data.map((v, i) => (v >= 128 && !hard.data[i] ? 255 : 0)),
  };
  const span = Math.max(bounds.width, bounds.height);
  let best: Rect | null = null;
  let bestCost = Infinity;
  for (const distance of [1.1, 1.6, 2.4]) {
    for (let k = 0; k < 16; k++) {
      const angle = (k / 16) * 2 * Math.PI;
      const dx = Math.round(Math.cos(angle) * span * distance);
      const dy = Math.round(Math.sin(angle) * span * distance);
      const source = { ...region, x: region.x + dx, y: region.y + dy };
      if (source.x < 0 || source.y < 0) continue;
      if (source.x + source.width > width || source.y + source.height > height) continue;
      const moved = { ...bounds, x: bounds.x + dx, y: bounds.y + dy };
      const cost =
        ringCost(pixels, ring, region, dx, dy) + roughness(pixels, moved) * 0.5 + distance * 2;
      if (cost < bestCost) {
        bestCost = cost;
        best = source;
      }
    }
  }
  const target = cropPixels(pixels, region);
  const healed = best
    ? healWithSource(target, cropPixels(pixels, best), localMask)
    : inpaint(target, localMask);
  const out = clonePixels(pixels);
  for (let y = 0; y < region.height; y++) {
    const start = y * region.width * 4;
    out.data.set(
      healed.data.subarray(start, start + region.width * 4),
      ((y + region.y) * width + region.x) * 4,
    );
  }
  return out;
}
