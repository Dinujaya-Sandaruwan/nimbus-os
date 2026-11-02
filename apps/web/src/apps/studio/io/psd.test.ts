import { describe, expect, it } from 'vitest';

import { renderDocument } from '../engine/composite';
import {
  createAdjustmentLayer,
  createDocument,
  createGroup,
  createPixelLayer,
  type Doc,
  type Layer,
} from '../engine/document';
import { defaultAdjustment } from '../engine/adjustments';
import { createPixels, type Pixels } from '../engine/pixels';
import { readPsdFile, unwrittenInPsd, writePsd } from './psd';

const painted = (width: number, height: number, seed = 1): Pixels => {
  const pixels = createPixels(width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = (i * seed) & 255;
    pixels.data[i + 1] = 200;
    pixels.data[i + 2] = (i >> 2) & 255;
    pixels.data[i + 3] = i % 16 === 0 ? 128 : 255;
  }
  return pixels;
};

const withLayers = (layers: Layer[]): Doc => ({
  ...createDocument(32, 24),
  layers,
  activeId: layers[0]?.id ?? null,
});

/** A minimal flat file with one raw plane per channel, as other programs write. */
function flatFile(width: number, height: number, planes: number[][]): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [0x38, 0x42, 0x50, 0x53, 0, 1, 0, 0, 0, 0, 0, 0, 0, planes.length];
  const u32 = (v: number) => bytes.push(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  u32(height);
  u32(width);
  bytes.push(0, 8, 0, planes.length === 1 ? 1 : 3);
  u32(0);
  u32(0);
  u32(0);
  bytes.push(0, 0);
  for (const plane of planes) bytes.push(...plane);
  return new Uint8Array(bytes);
}

