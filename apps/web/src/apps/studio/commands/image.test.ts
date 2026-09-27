import { describe, expect, it } from 'vitest';

import { defaultAdjustment } from '../engine/adjustments';
import { createDocument, findLayer, type PixelLayer } from '../engine/document';
import { rectMask } from '../engine/mask';
import { createPixels, fillPixels } from '../engine/pixels';
import { createStudioStore } from '../state/store';
import type { ToolApi } from '../tools/types';
import { adjustTarget, autoCorrect, rotateCanvas, trimCanvas } from './image';
import { limitToSelection } from './pixels';

function setup(width = 20, height = 10) {
  const store = createStudioStore(createDocument(width, height), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

const pixel = (store: ReturnType<typeof setup>['store'], x: number, y: number) => {
  const { doc } = store.getState();
  const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
  const i = ((y - layer.y) * layer.pixels.width + (x - layer.x)) * 4;
  return Array.from(layer.pixels.data.slice(i, i + 4));
};

describe('limitToSelection', () => {
  it('keeps the original outside the selection and blends soft edges', () => {
    const before = fillPixels(createPixels(4, 1), 0, 0, 0);
    const after = fillPixels(createPixels(4, 1), 200, 200, 200);
    const selection = rectMask(4, 1, { x: 0, y: 0, width: 2, height: 1 });
    selection.data[1] = 128;
    const target = { pixels: before, x: 0, y: 0, preserveAlpha: false, isMask: false };
    const out = limitToSelection(target, after, selection);
    expect(out.data[0]).toBe(200);
    expect(out.data[4]).toBe(100);
    expect(out.data[8]).toBe(0);
  });

  it('keeps masks grey', () => {
    const before = fillPixels(createPixels(1, 1), 0, 0, 0);
    const after = fillPixels(createPixels(1, 1), 255, 0, 0);
    const out = limitToSelection(
      { pixels: before, x: 0, y: 0, preserveAlpha: true, isMask: true },
      after,
      null,
    );
    expect(out.data[0]).toBe(out.data[1]);
    expect(out.data[1]).toBe(out.data[2]);
  });
});

describe('image commands', () => {
  it('inverts inside the selection only', () => {
    const { store, api } = setup();
    const { doc } = store.getState();
    store.getState().commit('Select', {
      ...doc,
      selection: rectMask(20, 10, { x: 0, y: 0, width: 5, height: 10 }),
    });
    adjustTarget(api, defaultAdjustment('invert'));
    expect(pixel(store, 1, 1)).toEqual([0, 0, 0, 255]);
    expect(pixel(store, 10, 1)).toEqual([255, 255, 255, 255]);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Invert');
  });

  it('auto contrast stretches a flat grey ramp', () => {
    const { store, api } = setup(4, 1);
    const { doc } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
    const pixels = createPixels(4, 1);
    [100, 120, 140, 160].forEach((v, i) => pixels.data.set([v, v, v, 255], i * 4));
    store.getState().commit('Set', {
      ...doc,
      layers: doc.layers.map((l) => (l.id === layer.id ? { ...layer, pixels } : l)),
    });
    autoCorrect(api, 'contrast');
    expect(pixel(store, 0, 0)[0]).toBeLessThan(10);
    expect(pixel(store, 3, 0)[0]).toBeGreaterThan(245);
  });

  it('rotates the canvas a quarter turn', () => {
    const { store, api } = setup(20, 10);
    rotateCanvas(api, 1);
    const { doc } = store.getState();
    expect([doc.width, doc.height]).toEqual([10, 20]);
  });

  it('says so when there is nothing to trim', () => {
    const { store, api } = setup();
    trimCanvas(api, 'transparent');
    expect(store.getState().history.entries).toHaveLength(1);
  });
});
