import { describe, expect, it } from 'vitest';

import { defaultAdjustment } from './adjustments';
import { renderDocument, renderLayer } from './composite';
import {
  createAdjustmentLayer,
  createDocument,
  createFillLayer,
  createGroup,
  createPixelLayer,
  type Doc,
  type Layer,
  type LayerMask,
} from './document';
import { defaultEffect } from './effects';
import { createMask } from './mask';
import { createPixels, fillPixels } from './pixels';

const SIZE = 8;

function solid(
  r: number,
  g: number,
  b: number,
  a = 255,
  size = SIZE,
): ReturnType<typeof createPixels> {
  return fillPixels(createPixels(size, size), r, g, b, a);
}

function doc(layers: Layer[]): Doc {
  return { ...createDocument(SIZE, SIZE), layers };
}

function at(pixels: ReturnType<typeof createPixels>, x: number, y: number): number[] {
  const i = (y * pixels.width + x) * 4;
  return Array.from(pixels.data.slice(i, i + 4));
}

const white = (): Layer => createPixelLayer('white', solid(255, 255, 255));

describe('compositing', () => {
  it('stacks layers bottom to top at their offsets', () => {
    const red = createPixelLayer('red', solid(255, 0, 0, 255, 2), 3, 4);
    const out = renderDocument(doc([white(), red]));
    expect(at(out, 3, 4)).toEqual([255, 0, 0, 255]);
    expect(at(out, 5, 4)).toEqual([255, 255, 255, 255]);
  });

  it('is transparent where nothing is', () => {
    expect(at(renderDocument(doc([])), 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('renders just a part of the document', () => {
    const red = createPixelLayer('red', solid(255, 0, 0, 255, 2), 3, 4);
    const out = renderDocument(doc([white(), red]), { rect: { x: 2, y: 3, width: 3, height: 3 } });
    expect(out.width).toBe(3);
    expect(at(out, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(at(out, 0, 0)).toEqual([255, 255, 255, 255]);
  });

  it('skips hidden layers and applies opacity and blend modes', () => {
    const grey = {
      ...createPixelLayer('grey', solid(128, 128, 128)),
      blendMode: 'multiply' as const,
    };
    const faded = { ...createPixelLayer('black', solid(0, 0, 0)), opacity: 0.5 };
    const hidden = { ...createPixelLayer('red', solid(255, 0, 0)), visible: false };
    expect(at(renderDocument(doc([white(), grey])), 0, 0)).toEqual([128, 128, 128, 255]);
    expect(at(renderDocument(doc([white(), faded, hidden])), 0, 0)).toEqual([128, 128, 128, 255]);
    const layer = hidden;
    expect(
      at(renderDocument(doc([white(), layer]), { hidden: new Set([layer.id]) }), 0, 0),
    ).toEqual([255, 255, 255, 255]);
  });

  it('shows painting in progress through an override', () => {
    const base = white();
    const out = renderDocument(doc([base]), {
      override: { id: base.id, pixels: solid(0, 0, 255, 255, 1), x: 2, y: 2 },
    });
    expect(at(out, 2, 2)).toEqual([0, 0, 255, 255]);
    expect(at(out, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('hides through layer masks, with density', () => {
    const data = createMask(SIZE, SIZE);
    data.data.fill(255, 0, SIZE * 4);
    const mask: LayerMask = {
      mask: data,
      x: 0,
      y: 0,
      outside: 0,
      enabled: true,
      linked: true,
      density: 1,
      feather: 0,
    };
    const red = { ...createPixelLayer('red', solid(255, 0, 0)), mask };
    const out = renderDocument(doc([white(), red]));
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 0, 6)).toEqual([255, 255, 255, 255]);
    const half = renderDocument(doc([white(), { ...red, mask: { ...mask, density: 0.5 } }]));
    expect(at(half, 0, 6)).toEqual([255, 127, 127, 255]);
    const off = renderDocument(doc([white(), { ...red, mask: { ...mask, enabled: false } }]));
    expect(at(off, 0, 6)).toEqual([255, 0, 0, 255]);
  });

  it('clips layers to the one below', () => {
    const base = createPixelLayer('base', solid(255, 255, 255, 255, 2), 2, 2);
    const blue = { ...createPixelLayer('blue', solid(0, 0, 255)), clipped: true };
    const out = renderDocument(doc([base, blue]));
    expect(at(out, 2, 2)).toEqual([0, 0, 255, 255]);
    expect(at(out, 0, 0)).toEqual([0, 0, 0, 0]);
    // Hiding the base hides what is clipped to it.
    expect(at(renderDocument(doc([{ ...base, visible: false }, blue])), 2, 2)).toEqual([
      0, 0, 0, 0,
    ]);
    // With nothing below, a clipped layer draws normally.
    expect(at(renderDocument(doc([blue])), 0, 0)).toEqual([0, 0, 255, 255]);
  });

  it('applies adjustment layers to everything below', () => {
    const invert = createAdjustmentLayer(defaultAdjustment('invert'), 'Invert');
    const red = createPixelLayer('red', solid(255, 0, 0));
    expect(at(renderDocument(doc([red, invert])), 0, 0)).toEqual([0, 255, 255, 255]);
    expect(at(renderDocument(doc([red, { ...invert, opacity: 0.5 }])), 0, 0)).toEqual([
      128, 128, 128, 255,
    ]);
  });

  it('keeps adjustments inside an isolated group, and not a pass-through one', () => {
    const invert = createAdjustmentLayer(defaultAdjustment('invert'), 'Invert');
    const inner = createPixelLayer('half', solid(0, 0, 0, 255, 4));
    const group = createGroup('group', [inner, invert]);
    const passThrough = renderDocument(doc([white(), group]));
    expect(at(passThrough, 0, 0)).toEqual([255, 255, 255, 255]);
    expect(at(passThrough, 6, 6)).toEqual([0, 0, 0, 255]);
    const isolated = renderDocument(doc([white(), { ...group, passThrough: false }]));
    expect(at(isolated, 0, 0)).toEqual([255, 255, 255, 255]);
    expect(at(isolated, 6, 6)).toEqual([255, 255, 255, 255]);
  });

  it('fades pass-through groups as a whole', () => {
    const group = {
      ...createGroup('group', [createPixelLayer('black', solid(0, 0, 0))]),
      opacity: 0.5,
    };
    expect(at(renderDocument(doc([white(), group])), 0, 0)).toEqual([128, 128, 128, 255]);
    expect(at(renderDocument(doc([white(), { ...group, visible: false }])), 0, 0)).toEqual([
      255, 255, 255, 255,
    ]);
  });

  it('fills the document with colour and gradient fill layers', () => {
    const color = createFillLayer({ type: 'color', color: { r: 10, g: 20, b: 30 } });
    expect(at(renderDocument(doc([color])), 5, 5)).toEqual([10, 20, 30, 255]);
    const gradient = createFillLayer({
      type: 'gradient',
      stops: [
        { offset: 0, color: { r: 0, g: 0, b: 0 }, alpha: 1 },
        { offset: 1, color: { r: 255, g: 255, b: 255 }, alpha: 1 },
      ],
      shape: 'linear',
      angle: 0,
      scale: 1,
      reverse: false,
    });
    const out = renderDocument(doc([gradient]));
    expect(at(out, 0, 0)[0]).toBeLessThan(at(out, 7, 0)[0] ?? 0);
  });

  it('draws styles under and over the layer, scaling only the fill', () => {
    const dot = createPixelLayer('dot', solid(255, 0, 0, 255, 2), 3, 3);
    const stroked = {
      ...dot,
      fillOpacity: 0,
      effects: { stroke: { ...defaultEffect('stroke'), size: 1, color: { r: 0, g: 0, b: 255 } } },
    };
    const out = renderDocument(doc([white(), stroked]));
    // The fill is gone but the stroke around it stays.
    expect(at(out, 3, 3)).toEqual([255, 255, 255, 255]);
    expect(at(out, 2, 3)).toEqual([0, 0, 255, 255]);
    // Rendering again uses the cached style and gives the same result.
    expect(Array.from(renderDocument(doc([white(), stroked])).data)).toEqual(Array.from(out.data));
  });

  it('renders a single layer on its own', () => {
    const red = { ...createPixelLayer('red', solid(255, 0, 0)), visible: false, clipped: true };
    expect(at(renderLayer(doc([white(), red]), red), 0, 0)).toEqual([255, 0, 0, 255]);
  });
});