describe('PSD files', () => {
  it('keeps layer order, names, position and exact pixels', () => {
    const bottom = createPixelLayer('Bottom', painted(32, 24), 0, 0);
    const top = createPixelLayer(
      'Café ☕ with a very long name past thirty-one',
      painted(9, 7, 3),
      5,
      -2,
    );
    const { doc, dropped } = readPsdFile(writePsd(withLayers([bottom, top])));
    expect(dropped).toBe(0);
    expect(doc.width).toBe(32);
    expect(doc.height).toBe(24);
    expect(doc.layers.map((l) => l.name)).toEqual([bottom.name, top.name]);
    const [a, b] = doc.layers;
    if (a?.kind !== 'pixel' || b?.kind !== 'pixel') throw new Error('not pixels');
    expect([b.x, b.y, b.pixels.width, b.pixels.height]).toEqual([5, -2, 9, 7]);
    expect(Array.from(a.pixels.data)).toEqual(Array.from(bottom.pixels.data));
    expect(Array.from(b.pixels.data)).toEqual(Array.from(top.pixels.data));
  });

  it('keeps opacity, blend mode, visibility, clipping and fill', () => {
    const layer: Layer = {
      ...createPixelLayer('Soft', painted(4, 4)),
      opacity: 0.5,
      fillOpacity: 0.25,
      blendMode: 'color-dodge',
      visible: false,
      clipped: true,
    };
    const [read] = readPsdFile(writePsd(withLayers([layer]))).doc.layers;
    expect(read?.opacity).toBeCloseTo(0.5, 2);
    expect(read?.fillOpacity).toBeCloseTo(0.25, 2);
    expect(read?.blendMode).toBe('color-dodge');
    expect(read?.visible).toBe(false);
    expect(read?.clipped).toBe(true);
  });

  it('keeps nested groups and pass-through blending', () => {
    const inner = {
      ...createGroup('Inner', [createPixelLayer('A', painted(2, 2))]),
      expanded: false,
    };
    const outer = {
      ...createGroup('Outer', [inner, createPixelLayer('B', painted(2, 2))]),
      passThrough: false,
      blendMode: 'multiply' as const,
    };
    const { doc } = readPsdFile(
      writePsd(withLayers([createPixelLayer('Base', painted(2, 2)), outer])),
    );
    expect(doc.layers.map((l) => l.name)).toEqual(['Base', 'Outer']);
    const read = doc.layers[1];
    if (read?.kind !== 'group') throw new Error('not a group');
    expect(read.passThrough).toBe(false);
    expect(read.blendMode).toBe('multiply');
    expect(read.children.map((l) => l.name)).toEqual(['Inner', 'B']);
    const nested = read.children[0];
    if (nested?.kind !== 'group') throw new Error('not a group');
    expect(nested.passThrough).toBe(true);
    expect(nested.expanded).toBe(false);
    expect(nested.children.map((l) => l.name)).toEqual(['A']);
  });

  it('keeps layer masks', () => {
    const data = new Uint8Array(12).map((_, i) => i * 20);
    const layer: Layer = {
      ...createPixelLayer('Masked', painted(4, 4)),
      mask: {
        mask: { width: 4, height: 3, data },
        x: 1,
        y: 2,
        outside: 255,
        enabled: false,
        linked: true,
        density: 1,
        feather: 0,
      },
    };
    const [read] = readPsdFile(writePsd(withLayers([layer]))).doc.layers;
    expect(read?.mask?.x).toBe(1);
    expect(read?.mask?.y).toBe(2);
    expect(read?.mask?.outside).toBe(255);
    expect(read?.mask?.enabled).toBe(false);
    expect(Array.from(read?.mask?.mask.data ?? [])).toEqual(Array.from(data));
  });

  it('leaves adjustment layers out as layers but in the merged picture, and says so', () => {
    const doc = withLayers([
      createPixelLayer('Base', painted(32, 24)),
      createAdjustmentLayer(defaultAdjustment('invert'), 'Invert'),
    ]);
    expect(unwrittenInPsd(doc)).toBe(1);
    const read = readPsdFile(writePsd(doc)).doc;
    expect(read.layers.map((l) => l.name)).toEqual(['Base']);
  });

  it('writes the merged picture at the end of the file', () => {
    const doc = withLayers([createPixelLayer('Only', painted(32, 24))]);
    const file = writePsd(doc);
    const flat = renderDocument(doc);
    // Cut the layers out: a reader of the merged image alone must get the same picture.
    const view = new DataView(file.buffer);
    let at = 26;
    at += 4 + view.getUint32(at);
    at += 4 + view.getUint32(at);
    const afterLayers = at + 4 + view.getUint32(at);
    const noLayers = new Uint8Array(at + 4 + (file.length - afterLayers));
    noLayers.set(file.subarray(0, at));
    noLayers.set(file.subarray(afterLayers), at + 4);
    const read = readPsdFile(noLayers).doc.layers[0];
    if (read?.kind !== 'pixel') throw new Error('not pixels');
    // Without a layer count the fourth channel isn't taken for transparency.
    for (let i = 0; i < flat.data.length; i += 4) {
      expect(read.pixels.data[i]).toBe(flat.data[i]);
      expect(read.pixels.data[i + 3]).toBe(255);
    }
  });

  it('opens raw flat files from elsewhere, in colour and in grey', () => {
    const rgb = readPsdFile(
      flatFile(2, 1, [
        [1, 2],
        [3, 4],
        [5, 6],
      ]),
    ).doc.layers[0];
    if (rgb?.kind !== 'pixel') throw new Error('not pixels');
    expect(Array.from(rgb.pixels.data)).toEqual([1, 3, 5, 255, 2, 4, 6, 255]);
    const grey = readPsdFile(flatFile(2, 1, [[9, 8]])).doc.layers[0];
    if (grey?.kind !== 'pixel') throw new Error('not pixels');
    expect(Array.from(grey.pixels.data)).toEqual([9, 9, 9, 255, 8, 8, 8, 255]);
  });

  it('refuses what it can’t read with a clear reason', () => {
    expect(() => readPsdFile(new Uint8Array(40))).toThrow('isn’t a PSD');
    const sixteen = flatFile(1, 1, [[0], [0], [0]]);
    sixteen[23] = 16;
    expect(() => readPsdFile(sixteen)).toThrow('8-bit');
  });
});
