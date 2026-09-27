import { describe, expect, it } from 'vitest';

import {
  allLayers,
  ancestors,
  clippingBase,
  createDocument,
  createGroup,
  createPixelLayer,
  docBuffers,
  duplicateLayer,
  ensureCovers,
  findLayer,
  findPlace,
  insertAbove,
  isShown,
  moveLayer,
  nextLayerName,
  opaqueBounds,
  removeLayer,
  shiftLayer,
  trimLayer,
  updateLayer,
  type Layer,
} from './document';
import { createPixels, fillPixels } from './pixels';

const layer = (name: string): Layer => createPixelLayer(name, createPixels(2, 2));
const names = (layers: Layer[]): string[] => layers.map((l) => l.name);

/** a, group(b, c), d — bottom to top. */
function tree(): { layers: Layer[]; ids: Record<string, string> } {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(layer) as [Layer, Layer, Layer, Layer];
  const group = createGroup('group', [b, c]);
  return {
    layers: [a, group, d],
    ids: { a: a.id, b: b.id, c: c.id, d: d.id, group: group.id },
  };
}

describe('documents', () => {
  it('starts with a filled background, or a transparent layer', () => {
    const doc = createDocument(4, 3);
    expect(doc.layers).toHaveLength(1);
    const background = doc.layers[0];
    expect(background?.name).toBe('Background');
    expect(background?.kind === 'pixel' && Array.from(background.pixels.data.slice(0, 4))).toEqual([
      255, 255, 255, 255,
    ]);
    expect(doc.activeId).toBe(background?.id);
    const clear = createDocument(4, 3, { background: null });
    expect(clear.layers[0]?.kind === 'pixel' && clear.layers[0].pixels.data[3]).toBe(0);
  });

  it('gives every layer a unique id', () => {
    const ids = new Set(Array.from({ length: 100 }, () => layer('x').id));
    expect(ids.size).toBe(100);
  });
});

