import { describe, expect, it } from 'vitest';

import { copyPixels, pasteClip } from './clipboard';
import { createDocument, createPixelLayer, findLayer, type PixelLayer } from './document';
import { rectMask } from './mask';
import { createPixels, fillPixels } from './pixels';

function docWithDot() {
  const doc = createDocument(10, 10, { background: null });
  const dot = createPixelLayer('Dot', fillPixels(createPixels(2, 2), 255, 0, 0), 3, 4);
  return { ...doc, layers: [dot], activeId: dot.id };
}

describe('copyPixels', () => {
  it('copies a layer cut to its pixels, with where they were', () => {
    const doc = docWithDot();
    const clip = copyPixels(doc, doc.layers[0] ?? null);
    expect(clip && { w: clip.pixels.width, h: clip.pixels.height, x: clip.x, y: clip.y }).toEqual({
      w: 2,
      h: 2,
      x: 3,
      y: 4,
    });
  });

  it('copies only inside the selection', () => {
    const doc = {
      ...docWithDot(),
      selection: rectMask(10, 10, { x: 4, y: 4, width: 5, height: 5 }),
    };
    const clip = copyPixels(doc, doc.layers[0] ?? null);
    expect(clip && [clip.pixels.width, clip.pixels.height, clip.x, clip.y]).toEqual([1, 2, 4, 4]);
  });

  it('returns null when nothing is selected there', () => {
    const doc = {
      ...docWithDot(),
      selection: rectMask(10, 10, { x: 8, y: 8, width: 2, height: 2 }),
    };
    expect(copyPixels(doc, doc.layers[0] ?? null)).toBeNull();
  });
});

describe('pasteClip', () => {
  const clip = { pixels: fillPixels(createPixels(2, 2), 0, 0, 255), x: 1, y: 1 };

  it('pastes where it came from', () => {
    const doc = pasteClip(docWithDot(), clip, false);
    const layer = findLayer(doc.layers, doc.activeId) as PixelLayer;
    expect([layer.x, layer.y, layer.name]).toEqual([1, 1, 'Layer 1']);
  });

  it('centres on the selection unless pasting in place', () => {
    const selected = {
      ...docWithDot(),
      selection: rectMask(10, 10, { x: 6, y: 6, width: 4, height: 4 }),
    };
    const centred = pasteClip(selected, clip, false);
    const layer = findLayer(centred.layers, centred.activeId) as PixelLayer;
    expect([layer.x, layer.y]).toEqual([7, 7]);
    const kept = pasteClip(selected, clip, true);
    const same = findLayer(kept.layers, kept.activeId) as PixelLayer;
    expect([same.x, same.y]).toEqual([1, 1]);
  });
});
