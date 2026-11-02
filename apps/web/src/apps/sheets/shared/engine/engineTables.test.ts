import { describe, expect, it } from 'vitest';

import { DEFAULT_TABLE_STYLE, type Table } from '../model/table';
import { cellError } from '../model/values';

import { setupEngine } from './engineTestUtils';
import { renameInFormula } from './tableRename';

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

describe('renaming tables and columns', () => {
  it('rewrites references to a renamed table, keeping how they were written', () => {
    const { engine, set, get } = setup();
    set('D1', '=SUM(Sales[Amount])+ROWS(Sales)');
    set('D2', '=COUNTA(sales[[#Headers],[Region]])');
    engine.renameTable('Sales', 'Orders');
    expect(engine.getFormula(1, 0, 3)).toBe('=SUM(Orders[Amount])+ROWS(Orders)');
    expect(engine.getFormula(1, 1, 3)).toBe('=COUNTA(Orders[[#Headers],[Region]])');
    expect(get('D1')).toBe(63);
  });

  it('turns down a name in use or not allowed', () => {
    const { engine } = setup();
    engine.defineName({ name: 'Taken', formula: '1' });
    expect(() => engine.renameTable('Sales', 'Taken')).toThrow();
    expect(() => engine.renameTable('Sales', 'A1')).toThrow();
    expect(() => engine.renameTable('Nope', 'Fine')).toThrow();
  });

  it('rewrites references to a renamed column, in and out of the table', () => {
    const { engine, set, get, table } = setup();
    set('D1', '=SUM(Sales[Amount])');
    engine.renameTableColumn('Sales', 'amount', 'Total Sales');
    expect(table.columns[1]?.name).toBe('Total Sales');
    expect(engine.getFormula(1, 0, 3)).toBe('=SUM(Sales[Total Sales])');
    expect(get('D1')).toBe(60);
    expect(() => engine.renameTableColumn('Sales', 'Region', 'total sales')).toThrow();
  });
});

describe('renameInFormula', () => {
  it('renames unqualified references only inside their own table', () => {
    const rename = { table: 'Sales', column: { from: 'Amount', to: 'Unit Price' } };
    expect(renameInFormula('[@Amount]*2', 'Sales', rename)).toBe('[@[Unit Price]]*2');
    expect(renameInFormula('[@Amount]*2', 'Other', rename)).toBe('[@Amount]*2');
    expect(renameInFormula('Other[Amount]', 'Sales', rename)).toBe('Other[Amount]');
    expect(renameInFormula('SUM(Sales[[Region]:[Amount]])', undefined, rename)).toBe(
      'SUM(Sales[[Region]:[Unit Price]])',
    );
  });
});
