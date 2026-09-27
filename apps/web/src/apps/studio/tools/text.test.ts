import { describe, expect, it, vi } from 'vitest';

import { createDocument, findLayer, type TextLayer } from '../engine/document';
import { createPixels, fillPixels } from '../engine/pixels';
import { createStudioStore } from '../state/store';
import { commitText, editingText, editText, textTool } from './text';
import type { ToolApi, ToolPointer } from './types';
import type * as TextIo from '../io/text';

// jsdom has no canvas to draw type with; a solid block stands in.
vi.mock('../io/text', async (importOriginal) => {
  const actual = await importOriginal<typeof TextIo>();
  return {
    ...actual,
    renderText: (spec: { x: number; y: number; text: string }) => ({
      pixels: fillPixels(createPixels(spec.text.length * 5, 10), 0, 0, 0),
      x: Math.floor(spec.x),
      y: Math.floor(spec.y),
    }),
  };
});

function setup() {
  const store = createStudioStore(createDocument(100, 60), null, 'Untitled');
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

function click(api: ToolApi, x: number, y: number) {
  const session = textTool.down(api, at(x, y));
  session?.up?.(at(x, y));
}

describe('type tool', () => {
  it('clicks point text in and commits a type layer', () => {
    const { store, api } = setup();
    click(api, 10, 30);
    const edit = editingText(store.getState());
    expect(edit?.layerId).toBeNull();
    expect(edit?.spec.boxWidth).toBeNull();
    // The click marks the baseline, so the top sits above it.
    expect(edit?.spec.y).toBeLessThan(30);
    editText(api, { text: 'Hello' });
    commitText(api);
    const { doc, history, interaction } = store.getState();
    const layer = findLayer(doc.layers, doc.activeId) as TextLayer;
    expect(interaction).toBeNull();
    expect(layer.kind).toBe('text');
    expect(layer.name).toBe('Hello');
    expect(history.entries.at(-1)?.label).toBe('Type Tool');
  });

  it('drags a paragraph box', () => {
    const { store, api } = setup();
    const session = textTool.down(api, at(10, 10));
    session?.move?.(at(60, 40));
    session?.up?.(at(60, 40));
    expect(editingText(store.getState())?.spec.boxWidth).toBe(50);
  });

  it('adds nothing when no text was typed', () => {
    const { store, api } = setup();
    click(api, 10, 30);
    commitText(api);
    expect(store.getState().history.entries).toHaveLength(1);
  });

  it('edits a type layer it is clicked on, hiding it meanwhile', () => {
    const { store, api } = setup();
    click(api, 10, 30);
    editText(api, { text: 'One' });
    commitText(api);
    const id = store.getState().doc.activeId;
    const layer = findLayer(store.getState().doc.layers, id) as TextLayer;
    textTool.down(api, at(layer.x + 2, layer.y + 2));
    expect(editingText(store.getState())?.layerId).toBe(id);
    const hidden = findLayer(store.getState().preview.doc?.layers ?? [], id);
    expect(hidden?.visible).toBe(false);
    editText(api, { text: 'Two' });
    // Clicking away commits.
    textTool.down(api, at(90, 55));
    const { doc, history } = store.getState();
    expect((findLayer(doc.layers, id) as TextLayer).text.text).toBe('Two');
    expect(findLayer(doc.layers, id)?.name).toBe('Two');
    expect(history.entries.at(-1)?.label).toBe('Edit Type Layer');
  });

  it('deletes a type layer whose text is cleared', () => {
    const { store, api } = setup();
    click(api, 10, 30);
    editText(api, { text: 'Gone' });
    commitText(api);
    const { doc } = store.getState();
    const layers = doc.layers.length;
    const layer = findLayer(doc.layers, doc.activeId) as TextLayer;
    textTool.down(api, at(layer.x + 1, layer.y + 1));
    editText(api, { text: '' });
    commitText(api);
    expect(store.getState().doc.layers).toHaveLength(layers - 1);
  });
});
