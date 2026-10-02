import { describe, expect, it } from 'vitest';

import { DEFAULT_TABLE_STYLE, type Table } from '../model/table';
import { cellError } from '../model/values';

import { setupEngine } from './engineTestUtils';

/** Sales on Sheet1!A1:B4: Region and Amount, three rows of data, no total row. */
function setup() {
  const kit = setupEngine();
  const table: Table = {
    id: 1,
    name: 'Sales',
    range: kit.range('A1:B4'),
    headerRow: true,
    totalsRow: false,
    columns: [
      { id: 1, name: 'Region' },
      { id: 2, name: 'Amount' },
    ],
    style: { ...DEFAULT_TABLE_STYLE },
  };
  const sheet = kit.workbook.sheets[0]!;
  sheet.tables = [table];
  const values: [string, string | number][] = [
    ['A1', 'Region'],
    ['B1', 'Amount'],
    ['A2', 'North'],
    ['B2', 10],
    ['A3', 'South'],
    ['B3', 20],
    ['A4', 'East'],
    ['B4', 30],
  ];
  kit.engine.batch(() => {
    for (const [a1, value] of values) kit.set(a1, value);
  });
  kit.engine.tablesChanged();
  return { ...kit, table };
}

describe('structured references in the engine', () => {
  it('recalculates when a cell in the table changes', () => {
    const { set, get } = setup();
    set('D1', '=SUM(Sales[Amount])');
    expect(get('D1')).toBe(60);
    set('B3', 25);
    expect(get('D1')).toBe(65);
  });

  it('reads the formula row for [@Col], depending on that cell only', () => {
    const { engine, set, get, table } = setup();
    table.range = { ...table.range, right: 2 };
    table.columns.push({ id: 3, name: 'Double' });
    engine.tablesChanged();
    set('C2', '=[@Amount]*2');
    set('C3', '=[@Amount]*2');
    expect(get('C2')).toBe(20);
    expect(get('C3')).toBe(40);
    expect(engine.precedents(1, 1, 2)).toEqual([
      { sheetId: 1, top: 1, left: 1, bottom: 1, right: 1 },
    ]);
    set('B2', 11);
    expect(get('C2')).toBe(22);
  });

  it('follows the table when it grows, once told', () => {
    const { engine, set, get, table } = setup();
    set('D1', '=SUM(Sales)');
    set('B5', 40);
    expect(get('D1')).toBe(60);
    table.range = { top: 0, left: 0, bottom: 4, right: 1 };
    engine.tablesChanged();
    expect(get('D1')).toBe(100);
    set('B5', 50);
    expect(get('D1')).toBe(110);
  });

  it('gives #REF! once the table is gone', () => {
    const { engine, set, get, workbook } = setup();
    set('D1', '=SUM(Sales[Amount])');
    workbook.sheets[0]!.tables = [];
    engine.tablesChanged();
    expect(get('D1')).toEqual(cellError('#REF!'));
  });
});
