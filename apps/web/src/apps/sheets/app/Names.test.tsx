import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { cleanName, guessSides, namesFromSelection } from '../features/names/nameRules';
import { FormulaBar } from '../features/formulaBar/FormulaBar';
import { createSheetsStore, activeSheetOf, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <FormulaBar />
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheetId = store.getState().activeSheet;
  return { store, sheetId };
}

const names = (store: ReturnType<typeof createSheetsStore>) =>
  store.getState().engine.workbook.names.map((entry) => `${entry.name}=${entry.formula}`);

describe('the rules for names', () => {
  it('turns labels into names as Excel does', () => {
    expect(cleanName('Unit price')).toBe('Unit_price');
    expect(cleanName('2024')).toBe('_2024');
    expect(cleanName('A1')).toBe('A1_');
    expect(cleanName('   ')).toBeNull();
  });

  it('names columns after a top row and rows after a left column', () => {
    const store = createSheetsStore();
    const sheetId = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 1, 'Jan');
      tx.enter(sheetId, 0, 2, 'Feb');
      tx.enter(sheetId, 1, 0, 'Sales');
      tx.enter(sheetId, 1, 1, '1');
      tx.enter(sheetId, 1, 2, '2');
    });
    const sheet = activeSheetOf(store.getState());
    const range = { top: 0, left: 0, bottom: 1, right: 2 };
    expect(guessSides(sheet, range)).toEqual({
      top: true,
      left: true,
      bottom: false,
      right: false,
    });
    expect(
      namesFromSelection(sheet, range, { top: true, left: true, bottom: false, right: false }),
    ).toEqual([
      { name: 'Jan', formula: 'Sheet1!$B$2' },
      { name: 'Feb', formula: 'Sheet1!$C$2' },
      { name: 'Sales', formula: 'Sheet1!$B$2:$C$2' },
    ]);
  });
});

describe('the Defined Names group', () => {
  it('defines a name for the selection from New Name', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'Rate'));
    act(() => store.getState().openDialog('newName'));
    const dialog = screen.getByRole('dialog', { name: 'New Name' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Name:' }).value).toBe(
      'Rate',
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Refers to:' }), {
      target: { value: '=0.25' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(names(store)).toEqual(['Rate=0.25']);
    store.getState().undo();
    expect(names(store)).toEqual([]);
  });

  it("won't take a name that isn't valid", () => {
    const { store } = setup();
    act(() => store.getState().openDialog('newName'));
    const dialog = screen.getByRole('dialog', { name: 'New Name' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name:' }), {
      target: { value: 'B2' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toContain("isn't correct");
    expect(names(store)).toEqual([]);
  });

  it('creates names from the selection, as Ctrl+Shift+F3 does', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, 'Price');
      tx.enter(sheetId, 1, 0, '4');
      tx.enter(sheetId, 2, 0, '5');
    });
    store.getState().set({
      selection: {
        active: { row: 0, col: 0 },
        ranges: [{ top: 0, left: 0, bottom: 2, right: 0 }],
        activeRange: 0,
        anchor: { row: 0, col: 0 },
      },
    });
    act(() => store.getState().openDialog('createNames'));
    const dialog = screen.getByRole('dialog', { name: 'Create Names from Selection' });
    expect(
      within(dialog).getByRole<HTMLInputElement>('checkbox', { name: 'Top row' }).checked,
    ).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(names(store)).toEqual(['Price=Sheet1!$A$2:$A$3']);
  });

  it('lists, edits in place and deletes names in Name Manager', () => {
    const { store } = setup();
    store.getState().transact('Define Name', (tx) => {
      tx.defineName({ name: 'Rate', formula: '0.25' });
      tx.defineName({ name: 'Bad', formula: 'Sheet1!#REF!' });
    });
    act(() => store.getState().openDialog('nameManager'));
    const dialog = screen.getByRole('dialog', { name: 'Name Manager' });
    const rows = within(dialog).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'NameValueRefers ToScopeComment',
      'Bad#REF!=Sheet1!#REF!Workbook',
      'Rate0.25=0.25Workbook',
    ]);
    fireEvent.click(within(dialog).getByText('Rate'));
    const refers = within(dialog).getByRole('textbox', { name: 'Refers to:' });
    fireEvent.change(refers, { target: { value: '=0.5' } });
    fireEvent.keyDown(refers, { key: 'Enter' });
    expect(names(store)).toContain('Rate=0.5');

    fireEvent.click(within(dialog).getByText('Bad'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Microsoft Excel' })).getByRole('button', {
        name: 'OK',
      }),
    );
    expect(names(store)).toEqual(['Rate=0.5']);
  });

  it('pastes a name into the formula being typed with F3', () => {
    const { store } = setup();
    store
      .getState()
      .transact('Define Name', (tx) => tx.defineName({ name: 'Rate', formula: '0.25' }));
    fireEvent.click(screen.getByRole('textbox', { name: 'Formula Bar' }));
    const bar = screen.getByRole('textbox', { name: 'Formula Bar' });
    fireEvent.change(bar, { target: { value: '=2*' } });
    fireEvent.keyDown(bar, { key: 'F3' });
    const dialog = screen.getByRole('dialog', { name: 'Paste Name' });
    expect(within(dialog).queryByRole('button', { name: 'Paste List' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(store.getState().edit?.text).toBe('=2*Rate');
  });
});
