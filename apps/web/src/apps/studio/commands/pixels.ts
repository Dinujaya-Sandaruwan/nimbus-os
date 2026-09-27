/**
 * Running an operation — an adjustment, a filter — over the pixels being
 * edited: the active layer or its mask, only inside the selection when
 * there is one. The dialogs use the same path for their live previews.
 */
import { luminance } from '../engine/color';
import type { Mask } from '../engine/mask';
import { clonePixels, type Pixels } from '../engine/pixels';
import { paintTarget, type PaintTarget } from '../tools/target';
import type { ToolApi } from '../tools/types';

/**
 * `result` where the selection is, `target.pixels` elsewhere; masks stay
 * grey and locked transparency stays as it was.
 */
export function limitToSelection(
  target: Pick<PaintTarget, 'pixels' | 'x' | 'y' | 'preserveAlpha' | 'isMask'>,
  result: Pixels,
  selection: Mask | null,
): Pixels {
  const { pixels } = target;
  const out = clonePixels(result);
  const src = pixels.data;
  const data = out.data;
  for (let y = 0; y < pixels.height; y++) {
    const dy = y + target.y;
    for (let x = 0; x < pixels.width; x++) {
      const i = (y * pixels.width + x) * 4;
      let m = 255;
      if (selection) {
        const dx = x + target.x;
        const inside = dx >= 0 && dy >= 0 && dx < selection.width && dy < selection.height;
        m = inside ? (selection.data[dy * selection.width + dx] ?? 0) : 0;
      }
      if (m < 255) {
        const t = m / 255;
        for (let c = 0; c < 4; c++) {
          const a = src[i + c] ?? 0;
          data[i + c] = Math.round(a + ((data[i + c] ?? 0) - a) * t);
        }
      }
      if (target.isMask) {
        const v = Math.round(luminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0));
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
      } else if (target.preserveAlpha) {
        data[i + 3] = src[i + 3] ?? 0;
      }
    }
  }
  return out;
}

/** The target and `op` over it, limited to the selection; null if it can't be edited. */
export function processTarget(
  api: ToolApi,
  op: (pixels: Pixels, target: PaintTarget) => Pixels,
): { target: PaintTarget; result: Pixels } | null {
  const target = paintTarget(api);
  if (!target) return null;
  const { selection } = api.store.getState().doc;
  return { target, result: limitToSelection(target, op(target.pixels, target), selection) };
}

/**
 * Runs `op` over the target as one history step. The result is shown
 * first: `finish` expects the view to have it, and repaints only that area.
 */
export function applyToTarget(
  api: ToolApi,
  label: string,
  op: (pixels: Pixels, target: PaintTarget) => Pixels,
): void {
  const done = processTarget(api, op);
  if (!done) return;
  const { target, result } = done;
  target.show(result, { x: 0, y: 0, width: result.width, height: result.height });
  target.finish(result, label);
}
