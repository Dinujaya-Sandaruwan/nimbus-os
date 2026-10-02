import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import {
  resolveColor,
  TABLE_STYLE_GROUPS,
  tableCellFormat,
  tableStyleDefinition,
  tableStyleLabel,
} from './styles';
import { salesTable } from './testTable';

const thin = (theme: number, tint?: number) => ({
  style: 'thin',
  color: tint === undefined ? { theme } : { theme, tint },
});

describe('table styles', () => {
  it('has every built-in style the gallery shows', () => {
    expect(TABLE_STYLE_GROUPS.map((group) => group.names.length)).toEqual([21, 28, 11]);
    for (const group of TABLE_STYLE_GROUPS)
      for (const name of group.names) expect(tableStyleDefinition(name)?.wholeTable).toBeDefined();
    expect(tableStyleLabel('TableStyleMedium2')).toBe('Medium 2');
    expect(tableStyleDefinition('Nope')).toBeUndefined();
  });

  it('defines Medium 2 as Excel does', () => {
    expect(tableStyleDefinition('TableStyleMedium2')).toMatchObject({
      headerRow: { bold: true, fontColor: { theme: 0 }, fill: { theme: 4 } },
      firstRowStripe: { fill: { theme: 4, tint: 0.8 } },
      totalRow: { bold: true, top: { style: 'double', color: { theme: 4 } } },
      wholeTable: { horizontal: thin(4, 0.4), left: thin(4, 0.4) },
    });
  });

  it('formats header, bands and total row by place', () => {
    const { table } = salesTable([
      ['Region', 'Amount'],
      ['North', 1],
      ['South', 2],
      ['Total', 3],
    ]);
    table.totalsRow = true;
    expect(tableCellFormat(table, 0, 0)).toMatchObject({
      bold: true,
      fontColor: { theme: 0 },
      fill: { pattern: 'solid', color: { theme: 4 } },
    });
    expect(tableCellFormat(table, 1, 1)).toEqual({
      fontColor: { theme: 1 },
      fill: { pattern: 'solid', color: { theme: 4, tint: 0.8 } },
      borderTop: thin(4, 0.4),
      borderBottom: thin(4, 0.4),
      borderRight: thin(4, 0.4),
    });
    expect(tableCellFormat(table, 2, 1).fill).toBeUndefined();
    expect(tableCellFormat(table, 3, 0)).toMatchObject({
      bold: true,
      borderTop: { style: 'double', color: { theme: 4 } },
    });
    expect(tableCellFormat(table, 5, 0)).toEqual({});
    table.style = { ...table.style, bandedRows: false, name: null };
    expect(tableCellFormat(table, 1, 1)).toEqual({});
  });

  it('resolves theme colours, tinting their lightness', () => {
    expect(resolveColor({ theme: 4 }, OFFICE_THEME)).toBe('#4472c4');
    expect(resolveColor({ theme: 4, tint: 0.8 }, OFFICE_THEME)).toBe('#DAE3F3');
    expect(resolveColor({ theme: 0, tint: -0.15 }, OFFICE_THEME)).toBe('#D9D9D9');
    const { table } = salesTable([['A'], [1]]);
    expect(tableCellFormat(table, 0, 0, OFFICE_THEME).fill?.color).toBe('#4472c4');
  });
});
