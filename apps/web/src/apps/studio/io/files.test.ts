import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { exportPixels, SAVE_FORMATS } from './files';

const format = (extension: string) => {
  const found = SAVE_FORMATS.find((f) => f.extension === extension);
  if (!found) throw new Error(extension);
  return found;
};

describe('exportPixels', () => {
  it('scales the flattened picture', () => {
    const pixels = exportPixels(createDocument(8, 6), format('png'), { scale: 0.5 });
    expect([pixels.width, pixels.height]).toEqual([4, 3]);
  });

  it('puts transparency over the matte for opaque formats', () => {
    const doc = createDocument(2, 2, { background: null });
    const pixels = exportPixels(doc, format('jpg'), { matte: { r: 10, g: 20, b: 30 } });
    expect(Array.from(pixels.data.slice(0, 4))).toEqual([10, 20, 30, 255]);
  });

  it('keeps transparency for formats that have it', () => {
    const doc = createDocument(2, 2, { background: null });
    expect(exportPixels(doc, format('png')).data[3]).toBe(0);
  });
});
