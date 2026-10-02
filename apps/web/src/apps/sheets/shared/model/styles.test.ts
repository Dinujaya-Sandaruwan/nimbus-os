import { describe, expect, it } from 'vitest';

import { createStyleTable, DEFAULT_STYLE, getStyle, patchStyle, styleId } from './styles';

describe('style table', () => {
  it('keeps Normal as style 0', () => {
    const table = createStyleTable();
    expect(getStyle(table, 0)).toMatchObject({
      fontName: 'Calibri',
      fontSize: 11,
      numFmt: 'General',
    });
    expect(styleId(table, { ...DEFAULT_STYLE })).toBe(0);
    expect(getStyle(table, undefined)).toBe(DEFAULT_STYLE);
    expect(getStyle(table, 99)).toBe(DEFAULT_STYLE);
  });

  it('interns equal styles to one id, however they were built', () => {
    const table = createStyleTable();
    const bold = patchStyle(table, 0, { bold: true });
    expect(bold).toBe(1);
    expect(patchStyle(table, 0, { bold: true })).toBe(bold);
    const border = { color: '#000000', style: 'thin' as const };
    const a = patchStyle(table, bold, { borderTop: border });
    const b = patchStyle(table, bold, { borderTop: { style: 'thin', color: '#000000' } });
    expect(a).toBe(b);
    expect(table.styles).toHaveLength(3);
    expect(patchStyle(table, a, { borderTop: null, bold: false })).toBe(0);
  });

  it('freezes interned styles', () => {
    const table = createStyleTable();
    const id = patchStyle(table, 0, { fill: { pattern: 'solid', color: { theme: 4, tint: 0.4 } } });
    expect(Object.isFrozen(getStyle(table, id))).toBe(true);
    expect(getStyle(table, id).fill).toEqual({ pattern: 'solid', color: { theme: 4, tint: 0.4 } });
  });
});
