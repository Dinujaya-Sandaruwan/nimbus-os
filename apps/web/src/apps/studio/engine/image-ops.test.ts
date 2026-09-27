import { describe, expect, it } from 'vitest';

import { renderDocument } from './composite';
import {
  createDocument,
  createPixelLayer,
  createShapeLayer,
  type Doc,
  type PixelLayer,
} from './document';
import { rectMask } from './mask';
import { createPixels, fillPixels, type Pixels } from './pixels';
import {
  anchorOffset,
  cropImage,
  flipImage,
  resizeCanvas,
  resizeImage,
  revealAll,
  rotateImage,
  rotateImageBy,
  trimBounds,
  trimImage,
} from './image-ops';
import { defaultShape, renderShape } from './shapes';

const at = (p: Pixels, x: number, y: number): number[] =>
  Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));

const RED = [255, 0, 0, 255];
const WHITE = [255, 255, 255, 255];

/** 8×4 white document with a red 2×2 square at (0, 0). */
function sample(): Doc {
  const doc = createDocument(8, 4, { background: { r: 255, g: 255, b: 255 } });
  const square = createPixelLayer('Square', fillPixels(createPixels(2, 2), 255, 0, 0));
  return { ...doc, layers: [...doc.layers, square] };
}

describe('image size', () => {
  it('scales every layer and the selection', () => {
    const doc = { ...sample(), selection: rectMask(8, 4, { x: 0, y: 0, width: 4, height: 4 }) };
    const big = resizeImage(doc, 16, 8, 'nearest');
    expect([big.width, big.height]).toEqual([16, 8]);
    const square = big.layers[1] as PixelLayer;
    expect([square.pixels.width, square.pixels.height]).toEqual([4, 4]);
    const flat = renderDocument(big);
    expect(at(flat, 3, 3)).toEqual(RED);
    expect(at(flat, 4, 4)).toEqual(WHITE);
    expect(big.selection?.width).toBe(16);
    expect(big.selection?.data[7 * 16 + 7]).toBe(255);
    expect(big.selection?.data[7 * 16 + 8]).toBe(0);
  });

  it('scales shape boxes', () => {
    const spec = defaultShape('rectangle', { x: 2, y: 1, width: 4, height: 2 });
    const drawn = renderShape(spec);
    const shape = createShapeLayer(spec, drawn.pixels, drawn.x, drawn.y);
    const doc = { ...createDocument(8, 4), layers: [shape] };
    const half = resizeImage(doc, 4, 2);
    const scaled = half.layers[0];
    expect(scaled?.kind === 'shape' && scaled.shape.box).toEqual({
      x: 1,
      y: 0.5,
      width: 2,
      height: 1,
    });
  });
});

describe('canvas size', () => {
  it('anchors the old canvas', () => {
    const from = { width: 4, height: 4 };
    const to = { width: 10, height: 8 };
    expect(anchorOffset('top-left', from, to)).toEqual({ x: 0, y: 0 });
    expect(anchorOffset('center', from, to)).toEqual({ x: 3, y: 2 });
    expect(anchorOffset('bottom-right', from, to)).toEqual({ x: 6, y: 4 });
  });

  it('grows around the image and fills the background', () => {
    const grown = resizeCanvas(sample(), 12, 8, 'center', { r: 0, g: 0, b: 255 });
    const flat = renderDocument(grown);
    expect(at(flat, 0, 0)).toEqual([0, 0, 255, 255]);
    expect(at(flat, 2, 2)).toEqual(RED);
    expect(at(flat, 5, 5)).toEqual(WHITE);
  });

  it('leaves new areas transparent without a fill', () => {
    const grown = resizeCanvas(sample(), 10, 4, 'right');
    expect(at(renderDocument(grown), 0, 0)[3]).toBe(0);
  });
});

describe('crop and trim', () => {
  it('crops layers down to the rectangle', () => {
    const cropped = cropImage(sample(), { x: 1, y: 1, width: 3, height: 2 });
    expect([cropped.width, cropped.height]).toEqual([3, 2]);
    const square = cropped.layers[1] as PixelLayer;
    expect([square.pixels.width, square.pixels.height, square.x]).toEqual([3, 2, 0]);
    const flat = renderDocument(cropped);
    expect(at(flat, 0, 0)).toEqual(RED);
    expect(at(flat, 1, 0)).toEqual(WHITE);
  });

  it('can keep cropped pixels for later', () => {
    const cropped = cropImage(sample(), { x: 1, y: 1, width: 3, height: 2 }, false);
    const square = cropped.layers[1] as PixelLayer;
    expect([square.pixels.width, square.x, square.y]).toEqual([2, -1, -1]);
  });

  it('trims transparency and matching colour', () => {
    const doc = createDocument(8, 4);
    const layer = createPixelLayer('Dot', fillPixels(createPixels(2, 1), 9, 9, 9), 3, 2);
    const withDot = { ...doc, layers: [layer] };
    expect(trimBounds(withDot, 'transparent')).toEqual({ x: 3, y: 2, width: 2, height: 1 });
    // The top-left corner is red, so everything white differs from it.
    expect(trimBounds(sample(), 'top-left')).toEqual({ x: 0, y: 0, width: 8, height: 4 });
    expect(trimBounds(sample(), 'bottom-right')).toEqual({ x: 0, y: 0, width: 2, height: 2 });
    expect(trimImage(withDot, 'transparent').width).toBe(2);
  });

  it('reveals pixels hanging off the canvas', () => {
    const doc = createDocument(4, 4);
    const layer = createPixelLayer('Wide', createPixels(6, 2), -1, 0);
    const shown = revealAll({ ...doc, layers: [layer] });
    expect([shown.width, shown.height]).toEqual([6, 4]);
    expect((shown.layers[0] as PixelLayer).x).toBe(0);
  });
});

describe('turning and flipping', () => {
  it('turns a quarter clockwise', () => {
    const turned = rotateImage(sample(), 1);
    expect([turned.width, turned.height]).toEqual([4, 8]);
    const flat = renderDocument(turned);
    expect(at(flat, 3, 0)).toEqual(RED);
    expect(at(flat, 2, 1)).toEqual(RED);
    expect(at(flat, 0, 0)).toEqual(WHITE);
    expect(at(renderDocument(rotateImage(turned, 3)), 0, 0)).toEqual(RED);
  });

  it('turns a half and keeps guides', () => {
    const doc = {
      ...sample(),
      guides: [{ id: 'g', orientation: 'vertical' as const, position: 2 }],
    };
    const turned = rotateImage(doc, 2);
    expect(at(renderDocument(turned), 7, 3)).toEqual(RED);
    expect(turned.guides[0]?.position).toBe(6);
  });

  it('flips both ways', () => {
    expect(at(renderDocument(flipImage(sample(), true)), 7, 0)).toEqual(RED);
    expect(at(renderDocument(flipImage(sample(), false)), 0, 3)).toEqual(RED);
  });

  it('turns by any angle, growing to fit', () => {
    const doc = createDocument(10, 10, { background: { r: 0, g: 200, b: 0 } });
    const turned = rotateImageBy(doc, 45);
    expect(turned.width).toBeGreaterThanOrEqual(14);
    expect(turned.width).toBeLessThanOrEqual(16);
    const flat = renderDocument(turned);
    const middle = Math.floor(turned.width / 2);
    expect(at(flat, middle, middle)).toEqual([0, 200, 0, 255]);
    expect(at(flat, 0, 0)[3]).toBe(0);
  });
});
