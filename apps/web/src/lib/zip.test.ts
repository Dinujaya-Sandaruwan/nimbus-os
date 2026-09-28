import { describe, expect, it } from 'vitest';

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
