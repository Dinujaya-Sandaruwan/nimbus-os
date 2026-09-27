import { describe, expect, it } from 'vitest';

import { createDocument, createPixelLayer, findLayer, type PixelLayer } from './document';
import { createMask, maskAt, rectMask } from './mask';
import { createPixels, fillPixels } from './pixels';
import { rectToQuad, translateQuad } from './quad';
import { finishTransform, FLOATING_ID, layerContent, liftSelection } from './transform-layer';

function setup() {
  const doc = createDocument(20, 20);
  const layer = createPixelLayer('Layer 1', fillPixels(createPixels(8, 8), 255, 0, 0), 2, 2);
  return { doc: { ...doc, layers: [...doc.layers, layer], activeId: layer.id }, layer };
}

const alphaAt = (layer: PixelLayer, x: number, y: number) =>
  x < layer.x ||
  y < layer.y ||
  x >= layer.x + layer.pixels.width ||
  y >= layer.y + layer.pixels.height
    ? 0
    : (layer.pixels.data[((y - layer.y) * layer.pixels.width + (x - layer.x)) * 4 + 3] ?? 0);

describe('transforming layers', () => {
  it('moves a whole layer', () => {
    const { doc, layer } = setup();
    const content = layerContent(layer);
    expect(content?.rect).toEqual({ x: 2, y: 2, width: 8, height: 8 });
    if (!content) return;
    const next = finishTransform(
      {
        base: doc,
        layerId: layer.id,
        targetId: layer.id,
        source: content.source,
        sourceRect: content.rect,
        quad: translateQuad(rectToQuad(content.rect), 5, 0),
        floating: false,
        selection: null,
      },
      'bicubic',
    );
    const moved = findLayer(next.layers, layer.id) as PixelLayer;
    expect(moved.x).toBe(7);
    expect(moved.pixels).toBe(layer.pixels);
  });

  it('lifts the selection, moves it and puts it back', () => {
    const { doc, layer } = setup();
    const selection = rectMask(20, 20, { x: 2, y: 2, width: 4, height: 8 });
    const withSelection = { ...doc, selection };
    const lifted = liftSelection(withSelection, layer, false);
    expect(lifted?.rect).toEqual({ x: 2, y: 2, width: 4, height: 8 });
    expect(findLayer(lifted?.base.layers ?? [], FLOATING_ID)).not.toBeNull();
    if (!lifted) return;
    const next = finishTransform(
      {
        base: lifted.base,
        layerId: FLOATING_ID,
        targetId: layer.id,
        source: lifted.source,
        sourceRect: lifted.rect,
        quad: translateQuad(rectToQuad(lifted.rect), 10, 0),
        floating: true,
        selection,
      },
      'bicubic',
    );
    expect(findLayer(next.layers, FLOATING_ID)).toBeNull();
    const result = findLayer(next.layers, layer.id) as PixelLayer;
    expect(alphaAt(result, 3, 3)).toBe(0);
    expect(alphaAt(result, 8, 3)).toBe(255);
    expect(alphaAt(result, 13, 3)).toBe(255);
    expect(next.selection && maskAt(next.selection, 13, 3)).toBe(255);
    expect(next.selection && maskAt(next.selection, 3, 3)).toBe(0);
  });

  it('keeps the original when copying', () => {
    const { doc, layer } = setup();
    const selection = createMask(20, 20);
    selection.data.fill(255);
    const lifted = liftSelection({ ...doc, selection }, layer, true);
    const kept = findLayer(lifted?.base.layers ?? [], layer.id) as PixelLayer;
    expect(alphaAt(kept, 3, 3)).toBe(255);
  });
});
