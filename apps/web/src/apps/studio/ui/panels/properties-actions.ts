/**
 * What the Properties panel does: edits to the active layer's
 * adjustment, fill, type, position and mask, each as a history step.
 * Repeated edits to the same setting merge into one step.
 */
import { ADJUSTMENT_NAMES, type Adjustment } from '../../engine/adjustments';
import {
  findLayer,
  type Fill,
  type Layer,
  type LayerMask,
  type TextSpec,
} from '../../engine/document';
import { applyLayerMask, deleteLayerMask, maskSelection } from '../../engine/layer-masks';
import { renderText } from '../../io/text';
import type { ToolApi } from '../../tools/types';
import { editLayer } from './layer-actions';

export function setAdjustment(api: ToolApi, id: string, adjustment: Adjustment): void {
  editLayer(
    api,
    id,
    `Modify ${ADJUSTMENT_NAMES[adjustment.kind]} Layer`,
    (l) => (l.kind === 'adjustment' ? { ...l, adjustment } : l),
    true,
  );
}

export function setFill(api: ToolApi, id: string, fill: Fill): void {
  editLayer(api, id, 'Modify Fill Layer', (l) => (l.kind === 'fill' ? { ...l, fill } : l), true);
}

/** Re-sets a type layer with new settings; false if type can't be drawn here. */
export function setText(api: ToolApi, id: string, patch: Partial<TextSpec>): boolean {
  const { doc } = api.store.getState();
  const layer = findLayer(doc.layers, id);
  if (layer?.kind !== 'text') return false;
  const text = { ...layer.text, ...patch };
  let drawn: ReturnType<typeof renderText>;
  try {
    drawn = renderText(text, doc.resolution);
  } catch {
    return false;
  }
  editLayer(
    api,
    id,
    'Edit Type Layer',
    (l) => (l.kind === 'text' ? { ...l, text, ...drawn } : l),
    true,
  );
  return true;
}

/** Where a layer's content sits, or null for layers without their own pixels. */
export function layerBounds(layer: Layer) {
  if (!('pixels' in layer)) return null;
  return { x: layer.x, y: layer.y, width: layer.pixels.width, height: layer.pixels.height };
}

/** Moves a layer's pixels (and a linked mask) so its top-left is at (x, y). */
export function placeLayer(api: ToolApi, id: string, x: number, y: number): void {
  editLayer(
    api,
    id,
    'Move',
    (l) => {
      if (!('pixels' in l) || (l.x === x && l.y === y)) return l;
      const dx = x - l.x;
      const dy = y - l.y;
      const mask = l.mask?.linked ? { ...l.mask, x: l.mask.x + dx, y: l.mask.y + dy } : l.mask;
      const text = l.kind === 'text' ? { ...l.text, x: l.text.x + dx, y: l.text.y + dy } : null;
      return text && l.kind === 'text' ? { ...l, x, y, mask, text } : { ...l, x, y, mask };
    },
    true,
  );
}

export function setMask(
  api: ToolApi,
  id: string,
  label: string,
  patch: Partial<Omit<LayerMask, 'mask'>>,
): void {
  editLayer(
    api,
    id,
    label,
    (l) => (l.mask ? { ...l, mask: { ...l.mask, ...patch } } : l),
    label === 'Mask Density' || label === 'Mask Feather',
  );
}

export function invertMask(api: ToolApi, id: string): void {
  editLayer(api, id, 'Invert', (l) => {
    if (!l.mask) return l;
    const { mask } = l.mask;
    const data = mask.data.map((v) => 255 - v);
    return { ...l, mask: { ...l.mask, mask: { ...mask, data }, outside: 255 - l.mask.outside } };
  });
}

export function maskToSelection(api: ToolApi, id: string): void {
  const state = api.store.getState();
  const layer = findLayer(state.doc.layers, id);
  if (layer?.mask) {
    state.commit('Load Selection', {
      ...state.doc,
      selection: maskSelection(state.doc, layer.mask),
    });
  }
}

export function applyMask(api: ToolApi, id: string): void {
  const state = api.store.getState();
  const doc = applyLayerMask(state.doc, id);
  if (doc !== state.doc) state.commit('Apply Layer Mask', doc);
  state.setEditMask(false);
}

export function deleteMask(api: ToolApi, id: string): void {
  const state = api.store.getState();
  state.commit('Delete Layer Mask', deleteLayerMask(state.doc, id));
  state.setEditMask(false);
}

/** Links the mask to the layer so they move together, or unlinks it. */
export function toggleMaskLink(api: ToolApi, id: string): void {
  const layer = findLayer(api.store.getState().doc.layers, id);
  if (layer?.mask) {
    setMask(api, id, layer.mask.linked ? 'Unlink Mask' : 'Link Mask', {
      linked: !layer.mask.linked,
    });
  }
}
