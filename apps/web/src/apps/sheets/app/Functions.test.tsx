import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { noteFunctionUsed, recentFunctions, searchFunctions } from '../features/functions/catalog';
import { FormulaBar } from '../features/formulaBar/FormulaBar';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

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
  return store;
}

describe('the function catalog', () => {
  it('finds a function by name or by what it does', () => {
    expect(searchFunctions('sum')[0]).toBe('SUM');
    expect(searchFunctions('standard deviation')).toContain('STDEV.S');
    expect(searchFunctions('  ')).toEqual([]);
  });

  it('keeps the ten used last, most recent first', () => {
    noteFunctionUsed('vlookup');
    noteFunctionUsed('SUM');
    expect(recentFunctions().slice(0, 2)).toEqual(['SUM', 'VLOOKUP']);
    expect(recentFunctions()).toHaveLength(10);
  });
});

describe('Insert Function and Function Arguments', () => {
  it('finds a function, then builds its call one argument at a time', () => {
    const store = setup();
    const sheetId = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 1, 0, '4');
      tx.enter(sheetId, 2, 0, '5');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Insert Function' }));
    const search = screen.getByRole('textbox', { name: 'Search for a function:' });
    fireEvent.change(search, { target: { value: 'round a number' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    fireEvent.click(screen.getByRole('option', { name: 'ROUND' }));
    expect(screen.getByText('ROUND(number,num_digits)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    expect(store.getState().edit?.text).toBe('=ROUND()');
    fireEvent.change(screen.getByRole('textbox', { name: 'number' }), {
      target: { value: 'A2/A3' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'num_digits' }), {
      target: { value: '1' },
    });
    expect(store.getState().edit?.text).toBe('=ROUND(A2/A3,1)');
    expect(screen.getAllByText('= 0.8')).toHaveLength(2);
    expect(screen.getByText('Formula result = 0.8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    expect(store.getState().edit).toBeNull();
    expect(store.getState().engine.getFormula(sheetId, 0, 0)).toBe('=ROUND(A2/A3,1)');
    expect(store.getState().engine.getValue(sheetId, 0, 0)).toBe(0.8);
  });

  it('opens Function Arguments on a formula already in the cell', () => {
    const store = setup();
    const sheetId = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '=MAX(3,9)'));
    fireEvent.click(screen.getByRole('button', { name: 'Insert Function' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'number2' }).value).toBe('9');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(store.getState().edit).toBeNull();
    expect(store.getState().engine.getFormula(sheetId, 0, 0)).toBe('=MAX(3,9)');
  });
});
