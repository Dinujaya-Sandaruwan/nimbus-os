import { describe, expect, it } from 'vitest';

import { defaultAdjustment } from '../engine/adjustments';
import { renderDocument } from '../engine/composite';
import {
  createAdjustmentLayer,
  createDocument,
  createFillLayer,
  createGroup,
  createPixelLayer,
  createShapeLayer,
  type Doc,
} from '../engine/document';
import { defaultEffect } from '../engine/effects';
import { rectMask } from '../engine/mask';
import { readOra, writeOra } from '../engine/ora';
import { createPixels, fillPixels, type Pixels } from '../engine/pixels';
import { defaultShape, renderShape } from '../engine/shapes';
import { docToOra, oraToDoc, type PngCodec } from './ora-doc';

/** Stands in for PNG: the size, then the raw bytes. */
const codec: PngCodec = {
  encode: (pixels: Pixels) => {
    const out = new Uint8Array(8 + pixels.data.length);
    new DataView(out.buffer).setUint32(0, pixels.width);
    new DataView(out.buffer).setUint32(4, pixels.height);
    out.set(pixels.data, 8);
    return Promise.resolve(out);
  },
  decode: (bytes: Uint8Array) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const pixels = createPixels(view.getUint32(0), view.getUint32(4));
    pixels.data.set(bytes.subarray(8));
    return Promise.resolve(pixels);
  },
};

function sample(): Doc {
  const doc = createDocument(20, 10, { background: { r: 250, g: 240, b: 230 } });
  const paint = {
    ...createPixelLayer('Paint', fillPixels(createPixels(5, 5), 200, 10, 10), 3, 2),
    blendMode: 'vivid-light' as const,
    opacity: 0.7,
    clipped: false,
    effects: { dropShadow: defaultEffect('dropShadow') },
    mask: {
      mask: rectMask(20, 10, { x: 0, y: 0, width: 10, height: 10 }),
      x: 0,
      y: 0,
      outside: 0,
      enabled: true,
      linked: true,
      density: 1,
      feather: 0,
    },
  };
  const spec = defaultShape('star', { x: 10, y: 1, width: 8, height: 8 });
  const drawn = renderShape(spec);
  const shape = createShapeLayer(spec, drawn.pixels, drawn.x, drawn.y);
  const group = { ...createGroup('Group', [paint, shape]), passThrough: false };
  const fill = {
    ...createFillLayer({ type: 'color', color: { r: 0, g: 0, b: 255 } }),
    opacity: 0.2,
  };
  const curves = createAdjustmentLayer(defaultAdjustment('invert'), 'Invert');
  return { ...doc, layers: [...doc.layers, group, fill, curves] };
}

describe('OpenRaster documents', () => {
  it('writes standard layers and extra files', async () => {
    const ora = await docToOra(sample(), codec);
    expect(ora.children.map((n) => n.name)).toEqual([
      'Invert',
      'Color Fill',
      'Group',
      'Background',
    ]);
    const group = ora.children[2];
    expect(group?.type === 'stack' && group.isolation).toBe('isolate');
    expect(ora.files.has('mergedimage.png')).toBe(true);
    expect(ora.files.has('Thumbnails/thumbnail.png')).toBe(true);
  });

  it('reads back what it wrote, through a real zip', async () => {
    const doc = sample();
    const bytes = await writeOra(await docToOra(doc, codec));
    const back = await oraToDoc(await readOra(bytes), codec);
    expect(back.layers.map((l) => l.kind)).toEqual(['pixel', 'group', 'fill', 'adjustment']);
    const group = back.layers[1];
    const kids = group?.kind === 'group' ? group.children : [];
    expect(kids.map((l) => l.kind)).toEqual(['pixel', 'shape']);
    expect(kids[0]?.blendMode).toBe('vivid-light');
    expect(kids[0]?.mask?.mask.data[5]).toBe(255);
    expect(kids[0]?.effects.dropShadow?.enabled).toBe(true);
    expect(back.layers[0]?.id).toBe(doc.layers[0]?.id);
    expect(Array.from(renderDocument(back).data)).toEqual(Array.from(renderDocument(doc).data));
  });

  it('reads plain OpenRaster from other programs', async () => {
    const ora = await docToOra(sample(), codec);
    const strip = (nodes: typeof ora.children): typeof ora.children =>
      nodes.map((n) => ({
        ...n,
        attributes: {},
        ...(n.type === 'stack' ? { children: strip(n.children) } : {}),
      }));
    const plain = await oraToDoc({ ...ora, children: strip(ora.children) }, codec);
    expect(plain.layers.map((l) => l.kind)).toEqual(['pixel', 'group', 'pixel', 'pixel']);
    expect(plain.layers[1]?.kind === 'group' && plain.layers[1].children[0]?.blendMode).toBe(
      'normal',
    );
  });

  it('keeps guides through a save and reopen', async () => {
    const doc: Doc = {
      ...sample(),
      guides: [
        { id: 'a', orientation: 'vertical', position: 7 },
        { id: 'b', orientation: 'horizontal', position: 3 },
      ],
    };
    const back = await oraToDoc(await readOra(await writeOra(await docToOra(doc, codec))), codec);
    expect(back.guides.map((g) => [g.orientation, g.position])).toEqual([
      ['vertical', 7],
      ['horizontal', 3],
    ]);
  });
});
