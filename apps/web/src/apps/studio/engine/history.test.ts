import { describe, expect, it } from 'vitest';

import { createDocument, createPixelLayer, type Doc } from './document';
import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  currentDoc,
  historyBytes,
  jumpTo,
  record,
  redo,
  replaceCurrent,
  undo,
} from './history';
import { createPixels } from './pixels';

/** A document with one more 10×10 layer than `doc`. */
function withLayer(doc: Doc): Doc {
  return { ...doc, layers: [...doc.layers, createPixelLayer('x', createPixels(10, 10))] };
}

describe('history', () => {
  it('undoes and redoes steps', () => {
    const start = createDocument(10, 10);
    let history = createHistory(start);
    expect(canUndo(history)).toBe(false);
    const next = withLayer(start);
    history = record(history, 'New Layer', next);
    expect(currentDoc(history)).toBe(next);
    history = undo(history);
    expect(currentDoc(history)).toBe(start);
    expect(canRedo(history)).toBe(true);
    history = redo(history);
    expect(currentDoc(history)).toBe(next);
    expect(redo(history)).toBe(history);
  });

  it('drops the redo steps when a new step is recorded', () => {
    const start = createDocument(10, 10);
    let history = record(createHistory(start), 'A', withLayer(start));
    history = record(undo(history), 'B', withLayer(start));
    expect(history.entries.map((e) => e.label)).toEqual(['Open', 'B']);
  });

  it('counts shared buffers once', () => {
    const start = createDocument(10, 10);
    const next = withLayer(start);
    expect(historyBytes([{ label: 'a', doc: start }])).toBe(400);
    expect(
      historyBytes([
        { label: 'a', doc: start },
        { label: 'b', doc: next },
      ]),
    ).toBe(800);
  });

  it('forgets the oldest steps beyond the limits', () => {
    let doc = createDocument(10, 10);
    let history = createHistory(doc);
    for (let i = 0; i < 5; i++) {
      doc = withLayer(doc);
      history = record(history, `Step ${i}`, doc, { maxEntries: 3, maxBytes: Infinity });
    }
    expect(history.entries.map((e) => e.label)).toEqual(['Step 2', 'Step 3', 'Step 4']);
    expect(history.index).toBe(2);
    // States that each hold their own 400-byte layer: 1200 bytes keep three.
    const fresh = (): Doc => ({ ...doc, layers: [createPixelLayer('y', createPixels(10, 10))] });
    for (let i = 0; i < 5; i++) {
      history = record(history, `Paint ${i}`, fresh(), { maxEntries: 50, maxBytes: 1200 });
    }
    expect(history.entries.map((e) => e.label)).toEqual(['Paint 2', 'Paint 3', 'Paint 4']);
  });

  it('amends a step that continues, and records one that does not', () => {
    const start = createDocument(10, 10);
    let history = record(createHistory(start), 'Opacity', withLayer(start));
    const again = withLayer(start);
    history = amend(history, 'Opacity', again);
    expect(history.entries).toHaveLength(2);
    expect(currentDoc(history)).toBe(again);
    history = amend(history, 'Blend Mode', withLayer(start));
    expect(history.entries).toHaveLength(3);
  });

  it('replaces the current document without a step, and jumps', () => {
    const start = createDocument(10, 10);
    let history = record(createHistory(start), 'A', withLayer(start));
    const selected = { ...currentDoc(history), activeId: null };
    history = replaceCurrent(history, selected);
    expect(history.entries).toHaveLength(2);
    expect(currentDoc(history)).toBe(selected);
    expect(currentDoc(jumpTo(history, -5))).toBe(start);
  });
});
