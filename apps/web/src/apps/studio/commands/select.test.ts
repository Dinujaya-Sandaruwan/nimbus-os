import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { rectMask } from '../engine/mask';
import { fillPixels } from '../engine/pixels';
import { createStudioStore } from '../state/store';
import type { ToolApi } from '../tools/types';
import { selectColorRange } from './select';

/** A 4×1 document: two black pixels, then two white. */
function setup() {
  const doc = createDocument(4, 1);
  const layer = doc.layers[0];
  if (layer?.kind === 'pixel') {
    fillPixels(layer.pixels, 255, 255, 255);
    layer.pixels.data.fill(0, 0, 3);
    layer.pixels.data.fill(0, 4, 7);
  }
  const store = createStudioStore(doc, null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

const options = { fuzziness: 10, color: { r: 0, g: 0, b: 0 }, invert: false } as const;

describe('selectColorRange', () => {
  it('selects the sampled colour', () => {
    const { store, api } = setup();
    selectColorRange(api, { ...options, target: 'sampled', mode: 'replace' });
    expect(Array.from(store.getState().doc.selection?.data ?? [])).toEqual([255, 255, 0, 0]);
  });

  it('inverts and combines with the current selection', () => {
    const { store, api } = setup();
    const { doc } = store.getState();
    store.getState().commit('Select', {
      ...doc,
      selection: rectMask(4, 1, { x: 1, y: 0, width: 2, height: 1 }),
    });
    selectColorRange(api, { ...options, target: 'sampled', invert: true, mode: 'intersect' });
    expect(Array.from(store.getState().doc.selection?.data ?? [])).toEqual([0, 0, 255, 0]);
  });
});
