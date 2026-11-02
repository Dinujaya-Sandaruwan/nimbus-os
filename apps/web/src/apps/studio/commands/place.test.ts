import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { createPixels } from '../engine/pixels';
import { withPlaced } from './place';

describe('withPlaced', () => {
  const doc = createDocument(100, 60);

  it('centres a small picture at its own size, on a new active layer', () => {
    const next = withPlaced(doc, createPixels(20, 10), 'Logo');
    const layer = next.layers[next.layers.length - 1];
    expect(next.layers).toHaveLength(2);
    expect(next.activeId).toBe(layer?.id);
    expect(layer?.name).toBe('Logo');
    if (layer?.kind !== 'pixel') throw new Error('not pixels');
    expect([layer.x, layer.y, layer.pixels.width, layer.pixels.height]).toEqual([40, 25, 20, 10]);
  });

  it('shrinks a big picture to fit, keeping its shape', () => {
    const next = withPlaced(doc, createPixels(400, 400), 'Photo');
    const layer = next.layers[next.layers.length - 1];
    if (layer?.kind !== 'pixel') throw new Error('not pixels');
    expect([layer.pixels.width, layer.pixels.height]).toEqual([60, 60]);
    expect([layer.x, layer.y]).toEqual([20, 0]);
  });
});
