/**
 * The Layer menu: new layers of every kind, duplicating and deleting,
 * masks, clipping, arranging, grouping, rasterising and merging.
 */
import { ADJUSTMENT_NAMES, defaultAdjustment, type AdjustmentKind } from '../engine/adjustments';
import {
  createAdjustmentLayer,
  createFillLayer,
  createPixelLayer,
  duplicateLayer,
  findPlace,
  insertAbove,
  nextLayerName,
  removeLayer,
  updateLayer,
  type Doc,
  type Layer,
} from '../engine/document';
import { twoColorStops } from '../engine/gradient';
import {
  addLayerMask,
  applyLayerMask,
  deleteLayerMask,
  layerMaskFrom,
  type NewMask,
} from '../engine/layer-masks';
import {
  canRasterize,
  flattenImage,
  layerVia,
  mergeDown,
  mergeGroup,
  mergeTarget,
  mergeVisible,
  rasterizeLayer,
  rasterizeStyle,
  stampVisible,
} from '../engine/layer-ops';
import {
  addLayer,
  arrangeLayer,
  canArrange,
  groupLayer,
  ungroupLayer,
  type Arrange,
} from '../engine/layer-tree';
import { cloneMask } from '../engine/mask';
import { createPixels } from '../engine/pixels';
import { activeLayer, type Studio } from '../state/store';
import { notify, type ToolApi } from '../tools/types';
import { adjustmentEntries } from './image';
import type { StudioEntry, StudioMenu } from './shortcuts';

/** Runs `next` on the document with the active layer, as one step. */
function withLayer(api: ToolApi, label: string, next: (doc: Doc, layer: Layer) => Doc): void {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!layer) {
    notify(api, 'Select a layer first.');
    return;
  }
  const result = next(state.doc, layer);
  if (result !== state.doc) state.commit(label, result);
}

export function newLayer(api: ToolApi): void {
  const { doc, commit } = api.store.getState();
  const layer = createPixelLayer(nextLayerName(doc.layers), createPixels(doc.width, doc.height));
  commit('New Layer', addLayer(doc, layer));
}

/** Adjustment layers are masked by the selection, as in Photoshop. */
export function newAdjustmentLayer(api: ToolApi, kind: AdjustmentKind): void {
  const { doc, commit } = api.store.getState();
  const layer = createAdjustmentLayer(defaultAdjustment(kind), ADJUSTMENT_NAMES[kind]);
  const masked = doc.selection
    ? { ...layer, mask: layerMaskFrom(cloneMask(doc.selection), 0) }
    : layer;
  commit(`New ${ADJUSTMENT_NAMES[kind]} Layer`, {
    ...addLayer(doc, masked),
    selection: null,
  });
}

export function newFillLayer(api: ToolApi, type: 'color' | 'gradient'): void {
  const { doc, commit, foreground, background } = api.store.getState();
  const layer = createFillLayer(
    type === 'color'
      ? { type: 'color', color: foreground }
      : {
          type: 'gradient',
          stops: twoColorStops(foreground, background),
          shape: 'linear',
          angle: 90,
          scale: 1,
          reverse: false,
        },
  );
  const masked = doc.selection
    ? { ...layer, mask: layerMaskFrom(cloneMask(doc.selection), 0) }
    : layer;
  commit(type === 'color' ? 'New Color Fill Layer' : 'New Gradient Fill Layer', {
    ...addLayer(doc, masked),
    selection: null,
  });
}

export function duplicateActive(api: ToolApi): void {
  withLayer(api, 'Duplicate Layer', (doc, layer) => {
    const copy = duplicateLayer(layer);
    return { ...doc, layers: insertAbove(doc.layers, copy, layer.id), activeId: copy.id };
  });
}

export function deleteActive(api: ToolApi): void {
  withLayer(api, 'Delete Layer', (doc, layer) => {
    const place = findPlace(doc.layers, layer.id);
    const layers = removeLayer(doc.layers, layer.id);
    // The layer below becomes active, or the one above when it was the bottom.
    const next =
      place?.siblings[place.index - 1] ?? place?.siblings[place.index + 1] ?? place?.parent ?? null;
    return { ...doc, layers, activeId: next?.id ?? layers.at(-1)?.id ?? null };
  });
}

