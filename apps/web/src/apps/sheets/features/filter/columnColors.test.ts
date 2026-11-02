import { describe, expect, it } from 'vitest';

import { createAutoFilter } from '../../shared/model/filter';

import { columnColors } from './columnColors';
import { testBook } from './filterTestUtils';

describe('columnColors', () => {
  it('lists the fills and fonts of shown rows, no fill and automatic as null', () => {
    const { sheet, ctx, style } = testBook([['H'], [1], [2], [3]]);
    style(1, 0, { fill: { pattern: 'solid', color: '#FF0000' } });
    style(2, 0, { fontColor: '#0000FF' });
    const filter = createAutoFilter({ top: 0, left: 0, bottom: 3, right: 0 });
    expect(columnColors(sheet, filter, 0, ctx)).toEqual({
      cell: ['#ff0000', null],
      font: [null, '#0000ff'],
      icons: [],
    });
  });

  it('offers nothing when every cell looks the same, and lists icons with No Cell Icon', () => {
    const { sheet, ctx } = testBook([['H'], [1], [2]]);
    const filter = createAutoFilter({ top: 0, left: 0, bottom: 2, right: 0 });
    const iconAt = (row: number) => (row === 1 ? { iconSet: '3Arrows', iconId: 2 } : undefined);
    expect(columnColors(sheet, filter, 0, { ...ctx, iconAt })).toEqual({
      cell: [],
      font: [],
      icons: [{ iconSet: '3Arrows', iconId: 2 }, { iconSet: '3Arrows' }],
    });
  });
});
