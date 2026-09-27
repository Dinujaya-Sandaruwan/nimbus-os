import { describe, expect, it } from 'vitest';

import { renderDocument } from './composite';
import {
  createDocument,
  createFillLayer,
  createGroup,
  createPixelLayer,
  createShapeLayer,
  type Doc,
  type Layer,
} from './document';
import {
  flattenImage,
  layerVia,
  mergeDown,
  mergeGroup,
  mergeTarget,
  mergeVisible,
  rasterizeLayer,
  rasterizeStyle,
  stampVisible,
} from './layer-ops';
import { rectMask } from './mask';
import { createPixels, fillPixels, type Pixels } from './pixels';
import { defaultEffect } from './effects';
import { defaultShape, renderShape } from './shapes';

const at = (p: Pixels, x: number, y: number): number[] =>
  Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));

const solid = (w: number, h: number, r: number, g: number, b: number): Pixels =>
  fillPixels(createPixels(w, h), r, g, b);

function docWith(...layers: Layer[]): Doc {
  return { ...createDocument(6, 6), layers };
}

const same = (a: Doc, b: Doc): void => {
  expect(Array.from(renderDocument(b).data)).toEqual(Array.from(renderDocument(a).data));
};

describe('rasterising', () => {
  it('turns a shape into pixels that look the same', () => {
    const spec = defaultShape('ellipse', { x: 1, y: 1, width: 4, height: 4 });
    const drawn = renderShape(spec);
    const shape = createShapeLayer(spec, drawn.pixels, drawn.x, drawn.y);
    const doc = docWith(shape);
    const raster = rasterizeLayer(doc, shape.id);
    expect(raster.layers[0]?.kind).toBe('pixel');
    expect(raster.layers[0]?.id).toBe(shape.id);
    same(doc, raster);
  });

  it('draws a fill across the canvas', () => {
    const fill = createFillLayer({ type: 'color', color: { r: 1, g: 2, b: 3 } });
    const raster = rasterizeLayer(docWith({ ...fill, opacity: 0.5 }), fill.id);
    const layer = raster.layers[0];
    expect(layer?.kind === 'pixel' && [layer.pixels.width, layer.opacity]).toEqual([6, 0.5]);
  });

  it('bakes styles into pixels', () => {
    const layer = createPixelLayer('Dot', solid(2, 2, 255, 0, 0), 2, 2);
    const styled = {
      ...layer,
      effects: { stroke: { ...defaultEffect('stroke'), size: 1 } },
    } as Layer;
    const doc = docWith(styled);
    const baked = rasterizeStyle(doc, layer.id);
    const result = baked.layers[0];
    expect(result?.kind === 'pixel' && result.pixels.width).toBe(4);
    expect(result?.effects).toEqual({});
    same(doc, baked);
  });
});

describe('merging', () => {
  it('merges down and keeps the lower layer', () => {
    const lower = createPixelLayer('Lower', solid(6, 6, 255, 0, 0));
    const upper = { ...createPixelLayer('Upper', solid(2, 2, 0, 0, 255), 1, 1), opacity: 0.5 };
    const doc = docWith(lower, upper);
    const merged = mergeDown(doc, upper.id);
    expect(merged.layers.map((l) => l.name)).toEqual(['Lower']);
    expect(merged.activeId).toBe(lower.id);
    same(doc, merged);
  });

  it('only merges into layers that hold pixels', () => {
    const group = createGroup('Group');
    const top = createPixelLayer('Top', solid(1, 1, 0, 0, 0));
    expect(mergeTarget(docWith(group, top), top.id)).toBeNull();
    expect(mergeTarget(docWith(top), top.id)).toBeNull();
  });

  it('merges a group into one layer', () => {
    const a = createPixelLayer('A', solid(3, 3, 255, 0, 0));
    const b = {
      ...createPixelLayer('B', solid(3, 3, 0, 255, 0), 2, 2),
      blendMode: 'multiply' as const,
    };
    const group = createGroup('Group', [a, b]);
    const doc = docWith(group);
    const merged = mergeGroup(doc, group.id);
    expect(merged.layers[0]?.kind).toBe('pixel');
    same(doc, merged);
  });

  it('merges visible layers and keeps hidden ones', () => {
    const a = createPixelLayer('A', solid(6, 6, 255, 255, 255));
    const hidden = { ...createPixelLayer('Hidden', solid(2, 2, 0, 0, 0)), visible: false };
    const c = createPixelLayer('C', solid(2, 2, 0, 0, 255), 4, 4);
    const doc = docWith(a, hidden, c);
    const merged = mergeVisible(doc);
    expect(merged.layers.map((l) => l.name)).toEqual(['A', 'Hidden']);
    same(doc, merged);
  });

  it('flattens onto white and stamps a merged copy', () => {
    const dot = createPixelLayer('Dot', solid(1, 1, 0, 0, 0), 2, 2);
    const flat = flattenImage(docWith(dot));
    expect(flat.layers).toHaveLength(1);
    const pixels = renderDocument(flat);
    expect(at(pixels, 0, 0)).toEqual([255, 255, 255, 255]);
    expect(at(pixels, 2, 2)).toEqual([0, 0, 0, 255]);
    const stamped = stampVisible(docWith(dot));
    expect(stamped.layers).toHaveLength(2);
    expect(
      stamped.layers[1]?.kind === 'pixel' && [stamped.layers[1].x, stamped.layers[1].y],
    ).toEqual([2, 2]);
  });
});

describe('layer via copy and cut', () => {
  const base = (): Doc => {
    const layer = createPixelLayer('Paint', solid(6, 6, 0, 128, 0));
    return {
      ...docWith(layer),
      activeId: layer.id,
      selection: rectMask(6, 6, { x: 0, y: 0, width: 2, height: 6 }),
    };
  };

  it('copies the selection onto a new layer', () => {
    const doc = base();
    const id = doc.layers[0]?.id ?? '';
    const copied = layerVia(doc, id, false);
    expect(copied.layers).toHaveLength(2);
    const lifted = copied.layers[1];
    expect(lifted?.kind === 'pixel' && [lifted.pixels.width, lifted.pixels.height]).toEqual([2, 6]);
    expect(copied.activeId).toBe(lifted?.id);
    expect(copied.selection).toBeNull();
  });

  it('cuts it out of the original', () => {
    const doc = base();
    const id = doc.layers[0]?.id ?? '';
    const cut = layerVia(doc, id, true);
    const left = cut.layers[0];
    expect(left?.kind === 'pixel' && at(left.pixels, 0, 0)[3]).toBe(0);
    expect(left?.kind === 'pixel' && at(left.pixels, 3, 0)[3]).toBe(255);
    same(doc, cut);
  });
});