/** Ctrl+J: the selection onto a new layer, or the whole layer duplicated. */
export function viaCopy(api: ToolApi, cut: boolean): void {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!layer) return;
  if (layer.kind !== 'pixel' || (!cut && !state.doc.selection)) {
    if (!cut) duplicateActive(api);
    else notify(api, 'Pick a pixel layer to cut from.');
    return;
  }
  const result = layerVia(state.doc, layer.id, cut);
  if (result === state.doc) {
    notify(api, 'The selected area is empty.');
    return;
  }
  state.commit(cut ? 'Layer Via Cut' : 'Layer Via Copy', result);
}

export function addMask(api: ToolApi, how: NewMask): void {
  withLayer(api, 'Add Layer Mask', (doc, layer) => addLayerMask(doc, layer.id, how));
  // Painting goes straight onto the new mask, not the layer under it.
  api.store.getState().setEditMask(true);
}

function toggleMask(api: ToolApi, key: 'enabled' | 'linked'): void {
  const label = key === 'enabled' ? 'Toggle Layer Mask' : 'Link Layer Mask';
  withLayer(api, label, (doc, layer) => ({
    ...doc,
    layers: updateLayer(doc.layers, layer.id, (l) =>
      l.mask ? { ...l, mask: { ...l.mask, [key]: !l.mask[key] } } : l,
    ),
  }));
}

export function toggleClipping(api: ToolApi): void {
  const layer = activeLayer(api.store.getState());
  const label = layer?.clipped ? 'Release Clipping Mask' : 'Create Clipping Mask';
  withLayer(api, label, (doc, l) => ({
    ...doc,
    layers: updateLayer(doc.layers, l.id, (x) => ({ ...x, clipped: !x.clipped })),
  }));
}

export function toggleVisible(api: ToolApi): void {
  withLayer(api, 'Toggle Visibility', (doc, layer) => ({
    ...doc,
    layers: updateLayer(doc.layers, layer.id, (l) => ({ ...l, visible: !l.visible })),
  }));
}

export function arrange(api: ToolApi, to: Arrange): void {
  withLayer(api, 'Arrange', (doc, layer) => arrangeLayer(doc, layer.id, to));
}

export function mergeActive(api: ToolApi): void {
  withLayer(api, 'Merge Layers', (doc, layer) =>
    layer.kind === 'group' ? mergeGroup(doc, layer.id) : mergeDown(doc, layer.id),
  );
}

