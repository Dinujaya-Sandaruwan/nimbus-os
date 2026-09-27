import { describe, expect, it } from 'vitest';

import {
  createDocument,
  createGroup,
  createPixelLayer,
  type Doc,
  type Layer,
} from '../../engine/document';
import { createPixels } from '../../engine/pixels';
import { createStudioStore } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { dropLayer, layerRows, renameLayer, soloLayer, toggleExpanded } from './layer-actions';

const layer = (name: string) => createPixelLayer(name, createPixels(2, 2));

function setup(layers: Layer[]) {
  const doc: Doc = { ...createDocument(2, 2), layers, activeId: layers[0]?.id ?? null };
  const store = createStudioStore(doc, null, 'Test');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 1, height: 1 }) };
  return { store, api };
}

const names = (layers: Layer[]): string[] => layerRows(layers).map((row) => row.layer.name);

describe('layerRows', () => {
  it('lists layers top first with open groups’ insides', () => {
    const group = createGroup('G', [layer('g1'), layer('g2')]);
    const rows = layerRows([layer('a'), group, layer('b')]);
    expect(rows.map((r) => [r.layer.name, r.depth])).toEqual([
      ['b', 0],
      ['G', 0],
      ['g2', 1],
      ['g1', 1],
      ['a', 0],
    ]);
  });

  it('leaves out closed groups’ insides', () => {
    const group = { ...createGroup('G', [layer('g1')]), expanded: false };
    expect(names([group])).toEqual(['G']);
  });
});

describe('layer panel edits', () => {
  it('moves a layer above another as shown', () => {
    const [a, b, c] = [layer('a'), layer('b'), layer('c')];
    const { store, api } = setup([a, b, c]);
    dropLayer(api, a.id, c.id, 'above');
    expect(names(store.getState().doc.layers)).toEqual(['a', 'c', 'b']);
    dropLayer(api, a.id, b.id, 'below');
    expect(names(store.getState().doc.layers)).toEqual(['c', 'b', 'a']);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Move Layer');
  });

  it('drops a layer into a group at its top', () => {
    const a = layer('a');
    const group = createGroup('G', [layer('g1')]);
    const { store, api } = setup([a, group]);
    dropLayer(api, a.id, group.id, 'inside');
    expect(names(store.getState().doc.layers)).toEqual(['G', 'a', 'g1']);
  });

  it('shows only one layer, then all again', () => {
    const [a, b] = [layer('a'), layer('b')];
    const { store, api } = setup([a, b]);
    soloLayer(api, a.id);
    expect(store.getState().doc.layers.map((l) => l.visible)).toEqual([true, false]);
    soloLayer(api, a.id);
    expect(store.getState().doc.layers.map((l) => l.visible)).toEqual([true, true]);
  });

  it('renames, ignoring blank names', () => {
    const a = layer('a');
    const { store, api } = setup([a]);
    renameLayer(api, a.id, '   ');
    renameLayer(api, a.id, ' Sky ');
    expect(store.getState().doc.layers[0]?.name).toBe('Sky');
    expect(store.getState().history.entries).toHaveLength(2);
  });

  it('opens and closes groups without a history step', () => {
    const group = createGroup('G', [layer('g1')]);
    const { store, api } = setup([group]);
    toggleExpanded(api, group.id);
    expect(names(store.getState().doc.layers)).toEqual(['G']);
    expect(store.getState().history.entries).toHaveLength(1);
  });
});
