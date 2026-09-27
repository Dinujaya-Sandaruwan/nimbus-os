import { describe, expect, it } from 'vitest';

import { createDocument, findLayer, type ShapeLayer } from '../engine/document';
import { createStudioStore } from '../state/store';
import { shapeFromSettings, shapeTool } from './shape';
import type { ToolApi, ToolPointer } from './types';

function setup() {
  const store = createStudioStore(createDocument(40, 30), null, 'Untitled');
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

function drag(api: ToolApi, from: ToolPointer, to: ToolPointer) {
  const session = shapeTool.down(api, from);
  session?.move?.(to);
  session?.up?.(to);
}

describe('shape tool', () => {
  it('adds a shape layer above the active one and selects it', () => {
    const { store, api } = setup();
    const before = store.getState().doc.layers.length;
    drag(api, at(5, 5), at(25, 15));
    const { doc, history } = store.getState();
    expect(doc.layers).toHaveLength(before + 1);
    const layer = findLayer(doc.layers, doc.activeId) as ShapeLayer;
    expect(layer.kind).toBe('shape');
    expect(layer.shape.box).toEqual({ x: 5, y: 5, width: 20, height: 10 });
    expect(history.entries.at(-1)?.label).toBe('Rectangle Tool');
  });

  it('keeps shapes square with Shift', () => {
    const { store, api } = setup();
    drag(api, at(0, 0), at(20, 8, { shift: true }));
    const { doc } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as ShapeLayer;
    expect(layer.shape.box.width).toBe(layer.shape.box.height);
  });

  it('does nothing on a click', () => {
    const { store, api } = setup();
    const session = shapeTool.down(api, at(5, 5));
    session?.up?.(at(5, 5));
    expect(store.getState().history.entries).toHaveLength(1);
    expect(store.getState().preview.doc).toBeNull();
  });

  it('strokes with the background when filling and stroking', () => {
    const { store } = setup();
    const state = store.getState();
    state.setSettings('shape', { fill: true, stroke: true });
    const spec = shapeFromSettings(store.getState(), { x: 0, y: 0, width: 4, height: 4 });
    expect(spec.fill).toEqual(state.foreground);
    expect(spec.stroke).toEqual(state.background);
  });

  it('draws lines with the foreground', () => {
    const { store, api } = setup();
    const state = store.getState();
    state.setSettings('shape', { type: 'line' });
    drag(api, at(2, 2), at(30, 3, { shift: true }));
    const { doc, history } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as ShapeLayer;
    expect(layer.shape.box.height).toBeCloseTo(0);
    expect(layer.shape.stroke).toEqual(state.foreground);
    expect(history.entries.at(-1)?.label).toBe('Line Tool');
  });
});
