import { describe, expect, it } from 'vitest';

import { picturePdf } from './pdfFile';

const latin1 = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');

const picture = (marker: number) => ({
  width: 612,
  height: 792,
  jpeg: new Uint8Array([0xff, 0xd8, marker, 0xff, 0xd9]),
  pixelWidth: 1632,
  pixelHeight: 2112,
});

describe('picturePdf', () => {
  const bytes = picturePdf([picture(1), picture(2)], {
    title: 'Café report',
    author: 'Ada',
    created: new Date(Date.UTC(2026, 8, 29, 10, 30, 0)),
  });
  const text = latin1(bytes);

  it('lists every object where it starts', () => {
    const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const entries = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)];
    expect(entries).toHaveLength(10);
    entries.forEach((entry, index) => {
      const offset = Number(entry[1]);
      expect(text.startsWith(`${String(index + 1)} 0 obj\n`, offset)).toBe(true);
    });
  });

  it('puts each page’s picture over the whole page', () => {
    expect(text).toContain('/Count 2');
    expect(text.match(/\/MediaBox \[0 0 612 792\]/g)).toHaveLength(2);
    expect(text).toContain('q 612 0 0 792 0 0 cm /Page Do Q');
    expect(text).toContain('/Width 1632 /Height 2112');
    expect(text).toContain('\xff\xd8\x02\xff\xd9');
  });

  it('lays the words over the picture without painting them', () => {
    const words = [
      { text: 'Café', x: 72, y: 700.5, size: 11, stretch: 98.5 },
      { text: '“quoted”—', x: 100, y: 700.5, size: 11, stretch: 100 },
      { text: 'සිංහල', x: 150, y: 700.5, size: 11, stretch: 100 },
    ];
    const pdf = latin1(picturePdf([{ ...picture(1), words }]));
    expect(pdf).toContain('/Font << /Word 4 0 R >>');
    expect(pdf).toContain('/BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    expect(pdf).toContain('BT 3 Tr\n/Word 11 Tf 98.5 Tz 1 0 0 1 72 700.5 Tm <436166E9> Tj');
    expect(pdf).toContain('<9371756F7465649497> Tj\nET');
    // Words the font hasn't got stay in the picture only.
    expect(pdf.match(/Tj/g)).toHaveLength(2);
  });

  it('keeps the document’s properties', () => {
    expect(text).toContain('/Title <FEFF00430061006600E90020007200650070006F00720074>');
    expect(text).toContain('/Author <FEFF004100640061>');
    expect(text).toContain('/CreationDate (D:20260929103000Z)');
  });
});
