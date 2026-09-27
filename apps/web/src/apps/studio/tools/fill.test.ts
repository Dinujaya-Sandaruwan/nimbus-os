import { describe, expect, it } from 'vitest';

import { createDocument, findLayer, type PixelLayer } from '../engine/document';
import { rectMask } from '../engine/mask';
import { createStudioStore } from '../state/store';
import { bucket, gradient, snap45 } from './fill';
import type { ToolApi, ToolPointer } from './types';

function setup() {
  const store = createStudioStore(createDocument(20, 10), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

const at = (x: number, y: number, keys: Partial<ToolPointer> = {}): ToolPointer => ({
  point: { x, y },
  screen: { x, y },
  pressure: 1,
  shift: false,
  alt: false,
  mod: false,
  detail: 1,
  ...keys,
});

const pixel = (store: ReturnType<typeof setup>['store'], x: number, y: number) => {
  const { doc } = store.getState();
  const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
  const i = ((y - layer.y) * layer.pixels.width + (x - layer.x)) * 4;
  return Array.from(layer.pixels.data.slice(i, i + 4));
};

describe('fill tools', () => {
  it('fills inside the selection with the foreground colour', () => {
    const { store, api } = setup();
    const { doc } = store.getState();
    store.getState().commit('Select', {
      ...doc,
      selection: rectMask(20, 10, { x: 0, y: 0, width: 5, height: 10 }),
    });
    bucket.down(api, at(2, 2));
    expect(pixel(store, 2, 2)).toEqual([0, 0, 0, 255]);
    expect(pixel(store, 8, 2)).toEqual([255, 255, 255, 255]);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Paint Bucket');
  });

  it('draws a gradient from foreground to background', () => {
    const { store, api } = setup();
    const session = gradient.down(api, at(0, 5));
    session?.move?.(at(20, 5));
    session?.up?.(at(20, 5));
    const left = pixel(store, 0, 5)[0] ?? 0;
    const right = pixel(store, 19, 5)[0] ?? 0;
    expect(left).toBeLessThan(20);
    expect(right).toBeGreaterThan(235);
  });

  it('snaps to 45 degrees', () => {
    const p = snap45({ x: 0, y: 0 }, { x: 10, y: 1 });
    expect(p.y).toBeCloseTo(0);
  });
});
