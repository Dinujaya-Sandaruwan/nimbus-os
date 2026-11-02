import { describe, expect, it } from 'vitest';

import { allLayers, createDocument, findLayer } from '../engine/document';
import { rectMask } from '../engine/mask';
import { activeLayer, createStudioStore } from '../state/store';
import type { ToolApi } from '../tools/types';
import {
  addMask,
  arrange,
  deleteActive,
  duplicateActive,
  newAdjustmentLayer,
  newFillLayer,
  newLayer,
  toggleClipping,
  viaCopy,
} from './layer';

function setup() {
  const store = createStudioStore(createDocument(20, 10), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

const names = (store: ReturnType<typeof setup>['store']) =>
  store.getState().doc.layers.map((l) => l.name);

describe('layer commands', () => {
  it('adds, duplicates and deletes layers', () => {
    const { store, api } = setup();
    newLayer(api);
    expect(names(store)).toEqual(['Background', 'Layer 1']);
    duplicateActive(api);
    expect(names(store)).toEqual(['Background', 'Layer 1', 'Layer 1 copy']);
    deleteActive(api);
    expect(names(store)).toEqual(['Background', 'Layer 1']);
    expect(activeLayer(store.getState())?.name).toBe('Layer 1');
    expect(store.getState().history.entries.at(-1)?.label).toBe('Delete Layer');
  });

  it('copies the selection onto a new layer with Ctrl+J', () => {
    const { store, api } = setup();
    const { doc } = store.getState();
    store.getState().commit('Select', {
      ...doc,
      selection: rectMask(20, 10, { x: 2, y: 2, width: 4, height: 3 }),
    });
    viaCopy(api, false);
    const layer = activeLayer(store.getState());
    expect(store.getState().doc.layers).toHaveLength(2);
    expect(layer?.kind).toBe('pixel');
  });

  it('masks new adjustment and fill layers with the selection', () => {
    const { store, api } = setup();
    const { doc } = store.getState();
    store.getState().commit('Select', {
      ...doc,
      selection: rectMask(20, 10, { x: 0, y: 0, width: 5, height: 10 }),
    });
    newAdjustmentLayer(api, 'levels');
    const adjustment = activeLayer(store.getState());
    expect(adjustment?.kind).toBe('adjustment');
    expect(adjustment?.mask).not.toBeNull();
    expect(store.getState().doc.selection).toBeNull();
    newFillLayer(api, 'gradient');
    expect(activeLayer(store.getState())?.kind).toBe('fill');
    expect(activeLayer(store.getState())?.mask ?? null).toBeNull();
  });

  it('adds masks, clips and arranges', () => {
    const { store, api } = setup();
    newLayer(api);
    const id = store.getState().doc.activeId;
    addMask(api, 'hide-all');
    expect(findLayer(store.getState().doc.layers, id)?.mask).not.toBeNull();
    expect(store.getState().editMask).toBe(true);
    toggleClipping(api);
    expect(findLayer(store.getState().doc.layers, id)?.clipped).toBe(true);
    arrange(api, 'back');
    expect(allLayers(store.getState().doc.layers)[0]?.id).toBe(id);
  });
});
