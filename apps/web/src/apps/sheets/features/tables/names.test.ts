import { describe, expect, it } from 'vitest';

import { DEFAULT_TABLE_STYLE, type Table } from '../../shared/model/table';
import { cellError } from '../../shared/model/values';
import { createWorkbook } from '../../shared/model/workbook';

import {
  editedHeader,
  headerText,
  newColumnName,
  tableNameError,
  uniqueHeaders,
  uniqueTableName,
} from './names';

function table(name: string, columns: string[] = ['A']): Table {
  return {
    id: 1,
    name,
    range: { top: 0, left: 0, bottom: 2, right: columns.length - 1 },
    headerRow: true,
    totalsRow: false,
    columns: columns.map((column, i) => ({ id: i + 1, name: column })),
    style: { ...DEFAULT_TABLE_STYLE },
  };
}

describe('table names', () => {
  it('takes the first TableN no table or defined name uses', () => {
    const workbook = createWorkbook();
    expect(uniqueTableName(workbook)).toBe('Table1');
    workbook.sheets[0]!.tables = [table('table1')];
    workbook.names = [{ name: 'Table2', formula: '1' }];
    expect(uniqueTableName(workbook)).toBe('Table3');
  });

  it('turns down names that are invalid or taken, in Excel’s words', () => {
    const workbook = createWorkbook();
    const own = table('Sales');
    workbook.sheets[0]!.tables = [own, table('Orders')];
    expect(tableNameError(workbook, 'A1')).toBe('The name that you entered is not valid.');
    expect(tableNameError(workbook, 'my table')).toBe('The name that you entered is not valid.');
    expect(tableNameError(workbook, 'ORDERS', own)).toBe(
      'The name that you entered already exists. Enter a unique name.',
    );
    expect(tableNameError(workbook, 'sales', own)).toBeUndefined();
    expect(tableNameError(workbook, 'Q1_Sales', own)).toBeUndefined();
  });
});

describe('column names', () => {
  it('reads header values as text', () => {
    expect(headerText(2024)).toBe('2024');
    expect(headerText(true)).toBe('TRUE');
    expect(headerText(cellError('#N/A'))).toBe('#N/A');
    expect(headerText(null)).toBe('');
  });

  it('names blanks by place and numbers repeats, ignoring case', () => {
    expect(uniqueHeaders(['Region', '', 'region', 'Region', ''])).toEqual([
      'Region',
      'Column2',
      'region2',
      'Region3',
      'Column5',
    ]);
  });

  it('keeps a typed header unique among the other columns', () => {
    const sales = table('Sales', ['Region', 'Amount']);
    expect(editedHeader(sales, 1, 'Region')).toBe('Region2');
    expect(editedHeader(sales, 0, 'Region')).toBe('Region');
    expect(editedHeader(sales, 1, '')).toBe('Column2');
    expect(newColumnName(['Column1', 'Region'])).toBe('Column2');
  });
});
