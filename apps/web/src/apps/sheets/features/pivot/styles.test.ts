import { describe, expect, it } from 'vitest';
import { DEFAULT_PIVOT_STYLE } from '../../shared/model/pivot';
import { computePivot } from './compute';
import {
  PIVOT_STYLE_NAMES,
  parseStyleName,
  pivotStyleOverlay,
  pivotStyleThumbnail,
} from './styles';
import { salesCache, salesTable, sumOf } from './testData';

describe('pivotStyleOverlay', () => {
  const cache = salesCache();
  const table = salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales', { numFmt: '#,##0' })] });
  const render = computePivot(cache, table);

  it('lists Excel’s 84 built-in styles', () => {
    expect(PIVOT_STYLE_NAMES).toHaveLength(84);
    expect(PIVOT_STYLE_NAMES[15]).toBe('PivotStyleLight16');
    expect(parseStyleName('PivotStyleDark28')).toEqual({ group: 'Dark', n: 28 });
    expect(parseStyleName('PivotStyleDark29')).toBeUndefined();
  });

  it('draws Light16’s header and grand total in Accent 1', () => {
    const overlay = pivotStyleOverlay(render, { ...DEFAULT_PIVOT_STYLE });
    // A3 header row, A4:A6 items, A7 Grand Total.
    expect(overlay.get('2,0')).toMatchObject({ bold: true, fill: { color: { theme: 4 } } });
    expect(overlay.get('6,1')).toMatchObject({
      bold: true,
      borderTop: { style: 'double', color: { theme: 4 } },
    });
    expect(overlay.get('3,1')).toEqual({ numFmt: '#,##0' });
  });

  it('bands rows and paints Medium styles with white header text', () => {
    const overlay = pivotStyleOverlay(render, {
      ...DEFAULT_PIVOT_STYLE,
      name: 'PivotStyleMedium2',
      rowStripes: true,
    });
    expect(overlay.get('2,0')).toMatchObject({
      fontColor: { theme: 0 },
      fill: { pattern: 'solid' },
    });
    expect(overlay.get('3,0')?.fill).toBeDefined();
    expect(overlay.get('4,0')?.fill).toBeUndefined();
  });

  it('paints the Grand Total column when Last Column is on', () => {
    const wide = computePivot(
      cache,
      salesTable({ rows: [0], cols: [1], data: [sumOf(3, 'Sum of Sales')] }),
    );
    const grandCol = wide.columns.find((c) => c.kind === 'grand')?.col ?? -1;
    const on = pivotStyleOverlay(wide, { ...DEFAULT_PIVOT_STYLE, name: 'PivotStyleMedium9' });
    const off = pivotStyleOverlay(wide, {
      ...DEFAULT_PIVOT_STYLE,
      name: 'PivotStyleMedium9',
      lastColumn: false,
    });
    expect(on.get(`5,${String(grandCol)}`)).toMatchObject({ bold: true });
    expect(off.get(`5,${String(grandCol)}`)?.bold).toBeUndefined();
  });

  it('leaves only number formats and indents for None', () => {
    const overlay = pivotStyleOverlay(render, { ...DEFAULT_PIVOT_STYLE, name: '' });
    expect(overlay.get('2,0')).toBeUndefined();
    expect(overlay.get('6,0')).toEqual({ bold: true });
  });
});

describe('pivotStyleThumbnail', () => {
  const { name: _name, ...options } = DEFAULT_PIVOT_STYLE;

  it('draws None as plain cells', () => {
    const cells = pivotStyleThumbnail('', options);
    expect(cells).toHaveLength(5);
    expect(cells.flat().every((cell) => Object.keys(cell).length === 0)).toBe(true);
  });

  it('fills the header and bands rows when the option is on', () => {
    const plain = pivotStyleThumbnail('PivotStyleMedium2', { ...options, rowStripes: false });
    const banded = pivotStyleThumbnail('PivotStyleMedium2', { ...options, rowStripes: true });
    expect(plain[0]?.[1]?.fill?.pattern).toBe('solid');
    expect(banded[3]?.[1]?.fill).toBeTruthy();
    expect(banded[3]?.[1]).not.toEqual(plain[3]?.[1]);
  });
});
