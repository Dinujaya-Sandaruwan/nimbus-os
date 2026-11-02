import { describe, expect, it } from 'vitest';

import { addSheet, createWorkbook } from '../../shared/model/workbook';
import { createSortState, valueCondition } from '../../shared/model/sort';
import { roundTrip } from '../../shared/ooxml/extensionHarness';

import { sortXlsx } from './sortXlsx';

describe('sortXlsx', () => {
  it('keeps a sheet sort by values and colours through a file', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0] ?? addSheet(workbook);
    const range = { top: 1, left: 0, bottom: 9, right: 2 };
    sheet.sortState = {
      ...createSortState(range, [
        valueCondition({ top: 1, left: 1, bottom: 9, right: 1 }, true),
        {
          ...valueCondition({ top: 1, left: 0, bottom: 9, right: 0 }),
          sortBy: 'cellColor',
          color: '#FF0000',
        },
        { ...valueCondition({ top: 1, left: 2, bottom: 9, right: 2 }), customList: ['Hi', 'Lo'] },
      ]),
      caseSensitive: true,
    };
    const { file, workbook: copy } = roundTrip(workbook, [sortXlsx]);
    expect(file.sheets[0]).toContain('<sortState');
    expect(file.dxfs).toHaveLength(1);
    expect(copy.sheets[0]?.sortState).toEqual(sheet.sortState);
  });

  it('writes nothing for a sheet that was never sorted', () => {
    const workbook = createWorkbook();
    const { file, workbook: copy } = roundTrip(workbook, [sortXlsx]);
    expect(file.sheets[0]).not.toContain('sortState');
    expect(copy.sheets[0]?.sortState).toBeUndefined();
  });
});
