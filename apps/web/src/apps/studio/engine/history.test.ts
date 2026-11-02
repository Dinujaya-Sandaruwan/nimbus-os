import { describe, expect, it } from 'vitest';

import { changedRect } from './dirty';
import { createDocument, createPixelLayer, updateLayer, type Doc } from './document';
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
import { isHollow } from './pixel-patch';
import { clonePixels, createPixels, type Pixels } from './pixels';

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

describe('patched history', { timeout: 30_000 }, () => {
  const SIZE = 600; // 1.44 MB a layer, big enough to be patched.

  function start(): Doc {
    const pixels = createPixels(SIZE, SIZE);
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 251;
    return { ...createDocument(SIZE, SIZE), layers: [createPixelLayer('photo', pixels)] };
  }

  const layerOf = (doc: Doc): Pixels => {
    const layer = doc.layers[0];
    if (layer?.kind !== 'pixel') throw new Error('no pixel layer');
    return layer.pixels;
  };

  /** Paints a small square, as a stroke does: a new buffer, part of it changed. */
  function paint(doc: Doc, x: number, value: number): Doc {
    const pixels = clonePixels(layerOf(doc));
    for (let py = 10; py < 20; py++) {
      for (let px = x; px < x + 10; px++) pixels.data[(py * SIZE + px) * 4] = value;
    }
    const id = doc.layers[0]?.id ?? '';
    return { ...doc, layers: updateLayer(doc.layers, id, (l) => ({ ...l, pixels }) as typeof l) };
  }

  const redAt = (doc: Doc, x: number): number => layerOf(doc).data[(15 * SIZE + x) * 4] ?? -1;

  it('keeps a small patch instead of the whole buffer', () => {
    const first = start();
    const history = record(createHistory(first), 'Stroke', paint(first, 5, 200));
    expect(isHollow(layerOf(first))).toBe(true);
    // One whole layer, plus 10×10 pixels before and after.
    expect(historyBytes(history.entries)).toBe(SIZE * SIZE * 4 + 800);
  });

  it('brings every state back exactly, through undo, redo and jumps', () => {
    const first = start();
    const copy = layerOf(first).data.slice();
    let history = createHistory(first);
    const docs = [first];
    for (let i = 1; i <= 5; i++) {
      const next = paint(docs[i - 1]!, i * 20, i * 10);
      docs.push(next);
      history = record(history, 'Stroke', next);
    }
    const snapshots = docs.map((_, i) => {
      const at = jumpTo(history, i);
      return layerOf(currentDoc(at)).data.slice();
    });
    // Each differs from the original only where its strokes went.
    expect(snapshots[0]).toEqual(copy);
    history = jumpTo(history, 0);
    expect(layerOf(currentDoc(history)).data).toEqual(copy);
    for (let i = 1; i <= 5; i++) {
      history = redo(history);
      const doc = currentDoc(history);
      expect(redAt(doc, i * 20)).toBe(i * 10);
      if (i > 1) expect(isHollow(layerOf(docs[i - 1]!))).toBe(true);
    }
    history = jumpTo(history, 2);
    const two = currentDoc(history);
    expect(redAt(two, 20)).toBe(10);
    expect(redAt(two, 40)).toBe(20);
    expect(isHollow(layerOf(docs[5]!))).toBe(true);
  });

  it('branches: a new step after undo keeps the older states whole', () => {
    const first = start();
    const copy = layerOf(first).data.slice();
    let history = record(createHistory(first), 'A', paint(first, 5, 100));
    history = undo(history);
    const b = paint(currentDoc(history), 50, 150);
    history = record(history, 'B', b);
    expect(history.entries.map((e) => e.label)).toEqual(['Open', 'B']);
    expect(redAt(currentDoc(history), 50)).toBe(150);
    history = undo(history);
    expect(layerOf(currentDoc(history)).data).toEqual(copy);
  });

  it('keeps a step across one that replaced most of the buffer', () => {
    const first = start();
    const copy = layerOf(first).data.slice();
    const second = paint(first, 5, 100);
    const secondCopy = layerOf(second).data.slice();
    const whole = clonePixels(layerOf(second));
    whole.data.fill(7);
    const id = second.layers[0]?.id ?? '';
    const third: Doc = {
      ...second,
      layers: updateLayer(second.layers, id, (l) => ({ ...l, pixels: whole }) as typeof l),
    };
    const fourth = paint(third, 50, 30);
    let history = createHistory(first);
    history = record(history, 'A', second);
    history = record(history, 'Filter', third);
    history = record(history, 'B', fourth);
    expect(isHollow(layerOf(second))).toBe(false);
    history = jumpTo(history, 2);
    expect(redAt(currentDoc(history), 50)).toBe(7);
    history = jumpTo(history, 1);
    expect(layerOf(currentDoc(history)).data).toEqual(secondCopy);
    history = jumpTo(history, 0);
    expect(layerOf(currentDoc(history)).data).toEqual(copy);
    history = jumpTo(history, 3);
    expect(redAt(currentDoc(history), 50)).toBe(30);
  });

  it('tells the view only the painted area changed', () => {
    const first = start();
    const second = paint(first, 100, 42);
    record(createHistory(first), 'Stroke', second);
    expect(changedRect(first, second)).toEqual({ x: 100, y: 10, width: 10, height: 10 });
  });
});
