import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { maskAt } from '../engine/mask';
import { createStudioStore } from '../state/store';
import { dragRect, SELECT_TOOLS } from './select';
import type { ToolApi, ToolPointer } from './types';

function setup() {
  const store = createStudioStore(createDocument(20, 20), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  return { store, api };
}

const at = (x: number, y: number, keys: Partial<ToolPointer> = {}): ToolPointer => ({
  point: { x, y },
  screen: { x: x * 10, y: y * 10 },
  pressure: 1,
  shift: false,
  alt: false,
  mod: false,
  detail: 1,
  ...keys,
});

function drag(api: ToolApi, tool: keyof typeof SELECT_TOOLS, from: ToolPointer, to: ToolPointer) {
  const session = SELECT_TOOLS[tool].down(api, from);
  session?.move?.(to);
  session?.up?.(to);
}

describe('selection tools', () => {
  it('selects a rectangle and deselects on a click', () => {
    const { store, api } = setup();
    drag(api, 'marquee-rect', at(2, 2), at(6, 5));
    const selection = store.getState().doc.selection;
    expect(selection && maskAt(selection, 3, 3)).toBe(255);
    expect(selection && maskAt(selection, 7, 3)).toBe(0);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Rectangular Marquee');
    drag(api, 'marquee-rect', at(15, 15), at(15, 15));
    expect(store.getState().doc.selection).toBeNull();
  });

  it('adds with Shift and takes away with Alt', () => {
    const { store, api } = setup();
    drag(api, 'marquee-rect', at(0, 0), at(10, 10));
    drag(api, 'marquee-rect', at(12, 12, { shift: true }), at(16, 16, { shift: true }));
    drag(api, 'marquee-rect', at(0, 0, { alt: true }), at(5, 5, { alt: true }));
    const selection = store.getState().doc.selection;
    expect(selection && maskAt(selection, 13, 13)).toBe(255);
    expect(selection && maskAt(selection, 2, 2)).toBe(0);
    expect(selection && maskAt(selection, 8, 8)).toBe(255);
  });

  it('moves the outline when dragging inside it', () => {
    const { store, api } = setup();
    drag(api, 'marquee-rect', at(0, 0), at(4, 4));
    drag(api, 'marquee-rect', at(2, 2), at(7, 2));
    const selection = store.getState().doc.selection;
    expect(selection && maskAt(selection, 1, 1)).toBe(0);
    expect(selection && maskAt(selection, 6, 1)).toBe(255);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Move Selection');
  });

  it('closes a polygon on a double-click', () => {
    const { store, api } = setup();
    const tool = SELECT_TOOLS['polygon-lasso'];
    tool.down(api, at(1, 1));
    tool.down(api, at(15, 1));
    tool.down(api, at(15, 15, { detail: 2 }));
    expect(store.getState().interaction).toBeNull();
    const selection = store.getState().doc.selection;
    expect(selection && maskAt(selection, 12, 4)).toBe(255);
    expect(selection && maskAt(selection, 3, 12)).toBe(0);
  });

  it('picks similar colours with the magic wand', () => {
    const { store, api } = setup();
    SELECT_TOOLS['magic-wand'].down(api, at(5, 5));
    const selection = store.getState().doc.selection;
    expect(selection && maskAt(selection, 19, 19)).toBe(255);
  });

  it('squares and centres the dragged box', () => {
    expect(dragRect(at(10, 10), at(14, 12), true, false)).toEqual({
      x: 10,
      y: 10,
      width: 4,
      height: 4,
    });
    expect(dragRect(at(10, 10), at(14, 12), false, true)).toEqual({
      x: 6,
      y: 8,
      width: 8,
      height: 4,
    });
  });
});
