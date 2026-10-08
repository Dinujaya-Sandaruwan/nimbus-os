import { describe, expect, it } from 'vitest';

import { getStyle, type CellStyle } from '../../shared/model/styles';
import { createSheetsStore } from '../../shared/store/store';

import { tableDecorator } from './tableDecorator';
import { salesTable } from './testTable';

function setup() {
  const { workbook, sheet } = salesTable([
    ['Region', 'Units'],
    ['North', 5],
    ['South', 7],
  ]);
  const store = createSheetsStore(workbook);
  const decorator = tableDecorator(store);
  const plain = getStyle(workbook.styles, 0);
  const look = (row: number, col: number, style: Readonly<CellStyle> = plain) =>
    decorator.look({ sheet, row, col, cell: undefined, style });
  return { look, plain };
}

describe('tableDecorator', () => {
  it('draws the header row bold on its fill, and bands the rows', () => {
    const { look } = setup();
    const header = look(0, 0);
    expect(header?.bold).toBe(true);
    expect(header?.fill).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(look(1, 0)?.fill).toBeDefined();
    expect(look(1, 0)?.fill).not.toBe(look(2, 0)?.fill);
  });

  it('leaves cells outside tables alone', () => {
    const { look } = setup();
    expect(look(5, 5)).toBeNull();
    expect(look(0, 2)).toBeNull();
  });

  it('lets a cell’s own fill and bold win', () => {
    const { look, plain } = setup();
    const own: CellStyle = { ...plain, bold: true, fill: { pattern: 'solid', color: '#FF0000' } };
    const header = look(0, 0, own);
    expect(header?.fill).toBeUndefined();
    expect(header?.bold).toBeUndefined();
  });
});
