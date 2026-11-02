import { describe, expect, it } from 'vitest';

import { parseFontName } from './fonts';

describe('parseFontName', () => {
  it('reads the family, weight and slant from a subset font', () => {
    expect(parseFontName('BCDEEE+Calibri-Bold')).toEqual({
      family: 'Calibri',
      bold: true,
      italic: false,
    });
    expect(parseFontName('ABCDEF+TimesNewRomanPS-BoldItalicMT')).toEqual({
      family: 'Times New Roman',
      bold: true,
      italic: true,
    });
  });

  it('names fonts as Word does', () => {
    expect(parseFontName('ArialMT').family).toBe('Arial');
    expect(parseFontName('Helvetica-Oblique')).toEqual({
      family: 'Arial',
      bold: false,
      italic: true,
    });
    expect(parseFontName('SegoeUI,Italic')).toEqual({
      family: 'Segoe UI',
      bold: false,
      italic: true,
    });
    expect(parseFontName('CenturyGothic').family).toBe('Century Gothic');
  });

  it('takes weight and slant from the font itself when its name says nothing', () => {
    expect(parseFontName('F1', { bold: true })).toEqual({
      family: 'F1',
      bold: true,
      italic: false,
    });
  });
});
