import { describe, expect, it } from 'vitest';

import { createDocument, createPixelLayer } from './document';
import { createHistory, record } from './history';
import { rectMask } from './mask';
import { createPixels, fillPixels } from './pixels';
import { growSelection, lastSelection, transparencySelection } from './select-ops';

/** A 6×1 strip: dark, dark, light, dark, dark, dark. */
function strip() {
  const pixels = fillPixels(createPixels(6, 1), 10, 10, 10);
  pixels.data.set([240, 240, 240, 255], 8);
  return pixels;
}

describe('growSelection', () => {
  it('grows only through connected matching pixels', () => {
    const selection = rectMask(6, 1, { x: 0, y: 0, width: 1, height: 1 });
    const out = growSelection(strip(), selection, 20, true);
    expect(Array.from(out.data)).toEqual([255, 255, 0, 0, 0, 0]);
  });

  it('selects matching pixels anywhere for Similar', () => {
    const selection = rectMask(6, 1, { x: 0, y: 0, width: 1, height: 1 });
    const out = growSelection(strip(), selection, 20, false);
    expect(Array.from(out.data)).toEqual([255, 255, 0, 255, 255, 255]);
  });
});

describe('transparencySelection', () => {
  it('selects where the layer has pixels, at its offset', () => {
    const doc = createDocument(4, 4);
    const layer = {
      ...createPixelLayer('Dot', fillPixels(createPixels(1, 1), 0, 0, 0)),
      x: 2,
      y: 1,
    };
    const mask = transparencySelection(doc, layer);
    expect(mask.data[1 * 4 + 2]).toBe(255);
    expect(mask.data[0]).toBe(0);
  });
});

describe('lastSelection', () => {
  it('finds the selection before a deselect', () => {
    const doc = createDocument(4, 4);
    const selection = rectMask(4, 4, { x: 0, y: 0, width: 2, height: 2 });
    let history = createHistory(doc);
    history = record(history, 'Select', { ...doc, selection });
    history = record(history, 'Deselect', doc);
    expect(lastSelection(history, doc)).toBe(selection);
  });
});
