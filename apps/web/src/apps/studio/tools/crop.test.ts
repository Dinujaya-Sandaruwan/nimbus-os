import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { createStudioStore } from '../state/store';
import { commitCrop, cropTool, resizeCrop } from './crop';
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

describe('the crop tool', () => {
  it('crops to a dragged box', () => {
    const { store, api } = setup();
    const session = cropTool.down(api, at(2, 2));
    session?.move?.(at(12, 8));
    session?.up?.(at(12, 8));
    expect(store.getState().interaction).toEqual({
      kind: 'crop',
      rect: { x: 2, y: 2, width: 10, height: 6 },
    });
    commitCrop(api);
    expect(store.getState().doc.width).toBe(10);
    expect(store.getState().doc.height).toBe(6);
  });

  it('resizes by a handle, keeping a ratio', () => {
    const rect = { x: 0, y: 0, width: 10, height: 10 };
    expect(resizeCrop(rect, 2, { x: 20, y: 12 }, null)).toEqual({
      x: 0,
      y: 0,
      width: 20,
      height: 12,
    });
    expect(resizeCrop(rect, 2, { x: 20, y: 12 }, 1)).toEqual({ x: 0, y: 0, width: 20, height: 20 });
  });
});
