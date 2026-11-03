import { describe, expect, it } from 'vitest';

import { decodeNote, encodeNote } from './decode';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('decodeNote', () => {
  it('gives plain newlines and remembers what the file used', () => {
    expect(decodeNote(bytes('a\r\nb\r\n'))).toEqual({ text: 'a\nb\n', eol: '\r\n', bom: false });
    expect(decodeNote(bytes('a\nb'))).toEqual({ text: 'a\nb', eol: '\n', bom: false });
    expect(decodeNote(bytes('\uFEFFa'))).toEqual({ text: 'a', eol: '\n', bom: true });
  });

  it('refuses bytes that are not UTF-8', () => {
    expect(decodeNote(new Uint8Array([0x61, 0xff, 0xfe]))).toBeNull();
  });

  it('round-trips the file exactly', () => {
    for (const source of ['a\r\nb\r\n', 'a\nb\n', '\uFEFFa\r\nb', 'සිංහල\n', '']) {
      const decoded = decodeNote(bytes(source));
      if (!decoded) throw new Error('should decode');
      expect(encodeNote(decoded.text, decoded)).toBe(source);
    }
  });
});
