import { describe, expect, it } from 'vitest';

import { sheetAxes } from '../../shared/layout/axes';
import { putCell } from '../../shared/model/cells';
import { patchStyle } from '../../shared/model/styles';
import { createWorkbook } from '../../shared/model/workbook';

import { layoutRow, type RowInput, type RowItem } from './rowLayout';

function setup() {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  const input = (patch: Partial<RowInput> = {}): RowInput => ({
    sheet,
    styles: workbook.styles,
    axes: sheetAxes(sheet, 0),
    row: 0,
    scale: 1,
    colFrom: 0,
    colTo: 9,
    baseX: 0,
    dateSystem: 1900,
    decorators: [],
    ...patch,
  });
  return { workbook, sheet, input };
}

const of = <K extends RowItem['kind']>(items: RowItem[], kind: K) =>
  items.filter((item): item is Extract<RowItem, { kind: K }> => item.kind === kind);

describe('layoutRow', () => {
  it('runs long text into empty cells, hiding the gridlines it crosses', () => {
    const { sheet, input } = setup();
    putCell(sheet, 0, 0, { value: 'A heading much wider than one column' });
    const items = layoutRow(input());
    const [text] = of(items, 'text');
    expect(text?.clipLeft).toBe(0);
    expect(text!.clipWidth).toBeGreaterThan(64 * 3);
    const masks = of(items, 'mask').map((mask) => mask.left);
    expect(masks).toContain(63);
    expect(masks).toContain(127);
  });

  it('stops text at the next cell holding something', () => {
    const { sheet, input } = setup();
    putCell(sheet, 0, 0, { value: 'A heading much wider than one column' });
    putCell(sheet, 0, 2, { value: 1 });
    const items = layoutRow(input());
    const text = of(items, 'text').find((item) => item.key === 't0')!;
    expect(text.clipWidth).toBe(128);
    expect(of(items, 'mask').map((mask) => mask.left)).toEqual([63]);
  });

  it('runs right-aligned text leftwards, and draws text from a cell left of those drawn', () => {
    const { workbook, sheet, input } = setup();
    const right = patchStyle(workbook.styles, 0, { hAlign: 'right' });
    putCell(sheet, 0, 5, { value: 'Running leftwards a long way', style: right });
    const [text] = of(layoutRow(input()), 'text');
    expect(text!.clipLeft).toBeLessThan(5 * 64);
    expect(text!.clipLeft + text!.clipWidth).toBe(6 * 64);

    putCell(sheet, 0, 0, { value: 'Starts left of the columns drawn' });
    const shifted = of(layoutRow(input({ colFrom: 1, baseX: 64 })), 'text');
    expect(shifted.map((item) => item.key)).toContain('t0');
  });

  it('fills a number too wide for its column with #, and never runs it over', () => {
    const { workbook, sheet, input } = setup();
    const money = patchStyle(workbook.styles, 0, { numFmt: '#,##0.00' });
    putCell(sheet, 0, 0, { value: 123456789012, style: money });
    const [text] = of(layoutRow(input()), 'text');
    expect(text!.text.text).toMatch(/^#+$/);
    expect(text!.clipWidth).toBe(64);
  });

  it('fills over the gridlines round a cell, and leaves merged cells to the merge layer', () => {
    const { workbook, sheet, input } = setup();
    const yellow = patchStyle(workbook.styles, 0, { fill: { pattern: 'solid', color: '#FFFF00' } });
    putCell(sheet, 0, 1, { value: null, style: yellow });
    putCell(sheet, 0, 3, { value: 'merged', style: yellow });
    sheet.merges.push({ top: 0, left: 3, bottom: 1, right: 4 });
    const items = layoutRow(input());
    expect(of(items, 'fill')).toEqual([
      { kind: 'fill', key: 'f1', left: 63, width: 65, color: '#FFFF00', background: '#FFFF00' },
    ]);
    expect(of(items, 'text')).toEqual([]);
  });

  it('takes empty cells’ looks from their column and decorators', () => {
    const { workbook, sheet, input } = setup();
    sheet.colStyles.set(
      2,
      patchStyle(workbook.styles, 0, { fill: { pattern: 'solid', color: '#00FF00' } }),
    );
    putCell(sheet, 0, 4, { value: 50 });
    const items = layoutRow(
      input({
        decorators: [
          {
            look: ({ cell }) =>
              cell?.value === 50
                ? { fill: '#FFC7CE', bar: { start: 0, end: 0.5, color: '#638EC6' } }
                : null,
          },
        ],
      }),
    );
    expect(of(items, 'fill').map((fill) => [fill.key, fill.color])).toEqual([
      ['f2', '#00FF00'],
      ['f4', '#FFC7CE'],
    ]);
    expect(of(items, 'bar')[0]).toMatchObject({ left: 256, width: 64 });
  });

  it('draws borders on the gridlines', () => {
    const { workbook, sheet, input } = setup();
    const boxed = patchStyle(workbook.styles, 0, {
      borderBottom: { style: 'thin', color: '#000000' },
      borderRight: { style: 'thick', color: '#FF0000' },
    });
    putCell(sheet, 0, 0, { value: null, style: boxed });
    const borders = of(layoutRow(input()), 'border');
    expect(borders.find((b) => b.side === 'bottom')).toMatchObject({
      left: -1,
      top: 19,
      width: 65,
      height: 1,
    });
    expect(borders.find((b) => b.side === 'right')).toMatchObject({ left: 62, top: -1, width: 3 });
  });

  it('draws nothing for a hidden row', () => {
    const { sheet, input } = setup();
    putCell(sheet, 0, 0, { value: 'x' });
    sheet.hiddenRows.add(0);
    expect(layoutRow(input({ axes: sheetAxes(sheet, 1) }))).toEqual([]);
  });
});

describe('layoutRow: alignment', () => {
  it('centres text across the empty cells set to Center Across Selection', () => {
    const { workbook, sheet, input } = setup();
    const across = patchStyle(workbook.styles, 0, { hAlign: 'centerContinuous' });
    putCell(sheet, 0, 1, { value: 'Title', style: across });
    putCell(sheet, 0, 2, { value: null, style: across });
    putCell(sheet, 0, 3, { value: null, style: across });
    const [text] = of(layoutRow(input()), 'text');
    expect(text).toMatchObject({ clipLeft: 64, clipWidth: 192, cellWidth: 192 });
    expect(text!.text.align).toBe('center');
  });

  it('wraps distributed text and spreads it across the cell', () => {
    const { workbook, sheet, input } = setup();
    const spread = patchStyle(workbook.styles, 0, { hAlign: 'distributed', indent: 1 });
    putCell(sheet, 0, 0, { value: 'a b', style: spread });
    const [text] = of(layoutRow(input()), 'text');
    expect(text!.text).toMatchObject({ align: 'distributed', wrap: true, indent: 9 });
  });
});

describe('layoutRow: text direction', () => {
  it('reads Hebrew and Arabic text right to left under Context, and as set otherwise', () => {
    const { workbook, sheet, input } = setup();
    putCell(sheet, 0, 0, { value: 'שלום' });
    putCell(sheet, 0, 1, {
      value: 'Hello',
      style: patchStyle(workbook.styles, 0, { readingOrder: 'rtl' }),
    });
    putCell(sheet, 0, 2, {
      value: 'שלום',
      style: patchStyle(workbook.styles, 0, { readingOrder: 'ltr' }),
    });
    const texts = of(layoutRow(input()), 'text').map((item) => [item.text.rtl, item.text.align]);
    expect(texts).toEqual([
      [true, 'right'],
      [true, 'right'],
      [false, 'left'],
    ]);
  });
});
