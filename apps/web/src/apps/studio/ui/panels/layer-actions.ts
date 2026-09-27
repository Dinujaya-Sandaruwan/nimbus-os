/**
 * What the Layers panel does to the document: the rows it lists, and
 * the edits its controls make, each as one history step.
 */
import {
  createGroup,
  findLayer,
  findPlace,
  moveLayer,
  nextLayerName,
  updateLayer,
  type Layer,
  type LayerLocks,
} from '../../engine/document';
import { addLayer } from '../../engine/layer-tree';
import type { ToolApi } from '../../tools/types';

/** Styles apply to layers with their own pixels or fill. */
export const canStyle = (layer: Layer | null): boolean =>
  !!layer && layer.kind !== 'adjustment' && layer.kind !== 'group';

export interface LayerRowInfo {
  layer: Layer;
  depth: number;
}

/** The layers top first, with the insides of open groups. */
export function layerRows(layers: Layer[], depth = 0): LayerRowInfo[] {
  const rows: LayerRowInfo[] = [];
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer) continue;
    rows.push({ layer, depth });
    if (layer.kind === 'group' && layer.expanded)
      rows.push(...layerRows(layer.children, depth + 1));
  }
  return rows;
}

/** Changes one layer as a history step; `amend` merges repeats, e.g. while typing. */
export function editLayer(
  api: ToolApi,
  id: string,
  label: string,
  change: (layer: Layer) => Layer,
  amend = false,
): void {
  const state = api.store.getState();
  const layer = findLayer(state.doc.layers, id);
  if (!layer) return;
  const next = change(layer);
  if (next === layer) return;
  const layers = updateLayer(state.doc.layers, id, () => next);
  state.commit(label, { ...state.doc, layers }, { amend });
}

export function selectLayer(api: ToolApi, id: string, mask = false): void {
  const state = api.store.getState();
  if (state.doc.activeId !== id) state.update({ ...state.doc, activeId: id });
  const layer = findLayer(state.doc.layers, id);
  state.setEditMask(mask && !!layer?.mask);
}

export function renameLayer(api: ToolApi, id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  editLayer(api, id, 'Rename Layer', (l) => (l.name === trimmed ? l : { ...l, name: trimmed }));
}

export function setVisible(api: ToolApi, id: string, visible: boolean): void {
  editLayer(api, id, visible ? 'Show Layer' : 'Hide Layer', (l) => ({ ...l, visible }));
}

/** Shows only this layer, or everything again if it already was. */
export function soloLayer(api: ToolApi, id: string): void {
  const state = api.store.getState();
  const tops = state.doc.layers;
  const alone = tops.every((l) => l.id === id || !l.visible);
  const layers = tops.map((l) => ({ ...l, visible: alone || l.id === id }));
  // Keep the chosen layer visible even when it sits inside a group.
  const shown = updateLayer(layers, id, (l) => ({ ...l, visible: true }));
  state.commit(alone ? 'Show All Layers' : 'Show Only This Layer', { ...state.doc, layers: shown });
}

export function setLock(api: ToolApi, id: string, key: keyof LayerLocks, on: boolean): void {
  editLayer(api, id, 'Lock Layer', (l) => ({ ...l, locks: { ...l.locks, [key]: on } }));
}

/** Opens or closes a group in the panel, which isn't an edit. */
export function toggleExpanded(api: ToolApi, id: string): void {
  const state = api.store.getState();
  const layers = updateLayer(state.doc.layers, id, (l) =>
    l.kind === 'group' ? { ...l, expanded: !l.expanded } : l,
  );
  state.update({ ...state.doc, layers });
}

export function newGroup(api: ToolApi): void {
  const state = api.store.getState();
  const group = createGroup(nextLayerName(state.doc.layers, 'Group'));
  state.commit('New Group', addLayer(state.doc, group));
}

/** Where a dragged layer lands, against the row it is over. */
export type DropSpot = 'above' | 'below' | 'inside';

/** Moves layer `id` next to or into `targetId`, as the panel shows them. */
export function dropLayer(api: ToolApi, id: string, targetId: string, spot: DropSpot): void {
  if (id === targetId) return;
  const state = api.store.getState();
  const { layers } = state.doc;
  const target = findLayer(layers, targetId);
  const place = findPlace(layers, targetId);
  if (!target || !place) return;
  const next =
    spot === 'inside' && target.kind === 'group'
      ? moveLayer(layers, id, target.id, target.children.length)
      : moveLayer(
          layers,
          id,
          place.parent?.id ?? null,
          // Rows run top first, so "above" is the next index up.
          spot === 'above' ? place.index + 1 : place.index,
        );
  if (next !== layers) state.commit('Move Layer', { ...state.doc, layers: next });
}
