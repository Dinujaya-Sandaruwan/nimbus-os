/**
 * Adding, applying and removing layer masks, and turning them into
 * selections.
 */
import { effectiveMask } from './composite';
import { findLayer, isRaster, updateLayer, type Doc, type Layer, type LayerMask } from './document';
import { cloneMask, createMask, invertMask, type Mask } from './mask';
import { clonePixels } from './pixels';

export type NewMask = 'reveal-all' | 'hide-all' | 'reveal-selection' | 'hide-selection';

/** A document-sized layer mask. */
export function layerMaskFrom(mask: Mask, outside: number): LayerMask {
  return { mask, x: 0, y: 0, outside, enabled: true, linked: true, density: 1, feather: 0 };
}

export function newLayerMask(doc: Doc, how: NewMask): LayerMask {
  const { width, height, selection } = doc;
  switch (how) {
    case 'reveal-all':
      return layerMaskFrom(createMask(width, height, 255), 255);
    case 'hide-all':
      return layerMaskFrom(createMask(width, height, 0), 0);
    case 'reveal-selection':
      return layerMaskFrom(selection ? cloneMask(selection) : createMask(width, height, 255), 0);
    case 'hide-selection':
      return layerMaskFrom(selection ? invertMask(selection) : createMask(width, height, 0), 255);
  }
}

function change(doc: Doc, id: string, update: (layer: Layer) => Layer): Doc {
  return { ...doc, layers: updateLayer(doc.layers, id, update) };
}

export function addLayerMask(doc: Doc, id: string, how: NewMask): Doc {
  const mask = newLayerMask(doc, how);
  const selection = how.endsWith('selection') ? null : doc.selection;
  return { ...change(doc, id, (l) => ({ ...l, mask })), selection };
}

export function deleteLayerMask(doc: Doc, id: string): Doc {
  return change(doc, id, (l) => ({ ...l, mask: null }));
}

/** The mask's value at a document point, feather and density included. */
function sampler(layerMask: LayerMask): (x: number, y: number) => number {
  const { mask, outside } = effectiveMask(layerMask);
  return (x, y) => {
    const mx = x - layerMask.x;
    const my = y - layerMask.y;
    if (mx < 0 || my < 0 || mx >= mask.width || my >= mask.height) return outside;
    return mask.data[my * mask.width + mx] ?? 0;
  };
}

/** Bakes a pixel layer's mask into its transparency. */
export function applyLayerMask(doc: Doc, id: string): Doc {
  const layer = findLayer(doc.layers, id);
  if (!layer?.mask || !isRaster(layer) || layer.kind !== 'pixel') return doc;
  const at = layer.mask.enabled ? sampler(layer.mask) : () => 255;
  const pixels = clonePixels(layer.pixels);
  for (let y = 0; y < pixels.height; y++) {
    for (let x = 0; x < pixels.width; x++) {
      const i = (y * pixels.width + x) * 4 + 3;
      pixels.data[i] = Math.round(((pixels.data[i] ?? 0) * at(x + layer.x, y + layer.y)) / 255);
    }
  }
  return change(doc, id, () => ({ ...layer, pixels, mask: null }));
}

/** The mask as a document-sized selection. */
export function maskSelection(doc: Doc, layerMask: LayerMask): Mask {
  const at = sampler(layerMask);
  const out = createMask(doc.width, doc.height);
  for (let y = 0; y < doc.height; y++) {
    for (let x = 0; x < doc.width; x++) out.data[y * doc.width + x] = at(x, y);
  }
  return out;
}
