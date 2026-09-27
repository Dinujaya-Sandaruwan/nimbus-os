import { describe, expect, it } from 'vitest';

import { defaultAdjustment } from './adjustments';
import { changedRect } from './dirty';
import {
  createAdjustmentLayer,
  createDocument,
  createGroup,
  createPixelLayer,
  updateLayer,
  type Doc,
} from './document';
import { defaultEffect } from './effects';
import { createPixels } from './pixels';

function doc(): Doc {
  const base = createDocument(100, 100);
  const a = createPixelLayer('A', createPixels(10, 10), 5, 5);
  const b = createPixelLayer('B', createPixels(20, 20), 50, 50);
  return { ...base, layers: [a, createGroup('G', [b])] };
}

const idOf = (d: Doc, name: string): string =>
  [...d.layers, ...d.layers.flatMap((l) => (l.kind === 'group' ? l.children : []))].find(
    (l) => l.name === name,
  )?.id ?? '';

describe('changed areas', () => {
  it('is nothing for the same document or bookkeeping changes', () => {
    const d = doc();
    expect(changedRect(d, d)).toBeNull();
    expect(changedRect(d, { ...d, activeId: 'x', selection: null })).toBeNull();
    const renamed = {
      ...d,
      layers: updateLayer(d.layers, idOf(d, 'A'), (l) => ({ ...l, name: 'Z' })),
    };
    expect(changedRect(d, renamed)).toBeNull();
  });

  it('covers a moved layer before and after', () => {
    const d = doc();
    const moved = {
      ...d,
      layers: updateLayer(d.layers, idOf(d, 'B'), (l) =>
        l.kind === 'pixel' ? { ...l, x: 60 } : l,
      ),
    };
    expect(changedRect(d, moved)).toEqual({ x: 50, y: 50, width: 30, height: 20 });
  });

  it('includes the reach of layer styles', () => {
    const d = doc();
    const styled = {
      ...d,
      layers: updateLayer(d.layers, idOf(d, 'A'), (l) => ({
        ...l,
        effects: { stroke: { ...defaultEffect('stroke'), size: 3 } },
      })),
    };
    const rect = changedRect(d, styled);
    expect(rect?.x).toBeLessThan(5);
    expect(rect?.width).toBeGreaterThan(10);
  });

  it('repaints everything for adjustments and size changes', () => {
    const d = doc();
    const adjusted = {
      ...d,
      layers: [...d.layers, createAdjustmentLayer(defaultAdjustment('invert'), 'Invert')],
    };
    expect(changedRect(d, adjusted)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
    expect(changedRect(d, { ...d, width: 50 })).toEqual({ x: 0, y: 0, width: 50, height: 100 });
  });

  it('covers removed layers and reordering', () => {
    const d = doc();
    const removed = { ...d, layers: d.layers.slice(1) };
    expect(changedRect(d, removed)).toEqual({ x: 5, y: 5, width: 10, height: 10 });
    const reordered = { ...d, layers: [...d.layers].reverse() };
    expect(changedRect(d, reordered)).toEqual({ x: 5, y: 5, width: 65, height: 65 });
  });

  it('clips to the canvas', () => {
    const d = doc();
    const off = {
      ...d,
      layers: updateLayer(d.layers, idOf(d, 'A'), (l) =>
        l.kind === 'pixel' ? { ...l, x: -8 } : l,
      ),
    };
    expect(changedRect(d, off)).toEqual({ x: 0, y: 5, width: 15, height: 10 });
  });
});
