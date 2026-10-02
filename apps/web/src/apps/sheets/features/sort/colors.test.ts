import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { putCell } from '../../shared/model/cells';
import { createSheet } from '../../shared/model/sheet';
import { createStyleTable, patchStyle } from '../../shared/model/styles';

import { cellStyle, colorHex, colorsInLine, sameColor } from './colors';

describe('sort colours', () => {
  it('resolves theme colours and tints', () => {
    expect(colorHex('#ff0000', OFFICE_THEME)).toBe('#FF0000');
    expect(colorHex({ theme: 4 }, OFFICE_THEME)).toBe(OFFICE_THEME.colors.accent1.toUpperCase());
    expect(colorHex({ theme: 0, tint: -0.5 }, OFFICE_THEME)).toBe('#808080');
  });

  it('matches colours that look the same', () => {
    expect(sameColor({ theme: 1 }, OFFICE_THEME.colors.dk1, OFFICE_THEME)).toBe(true);
    expect(sameColor(null, null, OFFICE_THEME)).toBe(true);
    expect(sameColor(null, '#000000', OFFICE_THEME)).toBe(false);
  });

  it('lists the colours along a column in the order they appear', () => {
    const styles = createStyleTable();
    const sheet = createSheet(1, 'Sheet1');
    const red = patchStyle(styles, 0, { fill: { pattern: 'solid', color: '#FF0000' } });
    const blue = patchStyle(styles, 0, { fontColor: '#0000FF' });
    putCell(sheet, 0, 0, { value: 1, style: red });
    putCell(sheet, 1, 0, { value: 2 });
    putCell(sheet, 2, 0, { value: 3, style: red });
    putCell(sheet, 3, 0, { value: 4, style: blue });
    const range = { top: 0, left: 0, bottom: 3, right: 0 };
    const options = { styles, theme: OFFICE_THEME };
    expect(colorsInLine(sheet, range, 0, 'cellColor', options)).toEqual(['#FF0000', null]);
    expect(colorsInLine(sheet, range, 0, 'fontColor', options)).toEqual([null, '#0000FF']);
  });

  it('falls back to row then column styles', () => {
    const styles = createStyleTable();
    const sheet = createSheet(1, 'Sheet1');
    sheet.colStyles.set(0, patchStyle(styles, 0, { bold: true }));
    sheet.rowStyles.set(1, patchStyle(styles, 0, { italic: true }));
    expect(cellStyle(sheet, 0, 0, styles).bold).toBe(true);
    expect(cellStyle(sheet, 1, 0, styles).italic).toBe(true);
  });
});
