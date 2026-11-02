import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../model/workbook';

import { startEdit } from './editing';
import {
  callArgs,
  callAt,
  callStartAt,
  FUNCTION_ARGUMENTS,
  INSERT_FUNCTION,
  insertFunctionCall,
  insertInFormula,
  openInsertFunction,
  pastableNames,
} from './formulaInsert';
import { createSheetsStore } from './store';

describe('callAt', () => {
  it('finds a call and its arguments, nested calls inside one', () => {
    const text = '=1+SUM(A1,MAX(B1,B2),3)*2';
    const call = callAt(text, 3);
    expect(call && { name: call.name, closed: call.closed }).toEqual({ name: 'SUM', closed: true });
    expect(call && callArgs(text, call)).toEqual(['A1', 'MAX(B1,B2)', '3']);
    expect(callAt(text, 4)).toBeNull();
  });

  it('reads a call not closed yet to the end', () => {
    const call = callAt('=IF(A1,', 1);
    expect(call && callArgs('=IF(A1,', call)).toEqual(['A1', '']);
    expect(call?.closed).toBe(false);
  });

  it('finds the innermost call around the caret', () => {
    expect(callStartAt('=SUM(A1,MAX(B1,B2))', 13)).toBe(8);
    expect(callStartAt('=SUM(A1,MAX(B1,B2))', 6)).toBe(1);
    expect(callStartAt('=A1+1', 3)).toBeNull();
  });
});

describe('inserting into a formula', () => {
  it('starts a formula when no cell is being edited', () => {
    const store = createSheetsStore(createWorkbook());
    insertInFormula(store, 'Rate');
    expect(store.getState().edit).toMatchObject({ text: '=Rate', selStart: 5 });
  });

  it('puts a call in at the caret and opens Function Arguments on it', () => {
    const store = createSheetsStore(createWorkbook());
    startEdit(store, { text: '=1+' });
    insertFunctionCall(store, 'SUM');
    expect(store.getState().edit).toMatchObject({ text: '=1+SUM()', selStart: 7 });
    expect(store.getState()).toMatchObject({ dialog: FUNCTION_ARGUMENTS, dialogTarget: '3' });
  });

  it('opens Insert Function on an empty cell and Function Arguments on a formula', () => {
    const store = createSheetsStore(createWorkbook());
    openInsertFunction(store);
    expect(store.getState()).toMatchObject({ dialog: INSERT_FUNCTION, edit: { text: '=' } });
    store.getState().set({ edit: null, dialog: null });
    const sheetId = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '=2*ROUND(1.5,0)'));
    openInsertFunction(store);
    expect(store.getState()).toMatchObject({ dialog: FUNCTION_ARGUMENTS, dialogTarget: '3' });
  });
});

describe('pastableNames', () => {
  it("lists the workbook's names and the sheet's, a sheet's own hiding the workbook's", () => {
    const workbook = createWorkbook();
    workbook.names.push(
      { name: 'Rate', formula: '1' },
      { name: 'rate', formula: '2', scope: 1 },
      { name: 'Other', formula: '3', scope: 2 },
      { name: 'Secret', formula: '4', hidden: true },
      { name: 'Alpha', formula: '5' },
    );
    expect(pastableNames(workbook, 1)).toEqual(['Alpha', 'rate']);
  });
});
