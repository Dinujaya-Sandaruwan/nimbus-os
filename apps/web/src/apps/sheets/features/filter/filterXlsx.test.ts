import { describe, expect, it } from 'vitest';

import { createAutoFilter } from '../../shared/model/filter';
import { createSheet } from '../../shared/model/sheet';
import { addSheet, createWorkbook } from '../../shared/model/workbook';
import { readHooks, roundTrip, writeHooks } from '../../shared/ooxml/extensionHarness';

import { filterXlsx } from './filterXlsx';

describe('filterXlsx', () => {
  it('keeps an AutoFilter with its criteria and sort through a file', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0] ?? addSheet(workbook);
    const filter = createAutoFilter({ top: 0, left: 0, bottom: 9, right: 2 });
    filter.columns = [
      { col: 0, criteria: { kind: 'values', values: ['a', 'b'], blank: true, dates: [] } },
      { col: 1, criteria: { kind: 'color', cellColor: true, color: '#FF0000' } },
      { col: 2, hiddenButton: true },
    ];
    sheet.autoFilter = filter;
    const { file, workbook: copy } = roundTrip(workbook, [filterXlsx]);
    expect(file.sheets[0]).toContain('<autoFilter ref="A1:C10"');
    expect(copy.sheets[0]?.autoFilter).toEqual(filter);
  });

  it('counts hidden rows under a filtered header as filtered out', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0] ?? addSheet(workbook);
    sheet.autoFilter = createAutoFilter({ top: 2, left: 0, bottom: 6, right: 0 });
    sheet.autoFilter.columns = [
      { col: 0, criteria: { kind: 'top10', top: true, percent: false, value: 1 } },
    ];
    const file = writeHooks(workbook, [filterXlsx]);
    const target = createWorkbook();
    const read = target.sheets[0] ?? createSheet(1, 'Sheet1');
    [1, 2, 4, 5, 8].forEach((row) => read.hiddenRows.add(row));
    readHooks(file, target, [filterXlsx]);
    expect([...(read.filteredRows ?? [])]).toEqual([4, 5]);
  });

  it('writes nothing for a sheet with no AutoFilter', () => {
    const { file, workbook: copy } = roundTrip(createWorkbook(), [filterXlsx]);
    expect(file.sheets[0]).not.toContain('autoFilter');
    expect(copy.sheets[0]?.autoFilter).toBeUndefined();
  });
});
