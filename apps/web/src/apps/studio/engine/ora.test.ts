import { describe, expect, it } from 'vitest';

import { readOra, stackXml, writeOra, type OraDocument } from './ora';
import { crc32, readZip, writeZip } from './zip';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const text = (data: Uint8Array | undefined): string => new TextDecoder().decode(data);

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('round-trips stored and deflated entries', async () => {
    const repetitive = bytes('studio '.repeat(500));
    const zip = await writeZip([
      { name: 'mimetype', data: bytes('image/openraster'), store: true },
      { name: 'data/big.txt', data: repetitive },
      { name: 'ünïcode.txt', data: bytes('hi') },
    ]);
    // Deflate shrank the repetitive entry.
    expect(zip.length).toBeLessThan(repetitive.length);
    // The stored mimetype sits right after the first local header.
    expect(text(zip.subarray(38, 54))).toBe('image/openraster');
    const files = await readZip(zip);
    expect([...files.keys()]).toEqual(['mimetype', 'data/big.txt', 'ünïcode.txt']);
    expect(text(files.get('data/big.txt'))).toBe('studio '.repeat(500));
  });

  it('rejects things that are not zips, or are damaged', async () => {
    await expect(readZip(bytes('hello'))).rejects.toThrow('Not a zip file');
    const zip = await writeZip([{ name: 'a.txt', data: bytes('abc'), store: true }]);
    zip[30 + 5] = 'x'.charCodeAt(0);
    await expect(readZip(zip)).rejects.toThrow('damaged');
  });
});

describe('OpenRaster', () => {
  const doc: OraDocument = {
    width: 640,
    height: 480,
    xres: 72,
    yres: 72,
    children: [
      {
        type: 'layer',
        name: 'Title & "quote"',
        x: 10,
        y: -4,
        opacity: 0.5,
        visible: true,
        compositeOp: 'svg:multiply',
        src: 'data/layer1.png',
        attributes: { 'studio:kind': 'text', 'studio:text': 'Line one\nLine <two>' },
      },
      {
        type: 'stack',
        name: 'Group',
        x: 0,
        y: 0,
        opacity: 1,
        visible: false,
        compositeOp: 'svg:src-over',
        isolation: 'isolate',
        attributes: {},
        children: [
          {
            type: 'layer',
            name: 'Background',
            x: 0,
            y: 0,
            opacity: 1,
            visible: true,
            compositeOp: 'svg:src-over',
            src: 'data/layer0.png',
            attributes: {},
          },
        ],
      },
    ],
    files: new Map([
      ['data/layer1.png', new Uint8Array([1, 2, 3])],
      ['data/layer0.png', new Uint8Array([4, 5])],
    ]),
  };

  it('describes the layer stack in XML', () => {
    const xml = stackXml(doc);
    expect(xml).toContain('name="Title &amp; &quot;quote&quot;"');
    expect(xml).toContain('studio:text="Line one&#10;Line &lt;two&gt;"');
    expect(xml).toContain('visibility="hidden"');
  });

  it('round-trips a document', async () => {
    const read = await readOra(await writeOra(doc));
    expect(read.width).toBe(640);
    expect(read.children).toEqual(doc.children);
    expect([...read.files.keys()].sort()).toEqual(['data/layer0.png', 'data/layer1.png']);
    expect(Array.from(read.files.get('data/layer0.png') ?? [])).toEqual([4, 5]);
  });

  it('explains what is wrong with a bad file', async () => {
    await expect(readOra(bytes('nope'))).rejects.toThrow('Not a zip file');
    const noStack = await writeZip([{ name: 'mimetype', data: bytes('image/openraster') }]);
    await expect(readOra(noStack)).rejects.toThrow('stack.xml');
  });
});
