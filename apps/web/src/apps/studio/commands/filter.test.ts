import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { FILTERS } from '../engine/filters';
import { createStudioStore } from '../state/store';
import type { ToolApi } from '../tools/types';
import { filterMenu, pickFilter } from './filter';

function setup() {
  const store = createStudioStore(createDocument(8, 8), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

describe('filter menu', () => {
  it('opens a dialog for filters with settings', () => {
    const { store, api } = setup();
    pickFilter(api, 'gaussian-blur');
    expect(store.getState().dialog).toEqual({ kind: 'filter', id: 'gaussian-blur' });
  });

  it('runs filters without settings at once and remembers them', () => {
    const { store, api } = setup();
    const plain = FILTERS.find((f) => f.params.length === 0);
    if (!plain) throw new Error('expected a filter without settings');
    pickFilter(api, plain.id);
    expect(store.getState().history.entries.at(-1)?.label).toBe(plain.name);
    expect(store.getState().lastFilter?.id).toBe(plain.id);
    const menu = filterMenu(api, store.getState());
    const first = menu.entries[0];
    expect(first && 'label' in first ? first.label : '').toBe(`Last Filter (${plain.name})`);
  });
});
