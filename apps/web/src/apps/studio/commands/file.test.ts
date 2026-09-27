import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { createStudioStore } from '../state/store';
import { newDocument, readNewDocumentSpec } from './file';

describe('readNewDocumentSpec', () => {
  it('reads a spec passed to a new window', () => {
    expect(
      readNewDocumentSpec({
        name: ' Poster ',
        width: 300,
        height: 200,
        resolution: 150,
        background: { r: 0, g: 10, b: 20 },
      }),
    ).toEqual({
      name: 'Poster',
      width: 300,
      height: 200,
      resolution: 150,
      background: { r: 0, g: 10, b: 20 },
    });
  });

  it('turns down sizes it can’t make', () => {
    expect(readNewDocumentSpec({ width: 0, height: 10 })).toBeNull();
    expect(readNewDocumentSpec({ width: 10.5, height: 10 })).toBeNull();
    expect(readNewDocumentSpec({ width: 10, height: 1e9 })).toBeNull();
    expect(readNewDocumentSpec('big')).toBeNull();
  });

  it('fills in what is missing', () => {
    expect(readNewDocumentSpec({ width: 4, height: 4 })).toEqual({
      name: 'Untitled',
      width: 4,
      height: 4,
      resolution: 72,
      background: null,
    });
  });
});

describe('newDocument', () => {
  it('starts the document in an untouched window', () => {
    const store = createStudioStore(createDocument(8, 8), null, 'Untitled');
    newDocument(
      { store, windowId: 'w' },
      { name: 'Card', width: 20, height: 10, resolution: 300, background: null },
    );
    const { doc, name } = store.getState();
    expect(name).toBe('Card');
    expect([doc.width, doc.height, doc.resolution]).toEqual([20, 10, 300]);
    expect(doc.layers[0]?.name).toBe('Layer 1');
  });
});
