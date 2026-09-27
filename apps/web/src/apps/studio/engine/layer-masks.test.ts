import { describe, expect, it } from 'vitest';

import { createDocument, findLayer, type PixelLayer } from './document';
import { addLayerMask, applyLayerMask, maskSelection } from './layer-masks';
import { rectMask } from './mask';

describe('layer masks', () => {
  it('reveals the selection and hides the rest', () => {
    const doc = createDocument(10, 10);
    const selected = { ...doc, selection: rectMask(10, 10, { x: 0, y: 0, width: 5, height: 10 }) };
    const masked = addLayerMask(selected, doc.activeId ?? '', 'reveal-selection');
    const layer = findLayer(masked.layers, doc.activeId);
    expect(masked.selection).toBeNull();
    expect(layer?.mask?.mask.data[0]).toBe(255);
    expect(layer?.mask?.mask.data[7]).toBe(0);
  });

  it('bakes the mask into the pixels when applied', () => {
    const doc = createDocument(10, 10);
    const id = doc.activeId ?? '';
    const selected = { ...doc, selection: rectMask(10, 10, { x: 0, y: 0, width: 5, height: 10 }) };
    const applied = applyLayerMask(addLayerMask(selected, id, 'hide-selection'), id);
    const layer = findLayer(applied.layers, id) as PixelLayer;
    expect(layer.mask).toBeNull();
    expect(layer.pixels.data[3]).toBe(0);
    expect(layer.pixels.data[7 * 4 + 3]).toBe(255);
  });

  it('turns a mask into a selection', () => {
    const doc = createDocument(4, 4);
    const id = doc.activeId ?? '';
    const masked = addLayerMask(doc, id, 'hide-all');
    const mask = findLayer(masked.layers, id)?.mask;
    expect(mask && maskSelection(masked, mask).data.every((v) => v === 0)).toBe(true);
  });
});
