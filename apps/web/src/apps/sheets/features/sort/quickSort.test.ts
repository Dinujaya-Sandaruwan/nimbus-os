import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { getCell, putCell } from '../../shared/model/cells';
import { createAutoFilter } from '../../shared/model/filter';
import { createSheet } from '../../shared/model/sheet';
import { createStyleTable, patchStyle } from '../../shared/model/styles';

import { dataRange, quickSortState } from './quickSort';
import { applySortResult, sortRange } from './sort';

const target = { range: { top: 0, left: 0, bottom: 3, right: 1 }, header: true };

describe('quick sorts', () => {
  it('drops the header from the data', () => {
    expect(dataRange(target)).toEqual({ top: 1, left: 0, bottom: 3, right: 1 });
    expect(dataRange(target, true)).toEqual({ top: 0, left: 1, bottom: 3, right: 1 });
    expect(dataRange({ ...target, header: false })).toEqual(target.range);
  });

  it('sorts Z to A by the active cell column', () => {
    const state = quickSortState(createSheet(1, 'S'), target, { row: 2, col: 1 }, 'descending', {
      styles: createStyleTable(),
    });
    expect(state.range).toEqual({ top: 1, left: 0, bottom: 3, right: 1 });
    expect(state.conditions).toEqual([
      { ref: { top: 1, left: 1, bottom: 3, right: 1 }, descending: true, sortBy: 'value' },
    ]);
  });

  it("puts the active cell's colour or icon on top", () => {
    const styles = createStyleTable();
    const sheet = createSheet(1, 'S');
    putCell(sheet, 2, 0, {
      value: 1,
      style: patchStyle(styles, 0, {
        fill: { pattern: 'solid', color: '#00FF00' },
        fontColor: '#0000FF',
      }),
    });
    const at = { row: 2, col: 0 };
    expect(quickSortState(sheet, target, at, 'cellColor', { styles }).conditions[0]).toMatchObject({
      sortBy: 'cellColor',
      descending: false,
      color: '#00FF00',
    });
    expect(quickSortState(sheet, target, at, 'fontColor', { styles }).conditions[0]?.color).toBe(
      '#0000FF',
    );
    const iconAt = () => ({ iconSet: '3Arrows', iconId: 1 });
    expect(
      quickSortState(sheet, target, at, 'icon', { styles, iconAt }).conditions[0],
    ).toMatchObject({ sortBy: 'icon', iconSet: '3Arrows', iconId: 1 });
  });

  it('remembers a sort on the AutoFilter it sorted', () => {
    const styles = createStyleTable();
    const sheet = createSheet(1, 'S');
    putCell(sheet, 1, 0, { value: 2 });
    putCell(sheet, 2, 0, { value: 1 });
    sheet.autoFilter = createAutoFilter({ top: 0, left: 0, bottom: 2, right: 0 });
    const state = quickSortState(
      sheet,
      { range: sheet.autoFilter.range, header: true },
      { row: 1, col: 0 },
      'ascending',
      { styles },
    );
    const result = sortRange(sheet, state, { styles, theme: OFFICE_THEME });
    if ('error' in result) throw new Error(result.error);
    applySortResult(
      sheet,
      result,
      (row, col, input) => putCell(sheet, row, col, { value: input as number }),
      { kind: 'autoFilter' },
    );
    expect(getCell(sheet, 1, 0)?.value).toBe(1);
    expect(sheet.autoFilter.sort).toBe(state);
    expect(sheet.sortState).toBeUndefined();
  });
});
