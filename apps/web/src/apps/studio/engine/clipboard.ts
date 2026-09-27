/**
 * What Copy takes and where Paste puts it: the selected pixels of a layer
 * (or of the whole image, for Copy Merged), cut to their bounds, and the
 * new layer they become.
 */
import { renderDocument, renderLayer } from './composite';
import { createPixelLayer, nextLayerName, opaqueBounds, type Doc, type Layer } from './document';
import { addLayer } from './layer-tree';
import { maskBounds } from './mask';
import { cropPixels, intersectRect, type Pixels, type Rect } from './pixels';

export interface Clip {
  pixels: Pixels;
  /** Where the pixels came from in their document. */
  x: number;
  y: number;
}

/** A layer on its own, ignoring its opacity, blending, mask and style. */
function plainPixels(doc: Doc, layer: Layer): Pixels {
  return renderLayer(doc, {
    ...layer,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    mask: null,
    effects: {},
  });
}

/**
 * The selected pixels of `layer`, or of the visible image when `layer` is
 * null. Without a selection, all of it. Null when nothing is there.
 */
export function copyPixels(doc: Doc, layer: Layer | null): Clip | null {
  const full = layer ? plainPixels(doc, layer) : renderDocument(doc);
  const { selection } = doc;
  if (selection) {
    const data = full.data;
    for (let p = 0; p < selection.data.length; p++) {
      const m = selection.data[p] ?? 0;
      if (m < 255) data[p * 4 + 3] = Math.round(((data[p * 4 + 3] ?? 0) * m) / 255);
    }
  }
  const area: Rect | null = selection
    ? maskBounds(selection)
    : { x: 0, y: 0, width: doc.width, height: doc.height };
  const within = area ? intersectRect(area, doc.width, doc.height) : null;
  if (!within) return null;
  const cropped = cropPixels(full, within);
  const bounds = opaqueBounds(cropped);
  if (!bounds) return null;
  return {
    pixels: cropPixels(cropped, bounds),
    x: within.x + bounds.x,
    y: within.y + bounds.y,
  };
}

/**
 * Pastes `clip` as a new layer above the active one. Paste in Place keeps
 * it where it came from; Paste centres it on the selection, or on the
 * canvas when it wouldn't fit where it was.
 */
export function pasteClip(doc: Doc, clip: Clip, inPlace: boolean): Doc {
  const { width, height } = clip.pixels;
  const fits =
    clip.x >= 0 && clip.y >= 0 && clip.x + width <= doc.width && clip.y + height <= doc.height;
  const selected = doc.selection ? maskBounds(doc.selection) : null;
  let { x, y } = clip;
  if (!inPlace && (!fits || selected)) {
    const area = selected ?? { x: 0, y: 0, width: doc.width, height: doc.height };
    x = Math.round(area.x + (area.width - width) / 2);
    y = Math.round(area.y + (area.height - height) / 2);
  }
  const layer = createPixelLayer(nextLayerName(doc.layers), clip.pixels, x, y);
  return { ...addLayer(doc, layer), selection: null };
}
