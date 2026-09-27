/**
 * Selection commands that look at the image: Grow and Similar, loading a
 * layer's transparency, and finding the last selection for Reselect.
 */
import { renderLayer } from './composite';
import type { Doc, Layer } from './document';
import type { History } from './history';
import { createMask, isMaskEmpty, type Mask } from './mask';
import type { Pixels } from './pixels';

/**
 * Grow (contiguous) or Similar (anywhere): pixels whose colour lies within
 * `tolerance` of the range of colours already selected.
 */
export function growSelection(
  pixels: Pixels,
  selection: Mask,
  tolerance: number,
  contiguous: boolean,
): Mask {
  const { width, height, data } = pixels;
  const count = width * height;
  const low = [255, 255, 255];
  const high = [0, 0, 0];
  let any = false;
  for (let p = 0; p < count; p++) {
    if ((selection.data[p] ?? 0) < 128) continue;
    any = true;
    for (let c = 0; c < 3; c++) {
      const v = data[p * 4 + c] ?? 0;
      if (v < (low[c] ?? 0)) low[c] = v;
      if (v > (high[c] ?? 0)) high[c] = v;
    }
  }
  const out = createMask(width, height);
  out.data.set(selection.data);
  if (!any) return out;
  const matches = (p: number): boolean => {
    for (let c = 0; c < 3; c++) {
      const v = data[p * 4 + c] ?? 0;
      if (v < (low[c] ?? 0) - tolerance || v > (high[c] ?? 0) + tolerance) return false;
    }
    return true;
  };
  if (!contiguous) {
    for (let p = 0; p < count; p++) if (matches(p)) out.data[p] = 255;
    return out;
  }
  // Spread from every selected pixel through neighbours that match.
  const stack: number[] = [];
  for (let p = 0; p < count; p++) if ((selection.data[p] ?? 0) >= 128) stack.push(p);
  const seen = new Uint8Array(count);
  for (const p of stack) seen[p] = 1;
  while (stack.length > 0) {
    const p = stack.pop() ?? 0;
    const x = p % width;
    const y = (p - x) / width;
    const next = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ];
    for (const n of next) {
      if (n < 0 || seen[n]) continue;
      seen[n] = 1;
      if (!matches(n)) continue;
      out.data[n] = 255;
      stack.push(n);
    }
  }
  return out;
}

/** A layer's opacity as a document-sized selection (Ctrl-clicking its thumbnail). */
export function transparencySelection(doc: Doc, layer: Layer): Mask {
  const plain: Layer = {
    ...layer,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    mask: null,
    effects: {},
  };
  const pixels = renderLayer(doc, plain);
  const out = createMask(doc.width, doc.height);
  for (let i = 0; i < out.data.length; i++) out.data[i] = pixels.data[i * 4 + 3] ?? 0;
  return out;
}

/** The most recent selection before the current step, for Reselect. */
export function lastSelection(history: History, doc: Doc): Mask | null {
  for (let i = history.index; i >= 0; i--) {
    const selection = history.entries[i]?.doc.selection;
    if (
      selection &&
      selection !== doc.selection &&
      selection.width === doc.width &&
      selection.height === doc.height &&
      !isMaskEmpty(selection)
    )
      return selection;
  }
  return null;
}