export function layerMenu(api: ToolApi, state: Studio): StudioMenu {
  const layer = activeLayer(state);
  const { doc } = state;
  const id = layer?.id ?? null;
  const none = !layer;
  const mask = layer?.mask ?? null;
  const canMerge = layer?.kind === 'group' || (layer ? mergeTarget(doc, layer.id) !== null : false);
  const arrangeEntry = (label: string, to: Arrange, keys: string[]): StudioEntry => ({
    label,
    keys,
    disabled: !canArrange(doc, id, to),
    onSelect: () => arrange(api, to),
  });
  const maskEntry = (label: string, how: NewMask, needsSelection = false): StudioEntry => ({
    label,
    disabled: none || (needsSelection && !doc.selection),
    onSelect: () => addMask(api, how),
  });
  return {
    label: 'Layer',
    entries: [
      {
        label: 'New',
        submenu: [
          { label: 'Layer', keys: ['Ctrl+Shift+N'], onSelect: () => newLayer(api) },
          {
            label: 'Group from Layer',
            keys: ['Ctrl+G'],
            disabled: none,
            onSelect: () => withLayer(api, 'Group Layers', (d, l) => groupLayer(d, l.id)),
          },
          { type: 'separator' },
          {
            label: 'Layer via Copy',
            keys: ['Ctrl+J'],
            disabled: none,
            onSelect: () => viaCopy(api, false),
          },
          {
            label: 'Layer via Cut',
            keys: ['Ctrl+Shift+J'],
            disabled: layer?.kind !== 'pixel' || !doc.selection,
            onSelect: () => viaCopy(api, true),
          },
        ],
      },
      { label: 'Duplicate Layer', disabled: none, onSelect: () => duplicateActive(api) },
      { label: 'Delete Layer', disabled: none, onSelect: () => deleteActive(api) },
      { type: 'separator' },
      {
        label: 'Layer Style…',
        disabled: !layer || layer.kind === 'adjustment' || layer.kind === 'group',
        onSelect: () => id && state.set({ dialog: { kind: 'layer-style', layerId: id } }),
      },
      {
        label: 'New Fill Layer',
        submenu: [
          { label: 'Solid Color', onSelect: () => newFillLayer(api, 'color') },
          { label: 'Gradient', onSelect: () => newFillLayer(api, 'gradient') },
        ],
      },
      {
        label: 'New Adjustment Layer',
        submenu: adjustmentEntries(api, (kind) => newAdjustmentLayer(api, kind)).filter(
          (entry) => !('label' in entry) || entry.label !== 'Equalize',
        ),
      },
      { type: 'separator' },
      {
        label: 'Layer Mask',
        submenu: [
          maskEntry('Reveal All', 'reveal-all'),
          maskEntry('Hide All', 'hide-all'),
          maskEntry('Reveal Selection', 'reveal-selection', true),
          maskEntry('Hide Selection', 'hide-selection', true),
          { type: 'separator' },
          {
            label: 'Delete',
            disabled: !mask,
            onSelect: () => withLayer(api, 'Delete Layer Mask', (d, l) => deleteLayerMask(d, l.id)),
          },
          {
            label: 'Apply',
            disabled: !mask || layer?.kind !== 'pixel',
            onSelect: () => withLayer(api, 'Apply Layer Mask', (d, l) => applyLayerMask(d, l.id)),
          },
          { type: 'separator' },
          {
            label: mask && !mask.enabled ? 'Enable' : 'Disable',
            disabled: !mask,
            onSelect: () => toggleMask(api, 'enabled'),
          },
          {
            label: mask && !mask.linked ? 'Link' : 'Unlink',
            disabled: !mask,
            onSelect: () => toggleMask(api, 'linked'),
          },
        ],
      },
      {
        label: layer?.clipped ? 'Release Clipping Mask' : 'Create Clipping Mask',
        keys: ['Ctrl+Alt+G'],
        disabled: none,
        onSelect: () => toggleClipping(api),
      },
      { type: 'separator' },
      {
        label: 'Ungroup Layers',
        keys: ['Ctrl+Shift+G'],
        disabled: layer?.kind !== 'group',
        onSelect: () => withLayer(api, 'Ungroup Layers', (d, l) => ungroupLayer(d, l.id)),
      },
      {
        label: layer?.visible === false ? 'Show Layer' : 'Hide Layer',
        disabled: none,
        onSelect: () => toggleVisible(api),
      },
      {
        label: 'Arrange',
        submenu: [
          arrangeEntry('Bring to Front', 'front', ['Ctrl+Shift+]']),
          arrangeEntry('Bring Forward', 'forward', ['Ctrl+]']),
          arrangeEntry('Send Backward', 'backward', ['Ctrl+[']),
          arrangeEntry('Send to Back', 'back', ['Ctrl+Shift+[']),
        ],
      },
      { type: 'separator' },
      {
        label: 'Rasterize',
        submenu: [
          {
            label: 'Layer',
            disabled: !layer || !canRasterize(layer),
            onSelect: () => withLayer(api, 'Rasterize Layer', (d, l) => rasterizeLayer(d, l.id)),
          },
          {
            label: 'Layer Style',
            disabled: !layer || Object.keys(layer.effects).length === 0,
            onSelect: () =>
              withLayer(api, 'Rasterize Layer Style', (d, l) => rasterizeStyle(d, l.id)),
          },
        ],
      },
      { type: 'separator' },
      {
        label: layer?.kind === 'group' ? 'Merge Group' : 'Merge Down',
        keys: ['Ctrl+E'],
        disabled: !canMerge,
        onSelect: () => mergeActive(api),
      },
      {
        label: 'Merge Visible',
        keys: ['Ctrl+Shift+E'],
        onSelect: () => api.store.getState().commit('Merge Visible', mergeVisible(doc)),
      },
      {
        label: 'Stamp Visible',
        keys: ['Ctrl+Alt+Shift+E'],
        onSelect: () => api.store.getState().commit('Stamp Visible', stampVisible(doc)),
      },
      {
        label: 'Flatten Image',
        onSelect: () => api.store.getState().commit('Flatten Image', flattenImage(doc)),
      },
    ],
  };
}
