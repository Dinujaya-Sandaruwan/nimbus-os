import { beforeEach, describe, expect, it } from 'vitest';

import { createDocument, findLayer, type PixelLayer } from '../engine/document';
import { rectMask } from '../engine/mask';
import { createStudioStore } from '../state/store';
import type { ToolApi } from '../tools/types';
import { clear, copy, cut, paste, setStudioClip } from './edit';

function setup() {
  const store = createStudioStore(createDocument(10, 10), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  const { doc } = store.getState();
  store.getState().commit('Select', {
    ...doc,
    selection: rectMask(10, 10, { x: 2, y: 2, width: 3, height: 3 }),
  });
  return { store, api };
}

const alphaAt = (layer: PixelLayer, x: number, y: number) =>
  layer.pixels.data[((y - layer.y) * layer.pixels.width + (x - layer.x)) * 4 + 3];

beforeEach(() => setStudioClip(null));

describe('edit commands', () => {
  it('copies the selection and pastes it in place as a new layer', async () => {
    const { store, api } = setup();
    expect(copy(api, false)?.pixels.width).toBe(3);
    await paste(api, true);
    const { doc } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
    expect(doc.layers).toHaveLength(2);
    expect([layer.x, layer.y, layer.pixels.width]).toEqual([2, 2, 3]);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Paste in Place');
  });

  it('fills with the background colour where transparency is locked', () => {
    const { store, api } = setup();
    const locked = store.getState().doc;
    store.getState().update({
      ...locked,
      layers: locked.layers.map((l) => ({ ...l, locks: { ...l.locks, transparency: true } })),
    });
    store.getState().setColors({ background: { r: 0, g: 0, b: 0 } });
    clear(api);
    const { doc } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
    const i = (3 * 10 + 3) * 4;
    expect(Array.from(layer.pixels.data.slice(i, i + 4))).toEqual([0, 0, 0, 255]);
    expect(alphaAt(layer, 0, 0)).toBe(255);
  });

  it('cuts to transparency on an ordinary layer', async () => {
    const { store, api } = setup();
    copy(api, false);
    await paste(api, true);
    const { doc } = store.getState();
    store
      .getState()
      .commit('Select', {
        ...doc,
        selection: rectMask(10, 10, { x: 2, y: 2, width: 1, height: 3 }),
      });
    cut(api);
    const after = store.getState().doc;
    const layer = findLayer(after.layers, after.activeId) as PixelLayer;
    expect(alphaAt(layer, 2, 2)).toBe(0);
    expect(alphaAt(layer, 3, 2)).toBe(255);
  });
});
