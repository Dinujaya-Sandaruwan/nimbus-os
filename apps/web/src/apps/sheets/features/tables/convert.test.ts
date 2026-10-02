import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';

import { planConvertToRange } from './convert';
import { salesTable } from './testTable';

const ROWS = [
  ['Region', 'Amount'],
  ['North', 10],
  ['South', 20],
];

describe('planConvertToRange', () => {
  it('turns structured references into A1 references everywhere', () => {
    const { workbook, sheet, table } = salesTable([...ROWS, ['Total', null]]);
    table.totalsRow = true;
    putCell(sheet, 1, 2, { formula: 'Sales[@Amount]*2', value: 20 });
    putCell(sheet, 3, 1, { formula: 'SUBTOTAL(109,[Amount])', value: 30 });
    putCell(sheet, 0, 5, { formula: 'SUM(Sales[Amount])+ROWS(Sales)+Other[x]', value: 0 });
    workbook.names = [{ name: 'Rows', formula: 'Sales[#All]' }];
    const plan = planConvertToRange(workbook, table);
    expect(plan?.cells.sort((a, b) => a.row - b.row)).toEqual([
      {
        sheetId: sheet.id,
        row: 0,
        col: 5,
        input: { formula: 'SUM($B$2:$B$3)+ROWS($A$2:$B$3)+Other[x]' },
      },
      { sheetId: sheet.id, row: 1, col: 2, input: { formula: '$B2*2' } },
      { sheetId: sheet.id, row: 3, col: 1, input: { formula: 'SUBTOTAL(109,$B$2:$B$3)' } },
    ]);
    expect(plan?.names).toEqual([{ name: 'Rows', formula: 'Sheet1!$A$1:$B$4' }]);
    expect(plan?.tables).toEqual([{ sheetId: sheet.id, tables: [] }]);
  });
});
