import { describe, expect, it, vi } from 'vitest';

import { renderDocument } from '../engine/composite';
import { allLayers } from '../engine/document';
import { createPixels, fillPixels } from '../engine/pixels';
import { TEMPLATES } from './templates';

// Type needs a real canvas; here a block stands in for it.
vi.mock('../io/text', () => ({
  renderText: () => {
    const pixels = createPixels(4, 4);
    fillPixels(pixels, 1, 2, 3);
    return { pixels, x: 0, y: 0 };
  },
}));

describe('templates', () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('builds %s', (_, template) => {
    const doc = template.build(0.05);
    expect(doc.width).toBe(Math.round(template.width * 0.05));
    expect(doc.height).toBe(Math.round(template.height * 0.05));
    const layers = [...allLayers(doc.layers)];
    expect(layers[0]?.kind).toBe('fill');
    expect(layers.filter((l) => l.kind === 'text').length).toBeGreaterThan(0);
    expect(doc.layers.map((l) => l.id)).toContain(doc.activeId);
    // The background covers the whole picture.
    const { data } = renderDocument(doc);
    expect(data[data.length - 1]).toBe(255);
  });

  it('scales shapes with the document', () => {
    const template = TEMPLATES.find((t) => t.id === 'flyer');
    const full = template?.build(1).layers.find((l) => l.kind === 'shape');
    const small = template?.build(0.5).layers.find((l) => l.kind === 'shape');
    if (full?.kind !== 'shape' || small?.kind !== 'shape') throw new Error('no shape');
    expect(small.shape.box.width).toBe(full.shape.box.width / 2);
  });
});