describe('the layer tree', () => {
  it('finds layers and where they are', () => {
    const { layers, ids } = tree();
    expect(names(allLayers(layers))).toEqual(['a', 'group', 'b', 'c', 'd']);
    expect(findLayer(layers, ids.c ?? '')?.name).toBe('c');
    expect(findLayer(layers, 'missing')).toBeNull();
    const place = findPlace(layers, ids.c ?? '');
    expect(place?.parent?.name).toBe('group');
    expect(place?.index).toBe(1);
    expect(names(ancestors(layers, ids.c ?? ''))).toEqual(['group']);
  });

  it('updates a layer without copying unrelated ones', () => {
    const { layers, ids } = tree();
    const next = updateLayer(layers, ids.b ?? '', (l) => ({ ...l, name: 'B' }));
    expect(names(allLayers(next))).toEqual(['a', 'group', 'B', 'c', 'd']);
    expect(next[0]).toBe(layers[0]);
    expect(next[2]).toBe(layers[2]);
    expect(next[1]).not.toBe(layers[1]);
    expect(updateLayer(layers, 'missing', (l) => l)).toBe(layers);
  });

  it('removes and inserts layers', () => {
    const { layers, ids } = tree();
    expect(names(allLayers(removeLayer(layers, ids.b ?? '')))).toEqual(['a', 'group', 'c', 'd']);
    const added = insertAbove(layers, layer('new'), ids.b ?? '');
    expect(names(allLayers(added))).toEqual(['a', 'group', 'b', 'new', 'c', 'd']);
    expect(names(insertAbove(layers, layer('top'), null))).toEqual(['a', 'group', 'd', 'top']);
  });

  it('moves layers in and out of groups, but not into themselves', () => {
    const { layers, ids } = tree();
    const into = moveLayer(layers, ids.d ?? '', ids.group ?? '', 0);
    expect(names(allLayers(into))).toEqual(['a', 'group', 'd', 'b', 'c']);
    const out = moveLayer(layers, ids.b ?? '', null, 0);
    expect(names(allLayers(out))).toEqual(['b', 'a', 'group', 'c', 'd']);
    expect(moveLayer(layers, ids.group ?? '', ids.group ?? '', 0)).toBe(layers);
  });

  it('steps layers up and down among their siblings', () => {
    const { layers, ids } = tree();
    expect(names(shiftLayer(layers, ids.a ?? '', 1))).toEqual(['group', 'a', 'd']);
    expect(names(shiftLayer(layers, ids.d ?? '', -1))).toEqual(['a', 'd', 'group']);
    expect(shiftLayer(layers, ids.d ?? '', 1)).toBe(layers);
  });

  it('shows a layer only when its groups are visible too', () => {
    const { layers, ids } = tree();
    expect(isShown(layers, ids.b ?? '')).toBe(true);
    const hidden = updateLayer(layers, ids.group ?? '', (g) => ({ ...g, visible: false }));
    expect(isShown(hidden, ids.b ?? '')).toBe(false);
    expect(isShown(hidden, ids.a ?? '')).toBe(true);
  });

  it('finds the base of a clipping group', () => {
    const [a, b, c] = [
      layer('a'),
      { ...layer('b'), clipped: true },
      { ...layer('c'), clipped: true },
    ];
    expect(clippingBase([a, b, c], 2)?.name).toBe('a');
    expect(clippingBase([a, b, c], 0)).toBeNull();
    expect(clippingBase([b, c], 1)).toBeNull();
  });

  it('duplicates groups with fresh ids', () => {
    const { layers } = tree();
    const group = layers[1];
    if (!group) throw new Error('no group');
    const copy = duplicateLayer(group);
    expect(copy.name).toBe('group copy');
    const before = new Set(allLayers([group]).map((l) => l.id));
    expect(allLayers([copy]).every((l) => !before.has(l.id))).toBe(true);
    expect(names(allLayers([copy]))).toEqual(['group copy', 'b', 'c']);
  });

  it('numbers new layers after the highest', () => {
    expect(nextLayerName([layer('Layer 1'), layer('Layer 7'), layer('Background')])).toBe(
      'Layer 8',
    );
    expect(nextLayerName([])).toBe('Layer 1');
  });
});

describe('raster layers', () => {
  it('grow to cover where painting reaches, keeping their content in place', () => {
    const pixels = fillPixels(createPixels(2, 2), 255, 0, 0);
    const grown = ensureCovers(createPixelLayer('p', pixels, 5, 5), {
      x: 3,
      y: 6,
      width: 2,
      height: 4,
    });
    expect([grown.x, grown.y, grown.pixels.width, grown.pixels.height]).toEqual([3, 5, 4, 5]);
    // The old top-left pixel is now at (2, 0).
    expect(grown.pixels.data[2 * 4]).toBe(255);
    expect(grown.pixels.data[3]).toBe(0);
    const same = createPixelLayer('p', pixels);
    expect(ensureCovers(same, { x: 0, y: 0, width: 1, height: 1 })).toBe(same);
  });

  it('trim to their content', () => {
    const pixels = createPixels(10, 10);
    pixels.data[(3 * 10 + 4) * 4 + 3] = 255;
    pixels.data[(6 * 10 + 7) * 4 + 3] = 255;
    expect(opaqueBounds(pixels)).toEqual({ x: 4, y: 3, width: 4, height: 4 });
    const trimmed = trimLayer(createPixelLayer('p', pixels, 10, 20));
    expect([trimmed.x, trimmed.y, trimmed.pixels.width]).toEqual([14, 23, 4]);
    expect(opaqueBounds(createPixels(3, 3))).toBeNull();
  });

  it('count shared buffers once', () => {
    const doc = createDocument(4, 4);
    const first = doc.layers[0];
    if (!first) throw new Error('no layer');
    const twin = { ...first, id: 'twin' };
    expect(docBuffers({ ...doc, layers: [first, twin] }).size).toBe(1);
  });
});
