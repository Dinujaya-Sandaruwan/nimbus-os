import { describe, expect, it } from 'vitest';

import { createDocument, createPixelLayer } from '../engine/document';
import { createPixels } from '../engine/pixels';
import { createStudioStore, isDirty } from './store';

describe('the studio store', () => {
  it('records, undoes and redoes steps', () => {
    const doc = createDocument(10, 10);
    const store = createStudioStore(doc, null, 'Untitled');
    expect(isDirty(store.getState())).toBe(false);
    const layer = createPixelLayer('Layer 1', createPixels(1, 1));
    const next = { ...doc, layers: [...doc.layers, layer] };
    store.getState().commit('New Layer', next);
    expect(store.getState().doc).toBe(next);
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(store.getState().doc).toBe(doc);
    expect(isDirty(store.getState())).toBe(false);
    store.getState().redo();
    expect(store.getState().history.entries.map((e) => e.label)).toEqual(['Open', 'New Layer']);
  });

  it('continues a step when amending', () => {
    const doc = createDocument(10, 10);
    const store = createStudioStore(doc, null, 'Untitled');
    const a = { ...doc, resolution: 1 };
    const b = { ...doc, resolution: 2 };
    store.getState().commit('Opacity', a, { amend: true });
    store.getState().commit('Opacity', b, { amend: true });
    expect(store.getState().history.entries).toHaveLength(2);
    expect(store.getState().doc).toBe(b);
  });

  it('marks drawn documents and bumps previews', () => {
    const doc = createDocument(10, 10);
    const store = createStudioStore(doc, '/a.png', 'a.png');
    const next = { ...doc };
    const seq = store.getState().preview.seq;
    store.getState().commit('Brush', next, { drawn: true });
    expect(store.getState().drawn).toBe(next);
    expect(store.getState().preview.seq).toBeGreaterThan(seq);
    store.getState().setSettings('brush', { size: 99 });
    expect(store.getState().settings.brush.size).toBe(99);
    expect(store.getState().settings.brush.hardness).toBe(0.8);
  });
});
