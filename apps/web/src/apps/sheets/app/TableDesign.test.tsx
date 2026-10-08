import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTable } from '../features/tables';
import { getCell } from '../shared/model/cells';
import { styleIdAt } from '../shared/model/styleAt';
import { getStyle } from '../shared/model/styles';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

afterEach(cleanup);

/** The contextual tabs' labels, and Table Design's groups when it shows. */
function Harness() {
  const tabs = useRibbonTabs();
  const design = tabs.find((tab) => tab.id === 'table-design');
  return (
    <>
      {tabs
        .filter((tab) => tab.contextual)
        .map((tab) => (
          <span key={tab.id}>{tab.label}</span>
        ))}
      {design?.content}
    </>
  );
}

/** Table1 over B2:C4 (Name, Sales), the active cell in it, and a total of its sales in E2. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    [
      ['Name', 'Sales'],
      ['Ann', 10],
      ['Bo', 20],
    ].forEach((values, row) =>
      values.forEach((value, col) => tx.setCell(id, row + 1, col + 1, value)),
    );
  });
  const select = (row: number, col: number) =>
    store.getState().select({
      ranges: [{ top: row, left: col, bottom: row, right: col }],
      active: { row, col },
      activeRange: 0,
      anchor: { row, col },
    });
  select(2, 1);
  createTable(store, { top: 1, left: 1, bottom: 3, right: 2 }, true);
  store.getState().transact('Typing', (tx) => tx.enter(id, 1, 4, '=SUM(Table1[Sales])'));
  render(
    <SheetsContext.Provider value={store}>
      <Harness />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const table = () => sheet().tables?.[0];
  const cell = (row: number, col: number) => getCell(sheet(), row, col);
  return { store, select, table, cell };
}

const check = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('checkbox', { name }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('Table Design', () => {
  it('shows once a table is made, and goes when the selection leaves it', () => {
    const { store, select } = setup();
    expect(store.getState().tab).toBe('table-design');
    expect(screen.getByText('Table Design')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Total Row' })).toBeTruthy();
    act(() => select(8, 8));
    expect(screen.queryByText('Table Design')).toBeNull();
    expect(store.getState().tab).toBe('home');
  });

  it('adds a total row, and takes it off on undo', async () => {
    const { store, table, cell } = setup();
    await check('Total Row');
    expect(table()).toMatchObject({ totalsRow: true, range: { bottom: 4 } });
    expect(cell(4, 1)?.value).toBe('Total');
    expect(cell(4, 2)?.formula).toBe('SUBTOTAL(109,[Sales])');
    act(() => store.getState().undo());
    expect(table()?.totalsRow).toBe(false);
  });

  it('turns style options and the filter buttons off and on', async () => {
    const { table } = setup();
    await check('Banded Columns');
    expect(table()?.style.bandedColumns).toBe(true);
    await check('Filter Button');
    expect(table()?.autoFilter).toBeUndefined();
    await check('Filter Button');
    expect(table()?.autoFilter?.range).toEqual({ top: 1, left: 1, bottom: 3, right: 2 });
  });

  it('takes the header row off', async () => {
    const { table, cell } = setup();
    await check('Header Row');
    expect(table()).toMatchObject({ headerRow: false, range: { top: 2 } });
    expect(cell(1, 1)).toBeUndefined();
  });

  it('renames the table and the formulas naming it', () => {
    const { table, cell } = setup();
    const box = screen.getByLabelText('Table Name:');
    fireEvent.change(box, { target: { value: 'Sales' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(table()?.name).toBe('Sales');
    expect(cell(1, 4)?.formula).toBe('SUM(Sales[Sales])');
  });

  it('converts the table to a range keeping its look, its formulas taking A1 references', async () => {
    const { store, table, cell } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Convert to Range' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(table()).toBeUndefined();
    expect(cell(1, 4)?.formula).toBe('SUM($C$3:$C$4)');
    expect(cell(1, 4)?.value).toBe(30);
    const { styles } = store.getState().engine.workbook;
    expect(getStyle(styles, styleIdAt(activeSheetOf(store.getState()), 1, 1)).bold).toBe(true);
  });
});
