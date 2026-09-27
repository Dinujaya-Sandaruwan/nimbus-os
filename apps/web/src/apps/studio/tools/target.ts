/**
 * Where painting goes: the active layer's pixels, or its mask when mask
 * editing is on. Either way tools get a buffer to change, a way to show it
 * mid-stroke and a way to commit it.
 */
import { luminance, type RGB } from '../engine/color';
import {
  ensureCovers,
  isRaster,
  updateLayer,
  type Doc,
  type Layer,
  type LayerMask,
  type RasterLayer,
} from '../engine/document';
import { rasterizeLayer } from '../engine/layer-ops';
import { createMask, type Mask } from '../engine/mask';
import { createPixels, type Pixels, type Rect } from '../engine/pixels';
import { activeLayer } from '../state/store';
import { confirm } from '@/stores/dialogs';
import { notify, type ToolApi } from './types';

export interface PaintTarget {
  /** The buffer as it was before painting; never changed. */
  pixels: Pixels;
  /** Where the buffer sits in the document. */
  x: number;
  y: number;
  preserveAlpha: boolean;
  /** Painting a mask: colours become greys. */
  isMask: boolean;
  /** Shows `result` in place of the buffer; `dirty` is in buffer coordinates. */
  show: (result: Pixels, dirty: Rect) => void;
  /** Makes `result` the buffer, as a history step. */
  finish: (result: Pixels, label: string) => void;
}

const DOC_RECT = (doc: Doc): Rect => ({ x: 0, y: 0, width: doc.width, height: doc.height });

/** The grey a colour paints on a mask. */
export function maskGrey(color: RGB): RGB {
  const v = Math.round(luminance(color.r, color.g, color.b));
  return { r: v, g: v, b: v };
}

function layerTarget(api: ToolApi, doc: Doc, layer: RasterLayer): PaintTarget {
  const grown = layer.kind === 'pixel' ? ensureCovers(layer, DOC_RECT(doc)) : layer;
  const { store } = api;
  return {
    pixels: grown.pixels,
    x: grown.x,
    y: grown.y,
    preserveAlpha: layer.locks.transparency,
    isMask: false,
    show: (result, dirty) =>
      store.getState().showPreview({
        override: { id: layer.id, pixels: result, x: grown.x, y: grown.y },
        doc: null,
        rect: {
          x: dirty.x + grown.x,
          y: dirty.y + grown.y,
          width: dirty.width,
          height: dirty.height,
        },
      }),
    finish: (result, label) => {
      const current = store.getState().doc;
      const layers = updateLayer(current.layers, layer.id, (l) =>
        isRaster(l) ? { ...l, pixels: result, x: grown.x, y: grown.y }
          : l,
      );
      store.getState().commit(label, { ...current, layers }, { drawn: true });
    },
  };
}

function maskTarget(api: ToolApi, doc: Doc, layer: Layer, layerMask: LayerMask): PaintTarget {
  const { mask, outside } = layerMask;
  // Cover the document, so the mask can be painted anywhere on it.
  const x0 = Math.min(layerMask.x, 0);
  const y0 = Math.min(layerMask.y, 0);
  const x1 = Math.max(layerMask.x + mask.width, doc.width);
  const y1 = Math.max(layerMask.y + mask.height, doc.height);
  const width = x1 - x0;
  const height = y1 - y0;
  const pixels = createPixels(width, height);
  const work: Mask = createMask(width, height, outside);
  for (let y = 0; y < mask.height; y++) {
    const row = (y + layerMask.y - y0) * width + layerMask.x - x0;
    work.data.set(mask.data.subarray(y * mask.width, (y + 1) * mask.width), row);
  }
  for (let i = 0; i < work.data.length; i++) {
    const v = work.data[i] ?? 0;
    pixels.data[i * 4] = v;
    pixels.data[i * 4 + 1] = v;
    pixels.data[i * 4 + 2] = v;
    pixels.data[i * 4 + 3] = 255;
  }
  const { store } = api;
  const withMask = (base: Doc): Doc => ({
    ...base,
    layers: updateLayer(base.layers, layer.id, (l) =>
      l.mask ? { ...l, mask: { ...l.mask, mask: work, x: x0, y: y0 } } : l,
    ),
  });
  const copy = (result: Pixels, dirty: Rect): void => {
    for (let y = dirty.y; y < dirty.y + dirty.height; y++) {
      for (let x = dirty.x; x < dirty.x + dirty.width; x++) {
        const i = y * width + x;
        work.data[i] = result.data[i * 4] ?? 0;
      }
    }
  };
  return {
    pixels,
    x: x0,
    y: y0,
    preserveAlpha: true,
    isMask: true,
    show: (result, dirty) => {
      copy(result, dirty);
      store.getState().showPreview({
        override: null,
        doc: withMask(store.getState().doc),
        rect: { x: dirty.x + x0, y: dirty.y + y0, width: dirty.width, height: dirty.height },
      });
    },
    finish: (result, label) => {
      copy(result, { x: 0, y: 0, width, height });
      const state = store.getState();
      const preview = state.preview.doc;
      state.commit(label, preview ?? withMask(state.doc), { drawn: preview !== null });
    },
  };
}

/**
 * The buffer painting tools work on, or null (with a message) when the
 * active layer can't be painted.
 */
export function paintTarget(api: ToolApi): PaintTarget | null {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!layer) {
    notify(api, 'Select a layer to paint on.');
    return null;
  }
  if (!layer.visible) {
    notify(api, 'The layer is hidden. Show it to paint on it.');
    return null;
  }
  if (layer.mask && (state.editMask || layer.kind === 'adjustment' || layer.kind === 'fill')) {
    return maskTarget(api, state.doc, layer, layer.mask);
  }
  if (layer.kind === 'group' || layer.kind === 'adjustment' || layer.kind === 'fill') {
    notify(api, 'Pick a pixel layer to paint on, or add a mask to this one.');
    return null;
  }
  if (layer.locks.pixels) {
    notify(api, 'The layer’s pixels are locked.');
    return null;
  }
  if (layer.kind === 'text' || layer.kind === 'shape') {
    void offerRasterize(api, layer);
    return null;
  }
  return layerTarget(api, state.doc, layer);
}

/** Asks to turn a type or shape layer into pixels so it can be painted. */
export async function offerRasterize(api: ToolApi, layer: Layer): Promise<boolean> {
  const what = layer.kind === 'text' ? 'type' : 'shape';
  const ok = await confirm({
    title: `Rasterize the ${what} layer?`,
    message: `Painting needs pixels, so “${layer.name}” will no longer be editable as a ${what}.`,
    confirmLabel: 'Rasterize',
    windowId: api.windowId,
  });
  if (ok) {
    const { doc, commit } = api.store.getState();
    commit('Rasterize Layer', rasterizeLayer(doc, layer.id));
  }
  return ok;
}
