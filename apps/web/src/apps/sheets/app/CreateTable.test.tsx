import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { formatAsTable, openCreateTable, tableKeyDown } from '../features/tables';
import { getCell } from '../shared/model/cells';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

function setup(rows: (string | number)[][]) {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store
    .getState()
    .transact('Typing', (tx) =>
      rows.forEach((values, row) =>
        values.forEach((value, col) => tx.setCell(id, row + 1, col + 1, value)),
      ),
    );
  store.getState().select({
    ranges: [{ top: 2, left: 2, bottom: 2, right: 2 }],
    active: { row: 2, col: 2 },
    activeRange: 0,
    anchor: { row: 2, col: 2 },
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const value = (row: number, col: number) => getCell(sheet(), row, col)?.value ?? null;
  return { store, sheet, value };
}

const click = async (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const key = (code: string, mods: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }) => ({
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  code,
  ...mods,
});

describe('Insert > Table', () => {
  it('makes a table of the current region with its headers, and undoes it', async () => {
    const { store, sheet } = setup([
      ['Name', 'Sales'],
      ['Ann', 10],
      ['Bo', 20],
    ]);
    act(() => openCreateTable(store));
    expect(screen.getByRole('dialog', { name: 'Create Table' })).toBeTruthy();
    expect(screen.getByLabelText('Where is the data for your table?')).toHaveProperty(
      'value',
      '=$B$2:$C$4',
    );
    expect(screen.getByLabelText('My table has headers')).toHaveProperty('checked', true);
    await click('OK');
    expect(screen.queryByRole('dialog')).toBeNull();
    const [table] = sheet().tables ?? [];
    expect(table).toMatchObject({
      name: 'Table1',
      range: { top: 1, left: 1, bottom: 3, right: 2 },
      columns: [{ name: 'Name' }, { name: 'Sales' }],
    });
    act(() => store.getState().undo());
    expect(sheet().tables ?? []).toHaveLength(0);
  });

  it('puts a header row above data without one', async () => {
    const { store, sheet, value } = setup([
      [1, 2],
      [3, 4],
    ]);
    act(() => openCreateTable(store));
    expect(screen.getByLabelText('My table has headers')).toHaveProperty('checked', false);
    await click('OK');
    expect(value(1, 1)).toBe('Column1');
    expect(value(1, 2)).toBe('Column2');
    expect(value(2, 1)).toBe(1);
    expect(value(3, 2)).toBe(4);
    expect(sheet().tables?.[0]?.range).toEqual({ top: 1, left: 1, bottom: 3, right: 2 });
  });

  it('refuses to overlap a table, keeping the dialog open', async () => {
    const { store, sheet } = setup([
      ['Name', 'Sales'],
      ['Ann', 10],
    ]);
    act(() => openCreateTable(store));
    await click('OK');
    act(() => openCreateTable(store));
    await click('OK');
    expect(screen.getByRole('dialog', { name: 'Create Table' }).textContent).toContain(
      "A table can't overlap another table.",
    );
    expect(sheet().tables ?? []).toHaveLength(1);
  });

  it('opens on Ctrl+T or Cmd+T, but not with Shift', () => {
    const { store } = setup([['Name'], ['Ann']]);
    expect(tableKeyDown(store, key('KeyT', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(store.getState().dialog).toBeNull();
    act(() => {
      expect(tableKeyDown(store, key('KeyT', { metaKey: true }))).toBe(true);
    });
    expect(screen.getByRole('dialog', { name: 'Create Table' })).toBeTruthy();
  });
});

describe('Home > Format as Table', () => {
  it('makes a table in the style picked', async () => {
    const { store, sheet } = setup([
      ['Name', 'Sales'],
      ['Ann', 10],
    ]);
    act(() => formatAsTable(store, 'TableStyleLight9'));
    expect(screen.getByRole('dialog', { name: 'Create Table' })).toBeTruthy();
    await click('OK');
    expect(sheet().tables?.[0]?.style).toMatchObject({
      name: 'TableStyleLight9',
      bandedRows: true,
    });
  });

  it('restyles the table at the active cell, and undoes it', async () => {
    const { store, sheet } = setup([
      ['Name', 'Sales'],
      ['Ann', 10],
    ]);
    act(() => openCreateTable(store));
    await click('OK');
    act(() => formatAsTable(store, 'TableStyleDark3'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet().tables?.[0]?.style.name).toBe('TableStyleDark3');
    act(() => store.getState().undo());
    expect(sheet().tables?.[0]?.style.name).toBe('TableStyleMedium2');
  });
});
